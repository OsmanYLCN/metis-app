import {ui} from '../ui/language';
import {DocumentTools} from './DocumentTools';
import {confirmAction} from '../ui/Interactions';
import {isPreview} from '../distribution';
import {useEffect,useRef,type ReactNode} from 'react';
import {CloudUpload,Download,RotateCcw,Trash2,X} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {FilePreview,FileGlyph} from './FilePreview';
import {size,type FileRecord,type FileInfo,type Folder} from './client';

type Props={
  openVersion:(id:string)=>void;owner:TaskOwner; record:FileRecord; draft:FileInfo|Folder; update:(p:Folder|FileInfo)=>void;
  busy:boolean;dirty:boolean; close:()=>void; save:(value:FileInfo|Folder)=>void;
  locations:ReactNode; feedback:ReactNode; openNote?:(id:string)=>void;
  exportCopy:()=>void; transfer:(direction:'up'|'down')=>void; resetUpload:()=>void;
};
export function FileInspector({openVersion,owner,record,draft,update,busy,dirty,close,save,locations,feedback,openNote,exportCopy,transfer,resetUpload}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const file='chunks' in record.payload?record.payload:null;
  const creating=!record.digest;
  const trash=draft.lifecycle==='trashed';
  const local=file&&record.parts.length===file.chunks.length;
  const linked=file?.noteId;
  useEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    if(creating)node.querySelector('input')?.focus();
    return ()=>node.close();
  },[creating]);
  async function dismiss(){
    if(busy)return;
    if(dialog.current?.querySelector('[data-workspace-dirty=true]')&&!await confirmAction(ui("Kaydedilmemiş belge bilgileri silinsin mi?","Discard unsaved document details?"),ui("Kaydetmeden kapat","Close without saving")))return;
    close();
  }
  async function toggleTrash(){
    if(!trash&&!await confirmAction('“'+record.payload.title+ui("” çöp kutusuna taşınsın mı?","” to trash?")+(file?'':ui(" İçindekiler silinmez."," Contents will remain.")),ui("Çöp kutusuna taşı","Move to trash")))return;
    save({...draft,lifecycle:trash?'active':'trashed'});
  }
  return <dialog className="library-dialog" ref={dialog} aria-labelledby="library-title" onCancel={e=>{e.preventDefault();void dismiss()}}>
    <header>
      <FileGlyph record={record}/>
      <h2 id="library-title">{creating?ui("Yeni klasör","New folder"):record.payload.title}</h2>
      <button className="icon-button" disabled={busy} aria-label={ui("Kapat","Close")} onClick={dismiss}><X size={18}/></button>
    </header>
    {file&&<>
      <div className="library-info"><span>{size(file.bytes)} · {local?ui("Bu cihazda","On this device"):ui("İndirilmedi","Not downloaded")}{trash?ui(" · Çöp kutusu"," · Trash"):''}</span>
        {linked&&openNote&&<button className="text-button" disabled={busy||dirty} onClick={()=>openNote(linked)}>{ui("Notu aç","Open note")}</button>}
        <button className="secondary-button" disabled={busy||dirty||(isPreview&&!local)} onClick={()=>local?exportCopy():transfer('down')}>
          <Download size={15}/>{local?ui("Dışa aktar","Export"):ui("Cihaza indir","Download to device")}</button>
      </div>
      {local&&!/\.pdf$/i.test(file.title)&&<FilePreview owner={owner} id={record.id} file={file}/>}
      <DocumentTools owner={owner} file={file} id={record.id} local={!!local} disabled={busy||dirty} open={openVersion}/>
    </>}
    <form className="file-editor" onSubmit={e=>{e.preventDefault();if(dirty&&draft.title.trim())save(draft)}}>
      <fieldset disabled={busy}>
        <label>{ui("Ad","Name")}<input required maxLength={200} value={draft.title} onChange={e=>update({...draft,title:e.target.value})}/></label>
        <label>{ui("Üst klasör","Parent folder")}<select value={('parentId' in draft?draft.parentId:draft.folderId)??''}
          onChange={e=>update('parentId' in draft?{...draft,parentId:e.target.value||null}:{...draft,folderId:e.target.value||null})}>{locations}</select></label>
        {linked&&'noteId' in draft&&<label className="library-toggle">
          <input type="checkbox" checked={!!draft.noteId} onChange={e=>update({...draft,noteId:e.target.checked?linked:null})}/>{ui("Not bağlantısını koru","Keep note link")}
        </label>}
      </fieldset>
      <footer>
        {!creating&&<button type="button" className="text-button" disabled={busy||dirty} onClick={toggleTrash}>
          {trash?<RotateCcw size={15}/>:<Trash2 size={15}/>}{trash?ui("Geri yükle","Restore"):ui("Çöp kutusuna taşı","Move to trash")}
        </button>}
        <button type="button" className="text-button" disabled={busy} onClick={dismiss}>{dirty?ui("Vazgeç","Cancel"):ui("Kapat","Close")}</button>
        <button className="primary-button" disabled={busy||!dirty||!draft.title.trim()}>{ui("Kaydet","Save")}</button>
      </footer>
    </form>
    {!isPreview&&file&&!trash&&<details className="library-transfer">
      <summary>{ui("Bulut aktarımı","Cloud transfers")}</summary>
      <p>{ui("Dosya içeriğini yüklemek için aktarımı başlat. Yarım kalan aktarımlar kaldığı yerden sürer.","Start transfer to upload file contents. Interrupted uploads resume automatically.")}</p>
      <div className="library-info">
        <span>{record.uploaded.length}/{file.chunks.length} {ui("parça yüklendi","parts uploaded")}</span>
        {local&&<button className="text-button" disabled={busy||dirty} onClick={()=>transfer('up')}>
          <CloudUpload size={16}/>{record.uploaded.length?ui("Yükle / sürdür","Upload / Resume"):ui("Buluta yükle","Upload to cloud")}</button>}
        {record.uploaded.length>0&&<button className="text-button" disabled={busy||dirty} onClick={resetUpload}>{ui("Yüklemeyi yeniden hazırla","Prepare upload again")}</button>}
      </div>
    </details>}
    {feedback}
  </dialog>;
}
