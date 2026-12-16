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
   <div className="section-heading"><h2>Genel bakış bölümleri</h2>
   <button className="text-button" onClick={()=>change({...layout,hidden:defaults.hidden,order:defaults.order,personalGreeting:true,hideEmpty:true,
     wide:defaults.wide,actions:defaults.actions,showShortcuts:true,salutation:'',timed:false,inspire:false})}><RotateCcw size={14}/> Düzeni sıfırla</button></div>
   <div className="overview-options">
     <label><input type="checkbox" checked={layout.personalGreeting} onChange={e=>change({...layout,personalGreeting:e.target.checked})}/> Kişisel karşılama</label>
     <label><input type="checkbox" checked={layout.hideEmpty} onChange={e=>change({...layout,hideEmpty:e.target.checked})}/> Boş listeleri gizle</label>
   </div>
   <OverviewOptions layout={layout} change={change}/>
   <p>Bölümleri sürükleyerek veya oklarla sırala. En az bir bölüm açık kalır.</p>
   <ol>{layout.order.map((key,i)=>{
     const visible=!layout.hidden.includes(key);
     return <li key={key} draggable onDragStart={e=>{setDrag(key);e.dataTransfer.setData('text/plain',key);}} onDragEnd={()=>setDrag(null)}
       onDragOver={e=>{if(drag)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(drag)move(drag,i);setDrag(null);}}>
       <GripVertical size={16} aria-hidden="true"/>
       <label><input type="checkbox" checked={visible} disabled={visible&&layout.hidden.length===layout.order.length-1}
         onChange={()=>change({...layout,hidden:visible?[...layout.hidden,key]:layout.hidden.filter(k=>k!==key)})}/>{widgets[key]}</label>
       <button className="width-button" aria-pressed={layout.wide.includes(key)} aria-label={widgets[key]+' tam genişlik'}
         onClick={()=>change({...layout,wide:layout.wide.includes(key)?layout.wide.filter(k=>k!==key):[...layout.wide,key]})}>
         {layout.wide.includes(key)?'Tam':'Yarım'}</button>
       <button className="icon-button" aria-label={widgets[key]+' yukarı'} disabled={!i} onClick={()=>move(key,i-1)}><ArrowUp size={16}/></button>
       <button className="icon-button" aria-label={widgets[key]+' aşağı'} disabled={i===layout.order.length-1} onClick={()=>move(key,i+1)}><ArrowDown size={16}/></button>
     </li>
   })}</ol>
 </section>;
}
const sections = [
  ['','Genel'],['appearance','Görünüm'],['menu','Sol menü'],['overview','Genel bakış'],
  ['shortcuts','Klavye kısayolları'],['notifications','Bildirimler'],['assistant','Asistan'],['automations','Otomasyonlar'],['account','Hesap'],['data','Veri ve yedekler'],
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
    <h2>Sol menüyü düzenle</h2>
    <p>Sık kullandığın bölümleri seç ve sırala. Gizlediğin bölümleri buradan veya aramadan açabilirsin.</p>
    <div className="pref-presets">
      {([['Günlük',everyday],['İş ve okul',workAndStudy],['Sade',['Calendar','Tasks','Notes']]] as const).map(([title,items])=>
        <button key={title} aria-pressed={pinned.join()===items.join()} onClick={()=>change({...layout,pinned:[...items]})}>{title}</button>)}
    </div>
    {order.map((name,i)=>{
      const {label,icon:Icon}=available.find(m=>m.name===name)!;
      const visible=i<pinned.length;
      return <div className="pref-menu-item" key={name}>
        <Icon size={17}/><span><button className="text-button" onClick={()=>navigate(name)}>{label}</button></span>
        {visible&&<>
          <button className="icon-button" disabled={i===0} aria-label={label+' yukarı'} onClick={()=>move(i,-1)}><ArrowUp size={15}/></button>
          <button className="icon-button" disabled={i===pinned.length-1} aria-label={label+' aşağı'} onClick={()=>move(i,1)}><ArrowDown size={15}/></button>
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
 const active=sections.find(([id])=>id===section)?.[0]??'';
 const update=(patch:Partial<Layout>)=>change({...layout,...patch});
 return <div className="preferences">
   <nav className="pref-tabs" aria-label="Ayar bölümleri">
     {sections.map(([id,label])=><button key={id} aria-current={active===id?'page':undefined}
       onClick={()=>navigate(id?'Settings:'+id:'Settings')}>{label}</button>)}
   </nav>
   <section className="pref-content" key={active} aria-label={sections.find(([id])=>id===active)?.[1]}>
     {active===''&&<>
       <h2>Başlangıç ve kullanım</h2>
       <Row icon={Sparkles} title="Başlangıç düzeni" hint="Hazır bir düzen seç veya kendi menünü oluştur.">
         <button className="text-button" onClick={openSetup}>Kurulumu aç →</button>
       </Row>
       <Row icon={Monitor} title="Açılış sayfası" hint="Metis’i açtığında ilk göreceğin sayfa.">
         <select aria-label="Açılış sayfası" value={layout.start} onChange={e=>update({start:e.target.value})}>
           {modules.map(m=><option key={m.name} value={m.name}>{m.label}</option>)}
         </select>
       </Row>
       <Row icon={PlusCircle} title="Hızlı ekle" hint="Yeni bir kayıt eklerken ilk açılacak form.">
         <select aria-label="Hızlı ekleme türü" value={layout.quick} onChange={e=>update({quick:e.target.value as Layout['quick']})}>
           {Object.entries(captureTypes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
         </select>
       </Row>
       <Row icon={BarChart3} title="Analiz dönemi" hint="Finans raporlarında gösterilecek süre.">
         <select aria-label="Varsayılan analiz dönemi" value={layout.months} onChange={e=>update({months:Number(e.target.value) as Layout['months']})}>
           {[3,6,12].map(n=><option key={n} value={n}>Son {n} ay</option>)}
         </select>
       </Row>
       <Row icon={CalendarDays} title="Bugünün tarihi" hint="Sayfa başlıklarının üzerinde tarihi göster.">
         <Toggle label="Bugünün tarihi" checked={layout.showDate} change={showDate=>update({showDate})}/>
       </Row>
       <Row icon={Sparkles} title="Otomatik işler" hint="Tekrarlayan işler ve izinler için kurallarını düzenle.">
         <button className="text-button" onClick={()=>navigate('Automations')}>Kuralları aç →</button>
       </Row>
       <button className="text-button" onClick={()=>navigate('Settings:shortcuts')}><Keyboard size={18}/> Klavye kısayollarını göster</button>
       <button className="text-button pref-reset" onClick={()=>update({start:defaults.start,quick:defaults.quick,months:defaults.months,showDate:true})}><RotateCcw size={14}/> Genel ayarları sıfırla</button>
     </>}
     {active==='appearance'&&<>
       <h2>Görünüm ve okunabilirlik</h2>
       <Row icon={Palette} title="Tema" hint="Sistem seçeneği Windows’un görünümünü izler.">
         <select aria-label="Tema" value={theme} onChange={e=>setTheme(e.target.value as Theme)}>
           <option value="system">Sistem</option><option value="light">Açık</option><option value="dark">Koyu</option>
         </select>
       </Row>
       <Row icon={Eye} title="İçerik boyutu" hint="Yazıları ve denetimleri birlikte büyüt.">
         <select aria-label="İçerik boyutu" value={layout.scale} onChange={e=>update({scale:Number(e.target.value) as Layout['scale']})}>
           <option value="100">Normal</option><option value="110">Büyük</option><option value="120">Çok büyük</option>
         </select>
       </Row>
       <Row icon={AlignJustify} title="Satır aralığı" hint="Menü ve listelerdeki boşlukları ayarla.">
         <select aria-label="Satır aralığı" value={layout.compact?'compact':'regular'} onChange={e=>update({compact:e.target.value==='compact'})}>
           <option value="regular">Rahat</option><option value="compact">Sıkı</option>
         </select>
       </Row>
       <Row icon={PanelLeft} title="Hareketi azalt" hint="Geçişleri ve hareketli efektleri sınırla.">
         <Toggle label="Hareketi azalt" checked={layout.reduceMotion} change={reduceMotion=>update({reduceMotion})}/>
       </Row>
       <button className="text-button pref-reset" onClick={()=>{update({compact:false,scale:100,reduceMotion:false});setTheme('system')}}><RotateCcw size={14}/> Görünümü sıfırla</button>
     </>}
     {active==='shortcuts'&&<>
       <h2>Klavye kısayolları</h2>
       <p>Sayfa kısayolları sol menünün sırasına göre değişir.</p>
       <dl className="metis-shortcuts">
         {[
           ['Ara','Ctrl + K'],['Kayıtları düzenle','Ctrl + Shift + K'],['Desteklenen formlarda kaydet','Ctrl + S'],['Hızlı ekle','Ctrl + Shift + A'],['Gelen kutusu','Ctrl + Shift + I'],['Sol menüyü aç veya kapat','Ctrl + B'],
           ['Ayarlar','Ctrl + ,'],['Klavye kısayolları','Ctrl + /'],['Geri veya ileri git','Alt + ← / →'],
           ['Son bildirilen işlemi geri al','Ctrl + Z'],['İşlem menüsünü aç','Shift + F10'],
           ['Tarih veya saat seç','Alt + ↓'],['Menüyü veya pencereyi kapat','Esc'],
           ...['Dashboard',...layout.pinned].map((name,i)=>[modules.find(m=>m.name===name)?.label,'Ctrl + '+(i+1)])
         ].map(([label,key])=><div key={key}><dt>{label}</dt><dd><kbd>{key}</kbd></dd></div>)}
       </dl>
       <p>Yazı yazarken Ctrl + Z metni geri alır. Görevlerde, dosyalarda ve sol menüde sağ tıkla diğer işlemleri görebilirsin.</p>
     </>}
     {active==='menu'&&<MenuPreferences navigate={navigate} layout={layout} modules={modules} change={change}/>}
     {active==='overview'&&<>
       <Row icon={LayoutDashboard} title="Hızlı işlem düğmeleri" hint="Genel bakışta görev, not, proje ve takvim kısayollarını göster.">
         <Toggle label="Hızlı işlem düğmeleri" checked={layout.showShortcuts} change={showShortcuts=>update({showShortcuts})}/>
       </Row>
       <LayoutEditor layout={layout} change={change}/>
     </>}
     {active==='notifications'&&(owner?<DesktopPreferences owner={owner}/>:<p>Bildirim ayarları Windows uygulamasında kullanılabilir.</p>)}
     {active==='account'&&<>
       <h2>Hesap ve bağlantı</h2>
       <AccountCard/>
       <PersonalSettings layout={layout} change={change}/>
       {!isPreview&&<Row icon={Monitor} title="Bağlantı" hint={connection}>
         <button className="text-button" onClick={refresh}>Yeniden kontrol et</button>
       </Row>}
       <StorageCard/>
     </>}
     {(active==='data'||active==='automations'||active==='assistant')&&children}
     {['','appearance','menu','overview'].includes(active)&&<p className="pref-note"><Check size={14}/>Düzen bu cihazdaki hesabına kaydedilir. Tema aynı Windows profilinde ortaktır.</p>}
   </section>
 </div>
}
