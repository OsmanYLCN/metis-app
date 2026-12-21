import {ui} from '../ui/language';
import {TemporalField} from '../ui/TemporalField';
import {useState} from 'react';
import {CalendarRange,ChartGantt,Grid2X2,CalendarDays, List, Plus, RefreshCw, Search, SlidersHorizontal, Table2, X} from 'lucide-react';
import type {Entry} from '../workspace/client';

const layouts = {list: [ui("Liste","List"), List], agenda: [ui("Ajanda","Agenda"), CalendarDays], table: [ui("Tablo","Table"), Table2], calendar:[ui("Takvim","Calendar"),CalendarRange],timeline:[ui("Zaman çizelgesi","Timeline"),ChartGantt],matrix:['Eisenhower',Grid2X2]} as const;
export type Layout = keyof typeof layouts;
const layoutKey = 'metis.tasks.layout';
export function readLayout(): Layout {
  try {
    const value = localStorage.getItem(layoutKey);
    if (value && Object.hasOwn(layouts,value)) return value as Layout;
  } catch { /* The selection still works without persistent storage. */ }
  return 'list';
}
const statuses = {all:ui("Tümü","All"), open:ui("Açık","Open"), done:ui("Tamamlanan","Completed")};
const dates = {all:ui("Tüm tarihler","All dates"), overdue:ui("Geciken","Overdue"), today:ui("Bugün","Today"), week:ui("7 gün içinde","Within 7 days"), none:ui("Tarihsiz","No date"), range:ui("Tarih aralığı","Date range")};
const priorities = {all:ui("Tüm öncelikler","All priorities"), critical:ui("Kritik","Critical"), highOnly:ui("Yüksek","High"), high:ui("Yüksek ve kritik","High and critical"), normal:'Normal', low:ui("Düşük","Low")};
const sorts = {due:ui("En yakın tarih","Earliest due"), latestDue:ui("En uzak tarih","Latest due"), priority:ui("Öncelik","Priority"), newest:ui("En yeni eklenen","Newest first"), oldest:ui("İlk eklenen","Oldest first")};
export type Filters = {
  status: keyof typeof statuses; date: keyof typeof dates; priority: keyof typeof priorities;
  project: string; sort: keyof typeof sorts; from: string; to: string;
};
export const clearFilters: Filters = {status:'all', date:'all', priority:'all', project:'all', sort:'due', from:'', to:''};
const options = (values:Record<string,string>) => Object.entries(values).map(([id,label]) =>
  <option key={id} value={id}>{label}</option>);

type Props = {
  layout: Layout; setLayout: (value:Layout)=>void;
  query: string; setQuery: (value:string)=>void;
  filters: Filters; setFilters: (value:Filters)=>void;
  projects: Entry[]; count: number; more: boolean;
  busy: boolean; locked: boolean; composing: boolean; onNew: ()=>void; refresh: ()=>void;
};

