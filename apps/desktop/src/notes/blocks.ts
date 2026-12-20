import {ui} from '../ui/language';
// Retain the exact source of existing notes. Only an edited block is re-encoded.
export type Block={raw:string;kind:'line'|'code'|'table'|'fold'};
const rule=/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;
export function parseBlocks(body:string):Block[]{
 const lines=body.split('\n'),result:Block[]=[];
 for(let i=0;i<lines.length;i++){
  const start=i,line=lines[i];
  let kind:Block['kind']='line';
  if(/^\s*\x60{3}/.test(line)){
   kind='code';
   while(i+1<lines.length&&!/^\s*\x60{3}\s*$/.test(lines[++i])){/* keep code together */}
  }else if(/^:::details /.test(line)){
   const end=lines.indexOf(':::',i+1);
   if(end!==-1){kind='fold';i=end}
  }else if(line.includes('|')&&rule.test(lines[i+1]||'')){
   kind='table';i++;
   while(i+1<lines.length&&lines[i+1].includes('|'))i++;
  }
  result.push({kind,raw:lines.slice(start,i+1).join('\n')});
 }
 return result;
}
export const source=(blocks:Block[])=>blocks.map(b=>b.raw).join('\n');
export function reorder(blocks:Block[],from:number,to:number){
 const next=blocks.slice();
 if(from>=0&&to>=0&&from<next.length&&to<next.length)next.splice(to,0,...next.splice(from,1));
 return source(next);
}
export function continuation(line:string){
 const m=/^(\s*)([-*] (?:\[[ xX]\] )?|(\d{1,6})[.)] |> )(.+)?$/.exec(line);
 if(!m)return null;
 if(!m[4]?.trim())return '';
 return m[1]+(m[3]?Number(m[3])+1+'. ':m[2].replace(/\[[xX]\]/,'[ ]'));
}
export const filePattern=/^(!?)\[([^\]\n]+)\]\(metis-file:([a-f0-9]{32})\)$/;
export function fileMarkup(id:string,title:string,image:boolean){
 return (image?'!':'')+'['+title.replace(/[\r\n\]]/g,' ')+'](metis-file:'+id+')';
}
export const colors={blue:ui('Mavi','Blue'),violet:ui('Mor','Purple'),red:ui('Kırmızı','Red'),green:ui('Yeşil','Green'),orange:ui('Turuncu','Orange')};
