import {DeviceGate} from './identity/DeviceLock';
import {DirectoryAlerts} from './files/DirectoryView';
import {FinanceGate} from './finance/Privacy';
import {usePlanCloud} from './finance/planCloud';
import {FocusView} from './workspace/FocusView';
import {LibraryBig} from 'lucide-react';
import {visit} from './search/library';
import {InteractionHost,notifyError,notify,openMenu,confirmAction} from './ui/Interactions';
import {isPreview} from './distribution';
import {InboxButton,UtilityPanel} from './desktop/UtilityPanel';
import {sections,sectionFor} from './navigation';
import {useLayout} from './dashboard/preferences';
import {Welcome} from './dashboard/Welcome';
import {greeting,messages} from './dashboard/personalization';
import {SettingsView} from './dashboard/Settings';
import {QuickAdd} from './search/QuickAdd';
import {captureTypes,type CaptureKind} from './dashboard/preferences';
import {Inbox, Link2} from 'lucide-react';
import {loginSettings} from './identity/config';
import {useLayoutEffect,useSyncExternalStore,lazy,Suspense} from 'react';
import {ArrowUp,ArrowDown,ChevronDown,EyeOff,PanelLeft,ArrowLeft,ArrowRight,Settings,Plus,Moon,Monitor} from 'lucide-react';
import {DesktopRuntime} from './desktop/DesktopRuntime';
import { BackupRuntime } from './storage/Protection';
import { SyncRuntime } from './storage/SyncRuntime';
import { GlobalSearch } from './search/GlobalSearch';
import { useEffect, useRef, useState } from 'react';
import {
  Activity, HardDrive, Bell, CalendarDays, ChartNoAxesCombined,
  CheckCheck, Files, FolderKanban,
  House, Sparkles, StickyNote,
  Sun, Target, Wallet, Workflow,
} from 'lucide-react';
import { checkHealth } from './api/health';
import { LoginScreen } from './identity/LoginScreen';
import { loginStore } from './identity/login';
import { WindowBar } from './desktop/WindowBar';
import { SyncIndicator } from './storage/SyncRuntime';
import { ProductOverview } from './dashboard/ProductOverview';


const AssistantSettings=lazy(()=>import('./assistant/AssistantSettings').then(m=>({default:m.AssistantSettings})));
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
const JournalView=lazy(()=>import('./cadence/JournalView'));
const AnalyticsView=lazy(()=>import('./analytics/AnalyticsView').then(m=>({default:m.AnalyticsView})));
const NotificationsView=lazy(()=>import('./notifications/NotificationsView').then(m=>({default:m.NotificationsView})));

const LibraryView=lazy(()=>import('./search/LibraryView'));
const modules = [
  { name: 'Dashboard', label: 'Genel bakış', icon: House },
  { name: 'Calendar', label: 'Takvim', icon: CalendarDays },
  { name: 'Tasks', label: 'Görevler', icon: CheckCheck },
  { name: 'Projects', label: 'Projeler', icon: FolderKanban },
  { name: 'Finance', label: 'Finans', icon: Wallet },
  { name: 'Notes', label: 'Notlar', icon: StickyNote },
  { name: 'Habits', label: 'Takip', icon: Activity },
  { name: 'Goals', label: 'Hedefler', icon: Target },
  { name: 'Files', label: 'Dosyalar', icon: Files },
  { name: 'Notifications', label: 'Bildirimler', icon: Bell },
  { name: 'Automations', label: 'Otomasyonlar', icon: Workflow },
  { name: 'Analytics', label: 'Analizler', icon: ChartNoAxesCombined },
  { name: 'Assistant', label: 'Asistan', icon: Sparkles },
  { name: 'Library',label:'Kayıtlar',icon:LibraryBig },
  { name: 'Settings',label:'Ayarlar',icon:Settings },
];

