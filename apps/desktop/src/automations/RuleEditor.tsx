import {Eye,Play,Copy,FlaskConical} from 'lucide-react';
import {TemporalField} from '../ui/TemporalField';
import {triggers,switchTrigger,needsProject,notifyOnly,actionName,type Rule,type Trigger,type Page,type Report} from './client';

const descriptions:Record<Trigger,string>={
 daily:'Seçtiğin her gün bir kez çalışır.',
 weekly:'Pazartesi başlayan haftanın ilk uygun gününde bir kez çalışır. Plan o anda açık olan, bu haftaya tarihli görevleri içerir.',
 taskDue:'Son günü gelen veya geçen her açık görev için bir kez çalışır. Son gün değişirse tekrar değerlendirir.',
 goalDue:'Bugün ile seçtiğin gün arasında süresi dolacak aktif, tamamlanmamış her hedef için bir kez çalışır.',
 projectProgress:'Seçilen projede biten görevlerin oranı eşiğe ulaştığında bir kez çalışır. Görevi olmayan projeler bekler.',
 budget:'Bu ay herhangi bir kategoride kayıtlı giderler bütçe eşiğine ulaştığında ayda bir bildirim verir. Tutar ve kategori paylaşılmaz.',
 billDue:'Finans planındaki fatura tarihlerini kontrol eder. Aynı güne ait faturalar tek uyarıda birleşir. Ödenip ödenmediği kontrol edilmez.',
};
type Props={draft:Rule;projects:Page['projects'];saved:boolean;busy:boolean;dirty:boolean;preview:Report|null;
 change:(r:Rule)=>void;save:()=>void;close:()=>void;copy:()=>void;execute:(mode:'simulate'|'preview'|'run')=>void};
