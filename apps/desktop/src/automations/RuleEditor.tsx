import {ui} from '../ui/language';
import {Eye,Play,Copy,FlaskConical} from 'lucide-react';
import {TemporalField} from '../ui/TemporalField';
import {triggers,switchTrigger,needsProject,notifyOnly,actionName,type Rule,type Trigger,type Page,type Report} from './client';

const descriptions:Record<Trigger,string>={
 daily:ui("Seçtiğin her gün bir kez çalışır.","Runs once each selected day."),
 weekly:ui("Pazartesi başlayan haftanın ilk uygun gününde bir kez çalışır. Plan o anda açık olan, bu haftaya tarihli görevleri içerir.","Runs on the first eligible day of each week starting Monday. Includes tasks still open and due this week."),
 taskDue:ui("Son günü gelen veya geçen her açık görev için bir kez çalışır. Son gün değişirse tekrar değerlendirir.","Runs once per open task due today or overdue. Checks again if the deadline changes."),
 goalDue:ui("Bugün ile seçtiğin gün arasında süresi dolacak aktif, tamamlanmamış her hedef için bir kez çalışır.","Runs once per active unfinished goal due between today and your chosen date."),
 projectProgress:ui("Seçilen projede biten görevlerin oranı eşiğe ulaştığında bir kez çalışır. Görevi olmayan projeler bekler.","Runs once when project completion reaches the threshold. Projects without tasks wait."),
 budget:ui("Bu ay herhangi bir kategoride kayıtlı giderler bütçe eşiğine ulaştığında ayda bir bildirim verir. Tutar ve kategori paylaşılmaz.","One monthly alert when spending in any category reaches its budget threshold. Amounts and categories stay private."),
 billDue:ui("Finans planındaki fatura tarihlerini kontrol eder. Aynı güne ait faturalar tek uyarıda birleşir. Ödenip ödenmediği kontrol edilmez.","Checks bill dates in the financial plan. Groups bills for each day without checking payment status."),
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
   <div className="section-heading"><h3>{saved?ui("Kuralı düzenle","Edit rule"):ui("Yeni kural","New rule")}</h3>
     <div className="work-actions">{saved&&<button className="text-button" type="button" disabled={busy||dirty} onClick={copy}><Copy size={14}/> {ui("Kopyala","Copy")}</button>}
       <small>{dirty?ui("Kaydedilmedi","Not saved"):ui("Kaydedildi","Saved")}</small></div></div>
   <fieldset disabled={busy}>
     <label>{ui("Kural adı","Rule name")}<input required maxLength={200} value={d.title} onChange={e=>patch({title:e.target.value})}/></label>
     <h4>{ui("Koşul","Condition")}</h4>
     <label>{ui("Tetikleyici","Trigger")}<select value={t} onChange={e=>change(switchTrigger(d,e.target.value as Trigger))}>
       {Object.entries(triggers).map(([key,title])=><option key={key} value={key}>{title}</option>)}
     </select></label>
     {needsProject(t)&&<label>{t==='projectProgress'?ui("Proje","Project"):ui("Proje filtresi ve yeni görevin projesi","Project filter and destination for new tasks")}
       <select required={t==='projectProgress'} value={d.projectId??''} onChange={e=>patch({projectId:e.target.value||null})}>
         <option value="">{t==='projectProgress'?ui("Proje seç","Choose project"):ui("Proje koşulu yok","Any project")}</option>
         {d.projectId&&!projects.some(p=>p.id===d.projectId)&&<option value={d.projectId}>{ui("Proje bulunamadı","Project not found")}</option>}
         {projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
       </select>
     </label>}
     {d.threshold!==undefined&&<label>{percent?ui("En az yüzde kaç?","Minimum percentage"):ui("Kaç gün önceden? (0–30)","Days in advance (0–30)")}
       <input type="number" min={min} max={max} required value={Number.isNaN(d.threshold)?'':d.threshold}
         onChange={e=>patch({threshold:e.target.valueAsNumber})}/></label>}
     <small>{descriptions[t]}</small>
     <h4>{ui("Zamanlama","Schedule")}</h4>
     <div className="automation-fields">
       <label>{ui("Kontrol saati","Check time")}<TemporalField type="time" required value={d.at} onChange={e=>patch({at:e.target.value})}/></label>
       <label>{ui("Saat dilimi","Time zone")}<input required list="automation-zones" maxLength={100} value={d.timeZone} onChange={e=>patch({timeZone:e.target.value})}/>
         <datalist id="automation-zones"><option value="Europe/Istanbul"/><option value="UTC"/><option value="Europe/Berlin"/><option value="America/New_York"/></datalist></label>
       <label>{ui("Başlangıç tarihi","Start date")}<TemporalField type="date" required value={d.startDate} onChange={e=>patch({startDate:e.target.value})}/></label>
       <label>{ui("Bitiş günü (isteğe bağlı)","End date (optional)")}<TemporalField type="date" min={d.startDate} value={d.endDate??''} onChange={e=>patch({endDate:e.target.value||undefined})}/></label>
     </div>
     {d.endDate&&d.endDate<d.startDate&&<small role="alert">{ui("Bitiş günü başlangıçtan önce olamaz.","End date cannot precede start date.")}</small>}
     <div className="automation-week" aria-label={ui("Çalışma günleri","Working days")}>
       {[ui("Pzt","Mon"),ui("Sal","Tue"),ui("Çar","Wed"),ui("Per","Thu"),ui("Cum","Fri"),ui("Cmt","Sat"),ui("Paz","Sun")].map((day,i)=><label key={day}><input type="checkbox" checked={d.weekdays.includes(i+1)}
         onChange={e=>patch({weekdays:e.target.checked?[...d.weekdays,i+1].sort():d.weekdays.filter(v=>v!==i+1)})}/>{day}</label>)}
     </div>
     <div className="work-actions">{[ui("Her gün","Every day"),ui("Hafta içi","Weekdays"),ui("Hafta sonu","Weekend")].map((label,i)=><button type="button" className="text-button" key={label}
       onClick={()=>patch({weekdays:[[1,2,3,4,5,6,7],[1,2,3,4,5],[6,7]][i]})}>{label}</button>)}</div>
     {!d.weekdays.length&&<small role="alert">{ui("En az bir gün seç.","Select at least one day.")}</small>}
     <h4>{ui("İşlem","Action")}</h4>
     <label>{ui("Eylem","Action")}<select value={d.action} onChange={e=>patch({action:e.target.value as Rule['action']})}>
       <option value="notify">{ui("Uygulama içi bildirim oluştur","Create in-app notification")}</option>
       {!notifyOnly(t)&&<><option value="task">{ui("Görev oluştur","Create task")}</option><option value="note">{ui("Not oluştur","Create note")}</option></>}
     </select></label>
     <label>{ui("Oluşacak kaydın başlığı","New item title")}<input required maxLength={200} value={d.actionTitle} onChange={e=>patch({actionTitle:e.target.value})}/></label>
     <label>{ui("Açıklama / not içeriği","Description / note content")}<textarea rows={4} maxLength={3000} value={d.body} onChange={e=>patch({body:e.target.value})}/></label>
     <small>{'{date}'} {ui("çalışma günü","working days")}{t!=='daily'&&ui(" · {source} kaynak adı"," · {source} source name")}{due&&ui(" · {due} son gün"," · {due} deadline")}
       {t==='weekly'&&ui(" · {plan} açıklamada en fazla 20 görev başlığı"," · {plan} up to 20 task titles in the description")}</small>
     <div className="work-actions">
       <label className="workspace-check"><input type="checkbox" disabled={d.lifecycle==='trashed'} checked={d.enabled} onChange={e=>patch({enabled:e.target.checked})}/> {ui("Kural etkin","Rule enabled")}</label>
       <label>{ui("Durum","Status")}<select value={d.lifecycle} onChange={e=>patch({lifecycle:e.target.value as Rule['lifecycle'],enabled:e.target.value==='active'&&d.enabled})}>
         <option value="active">{ui("Aktif","Active")}</option><option value="trashed">{ui("Çöp kutusu","Trash")}</option></select></label>
     </div>
   </fieldset>
   <div className="work-actions">
     <button className="primary-button" disabled={busy||!dirty||invalid}>{ui("Kaydet","Save")}</button>
     <button type="button" className="secondary-button" disabled={busy||invalid} onClick={()=>execute('simulate')}><FlaskConical size={15}/> {ui("Koşulu dene","Test condition")}</button>
     <button type="button" className="secondary-button" disabled={busy||dirty||!saved} onClick={()=>execute('preview')}><Eye size={15}/> {ui("Önizle","Preview")}</button>
     <button type="button" className="text-button" disabled={busy} onClick={close}>{ui("Kapat","Close")}</button>
   </div>
   {preview&&<div className="automation-preview" role="status">
     <h4>{preview.simulation?ui("Koşul denemesi","Condition test"):ui("Çalışma önizlemesi","Run preview")}</h4>
     {preview.simulation&&<p>{ui("Bugünün kayıtlarıyla, etkinlik ve zamanlama koşulları dışında denendi. Hiçbir kayıt oluşturulmadı.","Tested using today’s records without schedule or enabled-state restrictions. Nothing was created.")}</p>}
     {preview.reason&&<p>{preview.reason}</p>}
     {!preview.candidates.length&&!preview.reason&&<p>{ui("Koşula uyan kayıt yok.","No items match the condition.")}</p>}
     {preview.candidates.map(c=><div key={c.id}><strong>{actionName(c.action)} · {c.title}</strong>
       {c.body&&<p style={{whiteSpace:'pre-wrap'}}>{c.body}</p>}{c.problem&&<p role="alert">{c.problem}</p>}
     </div>)}
     {!preview.simulation&&<><button type="button" className="secondary-button" disabled={busy||dirty||!preview.candidates.some(c=>!c.problem)}
       onClick={()=>execute('run')}><Play size={15}/> {ui("Uygun işlemleri çalıştır","Run eligible actions")}</button>
       <p>{ui("Koşullar yeniden denetlenir. Sonuçlar değiştiyse yeni önizleme gerekir.","Conditions will be checked again. Preview again if results change.")}</p></>}
   </div>}
 </form>
}
