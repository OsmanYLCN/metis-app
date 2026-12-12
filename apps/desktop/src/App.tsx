import {useLayout} from './dashboard/preferences';
import {SettingsView} from './dashboard/Settings';
import {QuickAdd,type QuickKind} from './search/QuickAdd';
import {loginSettings} from './identity/config';
import {useLayoutEffect,useSyncExternalStore,lazy,Suspense} from 'react';
import {ArrowLeft,ArrowRight,Settings,Plus,Search} from 'lucide-react';
import {DesktopRuntime} from './desktop/DesktopRuntime';
import { SyncRuntime } from './storage/SyncRuntime';
import { GlobalSearch } from './search/GlobalSearch';
import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowUpRight, Bell, CalendarDays, ChartNoAxesCombined,
  CheckCheck, Files, FolderKanban,
  House, RefreshCw, Sparkles, StickyNote,
  Sun, Target, Wallet, Workflow,
} from 'lucide-react';
import { checkHealth } from './api/health';
import { StorageCard } from './storage/StorageCard';
import { LoginScreen } from './identity/LoginScreen';
import { AccountCard } from './identity/AccountCard';
import { loginStore } from './identity/login';
import { WindowBar } from './desktop/WindowBar';
import { SyncIndicator } from './storage/SyncRuntime';
import { ProductOverview } from './dashboard/ProductOverview';


const AssistantView=lazy(()=>import('./assistant/AssistantView').then(m=>({default:m.AssistantView})));
const AutomationsView=lazy(()=>import('./automations/AutomationsView').then(m=>({default:m.AutomationsView})));
const FilesView=lazy(()=>import('./files/FilesView').then(m=>({default:m.FilesView})));
const CadenceView=lazy(()=>import('./cadence/CadenceView').then(m=>({default:m.CadenceView})));
const DataSafetyView=lazy(()=>import('./storage/DataSafetyView').then(m=>({default:m.DataSafetyView})));
const TasksView=lazy(()=>import('./tasks/TasksView').then(m=>({default:m.TasksView})));
const WorkspaceView=lazy(()=>import('./workspace/WorkspaceView').then(m=>({default:m.WorkspaceView})));
const CalendarView=lazy(()=>import('./calendar/CalendarView').then(m=>({default:m.CalendarView})));
const GoalsView=lazy(()=>import('./goals/GoalsView').then(m=>({default:m.GoalsView})));
const FinanceView=lazy(()=>import('./finance/FinanceView').then(m=>({default:m.FinanceView})));
const AnalyticsView=lazy(()=>import('./analytics/AnalyticsView').then(m=>({default:m.AnalyticsView})));
const NotificationsView=lazy(()=>import('./notifications/NotificationsView').then(m=>({default:m.NotificationsView})));

const modules = [
  { name: 'Dashboard', label: 'Genel bakış', icon: House },
  { name: 'Calendar', label: 'Takvim', icon: CalendarDays },
  { name: 'Tasks', label: 'Görevler', icon: CheckCheck },
  { name: 'Projects', label: 'Projeler', icon: FolderKanban },
  { name: 'Finance', label: 'Finans', icon: Wallet },
  { name: 'Notes', label: 'Notlar', icon: StickyNote },
  { name: 'Habits', label: 'Alışkanlıklar', icon: Activity },
  { name: 'Goals', label: 'Hedefler', icon: Target },
  { name: 'Files', label: 'Dosyalar', icon: Files },
  { name: 'Notifications', label: 'Bildirimler', icon: Bell },
  { name: 'Automations', label: 'Otomasyonlar', icon: Workflow },
  { name: 'Analytics', label: 'Analizler', icon: ChartNoAxesCombined },
  { name: 'Assistant', label: 'Asistan', icon: Sparkles },
  { name: 'Settings',label:'Ayarlar',icon:Settings },
];

type Theme = 'light' | 'dark' | 'system';

