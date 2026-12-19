import type {TaskOwner} from '../tasks/client';
import {desktopSessionReady} from './session';
export type Preferences={dailyDigest:boolean;weeklyDigest:boolean;repeatDaily:boolean;advanceDays:number;notifications:boolean;reminders:boolean;automationMessages:boolean;quiet:boolean;quietStart:string;quietEnd:string;timeZone:string;dailyAt:string;leadMinutes:number;preview:boolean;closeToTray:boolean};
export type Receipt={id:string;kind:string;title:string;status:'queued'|'failed'|'attempting';attempts:string;at:string};
export type Config={preferences:Preferences;digest:string;history:Receipt[]};
export type Status={paused:boolean;lastCheck:number;error:string;trayAvailable:boolean;development:boolean;report:null|{quiet:boolean;notificationsQueued:number;automation:{created:number;blocked:number};cadence:{created:number;blocked:number}}};
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{
 await desktopSessionReady();
 if(!window.__TAURI__)throw new Error('Bu ayarlar Windows uygulamasında kullanılabilir.');
 try{return await window.__TAURI__.core.invoke(command,{owner,...args}) as T;}
 catch(e){throw new Error(e==='conflict'?'Oturum veya ayarlar değişti. Yenile ve tekrar dene.':e==='invalidInput'?'Saatleri ve saat dilimini kontrol et. Deneme için bildirimleri aç, sessiz saatleri ve duraklatmayı kapatıp kaydet.':'İşlem tamamlanamadı. Oturumu ve yerel veri alanını kontrol et.');}
}
