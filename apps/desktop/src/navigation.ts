// Record links keep their original names so saved searches and reminders still resolve.
export const sections:Record<string,[string,string][]> = {
  Tasks:[['Tasks','Görevlerim'],['Projects','Projeler'],['Tasks:board','Pano'],['Tasks:focus','Odak'],['Tasks:stats','İstatistikler']],
  Habits:[['Habits','Alışkanlıklar'],['Habits:routines','Rutinler'],['Goals','Hedefler'],['Habits:repeat','Tekrarlayan görevler'],['Habits:metrics','Ölçümler'],['Habits:reviews','Değerlendirme'],['Habits:stats','İstatistikler']],
  Notes:[['Notes','Tüm notlar'],['Notes:pinned','Sabitlenenler'],['Notes:collections','Koleksiyonlar'],['Notes:archive','Arşiv'],['Notes:trash','Çöp kutusu']],
  Finance:[['Finance','Özet'],['Finance:transactions','İşlemler'],['Finance:salaries','Maaşlar'],['Finance:debts','Borçlar'],['Finance:accounts','Hesaplar'],['Finance:budgets','Bütçeler'],['Finance:reports','Raporlar'],['Finance:settings','Plan ayarları']],
  Files:[['Files','Tüm dosyalar'],['Files:people','Rehber'],['Files:links','Okuma listesi'],['Files:recent','Son kullanılanlar'],['Files:favorites','Favoriler'],['Files:trash','Çöp kutusu']],
};

export function sectionFor(route:string){
  const [page,mode]=route.split(':');
  const root=page==='Projects'?'Tasks':page==='Goals'?'Habits':page==='Automations'?'Settings':page;
  const tabs=sections[root]??[];
  const active=page==='Finance'&&mode==='record'?'Finance:transactions':
    tabs.find(([key])=>key===page+':'+mode)?.[0]??page;
  return {root,tabs,active};
}