export function App() {
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  const [themeError,setThemeError]=useState(false);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    try { const saved = localStorage.getItem('metis-theme'); return saved === 'light' || saved === 'dark' ? saved : 'system'; } catch { return 'system'; }
  });
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('metis-theme', theme);setThemeError(false); } catch {setThemeError(true);} }, [theme]);
  useLayoutEffect(() => {
    loginStore.start();
    const clearSession = () => loginStore.suspend();
    window.addEventListener('online', loginStore.checkExpiry);
    window.addEventListener('focus', loginStore.checkExpiry);
    document.addEventListener('visibilitychange', loginStore.checkExpiry);
    window.addEventListener('pagehide', clearSession);
    return () => {
      window.removeEventListener('online', loginStore.checkExpiry);
      window.removeEventListener('focus', loginStore.checkExpiry);
      document.removeEventListener('visibilitychange', loginStore.checkExpiry);
      window.removeEventListener('pagehide', clearSession);
    };
  }, []);

  if (session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready') {
    return <><WindowBar/><DesktopRuntime navigate={() => {}}/><LoginScreen session={session}/></>;
  }
  return <Workspace key={session.userId} theme={theme} setTheme={setTheme} themeError={themeError}/>;
}

function Workspace({theme,setTheme,themeError}:{theme:Theme;setTheme:(v:Theme)=>void;themeError:boolean}) {
  const [remoteUpdate,setRemoteUpdate]=useState(false),[viewVersion,setViewVersion]=useState(0);
  const {layout,change,volatile}=useLayout(modules.map(m=>m.name));
  const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
  const owner=window.__TAURI__&&session.phase==='signedIn'&&session.expiresAt>Date.now()&&loginSettings.kind==='ready'
    ?{projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()}:null;
  const scope=owner?owner.projectRef+':'+owner.userId:'guest';
  const [history,setHistory]=useState(()=>({paths:[layout.start],pos:0}));
  const route=history.paths[history.pos];
  const [selected,mode,record,detail]=route.split(':');
  const dataPage=route==='Settings:data';
  useEffect(()=>{
    const handler=()=>{
      if(selected==='Settings')return;
      const editing=document.querySelector('[data-workspace-dirty="true"],[aria-busy="true"],dialog[open],main select:focus,main input:focus,main textarea:focus,main [contenteditable]:focus');
      if(editing || mode || !['Dashboard','Tasks','Analytics','Notifications'].includes(selected)){
        setRemoteUpdate(true);
        return;
      }
      setRemoteUpdate(false);
      setViewVersion(v=>v+1);
    };
    window.addEventListener('metis-workspace-updated',handler);
    return()=>window.removeEventListener('metis-workspace-updated',handler);
  },[selected,mode]);
  const taskIntent=selected==='Tasks'?route.split(':').slice(1).join(':'):'';
  const entryIntent=mode==='new'?'new':mode==='record'&&/^[a-f0-9]{32}$/.test(record??'')?record:'';
  const financeMonth=selected==='Finance'&&mode==='month'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(record??'')?record:'';
  const [searchOpen,setSearchOpen]=useState(false);
  const [quick,setQuick]=useState<QuickKind|null>(null);
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.repeat||quick)return;
      if(!searchOpen&&document.querySelector('dialog[open]'))return;
      const key=e.key.toLowerCase();
      if((e.ctrlKey||e.metaKey)&&key==='k'){e.preventDefault();setSearchOpen(v=>!v);return}
      if(searchOpen)return;
      if((e.ctrlKey||e.metaKey)&&e.shiftKey&&key==='a'){e.preventDefault();setQuick('task')}
      if((e.ctrlKey||e.metaKey)&&key==='b'&&!(e.target instanceof HTMLElement&&e.target.closest('input,textarea,[contenteditable]'))){e.preventDefault();toggleSidebar()}
      if(e.altKey&&(key==='arrowleft'||key==='arrowright')){e.preventDefault();step(key==='arrowleft'?-1:1)}
    }
    window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
  });
  const [accountOpen, setAccountOpen] = useState(false);
  const [collapsed,setCollapsed]=useState(()=>{
    try{return localStorage.getItem('metis-sidebar')==='compact'||matchMedia('(max-width:850px)').matches}catch{return false}
  });
  function toggleSidebar(){
    try{localStorage.setItem('metis-sidebar',collapsed?'wide':'compact')}catch{/* Keep the change for this session. */}
    setCollapsed(!collapsed);
  }
  const [connection, setConnection] = useState<'checking' | 'online' | 'offline'>('checking');

  const request = useRef<AbortController | null>(null);
  const pageTitle = useRef<HTMLHeadingElement>(null);
  const current = modules.find((module) => module.name === selected)!;

  useEffect(()=>{const handler=(event:Event)=>{const d=(event as CustomEvent).detail;if(!d||typeof d.id!=='string'||!/^[a-f0-9]{32}$/.test(d.id))return;const target:Record<string,string>={task:'Tasks:record:',project:'Projects:record:',note:'Notes:record:',goal:'Goals:record:',practice:'Habits:record:',event:'Calendar:record:',finance:'Finance:record:'};if(target[d.kind])navigate(target[d.kind]+d.id)};window.addEventListener('metis-open-record',handler);return()=>window.removeEventListener('metis-open-record',handler)});
  async function refresh() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setConnection('checking');
    try {
      await checkHealth(controller.signal);
      if (!controller.signal.aborted) setConnection('online');
    } catch {
      if (!controller.signal.aborted) setConnection('offline');
    }
  }

  useEffect(() => {
    const update=()=>void refresh();
    update();
    window.addEventListener('online',update);
    window.addEventListener('offline',update);
    return () => {
      request.current?.abort();
      window.removeEventListener('online',update);
      window.removeEventListener('offline',update);
    };
  }, []);
  useEffect(() => { document.title = `${current.label} · Metis`; }, [current.label]);
  function navigate(destination:string,backTo?:number) {
    if(destination==='Data')destination='Settings:data';
    if(!modules.some(m=>m.name===destination.split(':')[0]))return;
    if(document.querySelector('.quick-add form[aria-busy="true"]'))return;
    const dirtyQuick=document.querySelector('.quick-add [data-workspace-dirty="true"]');
    const leavingEditor=destination!==route&&document.querySelector('main [data-workspace-dirty="true"]');
    if((dirtyQuick||leavingEditor)&&!window.confirm('Kaydedilmemiş değişiklikler var. Değişiklikler silinsin mi?'))return;
    if(backTo!==undefined)setHistory({...history,pos:backTo});
    else if(destination!==route){
      const paths=[...history.paths.slice(0,history.pos+1),destination].slice(-60);
      setHistory({paths,pos:paths.length-1});
    }
    if(destination!==route)setRemoteUpdate(false);
    setSearchOpen(false);setQuick(null);
    if(matchMedia('(max-width:850px)').matches)setCollapsed(true);
    setAccountOpen(destination==='Dashboard:account');
    requestAnimationFrame(()=>{
      if(destination==='Dashboard:account')document.querySelector('.dashboard-account')?.scrollIntoView({block:'start'});
      else pageTitle.current?.focus();
    });
  }
  function step(delta:number){
    const pos=history.pos+delta;
    if(history.paths[pos])navigate(history.paths[pos],pos);
  }
  function saved(){
    if(selected!=='Dashboard'||document.querySelector('main [data-workspace-dirty="true"]'))setRemoteUpdate(true);
    else setViewVersion(v=>v+1);
  }

  const status = { checking: 'Kontrol ediliyor', online: 'Yerel API bağlı', offline: 'Yerel API kapalı' }[connection];

  return (
    <div className="app-shell" data-collapsed={collapsed} data-density={layout.compact?"compact":"regular"}>
      <WindowBar collapsed={collapsed} toggle={toggleSidebar}/>
      <SyncRuntime/><DesktopRuntime navigate={navigate}/>
      {searchOpen&&<GlobalSearch key={scope} owner={owner} modules={modules} onClose={()=>setSearchOpen(false)} navigate={navigate} quick={kind=>{setSearchOpen(false);setQuick(kind)}}/>}
      {quick&&<QuickAdd key={scope} owner={owner} initial={quick} onClose={()=>setQuick(null)} navigate={navigate} saved={saved}/>}
      <a className="skip-link" href="#main">İçeriğe geç</a>
      <aside className="sidebar" id="primary-sidebar" aria-label="Ana gezinme">
        <div className="brand">Metis</div>
        <nav>{modules.map(({ name, label, icon: Icon }) => (
          <button key={name} aria-label={label} title={collapsed?label:undefined} className={`nav-item ${selected === name ? 'active' : ''}`} aria-current={selected === name ? 'page' : undefined} onClick={() => navigate(name)}>
            <Icon size={18} /><span>{label}</span>
          </button>
        ))}</nav>
        {owner&&<SyncIndicator owner={owner} open={()=>navigate('Settings:data')}/>}
      </aside>

      <div className="main-layout">
        <header className="topbar">
          <div className="breadcrumb"><button className="icon-button" aria-label="Geri" disabled={!history.pos} onClick={()=>step(-1)}><ArrowLeft size={16}/></button><button className="icon-button" aria-label="İleri" disabled={history.pos===history.paths.length-1} onClick={()=>step(1)}><ArrowRight size={16}/></button><strong>{dataPage?<><button className="text-button" onClick={()=>navigate('Settings')}>Ayarlar</button> / Veri ve yedekler</>:current.label}</strong></div>
          <div className="topbar-actions"><button className="secondary-button" aria-label="Ara ve komut çalıştır" onClick={()=>setSearchOpen(true)}><Search size={15}/><span>Ara</span><kbd>Ctrl K</kbd></button><button className="primary-button" aria-label="Hızlı ekle" onClick={()=>setQuick('task')}><Plus size={16}/><span>Hızlı ekle</span></button><label className="theme-control"><Sun size={15} /><span className="sr-only">Görünüm</span><select aria-label="Görünüm" value={theme} onChange={(event) => setTheme(event.target.value as typeof theme)}><option value="system">Sistem</option><option value="light">Açık</option><option value="dark">Koyu</option></select></label></div>
        </header>

        <main id="main" tabIndex={-1} key={viewVersion}>
          {(volatile||themeError)&&<p role="alert">Tercihler bu oturumda geçerli. Cihaza kaydedilemedi.</p>}
          {remoteUpdate&&<p role="status">Çalışma alanı değişti. Açık düzenlemeni kaydettikten sonra <button className="text-button" onClick={()=>{if(document.querySelector('[data-workspace-dirty="true"]'))return;setRemoteUpdate(false);setViewVersion(v=>v+1);}}>görünümü yenile</button>.</p>}
          <div className="page-heading"><div><div className="eyebrow">{new Date().toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long'})}</div><h1 ref={pageTitle} tabIndex={-1}>{dataPage?'Veri ve yedekler':selected === 'Dashboard' ? 'Genel bakış' : current.label}</h1><p>{dataPage?'Yedeklerini yönet ve eşitleme durumunu kontrol et.':selected === 'Dashboard' ? 'Bugünkü planların ve yaklaşan işler.' : selected === 'Settings' ? 'Görünümü, açılış sayfanı ve kartlarını düzenle.' : selected === 'Tasks' ? 'Küçük adımlar, sana ait bir düzen.' : selected === 'Calendar' ? 'Zamanını ve yaklaşan işlerini tek bakışta gör.' : selected === 'Habits' ? 'Alışkanlıkların, rutinlerin ve tekrar eden işlerin.' : selected === 'Goals' ? 'Yönünü belirle, ilerlemeni görünür kıl.' : selected === 'Notes' ? 'Düşüncelerini sakla, aradığını kolayca bul.' : selected === 'Projects' ? 'Fikirlerini projeye dönüştür, ilerlemeyi görünür kıl.' : selected === 'Finance' ? 'Gelir, gider ve bütçeni tek yerde izle.' : selected === 'Assistant' ? 'Bağlamı sen seç, birlikte düşünelim.' : selected === 'Automations' ? 'Tekrarlayan küçük işleri düzenli akışlara dönüştür.' : selected === 'Files' ? 'Dosyalarını ve not eklerini bir arada tut.' : selected === 'Analytics' ? 'Kayıtlarının sana gösterdiği resmi gör.' : selected === 'Notifications' ? 'Yaklaşan planlarını ve hatırlatmalarını takip et.' : 'Bu alan ürün planında yer alıyor; henüz geliştirilmedi.'}</p></div></div>

          <Suspense fallback={<p role="status">Sayfa açılıyor…</p>}>
          {dataPage ? <DataSafetyView onAccount={()=>navigate('Dashboard:account')}/> : selected === 'Settings' ? <SettingsView layout={layout} change={change} theme={theme} setTheme={setTheme} modules={modules} navigate={navigate}/> : selected === 'Dashboard' ? <>
            <div className="dashboard-actions" aria-label="Hızlı oluştur"><button className="primary-button" onClick={()=>navigate('Tasks:new')}><CheckCheck size={17}/> Görev ekle</button><button className="secondary-button" onClick={()=>navigate('Notes:new')}><StickyNote size={17}/> Not yaz</button><button className="secondary-button" onClick={()=>navigate('Projects:new')}><FolderKanban size={17}/> Proje oluştur</button><button className="secondary-button" onClick={()=>navigate('Calendar')}><CalendarDays size={17}/> Takvimi aç</button></div>
            <ProductOverview navigate={navigate} layout={layout} change={change}/>
            <details className="dashboard-account" open={accountOpen} onToggle={event=>setAccountOpen(event.currentTarget.open)}><summary>Hesap ve bağlantı · {status}</summary>
            <section className="status-grid" aria-label="Temel durumları"><article className="status-card"><span className="card-icon mint"><Activity size={19} /></span><span className="card-caption">Bağlantı</span><h3 aria-live="polite">{status}</h3><p>Yalnızca API sürecinin sağlık kontrolü.</p><button className="text-button" onClick={() => void refresh()} disabled={connection === 'checking'}><RefreshCw size={14} className={connection === 'checking' ? 'spin' : ''} /> Yeniden kontrol et</button></article><StorageCard /><AccountCard /></section>

            </details>
          </> : selected === 'Assistant' ? <AssistantView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Dashboard:account')} navigate={navigate}/> : selected === 'Tasks' ? <TasksView key={taskIntent} intent={taskIntent} onList={()=>navigate('Tasks')} onAccount={() => navigate('Dashboard:account')} /> : selected === 'Calendar' ? <CalendarView key={entryIntent} initialId={entryIntent} onAccount={() => navigate('Dashboard:account')} onTasks={(intent='') => navigate(intent?`Tasks:${intent}`:'Tasks')} /> : selected === 'Habits' ? <CadenceView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Dashboard:account')}/> : selected === 'Goals' ? <GoalsView key={entryIntent} initialId={entryIntent} onAccount={() => navigate('Dashboard:account')} /> : selected === 'Finance' ? <FinanceView key={`${financeMonth}:${entryIntent}`} initialMonth={financeMonth} initialId={entryIntent} onAccount={() => navigate('Dashboard:account')} /> : selected === 'Automations' ? <AutomationsView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Dashboard:account')} navigate={navigate}/> : selected === 'Files' ? <FilesView key={entryIntent} initialId={entryIntent} initialKind={detail==='folder'?'folder':'file'} onAccount={()=>navigate('Dashboard:account')} onOpenNote={id=>navigate('Notes:record:'+id)}/> : selected === 'Analytics' ? <AnalyticsView defaultMonths={layout.months} onAccount={() => navigate('Dashboard:account')} navigate={navigate} /> : selected === 'Notifications' ? <NotificationsView onAccount={() => navigate('Dashboard:account')} navigate={navigate} /> : selected === 'Notes' || selected === 'Projects' ? <WorkspaceView key={`${selected}:${entryIntent}`} startNew={entryIntent==='new'} initialId={entryIntent==='new'?'':entryIntent} kind={selected === 'Notes' ? 'note' : 'project'} onAccount={() => navigate('Dashboard:account')} onTasks={(projectId) => navigate(`Tasks:project:${projectId}`)} onOpenTask={id=>navigate(`Tasks:record:${id}`)} /> : <section className="empty-state"><span className="empty-icon"><current.icon size={32} strokeWidth={1.4} /></span><span className="small-tag">Planlandı</span><h2>{current.label} için yerimiz hazır.</h2><p>Bu bölüm şu an yalnızca gezinme iskeletidir.<br />Gerçek kayıtlar ve işlemler, ilgili geliştirme diliminde eklenecek.</p><button className="primary-button" onClick={() => navigate('Dashboard')}>Genel bakışa dön <ArrowUpRight size={17} /></button></section>}

          </Suspense>
        </main>
      </div>
    </div>
  );
}
