use crate::{data_path,storage::{self,desktop::Preferences,tasks::{TaskOwner,TaskError}}};
use serde_json::{Value,json};
use std::sync::{Mutex,atomic::{AtomicBool,AtomicU64,Ordering}};
use tauri::Manager;
use tauri_plugin_notification::NotificationExt;

#[derive(Clone)]struct Session{owner:TaskOwner,expires:i64,sequence:u64}
#[derive(Default)]struct State{session:Option<Session>,paused:bool,last_check:i64,last_error:String,last_report:Value,next_run:i64}
#[derive(Default)]pub struct DesktopRuntime{state:Mutex<State>,sequence:AtomicU64,close_to_tray:AtomicBool,tray:AtomicBool,stopping:AtomicBool}
fn unavailable()->TaskError{storage::StorageError::Unavailable.into()}
fn current(state:&State,o:&TaskOwner)->bool{state.session.as_ref().is_some_and(|s|s.expires>jiff::Timestamp::now().as_millisecond()&&s.owner.project_ref==o.project_ref&&s.owner.user_id==o.user_id)}
pub fn bind(app:&tauri::AppHandle,owner:Option<TaskOwner>,expires:i64,sequence:u64)->Result<(),TaskError>{
 let rt=app.state::<DesktopRuntime>();if sequence<rt.sequence.fetch_max(sequence,Ordering::SeqCst){return Ok(())}let now=jiff::Timestamp::now().as_millisecond();
 if let Some(o)=&owner{o.validate()?;if expires<=now||expires>now+604800000{return Err(TaskError::InvalidInput)}}
 let mut state=rt.state.lock().map_err(|_|unavailable())?;if sequence<rt.sequence.load(Ordering::SeqCst){return Ok(())}let same=match(&state.session,&owner){(Some(s),Some(o))=>s.owner.project_ref==o.project_ref&&s.owner.user_id==o.user_id,_=>false};
 if !same{state.last_check=0;state.last_error.clear();state.last_report=Value::Null;state.next_run=0;rt.close_to_tray.store(false,Ordering::SeqCst)}state.session=owner.map(|owner|Session{owner,expires,sequence});Ok(())
}
pub fn status(app:&tauri::AppHandle,o:&TaskOwner)->Result<Value,TaskError>{let rt=app.state::<DesktopRuntime>();let state=rt.state.lock().map_err(|_|unavailable())?;if !current(&state,o){return Err(TaskError::Conflict)}Ok(json!({"paused":state.paused,"lastCheck":state.last_check,"error":state.last_error,"report":state.last_report,"trayAvailable":rt.tray.load(Ordering::SeqCst),"development":cfg!(debug_assertions)}))}
pub fn config(app:&tauri::AppHandle,o:&TaskOwner,p:Option<Preferences>,expected:Option<&str>)->Result<Value,TaskError>{let rt=app.state::<DesktopRuntime>();let mut state=rt.state.lock().map_err(|_|unavailable())?;if !current(&state,o){return Err(TaskError::Conflict)}let path=data_path(app)?;let updating=p.is_some();let result=storage::desktop::config(&path,o,p,expected)?;rt.close_to_tray.store(result["preferences"]["closeToTray"]==true,Ordering::SeqCst);if updating{state.next_run=0;}Ok(result)}
pub fn pause(app:&tauri::AppHandle,o:&TaskOwner,paused:bool)->Result<(),TaskError>{let rt=app.state::<DesktopRuntime>();let mut state=rt.state.lock().map_err(|_|unavailable())?;if !current(&state,o){return Err(TaskError::Conflict)}state.paused=paused;state.next_run=0;Ok(())}
pub fn retry(app:&tauri::AppHandle,o:&TaskOwner,id:&str)->Result<(),TaskError>{let rt=app.state::<DesktopRuntime>();let mut state=rt.state.lock().map_err(|_|unavailable())?;if !current(&state,o){return Err(TaskError::Conflict)}storage::desktop::retry(&data_path(app)?,o,id)?;state.next_run=0;Ok(())}
pub fn test(app:&tauri::AppHandle,o:&TaskOwner)->Result<(),TaskError>{let rt=app.state::<DesktopRuntime>();let state=rt.state.lock().map_err(|_|unavailable())?;if !current(&state,o){return Err(TaskError::Conflict)}let p=storage::desktop::preferences(&data_path(app)?,o)?;if !p.notifications||state.paused||p.quiet_at(jiff::Timestamp::now())?{return Err(TaskError::InvalidInput)}app.notification().builder().title("Metis · Test bildirimi").body("Bildirim altyapısı hazır. Bu deneme kişisel veri içermez.").show().map_err(|_|unavailable())}
fn show(app:&tauri::AppHandle){if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.unminimize();let _=w.set_focus();}}
fn request_exit(app:&tauri::AppHandle){show(app);if let Some(w)=app.get_webview_window("main"){let _=w.eval("window.dispatchEvent(new Event('metis-request-exit'));");}}
pub fn exit(app:&tauri::AppHandle)->Result<(),TaskError>{let rt=app.state::<DesktopRuntime>();rt.stopping.store(true,Ordering::SeqCst);{let mut state=rt.state.lock().map_err(|_|unavailable())?;state.session=None;}app.exit(0);Ok(())}
pub fn window_event(window:&tauri::Window,event:&tauri::WindowEvent){if window.label()!="main"{return}if let tauri::WindowEvent::CloseRequested{api,..}=event{let app=window.app_handle();let rt=app.state::<DesktopRuntime>();if rt.stopping.load(Ordering::SeqCst){return}api.prevent_close();if rt.close_to_tray.load(Ordering::SeqCst)&&rt.tray.load(Ordering::SeqCst){if window.hide().is_err(){request_exit(app)}}else{request_exit(app)}}}
pub fn setup(app:&tauri::AppHandle)->tauri::Result<()>{
 use tauri::{menu::{Menu,MenuItem},tray::{TrayIconBuilder,TrayIconEvent,MouseButton,MouseButtonState}};
 app.manage(DesktopRuntime::default());
 let open=MenuItem::with_id(app,"open","Metis'i aç",true,None::<&str>)?;let pause=MenuItem::with_id(app,"pause","Arka planı duraklat / sürdür",true,None::<&str>)?;let quit=MenuItem::with_id(app,"quit","Metis'ten tamamen çık",true,None::<&str>)?;
 let menu=Menu::with_items(app,&[&open,&pause,&quit])?;
 let mut tray=TrayIconBuilder::with_id("metis").tooltip("Metis · Oturum bekleniyor").menu(&menu).show_menu_on_left_click(false).on_menu_event(|app,event|match event.id.as_ref(){"open"=>show(app),"quit"=>{let app=app.clone();std::thread::spawn(move||{if rfd::MessageDialog::new().set_title("Metis'ten çık").set_description("Metis tamamen kapatılsın mı? Kaydedilmemiş değişiklikler kaybolur; arka plan çalışması durur.").set_buttons(rfd::MessageButtons::YesNo).show()==rfd::MessageDialogResult::Yes{let _=exit(&app);}});},"pause"=>{if let Ok(mut state)=app.state::<DesktopRuntime>().state.lock(){state.paused=!state.paused;state.next_run=0;}wake_ui(app)},_=>{}}).on_tray_icon_event(|tray,event|{if matches!(event,TrayIconEvent::Click{button:MouseButton::Left,button_state:MouseButtonState::Up,..}){show(tray.app_handle())}});
 if let Some(icon)=app.default_window_icon(){tray=tray.icon(icon.clone())}let ready=tray.build(app).is_ok();app.state::<DesktopRuntime>().tray.store(ready,Ordering::SeqCst);
 let notification_app=app.clone();let _=app.notification().on_action(move |_|{show(&notification_app);if let Some(w)=notification_app.get_webview_window("main"){let _=w.eval("window.dispatchEvent(new Event('metis-open-notifications'));");}});
 let worker_app=app.clone();std::thread::Builder::new().name("metis-desktop-runtime".into()).spawn(move||{
 loop{let rt=worker_app.state::<DesktopRuntime>();if rt.stopping.load(Ordering::SeqCst){break}let changed=tick(&worker_app);if changed{wake_ui(&worker_app)}let tooltip=if let Ok(s)=rt.state.lock(){if s.paused{"Metis · Arka plan duraklatıldı"}else if s.session.as_ref().is_none_or(|s|s.expires<=jiff::Timestamp::now().as_millisecond()){"Metis · Oturum bekleniyor"}else if !s.last_error.is_empty(){"Metis · Arka plan kontrol bekliyor"}else{"Metis · Arka plan hazır"}}else{"Metis"};if let Some(tray)=worker_app.tray_by_id("metis"){let _=tray.set_tooltip(Some(tooltip));}std::thread::sleep(std::time::Duration::from_secs(5));}
 }).map_err(tauri::Error::Io)?;Ok(())
}
fn wake_ui(app:&tauri::AppHandle){if let Some(w)=app.get_webview_window("main"){let _=w.eval("window.dispatchEvent(new Event('metis-native-updated'));");}}
fn tick(app:&tauri::AppHandle)->bool{
 let rt=app.state::<DesktopRuntime>();let Ok(mut state)=rt.state.lock()else{return false};let now=jiff::Timestamp::now();let Some(session)=state.session.clone()else{return false};
 if session.expires<=now.as_millisecond()||state.paused||state.next_run>now.as_second(){return false}state.next_run=now.as_second()+60;state.last_check=now.as_millisecond();state.last_error.clear();state.last_report=Value::Null;
 let result=(||->Result<Value,TaskError>{let path=data_path(app)?;let o=&session.owner;let prefs=storage::desktop::preferences(&path,o)?;rt.close_to_tray.store(prefs.close_to_tray,Ordering::SeqCst);
 let active=||rt.sequence.load(Ordering::SeqCst)==session.sequence&&!rt.stopping.load(Ordering::SeqCst)&&session.expires>jiff::Timestamp::now().as_millisecond();if !active(){return Err(TaskError::Conflict)}
 let automation=storage::automations::run(&path,o,None,None,false,true)?;if !active(){return Err(TaskError::Conflict)}let cadence=storage::cadence::generate(&path,o,None,None,true)?;if !active(){return Err(TaskError::Conflict)}let mut queued=0;
 for notice in storage::desktop::candidates(&path,o,&prefs,now)?{if !active(){break}let title=if prefs.preview{notice.title.clone()}else{"Metis".into()};let body=if prefs.preview{notice.body.clone()}else{"Yeni bir hatırlatman var. Metis'te Bildirimler bölümünü aç.".into()};if storage::desktop::deliver(&path,o,&notice,now,||app.notification().builder().title(title).body(body).show().map_err(|_|()))?{queued+=1}}
 Ok(json!({"automation":automation,"cadence":cadence,"notificationsQueued":queued,"quiet":prefs.quiet_at(now)?}))})();
 match result{Ok(report)=>{state.last_report=report;},Err(TaskError::RecoveryRequired)=>state.last_error="Yedekten dönüş sonrası Veri ve eşitleme ekranından uzlaştırmayı tamamla.".into(),Err(_)=>state.last_error="Arka plan kontrolü tamamlanamadı. Oturumu ve yerel veri alanını kontrol et; sonraki kontrolde yeniden denenecek.".into()};true
}

#[cfg(test)]mod tests{
 use super::*;
 #[test]fn local_lease_expires_and_is_account_scoped(){
  let owner=TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()};let mut state=State::default();assert!(!current(&state,&owner));
  state.session=Some(Session{owner:owner.clone(),expires:jiff::Timestamp::now().as_millisecond()+60000,sequence:1});assert!(current(&state,&owner));
  let other=TaskOwner{project_ref:owner.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};assert!(!current(&state,&other));state.session.as_mut().unwrap().expires=0;assert!(!current(&state,&owner));
 }
}
