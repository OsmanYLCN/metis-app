import {PageLoading} from './ui/PageLoading';
import {PageHelp} from './ui/Help';
import {useWorkspaceKeys} from './ui/navigation';
import {dateLocale,ui} from './ui/language';
import {ScreenBoundary} from './ui/ScreenBoundary';
import {DirectoryAlerts} from './files/DirectoryView';
import {FinanceGate} from './finance/Privacy';
import {usePlanCloud} from './finance/planCloud';
import {FocusView} from './workspace/FocusView';
import {CircleHelp,LibraryBig} from 'lucide-react';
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
import {useSyncExternalStore,lazy,Suspense} from 'react';
import {ArrowUp,ArrowDown,ChevronDown,EyeOff,PanelLeft,ArrowLeft,ArrowRight,Settings,Plus,Moon,Monitor} from 'lucide-react';
import {DesktopRuntime} from './desktop/DesktopRuntime';
import {UpdateNotice} from './desktop/Updates';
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
  { name: 'Dashboard', label: ui("Genel bakış","Overview"), icon: House },
  { name: 'Calendar', label: ui("Takvim","Calendar"), icon: CalendarDays },
  { name: 'Tasks', label: ui("Görevler","Tasks"), icon: CheckCheck },
  { name: 'Projects', label: ui("Projeler","Projects"), icon: FolderKanban },
  { name: 'Finance', label: ui("Finans","Finance"), icon: Wallet },
  { name: 'Notes', label: ui("Notlar","Notes"), icon: StickyNote },
  { name: 'Habits', label: ui("Takip","Tracking"), icon: Activity },
  { name: 'Goals', label: ui("Hedefler","Goals"), icon: Target },
  { name: 'Files', label: ui("Dosyalar","Files"), icon: Files },
  { name: 'Notifications', label: ui("Bildirimler","Notifications"), icon: Bell },
  { name: 'Automations', label: ui("Otomasyonlar","Automations"), icon: Workflow },
  { name: 'Analytics', label: ui("Analizler","Analytics"), icon: ChartNoAxesCombined },
  { name: 'Assistant', label: ui("Asistan","Assistant"), icon: Sparkles },
  { name: 'Library',label:ui("Kayıtlar","Library"),icon:LibraryBig },
  { name: 'Settings',label:ui("Ayarlar","Settings"),icon:Settings },
];

const sidebar=['Dashboard','Calendar','Tasks','Notes','Habits','Finance','Files','Library','Settings'].map(name=>modules.find(m=>m.name===name)!);
const searchable=[...modules.filter(m=>m.name!=='Analytics'),...sidebar.flatMap(m=>(sections[m.name]??[])
  .filter(([name])=>name.includes(':')||name==='Habits')
  .map(([name,label])=>({name,label:m.label+' · '+label}))),
  {name:'Tasks:stats',label:ui("Görev ve proje analizleri","Task and project analytics")},
  {name:'Habits:stats',label:ui("Alışkanlık ve hedef analizleri","Habit and goal analytics")},
  {name:'Finance:reports',label:ui("Finans analizleri","Finance analytics")},
];

type Theme = 'light' | 'dark' | 'system';

