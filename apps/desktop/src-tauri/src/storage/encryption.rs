//! A separate random SQLCipher key per SQLite file, wrapped for the current Windows user.
//! The device lock excludes a second process. Serialize key creation and legacy conversion here.
use super::{portable,sqlite::Connection,StorageError};
use crate::session_vault::crypt_limited;
use std::{fs::{self,File,OpenOptions},io::{Read,Write},path::Path,sync::Mutex};
use zeroize::Zeroizing;

static OPEN:Mutex<()>=Mutex::new(());
const LIMIT:usize=4096;
fn unavailable<T>(_:T)->StorageError{StorageError::Unavailable}

pub(super) fn open(path:&Path)->Result<Connection,StorageError>{
    let _guard=OPEN.lock().map_err(unavailable)?;
    let name=path.file_name().and_then(|v|v.to_str()).ok_or(StorageError::Unavailable)?;
    let context=format!("metis.sqlite.v1/{name}");
    let key_path=path.with_file_name(format!("{name}.key"));
    let mut header=[0u8;16];
    let size=match File::open(path){
        Ok(mut f)=>{
            let n=f.metadata().map_err(unavailable)?.len();
            if n>0{f.read_exact(&mut header).map_err(|_|StorageError::Corrupt)?}
            n
        }
        Err(e) if e.kind()==std::io::ErrorKind::NotFound=>0,
        Err(e)=>return Err(unavailable(e)),
    };
    let legacy=&header==b"SQLite format 3\0";
    if !key_path.try_exists().map_err(unavailable)?{
        if size!=0&&!legacy{return Err(StorageError::Corrupt)}
        let mut raw=Zeroizing::new([0u8;32]);
        getrandom::fill(&mut *raw).map_err(unavailable)?;
        let blob=crypt_limited(&*raw,context.as_bytes(),true,LIMIT).map_err(unavailable)?;
        let temp=key_path.with_extension(format!("{}.tmp",getrandom::u64().map_err(unavailable)?));
        let mut file=OpenOptions::new().write(true).create_new(true).open(&temp).map_err(unavailable)?;
        file.write_all(blob.bytes()).map_err(unavailable)?;
        file.sync_all().map_err(unavailable)?;
        drop(file);
        fs::rename(temp,&key_path).map_err(unavailable)?;
    }
    let mut blob=Vec::new();
    File::open(&key_path).map_err(unavailable)?.take(LIMIT as u64+1).read_to_end(&mut blob).map_err(unavailable)?;
    let secret=crypt_limited(&blob,context.as_bytes(),false,LIMIT).map_err(|_|StorageError::Corrupt)?;
    if secret.bytes().len()!=32{return Err(StorageError::Corrupt)}
    let mut key=Zeroizing::new(String::with_capacity(67));
    key.push_str("x'");
    for byte in secret.bytes(){
        use std::fmt::Write;
        write!(&mut *key,"{byte:02x}").map_err(unavailable)?;
    }
    key.push('\'');
    if legacy{convert(path,&key)?}
    let db=Connection::raw(path)?;
    db.unlock(key.as_bytes())?;
    Ok(db)
}

