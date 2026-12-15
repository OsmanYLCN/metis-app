import {useRef,useState} from 'react';
import {UserRound,Camera} from 'lucide-react';
import {shortcuts,type Layout,type Shortcut} from './preferences';

type Controls={layout:Layout;change:(next:Layout)=>void};
async function thumbnail(file:File){
  if(file.size>6*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))
    throw new Error('En fazla 6 MB boyutunda bir JPG, PNG veya WebP seç.');
  const image=await createImageBitmap(file);
  try{
    const size=Math.min(image.width,image.height);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=160;
    const ctx=canvas.getContext('2d');
    if(!ctx||!size)throw new Error();
    ctx.fillStyle='#272727';
    ctx.fillRect(0,0,160,160);
    ctx.drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,160,160);
    return canvas.toDataURL('image/jpeg',0.86);
  }finally{image.close()}
}

export function PersonalSettings({layout,change}:Controls){
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  const latest=useRef(layout);
  latest.current=layout;
  async function pick(file:File){
    setError('');setBusy(true);
    try{
      const photo=await thumbnail(file);
      if(input.current)change({...latest.current,photo});
    }catch(e){setError(e instanceof Error&&e.message.startsWith('En fazla')?e.message:'Görsel açılamadı. Başka bir fotoğraf seç.')}
    finally{setBusy(false)}
  }
  return <section className="personal-fields">
    <h3>Bu cihazdaki profilim</h3>
    <p>Fotoğraf, görünen ad ve kısa bilgi bu cihazda hesabına özel saklanır.</p>
    <div className="photo-row">
      {layout.photo?<img src={layout.photo} alt="Profil fotoğrafın"/>:<UserRound size={34}/>}
      <input hidden type="file" accept="image/jpeg,image/png,image/webp" ref={input} onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file)void pick(file);
      }}/>
      <button className="text-button" disabled={busy} onClick={()=>input.current?.click()}><Camera size={16}/>{busy?'Hazırlanıyor…':layout.photo?'Fotoğrafı değiştir':'Fotoğraf ekle'}</button>
      {layout.photo&&<button className="text-button" disabled={busy} onClick={()=>change({...layout,photo:''})}>Kaldır</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    <label>Görünen ad<input maxLength={40} placeholder="Hesabımdaki ad" value={layout.displayName} onChange={e=>change({...layout,displayName:e.target.value})}/></label>
    <label>Hakkımda<input maxLength={100} value={layout.bio} onChange={e=>change({...layout,bio:e.target.value})}/></label>
  </section>
}

export function OverviewOptions({layout,change}:Controls){
  const update=(patch:Partial<Layout>)=>change({...layout,...patch});
  return <div className="personal-options">
    {layout.personalGreeting&&<>
      <label className="setup-line">Karşılama yazısı<input maxLength={70} value={layout.salutation} placeholder="Otomatik" onChange={e=>update({salutation:e.target.value})}/></label>
      <label><input type="checkbox" checked={layout.timed} disabled={!!layout.salutation.trim()} onChange={e=>update({timed:e.target.checked})}/> Saate göre selamla</label>
      {layout.salutation.trim()&&<small>Otomatik selamlama için karşılama yazısını boş bırak.</small>}
    </>}
    <label><input type="checkbox" checked={layout.inspire} onChange={e=>update({inspire:e.target.checked})}/> Günün mesajını göster</label>
    <details><summary>Hızlı işlemleri seç</summary>
      <label><input type="checkbox" checked={layout.showShortcuts} onChange={e=>update({showShortcuts:e.target.checked})}/> Kısayolları göster</label>
      <div className="setup-menu">{(Object.keys(shortcuts) as Shortcut[]).map(key=>{
        const index=layout.actions.indexOf(key);
        return <button key={key} aria-pressed={index>=0} disabled={!layout.showShortcuts||(index>=0&&layout.actions.length===1)}
          onClick={()=>update({actions:index<0?[...layout.actions,key]:layout.actions.filter(s=>s!==key)})}>
          {index>=0&&<small>{index+1}</small>}{shortcuts[key]}</button>
      })}</div>
      <small>Seçim sırası düğmelerin sırasını belirler.</small>
    </details>
  </div>
}
