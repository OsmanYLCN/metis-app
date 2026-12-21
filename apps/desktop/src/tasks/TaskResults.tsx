import {dateLocale,ui} from '../ui/language';
import {laneLabel,stageName} from './planner';
import {Fragment, type ReactNode} from 'react';
import {ArrowDown, ArrowUp, Check, ChevronRight, Flag, Plus} from 'lucide-react';
import type {Task,CloudStatus} from './client';
import type {Layout,Filters} from './TaskTools';
import type {Entry} from '../workspace/client';

const longDate = new Intl.DateTimeFormat(dateLocale,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
function dateText(date:string, today:string, tomorrow:string) {
  if(date===today) return ui("Bugün","Today");
  if(date===tomorrow) return ui("Yarın","Tomorrow");
  return new Date(date+'T12:00:00').toLocaleDateString(dateLocale,{
    day:'numeric',month:'short',year:date.slice(0,4)===today.slice(0,4)?undefined:'numeric'
  });
}
type Props = {
  pick:(t:Task)=>ReactNode; layout: Layout; tasks: Task[]; projects: Entry[]; cloud:Record<string,CloudStatus>;
  today:string; tomorrow:string; locked:boolean; sort:Filters['sort'];
  context?:(event:React.MouseEvent|React.KeyboardEvent,task:Task)=>void;
  onSort:(value:Filters['sort'])=>void; onToggle:(task:Task)=>void; onOpen:(task:Task)=>void;
  onNew:(date:string)=>void; actions:(task:Task)=>ReactNode; editor:(task:Task)=>ReactNode;
};

export function TaskResults({pick,layout,tasks,projects,cloud,today,tomorrow,locked,sort,context,onSort,onToggle,onOpen,onNew,actions,editor}:Props) {
  function menu(task:Task){
    if(locked||!context)return {};
    return {onContextMenu:(e:React.MouseEvent)=>context(e,task),
      onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))context(e,task)}};
  }
  const projectNames = new Map(projects.map(p=>[p.id,p.title]));
  function title(task:Task) {
    const phase = cloud[task.id]?.phase;
    return <div className="task-name">
      {pick(task)}<label className="task-check">
        <input type="checkbox" checked={task.completed}
          disabled={locked||phase==='pendingRename'||phase==='pendingDelete'||phase==='conflict'}
          onChange={()=>onToggle(task)} aria-label={task.title+(task.completed?ui(": yeniden aç",": reopen"):': tamamla')}/>
        <Check size={13} strokeWidth={3}/>
      </label>
      <button className="task-open" disabled={locked} title={ui("Ayrıntıları aç","Open details")} onClick={()=>onOpen(task)}>{task.title}</button>
      {task.planning&&<span className="c1-hints">
        {task.planning.group&&<small>{task.planning.group}</small>}
        {!task.completed&&(task.planning.status||task.planning.stage!=='todo')&&<small>{task.planning?.status||laneLabel(stageName(task))}</small>}
        {task.planning.steps>0&&<small>✓ {task.planning.done}/{task.planning.steps}</small>}
        {task.planning.minutes>0&&<small>{task.planning.minutes} {ui("dk","min")}</small>}
        {task.planning.files>0&&<small>{task.planning.files} {ui("ek","attachments")}</small>}
      </span>}
      {phase==='conflict'&&<span className="small-tag">{ui("Çakışma","Conflict")}</span>}
    </div>;
  }
  function project(task:Task) {
    const text = task.projectId && (projectNames.get(task.projectId) || ui("Bağlı proje","Linked project"));
    return text ? <span className="task-project" title={text}>{text}</span> : null;
  }
  function date(task:Task) {
    const d = task.dueDate;
    return d && <time dateTime={d} title={longDate.format(new Date(d+'T12:00:00'))}
      className={!task.completed&&d<today?'late':d===today?'today':''}>{dateText(d,today,tomorrow)}</time>;
  }
  function priority(task:Task) {
    return <span className="task-priority" data-rank={task.priority}>
      <Flag size={13}/>{['Normal',ui("Düşük","Low"),ui("Yüksek","High"),ui("Kritik","Critical")][task.priority]}
    </span>;
  }
  function row(task:Task) {
    return <li key={task.id} {...menu(task)} className={task.completed?'is-complete':''}>
      {title(task)}
      <div className="task-facts">{project(task)}{task.priority!==0&&priority(task)}{layout==='list'&&date(task)}</div>
      {actions(task)}{editor(task)}
    </li>;
  }
  if(layout==='agenda') {
    // Native due-date order keeps groups contiguous, including across pages.
    const groups = new Map<string,Task[]>();
    for(const task of tasks) {
      const day = task.dueDate || '';
      if(!groups.has(day))groups.set(day,[]);
      groups.get(day)!.push(task);
    }
    return <div className="task-agenda">{Array.from(groups,([day,items])=>
      <section key={day}>
        <details open>
          <summary><ChevronRight size={15}/>
            {day===today?ui("Bugün · ","Today · "):day===tomorrow?ui("Yarın · ","Tomorrow · "):''}
            {day?longDate.format(new Date(day+'T12:00:00')):ui("Tarihsiz","No date")}
            <small>{items.length}</small>
          </summary>
          <ul className="task-lines">{items.map(row)}</ul>
        </details>
        <button className="icon-button" title={ui("Görev ekle","Add task")} aria-label={(day||'Tarihsiz')+ui(" için görev ekle"," add task")}
          disabled={locked} onClick={()=>onNew(day)}><Plus size={16}/></button>
      </section>
    )}</div>;
  }
  if(layout==='table') {
    const descending=sort==='latestDue'||sort==='newest';
    const Direction=descending?ArrowDown:ArrowUp;
    function heading(label:string,first:Filters['sort'],second?:Filters['sort']) {
      const active=sort===first||sort===second;
      return <th scope="col" aria-sort={active?(descending||sort==='priority'?'descending':'ascending'):'none'}>
        <button disabled={locked} onClick={()=>onSort(sort===first?(second||'due'):first)}>
          {label}{active&&(sort==='priority'?<ArrowDown size={13}/>:<Direction size={13}/>)}
        </button>
      </th>;
    }
    return <div className="task-sheet"><table aria-label={ui("Görev tablosu","Task table")}>
      <thead><tr><th scope="col">{ui("Görev","Task")}</th><th scope="col">{ui("Proje","Project")}</th>{heading(ui("Son tarih","Due date"),'due','latestDue')}
        {heading(ui("Öncelik","Priority"),'priority')}{heading(ui("Eklenme","Created"),'newest','oldest')}<th scope="col" aria-label={ui("İşlemler","Transactions")}/></tr></thead>
      <tbody>{tasks.map(task=>{
        const form=editor(task);
        return <Fragment key={task.id}>
        <tr {...menu(task)} className={task.completed?'is-complete':''}>
          <td>{title(task)}</td><td>{project(task)||'—'}</td><td>{date(task)||'—'}</td><td>{priority(task)}</td>
          <td><time dateTime={task.createdAt}>{new Date(task.createdAt).toLocaleDateString(dateLocale)}</time></td>
          <td>{actions(task)}</td>
        </tr>
        {form&&<tr><td colSpan={6}>{form}</td></tr>}
        </Fragment>;
      })}</tbody>
    </table></div>;
  }
  return <ul className="task-lines">{tasks.map(row)}</ul>;
}
