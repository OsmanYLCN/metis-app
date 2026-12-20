import {ui} from '../ui/language';
import {requestOnline} from '../api/network';
import {type LoginConfig,loginSettings} from './config';

export type Factor={id:string;factor_type:string;status:string;friendly_name?:string};
export type Account={id:string;email:string;factors?:Factor[]};
export type Session={session_key:string;current_device:boolean;platform:string;created_at:string;last_seen:string};
type Issued={access_token:string;refresh_token:string;user?:Account};
export const configured=()=>{if(loginSettings.kind!=='ready')throw Error(ui('Hesap bağlantısı hazır değil.','Account connection is not ready.'));return loginSettings.config};
export function assurance(token:string){
 try{
   const claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
   return claims?.aal==='aal2';
 }catch{return false}
}
export function verifiedFactors(user:unknown):Factor[]{
 const items=(user as Account|undefined)?.factors;
 return Array.isArray(items)?items.filter(f=>f.status==='verified'&&f.factor_type==='totp'):[];
}
export class SessionEnded extends Error {}
export async function auth<T>(config:LoginConfig,path:string,body?:unknown,token?:string,method='POST',signal?:AbortSignal):Promise<T>{
 const rpc=path.startsWith('metis_');
 const response=await requestOnline(rpc?config.url+'/rest/v1/rpc/'+path:config.issuer+'/'+path,{
   method,credentials:'omit',cache:'no-store',redirect:'error',
   signal:signal?AbortSignal.any([signal,AbortSignal.timeout(18000)]):AbortSignal.timeout(18000),
   headers:{apikey:config.publishableKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
   body:body===undefined?undefined:JSON.stringify(body)
 });
 if(!response.ok){
    if(path==='metis_my_sessions'&&response.status===400){
       const reason=await response.json().catch(()=>null);
       if(reason?.code==='P0001'&&reason?.message==='reauthenticate')throw new SessionEnded(ui('Oturum artık geçerli değil.','Session no longer valid.'));
    }
    if(response.status===429)throw Error(ui('Çok fazla deneme yapıldı. Bir süre sonra tekrar dene.','Too many attempts. Wait a moment and try again.'));
    if(rpc&&response.status===404)throw Error(ui('Hesap yönetimi için sunucu güncellemesi gerekiyor (0024).','Account management requires server update 0024.'));
    if(path==='metis_delete_account')throw Error(ui('Hesap silinemedi. Parolanla yeniden giriş yapıp beş dakika içinde tekrar dene.','Could not delete account. Sign in with your password and retry within five minutes.'));
    if(path.endsWith('/verify')||path==='verify')throw Error(ui('Kod geçersiz veya süresi doldu.','Code invalid or expired.'));
    if(path==='token?grant_type=password')throw Error(ui('Mevcut parola doğrulanamadı.','Could not verify your current password.'));
    if(path==='user'&&method==='PUT')throw Error(ui('Değişiklik kabul edilmedi. Bilgilerini kontrol et ve yeniden giriş yap.','Change rejected. Check your details and sign in again.'));
    throw Error(ui('İşlem tamamlanamadı. Oturumunu ve hesap izinlerini kontrol et.','Action failed. Check your session and account permissions.'));
 }
 const text=await response.text();
 return (text?JSON.parse(text):null) as T;
}
export async function challenge(config:LoginConfig,token:string,id:string,code:string,signal?:AbortSignal){
 if(!/^[a-f0-9-]{36}$/i.test(id)||!/^\d{6}$/.test(code))throw Error(ui('Altı haneli doğrulama kodunu gir.','Enter the six-digit code.'));
 const path='factors/'+id;
 const c=await auth<{id:string}>(config,path+'/challenge',{},token,'POST',signal);
 const issued=await auth<Issued>(config,path+'/verify',{challenge_id:c.id,code},token,'POST',signal);
 if(!issued?.access_token||!assurance(issued.access_token))throw Error(ui('İkinci adım doğrulanamadı.','Two-step verification failed.'));
 return issued;
}
export async function resetPassword(email:string,otp:string,password:string,totp:string){
 const config=configured();
 const issued=await auth<Issued>(config,'verify',{email,token:otp,type:'recovery'});
 let token=issued.access_token;
 if(!token)throw Error(ui('Kurtarma kodu doğrulanamadı.','Could not verify recovery code.'));
 try{
   const factor=verifiedFactors(issued.user)[0];
   if(factor)token=(await challenge(config,token,factor.id,totp)).access_token;
   await auth(config,'user',{password},token,'PUT');
 }finally{
   await auth(config,'logout?scope=local',undefined,token).catch(()=>{});
 }
}
export class AccountSecurity{
 constructor(private config:LoginConfig,private token:string,private active:()=>boolean){}
 private async send<T>(path:string,body?:unknown,method='POST'){
   if(!this.active())throw Error(ui('Oturum değişti.','Session changed.'));
   const result=await auth<T>(this.config,path,body,this.token,method);
   if(!this.active())throw Error(ui('Oturum değişti.','Session changed.'));
   return result;
 }
 user(){return this.send<Account>('user',undefined,'GET')}
 devices(){return this.send<Session[]>('metis_my_sessions',{})}
 async end(id:string){
    if(!await this.send<boolean>('metis_end_session',{target_session:id}))throw Error(ui('Bu oturum artık açık değil.','This session has already ended.'));
 }
 others(){return this.send('logout?scope=others')}
 async change(current:string,values:{email:string}|{password:string}){
    const user=await this.user();
    const proof=await auth<Issued>(this.config,'token?grant_type=password',{email:user.email,password:current});
    if(!proof.access_token)throw Error(ui('Parola doğrulanamadı.','Could not verify password.'));
    try{
       if(proof.user?.id!==user.id)throw Error(ui('Hesap doğrulanamadı.','Could not verify account.'));
    }finally{await auth(this.config,'logout?scope=local',undefined,proof.access_token).catch(()=>{})}
    return this.send<Account>('user',values,'PUT');
 }
 enroll(){return this.send<{id:string;totp:{secret:string;qr_code:string}}>('factors',{factor_type:'totp',friendly_name:'Metis '+new Date().toISOString(),issuer:'Metis'})}
 async verify(id:string,code:string){
   if(!this.active())throw Error(ui('Oturum değişti.','Session changed.'));
   const result=await challenge(this.config,this.token,id,code);
   await auth(this.config,'logout?scope=local',undefined,result.access_token).catch(()=>{});
 }
 unenroll(id:string){
   if(!/^[a-f0-9-]{36}$/i.test(id))throw Error(ui('Doğrulayıcı bulunamadı.','Authenticator not found.'));
   return this.send('factors/'+id,undefined,'DELETE');
 }
 async remove(confirm:string){
    if(confirm!=='HESABIMI SIL'||await this.send<boolean>('metis_delete_account',{confirmation:confirm})!==true)throw Error(ui('Silme doğrulanamadı.','Could not confirm deletion.'));
 }
}
