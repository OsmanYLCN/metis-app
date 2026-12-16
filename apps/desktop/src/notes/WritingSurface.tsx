import type {TaskOwner} from '../tasks/client';
import {useRef,useState,type KeyboardEvent} from 'react';
import {Bold,CheckSquare,Code,Heading1,Heading2,Italic,Link2,List,ListOrdered,Minus,Quote,Strikethrough,Table2} from 'lucide-react';
import {NotePreview} from '../workspace/NotePreview';

const inline=[
  {name:'Kalın',icon:Bold,left:'**',right:'**'},
  {name:'İtalik',icon:Italic,left:'*',right:'*'},
  {name:'Üstü çizili',icon:Strikethrough,left:'~~',right:'~~'},
  {name:'Bağlantı',icon:Link2,left:'[',right:'](https://)'},
];
const blocks=[
  {name:'Büyük başlık',icon:Heading1,text:'# '},
  {name:'Alt başlık',icon:Heading2,text:'## '},
  {name:'Yapılacaklar',icon:CheckSquare,text:'- [ ] '},
  {name:'Madde listesi',icon:List,text:'- '},
  {name:'Numaralı liste',icon:ListOrdered,text:'1. '},
  {name:'Alıntı',icon:Quote,text:'> '},
  {name:'Ayırıcı',icon:Minus,text:'---\n'},
  {name:'Kod bloğu',icon:Code,text:'\x60\x60\x60\n',end:'\n\x60\x60\x60\n'},
  {name:'Tablo',icon:Table2,text:'| Başlık | Değer |\n| --- | --- |\n|  |  |\n'},
];
const fold=(text:string)=>text.toLocaleLowerCase('tr-TR').replaceAll('ı','i').normalize('NFD').replace(/\p{M}/gu,'');
type Menu={from:number;to:number;items:typeof blocks;index:number;top:number;left:number;above:boolean};
export type Mode='edit'|'preview'|'split';
export function WritingSurface({owner,body,change,mode,warn}:{owner:TaskOwner;body:string;change:(text:string)=>void;mode:Mode;warn:(error:string)=>void}){
  const editor=useRef<HTMLTextAreaElement>(null);
  const [menu,setMenu]=useState<Menu|null>(null);
  function put(start:number,end:number,text:string,a=text.length,b=a){
    const next=body.slice(0,start)+text+body.slice(end);
    setMenu(null);
    if(next.length>20000){warn('Not 20.000 karakteri aşamaz.');return}
    change(next);
    requestAnimationFrame(()=>{
      editor.current?.focus({preventScroll:true});
      editor.current?.setSelectionRange(start+a,start+b);
    });
  }
  function format({left,right}:typeof inline[number]){
    const el=editor.current;if(!el)return;
    const {selectionStart:a,selectionEnd:b}=el;
    const text=body.slice(a,b);
    if(left===right&&body.slice(0,a).endsWith(left)&&body.slice(b).startsWith(right))
      put(a-left.length,b+right.length,text,0,b-a);
    else put(a,b,left+text+right,left.length,left.length+b-a);
  }
  function block(item:typeof blocks[number],command?:Menu){
    const el=editor.current;if(!el)return;
    if(command){
      put(command.from,command.to,item.text+(item.end??''),item.text.length);
      return;
    }
    const a=el.selectionStart,b=el.selectionEnd;
    const start=body.slice(0,a).lastIndexOf('\n')+1;
    if(item.end||item.text.includes('\n')){
      const before=a>start?'\n':'';
      const value=before+item.text+body.slice(a,b);
      put(a,b,value+(item.end??''),value.length);
    }else{
      const lines=body.slice(start,b).split('\n');
      put(start,b,lines.map((v,i)=>(item.text==='1. '?(i+1)+'. ':item.text)+v).join('\n'));
    }
  }
  function suggest(el:HTMLTextAreaElement){
    const pos=el.selectionStart;
    const before=el.value.slice(0,pos);
    const match=/(?:^|\n)[ \t]*\/(.{0,30})$/.exec(before);
    if(!match||el.selectionEnd!==pos||inCode(before)){setMenu(null);return}
    const items=blocks.filter(v=>fold(v.name).includes(fold(match[1])));
    if(!items.length){setMenu(null);return}
    // Mirror wrapped text only while the command menu is open.
    const mirror=document.createElement('div'),style=getComputedStyle(el);
    Object.assign(mirror.style,{position:'fixed',visibility:'hidden',whiteSpace:'pre-wrap',overflowWrap:'break-word',
      width:el.clientWidth+'px',font:style.font,lineHeight:style.lineHeight,padding:style.padding,tabSize:style.tabSize});
    mirror.textContent=before;
    const mark=document.createElement('span');mark.textContent='|';mirror.append(mark);
    document.body.append(mirror);
    const line=mark.offsetTop-el.scrollTop,left=Math.max(0,Math.min(mark.offsetLeft,el.clientWidth-222));
    mirror.remove();
    const above=el.getBoundingClientRect().top+line>window.innerHeight-290;
    setMenu({from:pos-match[1].length-1,to:pos,index:0,items,left,top:line+(above?-4:32),above});
  }
  function keyDown(e:KeyboardEvent<HTMLTextAreaElement>){
    if(e.nativeEvent.isComposing)return;
    if(menu){
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();
        const index=(menu.index+(e.key==='ArrowDown'?1:-1)+menu.items.length)%menu.items.length;
        setMenu({...menu,index});
        requestAnimationFrame(()=>document.getElementById('note-option-'+index)?.scrollIntoView({block:'nearest'}));
        return;
      }
      if(e.key==='Escape'){e.preventDefault();setMenu(null);return}
      if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();block(menu.items[menu.index],menu);return}
      if(e.key!=='Backspace'&&e.key.length!==1)setMenu(null);
    }
    if(e.ctrlKey||e.metaKey){
      const k=e.key.toLowerCase();
      if(k==='b'||k==='i'){e.preventDefault();format(inline[k==='b'?0:1])}
      return;
    }
    if(e.key!=='Enter'||e.shiftKey)return;
    const {selectionStart:a,selectionEnd:b}=e.currentTarget;
    const before=body.slice(0,a);
    const line=before.slice(before.lastIndexOf('\n')+1);
    const match=/^(\s*)([-*] (?:\[[ xX]\] )?|(\d{1,6})[.)] )(.*)$/.exec(line);
    if(!match||inCode(before))return;
    e.preventDefault();
    if(!match[4].trim())put(a-line.length,b,'');
    else put(a,b,'\n'+match[1]+(match[3]?Number(match[3])+1+'. ':match[2].replace(/\[[xX]\]/,'[ ]')));
  }
  function toggle(line:number){
    const lines=body.split('\n');
    lines[line]=lines[line].replace(/^(\s*[-*] )\[([ xX])\]/,(_,prefix,v)=>prefix+(v===' '?'[x]':'[ ]'));
    change(lines.join('\n'));
  }
  return <>
    {mode!=='preview'&&<div className="note-format" role="group" aria-label="Not biçimlendirme">
      {inline.map(item=><button type="button" title={item.name} aria-label={item.name} key={item.name} onClick={()=>format(item)}><item.icon size={16}/></button>)}
      <i/>
      {blocks.map(item=><button type="button" title={item.name} aria-label={item.name} key={item.name} onClick={()=>block(item)}><item.icon size={16}/></button>)}
    </div>}
    <div className={'notes-writing '+mode}>
      {mode!=='preview'&&<div className="note-canvas">
        <textarea ref={editor} aria-label="Not içeriği" placeholder="Yazmaya başla veya komutlar için / yaz…" spellCheck
          value={body} maxLength={20000} onKeyDown={keyDown} onChange={e=>{change(e.target.value);suggest(e.target)}}
          onBlur={()=>setMenu(null)} onClick={()=>setMenu(null)} onScroll={()=>setMenu(null)}
          aria-controls={menu?'note-blocks':undefined} aria-activedescendant={menu?'note-option-'+menu.index:undefined}/>
        {menu&&<div className="note-dropdown slash-palette" id="note-blocks" role="listbox" aria-label="Blok ekle"
          style={{top:menu.top,left:menu.left,transform:menu.above?'translateY(-100%)':undefined}}>
          {menu.items.map((item,i)=><button key={item.name} type="button" id={'note-option-'+i} role="option" aria-selected={menu.index===i} tabIndex={-1}
            onMouseDown={e=>e.preventDefault()} onClick={()=>block(item,menu)}><item.icon size={16}/>{item.name}</button>)}
        </div>}
      </div>}
      {mode!=='edit'&&<NotePreview owner={owner} body={body} onToggle={toggle}/>}
    </div>
  </>;
}

function inCode(text:string){
  return (text.match(/^\s*\x60\x60\x60/gm)?.length??0)%2===1;
}
