import {ui} from '../ui/language';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Archive,ArchiveRestore,ArrowRight,CalendarDays,CheckCheck,File,Folder,FolderKanban,History,Link2,
  ListFilter,Pin,RefreshCw,Search,Star,StickyNote,Tag,Target,Trash2,Unlink,Wallet,X} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {isQuickKind,type Layout} from '../dashboard/preferences';
import {confirmAction,notify,notifyError} from '../ui/Interactions';
import {SearchTools} from './SearchTools';
import {canArchive,canTrash,connectRecords,destination,modify,type Edit} from './operations';
import {connections,empty,fileKey,keyOf,preferences,readLists,routeOf,routes,types,update,type Criteria,type Row} from './library';

const tabs={all:ui("Tümü","All"),stars:ui("Favoriler","Favorites"),pins:ui("Sabitler","Pinned"),recent:ui("Son görüntülenenler","Recently viewed"),archived:ui("Arşiv","Archive"),trashed:ui("Çöp kutusu","Trash")};
const icons:Record<string,typeof File>={task:CheckCheck,note:StickyNote,project:FolderKanban,goal:Target,event:CalendarDays,finance:Wallet,folder:Folder};
const size=50;
type Props={owner:TaskOwner;layout:Layout;change:(l:Layout)=>void;navigate:(route:string)=>void};
async function load(owner:TaskOwner,c:Criteria){
  const result=await window.__TAURI__!.core.invoke('workspace_search',{owner,kind:c.kind,query:c.query.trim(),offset:0,filters:{library:true,from:c.from,to:c.to,labels:c.query.trim()?preferences(owner).tags:undefined}}) as {items:Row[]};
  if(!Array.isArray(result?.items)||result.items.some(r=>!Object.hasOwn(routes,r.kind)||r.route!==routes[r.kind]||!/^[a-f0-9]{32}$/.test(r.id)
    ||!Array.isArray(r.tags)||!Array.isArray(r.links)||!['active','archived','trashed'].includes(r.lifecycle)))throw new Error();
  return result.items;
}

