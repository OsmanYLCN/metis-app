import {LanguagePicker} from '../ui/LanguagePicker';
import {Help} from '../ui/Help';
import {Updates} from '../desktop/Updates';
import {ui} from '../ui/language';
import {Languages} from 'lucide-react';
import {isPreview} from '../distribution';
import {useState,type ReactNode} from 'react';
import {DesktopPreferences} from '../desktop/DesktopPreferences';
import type {TaskOwner} from '../tasks/client';
import {AccountCard} from '../identity/AccountCard';
import {StorageCard} from '../storage/StorageCard';
import {PersonalSettings,OverviewOptions} from './PersonalSettings';
import './settings.css';
import {ArrowDown, ArrowUp, GripVertical, RotateCcw, Monitor, CalendarDays, PlusCircle, AlignJustify, Eye,
  PanelLeft, Sparkles, Palette, BarChart3, Keyboard, LayoutDashboard, Check, type LucideIcon} from 'lucide-react';
import {defaults,everyday,workAndStudy,captureTypes,widgets,type Widget,type Layout,type Theme} from './preferences';

type Controls={layout:Layout;change:(next:Layout)=>void};
export function LayoutEditor({layout,change}:Controls) {
 const [drag,setDrag]=useState<Widget|null>(null);
 function move(key:Widget,to:number){
   const order=layout.order.filter(k=>k!==key);
   order.splice(to,0,key);
   change({...layout,order});
 }
 return <section className="layout-editor panel">
   <div className="section-heading"><h2>{ui("Genel bakış bölümleri","Overview sections")}</h2>
   <button className="text-button" onClick={()=>change({...layout,hidden:defaults.hidden,order:defaults.order,personalGreeting:true,hideEmpty:true,
     wide:defaults.wide,actions:defaults.actions,showShortcuts:true,salutation:'',timed:false,inspire:false})}><RotateCcw size={14}/> {ui("Düzeni sıfırla","Reset layout")}</button></div>
   <div className="overview-options">
     <label><input type="checkbox" checked={layout.personalGreeting} onChange={e=>change({...layout,personalGreeting:e.target.checked})}/> {ui("Kişisel karşılama","Personal greeting")}</label>
     <label><input type="checkbox" checked={layout.hideEmpty} onChange={e=>change({...layout,hideEmpty:e.target.checked})}/> {ui("Boş listeleri gizle","Hide empty lists")}</label>
   </div>
   <OverviewOptions layout={layout} change={change}/>
   <p>{ui("Bölümleri sürükleyerek veya oklarla sırala. En az bir bölüm açık kalır.","Drag sections or use the arrows to reorder them. Keep at least one visible.")}</p>
   <ol>{layout.order.map((key,i)=>{
     const visible=!layout.hidden.includes(key);
     return <li key={key} draggable onDragStart={e=>{setDrag(key);e.dataTransfer.setData('text/plain',key);}} onDragEnd={()=>setDrag(null)}
       onDragOver={e=>{if(drag)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(drag)move(drag,i);setDrag(null);}}>
       <GripVertical size={16} aria-hidden="true"/>
       <label><input type="checkbox" checked={visible} disabled={visible&&layout.hidden.length===layout.order.length-1}
         onChange={()=>change({...layout,hidden:visible?[...layout.hidden,key]:layout.hidden.filter(k=>k!==key)})}/>{widgets[key]}</label>
       <button className="width-button" aria-pressed={layout.wide.includes(key)} aria-label={widgets[key]+ui(" tam genişlik"," full width")}
         onClick={()=>change({...layout,wide:layout.wide.includes(key)?layout.wide.filter(k=>k!==key):[...layout.wide,key]})}>
         {layout.wide.includes(key)?ui("Tam","Full"):ui("Yarım","Half")}</button>
       <button className="icon-button" aria-label={widgets[key]+ui(" yukarı"," up")} disabled={!i} onClick={()=>move(key,i-1)}><ArrowUp size={16}/></button>
       <button className="icon-button" aria-label={widgets[key]+ui(" aşağı"," down")} disabled={i===layout.order.length-1} onClick={()=>move(key,i+1)}><ArrowDown size={16}/></button>
     </li>
   })}</ol>
 </section>;
}
const sections = [
  ['',ui("Genel","General")],['appearance',ui("Görünüm","Appearance")],['menu',ui("Sol menü","Sidebar")],['overview',ui("Genel bakış","Overview")],
  ['shortcuts',ui("Klavye kısayolları","Keyboard shortcuts")],['notifications',ui("Bildirimler","Notifications")],['assistant',ui("Asistan","Assistant")],['automations',ui("Otomasyonlar","Automations")],['account',ui("Hesap","Account")],['data',ui("Veri ve yedekler","Data and backups")],
  ['updates',ui('Güncellemeler','Updates')],['help',ui('Yardım ve geri bildirim','Help & feedback')],
] as const;
type Module = {name:string;label:string;icon:LucideIcon};

