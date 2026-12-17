import {zipSync,unzipSync,strFromU8,strToU8} from 'fflate';
import {amountText,cents,type Entry} from './money';
export const columns=['Tarih','Tür','Başlık','Kategori','Tutar'];
export const fields=(p:Entry)=>[p.entryDate,p.direction==='income'?'Gelir':'Gider',p.title,p.category,amountText(p.amountCents)];
export function csv(rows:string[][]){
  return '\ufeff'+rows.map(row=>row.map((s,i)=>{
    const safe=/^\s*[=+\-@]/.test(s)?"'"+s:s;
    return '"'+(i===4?safe.replace('.',','):safe).replaceAll('"','""')+'"';
  }).join(';')).join('\r\n');
}
export function parseCsv(raw:string){
  const text=raw.replace(/^\uFEFF/,'').replaceAll('\r\n','\n');
  const separator=text.split('\n',1)[0].includes(';')?';':',';
  const rows:string[][]=[];
  let quoted=false,field='',row:string[]=[];
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n';
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted;
    }else if(!quoted&&(c===separator||c==='\n')){
      row.push(field.replace(/^'(?=\s*[=+\-@])/,""));field='';
      if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
    }else field+=c;
  }
  if(quoted)throw Error('CSV tırnakları kapanmamış.');
  return rows;
}
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function workbook(rows:string[][]){
  const ns='http://schemas.openxmlformats.org/';
  const sheet=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships';
  const relation=(kind:string,path:string)=>strToU8('<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+path+'"/></Relationships>');
  return zipSync({
    '[Content_Types].xml':strToU8('<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels':relation('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':strToU8('<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="Metis" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':relation('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':strToU8('<worksheet xmlns="'+sheet+'"><cols><col min="1" max="5" width="22" customWidth="1"/></cols><sheetData>'+
      rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((s,c)=>'<c r="'+'ABCDE'[c]+(r+1)+'" '+(r&&c===4?'><v>'+escape(s)+'</v>':'t="inlineStr"><is><t>'+escape(s)+'</t></is>')+'</c>').join('')+'</row>').join('')+'</sheetData></worksheet>')
  });
}
export function readSheet(bytes:Uint8Array){
  const strings='xl/sharedStrings.xml',sheet='xl/worksheets/sheet1.xml';
  let size=0;
  const parts=unzipSync(bytes,{filter:f=>{
    if(f.name!==strings&&f.name!==sheet)return false;
    size+=f.originalSize;
    if(size>4000000)throw Error('Çalışma sayfası çok büyük.');
    return true;
  }});
  function xml(key:string){
    const raw=strFromU8(parts[key]);
    if(/<!DOCTYPE/i.test(raw))throw Error();
    const doc=new DOMParser().parseFromString(raw,'application/xml');
    if(doc.querySelector('parsererror, f'))throw Error('Formülleri değer olarak yapıştır.');
    return doc;
  }
  const shared=parts[strings]?Array.from(xml(strings).querySelectorAll('si'),s=>s.textContent??''):[];
  return Array.from(xml(sheet).querySelectorAll('row'),r=>{
    const row:string[]=[];
    for(const c of r.querySelectorAll('c')){
      const ref=c.getAttribute('r')??'';
      const v=c.querySelector('v')?.textContent??'';
      if(!/^[A-E]\d+$/.test(ref)){if(c.textContent)throw Error('Şablonda beş sütun bulunmalı.');continue}
      const type=c.getAttribute('t');
      let value=type==='s'?shared[Number(v)]:type==='inlineStr'?c.textContent:v;
      if(ref.startsWith('A')&&value&&/^\d{1,7}$/.test(value)&&!type?.includes('s'))value=new Date((+value-25569)*86400000).toISOString().slice(0,10);
      row['ABCDE'.indexOf(ref[0])]=value??'';
    }
    return row;
  }).filter(row=>row.some(Boolean));
}
export function entries(rows:string[][],existing:Entry[]){
  if(rows[0]?.join('|')!==columns.join('|'))throw Error('Sütunlar örnek dosyayla aynı olmalı.');
  if(rows.length<2||rows.length>501)throw Error('Bir seferde 1–500 satır seç.');
  const seen=new Set(existing.map(p=>JSON.stringify(fields(p))));
  const items:Entry[]=[];
  rows.slice(1).forEach((row,i)=>{
    try{
      const [entryDate,kind,title,category,amount]=row.map(s=>s.trim());
      if(row.length!==5||!title||!category||[...title].length>200||[...category].length>60||/[\u0000-\u001f]/.test(title+category)
        ||!['Gelir','Gider'].includes(kind)||!/^\d{4}-\d\d-\d\d$/.test(entryDate)||entryDate<'1900-01-01'||entryDate>'9996-12-31'
        ||new Date(entryDate).toISOString().slice(0,10)!==entryDate)throw Error();
      const p:Entry={title,entryDate,category,amountCents:cents(amount),direction:kind==='Gelir'?'income':'expense',
        currency:'TRY',book:{accountId:null,memo:'',voided:false,reason:''}};
      const key=JSON.stringify(fields(p));
      if(!seen.has(key)){items.push(p);seen.add(key)}
    }catch{throw Error('Satır '+(i+2)+' geçersiz. Tarih, tür, başlık, kategori ve tutarı kontrol et.')}
  });
  return {items,duplicates:rows.length-1-items.length};
}
