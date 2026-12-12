import { useSyncExternalStore } from 'react';
import { ShieldCheck } from 'lucide-react';
import { loginStore } from './login';

export function AccountCard() {
  const login = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (login.phase !== 'signedIn') return null;
  return <article className="status-card" aria-label="Hesap ve oturum">
    <span className="card-icon sand"><ShieldCheck size={19} /></span>
    <span className="card-caption">Hesap & oturum</span>
    <h3>Oturum açık</h3>
    <p>{login.localOnly ? 'Yerel oturum açık. Bağlantı kurulduğunda hesabın yeniden doğrulanacak.' : login.remembered ? 'Oturumun bu Windows hesabında şifreli saklanıyor.' : 'Uygulamayı tamamen kapattığında yeniden giriş yapman gerekir.'}</p>
    <button className="text-button" onClick={() => void loginStore.signOut()}>Bu cihazdan çıkış yap</button>
  </article>;
}