export default function LibraryView({owner,layout,change,navigate}:Props){
  const [tab,setTab]=useState<keyof typeof tabs>('all');
  const [criteria,setCriteria]=useState(empty);
  const [filters,setFilters]=useState(false);
  const [label,setLabel]=useState('');
  const [page,setPage]=useState(0);
  const [index,setIndex]=useState<Row[]>([]);
  const [results,setResults]=useState<Row[]|null>(null);
  const [version,setVersion]=useState(0);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [searchError,setSearchError]=useState(false);
  const [selected,setSelected]=useState<string[]>([]);
  const [tool,setTool]=useState<'tag'|'move'|'link'|''>('');
  const [value,setValue]=useState('');
  const [prefs,setPrefs]=useState(()=>preferences(owner));
  const [fileStars,setFiles]=useState(()=>readLists(fileKey(owner)).favorites);
  const alive=useRef(true);
  const invalid=!!criteria.to&&criteria.from>criteria.to;
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError('');
    const timer=setTimeout(async()=>{
      try{
        const all=await load(owner,empty);
        if(active){setIndex(all);setPrefs(preferences(owner))}
      }catch{if(active)setError(ui("Kayıtlar okunamadı. Yeniden dene.","Could not load records. Try again."))}
      finally{if(active)setLoading(false)}
    },0);
    return()=>{active=false;clearTimeout(timer)};
  },[version]);
  const [searching,setSearching]=useState(false);
  useEffect(()=>{
    let active=true;
    setResults(null);setSearchError(false);
    if(invalid||(!criteria.query.trim()&&!criteria.from&&!criteria.to)){setSearching(false);return}
    setSearching(true);
    const timer=setTimeout(async()=>{
      try{const rows=await load(owner,criteria);if(active)setResults(rows)}
      catch{if(active)setSearchError(true)}
      finally{if(active)setSearching(false)}
    },200);
    return()=>{active=false;clearTimeout(timer)};
  },[criteria,version]);

  const linked=useMemo(()=>connections(index,prefs.links),[index,prefs.links]);
  const byKey=useMemo(()=>new Map(index.map(r=>[keyOf(r),r])),[index]);
  const stars=useMemo(()=>new Set([...layout.favorites.map(keyOf),...prefs.stars,...fileStars.map(id=>'file:'+id)]),[prefs,fileStars,layout.favorites]);
  const pins=useMemo(()=>new Set([...prefs.pins,...index.filter(r=>r.pinned).map(keyOf)]),[index,prefs]);
  const tags=(r:Row)=>[...r.tags,...(prefs.tags[keyOf(r)]??[])];
  const labels=useMemo(()=>[...new Set(index.flatMap(tags))].sort((a,b)=>a.localeCompare(b,'tr')),[index,prefs]);
  const rows=useMemo(()=>{
    const life=tab==='archived'||tab==='trashed'?tab:'active';
    const visible=(results??index).filter(r=>{
      if(r.lifecycle!==life||criteria.kind!=='all'&&criteria.kind!==r.kind||label&&!tags(r).includes(label))return false;
      const k=keyOf(r);
      return tab==='stars'?stars.has(k):tab==='pins'?pins.has(k):tab==='recent'?prefs.recent.includes(k):true;
    });
    if(tab==='recent')visible.sort((a,b)=>prefs.recent.indexOf(keyOf(a))-prefs.recent.indexOf(keyOf(b)));
    else if(!criteria.query.trim())visible.sort((a,b)=>Number(pins.has(keyOf(b)))-Number(pins.has(keyOf(a))));
    return visible;
  },[index,results,tab,prefs,pins,stars,label,criteria]);
  const current=Math.min(page,Math.max(0,Math.ceil(rows.length/size)-1));
  const shown=rows.slice(current*size,(current+1)*size);
  const chosen=rows.filter(r=>selected.includes(keyOf(r)));
  const target=destination(chosen);
  const waiting=loading||searching;
  const live=tab!=='archived'&&tab!=='trashed';
  const first=chosen[0];
  const attached=first?linked.get(keyOf(first)):undefined;
  function reset(){setSelected([]);setPage(0);setTool('');setValue('')}
  function filter(c:Criteria){reset();setCriteria(c);setLabel('')}
  function refresh(){setVersion(n=>n+1)}
  function show(t:typeof tool){setTool(t);setValue('')}
  function favorite(r:Row){
    const key=keyOf(r),add=!stars.has(key);
    try{
      if(isQuickKind(r.kind)){
        if(add&&layout.favorites.length>=12){notifyError(ui("Genel bakışta 12 favori var. Önce birini kaldır.","Your overview has 12 favorites. Remove one first."));return}
        change({...layout,favorites:add?[...layout.favorites,{kind:r.kind,id:r.id}]:layout.favorites.filter(f=>keyOf(f)!==key)});
      }else if(r.kind==='file'){
        const k=fileKey(owner),list=readLists(k);
        list.favorites=add?[r.id,...list.favorites]:list.favorites.filter(id=>id!==r.id);
        localStorage.setItem(k,JSON.stringify(list));setFiles(list.favorites);
      }else setPrefs(update(owner,p=>{p.stars=add?[key,...p.stars]:p.stars.filter(k=>k!==key)}));
      setSelected(a=>a.filter(k=>k!==key));show('');
    }catch{notifyError(ui("Favoriler kaydedilemedi.","Could not save favorites."))}
  }
  async function apply(edit:Edit,items=chosen){
    if(!items.length||busy)return;
    if(edit.type==='life'&&edit.value==='trashed'&&!await confirmAction(items.length+ui(" kayıt çöp kutusuna taşınsın mı? Daha sonra geri yükleyebilirsin."," items to trash? You can restore them later."),ui("Çöpe taşı","Move to trash")))return;
    if(!alive.current)return;
    setBusy(true);
    const failed:string[]=[];
    for(const r of items){
      if(!alive.current)return;
      try{await modify(owner,r,edit)}catch{failed.push(keyOf(r))}
    }
    if(!alive.current)return;
    setBusy(false);show('');setSelected(failed);
    if(failed.length)notifyError((items.length-failed.length)+ui(" kayıt güncellendi. "," items updated. ")+failed.length+ui(" kayıt değişmiş veya işlem engellenmiş olabilir. Seçili kayıtları kontrol et."," items may have changed or been blocked. Check selected items."));
    else {notify(items.length+ui(" kayıt güncellendi."," items updated."));if(edit.type==='untag'&&label===edit.value)setLabel('')}
    refresh();
  }
  async function link(other:Row,remove:boolean){
    if(busy||!first)return;
    setBusy(true);
    try{await connectRecords(owner,first,other,remove);notify(remove?ui("Bağlantı kaldırıldı.","Link removed."):ui("Kayıtlar bağlandı.","Records linked."));setValue('')}
    catch{notifyError(ui("Bağlantı değiştirilemedi. Kayıtları kontrol et.","Could not change link. Check the items."))}
    finally{setBusy(false);refresh()}
  }
  const normalized=value.trim().toLocaleLowerCase('tr-TR');
  const options=tool==='link'&&first?index.filter(r=>r.lifecycle==='active'&&keyOf(r)!==keyOf(first)&&!attached?.has(keyOf(r))&&r.title.toLocaleLowerCase('tr-TR').includes(normalized)).slice(0,10):[];
  const allPinned=chosen.every(r=>pins.has(keyOf(r)));
  return <section className="library" aria-label={ui("Kayıtları düzenle","Organize records")} aria-busy={busy}>
    <fieldset disabled={busy}>
    <nav className="pref-tabs section-tabs" aria-label={ui("Kayıt görünümleri","Library views")}>{(Object.keys(tabs) as (keyof typeof tabs)[]).map(t=>
      <button key={t} aria-current={tab===t?'page':undefined} onClick={()=>{setTab(t);reset()}}>{tabs[t]}</button>)}</nav>
    <div className="lib-line lib-bar">
      <label><Search size={17}/><input aria-label={ui("Kayıtlarda ara","Search records")} type="search" maxLength={100} placeholder={ui("Kayıtlarda ara","Search records")} value={criteria.query} onChange={e=>{reset();setCriteria({...criteria,query:e.target.value})}}/></label>
      <select aria-label={ui("Kayıt türü","Item type")} value={criteria.kind} onChange={e=>{reset();setCriteria({...criteria,kind:e.target.value})}}>
        <option value="all">{ui("Tüm türler","All types")}</option>{Object.entries(types).map(([k,t])=><option key={k} value={k}>{t}</option>)}
      </select>
      <select aria-label={ui("Etikete göre filtrele","Filter by tag")} value={label} onChange={e=>{reset();setLabel(e.target.value)}}>
        <option value="">{ui("Tüm etiketler","All tags")}</option>{[...new Set([...labels,...(label?[label]:[])])].map(t=><option key={t}>{t}</option>)}
      </select>
      <button className="text-button" aria-expanded={filters} onClick={()=>setFilters(!filters)}><ListFilter size={16}/>{criteria.from||criteria.to?ui("Tarih seçili","Date selected"):ui("Filtreler","Filters")}</button>
      <button className="icon-button" aria-label={ui("Kayıtları yenile","Refresh records")} onClick={()=>{reset();refresh()}}><RefreshCw size={16}/></button>
    </div>
    {filters&&<SearchTools owner={owner} value={criteria} change={filter}/>}
    {tab==='recent'&&prefs.recent.length>0&&<button className="text-button" onClick={()=>{
      try{setPrefs(update(owner,p=>{p.recent=[]}));reset()}catch{notifyError(ui("Geçmiş temizlenemedi.","Could not clear history."))}
    }}><History size={15}/>{ui("Görüntüleme geçmişini temizle","Clear viewing history")}</button>}
    {error||searchError?<p role="alert">{error||ui("Arama tamamlanamadı. Yeniden dene.","Search failed. Try again.")}</p>:invalid?<p role="alert">{ui("Tarih aralığını kontrol et.","Check date range.")}</p>:waiting?<p role="status">{ui("Kayıtlar aranıyor…","Searching records…")}</p>:!shown.length?
      <p className="lib-empty">{criteria.query||criteria.kind!=='all'||label||criteria.from||criteria.to?ui("Bu filtrelerle eşleşen kayıt yok.","No matches for these filters."):tab==='stars'?ui("Bir kaydı favorilere eklemek için yıldızı seç.","Select the star to add an item to favorites."):tab==='pins'?ui("Üstte tutmak istediğin kayıtları iğneyle sabitle.","Pin items to keep them at the top."):tab==='recent'?ui("Açtığın kayıtlar burada görünecek.","Items you open will appear here."):ui("Bu bölümde henüz kayıt yok.","No records here yet.")}</p>:
    <>
      <div className="lib-line lib-selection">
        <input type="checkbox" aria-label={ui("Bu sayfadakileri seç","Select this page")} checked={shown.every(r=>selected.includes(keyOf(r)))} onChange={e=>{show('');setSelected(e.target.checked?shown.map(keyOf):[])}}/>
        {!chosen.length?<small>{rows.length} {ui("kayıt · Toplu işlem için seç","records · Select for bulk actions")}</small>:<>
          <strong>{chosen.length} {ui("seçili","selected")}</strong>
          {live&&<>
            <button className="text-button" onClick={()=>show('tag')}><Tag size={15}/>{ui("Etiket","Tag")}</button>
            {target&&<button className="text-button" onClick={()=>show('move')}><ArrowRight size={15}/>{ui("Taşı","Move")}</button>}
            <button className="text-button" onClick={()=>void apply({type:'pin',value:!allPinned})}><Pin size={15}/>{allPinned?ui("Sabiti kaldır","Unpin"):ui("Sabitle","Pin")}</button>
            {chosen.length===1&&<button className="text-button" onClick={()=>show('link')}><Link2 size={15}/>{ui("Bağlantılar","Links")}</button>}
            {chosen.every(canArchive)&&<button className="text-button" onClick={()=>void apply({type:'life',value:'archived'})}><Archive size={15}/>{ui("Arşivle","Archive")}</button>}
          </>}
          {!live&&<button className="text-button" onClick={()=>void apply({type:'life',value:'active'})}><ArchiveRestore size={15}/>{ui("Geri yükle","Restore")}</button>}
          {tab!=='trashed'&&chosen.every(canTrash)&&<button className="text-button" onClick={()=>void apply({type:'life',value:'trashed'})}><Trash2 size={15}/>{ui("Çöpe taşı","Move to trash")}</button>}
          <button className="icon-button" aria-label={ui("Seçimi kaldır","Deselect")} onClick={()=>{show('');setSelected([])}}><X size={16}/></button>
        </>}
      </div>

      {chosen.some(r=>r.kind==='automation')&&<small>{ui("Çöpten geri yüklenen otomasyonlar kapalı kalır.","Restored automations stay off.")}</small>}
      {chosen.length>0&&live&&!chosen.every(canTrash)&&<small>{ui("Bu seçimdeki bazı kayıtlar için geri alınabilir silme yok. Silme işlemi kapalı.","Delete disabled. Some selected items cannot be restored after deletion.")}</small>}
      {chosen.length>0&&tool&&<div className="lib-editor">
        {tool==='tag'&&<form className="lib-line" onSubmit={e=>{e.preventDefault();if(value.trim())void apply({type:'tag',value:value.trim()})}}>
          <input aria-label={ui("Etiket adı","Tag name")} placeholder={ui("Etiket adı","Tag name")} maxLength={40} list="lib-tags" autoFocus value={value} onChange={e=>setValue(e.target.value)}/>
          <datalist id="lib-tags">{labels.map(t=><option key={t}>{t}</option>)}</datalist>
          <button className="secondary-button" disabled={!value.trim()}>{ui("Etiket ekle","Add tag")}</button>
          <button className="text-button" type="button" disabled={!value.trim()} onClick={()=>void apply({type:'untag',value:value.trim()})}>{ui("Etiketi kaldır","Remove tag")}</button>
        </form>}
        {tool==='move'&&<form className="lib-line" onSubmit={e=>{e.preventDefault();void apply({type:'move',value:value.trim()})}}>
          <strong>{target}</strong>
          {target==='Koleksiyon'?<>
            <input aria-label={ui("Koleksiyon adı","Collection name")} list="lib-collections" autoFocus value={value} placeholder={ui("Koleksiyonsuz","No collection")} maxLength={80} onChange={e=>setValue(e.target.value)}/>
            <datalist id="lib-collections">{[...new Set(index.filter(r=>r.kind==='note'&&r.collection).map(r=>r.collection))].map(c=><option key={c}>{c}</option>)}</datalist>
          </>:<select aria-label={target} value={value} onChange={e=>setValue(e.target.value)}>
            <option value="">{target==='Proje'?ui("Projesiz","No project"):ui("Ana klasör","Root folder")}</option>
            {index.filter(r=>r.kind===(target==='Proje'?'project':'folder')&&r.lifecycle==='active'&&!selected.includes(keyOf(r))).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}
          </select>}
          <button className="secondary-button">{ui("Buraya taşı","Move here")}</button>
        </form>}
        {tool==='link'&&<>
          <strong>{ui("Bağlı kayıtlar","Linked records")}</strong>
          {!attached?.size&&<small>{ui("Henüz bir bağlantı yok.","No links yet.")}</small>}
          {[...(attached??[])].map(k=>{
            const r=byKey.get(k);
            if(!r)return null;
            return <div key={k} className="lib-line">
              <button className="text-button" disabled={r.lifecycle!=='active'} onClick={()=>navigate(routeOf(r))}>{types[r.kind]} · {r.title}</button>
              {r.lifecycle==='active'?<button className="icon-button" aria-label={r.title+ui(" bağlantısını kaldır"," unlink")} onClick={()=>void link(r,true)}><Unlink size={15}/></button>:<small>{ui("Etkin değil","Inactive")}</small>}
            </div>
          })}
          <input type="search" placeholder={ui("Bağlamak için bir başlık ara","Search for a title to link")} aria-label={ui("Bağlanacak kaydı ara","Find record to link")} value={value} onChange={e=>setValue(e.target.value)}/>
          {options.map(r=><button key={keyOf(r)} className="text-button" onClick={()=>void link(r,false)}><Link2 size={15}/>{types[r.kind]} · {r.title}</button>)}
          {!options.length&&<small>{ui("Bağlanabilecek başka kayıt bulunamadı.","No other items to link.")}</small>}
        </>}
        <button className="text-button" onClick={()=>show('')}>{ui("Kapat","Close")}</button>
      </div>}
      <ul className="lib-rows">{shown.map(r=>{
        const k=keyOf(r),Icon=icons[r.kind]??File,star=stars.has(k),pin=pins.has(k);
        const parent=r.kind==='note'?r.collection:byKey.get('folder:'+r.collection)?.title;
        return <li key={k} data-selected={selected.includes(k)}>
          <input type="checkbox" aria-label={r.title+ui(" seç"," select")} checked={selected.includes(k)} onChange={e=>{show('');setSelected(e.target.checked?[...selected,k]:selected.filter(i=>i!==k))}}/>
          <Icon size={17}/>
          <div className="lib-name">
            <button disabled={!live} title={r.title} onClick={()=>navigate(routeOf(r))}>{r.title}</button>
            <small>{types[r.kind]}{parent&&' · '+parent}{r.date&&' · '+r.date.slice(0,10).split('-').reverse().join('.')}</small>
          </div>
          <div className="lib-tags">{tags(r).map(t=><button key={t} title={t} onClick={()=>{reset();setLabel(t)}}>#{t}</button>)}</div>
          {live?<div className="lib-icons">
            <button className="icon-button" title={ui("Bağlantılar","Links")} aria-label={r.title+ui(" bağlantıları"," links")} onClick={()=>{setSelected([k]);show('link');document.querySelector('.lib-selection')?.scrollIntoView({block:'center'})}}><Link2 size={16}/>{linked.get(k)?.size||''}</button>
            <button className="icon-button" aria-label={r.title+' sabitle'} aria-pressed={pin} title={pin?ui("Sabiti kaldır","Unpin"):ui("Sabitle","Pin")} onClick={()=>void apply({type:'pin',value:!pin},[r])}><Pin size={16} fill={pin?'currentColor':'none'}/></button>
            <button className="icon-button" aria-label={r.title+' favori'} aria-pressed={star} title={star?ui("Favorilerden kaldır","Remove from favorites"):ui("Favorilere ekle","Add to favorites")} onClick={()=>favorite(r)}><Star size={17} fill={star?'currentColor':'none'}/></button>
          </div>:<button className="text-button" onClick={()=>void apply({type:'life',value:'active'},[r])}><ArchiveRestore size={15}/>{ui("Geri yükle","Restore")}</button>}
        </li>
      })}</ul>
      {rows.length>size&&<div className="lib-line lib-pages">{current+1} / {Math.ceil(rows.length/size)}
        {[-1,1].map(d=><button key={d} className="text-button" disabled={current+d<0||(current+d)*size>=rows.length} onClick={()=>{reset();setPage(current+d);document.querySelector('.lib-bar')?.scrollIntoView({block:'center'})}}>{d===1?ui("Sonraki","Next"):ui("Önceki","Previous")}</button>)}
      </div>}
    </>}
    <details className="lib-help"><summary>{ui("Kayıtlarım nasıl düzenlenir?","How do I organize my records?")}</summary>
      <p>{ui("Notları koleksiyonlara, görevleri projelere, dosyaları klasörlere taşıyabilirsin. Aynı türü seçtiğinde taşıma açılır. Çöp kutusu kalıcı silme yapmaz.","Select one type to move notes to collections, tasks to projects or files to folders. Trash keeps items recoverable.")}</p>
      <p>{ui("Not, görev ve proje etiketleri, not sabitleri ve desteklenen görev ve proje bağlantıları kaydın parçasıdır. Diğer etiket, sabit ve bağlantılar ile favoriler, son görüntülenenler ve kayıtlı aramalar bu cihazda hesabına özel tutulur.","Note, task and project tags, note pins and supported task and project links stay with their records. Other tags, pins and links, favorites, recent items and saved searches stay local to your account.")}</p>
      <p>{ui("Aramalar metni, türü ve tarih aralığını kaydeder. Etiket ve görünüm seçimleri ayrı çalışır.","Searches save text, type and date range. Tags and views are separate.")}</p>
    </details>
    </fieldset>
  </section>
}
