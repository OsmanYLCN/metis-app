import {ui} from '../ui/language';
export const kinds={text:ui('Metin','Text'),number:ui('Sayı','Number'),date:ui('Tarih','Date'),select:ui('Seçim','Select'),check:ui('Onay','Checkbox'),formula:ui('Formül','Formula'),rollup:ui('İlişki özeti','Rollup'),relation:ui('İlişki','Relation'),note:ui('Not bağlantısı','Note link')};
export const views={table:ui('Tablo','Table'),list:ui('Liste','List'),board:ui('Pano','Board'),gallery:ui('Galeri','Gallery')};
export type Field={id:string;name:string;kind:keyof typeof kinds;config:string};
export type Row=Record<string,string>&{id:string};
export type Grid={fields:Field[];rows:Row[];view:keyof typeof views;group:string;sort:string;desc:boolean};
export const uid=()=>crypto.randomUUID().replaceAll('-','').slice(0,12);
export const marker='Metis • Özel tablo v1\n';
export const encode=(grid:Grid)=>marker+JSON.stringify(grid);
export function decode(body:string):Grid|null{
 if(!body.startsWith(marker))return null;
 try{
  const g=JSON.parse(body.slice(marker.length)) as Grid;
  const ids=new Set<string>();
  const valid=(id:string)=>typeof id==='string'&&/^[a-z0-9]{1,32}$/.test(id)&&!Object.hasOwn(Object.prototype,id)&&id!=='id'&&!ids.has(id)&&ids.add(id);
  if(!Object.hasOwn(views,g.view)||!Array.isArray(g.fields)||g.fields[0]?.kind!=='text'||!Array.isArray(g.rows)||
    !g.fields.every(f=>valid(f.id)&&typeof f.name==='string'&&typeof f.config==='string'&&Object.hasOwn(kinds,f.kind))||
    !g.rows.every(r=>valid(r.id)&&Object.values(r).every(v=>typeof v==='string'))||
    typeof g.sort!=='string'||typeof g.group!=='string'||typeof g.desc!=='boolean')return null;
  return g;
 }catch{return null}
}
export const options=(f:Field)=>[...new Set(f.config.split(',').map(s=>s.trim()).filter(Boolean))];
function field(name:string,kind:Field['kind']='text',config=''):Field{return {name,kind,config,id:uid()}}
function preset(title:string,fields:Field[],view:Grid['view']='table'){
 return {title,body:encode({fields,rows:[],view,sort:'',desc:false,group:view==='board'?fields.find(f=>f.kind==='select')!.id:''})};
}
export const presets=()=>[
 preset('Boş tablo',[field('Başlık')]),
 preset('Okuma listesi',[field('Kitap'),field('Yazar'),field('Durum','select','Okunacak, Okuyorum, Bitti'),field('Okunan','number'),field('Sayfa','number'),field('İlerleme %','formula','[Okunan] * 100 / [Sayfa]'),field('Notlar','note')],'gallery'),
 preset('İş takibi',[field('İş'),field('Aşama','select','Planlandı, Devam ediyor, Tamamlandı'),field('Teslim','date'),field('İlgili iş','relation'),field('Kontrol edildi','check')],'board'),
 preset('Alışveriş',[field('Ürün'),field('Adet','number'),field('Birim fiyat','number'),field('Toplam','formula','[Adet] * [Birim fiyat]'),field('Alındı','check')]),
 preset('Etkinlik planı',[field('Etkinlik'),field('Tarih','date'),field('Yer'),field('Katılım','select','Bekliyor, Onaylandı, İptal'),field('Ayrıntılar','note')],'list')
];

// Numeric grammar only. Field references never run JavaScript.
export function calculate(text:string,lookup:(name:string)=>number){
 if(!text||text.length>250)throw Error('Formül uzunluğu');
 const tokens=text.match(/\[[^\]]+\]|\d+(?:[.,]\d+)?|\S/g)??[];
 let i=0;
 function atom():number{
  const t=tokens[i++];
  if(t==='-')return -atom();
  if(t==='('){const n=sum();if(tokens[i++]!==')')throw Error('Parantez');return n}
  if(t?.startsWith('[')&&t.endsWith(']'))return lookup(t.slice(1,-1));
  if(!t||!/^\d/.test(t))throw Error('Geçersiz işlem');
  return Number(t.replace(',','.'));
 }
 function product(){
  let n=atom();
  while(tokens[i]==='*'||tokens[i]==='/'){
   const op=tokens[i++],v=atom();
   if(op==='/'&&!v)throw Error('Sıfıra bölme');
   n=op==='*'?n*v:n/v;
  }
  return n;
 }
 function sum(){
  let n=product();
  while(tokens[i]==='+'||tokens[i]==='-')n+=tokens[i++]==='+'?product():-product();
  return n;
 }
 const result=sum();
 if(i!==tokens.length||!Number.isFinite(result))throw Error('Geçersiz işlem');
 return result;
}
export function depends(f:Field,target:Field){
 return f.kind==='formula'&&f.config.includes('['+target.name+']')||
  f.kind==='rollup'&&f.config.split(':').includes(target.id);
}
export function values(g:Grid,row:Row,notes:Map<string,string>){
 const cache=new Map<string,number>(),stack=new Set<string>();
 function numeric(f:Field):number{
  if(cache.has(f.id))return cache.get(f.id)!;
  if(stack.has(f.id))throw Error('Döngü');
  const raw=row[f.id]||'';
  if(f.kind==='number'||f.kind==='check')return Number(raw);
  if(f.kind==='date'&&raw)return Date.parse(raw)/86400000;
  if(f.kind==='rollup'){
   const [link,source]=f.config.split(':');
   if(!g.fields.some(c=>c.id===link&&c.kind==='relation'))throw Error('İlişki gerekli');
   const children=g.rows.filter(r=>r[link]===row.id);
   if(!source)return children.length;
   if(!g.fields.some(c=>c.id===source&&['check','number'].includes(c.kind)))throw Error('Alan bulunamadı');
   return children.reduce((total,r)=>total+Number(r[source]||0),0);
  }
  if(f.kind!=='formula')throw Error('Sayı gerekli');
  stack.add(f.id);
  try{
   const n=calculate(f.config,name=>{
    const other=g.fields.find(c=>c.name===name);
    if(!other)throw Error('Alan bulunamadı');
    return numeric(other);
   });
   cache.set(f.id,n);return n;
  }finally{stack.delete(f.id)}
 }
 const result:Record<string,string>={};
 for(const f of g.fields){
  const raw=row[f.id]||'';
  try{
   result[f.id]=f.kind==='formula'||f.kind==='rollup'?String(+numeric(f).toFixed(8)):
    f.kind==='check'?(raw==='1'?'Evet':'Hayır'):
    f.kind==='relation'&&raw?g.rows.find(r=>r.id===raw)?.[g.fields[0].id]||'Kayıt yok':
    f.kind==='note'&&raw?notes.get(raw)||'Not bulunamadı':raw;
  }catch(e){result[f.id]='#'+(e as Error).message}
 }
 return result;
}
export function markdown(g:Grid,notes:Map<string,string>){
 const line=(a:string[])=>'| '+a.map(v=>v.replaceAll('|','｜').replaceAll('\n',' ')).join(' | ')+' |';
 const fields=g.fields.length===1?[...g.fields,{id:'',name:' '}]:g.fields;
 return [line(fields.map(f=>f.name)),line(fields.map(()=>'---')),...g.rows.map(r=>{
  const v=values(g,r,notes);return line(fields.map(f=>v[f.id]||''));
 })].join('\n');
}