const sidebar=['Dashboard','Calendar','Tasks','Notes','Habits','Finance','Files','Library','Settings'].map(name=>modules.find(m=>m.name===name)!);
const searchable=[...modules.filter(m=>m.name!=='Analytics'),...sidebar.flatMap(m=>(sections[m.name]??[])
  .filter(([name])=>name.includes(':')||name==='Habits')
  .map(([name,label])=>({name,label:m.label+' · '+label}))),
  {name:'Tasks:stats',label:'Görev ve proje analizleri'},
  {name:'Habits:stats',label:'Alışkanlık ve hedef analizleri'},
  {name:'Finance:reports',label:'Finans analizleri'},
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
    const securityTimer=window.setInterval(loginStore.checkRemote,180000);
    window.addEventListener('online',loginStore.checkRemote);
    const clearSession = () => loginStore.suspend();
    window.addEventListener('online', loginStore.checkExpiry);
    window.addEventListener('focus', loginStore.checkExpiry);
    document.addEventListener('visibilitychange', loginStore.checkExpiry);
    window.addEventListener('pagehide', clearSession);
    return () => {
      window.clearInterval(securityTimer);
      window.removeEventListener('online',loginStore.checkRemote);
      window.removeEventListener('online', loginStore.checkExpiry);
      window.removeEventListener('focus', loginStore.checkExpiry);
      document.removeEventListener('visibilitychange', loginStore.checkExpiry);
      window.removeEventListener('pagehide', clearSession);
    };
  }, []);

  if (session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready') {
    return <><InteractionHost route="login"/><WindowBar/><DesktopRuntime navigate={() => {}}/><LoginScreen session={session}/></>;
  }
  return <DeviceGate key={session.userId} restored={!session.fresh} owner={{projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()}}>
    <Workspace theme={theme} setTheme={setTheme} themeError={themeError}/>
  </DeviceGate>;
}

