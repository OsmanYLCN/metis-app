//! Account-scoped portable recovery. Only allowlisted logical rows, never archive SQL/paths.
//! Both journals are captured under cache -> main locks. A restore builds a new generation;
//! the active pointer changes only on next process startup, under an exclusive device lock.
use super::{backup, connect, inbox, sqlite::Transaction, tasks::{TaskError, TaskOwner}, StorageError};
use aes_gcm::{aead::{Aead, KeyInit, OsRng, rand_core::RngCore, Payload}, Aes256Gcm, Nonce};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs::{self, File, OpenOptions}, io::{Read, Write}, path::{Path, PathBuf}};
use zeroize::Zeroizing;

const MAGIC: &[u8; 8] = b"METISPB1";
const LIMIT: usize = 64 * 1024 * 1024;
const ITERATIONS: u32 = 600_000;
// Column lists are part of format 1. No nullable columns in these five cache tables.
const CACHE: &[(&str, &str)] = &[
    ("inbox_state", "project,user_id,cursor"),
    ("inbox_records", "project,user_id,entity,id,revision,deleted,snapshot"),
    ("outbound", "project,user_id,entity,id,operation,expected,payload,action,state"),
    ("sync_control", "project,user_id,enabled,caught_up,recovering,receiving,merge_backup"),
    ("sync_conflicts", "project,user_id,entity,id,reason"),
];
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Bundle {
    format: u32,
    accounts: Vec<backup::Snapshot>,
    cache: Vec<Vec<Vec<String>>>,
    guards: Vec<Vec<String>>,
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Preview { pub damaged:bool,pub local:Option<backup::RestorePreview>, pub ticket: String, pub accounts: usize, pub records: usize, pub pending: usize }
fn bad() -> TaskError { TaskError::InvalidInput }
fn io(_: std::io::Error) -> TaskError { StorageError::Unavailable.into() }
pub fn device_lock(root:&Path)->std::io::Result<File>{
    use std::os::windows::fs::OpenOptionsExt;
    // Tauri starts the replacement process immediately before exiting the old one.
    // Wait briefly for that handle to close; never allow two writers during activation.
    for attempt in 0..30 {
        match OpenOptions::new().read(true).write(true).create(true).truncate(false).share_mode(0).open(root.join("device.lock")) {
            Ok(file)=>return Ok(file),
            Err(error) if matches!(error.raw_os_error(),Some(32|33)) && attempt<29=>std::thread::sleep(std::time::Duration::from_millis(100)),
            Err(error)=>return Err(error),
        }
    }
    unreachable!()
}
fn hex_id() -> String { let mut b=[0u8;16]; OsRng.fill_bytes(&mut b); b.iter().map(|v|format!("{v:02x}")).collect() }
fn valid_id(s:&str)->bool { s.len()==32 && s.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b)) }
fn read_bounded(path:&Path)->Result<Vec<u8>,TaskError>{
    let f=File::open(path).map_err(io)?; if f.metadata().map_err(io)?.len()>LIMIT as u64 {return Err(bad())}
    let mut bytes=Vec::new(); f.take((LIMIT+1)as u64).read_to_end(&mut bytes).map_err(io)?;
    if bytes.len()>LIMIT {return Err(bad())} Ok(bytes)
}
fn write_new(path:&Path,bytes:&[u8])->Result<(),TaskError>{
    let mut f=OpenOptions::new().write(true).create_new(true).open(path).map_err(io)?;
    f.write_all(bytes).map_err(io)?; f.sync_all().map_err(io)
}
#[cfg(test)]
fn capture(path:&Path)->Result<Bundle,TaskError>{capture_scope(path,None)}
fn capture_scope(path:&Path,scope:Option<&TaskOwner>)->Result<Bundle,TaskError>{
    let cache=inbox::open(path)?; let ct=Transaction::begin(&cache)?;
    let(db,_)=connect(path)?; let tx=Transaction::begin(&db)?;
    let mut accounts=Vec::new();
    if let Some(owner)=scope{
        owner.validate()?;
        accounts.push(backup::collect(&db,owner)?);
    }else{for r in backup::owners(&db)? {
        let owner=TaskOwner{project_ref:r[0].clone(),user_id:r[1].clone()}; owner.validate()?;
        accounts.push(backup::collect(&db,&owner)?);
    }}
    let args:Vec<&str>=scope.map(|o|vec![o.project_ref.as_str(),o.user_id.as_str()]).unwrap_or_default();
    let filter=if scope.is_some(){"WHERE project=?1 AND user_id=?2"}else{""};
    let mut rows=Vec::new();
    for (table,columns) in CACHE {
        let r=cache.query(&format!("SELECT {columns} FROM {table} {filter} ORDER BY {columns} LIMIT 200001"),&args)?;
        if r.len()>200000 {return Err(bad())} rows.push(r);
    }
    let guards=db.query(&format!("SELECT project_ref,user_id,restored_at,backup_id FROM recovery_guard {} ORDER BY project_ref,user_id",filter.replace("project=","project_ref=")),&args)?;
    tx.commit()?; ct.commit()?; Ok(Bundle{format:1,accounts,cache:rows,guards})
}
fn seal(plain:&[u8],password:&[u8])->Result<Vec<u8>,TaskError>{
    if password.len()<12 || password.len()>1024 || plain.len()>LIMIT-64 {return Err(bad())}
    let mut header=MAGIC.to_vec(); let mut random=[0u8;28]; OsRng.fill_bytes(&mut random); header.extend(random);
    let mut key=Zeroizing::new([0u8;32]); pbkdf2::pbkdf2_hmac::<Sha256>(password,&header[8..24],ITERATIONS,&mut *key);
    let cipher=Aes256Gcm::new_from_slice(&*key).map_err(|_|bad())?;
    let encrypted=cipher.encrypt(Nonce::from_slice(&header[24..36]),Payload{msg:plain,aad:&header}).map_err(|_|bad())?;
    header.extend(encrypted); Ok(header)
}
fn unseal(bytes:&[u8],password:&[u8])->Result<Zeroizing<Vec<u8>>,TaskError>{
    if bytes.len()<52 || bytes.len()>LIMIT || &bytes[..8]!=MAGIC || password.len()<12 || password.len()>1024 {return Err(bad())}
    let mut key=Zeroizing::new([0u8;32]); pbkdf2::pbkdf2_hmac::<Sha256>(password,&bytes[8..24],ITERATIONS,&mut *key);
    let cipher=Aes256Gcm::new_from_slice(&*key).map_err(|_|bad())?;
    Ok(Zeroizing::new(cipher.decrypt(Nonce::from_slice(&bytes[24..36]),Payload{msg:&bytes[36..],aad:&bytes[..36]}).map_err(|_|bad())?))
}
pub fn export_dialog(path:&Path,owner:&TaskOwner,password:String,active:impl Fn()->Result<(),TaskError>)->Result<Option<String>,TaskError>{
    let password=Zeroizing::new(password);
    if password.len()<12 || password.len()>1024 {return Err(bad())}
    let Some(target)=rfd::FileDialog::new().set_title("Şifreli taşınabilir Metis yedeği").add_filter("Metis yedeği",&["metisportable"]).set_file_name("Metis.metisportable").save_file() else{return Ok(None)};
    // Never truncate an existing file, even after the OS overwrite dialog.
    if target.exists(){return Err(TaskError::Conflict)}
    let plain=Zeroizing::new(serde_json::to_vec(&capture_scope(path,Some(owner))?).map_err(|_|bad())?);
    let encrypted=seal(&plain,password.as_bytes())?;
    active()?;
    write_new(&target,&encrypted)?; Ok(Some(target.to_string_lossy().into_owned()))
}
fn install(root:&Path,bundle:Bundle)->Result<Preview,TaskError>{
    if bundle.format!=1 || bundle.accounts.len()>1000 || bundle.cache.len()!=CACHE.len() || bundle.guards.len()>1000 {return Err(bad())}
    let ticket=hex_id(); let dir=root.join("restored").join(&ticket); fs::create_dir_all(&dir).map_err(io)?;
    let path=dir.join("personal-os.sqlite3"); let(db,_)=connect(&path)?; let tx=Transaction::begin(&db)?;
    let mut seen=std::collections::HashSet::new(); let mut records=0;
    for snapshot in &bundle.accounts {
        let owner=TaskOwner{project_ref:snapshot.project.clone(),user_id:snapshot.user.clone()}; owner.validate()?;
        if !seen.insert((owner.project_ref.clone(),owner.user_id.clone())) {return Err(bad())}
        backup::install(&db,&owner,snapshot)?;
        records+=snapshot.tables.iter().map(Vec::len).sum::<usize>();
    }
    for r in &bundle.guards {
        if r.len()!=4 {return Err(bad())}
        db.query("INSERT INTO recovery_guard VALUES(?1,?2,?3,?4)",&r.iter().map(String::as_str).collect::<Vec<_>>())?;
    }
    tx.commit()?; drop(db);
    let cache=inbox::open(&path)?; let ct=Transaction::begin(&cache)?;
    for ((table,columns),rows) in CACHE.iter().zip(&bundle.cache) {
        if rows.len()>200000 {return Err(bad())} let count=columns.split(',').count();
        let args=(1..=count).map(|n|format!("?{n}")).collect::<Vec<_>>().join(",");
        for r in rows {
            if r.len()!=count {return Err(bad())}
            TaskOwner{project_ref:r[0].clone(),user_id:r[1].clone()}.validate()?;
            cache.query(&format!("INSERT INTO {table}({columns}) VALUES({args})"),&r.iter().map(String::as_str).collect::<Vec<_>>())?;
        }
    }
    // Never inherit the other device's automatic network consent or freshness timestamp.
    cache.execute("UPDATE sync_control SET enabled=0,receiving=0,caught_up=0,merge_backup=''")?;
    ct.commit()?; drop(cache);
    verify(&path)?;
    let pending=bundle.cache[2].len()+bundle.accounts.iter().map(|s|s.tables[8].iter().filter(|r|r[6]=="pending").count()+s.tables[9].iter().filter(|r|r[5]=="pending").count()).sum::<usize>();
    let signature=signature(&path)?;
    write_new(&dir.join("ready"),signature.as_bytes())?;
    Ok(Preview{damaged:false,local:None,ticket,accounts:bundle.accounts.len(),records,pending})
}
fn signature(path:&Path)->Result<String,TaskError>{
    // All validation connections must be closed (including WAL checkpoint) before hashing.
    let mut digest=Sha256::new();
    let mut buf=vec![0u8;128*1024];
    for name in ["personal-os.sqlite3","cloud-inbox.sqlite3"] {
        let mut file=File::open(path.parent().ok_or_else(bad)?.join(name)).map_err(|_|bad())?;
        let mut size=0usize;
        loop {
            let n=file.read(&mut buf).map_err(|_|bad())?;
            if n==0{break}
            size+=n;
            if size>LIMIT{return Err(bad())}
            digest.update(&buf[..n]);
        }
        if size==0{return Err(bad())}
    }
    Ok(format!("{:x}",digest.finalize()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::{tasks, outbox, workspace, outbound};
    fn root()->PathBuf {let p=std::env::temp_dir().join(format!("metis-portable-{}",hex_id()));fs::create_dir(&p).unwrap();p}
    fn owner()->TaskOwner {TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}

    #[test]
    fn portable_restart_waits_for_previous_process_lock(){
        let dir=root();let held=device_lock(&dir).unwrap();
        let release=std::thread::spawn(move||{std::thread::sleep(std::time::Duration::from_millis(150));drop(held);});
        let next=device_lock(&dir).unwrap();release.join().unwrap();drop(next);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn portable_encryption_authenticates_password_header_and_body(){
        let password=b"synthetic-test-passphrase";
        let encrypted=seal(b"synthetic data",password).unwrap();
        assert_eq!(&*unseal(&encrypted,password).unwrap(),b"synthetic data");
        assert!(unseal(&encrypted,b"wrong-test-passphrase").is_err());
        let mut tampered=encrypted.clone();tampered[25]^=1;
        assert!(unseal(&tampered,password).is_err());
        let mut tampered=encrypted;*tampered.last_mut().unwrap()^=1;
        assert!(unseal(&tampered,password).is_err());
        assert!(unseal(b"truncated",password).is_err());
        assert!(seal(b"data",b"short").is_err());
    }

    #[test]
    fn portable_restores_both_journals_and_switches_only_after_confirmation(){
        let source=root();let path=source.join("storage/personal-os.sqlite3");let o=owner();
        let id="a".repeat(32);let note="b".repeat(32);
        let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
        tasks::create(&path,&other,&"c".repeat(32),"Other account").unwrap();
        tasks::create(&path,&o,&id,"Uncertain task").unwrap();
        let pending=outbox::pending(&path,&o,0).unwrap();
        outbox::begin_delivery(&path,&o,pending[0].sequence).unwrap();
        workspace::create(&path,&o,&note,"note","Uncertain note","Body","active",false).unwrap();
        let candidate=outbound::list(&path,&o,0).unwrap().into_iter().find(|r|r.entity=="note").unwrap();
        let frozen=outbound::prepare(&path,&o,"note",&note,&candidate.digest,"","").unwrap();
        let mut single=capture_scope(&path,Some(&o)).unwrap();
        assert_eq!(single.accounts.len(),1);
        assert!(single.cache.iter().flatten().all(|r|r[1]==o.user_id));
        assert!(select_account(&mut single,&other).is_err());
        assert!(!empty_destination(&path).unwrap());
        let encoded=serde_json::to_vec(&capture(&path).unwrap()).unwrap();
        let target=root();let old=target.join("storage/personal-os.sqlite3");
        fs::create_dir_all(old.parent().unwrap()).unwrap();fs::write(&old,b"broken original sqlite").unwrap();
        let preview=install(&target,serde_json::from_slice(&encoded).unwrap()).unwrap();
        assert_eq!(preview.accounts,2);
        assert_eq!(startup(&target).unwrap(),old); // Inspection cannot activate.
        schedule(&target,&preview.ticket).unwrap();
        let recovered=startup(&target).unwrap();
        assert_ne!(recovered,old);assert_eq!(fs::read(&old).unwrap(),b"broken original sqlite");
        assert_eq!(tasks::list(&recovered,&o,0).unwrap().items[0].title,"Uncertain task");
        assert_eq!(tasks::list(&recovered,&o,0).unwrap().items.len(),1);
        assert_eq!(tasks::list(&recovered,&other,0).unwrap().items[0].title,"Other account");
        let after=outbox::pending(&recovered,&o,0).unwrap();assert_eq!(after[0].operation_id,pending[0].operation_id);
        assert_eq!(backup::delivery_status(&recovered,&o).unwrap().uncertain,1);
        let again=outbound::prepare(&recovered,&o,"note",&note,&candidate.digest,"","").unwrap();
        assert_eq!(again.operation_id,frozen.operation_id);assert_eq!(again.payload,frozen.payload);
        assert!(!super::super::sync::status(&recovered,&o).unwrap().enabled);
        assert!(!super::super::sync::status(&recovered,&o).unwrap().receiving);
        assert_eq!(startup(&target).unwrap(),recovered); // Restart keeps the selected generation.
        assert!(schedule(&target,"../../outside").is_err());
        fs::remove_dir_all(source).unwrap();fs::remove_dir_all(target).unwrap();
    }

    #[test]
    fn portable_preview_and_restore_keep_other_accounts_intact(){
        let dir=root();
        let path=dir.join("storage/personal-os.sqlite3");
        let a=owner();
        let b=TaskOwner{project_ref:a.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
        tasks::create(&path,&a,&"a".repeat(32),"saved").unwrap();
        tasks::create(&path,&b,&"b".repeat(32),"untouched").unwrap();
        let mut archive=capture(&path).unwrap();
        select_account(&mut archive,&a).unwrap();
        assert_eq!(archive.accounts.len(),1);
        tasks::create(&path,&a,&"c".repeat(32),"later").unwrap();
        let preview=backup::import_preview(&path,&a,&archive.accounts[0]).unwrap();
        assert_eq!(tasks::list(&path,&a,0).unwrap().items.len(),2);
        assert!(backup::import_preview(&path,&b,&archive.accounts[0]).is_err());
        let result=backup::restore(&path,&a,&preview.backup.id,&preview.current_digest,&preview.backup_digest).unwrap();
        assert!(result.paused);
        assert_eq!(tasks::list(&path,&a,0).unwrap().items.len(),1);
        assert_eq!(tasks::list(&path,&b,0).unwrap().items[0].title,"untouched");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn interrupted_restore_requires_consent_and_keeps_previous_records(){
        let dir=root();
        let path=startup(&dir).unwrap();
        let o=owner();
        tasks::create(&path,&o,&"d".repeat(32),"original").unwrap();
        let pending=dir.join("pending-restore");
        fs::write(&pending,b"truncated").unwrap();
        assert!(start_or_recover(&dir,||false).is_err());
        assert!(pending.exists());
        assert_eq!(start_or_recover(&dir,||true).unwrap(),path);
        assert_eq!(startup(&dir).unwrap(),path);
        assert_eq!(tasks::list(&path,&o,0).unwrap().items.len(),1);
        fs::write(dir.join("active-storage"),"b".repeat(32)).unwrap();
        assert!(startup(&dir).is_err());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn portable_rejects_stale_staging_without_replacing_active_data(){
        let source=root();let path=source.join("storage/personal-os.sqlite3");let o=owner();
        tasks::create(&path,&o,&"a".repeat(32),"Original").unwrap();
        let preview=install(&source,capture(&path).unwrap()).unwrap();
        let staged=source.join("restored").join(&preview.ticket).join("personal-os.sqlite3");
        tasks::create(&staged,&o,&"b".repeat(32),"Changed after inspection").unwrap();
        assert_eq!(schedule(&source,&preview.ticket),Err(TaskError::Conflict));
        assert_eq!(startup(&source).unwrap(),path);
        fs::remove_dir_all(source).unwrap();
    }
}
fn verify(path:&Path)->Result<(),TaskError>{
    let(db,_)=connect(path)?;
    if db.scalar("PRAGMA integrity_check")?!="ok" || !db.query("PRAGMA foreign_key_check",&[])?.is_empty(){return Err(bad())}
    let cache=inbox::open(path)?;
    if cache.scalar("PRAGMA integrity_check")?!="ok" {return Err(bad())} Ok(())
}
fn select_account(bundle:&mut Bundle,o:&TaskOwner)->Result<(),TaskError>{
    o.validate()?;
    if bundle.format!=1||bundle.cache.len()!=CACHE.len(){return Err(bad())}
    bundle.accounts.retain(|s|s.project==o.project_ref&&s.user==o.user_id);
    if bundle.accounts.len()!=1{return Err(bad())}
    let belongs=|r:&Vec<String>|r.first()==Some(&o.project_ref)&&r.get(1)==Some(&o.user_id);
    bundle.guards.retain(belongs);
    for rows in &mut bundle.cache{rows.retain(belongs)}
    backup::normalize(&mut bundle.accounts[0]);
    backup::validate(&bundle.accounts[0],o)
}

fn empty_destination(path:&Path)->Result<bool,TaskError>{
    let cache=inbox::open(path)?;
    let ct=Transaction::begin(&cache)?;
    let (db,_)=connect(path)?;
    let tx=Transaction::begin(&db)?;
    let empty=backup::owners(&db)?.is_empty()&&cache.scalar("SELECT count(*) FROM outbound")?=="0"
        &&cache.scalar("SELECT count(*) FROM inbox_records")?=="0";
    tx.commit()?;ct.commit()?;
    Ok(empty)
}
fn recovery_target(path:&Path)->Result<(bool,bool),TaskError>{
    match empty_destination(path){
        Ok(empty)=>Ok((empty,false)),
        Err(TaskError::Storage(StorageError::Corrupt))=>Ok((true,true)),
        Err(e)=>Err(e)
    }
}
pub fn activate_empty(root:&Path,path:&Path,o:&TaskOwner,ticket:&str,damaged:bool)->Result<(),TaskError>{
    o.validate()?;
    if !valid_id(ticket)||recovery_target(path)?!=(true,damaged){return Err(TaskError::Conflict)}
    let staged=root.join("restored").join(ticket).join("personal-os.sqlite3");
    let (db,_)=connect(&staged)?;
    if backup::owners(&db)?.iter().any(|r|r[0]!=o.project_ref||r[1]!=o.user_id){return Err(TaskError::Conflict)}
    drop(db);
    schedule(root,ticket)
}

pub fn inspect_dialog(root:&Path,path:&Path,owner:&TaskOwner,password:String,active:impl Fn()->Result<(),TaskError>)->Result<Option<Preview>,TaskError>{
    let password=Zeroizing::new(password);
    let Some(source)=rfd::FileDialog::new().set_title("Metis yedeğini seç").add_filter("Metis yedeği",&["metisportable"]).pick_file() else{return Ok(None)};
    let plain=unseal(&read_bounded(&source)?,password.as_bytes())?;
    let mut bundle:Bundle=serde_json::from_slice(&plain).map_err(|_|bad())?;
    select_account(&mut bundle,owner)?;
    active()?;
    // Only a fresh profile can adopt the complete journal pair. Existing accounts use
    // the usual digest-checked per-account restore with a safety copy and recovery guard.
    let (replace,damaged)=recovery_target(path)?;
    if replace{
        let mut preview=install(root,bundle)?;
        preview.damaged=damaged;
        return Ok(Some(preview))
    }
    if !bundle.cache[2].is_empty(){return Err(TaskError::RecoveryRequired)}
    let s=&bundle.accounts[0];
    let local=backup::import_preview(path,owner,s)?;
    let records=s.tables.iter().map(Vec::len).sum();
    Ok(Some(Preview{damaged:false,ticket:String::new(),accounts:1,records,pending:0,local:Some(local)}))
}
pub fn schedule(root:&Path,ticket:&str)->Result<(),TaskError>{
    if !valid_id(ticket){return Err(bad())}
    let dir=root.join("restored").join(ticket); let path=dir.join("personal-os.sqlite3");
    verify(&path)?;
    if read_bounded(&dir.join("ready"))? != signature(&path)?.as_bytes(){return Err(TaskError::Conflict)}
    let temp=root.join(format!("pending-{}.tmp",hex_id())); write_new(&temp,ticket.as_bytes())?;
    replace(&temp,&root.join("pending-restore"))?; Ok(())
}
// Caller holds a device-wide exclusive file handle for the entire process lifetime.
pub fn startup(root:&Path)->Result<PathBuf,TaskError>{
    let pending=root.join("pending-restore");
    if pending.try_exists().map_err(|_|StorageError::Unavailable)?{
        let ticket=String::from_utf8(read_bounded(&pending)?).map_err(|_|bad())?;
        if !valid_id(&ticket){return Err(bad())}
        let dir=root.join("restored").join(&ticket); let path=dir.join("personal-os.sqlite3");
        verify(&path)?;
        if read_bounded(&dir.join("ready"))?!=signature(&path)?.as_bytes(){return Err(TaskError::Conflict)}
        replace(&pending,&root.join("active-storage"))?;
    }
    active_path(root)
}

fn active_path(root:&Path)->Result<PathBuf,TaskError>{
    let active=root.join("active-storage");
    let restored=active.try_exists().map_err(|_|StorageError::Unavailable)?;
    let directory=if restored{
        let ticket=String::from_utf8(read_bounded(&active)?).map_err(|_|bad())?;
        if !valid_id(&ticket){return Err(bad())} root.join("restored").join(ticket)
    }else{root.join("storage")};
    let path=directory.join("personal-os.sqlite3");
    if restored&&!path.is_file(){return Err(StorageError::Corrupt.into())}
    Ok(path)
}

// A failed staged restore must not trap the user in a startup loop. Only
// detach its marker on explicit consent, after checking the previous store.
pub fn start_or_recover(root:&Path,confirm:impl FnOnce()->bool)->Result<PathBuf,TaskError>{
    let pending=root.join("pending-restore");
    match startup(root){
        Ok(path)=>Ok(path),
        Err(error)=>{
            if !pending.is_file(){return Err(error)}
            let previous=active_path(root)?;
            if !previous.is_file()||!confirm(){return Err(error)}
            super::open_storage(&previous)?;
            let saved=root.join(format!("interrupted-{}.restore",hex_id()));
            replace(&pending,&saved)?;
            Ok(previous)
        }
    }
}
pub(super) fn replace(source:&Path,target:&Path)->Result<(),TaskError>{
    use std::os::windows::ffi::OsStrExt;
    #[link(name="kernel32")] extern "system" {fn MoveFileExW(a:*const u16,b:*const u16,flags:u32)->i32;}
    // Use the extended Windows path of the directory, even when the destination
    // does not yet exist. The account hash can push a schedule path past MAX_PATH.
    let parent=source.parent().ok_or(StorageError::Unavailable)?;
    if target.parent()!=Some(parent){return Err(StorageError::Unavailable.into())}
    let dir=fs::canonicalize(parent).map_err(|_|StorageError::Unavailable)?;
    let wide=|file:&Path|->Result<Vec<u16>,TaskError>{
        Ok(dir.join(file.file_name().ok_or(StorageError::Unavailable)?)
            .as_os_str().encode_wide().chain(Some(0)).collect())
    };
    let a=wide(source)?;
    let b=wide(target)?;
    // Same-volume atomic pointer replacement with write-through; source databases stay untouched.
    if unsafe{MoveFileExW(a.as_ptr(),b.as_ptr(),1|8)}==0{return Err(StorageError::Unavailable.into())} Ok(())
}
