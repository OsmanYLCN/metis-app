use super::{connect, files, inbox, planning, sqlite::{Connection,Transaction},tasks::{TaskError,TaskOwner}};
use serde_json::{json,Value};
use base64::{Engine,engine::general_purpose::STANDARD};
use windows::{Data::Pdf::{PdfDocument,PdfPageRenderOptions},Storage::Streams::{InMemoryRandomAccessStream,DataReader,DataWriter},Graphics::Imaging::{BitmapDecoder,BitmapEncoder},Media::Ocr::OcrEngine,Win32::System::WinRT::{RoInitialize,RoUninitialize,RO_INIT_MULTITHREADED}};

fn bad()->TaskError{TaskError::InvalidInput}
fn valid(id:&str,p:&Value)->bool{
    if !planning::id(id)||p.to_string().len()>350000{return false}
    let field=|key:&str|p[key].as_str().unwrap_or("");
    if !matches!(field("kind"),"person"|"link"|"document")||field("title").trim().is_empty()
        ||field("title").chars().count()>250||!p["favorite"].is_boolean()||!p["read"].is_boolean()
        ||!["title","person","category","email","phone","notes","address","birthday","due","previous","ocr"].iter()
            .all(|k|p[*k].as_str().is_some_and(|s|s.chars().count()<=match *k{"ocr"=>60000,"notes"=>5000,"address"=>4096,_=>250}&&!s.contains('\0')))
        ||!["birthday","due"].iter().all(|k|field(k).is_empty()||inbox::valid_day(field(k)))
        ||!["previous","person"].iter().all(|k|field(k).is_empty()||(field(k)!=id&&planning::id(field(k)))){return false}
    if field("kind")=="link"&&!tauri::Url::parse(field("address")).is_ok_and(|u|matches!(u.scheme(),"https"|"http")&&u.has_host()&&u.username().is_empty()&&u.password().is_none()){return false}
    p["links"].as_array().is_some_and(|rows|rows.len()<=40&&rows.iter().all(|r|
        r["id"].as_str().is_some_and(planning::id)&&r["title"].as_str().is_some_and(|v|v.chars().count()<=300)
        &&matches!(r["kind"].as_str(),Some("note"|"task"|"project"|"event"|"goal"|"file"))))
}