fn convert(path:&Path,key:&str)->Result<(),StorageError>{
    let db=Connection::raw(path)?;
    db.execute("PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY")?;
    let app=db.scalar("PRAGMA application_id")?;
    let version=db.scalar("PRAGMA user_version")?.parse::<u32>().map_err(unavailable)?;
    let inbox=path.file_name().is_some_and(|s|s=="cloud-inbox.sqlite3");
    let expected=if inbox{"1296389193"}else{super::APPLICATION_ID};
    if app!=expected||version==0{return Err(StorageError::InvalidSchema)}
    let max=if inbox{5}else{super::VERSION};
    if version>max{return Err(StorageError::NewerSchema)}
    if db.scalar("PRAGMA integrity_check")?!="ok"{return Err(StorageError::Corrupt)}
    // Checkpoint old WAL before replacing a single file. No plaintext copy is created.
    if db.scalar("PRAGMA journal_mode=DELETE")?!="delete"{return Err(StorageError::Busy)}
    let temp=path.with_extension(format!("{}.cipher",getrandom::u64().map_err(unavailable)?));
    OpenOptions::new().write(true).create_new(true).open(&temp).map_err(unavailable)?;
    let result=(||{
        db.query("ATTACH DATABASE ?1 AS sealed KEY ?2",&[temp.to_str().ok_or(StorageError::Unavailable)?,key])?;
        db.execute("SELECT sqlcipher_export('sealed')")?;
        db.execute(&format!("PRAGMA sealed.application_id={expected}; PRAGMA sealed.user_version={version}"))?;
        let tables=db.query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",&[])?;
        for row in tables{
            let name=row[0].replace('"',"\"\"");
            if db.scalar(&format!("SELECT count(*) FROM main.\"{name}\""))?!=db.scalar(&format!("SELECT count(*) FROM sealed.\"{name}\""))?{return Err(StorageError::Corrupt)}
        }
        db.execute("DETACH DATABASE sealed")?;
        drop(db);
        let check=Connection::raw(&temp)?;
        check.unlock(key.as_bytes())?;
        if check.scalar("PRAGMA integrity_check")?!="ok"||check.scalar("PRAGMA application_id")?!=expected||
           check.scalar("PRAGMA user_version")?!=version.to_string()||!check.query("PRAGMA cipher_integrity_check",&[])?.is_empty(){
            return Err(StorageError::Corrupt)
        }
        drop(check);
        portable::replace(&temp,path).map_err(unavailable)
    })();
    if result.is_err(){let _=fs::remove_file(temp);}
    result
}

#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn migrates_full_schema_preserving_identity_and_legacy_cache(){
    let root=std::env::temp_dir().join(format!("metis-migration-{}",getrandom::u64().unwrap()));
    fs::create_dir(&root).unwrap();
    let path=root.join("personal-os.sqlite3");
    let db=Connection::raw(&path).unwrap();
    let before=super::super::migrate(&db,super::super::MIGRATION).unwrap();
    assert_eq!(db.scalar("PRAGMA journal_mode=WAL").unwrap(),"wal");
    drop(db);
    let cache=root.join("cloud-inbox.sqlite3");
    let db=Connection::raw(&cache).unwrap();
    db.execute("PRAGMA application_id=1296389193;PRAGMA user_version=5;CREATE TABLE marker(id INTEGER PRIMARY KEY); INSERT INTO marker VALUES(8)").unwrap();
    drop(db);
    assert_eq!(super::super::open_storage(&path).unwrap(),before);
    assert_eq!(open(&cache).unwrap().scalar("SELECT id FROM marker").unwrap(),"8");
    assert!(!fs::read(&cache).unwrap().starts_with(b"SQLite format 3"));
    fs::remove_dir_all(root).unwrap();
 }
 #[test]
 fn encrypts_legacy_and_fails_closed_when_key_missing(){
    let root=std::env::temp_dir().join(format!("metis-crypt-{}",getrandom::u64().unwrap()));
    fs::create_dir(&root).unwrap();
    let path=root.join("personal-os.sqlite3");
    let db=Connection::raw(&path).unwrap();
    db.execute("PRAGMA application_id=1347375921;PRAGMA user_version=1;CREATE TABLE data(x TEXT);INSERT INTO data VALUES('synthetic-secret')").unwrap();
    drop(db);
    assert_eq!(open(&path).unwrap().scalar("SELECT x FROM data").unwrap(),"synthetic-secret");
    let bytes=fs::read(&path).unwrap();
    assert!(!bytes.starts_with(b"SQLite format 3"));
    assert!(!bytes.windows(16).any(|w|w==b"synthetic-secret"));
    assert_eq!(open(&path).unwrap().scalar("PRAGMA user_version").unwrap(),"1");
    fs::remove_file(root.join("personal-os.sqlite3.key")).unwrap();
    assert!(open(&path).is_err());assert_eq!(fs::read(&path).unwrap(),bytes);
    fs::remove_dir_all(root).unwrap();
 }
}
