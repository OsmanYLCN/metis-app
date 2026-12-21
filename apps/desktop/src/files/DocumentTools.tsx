import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {TemporalField} from '../ui/TemporalField';
import {notifyError,notify} from '../ui/Interactions';
import {blank,useDirectory,type Item} from './directory';
import {PeopleSelect,References} from './DirectoryView';
import {call,type FileInfo,type FileRecord} from './client';

type Page={pages:number;image?:string;text?:string;large?:boolean};
type Props={owner:TaskOwner;file:FileInfo;id:string;local:boolean;disabled:boolean;open:(id:string)=>void};
export function DocumentTools({owner,file,id,local,disabled,open}:Props){
  const cancelled=useRef(false);
  const [reading,setReading]=useState(false);
  useEffect(()=>()=>{cancelled.current=true},[]);
  const pdf=/\.pdf$/i.test(file.title);
  const [page,go]=useState(0),[preview,show]=useState<Page>(),[error,fail]=useState('');
  const [draft,edit]=useState<Item>(),[working,status]=useState(''),[large,zoom]=useState(false);
  const {items,save,error:loadError}=useDirectory(owner);
  const stored=items.find(i=>i.id===id);
  const item=draft??stored??blank('document',id,file.title);
  const busy=!!working||disabled;
  const change=(patch:Partial<Item>)=>edit({...item,...patch});
  const versions:Item[]=[];
  let previous=item.previous;
  const seen=new Set([id]);
  while(previous&&!seen.has(previous)){
    seen.add(previous);
    const old=items.find(i=>i.id===previous);
    if(!old)break;
    versions.push(old);previous=old.previous;
  }
  const newer=items.filter(i=>i.previous===id);
  useEffect(()=>{
    if(!local||!pdf)return;
    let live=true;show(undefined);fail('');
    call<Page>('file_extract',owner,{id,page,ocr:false}).then(v=>{
      if(!v.image)throw Error();
      if(live)show(v);
    }).catch(()=>{if(live)fail(ui("PDF açılamadı. Parola koruması veya dosya biçimini kontrol et.","Could not open PDF. Check password protection and file format."))});
    return ()=>{live=false};
  },[page,id,pdf,local,owner.projectRef,owner.userId]);
  async function commit(next:Item){
    status(ui('Kaydediliyor…','Saving…'));
    try{
      await save({...next,title:file.title});edit(undefined);notify(ui("Belge bilgileri kaydedildi.","Document details saved."));
      window.dispatchEvent(new Event('metis-workspace-updated'));
    }catch{notifyError(ui("Bilgiler kaydedilemedi. Dosyayı yeniden açıp kontrol et.","Could not save details. Reopen the file and check."))}
    finally{status('')}
  }
  async function scan(){
    cancelled.current=false;
    setReading(true);
    const count=preview?.pages??1;
    const text:string[]=[];
    try{
      for(let n=0;n<count;n++){
        status(ui('Metin tanınıyor · ','Recognizing text · ')+(n+1)+' / '+count);
        const result=await call<Page>('file_extract',owner,{id,page:n,ocr:true});
        if(cancelled.current)return;
        if(result.large)throw Error();
        if(result.text?.trim())text.push(result.text.trim());
        if(text.join('\n').length>=60000)break;
      }
      if(!text.length){notifyError(ui("Okunabilir metin bulunamadı.","No readable text found."));return}
      await commit({...item,ocr:text.join('\n').slice(0,60000)});
    }catch{notifyError(ui('Metin okunamadı. Görsel boyutunu ve Windows dil paketini kontrol et.','Could not read the text. Check image size and the Windows language pack.'))}
    finally{setReading(false);status('')}
  }
  async function version(){
    status(ui('Dosya seçiliyor…','Choosing file…'));
    let copy:FileRecord|null=null;
    try{
      const current=stored??await save(item);
      if(!current)return;
      copy=await call<FileRecord|null>('files_import',owner,{folder:file.folderId,note:file.noteId});
      if(!copy)return;
      await save({...current,id:copy.id,digest:'',title:copy.payload.title,previous:id,ocr:''});
      notify(ui("Yeni sürüm eklendi. Önceki dosya korundu.","Version added. Previous file kept."));
      open(copy.id);
    }catch{notifyError(copy?ui("Kopya kaydedildi ancak sürüm bağlantısı kurulamadı.","Copy saved but could not link versions."):ui("Yeni sürüm eklenemedi.","Could not add version."))}
    finally{status('');window.dispatchEvent(new Event('metis-workspace-updated'))}
  }
  return <>
    {local&&pdf&&<div className="pdf-page">
      {preview?<><div className="dir-tools">
        <button className="text-button" disabled={!page||busy} onClick={()=>go(page-1)}>{ui("Önceki","Previous")}</button>
        <span>{page+1} / {preview.pages}</span>
        <button className="text-button" disabled={page+1>=preview.pages||busy} onClick={()=>go(page+1)}>{ui("Sonraki","Next")}</button>
        <button className="text-button" onClick={()=>zoom(!large)}>{large?ui("Sığdır","Fit"):ui("Büyüt","Zoom in")}</button>
      </div><div><img className={large?'zoom':''} alt={file.title+' · '+(page+1)} src={'data:image/png;base64,'+preview.image}/></div></>:<small>{error||ui("PDF açılıyor…","Opening PDF…")}</small>}
    </div>}
    {file.lifecycle==='active'&&<details className="dir-form" data-workspace-dirty={!!draft}>
      <summary>{ui("Belge bilgileri ve sürümler","Document details and versions")} {item.due&&' · '+item.due}</summary>
      {loadError&&<p role="alert">{loadError}</p>}
      <fieldset disabled={busy||!!loadError}>
        <label>{ui("Geçerlilik sonu","Expires")}<TemporalField type="date" value={item.due} onChange={e=>change({due:e.target.value})}/></label>
        <PeopleSelect item={item} items={items} change={change}/>
        <label className="dir-wide">{ui("Not","Note")}<textarea maxLength={5000} rows={2} value={item.notes} onChange={e=>change({notes:e.target.value})}/></label>
        <References owner={owner} item={item} change={change}/>
        <div className="dir-tools dir-wide">
          {draft&&<button className="primary-button" onClick={()=>commit(item)}>{ui("Bilgileri kaydet","Save details")}</button>}
          <button className="secondary-button" disabled={!!draft} onClick={version}>{ui("Yeni sürüm ekle","Add version")}</button>
          {local&&(pdf||/\.(png|jpg|jpeg|bmp|webp|tiff?)$/i.test(file.title))&&
            <button className="text-button" disabled={!!draft||pdf&&!preview} onClick={scan}>{ui("Metni tara (OCR)","Scan text (OCR)")}</button>}
        </div>
        {item.ocr&&<label className="dir-wide">{ui("Aranabilir metin · ilk 60.000 karakter","Searchable text · first 60,000 characters")}<textarea rows={5} maxLength={60000} value={item.ocr} onChange={e=>change({ocr:e.target.value})}/></label>}
        {[...newer,...versions].map(v=><button key={v.id} disabled={!!draft} className="text-button dir-wide" onClick={()=>open(v.id)}>
          {v.previous===id?ui("Yeni sürüm","New version"):ui("Önceki sürüm","Previous version")} · {v.title}</button>)}
      </fieldset>
      {working&&<p role="status">{working} {reading&&<button type="button" className="text-button" onClick={()=>{cancelled.current=true;setReading(false);status(ui('Durduruluyor…','Stopping…'))}}>{ui("Durdur","Stop")}</button>}</p>}
    </details>}
  </>
}