pub(super) fn read(db:&Connection,o:&TaskOwner)->Result<Vec<Value>,TaskError>{
    let mut result=vec![];
    for row in db.query("SELECT d.id,d.payload,coalesce(json_extract(f.payload,'$.title'),''),coalesce(json_extract(f.payload,'$.lifecycle'),'') FROM directory_items d LEFT JOIN file_records f ON f.project_ref=d.project_ref AND f.user_id=d.user_id AND f.id=d.id AND f.kind='file' WHERE d.project_ref=?1 AND d.user_id=?2 ORDER BY d.id",&[&o.project_ref,&o.user_id])?{
        let mut p:Value=serde_json::from_str(&row[1]).map_err(|_|bad())?;
        if !valid(&row[0],&p){return Err(bad())}
        let digest=inbox::digest(&p)?;
        p["id"]=json!(row[0]);p["digest"]=json!(digest);
        if p["kind"]=="document"{
            if row[3]!="active"{continue}
            p["title"]=json!(row[2]);
        }
        result.push(p);
    }
    Ok(result)
}
fn apply(db:&Connection,o:&TaskOwner,id:&str,digest:&str,p:Option<Value>)->Result<Vec<Value>,TaskError>{
    o.validate()?;
    let tx=Transaction::begin(db)?;
    if !id.is_empty(){
        if !planning::id(id){return Err(bad())}
        let rows=db.query("SELECT payload FROM directory_items WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;
        let prior=rows.first().map(|r|serde_json::from_str::<Value>(&r[0])).transpose().map_err(|_|bad())?;
        if prior.as_ref().map(inbox::digest).transpose()?.unwrap_or_default()!=digest{return Err(TaskError::Conflict)}
        if let Some(mut payload)=p{
            if !valid(id,&payload)||prior.is_some_and(|old|old["kind"]!=payload["kind"]){return Err(bad())}
            let obj=payload.as_object_mut().ok_or_else(bad)?;
            obj.remove("id");obj.remove("digest");
            db.query("INSERT INTO directory_items VALUES(?1,?2,?3,?4) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET payload=excluded.payload",
                &[&o.project_ref,&o.user_id,id,&payload.to_string()])?;
        }else{
            db.query("DELETE FROM directory_items WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;
            db.query("UPDATE directory_items SET payload=json_set(payload,'$.person','') WHERE project_ref=?1 AND user_id=?2 AND json_extract(payload,'$.person')=?3",&[&o.project_ref,&o.user_id,id])?;
        }
    }
    let result=read(db,o)?;
    tx.commit()?;
    Ok(result)
}
#[tauri::command]
pub async fn directory_items(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,payload:Option<Value>)->Result<Vec<Value>,TaskError>{
    let path=crate::data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move||apply(&connect(&path)?.0,&owner,&id,&digest,payload)).await.map_err(|_|bad())?
}
#[tauri::command]
pub async fn file_drop(app:tauri::AppHandle,owner:TaskOwner,title:String,content:String,folder:Option<String>,note:Option<String>)->Result<Value,TaskError>{
    let path=crate::data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move||{
        owner.validate()?;
        if content.len()>files::MAX*4/3+4{return Err(bad())}
        let data=STANDARD.decode(content).map_err(|_|bad())?;
        if data.len()>files::MAX{return Err(bad())}
        let id=connect(&path)?.0.scalar("SELECT lower(hex(randomblob(16)))")?;
        files::ingest(&path,&owner,&id,&title,&data,folder.as_deref(),note.as_deref())
    }).await.map_err(|_|bad())?
}
struct Apartment;
impl Drop for Apartment{fn drop(&mut self){unsafe{RoUninitialize()}}}
fn extract(bytes:&[u8],pdf:bool,index:u32,ocr:bool)->windows::core::Result<Value>{
    unsafe{RoInitialize(RO_INIT_MULTITHREADED)?};
    let _guard=Apartment;
    let stream=InMemoryRandomAccessStream::new()?;
    let writer=DataWriter::CreateDataWriter(&stream.GetOutputStreamAt(0)?)?;
    writer.WriteBytes(bytes)?;
    writer.StoreAsync()?.join()?;
    writer.DetachStream()?;
    stream.Seek(0)?;
    let mut pages=1;
    let image=if pdf{
        let document=PdfDocument::LoadFromStreamAsync(&stream)?.join()?;
        pages=document.PageCount()?;
        let page=document.GetPage(index)?;
        let dimensions=page.Size()?;
        let scale=1800.0/dimensions.Width.max(dimensions.Height);
        let options=PdfPageRenderOptions::new()?;
        options.SetDestinationWidth(((dimensions.Width*scale) as u32).clamp(1,1800))?;
        options.SetDestinationHeight(((dimensions.Height*scale) as u32).clamp(1,1800))?;
        options.SetBitmapEncoderId(BitmapEncoder::PngEncoderId()?)?;
        let output=InMemoryRandomAccessStream::new()?;
        page.RenderWithOptionsToStreamAsync(&output,&options)?.join()?;
        output.Seek(0)?;
        output
    }else{stream};
    if ocr{
        let decoder=BitmapDecoder::CreateAsync(&image)?.join()?;
        let max=OcrEngine::MaxImageDimension()?;
        if decoder.PixelWidth()?>max||decoder.PixelHeight()?>max||decoder.PixelHeight()? as u64*decoder.PixelWidth()? as u64>24000000{return Ok(json!({"large":true}))}
        let bitmap=decoder.GetSoftwareBitmapAsync()?.join()?;
        let engine=OcrEngine::TryCreateFromUserProfileLanguages()?;
        let text=engine.RecognizeAsync(&bitmap)?.join()?.Text()?.to_string();
        return Ok(json!({"pages":pages,"text":text.chars().take(60000).collect::<String>()}))
    }
    let size=image.Size()?;
    if size>16000000{return Ok(json!({"large":true}))}
    let reader=DataReader::CreateDataReader(&image.GetInputStreamAt(0)?)?;
    reader.LoadAsync(size as u32)?.join()?;
    let mut data=vec![0;size as usize];
    reader.ReadBytes(&mut data)?;
    Ok(json!({"pages":pages,"image":STANDARD.encode(data)}))
}
#[tauri::command]
pub async fn file_extract(app:tauri::AppHandle,owner:TaskOwner,id:String,page:u32,ocr:bool)->Result<Value,TaskError>{
    let path=crate::data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move||{
        let data=files::verify(&path,&owner,&id)?;
        let pdf=data.starts_with(b"%PDF-");
        if !pdf&&!ocr{return Err(bad())}
        extract(&data,pdf,page,ocr).map_err(|_|bad())
    }).await.map_err(|_|bad())?
}

