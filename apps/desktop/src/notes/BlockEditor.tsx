import {ui} from '../ui/language';
import {useEffect,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {ArrowDown,ArrowUp,Bold,CheckSquare,ChevronRight,Code,Copy,GripVertical,Heading1,Heading2,Heading3,Highlighter,Image,Italic,Link2,List,ListOrdered,Minus,Paperclip,Plus,Quote,Redo2,Strikethrough,Table2,Trash2,Underline,Undo2} from 'lucide-react';
import {NotePreview} from '../workspace/NotePreview';
import type {TaskOwner} from '../tasks/client';
import {colors,continuation,filePattern,parseBlocks,reorder,type Block} from './blocks';
import {InsertDialog,TableEditor} from './BlockWidgets';
import './blocks.css';

const commands=[
 [ui("Büyük başlık","Heading"),Heading1,'# '],['Alt başlık',Heading2,'## '],[ui("Küçük başlık","Subheading"),Heading3,'### '],
 [ui("Yapılacaklar","To-do list"),CheckSquare,'- [ ] '],[ui("Madde listesi","Bullet list"),List,'- '],[ui("Numaralı liste","Numbered list"),ListOrdered,'1. '],
 [ui("Alıntı","Quote"),Quote,'> '],[ui("Kod bloğu","Code block"),Code,'\x60\x60\x60\n\n\x60\x60\x60'],[ui("Tablo","Table"),Table2,'| Konu | Durum |\n| --- | --- |\n|  |  |'],
 [ui("Katlanabilir bölüm","Collapsible section"),ChevronRight,ui(":::details Ayrıntılar\n\n:::",":::details Details\n\n:::")],[ui("Ayırıcı","Divider"),Minus,'---'],
 [ui("Görsel","Image"),Image,'image'],[ui("Dosya","File"),Paperclip,'file'],[ui("Bağlantı","Link"),Link2,'url']
] as const;
const formats=[
 [ui("Kalın","Bold"),Bold,'**','**'],[ui("İtalik","Italic"),Italic,'*','*'],[ui("Altı çizili","Underline"),Underline,'<u>','</u>'],
 [ui("Üstü çizili","Strikethrough"),Strikethrough,'~~','~~'],[ui("Vurgu","Highlight"),Highlighter,'<mark>','</mark>']
] as const;
const fold=(s:string)=>s.toLocaleLowerCase('tr').replaceAll('ı','i').normalize('NFD').replace(/\p{M}/gu,'');
type Props={owner:TaskOwner;body:string;change:(value:string)=>void;warn:(v:string)=>void};
type Snapshot={body:string;index:number};
export function BlockEditor({owner,body,change,warn}:Props){
 const rows=useMemo(()=>parseBlocks(body),[body]);
 const [index,setIndex]=useState(0),[menu,show]=useState<string|null>(null),[choice,select]=useState(0);
 const [dialog,setDialog]=useState<'file'|'image'|'url'>();
 const [raw,setRaw]=useState(false),[editing,edit]=useState(true);
 const [target,setTarget]=useState(-1);
 const root=useRef<HTMLDivElement>(null),input=useRef<HTMLTextAreaElement>(null);
 const pending=useRef<number|null>(null);
 const undo=useRef<Snapshot[]>([]),redo=useRef<Snapshot[]>([]);
 const last=useRef({at:0,index:-1,body});
 const current=Math.min(index,rows.length-1),entry=rows[current];
 const options=commands.filter(([name])=>fold(name).includes(fold(menu||'')));
 useLayoutEffect(()=>{
  if(pending.current===null)return;
  const pos=pending.current;pending.current=null;
  const el=input.current;
  if(el){el.focus();el.setSelectionRange(pos,pos)}
  else root.current?.querySelector<HTMLInputElement>('.block-table input')?.focus();
 },[current,rows,raw,editing,dialog]);
 useEffect(()=>{
  if(menu===null)return;
  root.current?.querySelector('.block-options')?.scrollIntoView({block:'nearest'});
  const close=(e:globalThis.PointerEvent)=>{if(!(e.target as Element).closest('.block-options,.block-entry,.note-format'))show(null)};
  window.addEventListener('pointerdown',close);return()=>window.removeEventListener('pointerdown',close);
 },[menu]);
 useEffect(()=>{
  if(last.current.body!==body){undo.current=[];redo.current=[];last.current={body,index:-1,at:0};show(null)}
 },[body]);
 function focus(i:number,pos=0){
  show(null);setRaw(false);edit(true);setIndex(i);
  if(i===current&&editing&&input.current){input.current.focus();input.current.setSelectionRange(pos,pos)}
  else pending.current=pos;
 }
 function store(next:string,i:number,pos?:number,typing=false){
  if(next.length>20000){warn(ui("Not 20.000 karakteri aşamaz.","Notes cannot exceed 20,000 characters."));return}
  if(next!==body){
   if(!typing||Date.now()-last.current.at>650||last.current.index!==current){
    undo.current.push({body,index:current});if(undo.current.length>80)undo.current.shift();
   }
   redo.current=[];last.current={body:next,index:i,at:typing?Date.now():0};
   change(next);
  }
  setIndex(Math.max(0,i));
  if(pos!==undefined){edit(true);pending.current=pos}
 }
 function history(back:boolean){
  const prev=(back?undo:redo).current.pop();if(!prev)return;
  (back?redo:undo).current.push({body,index:current});
  last.current={...prev,at:0};change(prev.body);focus(prev.index);
 }
 function splice(i:number,count:number,values:string[],next:number,pos?:number,typing=false){
  const text=rows.map(r=>r.raw);
  text.splice(i,count,...values);
  store(text.join('\n'),Math.min(next,Math.max(0,text.length-1)),pos,typing);
 }
 function replace(value:string,pos?:number,typing=false){splice(current,1,[value],current,pos,typing)}
 function add(i:number){show(null);setRaw(false);splice(i,0,[''],i,0)}
 function format(left:string,right:string){
  const el=input.current;if(!el)return;
  const a=el.selectionStart,b=el.selectionEnd,text=entry.raw;
  const remove=text.slice(0,a).endsWith(left)&&text.slice(b).startsWith(right);
  const next=remove?text.slice(0,a-left.length)+text.slice(a,b)+text.slice(b+right.length):text.slice(0,a)+left+text.slice(a,b)+right+text.slice(b);
  const offset=remove?-left.length:left.length;
  replace(next);el.focus();
  requestAnimationFrame(()=>input.current?.setSelectionRange(a+offset,b+offset));
 }
 function insert(value:string){
  const slash=menu!==null&&entry.raw.startsWith('/');
  const append=!slash&&entry.raw!=='';const i=current+Number(append);
  show(null);setRaw(false);setDialog(undefined);
  const code=value.startsWith('\x60\x60\x60'),folded=value.startsWith(':::details');
  if(value==='---'||filePattern.test(value)||/^https?:|^\[.*\]\(https?:/.test(value))
   splice(i,append?0:1,[value,''],i+1,0);
  else splice(i,append?0:1,[value],i,code?4:folded?value.indexOf('\n')+1:value.length);
 }
 function command(value:string){
  if(value==='file'||value==='image'||value==='url')setDialog(value);
  else insert(value);
 }
 function move(i:number,j:number){
  if(j<0||j>=rows.length||j===i)return;
  show(null);setRaw(false);store(reorder(rows,i,j),j);edit(false);
  requestAnimationFrame(()=>root.current?.querySelectorAll<HTMLElement>('.block-grip')[j]?.focus());
 }
 function drag(e:PointerEvent<HTMLButtonElement>,i:number){
  if(e.button!==0)return;
  const el=e.currentTarget;el.setPointerCapture(e.pointerId);
  let dest=i;
  function locate(p:globalThis.PointerEvent){
   const row=document.elementFromPoint(p.clientX,p.clientY)?.closest<HTMLElement>('[data-block-index]');
   if(row&&root.current?.contains(row)){dest=Number(row.dataset.blockIndex);setTarget(dest===i?-1:dest)}
   else{dest=i;setTarget(-1)}
  }
  function end(p:globalThis.PointerEvent|globalThis.KeyboardEvent){
   if('key'in p&&p.key!=='Escape')return;
   window.removeEventListener('pointermove',locate);window.removeEventListener('pointerup',end);
   window.removeEventListener('pointercancel',end);window.removeEventListener('keydown',end);
   setTarget(-1);if(p.type==='pointerup'&&last.current.body===body)move(i,dest);
  }
  window.addEventListener('pointermove',locate);window.addEventListener('pointerup',end);
  window.addEventListener('pointercancel',end);window.addEventListener('keydown',end);
 }
 function key(e:KeyboardEvent<HTMLTextAreaElement>){
  if(e.nativeEvent.isComposing)return;
  const el=e.currentTarget,a=el.selectionStart,b=el.selectionEnd,text=entry.raw;
  if(menu!==null){
   if(e.key==='Escape'){e.preventDefault();show(null);return}
   if(options.length&&['ArrowDown','ArrowUp','Tab','Enter'].includes(e.key)){
    e.preventDefault();
    if(e.key==='Enter'||e.key==='Tab')command(options[choice][2]);
    else{const n=(choice+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;select(n);
     root.current?.querySelectorAll('.block-options button')[n]?.scrollIntoView({block:'nearest'})}
    return;
   }
  }
  if(e.ctrlKey||e.metaKey){
   const hotkey=['b','i','u'].indexOf(e.key.toLowerCase());
   if(hotkey>=0){e.preventDefault();format(formats[hotkey][2],formats[hotkey][3])}
   if(e.key==='Enter'){e.preventDefault();add(current+1)}
   return;
  }
  if(e.key==='Escape'){e.preventDefault();edit(false);return}
  if(a===b&&!e.shiftKey){
   if(e.key==='ArrowUp'&&!text.slice(0,a).includes('\n')&&current>0){e.preventDefault();focus(current-1,rows[current-1].raw.length);return}
   if(e.key==='ArrowDown'&&!text.slice(b).includes('\n')&&current+1<rows.length){e.preventDefault();focus(current+1);return}
   if(e.key==='Backspace'&&a===0&&current>0&&entry.kind==='line'){
    const prev=rows[current-1];
    if(prev.kind==='line'||!text){e.preventDefault();splice(current-1,2,[prev.raw+text],current-1,prev.raw.length)}
    return;
   }
  }
  if(e.key!=='Enter'||entry.kind!=='line')return;
  e.preventDefault();show(null);
  const prefix=continuation(text.slice(0,a));
  if(prefix===''&&b===text.length){replace('',0);return}
  splice(current,1,[text.slice(0,a),(prefix||'')+text.slice(b)],current+1,prefix?.length||0);
 }
 function toggle(row:Block,i:number,n:number){
  const lines=row.raw.split('\n');
  lines[n]=lines[n].replace(/^(\s*[-*] )\[([ xX])\]/,(_,p,v)=>p+(v===' '?'[x]':'[ ]'));
  splice(i,1,[lines.join('\n')],current);
 }
 const table=editing&&entry.kind==='table'&&!raw;
 if(rows.length>1500)return <p>{ui("Bu uzun notu Yaz veya Yan yana görünümünde düzenleyebilirsin.","Edit this long note in Write or Side by side view.")}</p>;
 return <div className="block-editor" ref={root} onKeyDown={e=>{
  if(!dialog&&(e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
   e.preventDefault();history(e.key.toLowerCase()==='z'&&!e.shiftKey)
  }
 }}>
 <div role="group" aria-label={ui("Blok araçları","Block tools")} className="note-format" onMouseDown={e=>{if((e.target as Element).closest('button'))e.preventDefault()}}>
  <button type="button" title={ui("Blok ekle","Add block")} aria-label={ui("Blok ekle","Add block")} onClick={()=>{edit(true);select(0);show(menu===null?'':null);input.current?.focus()}}><Plus size={17}/></button>
  {formats.map(([name,Icon,l,r])=><button key={name} type="button" title={name} aria-label={name} disabled={!editing||table} onClick={()=>format(l,r)}><Icon size={16}/></button>)}
  <select aria-label={ui("Metin rengi","Text color")} disabled={!editing||table} value="" onChange={e=>format('<span data-color="'+e.target.value+'">','</span>')}>
   <option value="" disabled>{ui("Renk","Color")}</option>{Object.entries(colors).map(([key,title])=><option key={key} value={key}>{title}</option>)}
  </select><i/>
  {commands.slice(-3).map(([name,Icon,value])=><button type="button" key={value} title={name} aria-label={name} onClick={()=>command(value)}><Icon size={16}/></button>)}
  <i/>
  {([[ui("Yukarı taşı","Move up"),ArrowUp,()=>move(current,current-1),current===0],[ui("Aşağı taşı","Move down"),ArrowDown,()=>move(current,current+1),current===rows.length-1],
    [ui("Çoğalt","Duplicate"),Copy,()=>splice(current,0,[entry.raw],current+1,0),false],[ui("Bloku sil","Delete block"),Trash2,()=>splice(current,1,[],current,0),!body],
    [ui("Geri al","Undo"),Undo2,()=>history(true),!undo.current.length],[ui("Yinele","Redo"),Redo2,()=>history(false),!redo.current.length]] as const)
    .map(([name,Icon,action,disabled])=><button type="button" key={name} title={name} aria-label={name} onClick={action} disabled={disabled}><Icon size={15}/></button>)}
  {entry.kind==='table'&&<button type="button" onClick={()=>{setRaw(!raw);edit(true)}}>{raw?ui("Hücreler","Cells"):ui("Kaynak","Source")}</button>}
 </div>
 {rows.map((row,i)=><div className="block-row" data-block-index={i} key={i} data-target={target===i} data-current={i===current}>
  <div className="block-handle">
   <button type="button" aria-label={ui("Blok ekle · ","Add block · ")+(i+1)} onClick={()=>add(i+1)}><Plus size={14}/></button>
   <button type="button" className="block-grip" aria-label={ui("Bloku taşı · ","Move block · ")+(i+1)} title={ui("Sürükle veya yukarı/aşağı okunu kullan","Drag or use the up and down arrow keys")} onPointerDown={e=>drag(e,i)}
    onClick={()=>{setIndex(i);edit(false);show(null)}} onKeyDown={e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(i,i+(e.key==='ArrowDown'?1:-1))}}}><GripVertical size={16}/></button>
  </div>
  <div className="block-entry">
   {i===current&&editing?(table?<TableEditor raw={row.raw} change={replace}/>:<textarea ref={input} aria-label={ui("Not içeriği","Note content")}
    placeholder={ui("Yazmaya başla veya / ile blok ekle","Start writing or press / to add a block")} value={row.raw} rows={1} onKeyDown={key}
    onChange={e=>{
      const v=e.target.value,p=e.target.selectionStart;
      show(/^\/[^\n]{0,30}$/.test(v)?v.slice(1):null);select(0);
      if(row.kind==='line'&&v.includes('\n')){
       const parts=parseBlocks(v);const before=parseBlocks(v.slice(0,p));
       splice(i,1,parts.map(r=>r.raw),i+before.length-1,before.at(-1)!.raw.length);
      }else replace(v,undefined,true);
    }}/>):<div tabIndex={0} className="block-rendered" onClick={e=>{
     if(!(e.target as Element).closest('input,button,a,label,summary'))focus(i,row.raw.length);
    }} onKeyDown={e=>{if(e.target===e.currentTarget&&e.key==='Enter'){e.preventDefault();focus(i,row.raw.length)}}}>
     <NotePreview owner={owner} compact body={row.raw} onToggle={n=>toggle(row,i,n)}/>
    </div>}
   {i===current&&editing&&!table&&row.raw&&(/\*\*|<mark>|<u>|<span data-color|~~/.test(row.raw)||row.kind==='fold')&&<div className="block-live"><NotePreview owner={owner} compact body={row.raw}/></div>}
   {i===current&&menu!==null&&!dialog&&<div className="note-dropdown block-options" role="listbox" aria-label={ui("Blok ekle","Add block")} onMouseDown={e=>e.preventDefault()}>
    {options.map(([name,Icon,value],n)=><button type="button" role="option" key={name} aria-selected={choice===n} onClick={()=>command(value)}><Icon size={16}/>{name}</button>)}
    {!options.length&&<small>{ui("Komut bulunamadı · Esc ile kapat","No command found · Esc to close")}</small>}
   </div>}
  </div>
 </div>)}
 <button type="button" className="text-button next-block" onClick={()=>add(rows.length)}><Plus size={15}/> {ui("Yeni blok","New block")}</button>
 {dialog&&<InsertDialog kind={dialog} owner={owner} accept={insert} cancel={()=>{setDialog(undefined);show(null)}}/>}
 </div>
}
