import {useLayout} from './dashboard/preferences';
import {SettingsView} from './dashboard/Settings';
import {QuickAdd,type QuickKind} from './search/QuickAdd';
import {loginSettings} from './identity/config';
import {useSyncExternalStore,lazy,Suspense} from 'react';
import {ArrowLeft,ArrowRight,Settings,Plus,Search} from 'lucide-react';
import {DesktopRuntime} from './desktop/DesktopRuntime';
import { SyncRuntime } from './storage/SyncRuntime';
import { GlobalSearch } from './search/GlobalSearch';
import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowUpRight, Bell, CalendarDays, ChartNoAxesCombined,
  CheckCheck, Database, Files, FolderKanban,
  House, Layers3, Menu, RefreshCw, Sparkles, StickyNote,
  Sun, Target, Wallet, Workflow, X,
} from 'lucide-react';
import { checkHealth } from './api/health';
import { StorageCard } from './storage/StorageCard';
import { AccountCard } from './identity/AccountCard';
import { loginStore } from './identity/login';
import { CentralReadCard } from './tasks/CentralReadCard';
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
  { name: 'Data', label: 'Veri ve eşitleme', icon: Database },
  { name: 'Assistant', label: 'Asistan', icon: Sparkles },
  { name: 'Settings',label:'Ayarlar',icon:Settings },
];

