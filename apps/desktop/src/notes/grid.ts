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
 preset(ui("Boş tablo","Blank table"),[field(ui("Başlık","Title"))]),
 preset(ui("Okuma listesi","Reading list"),[field(ui("Kitap","Book")),field(ui("Yazar","Author")),field(ui("Durum","Status"),'select',ui('Okunacak, Okuyorum, Bitti','To read, Reading, Done')),field(ui("Okunan","Read"),'number'),field(ui("Sayfa","Pages"),'number'),field(ui("İlerleme %","Progress %"),'formula',ui('[Okunan] * 100 / [Sayfa]','[Read] * 100 / [Pages]')),field(ui("Notlar","Notes"),'note')],'gallery'),
 preset(ui("İş takibi","Work tracker"),[field(ui("İş","Work")),field(ui("Aşama","Stage"),'select',ui("Planlandı, Devam ediyor, Tamamlandı","Planned, In progress, Completed")),field(ui("Teslim","Due"),'date'),field(ui("İlgili iş","Related work"),'relation'),field(ui("Kontrol edildi","Checked"),'check')],'board'),
 preset(ui("Alışveriş","Shopping"),[field(ui("Ürün","Item")),field(ui("Adet","Quantity"),'number'),field(ui("Birim fiyat","Unit price"),'number'),field(ui("Toplam","Total"),'formula',ui('[Adet] * [Birim fiyat]','[Quantity] * [Unit price]')),field(ui("Alındı","Purchased"),'check')]),
 preset(ui("Etkinlik planı","Event plan"),[field(ui("Etkinlik","Event")),field(ui("Tarih","Date"),'date'),field(ui("Yer","Location")),field(ui("Katılım","Attendance"),'select',ui("Bekliyor, Onaylandı, İptal","Pending, Confirmed, Cancelled")),field(ui("Ayrıntılar","Details"),'note')],'list')
];

// Numeric grammar only. Field references never run JavaScript.
export function calculate(text:string,lookup:(name:string)=>number){
 if(!text||text.length>250)throw Error(ui("Formül uzunluğu","Formula length"));
 const tokens=text.match(/\[[^\]]+\]|\d+(?:[.,]\d+)?|\S/g)??[];
 let i=0;
 function atom():number{
  const t=tokens[i++];
  if(t==='-')return -atom();
  if(t==='('){const n=sum();if(tokens[i++]!==')')throw Error(ui("Parantez","Parentheses"));return n}
  if(t?.startsWith('[')&&t.endsWith(']'))return lookup(t.slice(1,-1));
  if(!t||!/^\d/.test(t))throw Error(ui("Geçersiz işlem","Invalid operation"));
  return Number(t.replace(',','.'));
 }
 function product(){
  let n=atom();
  while(tokens[i]==='*'||tokens[i]==='/'){
   const op=tokens[i++],v=atom();
   if(op==='/'&&!v)throw Error(ui("Sıfıra bölme","Division by zero"));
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
 if(i!==tokens.length||!Number.isFinite(result))throw Error(ui("Geçersiz işlem","Invalid operation"));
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
  if(stack.has(f.id))throw Error(ui("Döngü","Cycle"));
  const raw=row[f.id]||'';
  if(f.kind==='number'||f.kind==='check')return Number(raw);
  if(f.kind==='date'&&raw)return Date.parse(raw)/86400000;
  if(f.kind==='rollup'){
   const [link,source]=f.config.split(':');
   if(!g.fields.some(c=>c.id===link&&c.kind==='relation'))throw Error(ui("İlişki gerekli","Relation required"));
   const children=g.rows.filter(r=>r[link]===row.id);
   if(!source)return children.length;
   if(!g.fields.some(c=>c.id===source&&['check','number'].includes(c.kind)))throw Error(ui("Alan bulunamadı","Field not found"));
   return children.reduce((total,r)=>total+Number(r[source]||0),0);
  }
  if(f.kind!=='formula')throw Error(ui("Sayı gerekli","Number required"));
  stack.add(f.id);
  try{
   const n=calculate(f.config,name=>{
    const other=g.fields.find(c=>c.name===name);
    if(!other)throw Error(ui("Alan bulunamadı","Field not found"));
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
    f.kind==='check'?(raw==='1'?ui("Evet","Yes"):ui("Hayır","No")):
    f.kind==='relation'&&raw?g.rows.find(r=>r.id===raw)?.[g.fields[0].id]||ui("Kayıt yok","Record missing"):
    f.kind==='note'&&raw?notes.get(raw)||ui("Not bulunamadı","Note missing"):raw;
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
