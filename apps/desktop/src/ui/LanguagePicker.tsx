import {useState} from 'react';
import {Languages} from 'lucide-react';
import {language,ui,saveLanguage,type Language} from './language';
import {confirmAction} from './Interactions';

export function LanguagePicker({login=false}:{login?:boolean}){
  const [failed,setFailed]=useState(false);
  async function apply(value:Language){
    if(value===language)return;
    if(document.querySelector('[data-workspace-dirty="true"]')){
      setFailed(true);return;
    }
    const yes=await confirmAction(ui(
      'Dil değişince Metis yeniden açılır. Formlar temizlenir ve tekrar giriş yapman gerekebilir. İngilizce ön izlemede bazı ayrıntılar Türkçe kalır.',
      'Metis will reopen in Turkish. Forms will be cleared and you may need to sign in again.'
    ),ui('İngilizceye geç','Switch to Turkish'));
    if(!yes)return;
    try{saveLanguage(value);window.location.reload()}catch{setFailed(true)}
  }
  return <div className={login?'login-language':'language-picker'}>
    <label><Languages size={16} aria-hidden="true"/>
      <select aria-label="Dil / Language" value={language} onChange={e=>void apply(e.target.value as Language)}>
        <option lang="tr" value="tr">Türkçe</option><option lang="en" value="en">English · Preview</option>
      </select>
    </label>
    {failed&&<p role="alert">{ui('Dil değiştirilemedi. Açık düzenlemeleri kaydet ve cihaz depolamasını kontrol et.','Could not change language. Save open edits and check device storage.')}</p>}
  </div>
}
