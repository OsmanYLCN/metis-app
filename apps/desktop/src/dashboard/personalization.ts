import {ui} from '../ui/language';
import {defaults, type Layout,type Widget,type Shortcut} from './preferences';

type Preset={title:string;description:string;menu:string[];sections:Widget[];actions:Shortcut[];quick:Layout['quick']};
export const presets:Preset[]=[
  {title:ui("Kişisel","Personal"),description:ui("Planlar, notlar ve alışkanlıklar","Plans, notes and habits"),menu:defaults.pinned,
    sections:['dayProgress','agenda','habits','recentNotes','weekly','dates','today','reminders'],actions:defaults.actions,quick:'task'},
  {title:ui("İş","Work"),description:ui("Projeler, teslimler ve toplantılar","Projects, deadlines and meetings"),menu:['Tasks','Calendar','Notes','Files'],
    sections:['today','dates','progress','projects','overdue','weekly','recentNotes','files'],actions:['Tasks:new','Tasks:board','Projects:new','Calendar'],quick:'task'},
  {title:ui("Öğrenci","Student"),description:ui("Ders notları ve ödevler","Class notes and assignments"),menu:['Notes','Calendar','Tasks','Files','Habits'],
    sections:['recentNotes','dates','weekly','agenda','files','goals','today'],actions:['Notes:new','Tasks:new','Calendar','Files'],quick:'note'},
  {title:ui("Finans","Finance"),description:ui("Bütçe, hareketler ve tarihler","Budget, transactions and dates"),menu:['Finance','Calendar','Notes'],
    sections:['finance','dates','agenda','reminders','today'],actions:['Finance','Calendar','Notes:new'],quick:'note'},
  {title:ui("Günlük planlama","Daily planning"),description:ui("Bugün ve önündeki hafta","Today and the week ahead"),menu:['Calendar','Tasks','Habits','Notes'],
    sections:['dayProgress','today','agenda','weekly','habits','reminders'],actions:['Tasks:new','Calendar:new','Habits'],quick:'event'},
  {title:'Minimal',description:ui("Bugünün planı ve notlar","Today’s plan and notes"),menu:['Tasks','Notes'],
    sections:['today','notes'],actions:['Tasks:new','Notes:new'],quick:'task'},
];
export function withPreset(layout:Layout,preset?:Preset):Layout {
  if(!preset)return layout;
  const sections:Widget[]=layout.favorites.length?['favorites',...preset.sections]:preset.sections;
  const rest=defaults.order.filter(k=>!sections.includes(k));
  return {...layout,start:'Dashboard',pinned:preset.menu,actions:preset.actions,quick:preset.quick,showShortcuts:true,
    wide:['metrics','favorites'],hidden:rest,order:[...sections,...rest],hideEmpty:true,timed:true,personalGreeting:true};
}
export function greeting(layout:Layout,firstName:string,hour:number){
  const name=layout.displayName.trim()||firstName;
  const hello=layout.salutation.trim()||(!layout.timed?ui("Merhaba","Hello"):hour<5?ui("İyi geceler","Good night"):hour<12?ui("Günaydın","Good morning"):hour<18?ui("İyi günler","Good afternoon"):hour<22?ui("İyi akşamlar","Good evening"):ui("İyi geceler","Good night"));
  return name?hello+', '+name:hello;
}
export const messages=[
  ui("Bugün kendine de zaman ayır.","Make time for yourself today."), ui("İlk adım için küçük bir iş seç.","Pick a small task to get started."), ui("Bugün neyi bitirmek seni rahatlatır?","What would you feel good about finishing today?"),
  ui("Önce en önemli işine yer aç.","Make time for your most important task first."), ui("Kısa bir mola için takviminde yer var mı?","Is there room for a short break today?"), ui("Bu hafta neleri başardığını hatırla.","Look back at what you achieved this week."), ui("Bugün yeni bir fikre yer aç.","Make room for a new idea today."),
];
