import {useEffect,useRef,useState} from 'react';
import {invokeLocal} from './localCommit';
import type {TaskOwner} from '../tasks/client';

type Candidate={entity:string;id:string;title:string;pending:boolean;rejected:boolean;dirty:boolean;pendingAction:string};
const names:Record<string,string>={note:'Not',project:'Proje',goal:'Hedef',event:'Etkinlik',account:'Finans hesabı',file:'Dosya',folder:'Klasör',assistant:'Asistan sohbeti',automation:'Otomasyon',installment:'Taksit planı',transfer:'Hesaplar arası transfer',practice:'Alışkanlık / rutin',checkin:'Günlük işaretleme',finance:'Finans',budget:'Bütçe',taskPlan:'Görev planı'};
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
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);try{await action();}catch(e){if(mounted.current)setMessage(e instanceof Error?e.message:e==='recoveryRequired'?'Yedekten dönüş nedeniyle gönderim kilitli.':e==='conflict'?'Kayıt değişti veya bulutla uzlaştırma gerekiyor. Listeyi yenile.':'Gönderim hazırlanamadı. Yerel veri korunuyor.');}finally{lock.current=false;if(mounted.current)setBusy(false);}}
 async function discard(item:Candidate){
  await invokeLocal('outbound_discard',{owner,entity:item.entity,id:item.id});
  if(mounted.current){await load(offset);setMessage('Reddedilen istek kaldırıldı. Yerel kayıt korundu. Aşağıdan bulut kopyasıyla karşılaştırabilirsin.');}
 }
 return <article className="panel">
  <h3>Gönderim geçmişi ve kurtarma</h3>
  <p>Bekleyen işlemler arka planda sürdürülür. Bu araçları yalnızca bir sorunu incelerken kullan.</p>
  <p>Yarım kalan gönderim aynı işlemle tekrar denenir. Yalnızca sunucunun kesin olarak reddettiği istek kaldırılabilir; ardından bulut kopyasını aşağıdaki karşılaştırma alanından inceleyebilirsin.</p>
  <button className="text-button" disabled={busy} onClick={()=>void run(()=>load(0))}>Listeyi yenile</button>
  {message&&<p role="status">{message}</p>}
  <ul className="overview-list">{items.map(item=><li key={item.entity+item.id}>
   <div><strong>{item.title||(item.entity==='taskPlan'?'Görev planı':'Bekleyen işlem')}</strong><p>{names[item.entity]}{item.rejected?' · Sunucu reddetti':item.pending?(item.pendingAction==='delete'?' · Onaylanmış silme bekliyor':' · Yarım kalan gönderim'):''}</p></div>
   {item.rejected?<button className="secondary-button" disabled={busy} onClick={()=>void run(()=>discard(item))}>Reddedilen isteği kaldır</button>
    :<span>{item.dirty||item.pending?'Bekliyor':'Güncel'}</span>}
  </li>)}</ul>
  <div className="workspace-quick-links"><button disabled={busy||offset===0} className="text-button" onClick={()=>void run(()=>load(Math.max(0,offset-50)))}>Önceki</button><button disabled={busy||items.length<50} className="text-button" onClick={()=>void run(()=>load(offset+50))}>Sonraki</button></div>
 </article>;
}
