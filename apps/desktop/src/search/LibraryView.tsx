import {useEffect,useMemo,useRef,useState} from 'react';
import {Archive,ArchiveRestore,ArrowRight,CalendarDays,CheckCheck,File,Folder,FolderKanban,History,Link2,
  ListFilter,Pin,RefreshCw,Search,Star,StickyNote,Tag,Target,Trash2,Unlink,Wallet,X} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {isQuickKind,type Layout} from '../dashboard/preferences';
import {confirmAction,notify,notifyError} from '../ui/Interactions';
import {SearchTools} from './SearchTools';
import {canArchive,canTrash,connectRecords,destination,modify,type Edit} from './operations';
import {connections,empty,fileKey,keyOf,preferences,readLists,routeOf,routes,types,update,type Criteria,type Row} from './library';

const tabs={all:'Tümü',stars:'Favoriler',pins:'Sabitler',recent:'Son görüntülenenler',archived:'Arşiv',trashed:'Çöp kutusu'};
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
      }catch{if(active)setError('Kayıtlar okunamadı. Yeniden dene.')}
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
        if(add&&layout.favorites.length>=12){notifyError('Genel bakışta 12 favori var. Önce birini kaldır.');return}
        change({...layout,favorites:add?[...layout.favorites,{kind:r.kind,id:r.id}]:layout.favorites.filter(f=>keyOf(f)!==key)});
      }else if(r.kind==='file'){
        const k=fileKey(owner),list=readLists(k);
        list.favorites=add?[r.id,...list.favorites]:list.favorites.filter(id=>id!==r.id);
        localStorage.setItem(k,JSON.stringify(list));setFiles(list.favorites);
      }else setPrefs(update(owner,p=>{p.stars=add?[key,...p.stars]:p.stars.filter(k=>k!==key)}));
      setSelected(a=>a.filter(k=>k!==key));show('');
    }catch{notifyError('Favoriler kaydedilemedi.')}
  }
  async function apply(edit:Edit,items=chosen){
    if(!items.length||busy)return;
    if(edit.type==='life'&&edit.value==='trashed'&&!await confirmAction(items.length+' kayıt çöp kutusuna taşınsın mı? Daha sonra geri yükleyebilirsin.','Çöpe taşı'))return;
    if(!alive.current)return;
    setBusy(true);
    const failed:string[]=[];
    for(const r of items){
      if(!alive.current)return;
      try{await modify(owner,r,edit)}catch{failed.push(keyOf(r))}
    }
    if(!alive.current)return;
    setBusy(false);show('');setSelected(failed);
    if(failed.length)notifyError((items.length-failed.length)+' kayıt güncellendi. '+failed.length+' kayıt değişmiş veya işlem engellenmiş olabilir. Seçili kayıtları kontrol et.');
    else {notify(items.length+' kayıt güncellendi.');if(edit.type==='untag'&&label===edit.value)setLabel('')}
    refresh();
  }
  async function link(other:Row,remove:boolean){
    if(busy||!first)return;
    setBusy(true);
    try{await connectRecords(owner,first,other,remove);notify(remove?'Bağlantı kaldırıldı.':'Kayıtlar bağlandı.');setValue('')}
    catch{notifyError('Bağlantı değiştirilemedi. Kayıtları kontrol et.')}
    finally{setBusy(false);refresh()}
  }
  const normalized=value.trim().toLocaleLowerCase('tr-TR');
  const options=tool==='link'&&first?index.filter(r=>r.lifecycle==='active'&&keyOf(r)!==keyOf(first)&&!attached?.has(keyOf(r))&&r.title.toLocaleLowerCase('tr-TR').includes(normalized)).slice(0,10):[];
  const allPinned=chosen.every(r=>pins.has(keyOf(r)));
  return <section className="library" aria-label="Kayıtları düzenle" aria-busy={busy}>
    <fieldset disabled={busy}>
    <nav className="pref-tabs section-tabs" aria-label="Kayıt görünümleri">{(Object.keys(tabs) as (keyof typeof tabs)[]).map(t=>
      <button key={t} aria-current={tab===t?'page':undefined} onClick={()=>{setTab(t);reset()}}>{tabs[t]}</button>)}</nav>
    <div className="lib-line lib-bar">
      <label><Search size={17}/><input aria-label="Kayıtlarda ara" type="search" maxLength={100} placeholder="Kayıtlarda ara" value={criteria.query} onChange={e=>{reset();setCriteria({...criteria,query:e.target.value})}}/></label>
      <select aria-label="Kayıt türü" value={criteria.kind} onChange={e=>{reset();setCriteria({...criteria,kind:e.target.value})}}>
        <option value="all">Tüm türler</option>{Object.entries(types).map(([k,t])=><option key={k} value={k}>{t}</option>)}
      </select>
      <select aria-label="Etikete göre filtrele" value={label} onChange={e=>{reset();setLabel(e.target.value)}}>
        <option value="">Tüm etiketler</option>{[...new Set([...labels,...(label?[label]:[])])].map(t=><option key={t}>{t}</option>)}
      </select>
      <button className="text-button" aria-expanded={filters} onClick={()=>setFilters(!filters)}><ListFilter size={16}/>{criteria.from||criteria.to?'Tarih seçili':'Filtreler'}</button>
      <button className="icon-button" aria-label="Kayıtları yenile" onClick={()=>{reset();refresh()}}><RefreshCw size={16}/></button>
    </div>
    {filters&&<SearchTools owner={owner} value={criteria} change={filter}/>}
    {tab==='recent'&&prefs.recent.length>0&&<button className="text-button" onClick={()=>{
      try{setPrefs(update(owner,p=>{p.recent=[]}));reset()}catch{notifyError('Geçmiş temizlenemedi.')}
    }}><History size={15}/>Görüntüleme geçmişini temizle</button>}
    {error||searchError?<p role="alert">{error||'Arama tamamlanamadı. Yeniden dene.'}</p>:invalid?<p role="alert">Tarih aralığını kontrol et.</p>:waiting?<p role="status">Kayıtlar aranıyor…</p>:!shown.length?
      <p className="lib-empty">{criteria.query||criteria.kind!=='all'||label||criteria.from||criteria.to?'Bu filtrelerle eşleşen kayıt yok.':tab==='stars'?'Bir kaydı favorilere eklemek için yıldızı seç.':tab==='pins'?'Üstte tutmak istediğin kayıtları iğneyle sabitle.':tab==='recent'?'Açtığın kayıtlar burada görünecek.':'Bu bölümde henüz kayıt yok.'}</p>:
    <>
      <div className="lib-line lib-selection">
        <input type="checkbox" aria-label="Bu sayfadakileri seç" checked={shown.every(r=>selected.includes(keyOf(r)))} onChange={e=>{show('');setSelected(e.target.checked?shown.map(keyOf):[])}}/>
        {!chosen.length?<small>{rows.length} kayıt · Toplu işlem için seç</small>:<>
          <strong>{chosen.length} seçili</strong>
          {live&&<>
            <button className="text-button" onClick={()=>show('tag')}><Tag size={15}/>Etiket</button>
            {target&&<button className="text-button" onClick={()=>show('move')}><ArrowRight size={15}/>Taşı</button>}
            <button className="text-button" onClick={()=>void apply({type:'pin',value:!allPinned})}><Pin size={15}/>{allPinned?'Sabiti kaldır':'Sabitle'}</button>
            {chosen.length===1&&<button className="text-button" onClick={()=>show('link')}><Link2 size={15}/>Bağlantılar</button>}
            {chosen.every(canArchive)&&<button className="text-button" onClick={()=>void apply({type:'life',value:'archived'})}><Archive size={15}/>Arşivle</button>}
          </>}
          {!live&&<button className="text-button" onClick={()=>void apply({type:'life',value:'active'})}><ArchiveRestore size={15}/>Geri yükle</button>}
          {tab!=='trashed'&&chosen.every(canTrash)&&<button className="text-button" onClick={()=>void apply({type:'life',value:'trashed'})}><Trash2 size={15}/>Çöpe taşı</button>}
          <button className="icon-button" aria-label="Seçimi kaldır" onClick={()=>{show('');setSelected([])}}><X size={16}/></button>
        </>}
      </div>

      {chosen.some(r=>r.kind==='automation')&&<small>Çöpten geri yüklenen otomasyonlar kapalı kalır.</small>}
      {chosen.length>0&&live&&!chosen.every(canTrash)&&<small>Bu seçimdeki bazı kayıtlar için geri alınabilir silme yok. Silme işlemi kapalı.</small>}
      {chosen.length>0&&tool&&<div className="lib-editor">
        {tool==='tag'&&<form className="lib-line" onSubmit={e=>{e.preventDefault();if(value.trim())void apply({type:'tag',value:value.trim()})}}>
          <input aria-label="Etiket adı" placeholder="Etiket adı" maxLength={40} list="lib-tags" autoFocus value={value} onChange={e=>setValue(e.target.value)}/>
          <datalist id="lib-tags">{labels.map(t=><option key={t}>{t}</option>)}</datalist>
          <button className="secondary-button" disabled={!value.trim()}>Etiket ekle</button>
          <button className="text-button" type="button" disabled={!value.trim()} onClick={()=>void apply({type:'untag',value:value.trim()})}>Etiketi kaldır</button>
        </form>}
        {tool==='move'&&<form className="lib-line" onSubmit={e=>{e.preventDefault();void apply({type:'move',value:value.trim()})}}>
          <strong>{target}</strong>
          {target==='Koleksiyon'?<>
            <input aria-label="Koleksiyon adı" list="lib-collections" autoFocus value={value} placeholder="Koleksiyonsuz" maxLength={80} onChange={e=>setValue(e.target.value)}/>
            <datalist id="lib-collections">{[...new Set(index.filter(r=>r.kind==='note'&&r.collection).map(r=>r.collection))].map(c=><option key={c}>{c}</option>)}</datalist>
          </>:<select aria-label={target} value={value} onChange={e=>setValue(e.target.value)}>
            <option value="">{target==='Proje'?'Projesiz':'Ana klasör'}</option>
            {index.filter(r=>r.kind===(target==='Proje'?'project':'folder')&&r.lifecycle==='active'&&!selected.includes(keyOf(r))).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}
          </select>}
          <button className="secondary-button">Buraya taşı</button>
        </form>}
        {tool==='link'&&<>
          <strong>Bağlı kayıtlar</strong>
          {!attached?.size&&<small>Henüz bir bağlantı yok.</small>}
          {[...(attached??[])].map(k=>{
            const r=byKey.get(k);
            if(!r)return null;
            return <div key={k} className="lib-line">
              <button className="text-button" disabled={r.lifecycle!=='active'} onClick={()=>navigate(routeOf(r))}>{types[r.kind]} · {r.title}</button>
              {r.lifecycle==='active'?<button className="icon-button" aria-label={r.title+' bağlantısını kaldır'} onClick={()=>void link(r,true)}><Unlink size={15}/></button>:<small>Etkin değil</small>}
            </div>
          })}
          <input type="search" placeholder="Bağlamak için bir başlık ara" aria-label="Bağlanacak kaydı ara" value={value} onChange={e=>setValue(e.target.value)}/>
          {options.map(r=><button key={keyOf(r)} className="text-button" onClick={()=>void link(r,false)}><Link2 size={15}/>{types[r.kind]} · {r.title}</button>)}
          {!options.length&&<small>Bağlanabilecek başka kayıt bulunamadı.</small>}
        </>}
        <button className="text-button" onClick={()=>show('')}>Kapat</button>
      </div>}
      <ul className="lib-rows">{shown.map(r=>{
        const k=keyOf(r),Icon=icons[r.kind]??File,star=stars.has(k),pin=pins.has(k);
        const parent=r.kind==='note'?r.collection:byKey.get('folder:'+r.collection)?.title;
        return <li key={k} data-selected={selected.includes(k)}>
          <input type="checkbox" aria-label={r.title+' seç'} checked={selected.includes(k)} onChange={e=>{show('');setSelected(e.target.checked?[...selected,k]:selected.filter(i=>i!==k))}}/>
          <Icon size={17}/>
          <div className="lib-name">
            <button disabled={!live} title={r.title} onClick={()=>navigate(routeOf(r))}>{r.title}</button>
            <small>{types[r.kind]}{parent&&' · '+parent}{r.date&&' · '+r.date.slice(0,10).split('-').reverse().join('.')}</small>
          </div>
          <div className="lib-tags">{tags(r).map(t=><button key={t} title={t} onClick={()=>{reset();setLabel(t)}}>#{t}</button>)}</div>
          {live?<div className="lib-icons">
            <button className="icon-button" title="Bağlantılar" aria-label={r.title+' bağlantıları'} onClick={()=>{setSelected([k]);show('link');document.querySelector('.lib-selection')?.scrollIntoView({block:'center'})}}><Link2 size={16}/>{linked.get(k)?.size||''}</button>
            <button className="icon-button" aria-label={r.title+' sabitle'} aria-pressed={pin} title={pin?'Sabiti kaldır':'Sabitle'} onClick={()=>void apply({type:'pin',value:!pin},[r])}><Pin size={16} fill={pin?'currentColor':'none'}/></button>
            <button className="icon-button" aria-label={r.title+' favori'} aria-pressed={star} title={star?'Favorilerden kaldır':'Favorilere ekle'} onClick={()=>favorite(r)}><Star size={17} fill={star?'currentColor':'none'}/></button>
          </div>:<button className="text-button" onClick={()=>void apply({type:'life',value:'active'},[r])}><ArchiveRestore size={15}/>Geri yükle</button>}
        </li>
      })}</ul>
      {rows.length>size&&<div className="lib-line lib-pages">{current+1} / {Math.ceil(rows.length/size)}
        {[-1,1].map(d=><button key={d} className="text-button" disabled={current+d<0||(current+d)*size>=rows.length} onClick={()=>{reset();setPage(current+d);document.querySelector('.lib-bar')?.scrollIntoView({block:'center'})}}>{d===1?'Sonraki':'Önceki'}</button>)}
      </div>}
    </>}
    <details className="lib-help"><summary>Kayıtlarım nasıl düzenlenir?</summary>
      <p>Notları koleksiyonlara, görevleri projelere, dosyaları klasörlere taşıyabilirsin. Aynı türü seçtiğinde taşıma açılır. Çöp kutusu kalıcı silme yapmaz.</p>
      <p>Not, görev ve proje etiketleri, not sabitleri ve desteklenen görev ve proje bağlantıları kaydın parçasıdır. Diğer etiket, sabit ve bağlantılar ile favoriler, son görüntülenenler ve kayıtlı aramalar bu cihazda hesabına özel tutulur.</p>
      <p>Aramalar metni, türü ve tarih aralığını kaydeder. Etiket ve görünüm seçimleri ayrı çalışır.</p>
    </details>
    </fieldset>
  </section>
}
