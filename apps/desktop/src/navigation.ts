import {ui} from './ui/language';
// Record links keep their original names so saved searches and reminders still resolve.
export const sections:Record<string,[string,string][]> = {
  Tasks:[['Tasks',ui("Görevlerim","My tasks")],['Projects',ui("Projeler","Projects")],['Tasks:board',ui("Pano","Board")],['Tasks:focus',ui("Odak","Focus")],['Tasks:stats',ui("İstatistikler","Statistics")]],
  Habits:[['Habits',ui("Alışkanlıklar","Habits")],['Habits:routines',ui("Rutinler","Routines")],['Goals',ui("Hedefler","Goals")],['Habits:repeat',ui("Tekrarlayan görevler","Recurring tasks")],['Habits:metrics',ui("Ölçümler","Measurements")],['Habits:reviews',ui("Değerlendirme","Review")],['Habits:stats',ui("İstatistikler","Statistics")]],
  Notes:[['Notes',ui("Tüm notlar","All notes")],['Notes:pinned',ui("Sabitlenenler","Pinned")],['Notes:collections',ui("Koleksiyonlar","Collections")],['Notes:archive',ui("Arşiv","Archive")],['Notes:trash',ui("Çöp kutusu","Trash")]],
  Finance:[['Finance',ui("Özet","Summary")],['Finance:transactions',ui("İşlemler","Transactions")],['Finance:salaries',ui("Maaşlar","Salaries")],['Finance:debts',ui("Borçlar","Debts")],['Finance:accounts',ui("Hesaplar","Accounts")],['Finance:budgets',ui("Bütçeler","Budgets")],['Finance:reports',ui("Raporlar","Reports")],['Finance:settings',ui("Plan ayarları","Plan settings")]],
  Files:[['Files',ui("Tüm dosyalar","All files")],['Files:people',ui("Rehber","Contacts")],['Files:links',ui("Okuma listesi","Reading list")],['Files:recent',ui("Son kullanılanlar","Recent")],['Files:favorites',ui("Favoriler","Favorites")],['Files:trash',ui("Çöp kutusu","Trash")]],
};

export function sectionFor(route:string){
  const [page,mode]=route.split(':');
  const root=page==='Projects'?'Tasks':page==='Goals'?'Habits':page==='Automations'?'Settings':page;
  const tabs=sections[root]??[];
  const active=page==='Finance'&&mode==='record'?'Finance:transactions':
    tabs.find(([key])=>key===page+':'+mode)?.[0]??page;
  return {root,tabs,active};
}