function Workspace({theme,setTheme,themeError}:{theme:Theme;setTheme:(v:Theme)=>void;themeError:boolean}) {
  const [remoteUpdate,setRemoteUpdate]=useState(false),[viewVersion,setViewVersion]=useState(0);
  const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
  const owner=window.__TAURI__&&session.phase==='signedIn'&&session.expiresAt>Date.now()&&loginSettings.kind==='ready'
    ?{projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()}:null;
  usePlanCloud(owner);
  const scope=session.phase==='signedIn'&&loginSettings.kind==='ready'
    ?loginSettings.config.url+':'+session.userId.toLowerCase():'guest';
  const {layout,change,volatile}=useLayout(sidebar.map(m=>m.name),scope);
  const [setup,setSetup]=useState<'first'|'edit'|null>(()=>session.phase==='signedIn'&&session.welcome&&!layout.initialized?'first':null);
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{
    const update=()=>setNow(new Date());
    const timer=window.setInterval(update,60000);
    window.addEventListener('focus',update);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',update);};
  },[]);
  const [history,setHistory]=useState(()=>({paths:[layout.start],pos:0}));
  const route=history.paths[history.pos];
  const [selected,mode,record,detail]=route.split(':');
  const {root,tabs,active}=sectionFor(route);
  const [panel,setPanel]=useState('');
  useEffect(()=>{if(owner)visit(owner,panel||route)},[route,panel,scope]);
  const [practiceMode,setPracticeMode]=useState('');
  const [lastMonth,setLastMonth]=useState('');
  const activeTab=selected==='Habits'&&mode==='record'?(practiceMode==='routine'?'Habits:routines':practiceMode==='task'?'Habits:repeat':active):active;
  const pinned=layout.pinned.map(name=>sidebar.find(m=>m.name===name)!);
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
  const [quick,setQuick]=useState<CaptureKind|null>(null);
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.repeat||quick)return;
      if(!searchOpen&&document.querySelector('dialog[open]'))return;
      const key=e.key.toLowerCase();
      if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.code==='KeyK'){e.preventDefault();void navigate('Library');return}
      if((e.ctrlKey||e.metaKey)&&key==='k'){e.preventDefault();setSearchOpen(v=>!v);return}
      if(searchOpen)return;
      const typing=e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable]');
      if(!typing&&!e.shiftKey&&!e.altKey&&(e.ctrlKey||e.metaKey)){
        const target=key===','?'Settings':key==='/'?'Settings:shortcuts':
          /^[1-9]$/.test(key)?[sidebar[0],...pinned][Number(key)-1]?.name:null;
        if(target){e.preventDefault();void navigate(target);return}
      }
      if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.code==='KeyI'){e.preventDefault();setQuick('inbox');return}
      if((e.ctrlKey||e.metaKey)&&e.shiftKey&&key==='a'){e.preventDefault();setQuick(layout.quick)}
      if((e.ctrlKey||e.metaKey)&&key==='b'&&!(e.target instanceof HTMLElement&&e.target.closest('input,textarea,[contenteditable]'))){e.preventDefault();toggleSidebar()}
      if(e.altKey&&(key==='arrowleft'||key==='arrowright')){e.preventDefault();step(key==='arrowleft'?-1:1)}
    }
    window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
  });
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
  const current = modules.find((module) => module.name === root)!;

  useEffect(()=>{const handler=(event:Event)=>{const d=(event as CustomEvent).detail;if(!d||typeof d.id!=='string'||!/^[a-f0-9]{32}$/.test(d.id))return;const target:Record<string,string>={focus:'Tasks:focus:',task:'Tasks:record:',project:'Projects:record:',note:'Notes:record:',goal:'Goals:record:',practice:'Habits:record:',event:'Calendar:record:',file:'Files:record:',finance:'Finance:record:'};if(target[d.kind])navigate(target[d.kind]+d.id)};window.addEventListener('metis-open-record',handler);return()=>window.removeEventListener('metis-open-record',handler)});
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
    if(isPreview)return;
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
  async function allowPanelClose(){
    return !document.querySelector('.utility-panel [data-workspace-dirty="true"]')||
      await confirmAction('Kaydedilmemiş bir taslak veya bekleyen yanıt var. Vazgeçilsin mi?','Kaydetmeden devam et');
  }
  async function navigate(destination:string,backTo?:number) {
    if(setup)return;
    if(destination==='Analytics')destination='Finance:reports';
    if(destination==='Settings:automations')destination='Automations';
    if(destination==='Data')destination='Settings:data';
    if(!modules.some(m=>m.name===destination.split(':')[0]))return;
    if(document.querySelector('main .library[aria-busy="true"]')){notify('Kayıtlar güncelleniyor. İşlem bitince sayfa değiştirebilirsin.');return}
    if(document.querySelector('.quick-add form[aria-busy="true"]'))return;
    const dirtyQuick=document.querySelector('.quick-add [data-workspace-dirty="true"]');
    const overlay=['Assistant','Notifications'].includes(destination.split(':')[0]);
    if(panel===destination||!await allowPanelClose())return;
    const leavingEditor=!overlay&&destination!==route&&document.querySelector('main [data-workspace-dirty="true"]');
    if((dirtyQuick||leavingEditor)&&!await confirmAction('Kaydedilmemiş değişiklikler var. Değişiklikler silinsin mi?','Kaydetmeden devam et'))return;
    setSearchOpen(false);setQuick(null);
    setPanel(overlay?destination:'');
    if(overlay)return;
    if(destination!==route)setPracticeMode('');
    if(backTo!==undefined)setHistory({...history,pos:backTo});
    else if(destination!==route){
      const paths=[...history.paths.slice(0,history.pos+1),destination].slice(-60);
      setHistory({paths,pos:paths.length-1});
    }
    if(destination!==route)setRemoteUpdate(false);
    if(matchMedia('(max-width:850px)').matches)setCollapsed(true);

    requestAnimationFrame(()=>{
      if(destination!==route){window.scrollTo(0,0);pageTitle.current?.focus({preventScroll:true})}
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

  const firstName=session.phase==='signedIn'?session.profile?.firstName:'';
  const personal=selected==='Dashboard'&&layout.personalGreeting;
  const ThemeIcon=theme==='system'?Monitor:theme==='dark'?Moon:Sun;
  const dark=theme==='dark'||(theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
  const themeLabel=({system:'Sistem',light:'Açık',dark:'Koyu'})[theme]+' · '+(dark?'Açık temaya geç':'Koyu temaya geç');
  const status = { checking: 'Kontrol ediliyor', online: 'Bu cihazdaki Metis hizmeti çalışıyor.', offline: 'Bağlantı kurulamadı. Kayıtların bu cihazda korunuyor.' }[connection];

  function showQuickMenu(event:React.MouseEvent){
    const icons={task:CheckCheck,note:StickyNote,project:FolderKanban,goal:Target,event:CalendarDays,expense:Wallet,reminder:Bell,link:Link2,inbox:Inbox};
    openMenu(event,'Kayıt türü',(Object.keys(captureTypes) as CaptureKind[]).map(kind=>({
      label:captureTypes[kind],icon:icons[kind],run:()=>setQuick(kind)
    })));
  }
  const currentLayout=useRef(layout);
  currentLayout.current=layout;
  function menuButton({name,label,icon:Icon}:typeof modules[number]){
    const active=root===name;
    const i=layout.pinned.indexOf(name);
    function updateMenu(next:typeof layout,message:string){
      change(next);
      notify(message,()=>{
        if(currentLayout.current!==next){notifyError('Menü yeniden değişti. Ayarlar’dan düzenleyebilirsin.');return}
        change(layout);
        notify('Önceki düzen geri getirildi.');
      });
    }
    function move(by:number){
      const next=[...layout.pinned];
      next.splice(i+by,0,...next.splice(i,1));
      updateMenu({...layout,pinned:next},label+' taşındı.');
    }
    const menu=(e:React.MouseEvent|React.KeyboardEvent)=>openMenu(e,label,[
      {label:'Aç',icon:Icon,run:()=>navigate(name)},
      {label:'Açılış sayfası yap',icon:House,disabled:layout.start===name,
        run:()=>updateMenu({...layout,start:name},'Açılış sayfan '+label+' oldu.')},
      ...(i<0?[]:[
        {label:'Yukarı taşı',icon:ArrowUp,disabled:i===0,run:()=>move(-1)},
        {label:'Aşağı taşı',icon:ArrowDown,disabled:i===pinned.length-1,run:()=>move(1)},
        {label:'Menüden gizle',icon:EyeOff,run:()=>updateMenu({...layout,pinned:layout.pinned.filter(n=>n!==name)},label+' menüden gizlendi.')}
      ]),
      {label:collapsed?'Menüyü genişlet':'Menüyü daralt',icon:PanelLeft,run:toggleSidebar},
      {label:'Menüyü düzenle',icon:Settings,run:()=>navigate('Settings:menu')}
    ]);
    return <button key={name} onContextMenu={menu} onKeyDown={menu} aria-label={label} title={collapsed?label:undefined}
      className={'nav-item'+(active?' active':'')} aria-current={active?'page':undefined}
      onClick={()=>navigate(name)}><Icon size={18}/><span>{label}</span></button>;
  }
  return (
    <div className="app-shell" data-scale={layout.scale} data-reduced-motion={layout.reduceMotion} data-collapsed={collapsed} data-density={layout.compact?"compact":"regular"}>
      <InteractionHost route={route+viewVersion}/>
      <WindowBar collapsed={collapsed} toggle={toggleSidebar}/>
      {setup&&<Welcome first={setup==='first'} modules={sidebar} layout={layout} theme={theme}
        close={()=>{if(setup==='first')change({...layout,initialized:true});setSetup(null)}}
        apply={(next,appearance)=>{
          change({...next,initialized:true});setTheme(appearance);setSetup(null);
          setHistory({paths:[next.start],pos:0});
          window.scrollTo(0,0);
        }}/>}
      {owner&&<BackupRuntime key={scope} owner={owner}/>}{!isPreview&&<SyncRuntime/>}<DesktopRuntime navigate={navigate}/>
      {quick&&<QuickAdd key={scope} owner={owner} initial={quick} onClose={()=>setQuick(null)} navigate={navigate} saved={saved}/>}
      <a className="skip-link" href="#main">İçeriğe geç</a>
      <aside className="sidebar" id="primary-sidebar" aria-label="Ana gezinme">
        <div className="brand">Metis</div>
        <nav aria-label="Sayfalar">
          {menuButton(modules[0])}
          {pinned.map(menuButton)}
        </nav>
        {menuButton(modules[modules.length-1])}
        {owner&&(isPreview ? <button className="sync-indicator" onClick={()=>navigate('Settings:data')} title="Ön izleme · Veri ve yedekler" aria-label="Yalnızca bu cihaz · Veri ve yedekler">
          <HardDrive size={16}/><span>Yalnızca bu cihaz</span>
        </button> : <SyncIndicator owner={owner} open={()=>navigate('Settings:data')}/>)}
      </aside>

      <div className="main-layout">
        <header className="topbar">
          <div className="breadcrumb"><button className="icon-button" aria-label="Geri" disabled={!history.pos} onClick={()=>step(-1)}><ArrowLeft size={16}/></button><button className="icon-button" aria-label="İleri" disabled={history.pos===history.paths.length-1} onClick={()=>step(1)}><ArrowRight size={16}/></button><strong>{current.label}</strong></div>
          <div className="topbar-actions">
            <GlobalSearch key={scope+route} expanded={searchOpen} expand={()=>setSearchOpen(true)}
              owner={owner} modules={searchable} onClose={()=>setSearchOpen(false)} navigate={navigate}
              quick={kind=>{setSearchOpen(false);setQuick(kind)}}/>
            <div className="quick-split">
              <button className="primary-button" aria-label="Hızlı ekle" title={captureTypes[layout.quick]+' ekle · Ctrl + Shift + A'} onClick={()=>setQuick(layout.quick)}>
                <Plus size={16}/><span>Hızlı ekle</span>
              </button>
              <button aria-haspopup="menu" aria-label="Kayıt türü seç" title="Kayıt türü seç" onClick={showQuickMenu}><ChevronDown size={15}/></button>
            </div>
            <button className="icon-button assistant-trigger" aria-label="Asistan" title="Asistan"
              aria-haspopup="dialog" aria-expanded={panel.startsWith('Assistant')} onClick={()=>navigate('Assistant')}><Sparkles size={18}/></button>
            <InboxButton owner={owner} open={panel==='Notifications'} show={()=>navigate('Notifications')}/>
            <button className="icon-button theme-switch"  aria-label={themeLabel} title={themeLabel}
              onClick={()=>setTheme(dark?'light':'dark')}><ThemeIcon size={18}/></button>
          </div>
        </header>

        {panel&&<UtilityPanel key={panel} assistant={panel.startsWith('Assistant')} settings={()=>navigate('Settings:assistant')}
          close={async ()=>{if(await allowPanelClose())setPanel('')}}>
          <Suspense fallback={<p role="status">Açılıyor…</p>}>
            {panel==='Notifications'?<>{owner&&<DirectoryAlerts owner={owner} navigate={navigate}/>}<NotificationsView navigate={navigate} onAccount={()=>navigate('Settings:account')}/></>:
              <AssistantView initialId={/^Assistant:record:[a-f0-9]{32}$/.test(panel)?panel.split(':')[2]:''}
                onAccount={()=>navigate('Settings:account')} navigate={navigate}/>}
          </Suspense>
        </UtilityPanel>}

        <main id="main" tabIndex={-1} key={root+viewVersion}>
          {(volatile||themeError)&&<p role="alert">Tercihler bu oturumda geçerli. Cihaza kaydedilemedi.</p>}
          {remoteUpdate&&<p role="status">Çalışma alanı değişti. Açık düzenlemeni kaydettikten sonra <button className="text-button" onClick={()=>{if(document.querySelector('[data-workspace-dirty="true"]'))return;setRemoteUpdate(false);setViewVersion(v=>v+1);}}>görünümü yenile</button>.</p>}
          {root==='Settings'?<h1 className="settings-title" ref={pageTitle} tabIndex={-1}>Ayarlar</h1>:
          <div className="page-heading"><div>
            {layout.showDate&&<div className="eyebrow">{now.toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long'})}</div>}
            <div className="welcome-line">
              {personal&&layout.photo&&<button className="profile-link" aria-label="Profilimi düzenle" onClick={()=>navigate('Settings:account')}><img src={layout.photo} alt=""/></button>}
              <h1 ref={pageTitle} tabIndex={-1}>{personal?greeting(layout,firstName??'',now.getHours()):current.label}</h1>
            </div>
            {selected==='Dashboard'&&layout.inspire&&<p>{messages[now.getDay()]}</p>}
          </div></div>}

          {!!tabs.length&&<nav aria-label={current.label+' bölümleri'} className="pref-tabs section-tabs">
            {tabs.map(([path,label])=><button key={path} aria-current={activeTab===path?'page':undefined}
              onClick={()=>navigate(path==='Tasks:board'&&mode==='project'?path+':'+record:path)}>{label}</button>)}
          </nav>}
          <Suspense fallback={<p role="status">Sayfa açılıyor…</p>}>
          {root === 'Settings' ? <SettingsView layout={layout} change={change} theme={theme} setTheme={setTheme} openSetup={()=>setSetup('edit')}
            modules={sidebar} navigate={navigate} section={selected==='Automations'?'automations':mode} owner={owner} connection={status} refresh={()=>void refresh()}>
            {mode==='assistant'&&owner?<AssistantSettings key={scope} owner={owner} navigate={navigate}/>:
              selected==='Automations'?<AutomationsView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Settings:account')} navigate={navigate}/>:
              <DataSafetyView onAccount={()=>navigate('Settings:account')}/>}
          </SettingsView> : selected==='Library' ? owner?<LibraryView key={scope} owner={owner} layout={layout} change={change} navigate={navigate}/>:<p>Kayıtların için oturum aç.</p> : selected === 'Dashboard' ? <>
            <ProductOverview navigate={target=>target==='Calendar:new'?setQuick('event'):navigate(target)} layout={layout} change={change}/>
          </> : selected==='Habits'&&['metrics','reviews','stats'].includes(mode) ?
            owner?<JournalView key={scope+mode} owner={owner} mode={mode} legacy={<AnalyticsView area="tracking"
              defaultMonths={layout.months} initialMonth={lastMonth} onAccount={()=>navigate('Settings:account')} navigate={navigate}/>}/>:<p>Takip kayıtların için oturum aç.</p>
          : active==='Tasks:stats' ?
            <AnalyticsView key={active} area={selected==='Tasks'?'tasks':selected==='Habits'?'tracking':'finance'}
              defaultMonths={layout.months} initialMonth={lastMonth} onAccount={()=>navigate('Settings:account')} navigate={navigate}/>
          : active==='Tasks:focus' ? owner?null:<p>Süre takibi için oturum aç.</p>
          : selected === 'Tasks' ?
            <TasksView key={taskIntent} intent={taskIntent} onList={()=>navigate('Tasks')} onAccount={()=>navigate('Settings:account')}/>
          : selected === 'Calendar' ?
            <CalendarView key={route} initialId={entryIntent} initialDay={mode==='day'?record:undefined} onAccount={()=>navigate('Settings:account')}
              onTasks={(intent='')=>navigate(intent?'Tasks:'+intent:'Tasks')}/>
          : selected === 'Habits' ?
            <CadenceView key={route} initialId={entryIntent} initialMode={mode==='routines'?'routine':mode==='repeat'?'task':'habit'} onMode={setPracticeMode} onAccount={()=>navigate('Settings:account')}/>
          : selected === 'Goals' ?
            <GoalsView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Settings:account')}/>
          : selected === 'Finance' ?
            owner?<FinanceGate key={scope} owner={owner} settings={active==='Finance:settings'}>
            <FinanceView key={route} legacy={<AnalyticsView area="finance" defaultMonths={layout.months} initialMonth={lastMonth} onAccount={()=>navigate('Settings:account')} navigate={navigate}/>}  view={active.split(':')[1]??'overview'} initialMonth={financeMonth||lastMonth}
              rememberMonth={setLastMonth} initialId={entryIntent} onAccount={()=>navigate('Settings:account')}/></FinanceGate>:<p>Finans için oturum aç.</p>
          : selected === 'Files' ?
            <FilesView key={route} view={mode} initialId={['people','links'].includes(mode)?record??'':entryIntent} initialKind={detail==='folder'?'folder':'file'}
              onAccount={()=>navigate('Settings:account')} onOpenNote={id=>navigate('Notes:record:'+id)}/>
          : <WorkspaceView key={route} noteView={mode} startNew={entryIntent==='new'} initialId={entryIntent==='new'?'':entryIntent}
              kind={selected==='Notes'?'note':'project'} onAccount={()=>navigate('Settings:account')}
              onTasks={projectId=>navigate('Tasks:project:'+projectId)} onOpenTask={id=>navigate('Tasks:record:'+id)}/>}
          </Suspense>
          {owner&&<FocusView key={scope} owner={owner} visible={active==='Tasks:focus'} project={active==='Tasks:focus'?record||'':''} open={()=>navigate('Tasks:focus')}/>}
        </main>
      </div>
    </div>
  );
}
