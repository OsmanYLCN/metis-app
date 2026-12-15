import {defaults, type Layout,type Widget,type Shortcut} from './preferences';

type Preset={title:string;description:string;menu:string[];sections:Widget[];actions:Shortcut[];quick:Layout['quick']};
export const presets:Preset[]=[
  {title:'Kişisel',description:'Planlar, notlar ve alışkanlıklar',menu:defaults.pinned,
    sections:['dayProgress','agenda','habits','recentNotes','weekly','dates','today','reminders'],actions:defaults.actions,quick:'task'},
  {title:'İş',description:'Projeler, teslimler ve toplantılar',menu:['Tasks','Calendar','Notes','Files'],
    sections:['today','dates','progress','projects','overdue','weekly','recentNotes','files'],actions:['Tasks:new','Tasks:board','Projects:new','Calendar'],quick:'task'},
  {title:'Öğrenci',description:'Ders notları ve ödevler',menu:['Notes','Calendar','Tasks','Files','Habits'],
    sections:['recentNotes','dates','weekly','agenda','files','goals','today'],actions:['Notes:new','Tasks:new','Calendar','Files'],quick:'note'},
  {title:'Finans',description:'Bütçe, hareketler ve tarihler',menu:['Finance','Calendar','Notes'],
    sections:['finance','dates','agenda','reminders','today'],actions:['Finance','Calendar','Notes:new'],quick:'note'},
  {title:'Günlük planlama',description:'Bugün ve önündeki hafta',menu:['Calendar','Tasks','Habits','Notes'],
    sections:['dayProgress','today','agenda','weekly','habits','reminders'],actions:['Tasks:new','Calendar:new','Habits'],quick:'event'},
  {title:'Minimal',description:'Bugünün planı ve notlar',menu:['Tasks','Notes'],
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
  const hello=layout.salutation.trim()||(!layout.timed?'Merhaba':hour<5?'İyi geceler':hour<12?'Günaydın':hour<18?'İyi günler':hour<22?'İyi akşamlar':'İyi geceler');
  return name?hello+', '+name:hello;
}
export const messages=[
  'Bugün kendine de zaman ayır.', 'İlk adım için küçük bir iş seç.', 'Bugün neyi bitirmek seni rahatlatır?',
  'Önce en önemli işine yer aç.', 'Kısa bir mola için takviminde yer var mı?', 'Bu hafta neleri başardığını hatırla.', 'Bugün yeni bir fikre yer aç.',
];
