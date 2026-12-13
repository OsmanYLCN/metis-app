import {Fragment,type ReactNode} from 'react';
// Deliberate Markdown subset: React escapes raw HTML; remote images are never loaded.
function inline(text:string):ReactNode{
 return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|\[[^\]\n]+\]\([^\s)]+\))/g).map((p,i)=>{
  if(p.startsWith('`')&&p.endsWith('`'))return <code key={i}>{p.slice(1,-1)}</code>;
  if(p.startsWith('**')&&p.endsWith('**'))return <strong key={i}>{p.slice(2,-2)}</strong>;
  if(p.startsWith('*')&&p.endsWith('*'))return <em key={i}>{p.slice(1,-1)}</em>;
  if(p.startsWith('~~')&&p.endsWith('~~'))return <del key={i}>{p.slice(2,-2)}</del>;
  const link=/^\[([^\]]+)\]\(([^)]+)\)$/.exec(p);
  if(link){try{const u=new URL(link[2]);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return <a key={i} href={u.href} target="_blank" rel="noopener noreferrer" title={u.href}>{link[1]}</a>}catch{/* Invalid targets stay text. */}}
  return <Fragment key={i}>{p}</Fragment>;
 });
}
export function NotePreview({body,onToggle,disabled=false}:{body:string;onToggle?:(line:number)=>void;disabled?:boolean}){
 const lines=body.replaceAll('\r\n','\n').split('\n'),blocks:ReactNode[]=[],headings:{title:string;index:number}[]=[];let checks=0,done=0;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],key=i;
  if(/^\s*```/.test(line)){const language=line.trim().slice(3);const code:string[]=[];while(++i<lines.length&&!/^\s*```\s*$/.test(lines[i]))code.push(lines[i]);blocks.push(<figure className="note-code" key={key}>{language&&<figcaption>{language}</figcaption>}<pre><code>{code.join('\n')}</code></pre></figure>);continue}
  const heading=/^(#{1,6}) (.+)$/.exec(line);if(heading){headings.push({title:heading[2],index:i});const Tag=`h${Math.min(6,heading[1].length+1)}` as 'h2';blocks.push(<Tag key={key} id={`note-line-${i}`} tabIndex={-1}>{inline(heading[2])}</Tag>);continue}
  if(i+1<lines.length&&line.includes('|')&&/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i+1])){
   const cells=(s:string)=>s.trim().replace(/^\||\|$/g,'').split('|').map(v=>v.trim());const columns=cells(line),rows:string[][]=[];i++;while(i+1<lines.length&&lines[i+1].includes('|')&&lines[i+1].trim())rows.push(cells(lines[++i]));blocks.push(<div className="note-table" key={key}><table><thead><tr>{columns.map((c,n)=><th key={n}>{inline(c)}</th>)}</tr></thead><tbody>{rows.map((r,n)=><tr key={n}>{columns.map((_,m)=><td key={m}>{inline(r[m]??'')}</td>)}</tr>)}</tbody></table></div>);continue
  }
  const check=/^\s*[-*] \[([ xX])\] (.*)$/.exec(line);if(check){checks++;if(check[1]!==' ')done++;blocks.push(<label className="note-check" key={key}><input type="checkbox" checked={check[1]!==' '} disabled={disabled||!onToggle} onChange={()=>onToggle?.(key)}/><span>{inline(check[2])}</span></label>);continue}
  if(/^\s*(?:---+|\*\*\*+)\s*$/.test(line)){blocks.push(<hr key={key}/>);continue}
  if(/^> ?/.test(line)){blocks.push(<blockquote key={key}>{inline(line.replace(/^> ?/,''))}</blockquote>);continue}
  const bullet=/^\s*([-*]|\d+[.)]) (.*)$/.exec(line);if(bullet){blocks.push(<p className="note-bullet" key={key}><span>{bullet[1]==='-'||bullet[1]==='*'?'•':bullet[1]}</span>{inline(bullet[2])}</p>);continue}
  blocks.push(<p key={key}>{inline(line||' ')}</p>);
 }
 return <div className="note-preview" aria-label="Not önizlemesi">
  {!body.trim()?<p>Önizlenecek içerik yok.</p>:<>
    {checks>0&&<p className="section-description">{done}/{checks} madde tamamlandı</p>}
    {headings.length>1&&<details className="note-contents">
      <summary>İçindekiler · {headings.length}</summary>
      <nav className="note-outline" aria-label="Not başlıkları">{headings.map(h=>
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