function Row({icon:Icon,title,hint,children}:{icon:LucideIcon;title:string;hint:string;children:ReactNode}){
  return <div className="pref-row">
    <Icon size={18} aria-hidden="true"/>
    <div><strong>{title}</strong><p>{hint}</p></div>
    {children}
  </div>;
}
function Toggle({label,checked,change}:{label:string;checked:boolean;change:(v:boolean)=>void}){
  return <button type="button" className="pref-toggle" role="switch" aria-label={label}
    aria-checked={checked} onClick={()=>change(!checked)}><span/></button>;
}

function MenuPreferences({layout,change,modules,navigate}:Controls&{modules:Module[];navigate:(name:string)=>void}){
  const {pinned}=layout;
  const available=modules.filter(m=>m.name!=='Dashboard'&&m.name!=='Settings');
  const all=available.map(m=>m.name);
  const order=[...pinned,...all.filter(name=>!pinned.includes(name))];
  function move(i:number,by:number){
    const next=[...pinned];
    next.splice(i+by,0,...next.splice(i,1));
    change({...layout,pinned:next});
  }
  return <>
    <h2>{ui("Sol menüyü düzenle","Customize sidebar")}</h2>
    <p>{ui("Sık kullandığın bölümleri seç ve sırala. Gizlediğin bölümleri buradan veya aramadan açabilirsin.","Choose and reorder your main pages. Open hidden pages here or through search.")}</p>
    <div className="pref-presets">
      {([[ui("Günlük","Daily"),everyday],[ui("İş ve okul","Work and school"),workAndStudy],[ui("Sade","Simple"),['Calendar','Tasks','Notes']]] as const).map(([title,items])=>
        <button key={title} aria-pressed={pinned.join()===items.join()} onClick={()=>change({...layout,pinned:[...items]})}>{title}</button>)}
    </div>
    {order.map((name,i)=>{
      const {label,icon:Icon}=available.find(m=>m.name===name)!;
      const visible=i<pinned.length;
      return <div className="pref-menu-item" key={name}>
        <Icon size={17}/><span><button className="text-button" onClick={()=>navigate(name)}>{label}</button></span>
        {visible&&<>
          <button className="icon-button" disabled={i===0} aria-label={label+ui(" yukarı"," up")} onClick={()=>move(i,-1)}><ArrowUp size={15}/></button>
          <button className="icon-button" disabled={i===pinned.length-1} aria-label={label+ui(" aşağı"," down")} onClick={()=>move(i,1)}><ArrowDown size={15}/></button>
        </>}
        <Toggle label={label} checked={visible} change={on=>change({...layout,pinned:on?[...pinned,name]:pinned.filter(n=>n!==name)})}/>
      </div>
    })}
  </>;
}

