import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadEnv} from 'vite';
import {apiOrigin,localApi} from '../apps/desktop/src/api/origin.mjs';
import {checkVersion} from './desktop-version.mjs';
import {checkDesktopCommands} from './desktop-commands.mjs';
import {windowsConfig} from './windows-release.mjs';

export function budget(bill,month){
  if(bill?.month!==month||!Number.isSafeInteger(bill.limit)||bill.limit<=0)return 'missing';
  const charges=['server','database','storage','backup','email','assistant','other'].map(k=>bill[k]);
  if(charges.some(n=>!Number.isSafeInteger(n)||n<0))return 'missing';
  const percent=100*charges.reduce((total,n)=>total+n,0)/bill.limit;
  return percent>=100?'over':percent>=80?'warning':'ok';
}
export const acceptance={
  https:'Merkezi HTTPS, kimlik ve güvenli günlükler',
  database:'Canlı rol ve geçiş denetimi',
  mail:'SMTP ve parola sıfırlama kodu',
  storage:'Özel R2, kota, kesinti ve dosya bütünlüğü',
  backup:'Yedek, ayrı ortamda geri yükleme ve saklama',
  monitoring:'Bakım, alarm ve maliyet bildirimleri',
  accounts:'İki hesapta ayrım, MFA ve oturum iptali',
  devices:'İki cihazda çevrimdışı değişiklik ve çakışma',
  installer:'Temiz kurulum, imzalı güncelleme ve kaldırma',
  accessibility:'Ekran okuyucu, Windows ölçekleri ve dil',
  feedback:'Kullanıcı geri bildirimi ve son inceleme'
};
export function pending(report,version){
  return Object.keys(acceptance).filter(k=>report?.version!==version||report?.checks?.[k]!==true);
}
const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
function optional(path){
  if(!existsSync(new URL(path,root)))return null;
  try{return JSON.parse(read(path))}catch{return null}
}
function run(){
  const version=checkVersion();
  checkDesktopCommands();
  const env=loadEnv('production',fileURLToPath(new URL('apps/desktop/',root)),'VITE_');
  console.log('Metis Pre '+version+' · yerel yayın kontrolü');
  const blockers=[];
  const verify=(label,fn)=>{
    let ok=false;
    try{ok=!!fn()}catch{/* Never print configuration, tokens or local paths. */}
    console.log((ok?'[OK] ':'[ ] ')+label);
    if(!ok)blockers.push(label);
  };
  verify('Sürüm notları',()=>read('releases/'+version+'.txt').trim());
  verify('Supabase genel ayarları',()=>/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(env.VITE_SUPABASE_URL)&&
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY));
  verify('Merkezi API adresi',()=>apiOrigin(env.VITE_METIS_API_URL)!==localApi);
  verify('Yayın adresi ve imza ayarları',()=>windowsConfig(process.env,true));
  const report=optional('work/acceptance.json');
  const bill=budget(optional('work/budget.json'),new Date().toISOString().slice(0,7));
  verify('Aylık maliyet kontrolü · '+bill,()=>bill==='ok'||bill==='warning');
  if(bill==='warning')console.log('Aylık bütçenin en az %80’i kullanıldı.');
  const todo=pending(report,version);
  for(const key of todo)console.log('[ ] '+acceptance[key]);
  console.log('Açık kontrol sayısı: '+(blockers.length+todo.length));
  if(blockers.length||todo.length)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run();
