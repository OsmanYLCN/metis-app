//! Delegated calendar access. No bearer token or arbitrary request URL crosses IPC.
use crate::{assistant_device::request,session_vault::SessionVault,storage::tasks::TaskOwner};
use serde_json::{Value,json};
use sha2::{Sha256,Digest};
use base64::{Engine,engine::general_purpose::URL_SAFE_NO_PAD as B64};
use std::{time::{Instant,Duration},net::TcpListener,io::{BufRead,BufReader,Write,Read}};
use tauri::Url;
type Result<T>=std::result::Result<T,&'static str>;
const FORM:&str="application/x-www-form-urlencoded";
fn field<'a>(v:&'a Value,k:&str)->Result<&'a str>{v[k].as_str().filter(|s|!s.is_empty()).ok_or("response")}
fn address(s:&str)->Result<Url>{Url::parse(s).map_err(|_|"response")}
fn random()->Result<String>{
 let mut buf=[0;32];getrandom::fill(&mut buf).map_err(|_|"storage")?;Ok(B64.encode(buf))
}
fn authorize(google:bool,client:&str,write:bool)->Result<Value>{
 let (id,secret)=if google{
    let path=rfd::FileDialog::new().add_filter("Google Desktop OAuth",&["json"]).pick_file().ok_or("cancel")?;
    let raw=std::fs::File::open(path).map_err(|_|"config")?;
    let conf:Value=serde_json::from_reader(raw.take(65536)).map_err(|_|"config")?;
    let installed=&conf["installed"];
    let id=field(installed,"client_id").map_err(|_|"config")?;
    if !id.ends_with(".apps.googleusercontent.com"){return Err("config")}
    (id.to_owned(),field(installed,"client_secret").map_err(|_|"config")?.to_owned())
 }else{
    if client.len()!=36||!client.bytes().enumerate().all(|(i,c)|if matches!(i,8|13|18|23){c==b'-'}else{c.is_ascii_hexdigit()}){return Err("config")}
    (client.to_owned(),String::new())
 };
 let socket=TcpListener::bind("127.0.0.1:0").map_err(|_|"callback")?;
 socket.set_nonblocking(true).map_err(|_|"callback")?;
 let port=socket.local_addr().map_err(|_|"callback")?.port();
 let redirect=format!("http://{}:{port}/",if google{"127.0.0.1"}else{"localhost"});
 let verifier=random()?;
 let state=random()?;
 let challenge=B64.encode(Sha256::digest(verifier.as_bytes()));
 let mut url=address(if google{"https://accounts.google.com/o/oauth2/v2/auth"}else{"https://login.microsoftonline.com/common/oauth2/v2.0/authorize"})?;
 let scope=match (google,write){
    (true,true)=>"https://www.googleapis.com/auth/calendar.events",
    (true,false)=>"https://www.googleapis.com/auth/calendar.events.readonly",
    (false,true)=>"offline_access https://graph.microsoft.com/Calendars.ReadWrite",
    _=>"offline_access https://graph.microsoft.com/Calendars.Read"
 };
 url.query_pairs_mut().extend_pairs([("client_id",id.as_str()),("scope",scope),("response_type","code"),("redirect_uri",&redirect),("state",&state),("code_challenge",&challenge),("code_challenge_method","S256"),("prompt","consent")]);
 if google{url.query_pairs_mut().append_pair("access_type","offline");}
 crate::bookmark::open_bookmark(url.to_string()).map_err(|_|"callback")?;
 let started=Instant::now();
 while started.elapsed()<Duration::from_secs(150){
    let Ok((mut stream,_))=socket.accept() else{std::thread::sleep(Duration::from_millis(120));continue};
    stream.set_nonblocking(false).map_err(|_|"callback")?;
    stream.set_read_timeout(Some(Duration::from_secs(2))).map_err(|_|"callback")?;
    let mut line=String::new();
    if BufReader::new((&stream).take(16384)).read_line(&mut line).is_err(){continue}
    let Some(query)=line.strip_prefix("GET /?").and_then(|s|s.split_once(' ')).map(|p|p.0) else{continue};
    let Ok(reply)=address(&format!("{redirect}?{query}")) else{continue};
    let pairs=reply.query_pairs().collect::<std::collections::HashMap<_,_>>();
    if pairs.get("state").map(|s|s.as_ref())!=Some(state.as_str()){continue}
    let _=stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nMetis'e geri donebilirsiniz.");
    let code=pairs.get("code").ok_or("denied")?;
    return Ok(json!({"client":id,"secret":secret,"code":code,"redirect":redirect,"verifier":verifier,"write":write,"account":random()?}));
 }
 Err("timeout")
}
fn token(google:bool,v:&mut Value,vault:&SessionVault)->Result<String>{
 let mut form=address("https://localhost/")?;
 form.query_pairs_mut().append_pair("client_id",field(v,"client")?);
 if google{form.query_pairs_mut().append_pair("client_secret",field(v,"secret")?);}
 if let Some(code)=v["code"].as_str(){
    form.query_pairs_mut().extend_pairs([("grant_type","authorization_code"),("code",code),("code_verifier",field(v,"verifier")?),("redirect_uri",field(v,"redirect")?)]);
 }else{
    form.query_pairs_mut().extend_pairs([("grant_type","refresh_token"),("refresh_token",field(v,"refresh")?)]);
 }
 let (host,path)=if google{("oauth2.googleapis.com","/token")}else{("login.microsoftonline.com","/common/oauth2/v2.0/token")};
 let data=request(host,path,"POST",form.query().ok_or("auth")?,FORM,None)?;
 let access=field(&data,"access_token")?;
 if data["refresh_token"].is_string(){v["refresh"]=data["refresh_token"].clone()}
 field(v,"refresh").map_err(|_|"auth")?;
 for k in ["code","verifier","redirect"]{v.as_object_mut().ok_or("auth")?.remove(k);}
 vault.save(v.to_string().as_bytes()).map_err(|_|"storage")?;
 Ok(access.to_owned())
}
fn api(google:bool)->&'static str{if google{"www.googleapis.com"}else{"graph.microsoft.com"}}
fn endpoint(google:bool)->&'static str{if google{"/calendar/v3/calendars/primary/events"}else{"/v1.0/me/calendar/events"}}
fn read(google:bool,token:&str,from:&str,to:&str)->Result<Value>{
 let start:jiff::civil::Date=from.parse().map_err(|_|"date")?;
 let end:jiff::civil::Date=to.parse().map_err(|_|"date")?;
 if end<start||start.until(end).map_err(|_|"date")?.get_days()>370{return Err("date")}
 let low=format!("{}T00:00:00Z",start.yesterday().map_err(|_|"date")?);
 let high=format!("{}T23:59:59Z",end.tomorrow().map_err(|_|"date")?);
 let host=api(google);
 let path=if google{endpoint(true)}else{"/v1.0/me/calendarView"};
 let mut url=address(&format!("https://{host}{path}"))?;
 if google{url.query_pairs_mut().extend_pairs([("timeMin",low.as_str()),("timeMax",&high),("singleEvents","true"),("maxResults","200"),("fields","nextPageToken,items(id,status,summary,start,end)")]);}
 else{url.query_pairs_mut().extend_pairs([("startDateTime",low.as_str()),("endDateTime",&high),("$top","200"),("$select","id,subject,start,end,isAllDay,isCancelled")]);}
 let original=url.clone();
 let mut events=vec![];
 for _ in 0..20 {
    let page=request(host,&format!("{}?{}",url.path(),url.query().ok_or("response")?),"GET","","application/json",Some(token.as_bytes()))?;
    for e in page[if google{"items"}else{"value"}].as_array().ok_or("response")?{
        if e["status"]=="cancelled"||e["isCancelled"]==true{continue}
        let all=e["start"]["date"].is_string()||e["isAllDay"]==true;
        let k=if google&&all{"date"}else{"dateTime"};
        let id=format!("{:x}",Sha256::digest(field(e,"id")?));
        events.push(json!({"id":id,"title":e[if google{"summary"}else{"subject"}],"start":field(&e["start"],k)?,"end":field(&e["end"],k)?,"all":all}));
    }
    if google{
        let Some(next)=page["nextPageToken"].as_str()else{return Ok(json!(events))};
        url=original.clone();url.query_pairs_mut().append_pair("pageToken",next);
    }else{
        let Some(next)=page["@odata.nextLink"].as_str()else{return Ok(json!(events))};
        url=address(next)?;
        if url.origin()!=original.origin()||!url.path().eq_ignore_ascii_case(path)||url.fragment().is_some(){return Err("response")}
    }
 }
 Err("limit")
}
fn publish(google:bool,token:&str,event:&Value,account:&str)->Result<()>{
 let title=field(event,"title")?;
 let id=field(event,"id")?;
 if title.chars().count()>500||id.len()!=32||!id.bytes().all(|c|c.is_ascii_hexdigit()){return Err("date")}
 let day:jiff::civil::Date=field(event,"eventDate")?.parse().map_err(|_|"date")?;
 let all=event["startTime"].is_null();
 let (start,end)=if all{
   (format!("{day}T00:00:00"),format!("{}T00:00:00",day.tomorrow().map_err(|_|"date")?))
 }else{
   let clock=|key:&str|->Result<jiff::civil::Time>{format!("{}:00",field(event,key)?).parse().map_err(|_|"date")};
   let a=clock("startTime")?;let b=clock("endTime")?;
   if b<=a{return Err("date")}
   (format!("{day}T{a}"),format!("{day}T{b}"))
 };
 let zone=jiff::tz::TimeZone::get(field(event,"zone")?).map_err(|_|"date")?;
 let stamp=|s:&str|->Result<Value>{
   if all&&google{return Ok(json!({"date":&s[..10]}))}
   let dt=s.parse::<jiff::civil::DateTime>().map_err(|_|"date")?;
   let utc=if all{s.to_string()}else{zone.to_ambiguous_zoned(dt).unambiguous().map_err(|_|"date")?.timestamp().to_string()};
   if google{Ok(json!({"dateTime":utc}))}else{Ok(json!({"dateTime":utc.trim_end_matches('Z'),"timeZone":"UTC"}))}
 };
 let uid=format!("{:x}",Sha256::digest(format!("{account}:{id}")))[..32].to_string();
 let body=if google{json!({"id":uid,"summary":title,"start":stamp(&start)?,"end":stamp(&end)?})}
 else{json!({"transactionId":uid,"subject":title,"start":stamp(&start)?,"end":stamp(&end)?,"isAllDay":all})};
 request(api(google),endpoint(google),"POST",&body.to_string(),"application/json",Some(token.as_bytes()))?;
 Ok(())
}