export function SettingsView({layout,change,theme,setTheme,modules,navigate,section,owner,children,connection,refresh,openSetup}:Controls&{
 openSetup:()=>void;
 theme:Theme;setTheme:(value:Theme)=>void;modules:Module[];navigate:(route:string)=>void;
 section?:string;owner:TaskOwner|null;children:ReactNode;connection:string;refresh:()=>void;
}){
 const [contrast,setContrast]=useState(()=>document.documentElement.dataset.contrast==='high');
 const [failed,warn]=useState(false);
 function applyContrast(on:boolean){
   setContrast(on);
   document.documentElement.dataset.contrast=on?'high':'normal';
   try{localStorage.setItem('metis.ui.contrast',on?'high':'normal');warn(false)}catch{warn(true)}
 }
 const active=sections.find(([id])=>id===section)?.[0]??'';
 const update=(patch:Partial<Layout>)=>change({...layout,...patch});
 return <div className="preferences">
   <nav className="pref-tabs" aria-label={ui("Ayar bölümleri","Settings sections")}>
     {sections.map(([id,label])=><button key={id} aria-current={active===id?'page':undefined}
       onClick={()=>navigate(id?'Settings:'+id:'Settings')}>{label}</button>)}
   </nav>
   <section className="pref-content" key={active} aria-label={sections.find(([id])=>id===active)?.[1]}>
     {active==='help'&&<Help/>}
     {active==='updates'&&<Updates/>}
     {active===''&&<>
       <h2>{ui("Başlangıç ve kullanım","Getting started")}</h2>
       <Row icon={Languages} title={ui('Uygulama dili','App language')} hint={ui('Bu Windows profilinde geçerli. İngilizce ön izlemede bazı ayrıntılar Türkçe kalır.','Applies to this Windows profile. Some details remain in Turkish in the English preview.')}>
         <LanguagePicker/>
       </Row>
       <Row icon={Sparkles} title={ui("Başlangıç düzeni","Layout")} hint={ui("Hazır bir düzen seç veya kendi menünü oluştur.","Choose a preset or create a custom menu.")}>
         <button className="text-button" onClick={openSetup}>{ui("Kurulumu aç →","Open setup →")}</button>
       </Row>
       <Row icon={Monitor} title={ui("Açılış sayfası","Start page")} hint={ui("Metis’i açtığında ilk göreceğin sayfa.","The first page you see when you open Metis.")}>
         <select aria-label={ui("Açılış sayfası","Start page")} value={layout.start} onChange={e=>update({start:e.target.value})}>
           {modules.map(m=><option key={m.name} value={m.name}>{m.label}</option>)}
         </select>
       </Row>
       <Row icon={PlusCircle} title={ui("Hızlı ekle","Quick add")} hint={ui("Yeni bir kayıt eklerken ilk açılacak form.","The first form shown when creating an item.")}>
         <select aria-label={ui("Hızlı ekleme türü","Quick add type")} value={layout.quick} onChange={e=>update({quick:e.target.value as Layout['quick']})}>
           {Object.entries(captureTypes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
         </select>
       </Row>
       <Row icon={BarChart3} title={ui("Analiz dönemi","Analysis period")} hint={ui("Finans raporlarında gösterilecek süre.","Time range for financial reports.")}>
         <select aria-label={ui("Varsayılan analiz dönemi","Default analysis period")} value={layout.months} onChange={e=>update({months:Number(e.target.value) as Layout['months']})}>
           {[3,6,12].map(n=><option key={n} value={n}>{ui("Son","Last")} {n} {ui("ay","months")}</option>)}
         </select>
       </Row>
       <Row icon={CalendarDays} title={ui("Bugünün tarihi","Today’s date")} hint={ui("Sayfa başlıklarının üzerinde tarihi göster.","Show the date above page headings.")}>
         <Toggle label={ui("Bugünün tarihi","Today’s date")} checked={layout.showDate} change={showDate=>update({showDate})}/>
       </Row>
       <Row icon={Sparkles} title={ui("Otomatik işler","Automated actions")} hint={ui("Tekrarlayan işler ve izinler için kurallarını düzenle.","Manage rules and permissions for recurring actions.")}>
         <button className="text-button" onClick={()=>navigate('Automations')}>{ui("Kuralları aç →","Open rules →")}</button>
       </Row>
       <button className="text-button" onClick={()=>navigate('Settings:shortcuts')}><Keyboard size={18}/> {ui("Klavye kısayollarını göster","Show keyboard shortcuts")}</button>
       <button className="text-button pref-reset" onClick={()=>update({start:defaults.start,quick:defaults.quick,months:defaults.months,showDate:true})}><RotateCcw size={14}/> {ui("Genel ayarları sıfırla","Reset general settings")}</button>
     </>}
     {active==='appearance'&&<>
       <h2>{ui("Görünüm ve okunabilirlik","Appearance and readability")}</h2>
       <Row icon={Palette} title={ui("Tema","Theme")} hint={ui("Sistem seçeneği Windows’un görünümünü izler.","System follows your Windows theme.")}>
         <select aria-label={ui("Tema","Theme")} value={theme} onChange={e=>setTheme(e.target.value as Theme)}>
           <option value="system">{ui("Sistem","System")}</option><option value="light">{ui("Açık","Light")}</option><option value="dark">{ui("Koyu","Dark")}</option>
         </select>
       </Row>
       <Row icon={Eye} title={ui('Kontrastı artır','Increase contrast')} hint={failed?ui('Yalnızca bu oturumda geçerli.','Only applies to this session.'):ui('Metin, ayırıcı ve odak çizgilerini belirginleştir.','Make text, dividers and focus outlines easier to see.')}>
         <Toggle label={ui('Kontrastı artır','Increase contrast')} checked={contrast} change={applyContrast}/>
       </Row>
       <Row icon={Eye} title={ui("İçerik boyutu","Content size")} hint={ui("Yazıları ve denetimleri birlikte büyüt.","Scale text and controls together.")}>
         <select aria-label={ui("İçerik boyutu","Content size")} value={layout.scale} onChange={e=>update({scale:Number(e.target.value) as Layout['scale']})}>
           <option value="100">Normal</option><option value="110">{ui("Büyük","Large")}</option><option value="120">{ui("Çok büyük","Extra large")}</option>
         </select>
       </Row>
       <Row icon={AlignJustify} title={ui("Satır aralığı","Spacing")} hint={ui("Menü ve listelerdeki boşlukları ayarla.","Adjust spacing in menus and lists.")}>
         <select aria-label={ui("Satır aralığı","Spacing")} value={layout.compact?'compact':'regular'} onChange={e=>update({compact:e.target.value==='compact'})}>
           <option value="regular">{ui("Rahat","Comfortable")}</option><option value="compact">{ui("Sıkı","Compact")}</option>
         </select>
       </Row>
       <Row icon={PanelLeft} title={ui("Hareketi azalt","Reduce motion")} hint={ui("Geçişleri ve hareketli efektleri sınırla.","Limit transitions and animation.")}>
         <Toggle label={ui("Hareketi azalt","Reduce motion")} checked={layout.reduceMotion} change={reduceMotion=>update({reduceMotion})}/>
       </Row>
       <button className="text-button pref-reset" onClick={()=>{update({compact:false,scale:100,reduceMotion:false});applyContrast(false);setTheme('system')}}><RotateCcw size={14}/> {ui("Görünümü sıfırla","Reset appearance")}</button>
     </>}
     {active==='shortcuts'&&<>
       <h2>{ui("Klavye kısayolları","Keyboard shortcuts")}</h2>
       <p>{ui("Sayfa kısayolları sol menünün sırasına göre değişir.","Page shortcuts follow the order of your sidebar.")}</p>
       <dl className="metis-shortcuts">
         {[
           [ui('Sayfa yardımı','Page help'),'F1'],[ui('Gezinme, araçlar ve içerik arasında geç','Cycle through navigation, toolbar and content'),'F6 / Shift + F6'],[ui("Ara","Search"),'Ctrl + K'],[ui("Kayıtları düzenle","Organize records"),'Ctrl + Shift + K'],[ui("Desteklenen formlarda kaydet","Save in supported forms"),'Ctrl + S'],[ui("Hızlı ekle","Quick add"),'Ctrl + Shift + A'],[ui("Gelen kutusu","Inbox"),'Ctrl + Shift + I'],[ui("Sol menüyü aç veya kapat","Toggle sidebar"),'Ctrl + B'],
           [ui("Ayarlar","Settings"),'Ctrl + ,'],[ui("Klavye kısayolları","Keyboard shortcuts"),'Ctrl + /'],[ui("Geri veya ileri git","Back or forward"),'Alt + ← / →'],
           [ui("Son bildirilen işlemi geri al","Undo the last action"),'Ctrl + Z'],[ui("İşlem menüsünü aç","Open action menu"),'Shift + F10'],
           [ui("Tarih veya saat seç","Choose date or time"),'Alt + ↓'],[ui("Menüyü veya pencereyi kapat","Close menu or window"),'Esc'],
           ...['Dashboard',...layout.pinned].map((name,i)=>[modules.find(m=>m.name===name)?.label,'Ctrl + '+(i+1)])
         ].map(([label,key])=><div key={key}><dt>{label}</dt><dd><kbd>{key}</kbd></dd></div>)}
       </dl>
       <p>{ui("Yazı yazarken Ctrl + Z metni geri alır. Görevlerde, dosyalarda ve sol menüde sağ tıkla diğer işlemleri görebilirsin.","Ctrl + Z undoes typing while editing. Right-click tasks, files or the sidebar for more actions.")}</p>
     </>}
     {active==='menu'&&<MenuPreferences navigate={navigate} layout={layout} modules={modules} change={change}/>}
     {active==='overview'&&<>
       <Row icon={LayoutDashboard} title={ui("Hızlı işlem düğmeleri","Quick actions")} hint={ui("Genel bakışta görev, not, proje ve takvim kısayollarını göster.","Show task, note, project and calendar shortcuts in Overview.")}>
         <Toggle label={ui("Hızlı işlem düğmeleri","Quick actions")} checked={layout.showShortcuts} change={showShortcuts=>update({showShortcuts})}/>
       </Row>
       <LayoutEditor layout={layout} change={change}/>
     </>}
     {active==='notifications'&&(owner?<DesktopPreferences owner={owner}/>:<p>{ui("Bildirim ayarları Windows uygulamasında kullanılabilir.","Notification settings are available in the Windows app.")}</p>)}
     {active==='account'&&<>
       <h2>{ui("Hesap ve bağlantı","Account and connection")}</h2>
       <AccountCard/>
       <PersonalSettings layout={layout} change={change}/>
       {!isPreview&&<Row icon={Monitor} title={ui("Bağlantı","Link")} hint={connection}>
         <button className="text-button" onClick={refresh}>{ui("Yeniden kontrol et","Check again")}</button>
       </Row>}
       <StorageCard/>
     </>}
     {(active==='data'||active==='automations'||active==='assistant')&&children}
     {['','appearance','menu','overview'].includes(active)&&<p className="pref-note"><Check size={14}/>{ui("Düzen bu cihazdaki hesabına kaydedilir. Tema aynı Windows profilinde ortaktır.","Layout is saved for this account on this device. The theme is shared within this Windows profile.")}</p>}
   </section>
 </div>
}
