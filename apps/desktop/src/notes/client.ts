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
 catch(e){throw new Error(e==='conflict'?'Not başka bir yerde değişmiş. Taslağın korunuyor; yeniden açıp güncel sürümle karşılaştır.':e==='notFound'?'Not artık bu cihazda bulunamıyor. Listeyi yenile.':'İşlem tamamlanamadı. Başlık, etiket ve içerik sınırlarını kontrol et. Dosyadan aktarım UTF-8 Markdown/metin içindir.');}
}
export const templates=[
 {name:'Boş not',title:'',body:''},
 {name:'Toplantı',title:'Toplantı notu',body:'# Toplantı\n\n## Gündem\n- \n\n## Kararlar\n- \n\n## Aksiyonlar\n- [ ] \n'},
 {name:'Günlük',title:'Günlük',body:'# Bugün\n\n## Odak\n\n## Aklımdakiler\n\n## Günün değerlendirmesi\n'},
 {name:'Araştırma',title:'Araştırma notu',body:'# Araştırma\n\n## Soru\n\n## Bulgular\n\n## Kaynaklar\n- [Kaynak](https://example.com)\n\n## Sonraki adım\n- [ ] \n'},
 {name:'Bilgi arşivi',title:'Bilgi notu',body:'# Konu\n\n## Kısa özet\n\n## Önemli noktalar\n- \n\n## Kaynaklar\n\n## İlgili sayfalar\n'},
];
export const describeLibrary=(v:unknown)=>{const m=v as Library;return `${m.collection||'Koleksiyonsuz'} · ${m.tags.join(', ')||'Etiketsiz'} · ${m.lifecycle==='active'?'Aktif':m.lifecycle==='archived'?'Arşiv':'Çöp kutusu'}`};
