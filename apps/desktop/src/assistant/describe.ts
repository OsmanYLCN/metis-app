// Human-readable snapshots for the existing cloud comparison and conflict screens.
export function describeAssistant(value:unknown):string|null{
 if(!Array.isArray(value)||!value.length)return null;
 if(value.every(v=>v&&typeof v==='object'&&typeof v.prompt==='string'&&typeof v.reply==='string'))return value.map((t,i)=>`${i+1}. ${t.provider==='demo'?'Demo':'Asistan'} · ${t.at} · ${t.state==='done'?'Tamamlandı':'Yanıt bekliyor'}\nSen: ${t.prompt}\nYanıt: ${t.reply||'Henüz yok'}\nModel: ${t.model} · ${t.inputTokens}/${t.outputTokens} token${t.truncated?' · Yanıt eksik olabilir':''}\nPaylaşılan kayıtlar:\n${(t.context??[]).map((c:{kind:string;title:string;text:string})=>`${c.kind} · ${c.title}\n${c.text}`).join('\n\n')||'Yok'}\nPaylaşılan geçmiş:\n${(t.history??[]).map((h:{role:string;content:string})=>`${h.role==='user'?'Sen':'Asistan'}: ${h.content}`).join('\n')||'Yok'}`).join('\n\n────────\n\n');
 if(value.every(v=>v&&typeof v==='object'&&typeof v.turnId==='string'&&typeof v.body==='string'))return value.map(a=>`${a.kind==='task'?'Görev':'Not'} · ${a.title} · ${a.at}\n${a.body}`).join('\n\n');
 return null;
}