export function TaskTools({layout,setLayout,query,setQuery,filters,setFilters,projects,count,more,busy,locked,composing,onNew,refresh}:Props) {
  const [draft,setDraft] = useState<Filters|null>(null);
  function apply(next:Filters) { setFilters(next); setDraft(null); }
  function reset() { setQuery(''); apply(clearFilters); }
  const project = filters.project === 'none' ? ui("Projesiz","No project") : projects.find(p=>p.id===filters.project)?.title || ui("Bağlı proje","Linked project");
  const date = filters.date === 'range' ? [filters.from,filters.to].map(d=>d.split('-').reverse().join('.')).join(' – ') : dates[filters.date];
  const active = ([
    ['status',statuses[filters.status]], ['date',date], ['project',project], ['priority',priorities[filters.priority]]
  ] as const).filter(([key])=>filters[key]!=='all');
  const invalidRange = draft?.date==='range' && draft.from > draft.to && !!draft.to;
  return <>
    <div className="task-tools">
      <div className="task-layouts" role="group" aria-label={ui("Görev görünümü","Task view")}>
        {(Object.keys(layouts) as Layout[]).map(key=>{
          const [label,Icon] = layouts[key];
          return <button key={key} aria-pressed={layout===key} disabled={locked} onClick={()=>{
            setLayout(key);
            try {localStorage.setItem(layoutKey,key)} catch { /* Session only */ }
          }}><Icon size={16}/>{label}</button>;
        })}
      </div>
      <label className="search-field"><Search size={16}/><input aria-label={ui("Görevlerde ara","Search tasks")} type="search" placeholder={ui("Görevlerde ara","Search tasks")}
        disabled={locked} maxLength={200} value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <button className="task-filter-toggle" disabled={locked} aria-controls="task-filters" aria-expanded={!!draft}
        onClick={()=>setDraft(draft ? null : filters)}><SlidersHorizontal size={16}/>{ui("Filtre","Filter")}{active.length>0&&<small>{active.length}</small>}</button>
      <button className="primary-button" disabled={busy||locked} onClick={onNew} aria-expanded={composing}>
        <Plus size={17}/>{ui("Yeni görev","New task")}</button>
    </div>
    {draft && <form id="task-filters" aria-label={ui("Görev filtreleri","Task filters")} onSubmit={e=>{e.preventDefault();if(!invalidRange)apply(draft)}}
      onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setDraft(null)}}}>
      <fieldset className="task-filters" disabled={locked}>
        <label>{ui("Durum","Status")}<select value={draft.status} onChange={e=>{
          const status=e.target.value as Filters['status'];
          setDraft({...draft,status,date:status==='done'&&draft.date==='overdue'?'all':draft.date});
        }}>{options(statuses)}</select></label>
        <label>{ui("Tarih","Date")}<select value={draft.date} onChange={e=>{
          const date=e.target.value as Filters['date'];
          setDraft({...draft,date,status:date==='overdue'?'open':draft.status});
        }}>{options(dates)}</select></label>
        <label>{ui("Proje","Project")}<select value={draft.project} onChange={e=>setDraft({...draft,project:e.target.value})}>
          <option value="all">{ui("Tüm projeler","All projects")}</option><option value="none">{ui("Projesiz","No project")}</option>
          {!['none','all'].includes(draft.project)&&!projects.some(p=>p.id===draft.project)&&<option value={draft.project}>{ui("Bağlı proje","Linked project")}</option>}
          {projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
        </select></label>
        <label>{ui("Öncelik","Priority")}<select value={draft.priority} onChange={e=>setDraft({...draft,priority:e.target.value as Filters['priority']})}>{options(priorities)}</select></label>
        {layout!=='agenda'&&<label>{ui("Sırala","Sort")}<select value={draft.sort} onChange={e=>setDraft({...draft,sort:e.target.value as Filters['sort']})}>
          {options(sorts)}
        </select></label>}
        {draft.date==='range'&&<>
          <label>{ui("Başlangıç","Start")}<TemporalField type="date" required max="9999-12-31" value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value})}/></label>
          <label>{ui("Bitiş","End")}<TemporalField type="date" required max="9999-12-31" value={draft.to} onChange={e=>setDraft({...draft,to:e.target.value})}/></label>
        </>}
      </fieldset>
      <div className="task-filter-actions">
        <button type="button" className="text-button" disabled={locked} onClick={reset}>{ui("Filtreleri temizle","Clear filters")}</button>
        {invalidRange&&<span role="alert">{ui("Bitiş tarihi başlangıçtan önce olamaz.","End date cannot precede start date.")}</span>}
        <button type="button" className="text-button" onClick={()=>setDraft(null)}>{ui("Vazgeç","Cancel")}</button>
        <button className="primary-button" disabled={locked||invalidRange}>{ui("Uygula","Apply")}</button>
      </div>
    </form>}
    <div className="task-summary">
      <span aria-live="polite">{count}{more?'+':''} {ui("görev","tasks")}</span>
      {active.map(([key,value])=><button disabled={locked} key={key} aria-label={value+ui(" filtresini kaldır"," remove filter")} title={value}
        onClick={()=>apply({...filters,[key]:'all'})}><span>{value}</span><X size={12}/></button>)}
      {filters.sort!=='due'&&layout!=='agenda'&&<button disabled={locked} onClick={()=>apply({...filters,sort:'due'})}>{sorts[filters.sort]}<X size={12}/></button>}
      {(active.length>1||query)&&<button className="task-clear" disabled={locked} onClick={reset}>{ui("Tümünü temizle","Clear all")}</button>}
      <button className="task-refresh" aria-label={ui("Listeyi yenile","Refresh list")} title={ui("Listeyi yenile","Refresh list")} disabled={busy||locked} onClick={refresh}><RefreshCw size={15}/></button>
    </div>
  </>;
}
