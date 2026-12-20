import {useLayoutEffect,useRef,useState} from 'react';
import {ChevronRight,Copy,Search,X} from 'lucide-react';
import {version} from '../../src-tauri/tauri.conf.json';
import {language,ui} from './language';

const topics=[
 ['Dashboard','Genel bakış','Overview','Sağdaki ayar simgesinden bölümleri taşı, gizle veya genişlet. Yıldızla sık açtığın kayıtları üstte tut.','Use the sliders to reorder, hide or widen sections. Use the star to pin frequent items.'],
 ['Tasks','Görevler ve projeler','Tasks and projects','Bir görev ekle, tarih ve öncelik seç. Pano sekmesinde işleri grupla. Projeler bölümünde aynı hedefe ait işleri bir araya getir.','Add a task, then set a date and priority. Group tasks on the board or collect related work in Projects.'],
 ['Notes','Notlar','Notes','Yeni not açıp bir başlık yaz. Ctrl + S ile kaydet. Koleksiyon ve etiketlerle düzenle, sık kullandıklarını sabitle.','Create a note, give it a title and press Ctrl + S to save. Use collections, tags and pins to keep it organized.'],
 ['Calendar','Takvim','Calendar','Bir gün seçip etkinlik veya görev ekle. Saatler yanlışsa önce takvimin saat dilimini kontrol et.','Select a day to add an event or task. Check the calendar time zone if times look wrong.'],
 ['Finance','Finans','Finance','Önce hesaplarını ekle. İşlemlerden gerçek gelir ve giderlerini, Borçlar bölümünden taksitleri takip et. Önceki aya gitmek için ay seçiciyi kullan.','Add accounts first. Track actual income and expenses in Transactions and installments in Debts. Use the month selector to review earlier months.'],
 ['Files','Dosyalar','Files','Dosya ekle veya klasör oluştur. Bulutta saklamak için dosya aktarım izinlerini kontrol et. Tek dosya sınırı 20 MiB.','Add files or create folders. Check transfer permissions to store file contents in the cloud. Each file can be up to 20 MiB.'],
 ['Habits','Takip ve hedefler','Tracking and goals','Alışkanlığın günlerini belirle, yaptığın günleri işaretle. Sayısal bir hedef için Ölçümler bölümünü kullan.','Choose days for a habit and mark each day you complete it. Use Measurements to track a numeric goal.'],
 ['Library','Kayıtlar ve arama','Library and search','Ctrl + K ile aramayı aç. Tür ve tarih seçerek sonuçları daralt. Ctrl + Shift + K ile favoriler, arşiv ve çöp kutusuna ulaş.','Press Ctrl + K to search. Narrow results by type and date. Ctrl + Shift + K opens favorites, archive and trash.'],
 ['Assistant','Asistan','Assistant','Üst çubuktaki yıldız simgesinden sohbeti aç. Yanıt kaynağını ve paylaşım tercihlerini Ayarlar → Asistan bölümünde kontrol et.','Open chat from the sparkles icon in the toolbar. Check the response source and sharing preferences in Settings → Assistant.'],
 ['Notifications','Hatırlatmalar','Reminders','Zil simgesinden bildirimleri aç. Uyarı gelmiyorsa sessiz saatleri ve Windows bildirim izinlerini kontrol et.','Open notifications with the bell. Check quiet hours and Windows notification permissions if alerts are missing.'],
 ['Settings','Görünüm ve klavye','Appearance and keyboard','Ayarlar → Görünüm altında yazıları büyütebilir ve hareketi azaltabilirsin. F6 ile alanlar, oklarla sekmeler arasında ilerle. Ctrl + / tüm kısayolları açar.','Change text size and reduce motion under Settings → Appearance. F6 moves across regions and arrow keys move between tabs. Ctrl + / opens shortcuts.'],
 ['Data','Eşitleme ve yedekler','Sync and backups','Bağlantı yokken kaydedilen değişiklikler cihazında kalır. Bilgisayar değiştirmeden önce Ayarlar → Veri ve yedekler bölümünden parolalı taşınabilir yedek al.','Changes saved offline stay on this device. Before switching computers, make a password-protected portable backup in Settings → Data and backups.'],
 ['Account','Hesaba erişim','Account access','Parolanı unuttuysan giriş ekranında Parolamı unuttum seçeneğini kullan. Kod gelmiyorsa adresini ve gereksiz posta klasörünü kontrol et.','Use Forgot password on the sign-in screen. If no code arrives, check your address and spam folder.'],
] as const;

