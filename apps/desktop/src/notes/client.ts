import {ui} from '../ui/language';
import {pack,unpackRecord,type Page,type PageRow} from './pages';
import {invokeLocal} from '../storage/localCommit';
import type {TaskOwner} from '../tasks/client';
export type Library={collection:string;tags:string[];lifecycle:'active'|'archived'|'trashed'};
export type Note={page?:Page;title:string;body:string;state:'active';pinned:boolean;library:Library};
export type NoteRecord={id:string;payload:Note;digest:string;history?:{id:string;payload:Note;at:string;version:number}[]};
export type NotePage={pages?:PageRow[];items:{id:string;title:string;excerpt:string;pinned:boolean;updatedAt:string;library:Library}[];total:number;hasMore:boolean;collections:string[];tags:string[]};
export const blank=():Note=>({title:'',body:'',state:'active',pinned:false,library:{collection:'',tags:[],lifecycle:'active'}});
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{
 try{
  if(command==='notes_save')args={...args,payload:pack(args.payload as Note)};
  if(command==='notes_export'){const {page,...payload}=args.payload as Note;args={...args,payload}}
  const result=await invokeLocal(command,{owner,...args});
  return (command==='notes_get'||command==='notes_save'?unpackRecord(result as NoteRecord):result) as T;
 }
 catch(e){throw new Error(e==='conflict'?ui("Not başka bir yerde değişmiş. Taslağın korunuyor; yeniden açıp güncel sürümle karşılaştır.","Note changed elsewhere. Draft kept. Reopen and compare."):e==='notFound'?ui("Not artık bu cihazda bulunamıyor. Listeyi yenile.","Note missing on this device. Refresh."):ui("İşlem tamamlanamadı. Başlık, etiket ve içerik sınırlarını kontrol et. Dosyadan aktarım UTF-8 Markdown/metin içindir.","Check title, tags and content limits. Import UTF-8 Markdown or text."));}
}
export const templates=[
 {name:ui("Boş not","Blank note"),title:'',body:''},
 {name:ui("Toplantı","Meeting"),title:ui("Toplantı notu","Meeting note"),body:ui("# Toplantı\n\n## Gündem\n- \n\n## Kararlar\n- \n\n## Aksiyonlar\n- [ ] \n","# Meeting\n\n## Agenda\n- \n\n## Decisions\n- \n\n## Actions\n- [ ] \n")},
 {name:ui("Günlük","Daily"),title:ui("Günlük","Daily"),body:ui("# Bugün\n\n## Odak\n\n## Aklımdakiler\n\n## Günün değerlendirmesi\n","# Today\n\n## Focus\n\n## Thoughts\n\n## Reflection\n")},
 {name:ui("Araştırma","Research"),title:ui("Araştırma notu","Research note"),body:ui("# Araştırma\n\n## Soru\n\n## Bulgular\n\n## Kaynaklar\n- [Kaynak](https://example.com)\n\n## Sonraki adım\n- [ ] \n","# Research\n\n## Question\n\n## Findings\n\n## Sources\n- [Source](https://example.com)\n\n## Next step\n- [ ] \n")},
 {name:ui("Bilgi arşivi","Knowledge base"),title:ui("Bilgi notu","Reference note"),body:ui("# Konu\n\n## Kısa özet\n\n## Önemli noktalar\n- \n\n## Kaynaklar\n\n## İlgili sayfalar\n","# Topic\n\n## Brief summary\n\n## Key points\n- \n\n## Sources\n\n## Related pages\n")},
];
export const describeLibrary=(v:unknown)=>{const m=v as Library;return `${m.collection||'Koleksiyonsuz'} · ${m.tags.join(', ')||'Etiketsiz'} · ${m.lifecycle==='active'?ui("Aktif","Active"):m.lifecycle==='archived'?ui("Arşiv","Archive"):ui("Çöp kutusu","Trash")}`};
