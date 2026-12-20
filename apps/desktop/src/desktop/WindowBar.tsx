import {ui} from '../ui/language';
import { useEffect, useState } from 'react';
import { Copy, Minus, PanelLeftClose, PanelLeftOpen, Square, X } from 'lucide-react';

type Controls = {
  minimize():Promise<void>; toggleMaximize():Promise<void>;
  isMaximized():Promise<boolean>; close():Promise<void>;
};
type Desktop = {window?:{getCurrentWindow:()=>Controls}};

export function WindowBar({collapsed,toggle}:{collapsed?:boolean;toggle?:()=>void}) {
  const [controls] = useState(() => (window.__TAURI__ as Desktop|undefined)?.window?.getCurrentWindow());
  const [max,setMax] = useState(false);
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    if(!controls)return;
    const resize=()=>void controls.isMaximized().then(setMax).catch(()=>{});
    resize();
    window.addEventListener('resize',resize);
    return ()=>window.removeEventListener('resize',resize);
  },[controls]);
  async function run(action:'minimize'|'toggleMaximize'|'close'){
    if(!controls)return;
    setFailed(false);
    try{await controls[action]()}catch{setFailed(true)}
  }
  const title=collapsed?ui("Menüyü genişlet","Expand sidebar"):ui("Menüyü daralt","Collapse sidebar");
  return <header className="window-bar" aria-label={ui("Pencere","Window")}>
    <svg className="window-mark" viewBox="0 0 24 24" role="img" aria-label="Metis" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 6 12 2l9.5 4L12 10 2.5 6ZM2.5 11.5l9.5 4 9.5-4M2.5 17l9.5 4 9.5-4"/>
    </svg>
    {toggle&&<button className="sidebar-toggle" type="button" aria-label={title} title={title+' (Ctrl + B)'} aria-expanded={!collapsed} aria-controls="primary-sidebar" onClick={toggle}>
      {collapsed?<PanelLeftOpen size={17}/>:<PanelLeftClose size={17}/>}
    </button>}
    <div className="window-drag" data-tauri-drag-region/>
    {failed&&<span role="alert">{ui("Pencere komutu çalışmadı.","Window action failed.")}</span>}
    {controls&&<>
      <button aria-label={ui("Simge durumuna küçült","Minimize window")} title={ui("Küçült","Minimize")} onClick={()=>void run('minimize')}><Minus size={15}/></button>
      <button aria-label={max?ui("Önceki boyuta dön","Restore down"):ui("Ekranı kapla","Maximize")} title={max?ui("Önceki boyuta dön","Restore down"):ui("Ekranı kapla","Maximize")} onClick={()=>void run('toggleMaximize')}>{max?<Copy size={13}/>:<Square size={13}/>}</button>
      <button className="window-close" aria-label={ui("Pencereyi kapat","Close window")} title={ui("Kapat","Close")} onClick={()=>void run('close')}><X size={16}/></button>
    </>}
  </header>;
}