#[tauri::command]
pub async fn linked_calendar(app:tauri::AppHandle,owner:TaskOwner,provider:String,op:String,args:Value)->Result<Value>{
 owner.validate().map_err(|_|"owner")?;
 let google=match provider.as_str(){"google"=>true,"outlook"=>false,_=>return Err("config")};
 let directory=crate::data_path(&app).map_err(|_|"storage")?.parent().ok_or("storage")?.join("calendars").join(provider).join(&owner.user_id);
 let project=owner.project_ref.clone();
 let check=move||crate::desktop_runtime::status(&app,&owner).map(|_|()).map_err(|_|"owner");
 tauri::async_runtime::spawn_blocking(move||{
    check()?;
    let vault=SessionVault::new(&directory,&project).map_err(|_|"storage")?;
    if op=="status"{return Ok(json!(vault.load().map_err(|_|"storage")?.is_some()))}
    let _guard=vault.lock().map_err(|_|"busy")?;
    if op=="disconnect"{vault.clear().map_err(|_|"storage")?;return Ok(Value::Null)}
    if !matches!(op.as_str(),"connect"|"publish"|"sync"){return Err("config")}
    let mut v:Value=if op=="connect"{
        authorize(google,args["client"].as_str().unwrap_or(""),args["write"]==true)?
    }else{
        let secret=vault.load().map_err(|_|"storage")?.ok_or("missing")?;
        serde_json::from_slice(secret.bytes()).map_err(|_|"storage")?
    };
    check()?;
    let access=zeroize::Zeroizing::new(token(google,&mut v,&vault)?);
    check()?;
    match op.as_str(){
        "connect"=>Ok(Value::Null),
        "sync"=>Ok(json!({"events":read(google,&access,field(&args,"from")?,field(&args,"to")?)?,"write":v["write"]})),
        "publish" if v["write"]==true&&args["confirmed"]==true=>{
            publish(google,&access,&args["event"],field(&v,"account")?)?;Ok(Value::Null)
        }
        _=>Err("denied")
    }
 }).await.map_err(|_|"storage")?
}
