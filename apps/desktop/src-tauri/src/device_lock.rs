//! Local screen lock. The verifier is scoped by Windows user, project and account.
use crate::{session_vault::SessionVault,storage::tasks::TaskOwner};
use serde::{Serialize,Deserialize};
use serde_json::{Value,json};
use zeroize::Zeroizing;
use subtle::ConstantTimeEq;
use windows::{Security::Credentials::UI::{UserConsentVerifier, UserConsentVerificationResult},
    Win32::System::WinRT::{IUserConsentVerifierInterop,RoInitialize,RoUninitialize,RO_INIT_MULTITHREADED}};
use tauri::Manager;
type Result<T>=std::result::Result<T,&'static str>;

#[derive(Serialize,Deserialize)]
struct Lock {
    salt:[u8;16],hash:[u8;32],minutes:u16,hello:bool,failures:u8,retry:i64,
}
fn digest(pin:&str,salt:&[u8])->[u8;32]{
    let mut bytes=[0;32];
    pbkdf2::pbkdf2_hmac::<sha2::Sha256>(pin.as_bytes(),salt,600_000,&mut bytes);
    bytes
}
fn verify_windows(handle:isize)->windows::core::Result<bool>{
    unsafe{RoInitialize(RO_INIT_MULTITHREADED)?;}
    let result=(||{
        let interop:IUserConsentVerifierInterop=windows::core::factory::<UserConsentVerifier,IUserConsentVerifierInterop>()?;
        let task:windows_future::IAsyncOperation<UserConsentVerificationResult>=unsafe{
            interop.RequestVerificationForWindowAsync(windows::Win32::Foundation::HWND(handle as _),&"Metis · Kimliğini doğrula".into())?
        };
        Ok(task.join()?==UserConsentVerificationResult::Verified)
    })();
    unsafe{RoUninitialize();}
    result
}
impl Lock {
    fn check(&mut self,pin:&str,now:i64)->bool{
        if self.retry>now{return false}
        if bool::from(self.hash.ct_eq(&digest(pin,&self.salt))){
            self.failures=0;
            self.retry=0;
            return true
        }
        self.failures=self.failures.saturating_add(1);
        if self.failures>=5{self.retry=now+30*(1i64<<(self.failures-5).min(5))}
        false
    }
    fn store(&self,vault:&SessionVault)->Result<()>{
        vault.save(&serde_json::to_vec(self).map_err(|_|"storage")?).map_err(|_|"storage")
    }
}

#[tauri::command]
pub async fn device_lock(app:tauri::AppHandle,owner:TaskOwner,op:String,pin:Option<String>,new_pin:Option<String>,minutes:Option<u16>,hello:Option<bool>)->Result<Value>{
    owner.validate().map_err(|_|"owner")?;
    let handle=app.get_webview_window("main").ok_or("window")?.hwnd().map_err(|_|"window")?.0 as isize;
    let dir=crate::data_path(&app).map_err(|_|"storage")?.parent().ok_or("storage")?.join("locks").join(&owner.user_id);
    let pin=Zeroizing::new(pin.unwrap_or_default());
    let next=Zeroizing::new(new_pin.unwrap_or_default());
    tauri::async_runtime::spawn_blocking(move||{
        let check=||crate::desktop_runtime::status(&app,&owner).map(|_|()).map_err(|_|"owner");
        check()?;
        let vault=SessionVault::new(&dir,&owner.project_ref).map_err(|_|"storage")?;
        let _guard=vault.lock().map_err(|_|"busy")?;
        let raw=vault.load().map_err(|_|"storage")?;
        let mut setting=raw.map(|v|serde_json::from_slice::<Lock>(v.bytes()).map_err(|_|"storage")).transpose()?;
        let now=jiff::Timestamp::now().as_second();
        if op=="status"{
            return Ok(setting.map(|s|json!({"minutes":s.minutes,"hello":s.hello})).unwrap_or(Value::Null))
        }
        if !matches!(op.as_str(),"save"|"remove"|"unlock"|"hello"){return Err("invalid")}
        if let Some(s)=setting.as_mut(){
            if op=="hello"{
                if !s.hello||!verify_windows(handle).unwrap_or(false){return Err("hello")}
                s.retry=0;s.failures=0;
            }else{
                if s.retry>now{return Err("wait")}
                if pin.len()>12||!s.check(&pin,now){
                    s.store(&vault)?;
                    return Err(if s.retry>now{"wait"}else{"pin"})
                }
            }
            check()?;
            if op=="remove"{vault.clear().map_err(|_|"storage")?;return Ok(Value::Null)}
            s.store(&vault)?;
            if op!="save"{return Ok(Value::Null)}
        }else if op!="save"{return Err("missing")}
        let minutes=minutes.filter(|m|matches!(m,1|5|10|15|30|60)).ok_or("invalid")?;
        let hello=hello.unwrap_or(false);
        if hello&&!verify_windows(handle).unwrap_or(false){return Err("hello")}
        let mut salt=[0;16];
        let hash=if next.is_empty(){
            let old=setting.ok_or("invalid")?;
            salt=old.salt;
            old.hash
        }else{
            if !(6..=12).contains(&next.len())||!next.bytes().all(|b|b.is_ascii_digit()){return Err("invalid")}
            getrandom::fill(&mut salt).map_err(|_|"storage")?;
            digest(&next,&salt)
        };
        check()?;
        Lock{salt,hash,minutes,hello,failures:0,retry:0}.store(&vault)?;
        Ok(json!({"minutes":minutes,"hello":hello}))
    }).await.map_err(|_|"storage")?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pin_rate_limit_and_reset(){
        let salt=[7;16];
        let mut lock=Lock{salt,hash:digest("630189",&salt),minutes:5,hello:false,failures:4,retry:0};
        assert!(!lock.check("630188",10));
        assert!(!lock.check("630189",39));
        assert!(lock.check("630189",40));
        assert_eq!(lock.failures,0);
    }
}