export function Help({current=''}:{current?:string}){
  const [query,search]=useState('');
  const [kind,choose]=useState('0');
  const [message,write]=useState('');
  const [status,report]=useState('');
  const categories=[ui('Sorun','Issue'),ui('Öneri','Suggestion'),ui('Kullanım deneyimi','Usability')];
  const list=topics.map(([id,tr,en,a,b])=>({id,title:ui(tr,en),body:ui(a,b)}))
    .filter(x=>(x.title+' '+x.body).toLocaleLowerCase(language).includes(query.trim().toLocaleLowerCase(language)))
    .sort((a,b)=>Number(b.id===current)-Number(a.id===current));
  const text=['Metis Pre '+version,categories[Number(kind)],message.trim()].join('\n');
  const preview=useRef<HTMLTextAreaElement>(null);
  async function copy(){
    try{await navigator.clipboard.writeText(text);report(ui('Kopyalandı. Paylaşmak istediğin yere yapıştırabilirsin.','Copied. Paste it where you want to share it.'))}
    catch{preview.current?.select();report(ui('Kopyalamak için Ctrl + C tuşlarına bas.','Press Ctrl + C to copy.'))}
  }
  return <section className="help-center">
    <h2>{ui('Nasıl yardımcı olabiliriz?','How can we help?')}</h2>
    <label className="help-search"><Search size={16} aria-hidden="true"/><input type="search" value={query} onChange={e=>search(e.target.value)}
      aria-label={ui('Yardımda ara','Search help')} placeholder={ui('Konu veya özellik ara','Find a topic or feature')}/></label>
    {!list.length&&<p role="status">{ui('Bu ifadeyle eşleşen konu yok. Daha kısa bir sözcük dene.','No topics match. Try a shorter keyword.')}</p>}
    {list.map(({id,title,body})=><details key={id} open={id===current||list.length===1}>
      <summary><ChevronRight size={16} aria-hidden="true"/>{title}</summary><p>{body}</p>
    </details>)}
    {!current&&<form className="feedback-form" data-workspace-dirty={!!message.trim()} onSubmit={e=>{e.preventDefault();void copy()}}>
      <h2>{ui('Geri bildirim hazırla','Prepare feedback')}</h2>
      <p>{ui('Parola veya kişisel bilgi ekleme. Yalnızca aşağıdaki metin kopyalanır. Metis bunu kaydetmez veya göndermez.','Leave out passwords and personal information. Only the text below is copied. Metis does not save or send it.')}</p>
      <label>{ui('Konu','Topic')}<select value={kind} onChange={e=>{choose(e.target.value);report('')}}>{categories.map((v,i)=><option key={v} value={i}>{v}</option>)}</select></label>
      <label>{ui('Mesaj','Message')}<textarea maxLength={2000} rows={4} value={message} onChange={e=>{write(e.target.value);report('')}}
        placeholder={ui('Ne yapmak istedin? Ne oldu?','What were you trying to do? What happened?')}/></label>
      {!!message.trim()&&<textarea className="feedback-preview" aria-label={ui('Kopyalanacak metin','Text to copy')} readOnly rows={4} ref={preview} value={text}/>}
      <div><button type="submit" className="primary-button" disabled={!message.trim()}><Copy size={15}/>{ui('Metni kopyala','Copy text')}</button>
        {message&&<button type="button" className="text-button" onClick={()=>{write('');report('')}}>{ui('Temizle','Clear')}</button>}</div>
      <p role="status">{status}</p>
    </form>}
  </section>
}

export function PageHelp({current,close}:{current:string;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{
   const dialog=ref.current!;
   dialog.showModal();
   dialog.querySelector('input')?.focus();
   return ()=>dialog.close();
 },[]);
 return <dialog ref={ref} className="help-dialog" aria-label={ui('Sayfa yardımı','Page help')} onCancel={e=>{e.preventDefault();close()}}>
    <div className="help-head"><strong>{ui('Metis yardımı','Metis help')}</strong><button className="icon-button" aria-label={ui('Kapat','Close')} onClick={close}><X size={17}/></button></div>
    <Help current={current}/>
 </dialog>
}
