import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,BookOpen,BriefcaseBusiness,CalendarDays,Check,Feather,House,Layers,SlidersHorizontal,Wallet,type LucideIcon} from 'lucide-react';
import {everyday, type Layout,type Theme} from './preferences';
import {presets,withPreset} from './personalization';
import './personal.css';

const icons=[House,BriefcaseBusiness,BookOpen,Wallet,CalendarDays,Feather,SlidersHorizontal];
type Props={
  layout:Layout;theme:Theme;modules:{name:string;label:string;icon:LucideIcon}[];
  apply:(next:Layout,theme:Theme)=>void;close:()=>void;first:boolean;
};
export function Welcome({layout,theme,modules,apply,close,first}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const [step,setStep]=useState(0);
  const [selected,select]=useState(first?0:presets.length);
  const [draft,setDraft]=useState(()=>withPreset(layout,presets[selected]));
  const [appearance,setAppearance]=useState(theme);
  const [demo,setDemo]=useState(false);
  useEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  useEffect(()=>{
    dialog.current?.querySelector('h2')?.focus({preventScroll:true});
    dialog.current?.scrollTo(0,0);
  },[step]);
  const choices=[...presets,{title:ui("Kendim düzenleyeceğim","Customize myself"),description:ui("Mevcut düzenimle başla","Keep my layout")}];
  return <dialog ref={dialog} className="setup-dialog" aria-labelledby="welcome-title" onCancel={e=>{e.preventDefault();close()}}>
    <div className="setup-top"><Layers size={19}/> Metis <span>{step+1} / 2</span>
      <button className="text-button" onClick={close}>{first?ui("Şimdilik atla","Skip for now"):ui("Vazgeç","Cancel")}</button>
    </div>
    <div className="setup-step" key={step}>
      <h2 id="welcome-title" tabIndex={-1}>{step?ui("Son dokunuşlar","Finishing touches"):ui("Metis’i nasıl kullanacaksın?","How will you use Metis?")}</h2>
      {!step?<><p>{ui("Bir başlangıç düzeni seç. Daha sonra Ayarlar’dan değiştirebilirsin.","Choose a starting layout. You can change it later in Settings.")}</p>
        <div className="setup-options">{choices.map(({title,description},i)=>{
          const Icon=icons[i];
          return <button key={title} aria-pressed={selected===i} onClick={()=>{
            if(selected!==i){select(i);setDraft(withPreset(layout,presets[i]));}
          }}><Icon size={19}/><span>{title}<small>{description}</small></span>{selected===i&&<Check size={16}/>}</button>
        })}</div>
      </>:<>
        <p>{ui("Sol menüde görmek istediğin bölümleri seç. Diğerlerine aramadan ulaşabilirsin.","Choose pages for your sidebar. Search to open other pages.")}</p>
        <div className="setup-menu">{modules.filter(m=>everyday.includes(m.name)).map(({name,label,icon:Icon})=>{
          const on=draft.pinned.includes(name);
          return <button key={name} aria-pressed={on} onClick={()=>setDraft({...draft,pinned:on?draft.pinned.filter(k=>k!==name):[...draft.pinned,name]})}>
            <Icon size={16}/>{label}{on&&<Check size={14}/>}</button>
        })}</div>
        <label className="setup-line">{ui("Açılış sayfası","Start page")}<select value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}>
          {modules.map(m=><option key={m.name} value={m.name}>{m.label}</option>)}</select></label>
        <label className="setup-line">{ui("Tema","Theme")}<select value={appearance} onChange={e=>setAppearance(e.target.value as Theme)}>
          <option value="system">{ui("Sistem","System")}</option><option value="dark">{ui("Koyu","Dark")}</option><option value="light">{ui("Açık","Light")}</option></select></label>
        <label className="setup-line">{ui("Görünen ad","Display name")}<input value={draft.displayName} maxLength={40} placeholder={ui("Hesabımdaki ad","Account name")} onChange={e=>setDraft({...draft,displayName:e.target.value})}/></label>
        <button className="text-button sample-toggle" aria-expanded={demo} onClick={()=>setDemo(!demo)}>{demo?ui("Örneği gizle","Hide example"):ui("Örnek bir gün dene","Try a sample day")}</button>
        {demo&&<ExampleDay/>}
      </>}
    </div>
    <footer>{step===1&&<button className="text-button" onClick={()=>setStep(0)}><ArrowLeft size={15}/>{ui("Geri","Back")}</button>}
      <button className="primary-button" onClick={()=>step?apply(draft,appearance):setStep(1)}>{step?ui("Düzeni uygula","Apply layout"):ui("Devam et","Continue")}<ArrowRight size={16}/></button>
    </footer>
  </dialog>;
}

function ExampleDay(){
  const [done,setDone]=useState([true,false,false]);
  return <section className="setup-sample"><strong>{ui("Bugünün planı ·","Today’s plan ·")} {done.filter(Boolean).length} / 3</strong>
    <progress max={3} value={done.filter(Boolean).length} aria-label={ui("Örnek ilerleme","Sample progress")}/>
    {[ui("Alışveriş listesi hazırla","Make a shopping list"),ui("Kitapları kütüphaneye bırak","Return library books"),ui("Yürüyüşe çık","Go for a walk")].map((title,i)=>
      <label key={title}><input type="checkbox" checked={done[i]} onChange={()=>setDone(done.map((d,j)=>i===j?!d:d))}/>{title}</label>)}
    <small>{ui("Bu örnekler hesabına kaydedilmez.","Examples are not saved to your account.")}</small>
  </section>;
}