export function App() {
  const [remoteUpdate,setRemoteUpdate]=useState(false),[viewVersion,setViewVersion]=useState(0);
  useEffect(()=>{const handler=()=>setRemoteUpdate(true);window.addEventListener('metis-workspace-updated',handler);return()=>window.removeEventListener('metis-workspace-updated',handler);},[]);
  const {layout,change,volatile}=useLayout(modules.map(m=>m.name));
  const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
  const owner=window.__TAURI__&&session.phase==='signedIn'&&session.expiresAt>Date.now()&&loginSettings.kind==='ready'
    ?{projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()}:null;
  const scope=owner?owner.projectRef+':'+owner.userId:'guest';
  const [history,setHistory]=useState(()=>({paths:[layout.start],pos:0}));
  const route=history.paths[history.pos];
  const [selected,mode,record,detail]=route.split(':');
  const taskIntent=selected==='Tasks'?route.split(':').slice(1).join(':'):'';
  const entryIntent=mode==='new'?'new':mode==='record'&&/^[a-f0-9]{32}$/.test(record??'')?record:'';
  const financeMonth=selected==='Finance'&&mode==='month'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(record??'')?record:'';
  const [searchOpen,setSearchOpen]=useState(false);
  const [quick,setQuick]=useState<QuickKind|null>(null);
  const [themeError,setThemeError]=useState(false);
  const previousScope=useRef(scope);
  useEffect(()=>{
    if(scope===previousScope.current)return;
    previousScope.current=scope;
    setQuick(null);setSearchOpen(false);setRemoteUpdate(false);
    setHistory({paths:[selected],pos:0});
  },[scope,selected]);
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.repeat||quick)return;
      if(!searchOpen&&document.querySelector('dialog[open]'))return;
      const key=e.key.toLowerCase();
      if((e.ctrlKey||e.metaKey)&&key==='k'){e.preventDefault();setSearchOpen(v=>!v);return}
      if(searchOpen)return;
      if((e.ctrlKey||e.metaKey)&&e.shiftKey&&key==='a'){e.preventDefault();setQuick('task')}
      if(e.altKey&&(key==='arrowleft'||key==='arrowright')){e.preventDefault();step(key==='arrowleft'?-1:1)}
    }
    window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
  });
  const [accountOpen, setAccountOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    try { const saved = localStorage.getItem('metis-theme'); return saved === 'light' || saved === 'dark' ? saved : 'system'; } catch { return 'system'; }
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [connection, setConnection] = useState<'checking' | 'online' | 'offline'>('checking');
  const [lastChecked, setLastChecked] = useState<string | null>(null);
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
    } finally {
      if (!controller.signal.aborted) setLastChecked(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
    }
  }

  useEffect(() => { void refresh(); return () => request.current?.abort(); }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('metis-theme', theme);setThemeError(false); } catch {setThemeError(true);} }, [theme]);
  useEffect(() => { document.title = `${current.label} · Metis`; }, [current.label]);
  useEffect(() => {
    loginStore.start();
    const clearSession = () => loginStore.suspend();
    window.addEventListener('focus', loginStore.checkExpiry);
    document.addEventListener('visibilitychange', loginStore.checkExpiry);
    window.addEventListener('pagehide', clearSession);
    return () => {
      window.removeEventListener('focus', loginStore.checkExpiry);
      document.removeEventListener('visibilitychange', loginStore.checkExpiry);
      window.removeEventListener('pagehide', clearSession);
    };
  }, []);

  function navigate(destination:string,backTo?:number) {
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
    setSearchOpen(false);setQuick(null);setMenuOpen(false);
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
    <div className="app-shell" data-density={layout.compact?"compact":"regular"}>
      <SyncRuntime/><DesktopRuntime navigate={navigate}/>
      {searchOpen&&<GlobalSearch key={scope} owner={owner} modules={modules} onClose={()=>setSearchOpen(false)} navigate={navigate} quick={kind=>{setSearchOpen(false);setQuick(kind)}}/>}
      {quick&&<QuickAdd key={scope} owner={owner} initial={quick} onClose={()=>setQuick(null)} navigate={navigate} saved={saved}/>}
      <a className="skip-link" href="#main">İçeriğe geç</a>
      <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} aria-label="Ana gezinme">
        <div className="brand"><span className="brand-symbol"><Layers3 size={21} /></span><span>Metis<small>Kişisel çalışma alanın</small></span>
          <button className="icon-button mobile-only" aria-label="Menüyü kapat" onClick={() => setMenuOpen(false)}><X size={18} /></button>
        </div>
        <div className="workspace"><div className="workspace-avatar">M</div><div><strong>Kişisel alan</strong><span>{owner?'Oturum açık':'Oturum kapalı'}</span></div><span className="workspace-dot" /></div>
        <div className="nav-heading">ÇALIŞMA ALANI</div>
        <nav>{modules.map(({ name, label, icon: Icon }) => (
          <button key={name} className={`nav-item ${selected === name ? 'active' : ''}`} aria-current={selected === name ? 'page' : undefined} onClick={() => navigate(name)}>
            <Icon size={18} /><span>{label}</span>
          </button>
        ))}</nav>
        <div className="sidebar-bottom"><div className="build-label">Metis · Masaüstü <span>v0.61.0</span></div></div>
      </aside>

      <div className="main-layout">
        <header className="topbar">
          <div className="breadcrumb"><button className="icon-button mobile-only" aria-label="Menüyü aç" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={20} /></button><button className="icon-button" aria-label="Geri" disabled={!history.pos} onClick={()=>step(-1)}><ArrowLeft size={16}/></button><button className="icon-button" aria-label="İleri" disabled={history.pos===history.paths.length-1} onClick={()=>step(1)}><ArrowRight size={16}/></button><strong>{current.label}</strong></div>
          <div className="topbar-actions"><button className="secondary-button" aria-label="Ara ve komut çalıştır" onClick={()=>setSearchOpen(true)}><Search size={15}/><span>Ara</span><kbd>Ctrl K</kbd></button><button className="primary-button" aria-label="Hızlı ekle" onClick={()=>setQuick('task')}><Plus size={16}/><span>Hızlı ekle</span></button><label className="theme-control"><Sun size={15} /><span className="sr-only">Görünüm</span><select aria-label="Görünüm" value={theme} onChange={(event) => setTheme(event.target.value as typeof theme)}><option value="system">Sistem</option><option value="light">Açık</option><option value="dark">Koyu</option></select></label></div>
        </header>

        <main id="main" tabIndex={-1} key={viewVersion}>
          {(volatile||themeError)&&<p role="alert">Tercihler bu oturumda geçerli. Cihaza kaydedilemedi.</p>}
          {remoteUpdate&&<p role="status">Çalışma alanı değişti. Açık düzenlemeni kaydettikten sonra <button className="text-button" onClick={()=>{if(document.querySelector('[data-workspace-dirty="true"]'))return;setRemoteUpdate(false);setViewVersion(v=>v+1);}}>görünümü yenile</button>.</p>}
          <div className="page-heading"><div><div className="eyebrow">{new Date().toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long'})}</div><h1 ref={pageTitle} tabIndex={-1}>{selected === 'Dashboard' ? 'Genel bakış' : current.label}</h1><p>{selected === 'Dashboard' ? 'Bugünkü planların ve yaklaşan işler.' : selected === 'Settings' ? 'Görünümü, açılış sayfanı ve kartlarını düzenle.' : selected === 'Tasks' ? 'Küçük adımlar, sana ait bir düzen.' : selected === 'Calendar' ? 'Zamanını ve yaklaşan işlerini tek bakışta gör.' : selected === 'Habits' ? 'Alışkanlıkların, rutinlerin ve tekrar eden işlerin.' : selected === 'Goals' ? 'Yönünü belirle, ilerlemeni görünür kıl.' : selected === 'Notes' ? 'Düşüncelerini sakla, aradığını kolayca bul.' : selected === 'Projects' ? 'Fikirlerini projeye dönüştür, ilerlemeyi görünür kıl.' : selected === 'Finance' ? 'Gelir, gider ve bütçeni tek yerde izle.' : selected === 'Assistant' ? 'Bağlamı sen seç, birlikte düşünelim.' : selected === 'Automations' ? 'Tekrarlayan küçük işleri düzenli akışlara dönüştür.' : selected === 'Files' ? 'Dosyalarını ve not eklerini bir arada tut.' : selected === 'Analytics' ? 'Kayıtlarının sana gösterdiği resmi gör.' : selected === 'Data' ? 'Yedeklerin ve eşitleme durumun.' : selected === 'Notifications' ? 'Yaklaşan planlarını ve hatırlatmalarını takip et.' : 'Bu alan ürün planında yer alıyor; henüz geliştirilmedi.'}</p></div></div>

          <Suspense fallback={<p role="status">Sayfa açılıyor…</p>}>
          {selected === 'Settings' ? <SettingsView layout={layout} change={change} theme={theme} setTheme={setTheme} modules={modules} navigate={navigate}/> : selected === 'Dashboard' ? <>
            <div className="dashboard-actions" aria-label="Hızlı oluştur"><button className="primary-button" onClick={()=>navigate('Tasks:new')}><CheckCheck size={17}/> Görev ekle</button><button className="secondary-button" onClick={()=>navigate('Notes:new')}><StickyNote size={17}/> Not yaz</button><button className="secondary-button" onClick={()=>navigate('Projects:new')}><FolderKanban size={17}/> Proje oluştur</button><button className="secondary-button" onClick={()=>navigate('Calendar')}><CalendarDays size={17}/> Takvimi aç</button></div>
            {!owner&&<section className="panel dashboard-intro"><h2>Çalışma alanını aç</h2><p className="section-description">Kişisel planlarını görmek ve bu cihazda kayıt oluşturmak için hesabına giriş yap.</p><button className="secondary-button" onClick={()=>navigate('Dashboard:account')}>Hesap ve bağlantıyı aç</button></section>}
            <ProductOverview navigate={navigate} layout={layout} change={change}/>
            <details className="dashboard-account" open={accountOpen} onToggle={event=>setAccountOpen(event.currentTarget.open)}><summary>Hesap ve bağlantı · {status}</summary>
            <section className="status-grid" aria-label="Temel durumları"><article className="status-card"><span className="card-icon mint"><Activity size={19} /></span><span className="card-caption">Bağlantı</span><h3 aria-live="polite">{status}</h3><p>Yalnızca API sürecinin sağlık kontrolü.</p><button className="text-button" onClick={() => void refresh()} disabled={connection === 'checking'}><RefreshCw size={14} className={connection === 'checking' ? 'spin' : ''} /> Yeniden kontrol et</button></article><StorageCard /><AccountCard /></section>
              <CentralReadCard/>
            </details>
          </> : selected === 'Assistant' ? <AssistantView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Dashboard:account')} navigate={navigate}/> : selected === 'Data' ? <DataSafetyView onAccount={()=>navigate('Dashboard:account')}/> : selected === 'Tasks' ? <TasksView key={taskIntent} intent={taskIntent} onList={()=>navigate('Tasks')} onAccount={() => navigate('Dashboard:account')} /> : selected === 'Calendar' ? <CalendarView key={entryIntent} initialId={entryIntent} onAccount={() => navigate('Dashboard:account')} onTasks={(intent='') => navigate(intent?`Tasks:${intent}`:'Tasks')} /> : selected === 'Habits' ? <CadenceView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Dashboard:account')}/> : selected === 'Goals' ? <GoalsView key={entryIntent} initialId={entryIntent} onAccount={() => navigate('Dashboard:account')} /> : selected === 'Finance' ? <FinanceView key={`${financeMonth}:${entryIntent}`} initialMonth={financeMonth} initialId={entryIntent} onAccount={() => navigate('Dashboard:account')} /> : selected === 'Automations' ? <AutomationsView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Dashboard:account')} navigate={navigate}/> : selected === 'Files' ? <FilesView key={entryIntent} initialId={entryIntent} initialKind={detail==='folder'?'folder':'file'} onAccount={()=>navigate('Dashboard:account')} onOpenNote={id=>navigate('Notes:record:'+id)}/> : selected === 'Analytics' ? <AnalyticsView defaultMonths={layout.months} onAccount={() => navigate('Dashboard:account')} navigate={navigate} /> : selected === 'Notifications' ? <NotificationsView onAccount={() => navigate('Dashboard:account')} navigate={navigate} /> : selected === 'Notes' || selected === 'Projects' ? <WorkspaceView key={`${selected}:${entryIntent}`} startNew={entryIntent==='new'} initialId={entryIntent==='new'?'':entryIntent} kind={selected === 'Notes' ? 'note' : 'project'} onAccount={() => navigate('Dashboard:account')} onTasks={(projectId) => navigate(`Tasks:project:${projectId}`)} onOpenTask={id=>navigate(`Tasks:record:${id}`)} /> : <section className="empty-state"><span className="empty-icon"><current.icon size={32} strokeWidth={1.4} /></span><span className="small-tag">Planlandı</span><h2>{current.label} için yerimiz hazır.</h2><p>Bu bölüm şu an yalnızca gezinme iskeletidir.<br />Gerçek kayıtlar ve işlemler, ilgili geliştirme diliminde eklenecek.</p><button className="primary-button" onClick={() => navigate('Dashboard')}>Genel bakışa dön <ArrowUpRight size={17} /></button></section>}

          </Suspense>
          <footer><span><span className={`connection-dot ${connection}`} />{status}{lastChecked ? ` · ${lastChecked}` : ''}</span><span>Metis · Windows</span></footer>
        </main>
      </div>
    </div>
  );
}
