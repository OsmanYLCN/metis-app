import {invokeLocal} from '../storage/localCommit';
import { defaultPlan, deviceZone, type EventPlan } from '../planning/client';
import type { TaskOwner } from '../tasks/client';
export type CalendarEvent={id:string;title:string;details:string;eventDate:string;startTime:string|null;endTime:string|null;revision:number;createdAt:string;updatedAt:string;plan?:EventPlan;occurrenceDate?:string;endDate?:string;adjusted?:boolean};
export type EventDraft=Pick<CalendarEvent,'title'|'details'|'eventDate'|'startTime'|'endTime'>&{plan?:EventPlan};
function parse(value:unknown):CalendarEvent{const v=value as CalendarEvent;if(!v||!/^[a-f0-9]{32}$/.test(v.id)||typeof v.title!=='string'||!v.title.trim()||typeof v.details!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v.eventDate)||!Number.isSafeInteger(v.revision)||v.revision<1)throw new Error('Etkinlik okunamadı.');return v}
async function call(command:string,args:Record<string,unknown>){const invoke=window.__TAURI__ ? invokeLocal : undefined;if(!invoke)throw new Error('Windows uygulamasını aç.');try{return await invoke(command,args)}catch(error){if(error==='invalidInput')throw new Error('Tarih, saat ve başlığı kontrol et.');if(error==='conflict')throw new Error('Etkinlik değişmiş. Takvimi yenile.');throw new Error('Etkinlik işlemi tamamlanamadı.')}}
export async function listEvents(owner:TaskOwner,from:string,to:string,viewZone=deviceZone()):Promise<CalendarEvent[]>{const v=await call('events_occurrences',{owner,from,to,viewZone}) as {items:unknown[];truncated:boolean};if(!v||!Array.isArray(v.items))throw new Error('Takvim okunamadı.');if(v.truncated)throw new Error('Bu aralıkta 2.000’den fazla tekrar var. Hafta görünümüne geç.');return v.items.map(parse)}
export async function createEvent(owner:TaskOwner,id:string,draft:EventDraft){return parse(await call('events_commit',{owner,id,...draft,plan:draft.plan??defaultPlan(),expectedRevision:0}))}
export async function saveEvent(owner:TaskOwner,event:CalendarEvent,draft:EventDraft){return parse(await call('events_commit',{owner,id:event.id,...draft,plan:draft.plan??event.plan??defaultPlan(),expectedRevision:event.revision}))}
export async function deleteEvent(owner:TaskOwner,event:CalendarEvent){const value=await call('events_delete',{owner,id:event.id,expectedRevision:event.revision});if(value!==null)throw new Error('Silme doğrulanamadı.')}

export async function getEvent(owner:TaskOwner,id:string):Promise<CalendarEvent>{return parse(await call('events_get',{owner,id}))}

export async function eventOverlaps(owner:TaskOwner,id:string,draft:EventDraft):Promise<number>{const value=await call('events_overlaps',{owner,id,day:draft.eventDate,start:draft.startTime,end:draft.endTime,viewZone:draft.plan?.timeZone==='floating'?deviceZone():draft.plan?.timeZone??deviceZone()});if(!Number.isSafeInteger(value)||Number(value)<0)throw new Error('Saat kontrolü tamamlanamadı.');return Number(value)}
