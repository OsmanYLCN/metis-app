import {ui} from '../ui/language';
import {SessionEnded,AccountSecurity,assurance,verifiedFactors,challenge} from './security';
import {profileData,readProfile,type Profile} from './profile';
import { offline, requestOnline } from '../api/network';
import {bindDesktopSession} from '../desktop/session';
import { API_URL } from '../api/health';
import { type LoginConfig, loginSettings } from './config';
import { readIdentityStatus } from './session';
import { isPreview } from '../distribution';
import { nativeVault, SessionVaultBusyError, type LocalLease, type SessionVault } from './vault';

export type LoginView =
  | { phase: 'signedOut'; message?: string; confirmation?: boolean; retrySaved?: boolean; retryClear?: boolean }
  | { phase: 'signingIn' | 'signingOut'; restoring?: boolean; challenge?: boolean }
  | { phase: 'signedIn'; fresh?:boolean; userId: string; expiresAt: number; remembered: boolean; profile?:Profile; localOnly?: boolean; welcome?:boolean };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isObject(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null; }
class LoginError extends Error { }
export class WorkspaceConflictError extends LoginError { }
export class TaskConflictError extends LoginError { }
async function taskRejection(response:Response,active:()=>boolean):Promise<never>{
 const error:unknown=await response.json();
 if(!active())throw new LoginError(ui("Oturum değişti. Gönderim korundu.","Session changed. The pending request was preserved."));
 if(isObject(error)&&((response.status===409&&error.code==='task_revision_conflict')||(response.status===404&&error.code==='task_not_found')))
  throw new TaskConflictError(ui("Görev değişmiş. İstek reddedildi; bulutla karşılaştırılacak.","The task changed. The request was rejected and will be checked against the cloud."));
 throw new LoginError(ui("Görev işlemiyle çatışma var. Sonuç kesinleşmedi; aynı istek korunuyor.","Task conflict. The pending request is kept until the result is confirmed."));
}

