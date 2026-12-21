import {dateLocale,ui} from '../ui/language';
import {useRef, useState, type InputHTMLAttributes} from 'react';
import {CalendarDays, ChevronLeft, ChevronRight, Clock3} from 'lucide-react';
import {showPopup} from './Interactions';

const pad=(n:number)=>String(n).padStart(2,'0');
const isoMonth=(year:number,month:number)=>String(year).padStart(4,'0')+'-'+pad(month);
const months=Array.from({length:12},(_,i)=>new Date(2020,i,1).toLocaleDateString(dateLocale,{month:'long'}));
const numbers=(n:number)=>Array.from({length:n},(_,i)=>pad(i));

export function openTemporalPicker(field:HTMLInputElement|null,anchor:HTMLElement){
  if(!field||field.matches(':disabled')||field.readOnly)return;
  const label=field.type==='time'?ui("Saat seç","Choose time"):field.type==='month'?ui("Ay seç","Choose month"):ui("Tarih seç","Choose date");
  showPopup({kind:'picker',label,anchor:anchor.getBoundingClientRect(),content:close=>
    <Picker field={field} choose={value=>{
      close();
      if(!field.isConnected||field.matches(':disabled')||field.readOnly)return;
      // Use the native setter so controlled inputs and ordinary forms both receive the edit.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,value);
      field.dispatchEvent(new Event('input',{bubbles:true}));
      field.dispatchEvent(new Event('change',{bubbles:true}));
    }}/>});
}

function Picker({field,choose}:{field:HTMLInputElement;choose:(value:string)=>void}){
  const now=new Date();
  const today=isoMonth(now.getFullYear(),now.getMonth()+1)+'-'+pad(now.getDate());
  const clock=pad(now.getHours())+':'+pad(now.getMinutes());
  const monthOnly=field.type==='month';
  const time=field.type==='time';
  const current=time?clock:monthOnly?today.slice(0,7):today;
  const allowed=(v:string)=> (!field.min||v>=field.min)&&(!field.max||v<=field.max);
  const initial=field.value||current;
  const [value,setValue]=useState(allowed(initial)?initial:initial<field.min?field.min:field.max);
  const [y,m]=value.split('-').map(Number);
  const month=value.slice(0,7);
  const start=new Date((time?today.slice(0,7):month)+'-01T12:00:00');
  const offset=(start.getDay()+6)%7;
  start.setMonth(start.getMonth()+1,0);
  const days=start.getDate();
  function available(first:string){
    return (!field.min||first>=field.min.slice(0,first.length))&&(!field.max||first<=field.max.slice(0,first.length));
  }
  function step(delta:number){
    const index=(y-1)*12+m-1+(monthOnly?12:1)*delta;
    const target=isoMonth(Math.floor(index/12)+1,index%12+1);
    const valid=index>=0&&index<9999*12&&available(monthOnly?target.slice(0,4):target);
    return <button type="button" disabled={!valid} aria-label={(delta<0?ui("Önceki ","Previous "):ui("Sonraki ","Next "))+(monthOnly?ui("yıl","year"):ui('ay','month'))}
      onClick={()=>setValue(target)}>{delta<0?<ChevronLeft size={16}/>:<ChevronRight size={16}/>}</button>;
  }
  return <>
    {time?<div className="metis-clock">
      <select aria-label={ui("Saat","Time")} value={value.slice(0,2)} onChange={e=>setValue(e.target.value+value.slice(2))}>
        {numbers(24).map(n=><option key={n}>{n}</option>)}
      </select>∶
      <select aria-label={ui("Dakika","Minutes")} value={value.slice(3,5)} onChange={e=>setValue(value.slice(0,3)+e.target.value)}>
        {numbers(60).map(n=><option key={n}>{n}</option>)}
      </select>
    </div>:<>
      <header>{step(-1)}
        {!monthOnly&&<select aria-label={ui("Ay","Month")} value={m} onChange={e=>setValue(isoMonth(y,Number(e.target.value)))}>
          {months.map((name,i)=><option key={name} disabled={!available(isoMonth(y,i+1))} value={i+1}>{name}</option>)}
        </select>}
        <input aria-label={ui("Yıl","Year")} type="number" key={y} min={1} max={9999} defaultValue={y}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
          onBlur={e=>{
            const year=e.currentTarget.valueAsNumber;
            if(!Number.isInteger(year)||year<1||year>9999||!available(String(year).padStart(4,'0'))){e.target.value=String(y);return}
            const next=isoMonth(year,m);
            setValue(available(next)?next:(next<field.min?field.min:field.max).slice(0,7));
          }}/>
        {step(1)}</header>
      <div className={monthOnly?'metis-months':'metis-days'}>
        {monthOnly?months.map((name,i)=>{
          const v=isoMonth(y,i+1);
          return <button key={v} disabled={!allowed(v)} aria-pressed={field.value===v} onClick={()=>choose(v)}>{name}</button>;
        }):<>
          {[ui("Pt","Mo"),ui("Sa","Tu"),ui("Ça","We"),ui("Pe","Th"),ui("Cu","Fr"),ui("Ct","Sa"),ui('Pz','Su')].map(day=><small key={day}>{day}</small>)}
          {Array.from({length:days},(_,i)=>{
            const v=month+'-'+pad(i+1);
            return <button key={v} aria-label={v} aria-current={v===today?'date':undefined} aria-pressed={field.value===v}
              style={i?undefined:{gridColumnStart:offset+1}} disabled={!allowed(v)} onClick={()=>choose(v)}>{i+1}</button>;
          })}
        </>}
      </div>
    </>}
    <footer>
      {!field.required&&field.value&&field.tabIndex>=0&&<button onClick={()=>choose('')}>{ui("Temizle","Clear")}</button>}
      <button disabled={!allowed(current)} onClick={()=>choose(current)}>{time?ui("Şimdi","Now"):monthOnly?ui("Bu ay","This month"):ui("Bugün","Today")}</button>
      {time&&<button className="primary-button" disabled={!allowed(value)} onClick={()=>choose(value)}>{ui("Uygula","Apply")}</button>}
    </footer>
  </>;
}

export function TemporalField(props:InputHTMLAttributes<HTMLInputElement>){
  const input=useRef<HTMLInputElement>(null);
  const Icon=props.type==='time'?Clock3:CalendarDays;
  return <span className="metis-field">
    <input {...props} ref={input} onKeyDown={e=>{
      props.onKeyDown?.(e);
      if(!e.defaultPrevented&&e.altKey&&e.key==='ArrowDown'){e.preventDefault();openTemporalPicker(input.current,e.currentTarget)}
    }}/>
    <button type="button" aria-haspopup="dialog" aria-label={props.type==='time'?ui("Saat seç","Choose time"):props.type==='month'?ui("Ay seç","Choose month"):ui("Tarih seç","Choose date")}
      disabled={props.disabled||props.readOnly} onClick={e=>openTemporalPicker(input.current,e.currentTarget.parentElement!)}>
      <Icon size={16}/>
    </button>
  </span>;
}
