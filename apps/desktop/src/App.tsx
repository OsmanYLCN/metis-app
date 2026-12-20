import {PageLoading} from './ui/PageLoading';
import {ui} from './ui/language';
import {lazy,Suspense,useLayoutEffect,useState,useSyncExternalStore} from 'react';
import {DeviceGate} from './identity/DeviceLock';
import {InteractionHost} from './ui/Interactions';
import {loginSettings} from './identity/config';
import {DesktopRuntime} from './desktop/DesktopRuntime';
import {LoginScreen} from './identity/LoginScreen';
import {loginStore} from './identity/login';
import {WindowBar} from './desktop/WindowBar';
import {ScreenBoundary} from './ui/ScreenBoundary';

const Workspace=lazy(()=>import('./Workspace'));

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
    <ScreenBoundary route={session.userId} startup>
      <Suspense fallback={<><WindowBar/><PageLoading>{ui("Metis açılıyor…","Opening Metis…")}</PageLoading></>}>
        <Workspace theme={theme} setTheme={setTheme} themeError={themeError}/>
      </Suspense>
    </ScreenBoundary>
  </DeviceGate>;
}