#[test]
fn scoped_directory_and_ocr(){
    let path=std::env::temp_dir().join(format!("metis-f1-{}-{}.db",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    let o=TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()};
    let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
    let id="11111111111111111111111111111111";
    files::ingest(&path,&o,id,"test.txt",b"demo",None,None).unwrap();
    let (db,_)=connect(&path).unwrap();
    let p=json!({"title":"test.txt","kind":"document","ocr":"İstanbul","links":[],"person":"","notes":"","category":"","favorite":false,"read":false,"address":"","email":"","phone":"","birthday":"","due":"2026-12-10","previous":""});
    assert!(apply(&db,&o,id,"",Some(p.clone())).is_ok());
    let page=super::notifications::page(&path,&o,"2026-12-07","2026-12-14","","document","new",0).unwrap();
    assert_eq!(page.week_count,1);assert_eq!(page.items[0].id,id);
    assert!(apply(&db,&o,id,"",Some(p)).is_err());
    assert!(read(&db,&other).unwrap().is_empty());
    let snapshot=super::backup::collect(&db,&o).unwrap();
    let tx=Transaction::begin(&db).unwrap();
    super::backup::install(&db,&o,&snapshot).unwrap();
    tx.commit().unwrap();
    assert_eq!(read(&db,&o).unwrap()[0]["ocr"],"İstanbul");
    drop(db);
    assert_eq!(files::list(&path,&o,"all","","istanbul",false,0,None,files::ListOptions::default()).unwrap()["total"],1);
    let _=std::fs::remove_file(path);
}

#[test]
fn local_pdf_render(){
    let text="BT /F1 28 Tf 22 45 Td (METIS TEST) Tj ET";
    let mut pdf="%PDF-1.4\n".to_string();
    let mut index=String::new();
    for (n,body) in [
        "<< /Type /Catalog /Pages 2 0 R >>".to_string(),
        "<< /Type /Pages /Count 1 /Kids [3 0 R] >>".into(),
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 250 120] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>".into(),
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into(),
        format!("<< /Length {} >>\nstream\n{text}\nendstream",text.len())
    ].iter().enumerate(){
        index.push_str(&format!("{:010} 00000 n \n",pdf.len()));
        pdf.push_str(&format!("{} 0 obj\n{body}\nendobj\n",n+1));
    }
    pdf.push_str(&format!("xref\n0 6\n0000000000 65535 f \n{index}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{}\n%%EOF",pdf.len()));
    let rendered=extract(pdf.as_bytes(),true,0,false).unwrap();
    assert_eq!(rendered["pages"],1);
    assert!(rendered["image"].as_str().unwrap().starts_with("iVBOR"));
    match extract(pdf.as_bytes(),true,0,true){
        Ok(v)=>println!("OCR fixture: {}",v["text"]),
        Err(e)=>println!("OCR unavailable: {e}")
    }
}
