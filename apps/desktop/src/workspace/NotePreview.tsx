import {ui} from '../ui/language';
import {openRecord} from '../work/client';
import {Media,LinkPreview} from '../notes/NoteMedia';
import {filePattern} from '../notes/blocks';
import {safeLink} from '../search/captureText';
import type {TaskOwner} from '../tasks/client';
import {Fragment,type ReactNode} from 'react';
// Deliberate Markdown subset: React escapes raw HTML; remote images are never loaded.
function inline(text:string,depth=0):ReactNode{
 if(depth>=10)return text;
 const nested=(v:string)=>inline(v,depth+1);
 const tokens=/(\x60[^\x60]+\x60|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|<u>.*?<\/u>|<mark>.*?<\/mark>|<span data-color="(?:blue|red|green|violet|orange)">.*?<\/span>|\[[^\]\n]+\]\([^\s)]+\))/g;
 return text.split(tokens).map((p,i)=>{
  if(i%2===0)return p;
  if(p.startsWith('<u>'))return <u key={i}>{nested(p.slice(3,-4))}</u>;
  if(p.startsWith('<mark>'))return <mark key={i}>{nested(p.slice(6,-7))}</mark>;
  if(p.startsWith('<span'))return <span key={i} className={'note-ink-'+p.split('"')[1]}>{nested(p.slice(p.indexOf('>')+1,-7))}</span>;
  if(p.startsWith('***'))return <strong key={i}><em>{nested(p.slice(3,-3))}</em></strong>;
  if(p.startsWith('`')&&p.endsWith('`'))return <code key={i}>{p.slice(1,-1)}</code>;
  if(p.startsWith('**')&&p.endsWith('**'))return <strong key={i}>{nested(p.slice(2,-2))}</strong>;
  if(p.startsWith('*')&&p.endsWith('*'))return <em key={i}>{nested(p.slice(1,-1))}</em>;
  if(p.startsWith('~~')&&p.endsWith('~~'))return <del key={i}>{nested(p.slice(2,-2))}</del>;
  const link=/^\[([^\]]+)\]\(([^)]+)\)$/.exec(p);
  if(link&&/^metis-note:[a-f0-9]{32}$/.test(link[2]))return <button type="button" className="text-button" key={i} onClick={()=>openRecord({kind:'note',id:link[2].slice(11)})}>↗ {link[1]}</button>;
  if(link){try{const u=new URL(link[2]);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return <a key={i} href={u.href} target="_blank" rel="noopener noreferrer" title={u.href}>{link[1]}</a>}catch{/* Invalid targets stay text. */}}
  return <Fragment key={i}>{p}</Fragment>;
 });
}
export function NotePreview({body,onToggle,disabled=false,owner,compact=false,inside=false}:{body:string;owner?:TaskOwner;compact?:boolean;inside?:boolean;onToggle?:(line:number)=>void;disabled?:boolean}){
 const lines=body.replaceAll('\r\n','\n').split('\n'),blocks:ReactNode[]=[],headings:{title:string;index:number}[]=[];let checks=0,done=0;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],key=i;
  if(/^\s*```/.test(line)){const language=line.trim().slice(3);const code:string[]=[];while(++i<lines.length&&!/^\s*```\s*$/.test(lines[i]))code.push(lines[i]);blocks.push(<figure className="note-code" key={key}>{language&&<figcaption>{language}</figcaption>}<pre><code>{code.join('\n')}</code></pre></figure>);continue}
  if(!inside&&line.startsWith(':::details ')){
   const end=lines.indexOf(':::',i+1);
   if(end>=0){
    blocks.push(<details className="note-collapse" key={key}><summary>{inline(line.slice(11)||ui("Ayrıntılar","Details"))}</summary>
      <NotePreview compact inside owner={owner} body={lines.slice(i+1,end).join('\n')} disabled={disabled||!onToggle} onToggle={n=>onToggle?.(key+1+n)}/>
    </details>);
    i=end;continue;
   }
  }
  const file=filePattern.exec(line);
  if(owner&&file){blocks.push(<Media key={file[3]+key} owner={owner} id={file[3]} image={!!file[1]} title={file[2]}/>);continue}
  const bookmark=/^\[([^\]]+)\]\((https?:\/\/\S+)\)$/.exec(line);
  const url=safeLink(bookmark?.[2]||line);
  if(url){blocks.push(<LinkPreview key={key} url={url} title={bookmark?.[1]}/>);continue}
  const heading=/^(#{1,6}) (.+)$/.exec(line);if(heading){headings.push({title:heading[2],index:i});const Tag=`h${Math.min(6,heading[1].length+1)}` as 'h2';blocks.push(<Tag key={key} id={compact?undefined:`note-line-${i}`} tabIndex={-1}>{inline(heading[2])}</Tag>);continue}
  if(i+1<lines.length&&line.includes('|')&&/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i+1])){
   const cells=(s:string)=>s.trim().replace(/^\||\|$/g,'').split('|').map(v=>v.trim());const columns=cells(line),rows:string[][]=[];i++;while(i+1<lines.length&&lines[i+1].includes('|')&&lines[i+1].trim())rows.push(cells(lines[++i]));blocks.push(<div className="note-table" key={key}><table><thead><tr>{columns.map((c,n)=><th key={n}>{inline(c)}</th>)}</tr></thead><tbody>{rows.map((r,n)=><tr key={n}>{columns.map((_,m)=><td key={m}>{inline(r[m]??'')}</td>)}</tr>)}</tbody></table></div>);continue
  }
  const check=/^\s*[-*] \[([ xX])\] (.*)$/.exec(line);if(check){checks++;if(check[1]!==' ')done++;blocks.push(<label className="note-check" key={key}><input type="checkbox" checked={check[1]!==' '} disabled={disabled||!onToggle} onChange={()=>onToggle?.(key)}/><span>{inline(check[2])}</span></label>);continue}
  if(/^\s*(?:---+|\*\*\*+)\s*$/.test(line)){blocks.push(<hr key={key}/>);continue}
  if(/^> ?/.test(line)){blocks.push(<blockquote key={key}>{inline(line.replace(/^> ?/,''))}</blockquote>);continue}
  const bullet=/^\s*([-*]|\d+[.)]) (.*)$/.exec(line);if(bullet){blocks.push(<p className="note-bullet" key={key}><span>{bullet[1]==='-'||bullet[1]==='*'?'•':bullet[1]}</span>{inline(bullet[2])}</p>);continue}
  blocks.push(<p key={key}>{inline(line||' ')}</p>);
 }
 return <div className="note-preview" aria-label={ui("Not önizlemesi","Note preview")}>
  {!body.trim()&&!compact?<p>{ui("Önizlenecek içerik yok.","Nothing to preview.")}</p>:<>
    {!compact&&checks>0&&<p className="section-description">{done}/{checks} {ui("madde tamamlandı","items complete")}</p>}
    {!compact&&headings.length>1&&<details className="note-contents">
      <summary>{ui("İçindekiler ·","Contents ·")} {headings.length}</summary>
      <nav className="note-outline" aria-label={ui("Not başlıkları","Note headings")}>{headings.map(h=>
        <button type="button" className="text-button" key={h.index} onClick={()=>{
          const el=document.getElementById('note-line-'+h.index);
          el?.scrollIntoView({block:'center'});
          el?.focus({preventScroll:true});
        }}>{h.title}</button>
      )}</nav>
    </details>}
    {blocks}
  </>}
 </div>
}
