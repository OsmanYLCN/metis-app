import {ui} from '../ui/language';
import {useEffect,useState} from 'react';
import {Bookmark, X,CalendarRange} from 'lucide-react';
import {preferences,update,types,type Criteria,empty} from './library';
import type {TaskOwner} from '../tasks/client';
import './library.css';

export function SearchTools({owner,value,change}:{owner:TaskOwner;value:Criteria;change:(c:Criteria)=>void}){
  const [saved,setSaved]=useState(()=>preferences(owner).saved);
  useEffect(()=>{
    const reload=()=>setSaved(preferences(owner).saved);
    window.addEventListener('metis-saved-searches',reload);
    return()=>window.removeEventListener('metis-saved-searches',reload);
  },[owner.projectRef,owner.userId]);
  const [error,setError]=useState('');
  const {from,to,query,kind}=value;
  const invalid=!!to&&from>to;
  const current=saved.findIndex(c=>c.from===from&&c.to===to&&c.kind===kind&&c.query===query);
  function save(index:number){
    try{
      const p=update(owner,p=>{
        if(index<0)p.saved.unshift(value);else p.saved.splice(index,1);
      });
      setSaved(p.saved);setError('');window.dispatchEvent(new Event('metis-saved-searches'));
    }catch{setError(ui("Arama bu cihaza kaydedilemedi.","Could not save this search on the device."))}
  }
  return <div className="lib-search-tools">
    <div className="lib-line">
      <CalendarRange size={16} aria-hidden/>
      <input aria-label={ui("Başlangıç tarihi","Start date")} type="date" value={from} max={to||undefined} onChange={e=>change({...value,from:e.target.value})}/>
      <span>–</span>
      <input aria-label={ui("Bitiş tarihi","End date")} type="date" value={to} min={from||undefined} onChange={e=>change({...value,to:e.target.value})}/>
      <button className="text-button" disabled={invalid||(!query.trim()&&!from&&!to&&kind==='all')||current<0&&saved.length>=30} onClick={()=>save(current)}>
        <Bookmark size={15} fill={current>=0?'currentColor':'none'}/>{current>=0?ui("Kaydı kaldır","Remove item"):ui("Aramayı kaydet","Save search")}
      </button>
      <button className="text-button" onClick={()=>change(empty)}>{ui("Temizle","Clear")}</button>
    </div>
    <small>{invalid?ui("Başlangıç tarihi bitişten sonra olamaz.","Start date cannot be after end date."):ui("Takvimde etkinlik günü, finansta işlem günü, diğerlerinde son güncelleme. Tarihsiz kayıtlar tarih filtresinde gösterilmez.","Filters use event dates, transaction dates or last update. Undated items are excluded.")}</small>
    {saved.length>0&&<div className="lib-saved lib-line" aria-label={ui("Kaydedilmiş aramalar","Saved searches")}>
      {saved.map((c,i)=>{
        const title=[c.query,types[c.kind],c.from||c.to?[c.from||'…',c.to||'…'].join(' – '):''].filter(Boolean).join(' · ');
        return <span key={i}><button title={title} onClick={()=>change(c)}>{title}</button><button aria-label={title+ui(" aramasını kaldır"," remove search")} onClick={()=>save(i)}><X size={13}/></button></span>
      })}
    </div>}
    {saved.length>=30&&<small>{ui("30 arama kaydettin. Yeni bir arama için birini kaldır.","You have 30 saved searches. Remove one to save another.")}</small>}
    {error&&<p role="alert">{error}</p>}
  </div>
}