export class LoginStore {
  private view: LoginView = { phase: 'signedOut' };
  private listeners = new Set<() => void>();
  private accessToken: string | null = null;
  private lease?: LocalLease;
  private refreshToken: string | null = null;
  private pending: AbortController | null = null;
  private generation = 0;
  private started = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private renewAt = 0;
  private diskQueue: Promise<unknown> = Promise.resolve();
  constructor(private readonly config?: LoginConfig, private readonly vault?: SessionVault) { }
  async financePlan(owner:{projectRef:string;userId:string},signal:AbortSignal,update?:{expected:number;plan:unknown}){
    const token=this.accessToken,generation=this.generation;
    const active=()=>!signal.aborted&&generation===this.generation&&token===this.accessToken&&!!token&&this.view.phase==='signedIn'
      &&this.view.expiresAt>Date.now()&&this.view.userId.toLowerCase()===owner.userId&&!!this.config
      &&new URL(this.config.url).hostname.split('.')[0]===owner.projectRef;
    if(!active())throw new LoginError(ui("Oturum değişti.","Session changed."));
    const response=await requestOnline(API_URL+'/api/v1/finance-plan',{method:update?'POST':'GET',
      headers:{Authorization:'Bearer '+token,...(update?{'Content-Type':'application/json'}:{})},
      body:JSON.stringify(update),signal:AbortSignal.any([signal,AbortSignal.timeout(16000)]),credentials:'omit',cache:'no-store',redirect:'error'});
    if(!response.ok)throw Error(ui("Plan eşitlenemedi.","Could not sync plan."));
    const data=await response.json();
    if(!active()||!Number.isSafeInteger(data.revision)||data.revision<0||
      (!update&&(data.revision===0?data.plan!==null:!isObject(data.plan))))throw Error(ui("Geçersiz plan.","Invalid plan."));
    return {revision:data.revision as number,plan:data.plan as unknown};
  }
  async assistantRequest(owner:{projectRef:string;userId:string},body:unknown|null,signal:AbortSignal):Promise<unknown>{
    const token=this.accessToken,generation=this.generation;
    const active=()=>!signal.aborted&&generation===this.generation&&token===this.accessToken&&!!token&&this.view.phase==='signedIn'&&this.view.expiresAt>Date.now()&&this.view.userId.toLowerCase()===owner.userId&&!!this.config&&new URL(this.config.url).hostname.split('.')[0]===owner.projectRef;
    if(!active())throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
    try{
      const response=await requestOnline(`${API_URL}/api/v1/assistant/${body===null?'status':'reply'}`,{method:body===null?'GET':'POST',headers:{Authorization:`Bearer ${token}`,...(body===null?{}:{'Content-Type':'application/json'})},body:body===null?undefined:JSON.stringify(body),signal:AbortSignal.any([signal,AbortSignal.timeout(50000)]),credentials:'omit',cache:'no-store',redirect:'error'});
      if(!active())throw new LoginError(ui("Oturum değişti; yanıt uygulanmadı.","Session changed. The response was ignored."));const raw=await response.text();if(raw.length>50000)throw new LoginError(ui("Asistan yanıtı doğrulanamadı.","Could not verify assistant response."));const value:unknown=JSON.parse(raw);
      if(!active())throw new LoginError(ui("Oturum değişti; yanıt uygulanmadı.","Session changed. The response was ignored."));
      if(!response.ok){const code=isObject(value)?value.code:'';throw new LoginError(code==='assistant_daily_limit'?ui("Günlük kullanım sınırına ulaşıldı. Sınırlar UTC gününde yenilenir.","Daily limit reached. Limits reset at midnight UTC."):code==='assistant_outcome_unknown'?ui("İsteğin sonucu belirsiz veya hâlâ hazırlanıyor. Otomatik yeniden gönderilmedi; biraz sonra sonucu tekrar kontrol edebilirsin.","This request is pending or unconfirmed. It was not sent again. Check back shortly."):code==='assistant_request_expired'?ui("Bu istek önceki güne ait. Yeniden gönderilmedi. İstersen yeni bir mesaj oluştur.","This request is from an earlier day. It was not sent again. Create a new message if needed."):code==='assistant_not_configured'?ui("Gerçek sağlayıcı henüz yapılandırılmadı. Demo modunu kullanabilirsin.","No provider configured. You can use demo mode."):code==='assistant_request_changed'?ui("İstek içeriği değişmiş; tekrar gönderilmedi.","The request changed and was not resent."):ui("Asistan isteği tamamlanamadı. Kayıt korundu; aynı isteğin sonucunu kontrol edebilirsin.","The assistant request failed. It was saved so you can check its status."));}
      return value;
    }catch(e){throw e instanceof LoginError?e:new LoginError(ui("Bağlantı kesildi veya istek durduruldu. Gönderim gerçekleşmiş olabilir; kayıt korundu.","Connection lost or request stopped. It may have gone through. The request was saved."));}
  }
  security(){
    const {config,accessToken,view,generation}=this;
    if(!config||!accessToken||view.phase!=='signedIn'||view.localOnly)throw Error(ui("İnternete bağlanıp giriş yap.","Connect and sign in."));
    return new AccountSecurity(config,accessToken,()=>this.accessToken===accessToken&&this.generation===generation&&view.expiresAt>Date.now());
  }
  private checkingSession=false;
  checkRemote = async()=>{
    if(isPreview||this.checkingSession||offline()||this.pending||!this.accessToken||this.view.phase!=='signedIn'||this.view.localOnly)return;
    const generation=this.generation;
    this.checkingSession=true;
    try{
      await this.security().devices();
    }catch(e){
      // Only a definitive rejection from the scoped RPC invalidates the local lease.
      if(e instanceof SessionEnded&&generation===this.generation)await this.signOut();
    }finally{this.checkingSession=false}
  };
  private answer?: (code:string)=>void;
  submitCode(code:string){this.answer?.(code)}
  private waitForCode(signal:AbortSignal){
    return new Promise<string>((resolve,reject)=>{
      const cancel=()=>finish('');
      const timer=setTimeout(cancel,180000);
      const finish=(code:string)=>{
        clearTimeout(timer);
        signal.removeEventListener('abort',cancel);
        this.answer=undefined;
        if(code)resolve(code);else reject(new LoginError(ui("Doğrulama süresi doldu. Tekrar giriş yap.","Verification expired. Sign in again.")));
      };
      this.answer=finish;
      signal.addEventListener('abort',cancel,{once:true});
      this.publish({phase:'signingIn',challenge:true});
    });
  }
  canRemember = () => !!this.vault;
  getSnapshot = () => this.view;
  async sendWorkspace(owner: {projectRef:string;userId:string}, op: {entity:string;id:string;operationId:string;action:string;expectedRevision:number;payload:unknown}, signal:AbortSignal):Promise<number> {
    const token=this.accessToken, generation=this.generation;
    const active=()=>!signal.aborted&&generation===this.generation&&token===this.accessToken&&!!token&&this.view.phase==='signedIn'&&this.view.expiresAt>Date.now()&&this.view.userId.toLowerCase()===owner.userId&&!!this.config&&new URL(this.config.url).hostname.split('.')[0]===owner.projectRef;
    if(!active())throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
    if(!['note','project','goal','event','finance','budget','taskPlan','practice','checkin','account','transfer','installment','file','folder','automation','assistant'].includes(op.entity)||!/^[a-f0-9]{32}$/.test(op.id)||!/^[a-f0-9]{32}$/.test(op.operationId)||!['create','update','delete'].includes(op.action)||!Number.isSafeInteger(op.expectedRevision)||op.expectedRevision<0)throw new LoginError(ui("Gönderim doğrulanamadı.","Could not verify delivery."));
    try {
      const response=await requestOnline(`${API_URL}/api/v1/workspace/${op.entity}/${op.id}/operations`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({operationId:op.operationId,action:op.action,expectedRevision:op.expectedRevision,payload:op.payload}),signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),credentials:'omit',cache:'no-store',redirect:'error'});
      if(!active())throw new LoginError(ui("Oturum değişti. Gönderim kaydı korundu.","Session changed. The delivery record was kept."));
      if(response.status===409||response.status===404||response.status===400){
        const error:unknown=await response.json();
        if(active()&&response.status===400&&isObject(error)&&error.code==='invalid_workspace_write')throw new WorkspaceConflictError(ui("Sunucu bu kaydı kabul etmedi. Veri ve yedekler bölümünden kaydı incele.","The server rejected this record. Review it in Data and backups."));
        if(!active())throw new LoginError(ui("Oturum değişti. Gönderim kaydı korundu.","Session changed. The delivery record was kept."));
        if(isObject(error)&&((response.status===409&&error.code==='workspace_conflict')||(response.status===404&&['workspace_not_found','task_project_not_found'].includes(String(error.code)))))throw new WorkspaceConflictError(ui("Bulut sürümü veya bağlı proje değişti; sunucu bu isteği reddetti. Reddedilen isteği kaldırıp bulut kopyasını karşılaştırabilirsin.","The cloud version or linked project changed. Remove the rejected request and compare the cloud copy."));
        throw new LoginError(ui("Bulut işlemiyle çatışma var. Sonuç kesinleşmedi; aynı gönderim korunuyor.","Cloud conflict. The request is kept until the result is confirmed."));
      }
      if(!response.ok)throw new LoginError(ui("Gönderim tamamlanamadı. API ve SQL kurulumunu kontrol et; aynı kaydı tekrar deneyebilirsin.","Could not send. Check the API and SQL setup and retry the same item."));
      const result:unknown=await response.json();
      if(!active()||!isObject(result)||result.operationId!==op.operationId||result.id!==op.id||result.kind!==op.entity||result.revision!==op.expectedRevision+1||typeof result.replay!=='boolean')throw new LoginError(ui("Gönderim yanıtı doğrulanamadı. Aynı işlemle tekrar dene.","Could not verify the response. Retry the same operation."));
      return result.revision as number;
    }catch(e){throw e instanceof LoginError?e:new LoginError(ui("Bağlantı kesildi. Gönderim kaydı korundu; aynı düğmeyle yeniden dene.","Disconnected. The request was saved. Use the same button to retry."));}
  }
  async fileRequest(owner:{projectRef:string;userId:string},path:string,signal:AbortSignal,bytes?:Uint8Array):Promise<Uint8Array|{configured:boolean;demo:boolean}> {
    const token=this.accessToken,generation=this.generation;
    const active=()=>!signal.aborted&&generation===this.generation&&token===this.accessToken&&!!token&&this.view.phase==='signedIn'&&this.view.expiresAt>Date.now()&&this.view.userId.toLowerCase()===owner.userId&&!!this.config&&new URL(this.config.url).hostname.split('.')[0]===owner.projectRef;
    if(!active()||!(path==='status'||/^[a-f0-9]{32}\/chunks\/[0-9]{1,2}$/.test(path)))throw new LoginError(ui("Oturum veya dosya isteği değişti.","The session or file request changed."));
    const response=await requestOnline(`${API_URL}/api/v1/files/${path}`,{method:bytes?'POST':'GET',headers:bytes?{Authorization:`Bearer ${token}`,'Content-Type':'application/octet-stream'}:{Authorization:`Bearer ${token}`},body:bytes?new Uint8Array(bytes).buffer:undefined,signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),credentials:'omit',cache:'no-store',redirect:'error'});
    if(!active())throw new LoginError(ui("Oturum değişti; aktarım durduruldu.","Session changed. Transfer stopped."));
    if(!response.ok)throw new LoginError(response.status===404?ui("Buluttaki dosya veya parça bulunamadı. Önce kaynak cihazdan yüklemeyi tamamla.","File or part missing. Finish uploading from the original device first."):response.status===503?ui("Dosya bulutuna erişilemiyor. API, 0016 SQL ve R2 ayarlarını kontrol et.","Cloud storage unavailable. Check API, SQL 0016 and R2 settings."):ui("Dosya aktarımı reddedildi; eşitlemeyi ve dosya durumunu kontrol et.","File transfer rejected. Check sync and file status."));
    if(path==='status'){const v=await response.json();if(!active()||typeof v.configured!=='boolean'||typeof v.demo!=='boolean')throw new LoginError(ui("Dosya durumu doğrulanamadı.","Could not verify file status."));return v;}
    if(bytes){const v=await response.json();if(!active()||v.part!==Number(path.split('/').at(-1))||!/^[a-f0-9]{64}$/.test(v.sha256))throw new LoginError(ui("Yükleme yanıtı doğrulanamadı.","Could not verify upload response."));const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(v=>v.toString(16).padStart(2,'0')).join('');if(hash!==v.sha256)throw new LoginError(ui("Yükleme özeti uyuşmuyor.","Upload checksum mismatch."));return new Uint8Array();}
    const reader=response.body?.getReader();if(!reader)throw new LoginError(ui("Dosya yanıtı boş.","Empty file response."));const chunks:Uint8Array[]=[];let length=0;try{while(true){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>262144)throw new LoginError(ui("Dosya parçası sınırı aşıldı.","File part limit exceeded."));chunks.push(r.value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
    if(!active())throw new LoginError(ui("Oturum değişti; aktarım durduruldu.","Session changed. Transfer stopped."));const result=new Uint8Array(length);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length}return result;
  }
  async readChanges(owner: { projectRef: string; userId: string }, cursor: string, signal: AbortSignal): Promise<unknown> {
    const token = this.accessToken, attempt = this.generation;
    const assertSession = () => {
      if (signal.aborted || attempt !== this.generation || token !== this.accessToken || !token
        || this.view.phase !== 'signedIn' || this.view.expiresAt <= Date.now() || this.view.userId.toLowerCase() !== owner.userId
        || !this.config || new URL(this.config.url).hostname.split('.')[0] !== owner.projectRef)
        throw new LoginError(ui("Oturum değişti veya süresi doldu. Tekrar giriş yap.","Session changed or expired. Sign in again."));
    };
    assertSession();
    try {
      const query = new URLSearchParams({ limit: '50' });
      if (cursor) query.set('cursor', cursor);
      const response = await requestOnline(`${API_URL}/api/v1/sync/changes?${query}`, {
        headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        credentials: 'omit', cache: 'no-store', redirect: 'error',
      });
      assertSession();
      if (response.status === 409) throw new LoginError(ui("Bulutun devam bilgisi değişmiş. Mevcut önbellek korundu; yeniden uzlaştırma gerekiyor.","Cloud resume information changed. The cache was preserved. Reconciliation is required."));
      if (response.status === 401) throw new LoginError(ui("Oturum doğrulanamadı. Tekrar giriş yap.","Could not verify session. Sign in again."));
      if (!response.ok) throw new LoginError(ui("Bulut değişiklikleri alınamadı. API bağlantısını ve SQL kurulumunu kontrol et.","Could not fetch cloud changes. Check API and SQL setup."));
      // Bound streamed bytes before JSON parsing; cancellation also covers the body.
      const reader = response.body?.getReader();
      if (!reader) throw new LoginError(ui("Bulut yanıtı okunamadı.","Could not read cloud response."));
      const chunks: Uint8Array[] = []; let size = 0;
      try { for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.length;
        if (size > 8 * 1024 * 1024) { await reader.cancel(); throw new LoginError(ui("Bulut sayfası izin verilen boyutu aştı.","Cloud page exceeds size limit.")); }
        chunks.push(part.value);
      } } finally { reader.releaseLock(); }
      assertSession();
      const bytes = new Uint8Array(size); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
    } catch (error) { throw error instanceof LoginError ? error : new LoginError(ui("Bulut okuması durdu. Tamamlanan sayfalar korunuyor; tekrar deneyebilirsin.","Download stopped. Completed pages are safe. Try again.")); }
  }
  // Narrow read-only probe: bearer tokens stay inside the session store.
  async checkCentralTasks(signal: AbortSignal): Promise<{ empty: boolean }> {
    const token = this.accessToken;
    const attempt = this.generation;
    const assertSession = () => {
      if (signal.aborted || attempt !== this.generation || token !== this.accessToken
        || !token || this.view.phase !== 'signedIn' || this.view.expiresAt <= Date.now())
        throw new LoginError(ui("Oturum değişti veya süresi doldu. Tekrar giriş yap.","Session changed or expired. Sign in again."));
    };
    assertSession();
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
    const read = async (path: string): Promise<unknown> => {
      assertSession();
      const response = await requestOnline(`${API_URL}/api/v1/tasks${path}`, {
        method: 'GET', headers: { Authorization: `Bearer ${token}` }, signal: deadline,
        credentials: 'omit', cache: 'no-store', redirect: 'error',
      });
      assertSession();
      if (response.status === 401) throw new LoginError(ui("Oturum doğrulanamadı. Çıkış yapıp tekrar giriş yap.","Session could not be verified. Sign out and sign back in."));
      if (!response.ok) throw new LoginError(ui("Bulut okuması tamamlanamadı. API ve veritabanı bağlantısını kontrol et.","Could not read cloud data. Check API and database connections."));
      const value: unknown = await response.json();
      assertSession();
      return value;
    };
    try {
      const status = await read('/status');
      if (!isObject(status) || status.storage !== 'ready' || status.readAvailable !== true || status.syncAvailable !== false)
        throw new LoginError(ui("Bulut okuması henüz hazır değil. Bağlantı ayarlarını kontrol et.","Cloud access is not ready. Check connection settings."));
      const page = await read('?limit=1');
      if (!isObject(page) || !Array.isArray(page.items) || page.items.length > 1
        || !(page.nextCursor === null || (typeof page.nextCursor === 'string' && /^[a-f0-9]{32}$/.test(page.nextCursor)))
        || (page.items.length === 0 && page.nextCursor !== null)
        || page.items.some(item => !isObject(item) || typeof item.id !== 'string' || !/^[a-f0-9]{32}$/.test(item.id)
          || typeof item.title !== 'string' || !item.title.trim() || [...item.title].length > 200
          || typeof item.completed !== 'boolean' || typeof item.revision !== 'number' || !Number.isSafeInteger(item.revision) || item.revision < 1
          || typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt))
          || typeof item.updatedAt !== 'string' || !Number.isFinite(Date.parse(item.updatedAt))))
        throw new LoginError(ui("Bulut yanıtı doğrulanamadı. Tekrar dene.","Could not verify the cloud response. Try again."));
      return { empty: page.items.length === 0 };
    } catch (error) {
      throw error instanceof LoginError ? error : new LoginError(ui("Bulut okuması tamamlanamadı. Bağlantını kontrol edip tekrar dene.","Could not read cloud data. Check your connection and try again."));
    }
  }
  // Explicit, user-triggered live writer verification. It creates exactly one synthetic cloud task;
  // local tasks are never enumerated or uploaded and the bearer remains inside this store.
  async checkCentralTaskWriter(signal: AbortSignal): Promise<{ taskId: string }> {
    const token = this.accessToken;
    const attempt = this.generation;
    const assertSession = () => {
      if (signal.aborted || attempt !== this.generation || token !== this.accessToken
        || !token || this.view.phase !== 'signedIn' || this.view.expiresAt <= Date.now())
        throw new LoginError(ui("Oturum değişti veya süresi doldu. Tekrar giriş yap.","Session changed or expired. Sign in again."));
    };
    assertSession();
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
    const taskId = crypto.randomUUID().replaceAll('-', '');
    const createOperation = crypto.randomUUID().replaceAll('-', '');
    const renameOperation = crypto.randomUUID().replaceAll('-', '');
    const initialTitle = 'Metis bağlantı kontrolü';
    const finalTitle = 'Metis bağlantı kontrolü tamamlandı';
    const send = async (path: string, method: 'GET' | 'POST' | 'PATCH', body?: object): Promise<{ status: number; value: unknown }> => {
      assertSession();
      const response = await requestOnline(`${API_URL}/api/v1/tasks${path}`, {
        method, headers: body ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
          : { Authorization: `Bearer ${token}` },
        body: body ? JSON.stringify(body) : undefined, signal: deadline,
        credentials: 'omit', cache: 'no-store', redirect: 'error',
      });
      assertSession();
      if (response.status === 401) throw new LoginError(ui("Oturum doğrulanamadı. Çıkış yapıp tekrar giriş yap.","Session could not be verified. Sign out and sign back in."));
      const value: unknown = await response.json().catch(() => null);
      return { status: response.status, value };
    };
    const isReceipt = (result: { status: number; value: unknown }, status: number, outcome: string, revision: number) =>
      result.status === status && isObject(result.value) && result.value.outcome === outcome
      && result.value.taskId === taskId && result.value.revision === revision;
    try {
      const payload = { operationId: createOperation, taskId, title: initialTitle };
      const created = await send('', 'POST', payload);
      if (!isReceipt(created, 201, 'applied', 1)) throw new LoginError(ui("Bulut yazma yanıtı doğrulanamadı.","Could not verify cloud write response."));
      const replayed = await send('', 'POST', payload);
      if (!isReceipt(replayed, 200, 'replayed', 1)) throw new LoginError(ui("Bulut tekrar koruması doğrulanamadı.","Could not verify duplicate protection."));
      const renamed = await send(`/${taskId}`, 'PATCH', { operationId: renameOperation, expectedRevision: 1, title: finalTitle });
      if (!isReceipt(renamed, 200, 'applied', 2)) throw new LoginError(ui("Bulut düzenleme yanıtı doğrulanamadı.","Could not verify the cloud edit."));
      const stored = await send(`/${taskId}`, 'GET');
      if (stored.status !== 200 || !isObject(stored.value) || stored.value.id !== taskId
        || stored.value.title !== finalTitle || stored.value.completed !== false || stored.value.revision !== 2)
        throw new LoginError(ui("Buluta yazılan görev doğrulanamadı.","Could not verify the uploaded task."));
      return { taskId };
    } catch (error) {
      if (error instanceof LoginError) throw error;
      throw new LoginError(ui("Bulut yazma kontrolü tamamlanamadı. API ve bağlantıyı kontrol edip tekrar dene.","Cloud write check failed. Check the API and your connection."));
    }
  }
  async sendOneLocalCreate(operation: { operationId: string; taskId: string; title: string; kind: string; expectedRevision: number }, signal: AbortSignal): Promise<{ outcome: 'applied' | 'replayed'; revision: 1 }> {
    const token = this.accessToken;
    const attempt = this.generation;
    const active = () => !signal.aborted && attempt === this.generation && token === this.accessToken
      && !!token && this.view.phase === 'signedIn' && this.view.expiresAt > Date.now();
    if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
    if (operation.kind !== 'create' || operation.expectedRevision !== 0
      || !/^[a-f0-9]{32}$/.test(operation.operationId) || !/^[a-f0-9]{32}$/.test(operation.taskId)
      || !operation.title.trim() || operation.title !== operation.title.trim() || [...operation.title].length > 200)
      throw new LoginError(ui("Gönderilecek görev doğrulanamadı.","Could not verify the pending task."));
    try {
      const response = await requestOnline(`${API_URL}/api/v1/tasks`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ operationId: operation.operationId, taskId: operation.taskId, title: operation.title }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]), credentials: 'omit', cache: 'no-store', redirect: 'error',
      });
      if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
      if (response.status === 401) throw new LoginError(ui("Oturum doğrulanamadı. Yeniden giriş yap.","Could not verify your session. Sign in again."));
      if (response.status === 409||response.status===404)await taskRejection(response,active);
      if (![200, 201].includes(response.status)) throw new LoginError(ui("Gönderim doğrulanamadı. Bağlantıyı kontrol edip tekrar dene.","Could not confirm delivery. Check your connection and try again."));
      const value: unknown = await response.json();
      if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
      if (!isObject(value) || value.taskId !== operation.taskId || value.revision !== 1
        || !((response.status === 201 && value.outcome === 'applied') || (response.status === 200 && value.outcome === 'replayed')))
        throw new LoginError(ui("Bulut yanıtı doğrulanamadı. Tekrar dene.","Could not verify the cloud response. Try again."));
      return { outcome: value.outcome as 'applied' | 'replayed', revision: 1 };
    } catch (error) {
      if (error instanceof LoginError) throw error;
      throw new LoginError(ui("Gönderim sonucu belirsiz. Aynı görev için tekrar dene.","Delivery uncertain. Retry the same task."));
    }
  }
  async sendOneLocalRename(operation: { operationId: string; taskId: string; title: string; kind: string; expectedRevision: number }, signal: AbortSignal): Promise<{ outcome: 'applied' | 'replayed'; revision: number }> {
    const token = this.accessToken;
    const attempt = this.generation;
    const active = () => !signal.aborted && attempt === this.generation && token === this.accessToken
      && !!token && this.view.phase === 'signedIn' && this.view.expiresAt > Date.now();
    if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
    if (operation.kind !== 'rename' || !Number.isSafeInteger(operation.expectedRevision) || operation.expectedRevision < 1
      || operation.expectedRevision >= Number.MAX_SAFE_INTEGER
      || !/^[a-f0-9]{32}$/.test(operation.operationId) || !/^[a-f0-9]{32}$/.test(operation.taskId)
      || !operation.title.trim() || operation.title !== operation.title.trim() || [...operation.title].length > 200)
      throw new LoginError(ui("Gönderilecek değişiklik doğrulanamadı.","Could not verify the pending change."));
    try {
      const response = await requestOnline(`${API_URL}/api/v1/tasks/${operation.taskId}`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ operationId: operation.operationId, expectedRevision: operation.expectedRevision, title: operation.title }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]), credentials: 'omit', cache: 'no-store', redirect: 'error',
      });
      if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
      if (response.status === 401) throw new LoginError(ui("Oturum doğrulanamadı. Yeniden giriş yap.","Could not verify your session. Sign in again."));
      if (response.status === 409||response.status===404)await taskRejection(response,active);
      if (response.status !== 200) throw new LoginError(ui("Değişiklik doğrulanamadı. Bağlantıyı kontrol edip tekrar dene.","Could not confirm change. Check your connection and try again."));
      const value: unknown = await response.json();
      if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
      if (!isObject(value) || value.taskId !== operation.taskId || value.revision !== operation.expectedRevision + 1
        || !['applied', 'replayed'].includes(String(value.outcome)))
        throw new LoginError(ui("Bulut yanıtı doğrulanamadı. Aynı değişikliği tekrar dene.","Could not verify cloud response. Retry the same change."));
      return { outcome: value.outcome as 'applied' | 'replayed', revision: value.revision as number };
    } catch (error) {
      if (error instanceof LoginError) throw error;
      throw new LoginError(ui("Gönderim sonucu belirsiz. Aynı değişikliği tekrar dene.","Delivery uncertain. Retry the same change."));
    }
  }
  async sendOneLocalAction(operation: { operationId: string; taskId: string; kind: 'complete' | 'delete'; expectedRevision: number; completed: boolean | null }, signal: AbortSignal): Promise<{ outcome: 'applied' | 'replayed'; revision: number }> {
    const token = this.accessToken;
    const attempt = this.generation;
    const active = () => !signal.aborted && attempt === this.generation && token === this.accessToken
      && !!token && this.view.phase === 'signedIn' && this.view.expiresAt > Date.now();
    if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
    if (!/^[a-f0-9]{32}$/.test(operation.operationId) || !/^[a-f0-9]{32}$/.test(operation.taskId)
      || !Number.isSafeInteger(operation.expectedRevision) || operation.expectedRevision < 1
      || operation.expectedRevision >= Number.MAX_SAFE_INTEGER
      || !((operation.kind === 'complete' && typeof operation.completed === 'boolean')
        || (operation.kind === 'delete' && operation.completed === null)))
      throw new LoginError(ui("Gönderilecek işlem doğrulanamadı.","Could not verify the pending operation."));
    const body = operation.kind === 'complete'
      ? { operationId: operation.operationId, expectedRevision: operation.expectedRevision, completed: operation.completed }
      : { operationId: operation.operationId, expectedRevision: operation.expectedRevision };
    try {
      const response = await requestOnline(`${API_URL}/api/v1/tasks/${operation.taskId}${operation.kind === 'complete' ? '/completion' : ''}`, {
        method: operation.kind === 'complete' ? 'PATCH' : 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]), credentials: 'omit', cache: 'no-store', redirect: 'error',
      });
      if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
      if (response.status === 401) throw new LoginError(ui("Oturum doğrulanamadı. Yeniden giriş yap.","Could not verify your session. Sign in again."));
      if (response.status === 409 || response.status === 404)
        await taskRejection(response,active);
      if (response.status !== 200) throw new LoginError(ui("İşlem doğrulanamadı. Bağlantıyı kontrol edip tekrar dene.","Could not confirm operation. Check your connection and try again."));
      const value: unknown = await response.json();
      if (!active()) throw new LoginError(ui("Oturum değişti. Tekrar giriş yap.","Your session changed. Please sign in again."));
      if (!isObject(value) || value.taskId !== operation.taskId || value.revision !== operation.expectedRevision + 1
        || !['applied', 'replayed'].includes(String(value.outcome)))
        throw new LoginError(ui("Bulut yanıtı doğrulanamadı. Aynı işlemi tekrar dene.","Could not verify cloud response. Retry the same operation."));
      return { outcome: value.outcome as 'applied' | 'replayed', revision: value.revision as number };
    } catch (error) {
      if (error instanceof LoginError) throw error;
      throw new LoginError(ui("Gönderim sonucu belirsiz. Aynı işlem için tekrar dene.","Delivery uncertain. Retry the same operation."));
    }
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(view: LoginView) { this.view = view; bindDesktopSession(this.config,view); this.listeners.forEach(listener => listener()); }
  private clear() { this.lease = undefined; this.accessToken = null; this.refreshToken = null; clearTimeout(this.timer); this.timer = undefined; }
  private disk<T>(action: () => Promise<T>): Promise<T> {
    const result = this.diskQueue.then(action);
    this.diskQueue = result.catch(() => undefined);
    return result;
  }
  start = () => { if (!this.started) { this.started = true; void this.restore(); } };
  // This device lease never supplies a bearer token, and offline use cannot renew it.
  private openLocal(token:string, lease?:LocalLease) {
    const remaining = (lease?.until ?? 0) - Date.now();
    if (!lease || !uuid.test(lease.userId) || remaining <= 0 || remaining > 7 * 86400000) return false;
    clearTimeout(this.timer);
    this.accessToken = null;
    this.refreshToken = token;
    this.lease = lease;
    this.renewAt = 0;
    this.publish({phase:'signedIn',userId:lease.userId,expiresAt:lease.until,remembered:true,localOnly:true,profile:lease.profile});
    this.timer = setTimeout(this.checkExpiry, offline() ? remaining : Math.min(remaining,30000));
    return true;
  }
  async restore() {
    if (!this.config || !this.vault || this.view.phase !== 'signedOut') return;
    let lease: LocalLease | undefined;
    await this.exchange('refresh_token', async () => {
      const entry = await this.disk(() => this.vault!.read());
      if (entry && typeof entry !== 'string') {
        lease = {userId:entry.userId, until:entry.until,profile:entry.profile};
        return {refresh_token:entry.token};
      }
      return entry ? {refresh_token:entry} : null;
    }, true, () => lease);
  }
  async updateProfile(profile:Profile,signal:AbortSignal){
    const token=this.accessToken, current=this.view, generation=this.generation;
    if(!token||!this.config||current.phase!=='signedIn'||current.expiresAt<=Date.now()||offline())
      throw new Error(ui("Adını güncellemek için internete bağlan.","Connect to the internet to update your name."));
    const active=()=>!signal.aborted&&generation===this.generation&&token===this.accessToken&&this.view===current;
    const response=await requestOnline(this.config.issuer+'/user',{
      method:'PUT',headers:{'Content-Type':'application/json',apikey:this.config.publishableKey,Authorization:'Bearer '+token},
      credentials:'omit',cache:'no-store',redirect:'error',body:JSON.stringify({data:profileData(profile)}),
      signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
    });
    const saved=response.ok?readProfile(await response.json(),current.userId):undefined;
    if(!active()||!saved||saved.firstName!==profile.firstName||saved.lastName!==profile.lastName)
      throw new Error(ui("Profil doğrulanamadı.","Could not verify profile."));
    let cached=true;
    if(this.lease&&this.vault&&this.refreshToken&&current.remembered){
      const lease={...this.lease,profile:saved},refresh=this.refreshToken;
      this.lease=lease;
      try{await this.disk(async()=>{if(active())await this.vault!.write(refresh,lease)})}
      catch{cached=false}
    }
    if(active())this.publish({...current,profile:saved});
    return cached;
  }
  async signUp(email: string, password: string, profile:Profile) {
    if (this.view.phase !== 'signedOut') return;
    if (!this.config || !email.trim() || !password) {
      this.publish({ phase: 'signedOut', message: ui("Hesap bilgilerini ve bağlantı ayarlarını kontrol et.","Check account and connection settings.") });
      return;
    }
    await this.exchange('signup', async () => {
      if (this.vault) await this.disk(() => this.vault!.clear());
      return { email: email.trim(), password, data:{...profileData(profile),metis_welcome:true} };
    }, false);
  }
  async signIn(email: string, password: string, remember = false) {
    if (this.view.phase !== 'signedOut') return;
    if (!this.config) { this.publish({ phase: 'signedOut', message: ui("Hesap bağlantısı henüz ayarlanmadı.","Account connection is not set up yet.") }); return; }
    if (!email.trim() || !password) { this.publish({ phase: 'signedOut', message: ui("E-posta ve parolanı gir.","Enter your email and password.") }); return; }
    if (remember && !this.vault) { this.publish({ phase: 'signedOut', message: ui("Kalıcı oturum yalnızca Windows uygulamasında kullanılabilir.","Remember me is available in the Windows app only.") }); return; }
    await this.exchange('password', async () => {
      // A new login/account choice supersedes any previously remembered session.
      if (this.vault) await this.disk(() => this.vault!.clear());
      return { email: email.trim(), password };
    }, remember);
  }
  private async exchange(grant: 'password' | 'refresh_token' | 'signup', body: () => Promise<({refresh_token:string}|{email:string;password:string;data?:ReturnType<typeof profileData>}) | null>, remember: boolean, restoredLease?:()=>LocalLease|undefined) {
    if (!this.config) return;
    const previousUser = this.view.phase === 'signedIn' ? this.view.userId : null;
    const attempt = ++this.generation;
    const controller = new AbortController();
    this.pending = controller;
    const restoring = grant === 'refresh_token' && previousUser === null;
    // Keep the current workspace and its drafts mounted only for the remaining verified lease.
    if (this.view.phase === 'signedIn' && this.view.expiresAt > Date.now()) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        if (attempt === this.generation && this.pending === controller) {
          this.clear();
          this.publish({ phase: 'signingIn', restoring: true });
        }
      }, this.view.expiresAt - Date.now());
    } else {
      this.clear();
      this.publish({ phase: 'signingIn', restoring: grant === 'refresh_token' });
    }
    let issuedToken: string | null = null;
    let refreshAttempted = false;
    try {
      const saved = restoring ? await body() : null;
      if (controller.signal.aborted || attempt !== this.generation) return;
      if (restoring && !saved) { this.publish({ phase: 'signedOut' }); return; }
      const lease = restoredLease?.() ?? this.lease;
      if (offline()) {
        const token = (saved&&'refresh_token' in saved?saved.refresh_token:this.refreshToken);
        if (grant === 'refresh_token' && token && this.openLocal(token, lease)) return;
        throw new LoginError(ui("Çevrimdışısın. Bu cihazda oturum açmak için internete bağlan.","You are offline. Connect to sign in on this device."));
      }
      if (!isPreview) {
        let status;
        try {
          status = await readIdentityStatus(controller.signal);
        } catch (error) {
          if (controller.signal.aborted || attempt !== this.generation) return;
          // No refresh has been sent. A network outage cannot rotate the saved token.
          const token = (saved&&'refresh_token' in saved?saved.refresh_token:this.refreshToken);
          const unreachable = offline() || error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError');
          if (unreachable && grant === 'refresh_token' && token && this.openLocal(token, lease)) return;
          throw new LoginError(ui("Metis hesap servisine ulaşılamadı. API bağlantısını kontrol edip tekrar dene.","Cannot reach the Metis account service. Check the API connection and try again."));
        }
        if (status.status !== 'verificationConfigured' || status.issuer !== this.config.issuer)
          throw new LoginError(ui("Uygulama ve hesap servisi aynı projeye bağlı değil. Bağlantı ayarlarını kontrol et.","The app and account service use different projects. Check your connection settings."));
      }
      if (controller.signal.aborted) return;
      const payload = saved ?? await body();
      if (controller.signal.aborted || attempt !== this.generation) return;
      if (!payload) { this.publish({ phase: 'signedOut' }); return; }
      const startedAt = Date.now();
      refreshAttempted = grant === 'refresh_token';
      const response = await requestOnline(`${this.config.issuer}/${grant === 'signup' ? 'signup' : 'token?grant_type=' + grant}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: this.config.publishableKey },
        body: JSON.stringify(payload), credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      if (response.status === 429) throw new LoginError(ui("Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.","Too many attempts. Wait a moment and try again."));
      if (grant === 'signup' && !response.ok) {
        const reason = await response.json().catch(() => null);
        if (reason?.code === 'signup_disabled') throw new LoginError(ui("Yeni hesap kaydı kapalı. Mevcut hesabınla giriş yap.","Registration closed. Sign in with an existing account."));
        if (reason?.code === 'weak_password') throw new LoginError(ui("Bu parola yeterince güçlü değil. Daha uzun bir parola dene.","Password too weak. Try a longer password."));
        throw new LoginError(ui("Kayıt tamamlanamadı. Bilgilerini kontrol et veya mevcut hesabınla giriş yap.","Could not register. Check your details or sign in with an existing account."));
      }
      if ([400, 401, 422].includes(response.status)) throw new LoginError(grant === 'password'
        ? ui("Giriş yapılamadı. E-posta, parola ve hesabının doğrulanmış olduğunu kontrol et.","Could not sign in. Check your email, password and account confirmation.") : ui("Kayıtlı oturum yenilenemedi. Tekrar giriş yap.","Could not refresh the saved session. Sign in again."));
      if (!response.ok) throw new LoginError(ui("Hesap sağlayıcısına ulaşılamadı. Daha sonra tekrar dene.","Cannot reach your account provider. Try again later."));
      let value: unknown = await response.json();
      if(attempt!==this.generation||controller.signal.aborted)return;
      if(isObject(value)&&typeof value.access_token==='string'&&!assurance(value.access_token)){
        const factor=verifiedFactors(value.user)[0];
        if(factor){
          issuedToken=value.access_token;
          this.clear();
          const code=await this.waitForCode(controller.signal);
          if(attempt!==this.generation||controller.signal.aborted)return;
          this.publish({phase:'signingIn'});
          try{
            const elevated=await challenge(this.config,issuedToken,factor.id,code,controller.signal);
            value={...elevated,user:elevated.user??value.user};
          }catch{throw new LoginError(ui("İkinci adım doğrulanamadı. Giriş yapıp yeni bir kod dene.","Verification failed. Sign in and try a new code."))}
        }
      }
      if (grant === 'signup' && isObject(value) && !value.access_token && typeof value.id === 'string' && uuid.test(value.id)) {
        if (attempt === this.generation && !controller.signal.aborted) this.publish({
          phase: 'signedOut', confirmation: true,
          message: ui("E-postanı kontrol et. Onay bağlantısı geldiyse hesabını doğrula, ardından giriş yap.","Check your inbox. If you received a confirmation link, verify your account before signing in."),
        });
        return;
      }
      if (!isObject(value) || typeof value.access_token !== 'string' || !value.access_token.length
        || value.access_token.length > 16384 || value.token_type !== 'bearer'
        || typeof value.expires_in !== 'number' || !Number.isSafeInteger(value.expires_in)
        || value.expires_in <= 0 || value.expires_in > 604800) throw new LoginError(ui("Hesap sağlayıcısının yanıtı doğrulanamadı.","Could not verify the account provider response."));
      issuedToken = value.access_token;
      const refresh = value.refresh_token;
      if (remember && (typeof refresh !== 'string' || !refresh.length || refresh.length > 8192))
        throw new LoginError(ui("Kalıcı oturum bilgisi doğrulanamadı.","Could not verify saved session details."));
      const expiresAt = startedAt + value.expires_in * 1000;
      if (controller.signal.aborted) return;
      // Preview validates the token at its issuer and never forwards it to a local port.
      const verified = await requestOnline(isPreview ? this.config.issuer + '/user' : `${API_URL}/api/v1/auth/session`, {
        headers: { Authorization: `Bearer ${issuedToken}`, ...(isPreview ? {apikey: this.config.publishableKey} : {}) }, credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      });
      if (!verified.ok) throw new LoginError(ui("Metis oturumu doğrulayamadı. Bağlantını ve hesap ayarlarını kontrol et.","Metis could not verify your session. Check your connection and account settings."));
      const result: unknown = await verified.json();
      if (!isObject(result) || (!isPreview && (result.authenticated !== true || result.state !== 'signedIn')))
        throw new LoginError(ui("Metis oturumu doğrulanamadı.","Could not verify your Metis session."));
      const user = isPreview ? result : result.user;
      if (!isObject(user) || typeof user.id !== 'string' || !uuid.test(user.id)
        || (isPreview && (!isObject(value.user) || user.id !== value.user.id || user.is_anonymous === true))
        || (previousUser !== null && user.id !== previousUser)
        || (lease && user.id !== lease.userId)) throw new LoginError(ui("Metis oturumu doğrulanamadı.","Could not verify your Metis session."));
      if (attempt !== this.generation || controller.signal.aborted) return;
      if (expiresAt <= Date.now()) throw new LoginError(ui("Oturumun süresi doldu. Tekrar giriş yap.","Your session expired. Sign in again."));
      const account=isPreview ? user : value.user;
      const profile=readProfile(account,user.id);
      const welcome=grant==='signup'||(isObject(account)&&account.id===user.id&&isObject(account.user_metadata)&&account.user_metadata.metis_welcome===true);
      const nextLease = remember ? {userId:user.id, until:startedAt + 7 * 86400000, profile} : undefined;
      if (remember) await this.disk(async () => {
        if (attempt === this.generation && !controller.signal.aborted) await this.vault!.write(refresh as string, nextLease);
      });
      if (attempt !== this.generation || controller.signal.aborted) return;
      if (expiresAt <= Date.now()) throw new LoginError(ui("Oturumun süresi doldu. Tekrar giriş yap.","Your session expired. Sign in again."));
      clearTimeout(this.timer);
      this.lease = nextLease;
      this.accessToken = issuedToken;
      issuedToken = null;
      this.refreshToken = remember ? refresh as string : null;
      this.renewAt = remember ? expiresAt - Math.min(60000, value.expires_in * 500) : expiresAt;
      this.publish({ phase: 'signedIn', fresh:grant!=='refresh_token', userId: user.id, expiresAt, remembered: remember, profile, welcome });
      this.timer = setTimeout(this.checkExpiry, Math.max(0, this.renewAt - Date.now()));
    } catch (error) {
      if (attempt === this.generation) {
        this.clear();
        let cleanupFailed = false;
        // A refresh may already have rotated the server token. Never retry an ambiguous old token.
        if ((refreshAttempted || issuedToken) && this.vault) {
          try { await this.disk(() => this.vault!.clear()); } catch { cleanupFailed = true; }
        }
        if (attempt === this.generation) this.publish({ phase: 'signedOut', retrySaved: grant === 'refresh_token' && !refreshAttempted, retryClear: cleanupFailed, message: cleanupFailed
          ? ui("Kayıtlı oturum silinemedi. Çıkışı tekrar dene; cihazdaki kayıt kalmış olabilir.","Could not delete the saved session. Try signing out again. The session may still be saved.")
          : error instanceof LoginError ? error.message
            : error instanceof SessionVaultBusyError ? ui("Metis başka bir pencerede açık. Diğer Metis pencerelerini kapatıp tekrar giriş yap.","Metis is open in another window. Close other Metis windows and sign in again.")
              : ui("Giriş tamamlanamadı. Bağlantıyı ve cihazdaki oturum alanını kontrol edip tekrar dene.","Could not sign in. Check your connection and local session storage, then try again.") });
      }
    } finally {
      if (issuedToken) void this.revoke(issuedToken);
      if (this.pending === controller) this.pending = null;
    }
  }
  // Page closure forgets process memory without revoking the explicitly remembered session.
  suspend = () => { ++this.generation; this.pending?.abort(); this.pending = null; this.clear(); this.publish({ phase: 'signedOut' }); };
  cancel() {
    this.suspend();
    if (this.vault) {
      const attempt = this.generation;
      void this.disk(() => this.vault!.clear()).catch(() => {
        if (attempt === this.generation) this.publish({ phase: 'signedOut', retryClear: true, message: ui("Kayıtlı oturum silinemedi. Çıkışı tekrar dene.","Could not remove saved session. Try signing out again.") });
      });
    }
  }
  checkExpiry = () => {
    if (this.view.phase !== 'signedIn' || Date.now() < this.renewAt) return;
    if (this.pending) {
      if (this.view.expiresAt <= Date.now()) {
        this.clear();
        this.publish({ phase: 'signingIn', restoring: true });
      }
      return;
    }
    const refresh = this.refreshToken;
    if (offline()) {
      if (refresh && this.openLocal(refresh, this.lease)) return;
      if (this.view.expiresAt > Date.now()) {
        clearTimeout(this.timer);
        this.timer = setTimeout(this.checkExpiry, this.view.expiresAt - Date.now());
        return;
      }
      this.clear();
      this.publish({phase:'signedOut',message:ui("Oturumun süresi doldu. İnternete bağlanıp tekrar giriş yap.","Session expired. Reconnect and sign in again."),retrySaved:!!refresh});
      return;
    }
    if (refresh) { void this.exchange('refresh_token', async () => ({ refresh_token: refresh }), true); }
    else { this.clear(); this.publish({ phase: 'signedOut', message: ui("Oturumun süresi doldu. Tekrar giriş yap.","Your session expired. Sign in again.") }); }
  };
  async signOut() {
    if (this.view.phase === 'signingOut') return;
    const token = this.accessToken;
    this.suspend();
    const attempt = this.generation;
    this.publish({ phase: 'signingOut' });
    let cleared = true;
    try { if (this.vault) await this.disk(() => this.vault!.clear()); } catch { cleared = false; }
    const revoked = token ? await this.revoke(token) : true;
    if (attempt === this.generation) this.publish({ phase: 'signedOut', retryClear: !cleared, message: !cleared
      ? ui("Kayıtlı oturum silinemedi. Çıkışı tekrar dene; cihazdaki kayıt kalmış olabilir.","Could not delete the saved session. Try signing out again. The session may still be saved.")
      : revoked ? ui("Bu cihazdan çıkış yapıldı.","Signed out on this device.") : ui("Bu cihazdan çıkış yapıldı. Sunucudaki oturumun kapatıldığı doğrulanamadı.","Signed out on this device. Could not confirm sign-out on the server.") });
  }
  private async revoke(token: string): Promise<boolean> {
    if (!this.config) return false;
    try {
      const response = await requestOnline(`${this.config.issuer}/logout?scope=local`, {
        method: 'POST', headers: { apikey: this.config.publishableKey, Authorization: `Bearer ${token}` },
        credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch { return false; }
  }
}
const config = loginSettings.kind === 'ready' ? loginSettings.config : undefined;
export const loginStore = new LoginStore(config, config ? nativeVault(config.issuer) : undefined);