export default function Workspace({theme,setTheme,themeError}:{theme:Theme;setTheme:(v:Theme)=>void;themeError:boolean}) {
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
    const update=()=>{
      if(document.hidden)return;
      const next=new Date();
      setNow(old=>old.toDateString()===next.toDateString()&&old.getHours()===next.getHours()?old:next);
    };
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
  const [help,setHelp]=useState(false);
  const [narrow,setNarrow]=useState(()=>matchMedia('(max-width:850px)').matches);
  useWorkspaceKeys(()=>setHelp(true),()=>setCollapsed(true));
  useEffect(()=>{
    const mq=matchMedia('(max-width:850px)');
    const resize=()=>{
      setNarrow(mq.matches);
      try{setCollapsed(mq.matches||localStorage.getItem('metis-sidebar')==='compact')}catch{setCollapsed(mq.matches)}
    };
    mq.addEventListener('change',resize);
    return ()=>mq.removeEventListener('change',resize);
  },[]);
  function toggleSidebar(){
    if(narrow){setCollapsed(!collapsed);return}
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
      await confirmAction(ui("Kaydedilmemiş bir taslak veya bekleyen yanıt var. Vazgeçilsin mi?","You have a draft or pending reply. Discard it?"),ui("Kaydetmeden devam et","Continue without saving"));
  }
  async function navigate(destination:string,backTo?:number) {
    if(setup)return;
    if(narrow)setCollapsed(true);
    if(destination==='Analytics')destination='Finance:reports';
    if(destination==='Settings:automations')destination='Automations';
    if(destination==='Data')destination='Settings:data';
    if(!modules.some(m=>m.name===destination.split(':')[0]))return;
    if(document.querySelector('main .library[aria-busy="true"]')){notify(ui("Kayıtlar güncelleniyor. İşlem bitince sayfa değiştirebilirsin.","Records are updating. Wait until they finish before changing pages."));return}
    if(document.querySelector('.quick-add form[aria-busy="true"]'))return;
    const dirtyQuick=document.querySelector('.quick-add [data-workspace-dirty="true"]');
    const overlay=['Assistant','Notifications'].includes(destination.split(':')[0]);
    if(panel===destination||!await allowPanelClose())return;
    const leavingEditor=!overlay&&destination!==route&&document.querySelector('main [data-workspace-dirty="true"]');
    if((dirtyQuick||leavingEditor)&&!await confirmAction(ui("Kaydedilmemiş değişiklikler var. Değişiklikler silinsin mi?","Discard your unsaved changes?"),ui("Kaydetmeden devam et","Continue without saving")))return;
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
      if(destination!==route){window.scrollTo(0,0);(pageTitle.current?.getClientRects().length?pageTitle.current:document.getElementById('main'))?.focus({preventScroll:true})}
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
  const [systemDark,setSystemDark]=useState(()=>matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(()=>{
    const media=matchMedia('(prefers-color-scheme: dark)');
    const update=()=>setSystemDark(media.matches);
    media.addEventListener('change',update);
    return ()=>media.removeEventListener('change',update);
  },[]);
  const dark=theme==='dark'||(theme==='system'&&systemDark);
  const themeLabel=({system:ui("Sistem","System"),light:ui("Açık","Light"),dark:ui("Koyu","Dark")})[theme]+' · '+(dark?ui("Açık temaya geç","Switch to light mode"):ui("Koyu temaya geç","Switch to dark mode"));
  const status = { checking: ui("Kontrol ediliyor","Checking"), online: ui("Bu cihazdaki Metis hizmeti çalışıyor.","Metis is running on this device."), offline: ui("Bağlantı kurulamadı. Kayıtların bu cihazda korunuyor.","Could not connect. Your records are safe on this device.") }[connection];

  function showQuickMenu(event:React.MouseEvent){
    const icons={task:CheckCheck,note:StickyNote,project:FolderKanban,goal:Target,event:CalendarDays,expense:Wallet,reminder:Bell,link:Link2,inbox:Inbox};
    openMenu(event,ui("Kayıt türü","Item type"),(Object.keys(captureTypes) as CaptureKind[]).map(kind=>({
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
        if(currentLayout.current!==next){notifyError(ui("Menü yeniden değişti. Ayarlar’dan düzenleyebilirsin.","The menu changed again. You can edit it in Settings."));return}
        change(layout);
        notify(ui("Önceki düzen geri getirildi.","Previous layout restored."));
      });
    }
    function move(by:number){
      const next=[...layout.pinned];
      next.splice(i+by,0,...next.splice(i,1));
      updateMenu({...layout,pinned:next},label+ui(" taşındı."," moved."));
    }
    const menu=(e:React.MouseEvent|React.KeyboardEvent)=>openMenu(e,label,[
      {label:ui("Aç","Open"),icon:Icon,run:()=>navigate(name)},
      {label:ui("Açılış sayfası yap","Set as start page"),icon:House,disabled:layout.start===name,
        run:()=>updateMenu({...layout,start:name},ui("Açılış sayfan ","Your start page is ")+label+ui(' oldu.','.'))},
      ...(i<0?[]:[
        {label:ui("Yukarı taşı","Move up"),icon:ArrowUp,disabled:i===0,run:()=>move(-1)},
        {label:ui("Aşağı taşı","Move down"),icon:ArrowDown,disabled:i===pinned.length-1,run:()=>move(1)},
        {label:ui("Menüden gizle","Hide from menu"),icon:EyeOff,run:()=>updateMenu({...layout,pinned:layout.pinned.filter(n=>n!==name)},label+ui(" menüden gizlendi."," hidden from menu."))}
      ]),
      {label:collapsed?ui("Menüyü genişlet","Expand sidebar"):ui("Menüyü daralt","Collapse sidebar"),icon:PanelLeft,run:toggleSidebar},
      {label:ui("Menüyü düzenle","Edit menu"),icon:Settings,run:()=>navigate('Settings:menu')}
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
      <a className="skip-link" href="#main">{ui("İçeriğe geç","Skip to content")}</a>
      {help&&<PageHelp current={panel.split(':')[0]|| (mode==='data'?'Data':mode==='account'?'Account':root)} close={()=>setHelp(false)}/>}
      {narrow&&!collapsed&&<div aria-hidden="true" className="rail-shade" onClick={()=>setCollapsed(true)}/>}
      <aside className="sidebar" id="primary-sidebar" aria-label={ui("Ana gezinme","Main navigation")}>
        <div className="brand">Metis</div>
        <nav aria-label={ui("Sayfalar","Pages")}>
          {menuButton(modules[0])}
          {pinned.map(menuButton)}
          <UpdateNotice navigate={navigate}/>
        </nav>
        {menuButton(modules[modules.length-1])}
        {owner&&(isPreview ? <button className="sync-indicator" onClick={()=>navigate('Settings:data')} title={ui("Ön izleme · Veri ve yedekler","Preview · Data and backups")} aria-label={ui("Yalnızca bu cihaz · Veri ve yedekler","Device only · Data and backups")}>
          <HardDrive size={16}/><span>{ui("Yalnızca bu cihaz","Device only")}</span>
        </button> : <SyncIndicator owner={owner} open={()=>navigate('Settings:data')}/>)}
      </aside>

      <div className="main-layout" inert={narrow&&!collapsed}>
        <header className="topbar">
          <div className="breadcrumb"><button className="icon-button" aria-label={ui("Geri","Back")} disabled={!history.pos} onClick={()=>step(-1)}><ArrowLeft size={16}/></button><button className="icon-button" aria-label={ui("İleri","Forward")} disabled={history.pos===history.paths.length-1} onClick={()=>step(1)}><ArrowRight size={16}/></button><strong>{current.label}</strong></div>
          <div className="topbar-actions">
            <GlobalSearch key={scope+route} expanded={searchOpen} expand={()=>setSearchOpen(true)}
              owner={owner} modules={searchable} onClose={()=>setSearchOpen(false)} navigate={navigate}
              quick={kind=>{setSearchOpen(false);setQuick(kind)}}/>
            <div className="quick-split">
              <button className="primary-button" aria-label={ui("Hızlı ekle","Quick add")} title={ui(captureTypes[layout.quick]+' ekle','Add '+captureTypes[layout.quick])+' · Ctrl + Shift + A'} onClick={()=>setQuick(layout.quick)}>
                <Plus size={16}/><span>{ui("Hızlı ekle","Quick add")}</span>
              </button>
              <button aria-haspopup="menu" aria-label={ui("Kayıt türü seç","Choose item type")} title={ui("Kayıt türü seç","Choose item type")} onClick={showQuickMenu}><ChevronDown size={15}/></button>
            </div>
            <button className="icon-button assistant-trigger" aria-label={ui("Asistan","Assistant")} title={ui("Asistan","Assistant")}
              aria-haspopup="dialog" aria-expanded={panel.startsWith('Assistant')} onClick={()=>navigate('Assistant')}><Sparkles size={18}/></button>
            <InboxButton owner={owner} open={panel==='Notifications'} show={()=>navigate('Notifications')}/>
            <button className="icon-button theme-switch"  aria-label={themeLabel} title={themeLabel}
              onClick={()=>setTheme(dark?'light':'dark')}><ThemeIcon size={18}/></button>
          </div>
        </header>

        {panel&&<UtilityPanel key={panel} assistant={panel.startsWith('Assistant')} settings={()=>navigate('Settings:assistant')}
          close={async ()=>{if(await allowPanelClose())setPanel('')}}>
          <Suspense fallback={<PageLoading>{ui("Açılıyor…","Opening…")}</PageLoading>}>
            {panel==='Notifications'?<>{owner&&<DirectoryAlerts owner={owner} navigate={navigate}/>}<NotificationsView navigate={navigate} onAccount={()=>navigate('Settings:account')}/></>:
              <AssistantView initialId={/^Assistant:record:[a-f0-9]{32}$/.test(panel)?panel.split(':')[2]:''}
                onAccount={()=>navigate('Settings:account')} navigate={navigate}/>}
          </Suspense>
        </UtilityPanel>}

        <main id="main" tabIndex={-1} key={root+viewVersion}>
          <button className="icon-button page-help-trigger" aria-label={ui("Sayfa yardımı","Page help")} aria-keyshortcuts="F1"
            title={ui("Sayfa yardımı · F1","Page help · F1")} onClick={()=>setHelp(true)}><CircleHelp size={17}/></button>
          {(volatile||themeError)&&<p role="alert">{ui("Tercihler bu oturumda geçerli. Cihaza kaydedilemedi.","Preferences could not be saved. They apply to this session only.")}</p>}
          {remoteUpdate&&<p role="status">{ui("Çalışma alanı değişti. Açık düzenlemeni kaydettikten sonra","The workspace changed. Save your edits, then")} <button className="text-button" onClick={()=>{if(document.querySelector('[data-workspace-dirty="true"]'))return;setRemoteUpdate(false);setViewVersion(v=>v+1);}}>{ui("görünümü yenile","refresh the view")}</button>.</p>}
          {root==='Settings'?<h1 className="settings-title" ref={pageTitle} tabIndex={-1}>{ui("Ayarlar","Settings")}</h1>:
          <div className="page-heading"><div>
            {layout.showDate&&<div className="eyebrow">{now.toLocaleDateString(dateLocale,{day:'numeric',month:'long',weekday:'long'})}</div>}
            <div className="welcome-line">
              {personal&&layout.photo&&<button className="profile-link" aria-label={ui("Profilimi düzenle","Edit profile")} onClick={()=>navigate('Settings:account')}><img src={layout.photo} alt=""/></button>}
              <h1 ref={pageTitle} tabIndex={-1}>{personal?greeting(layout,firstName??'',now.getHours()):current.label}</h1>
            </div>
            {selected==='Dashboard'&&layout.inspire&&<p>{messages[now.getDay()]}</p>}
          </div></div>}

          {!!tabs.length&&<nav aria-label={current.label+ui(' bölümleri',' sections')} className="pref-tabs section-tabs">
            {tabs.map(([path,label])=><button key={path} aria-current={activeTab===path?'page':undefined}
              onClick={()=>navigate(path==='Tasks:board'&&mode==='project'?path+':'+record:path)}>{label}</button>)}
          </nav>}
          <ScreenBoundary route={route}>
          <Suspense fallback={<PageLoading>{ui("Sayfa açılıyor…","Opening page…")}</PageLoading>}>
          {root === 'Settings' ? <SettingsView layout={layout} change={change} theme={theme} setTheme={setTheme} openSetup={()=>setSetup('edit')}
            modules={sidebar} navigate={navigate} section={selected==='Automations'?'automations':mode} owner={owner} connection={status} refresh={()=>void refresh()}>
            {mode==='assistant'&&owner?<AssistantSettings key={scope} owner={owner} navigate={navigate}/>:
              selected==='Automations'?<AutomationsView key={entryIntent} initialId={entryIntent} onAccount={()=>navigate('Settings:account')} navigate={navigate}/>:
              <DataSafetyView onAccount={()=>navigate('Settings:account')}/>}
          </SettingsView> : selected==='Library' ? owner?<LibraryView key={scope} owner={owner} layout={layout} change={change} navigate={navigate}/>:<p>{ui("Kayıtların için oturum aç.","Sign in to see your records.")}</p> : selected === 'Dashboard' ? <>
            <ProductOverview navigate={target=>target==='Calendar:new'?setQuick('event'):navigate(target)} layout={layout} change={change}/>
          </> : selected==='Habits'&&['metrics','reviews','stats'].includes(mode) ?
            owner?<JournalView key={scope+mode} owner={owner} mode={mode} legacy={<AnalyticsView area="tracking"
              defaultMonths={layout.months} initialMonth={lastMonth} onAccount={()=>navigate('Settings:account')} navigate={navigate}/>}/>:<p>{ui("Takip kayıtların için oturum aç.","Sign in to view tracking.")}</p>
          : active==='Tasks:stats' ?
            <AnalyticsView key={active} area={selected==='Tasks'?'tasks':selected==='Habits'?'tracking':'finance'}
              defaultMonths={layout.months} initialMonth={lastMonth} onAccount={()=>navigate('Settings:account')} navigate={navigate}/>
          : active==='Tasks:focus' ? owner?null:<p>{ui("Süre takibi için oturum aç.","Sign in for time tracking.")}</p>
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
              rememberMonth={setLastMonth} initialId={entryIntent} onAccount={()=>navigate('Settings:account')}/></FinanceGate>:<p>{ui("Finans için oturum aç.","Sign in to view finances.")}</p>
          : selected === 'Files' ?
            <FilesView key={route} view={mode} initialId={['people','links'].includes(mode)?record??'':entryIntent} initialKind={detail==='folder'?'folder':'file'}
              onAccount={()=>navigate('Settings:account')} onOpenNote={id=>navigate('Notes:record:'+id)}/>
          : <WorkspaceView key={route} noteView={mode} startNew={entryIntent==='new'} initialId={entryIntent==='new'?'':entryIntent}
              kind={selected==='Notes'?'note':'project'} onAccount={()=>navigate('Settings:account')}
              onTasks={projectId=>navigate('Tasks:project:'+projectId)} onOpenTask={id=>navigate('Tasks:record:'+id)}/>}
          </Suspense>
          </ScreenBoundary>
          {owner&&<FocusView key={scope} owner={owner} visible={active==='Tasks:focus'} project={active==='Tasks:focus'?record||'':''} open={()=>navigate('Tasks:focus')}/>}
        </main>
      </div>
    </div>
  );
}
