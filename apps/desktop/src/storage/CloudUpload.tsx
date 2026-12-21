import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import {invokeLocal} from './localCommit';
import type {TaskOwner} from '../tasks/client';

type Candidate={entity:string;id:string;title:string;pending:boolean;rejected:boolean;dirty:boolean;pendingAction:string};
const names:Record<string,string>={note:ui("Not","Note"),project:ui("Proje","Project"),goal:ui("Hedef","Goal"),event:ui("Etkinlik","Event"),account:ui("Finans hesabı","Financial account"),file:ui("Dosya","File"),folder:ui("Klasör","Folder"),assistant:ui("Asistan sohbeti","Assistant chat"),automation:ui("Otomasyon","Automation"),installment:ui("Taksit planı","Installment plan"),transfer:ui("Hesaplar arası transfer","Transfer between accounts"),practice:ui("Alışkanlık / rutin","Habit / routine"),checkin:ui("Günlük işaretleme","Daily check-in"),finance:ui("Finans","Finance"),budget:ui("Bütçe","Budget"),taskPlan:ui("Görev planı","Task plan")};
export function CloudUpload({owner}:{owner:TaskOwner}){
 const [items,setItems]=useState<Candidate[]>([]);
 const [offset,setOffset]=useState(0);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const mounted=useRef(true),lock=useRef(false);
 async function load(n:number){
  const rows=await invokeLocal('outbound_list',{owner,offset:n}) as Candidate[];
  if(mounted.current){setItems(rows);setOffset(n);}
 }
 useEffect(()=>{
  mounted.current=true;
  void run(()=>load(0));
  return()=>{mounted.current=false};
 },[owner.projectRef,owner.userId]);
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);try{await action();}catch(e){if(mounted.current)setMessage(e instanceof Error?e.message:e==='recoveryRequired'?ui("Yedekten dönüş nedeniyle gönderim kilitli.","Uploads locked after restore."):e==='conflict'?ui("Kayıt değişti veya bulutla uzlaştırma gerekiyor. Listeyi yenile.","Record changed or needs reconciliation. Refresh the list."):ui("Gönderim hazırlanamadı. Yerel veri korunuyor.","Upload preparation failed. Local data is safe."));}finally{lock.current=false;if(mounted.current)setBusy(false);}}
 async function discard(item:Candidate){
  await invokeLocal('outbound_discard',{owner,entity:item.entity,id:item.id});
  if(mounted.current){await load(offset);setMessage(ui("Reddedilen istek kaldırıldı. Yerel kayıt korundu. Aşağıdan bulut kopyasıyla karşılaştırabilirsin.","Rejected request removed. Local record kept. Compare with the cloud copy below."));}
 }
 return <article className="panel">
  <h3>{ui("Gönderim geçmişi ve kurtarma","Upload history and recovery")}</h3>
  <p>{ui("Bekleyen işlemler arka planda sürdürülür. Bu araçları yalnızca bir sorunu incelerken kullan.","Pending operations resume in the background. Use these tools for troubleshooting.")}</p>
  <p>{ui("Yarım kalan gönderim aynı işlemle tekrar denenir. Yalnızca sunucunun kesin olarak reddettiği istek kaldırılabilir; ardından bulut kopyasını aşağıdaki karşılaştırma alanından inceleyebilirsin.","Interrupted uploads retry the same operation. Only confirmed rejections can be removed. Then compare the cloud copy below.")}</p>
  <button className="text-button" disabled={busy} onClick={()=>void run(()=>load(0))}>{ui("Listeyi yenile","Refresh list")}</button>
  {message&&<p role="status">{message}</p>}
  <ul className="overview-list">{items.map(item=><li key={item.entity+item.id}>
   <div><strong>{item.title||(item.entity==='taskPlan'?ui("Görev planı","Task plan"):ui("Bekleyen işlem","Pending operation"))}</strong><p>{names[item.entity]}{item.rejected?' · Sunucu reddetti':item.pending?(item.pendingAction==='delete'?ui(" · Onaylanmış silme bekliyor"," · Confirmed deletion pending"):ui(" · Yarım kalan gönderim"," · Interrupted upload")):''}</p></div>
   {item.rejected?<button className="secondary-button" disabled={busy} onClick={()=>void run(()=>discard(item))}>{ui("Reddedilen isteği kaldır","Remove rejected request")}</button>
    :<span>{item.dirty||item.pending?ui("Bekliyor","Waiting"):ui("Güncel","Up to date")}</span>}
  </li>)}</ul>
  <div className="workspace-quick-links"><button disabled={busy||offset===0} className="text-button" onClick={()=>void run(()=>load(Math.max(0,offset-50)))}>{ui("Önceki","Previous")}</button><button disabled={busy||items.length<50} className="text-button" onClick={()=>void run(()=>load(offset+50))}>{ui("Sonraki","Next")}</button></div>
 </article>;
}
