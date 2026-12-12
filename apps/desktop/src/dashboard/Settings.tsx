import {useState} from 'react';
import {ArrowDown, ArrowUp, GripVertical, RotateCcw, Settings2} from 'lucide-react';
import {defaults,widgets,type Widget,type Layout,type Theme} from './preferences';

type Controls={layout:Layout;change:(next:Layout)=>void};
export function LayoutEditor({layout,change}:Controls) {
 const [drag,setDrag]=useState<Widget|null>(null);
 function move(key:Widget,to:number){
   const order=layout.order.filter(k=>k!==key);
   order.splice(to,0,key);
   change({...layout,order});
 }
 return <section className="layout-editor panel">
   <div className="section-heading"><h2>Genel bakış kartları</h2>
   <button className="text-button" onClick={()=>change({...layout,hidden:defaults.hidden,order:defaults.order})}><RotateCcw size={14}/> Düzeni sıfırla</button></div>
   <p>Kartları sürükleyerek veya oklarla sırala. En az bir kart açık kalır.</p>
   <ol>{layout.order.map((key,i)=>{
     const visible=!layout.hidden.includes(key);
     return <li key={key} draggable onDragStart={e=>{setDrag(key);e.dataTransfer.setData('text/plain',key);}} onDragEnd={()=>setDrag(null)}
       onDragOver={e=>{if(drag)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(drag)move(drag,i);setDrag(null);}}>
       <GripVertical size={16} aria-hidden="true"/>
       <label><input type="checkbox" checked={visible} disabled={visible&&layout.hidden.length===layout.order.length-1}
         onChange={()=>change({...layout,hidden:visible?[...layout.hidden,key]:layout.hidden.filter(k=>k!==key)})}/>{widgets[key]}</label>
       <button className="icon-button" aria-label={widgets[key]+' yukarı'} disabled={!i} onClick={()=>move(key,i-1)}><ArrowUp size={16}/></button>
       <button className="icon-button" aria-label={widgets[key]+' aşağı'} disabled={i===layout.order.length-1} onClick={()=>move(key,i+1)}><ArrowDown size={16}/></button>
     </li>
   })}</ol>
 </section>;
}
export function SettingsView({layout,change,theme,setTheme,modules,navigate}:Controls&{
 theme:Theme;setTheme:(value:Theme)=>void;modules:{name:string;label:string}[];navigate:(route:string)=>void
}){
 return <div className="settings-grid">
   <section className="panel settings-preferences">
     <h2><Settings2 size={17}/> Görünüm ve başlangıç</h2>
     <p>Bu cihazdaki tüm hesaplarda geçerlidir. Değişiklikler otomatik kaydedilir.</p>
     <label>Tema<select value={theme} onChange={e=>setTheme(e.target.value as Theme)}>
       <option value="system">Sistem</option><option value="light">Açık</option><option value="dark">Koyu</option>
     </select></label>
     <label>Açılış sayfası<select value={layout.start} onChange={e=>change({...layout,start:e.target.value})}>
       {modules.map(m=><option key={m.name} value={m.name}>{m.label}</option>)}
     </select></label>
     <label>Kart ve menü aralığı<select value={layout.compact?'compact':'regular'} onChange={e=>change({...layout,compact:e.target.value==='compact'})}>
       <option value="regular">Rahat</option><option value="compact">Sıkı</option>
     </select></label>
     <label>Varsayılan analiz dönemi<select value={layout.months} onChange={e=>change({...layout,months:Number(e.target.value) as Layout['months']})}>
       {[3,6,12].map(n=><option key={n} value={n}>Son {n} ay</option>)}
     </select></label>
     <button className="text-button" onClick={()=>{change(defaults);setTheme('system');}}>Görünüm ve başlangıç ayarlarını sıfırla</button>
   </section>
   <LayoutEditor layout={layout} change={change}/>
   <section className="panel settings-links"><h2>Hesap ve sistem</h2>
     {Object.entries({'Dashboard:account':'Hesap ve bağlantı',Notifications:'Bildirimler ve sessiz saatler',Automations:'Otomasyon izinleri','Settings:data':'Veri ve yedekler'}).map(([route,label])=><button key={route} className="text-button" onClick={()=>navigate(route)}>{label} →</button>)}
     <h2>Klavye kısayolları</h2><p><kbd>Ctrl + B</kbd> Sol menüyü daralt veya genişlet</p><p><kbd>Ctrl + K</kbd> Ara ve komut çalıştır</p><p><kbd>Ctrl + Shift + A</kbd> Hızlı ekle</p><p><kbd>Alt + ← / →</kbd> Geri ve ileri git</p>
   </section>
 </div>
}
