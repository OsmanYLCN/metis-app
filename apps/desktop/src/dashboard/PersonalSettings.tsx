import {ui} from '../ui/language';
import {useRef,useState} from 'react';
import {UserRound,Camera} from 'lucide-react';
import {shortcuts,type Layout,type Shortcut} from './preferences';

type Controls={layout:Layout;change:(next:Layout)=>void};
class PhotoFormatError extends Error {}
async function thumbnail(file:File){
  if(file.size>6*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))
    throw new PhotoFormatError(ui("En fazla 6 MB boyutunda bir JPG, PNG veya WebP seç.","Choose a JPG, PNG or WebP up to 6 MB."));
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
    }catch(e){setError(e instanceof PhotoFormatError?e.message:ui("Görsel açılamadı. Başka bir fotoğraf seç.","Image could not be opened. Try another photo."))}
    finally{setBusy(false)}
  }
  return <section className="personal-fields">
    <h3>{ui("Bu cihazdaki profilim","My profile on this device")}</h3>
    <p>{ui("Fotoğraf, görünen ad ve kısa bilgi bu cihazda hesabına özel saklanır.","Photo, name and bio are saved to this account on this device.")}</p>
    <div className="photo-row">
      {layout.photo?<img src={layout.photo} alt={ui("Profil fotoğrafın","Profile photo")}/>:<UserRound size={34}/>}
      <input hidden type="file" accept="image/jpeg,image/png,image/webp" ref={input} onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file)void pick(file);
      }}/>
      <button className="text-button" disabled={busy} onClick={()=>input.current?.click()}><Camera size={16}/>{busy?ui("Hazırlanıyor…","Preparing…"):layout.photo?ui("Fotoğrafı değiştir","Change photo"):ui("Fotoğraf ekle","Add photo")}</button>
      {layout.photo&&<button className="text-button" disabled={busy} onClick={()=>change({...layout,photo:''})}>{ui("Kaldır","Remove")}</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    <label>{ui("Görünen ad","Display name")}<input maxLength={40} placeholder={ui("Hesabımdaki ad","Account name")} value={layout.displayName} onChange={e=>change({...layout,displayName:e.target.value})}/></label>
    <label>{ui("Hakkımda","About me")}<input maxLength={100} value={layout.bio} onChange={e=>change({...layout,bio:e.target.value})}/></label>
  </section>
}

export function OverviewOptions({layout,change}:Controls){
  const update=(patch:Partial<Layout>)=>change({...layout,...patch});
  return <div className="personal-options">
    {layout.personalGreeting&&<>
      <label className="setup-line">{ui("Karşılama yazısı","Greeting")}<input maxLength={70} value={layout.salutation} placeholder={ui("Otomatik","Automatic")} onChange={e=>update({salutation:e.target.value})}/></label>
      <label><input type="checkbox" checked={layout.timed} disabled={!!layout.salutation.trim()} onChange={e=>update({timed:e.target.checked})}/> {ui("Saate göre selamla","Greet by time of day")}</label>
      {layout.salutation.trim()&&<small>{ui("Otomatik selamlama için karşılama yazısını boş bırak.","Leave the greeting empty to use automatic greetings.")}</small>}
    </>}
    <label><input type="checkbox" checked={layout.inspire} onChange={e=>update({inspire:e.target.checked})}/> {ui("Günün mesajını göster","Show daily message")}</label>
    <details><summary>{ui("Hızlı işlemleri seç","Choose quick actions")}</summary>
      <label><input type="checkbox" checked={layout.showShortcuts} onChange={e=>update({showShortcuts:e.target.checked})}/> {ui("Kısayolları göster","Show shortcuts")}</label>
      <div className="setup-menu">{(Object.keys(shortcuts) as Shortcut[]).map(key=>{
        const index=layout.actions.indexOf(key);
        return <button key={key} aria-pressed={index>=0} disabled={!layout.showShortcuts||(index>=0&&layout.actions.length===1)}
          onClick={()=>update({actions:index<0?[...layout.actions,key]:layout.actions.filter(s=>s!==key)})}>
          {index>=0&&<small>{index+1}</small>}{shortcuts[key]}</button>
      })}</div>
      <small>{ui("Seçim sırası düğmelerin sırasını belirler.","Buttons follow the order you choose.")}</small>
    </details>
  </div>
}