export function RuleEditor({draft:d,projects,saved,busy,dirty,preview,change,save,close,copy,execute}:Props){
 const patch=(value:Partial<Rule>)=>change({...d,...value});
 const t=d.trigger,percent=t==='budget'||t==='projectProgress';
 const min=percent?1:0,max=percent?100:30;
 const invalid=!d.title.trim()||!d.actionTitle.trim()||!d.startDate||!d.at||!d.timeZone.trim()||!d.weekdays.length||
  !!d.endDate&&d.endDate<d.startDate||t==='projectProgress'&&!d.projectId||
  d.threshold!==undefined&&(!Number.isInteger(d.threshold)||d.threshold<min||d.threshold>max);
 const due=t==='taskDue'||t==='goalDue'||t==='billDue'||t==='weekly';
 return <form onSubmit={e=>{e.preventDefault();if(!invalid&&dirty)save()}}>
   <div className="section-heading"><h3>{saved?'Kuralı düzenle':'Yeni kural'}</h3>
     <div className="work-actions">{saved&&<button className="text-button" type="button" disabled={busy||dirty} onClick={copy}><Copy size={14}/> Kopyala</button>}
       <small>{dirty?'Kaydedilmedi':'Kaydedildi'}</small></div></div>
   <fieldset disabled={busy}>
     <label>Kural adı<input required maxLength={200} value={d.title} onChange={e=>patch({title:e.target.value})}/></label>
     <h4>Koşul</h4>
     <label>Tetikleyici<select value={t} onChange={e=>change(switchTrigger(d,e.target.value as Trigger))}>
       {Object.entries(triggers).map(([key,title])=><option key={key} value={key}>{title}</option>)}
     </select></label>
     {needsProject(t)&&<label>{t==='projectProgress'?'Proje':'Proje filtresi ve yeni görevin projesi'}
       <select required={t==='projectProgress'} value={d.projectId??''} onChange={e=>patch({projectId:e.target.value||null})}>
         <option value="">{t==='projectProgress'?'Proje seç':'Proje koşulu yok'}</option>
         {d.projectId&&!projects.some(p=>p.id===d.projectId)&&<option value={d.projectId}>Proje bulunamadı</option>}
         {projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
       </select>
     </label>}
     {d.threshold!==undefined&&<label>{percent?'En az yüzde kaç?':'Kaç gün önceden? (0–30)'}
       <input type="number" min={min} max={max} required value={Number.isNaN(d.threshold)?'':d.threshold}
         onChange={e=>patch({threshold:e.target.valueAsNumber})}/></label>}
     <small>{descriptions[t]}</small>
     <h4>Zamanlama</h4>
     <div className="automation-fields">
       <label>Kontrol saati<TemporalField type="time" required value={d.at} onChange={e=>patch({at:e.target.value})}/></label>
       <label>Saat dilimi<input required list="automation-zones" maxLength={100} value={d.timeZone} onChange={e=>patch({timeZone:e.target.value})}/>
         <datalist id="automation-zones"><option value="Europe/Istanbul"/><option value="UTC"/><option value="Europe/Berlin"/><option value="America/New_York"/></datalist></label>
       <label>Başlangıç tarihi<TemporalField type="date" required value={d.startDate} onChange={e=>patch({startDate:e.target.value})}/></label>
       <label>Bitiş günü (isteğe bağlı)<TemporalField type="date" min={d.startDate} value={d.endDate??''} onChange={e=>patch({endDate:e.target.value||undefined})}/></label>
     </div>
     {d.endDate&&d.endDate<d.startDate&&<small role="alert">Bitiş günü başlangıçtan önce olamaz.</small>}
     <div className="automation-week" aria-label="Çalışma günleri">
       {['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((day,i)=><label key={day}><input type="checkbox" checked={d.weekdays.includes(i+1)}
         onChange={e=>patch({weekdays:e.target.checked?[...d.weekdays,i+1].sort():d.weekdays.filter(v=>v!==i+1)})}/>{day}</label>)}
     </div>
     <div className="work-actions">{['Her gün','Hafta içi','Hafta sonu'].map((label,i)=><button type="button" className="text-button" key={label}
       onClick={()=>patch({weekdays:[[1,2,3,4,5,6,7],[1,2,3,4,5],[6,7]][i]})}>{label}</button>)}</div>
     {!d.weekdays.length&&<small role="alert">En az bir gün seç.</small>}
     <h4>İşlem</h4>
     <label>Eylem<select value={d.action} onChange={e=>patch({action:e.target.value as Rule['action']})}>
       <option value="notify">Uygulama içi bildirim oluştur</option>
       {!notifyOnly(t)&&<><option value="task">Görev oluştur</option><option value="note">Not oluştur</option></>}
     </select></label>
     <label>Oluşacak kaydın başlığı<input required maxLength={200} value={d.actionTitle} onChange={e=>patch({actionTitle:e.target.value})}/></label>
     <label>Açıklama / not içeriği<textarea rows={4} maxLength={3000} value={d.body} onChange={e=>patch({body:e.target.value})}/></label>
     <small>{'{date}'} çalışma günü{t!=='daily'&&' · {source} kaynak adı'}{due&&' · {due} son gün'}
       {t==='weekly'&&' · {plan} açıklamada en fazla 20 görev başlığı'}</small>
     <div className="work-actions">
       <label className="workspace-check"><input type="checkbox" disabled={d.lifecycle==='trashed'} checked={d.enabled} onChange={e=>patch({enabled:e.target.checked})}/> Kural etkin</label>
       <label>Durum<select value={d.lifecycle} onChange={e=>patch({lifecycle:e.target.value as Rule['lifecycle'],enabled:e.target.value==='active'&&d.enabled})}>
         <option value="active">Aktif</option><option value="trashed">Çöp kutusu</option></select></label>
     </div>
   </fieldset>
   <div className="work-actions">
     <button className="primary-button" disabled={busy||!dirty||invalid}>Kaydet</button>
     <button type="button" className="secondary-button" disabled={busy||invalid} onClick={()=>execute('simulate')}><FlaskConical size={15}/> Koşulu dene</button>
     <button type="button" className="secondary-button" disabled={busy||dirty||!saved} onClick={()=>execute('preview')}><Eye size={15}/> Önizle</button>
     <button type="button" className="text-button" disabled={busy} onClick={close}>Kapat</button>
   </div>
   {preview&&<div className="automation-preview" role="status">
     <h4>{preview.simulation?'Koşul denemesi':'Çalışma önizlemesi'}</h4>
     {preview.simulation&&<p>Bugünün kayıtlarıyla, etkinlik ve zamanlama koşulları dışında denendi. Hiçbir kayıt oluşturulmadı.</p>}
     {preview.reason&&<p>{preview.reason}</p>}
     {!preview.candidates.length&&!preview.reason&&<p>Koşula uyan kayıt yok.</p>}
     {preview.candidates.map(c=><div key={c.id}><strong>{actionName(c.action)} · {c.title}</strong>
       {c.body&&<p style={{whiteSpace:'pre-wrap'}}>{c.body}</p>}{c.problem&&<p role="alert">{c.problem}</p>}
     </div>)}
     {!preview.simulation&&<><button type="button" className="secondary-button" disabled={busy||dirty||!preview.candidates.some(c=>!c.problem)}
       onClick={()=>execute('run')}><Play size={15}/> Uygun işlemleri çalıştır</button>
       <p>Koşullar yeniden denetlenir. Sonuçlar değiştiyse yeni önizleme gerekir.</p></>}
   </div>}
 </form>
}
