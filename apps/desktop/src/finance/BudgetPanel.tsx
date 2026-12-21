import {language,ui} from '../ui/language';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import {invokeLocal} from '../storage/localCommit';
import { useEffect, useState, type FormEvent } from 'react';
import type { TaskOwner } from '../tasks/client';

type Budget = { month: string; category: string; limitCents: number; spentCents: number };
const money = (cents: number) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(cents / 100);

export function BudgetPanel({ owner, month, onMonthChange }: { owner: TaskOwner; month: string; onMonthChange: (month: string) => void }) {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => { const changed = () => setRefresh(n => n + 1); window.addEventListener('metis:finance-changed', changed); window.addEventListener('metis-workspace-updated', changed); return () => {window.removeEventListener('metis:finance-changed', changed); window.removeEventListener('metis-workspace-updated', changed);}; }, []);
  useEffect(() => {
    let active = true;
    setBusy(true);
    invokeLocal('budgets_list', { owner, month }).then(value => {
      if (!active) return;
      if (!Array.isArray(value) || value.length > 200 || value.some(item => item.month !== month || typeof item.category !== 'string' || !Number.isSafeInteger(item.limitCents) || item.limitCents < 1 || !Number.isSafeInteger(item.spentCents) || item.spentCents < 0)) throw new Error(ui("Bütçe verileri okunamadı.","Could not read budget data."));
      setBudgets(value as Budget[]);
      setError('');
    }).catch(() => { if (active) { setBudgets([]); setError(ui("Bütçeler okunamadı. Yeniden dene.","Could not load budgets. Try again.")); } }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [owner.projectRef, owner.userId, month, refresh]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const text = amount.trim().replace(',', '.');
    if (!category.trim() || !/^(?:0|\d+(?:\.\d{1,2})?)$/.test(text)) { setError(ui("Kategori ve geçerli tutar gir.","Enter a category and valid amount.")); return; }
    const cents = Math.round(Number(text) * 100);
    if (!Number.isSafeInteger(cents) || cents > 999999999999) { setError(ui("Tutar sınırı aşıldı.","Amount exceeds limit.")); return; }
    setBusy(true); setError('');
    try {
      await invokeLocal('budgets_set', { owner, month, category: category.trim(), limitCents: cents });
      setCategory(''); setAmount(''); setRefresh(n => n + 1);
    } catch { setError(ui("Bütçe kaydedilemedi. Tekrar dene.","Could not save budget. Try again.")); } finally { setBusy(false); }
  }

  async function remove(name: string) {
    if (busy || !await confirmAction((language==="en"?`Remove the ${name} budget for ${month}? Expense entries will remain.`:`${name} kategorisinin ${month} bütçesi kaldırılsın mı? Gider kayıtları korunur.`),ui("Bütçeyi kaldır","Remove budget"))) return;
    setBusy(true); setError('');
    try { await invokeLocal('budgets_set', { owner, month, category: name, limitCents: 0 }); setRefresh(n=>n+1); if(category===name){setCategory('');setAmount('');} }
    catch { setError(ui("Bütçe kaldırılamadı. Tekrar dene.","Could not remove budget. Try again.")); } finally { setBusy(false); }
  }

  return <section className="panel budget-panel" data-workspace-dirty={!!(category.trim()||amount.trim())}>
    <div className="section-heading"><div><h2>{ui("Kategori bütçeleri","Category budgets")}</h2><p className="section-description">{ui("Aylık gider sınırları ve gerçekleşen kullanım.","Monthly spending limits and actual use.")}</p></div><TemporalField aria-label={ui("Bütçe ayı","Budget month")} type="month" value={month} onChange={e => {if(e.target.value)onMonthChange(e.target.value)}} /></div>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    <form className="budget-form" onSubmit={save}><label>{ui("Kategori","Category")}<input required maxLength={60} value={category} onChange={e => setCategory(e.target.value)} placeholder={ui("Örn. Market","Example: Groceries")} /></label><label>{ui("Aylık sınır (₺)","Monthly limit (₺)")}<input required inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" /></label><button className="primary-button" disabled={busy}>{ui("Bütçeyi kaydet","Save budget")}</button></form>
    <p className="section-description">{ui("Mevcut kategoriyi aynı adla kaydedersen sınır güncellenir. 0 girersen bütçe kaldırılır.","Saving the same category name updates the limit. Enter 0 to remove the budget.")}</p>
    {budgets.some(b=>b.spentCents>=b.limitCents*.8)&&<p role="status" className="fp-debt">
      {budgets.filter(b=>b.spentCents>=b.limitCents*.8).map(b=>b.category+' · '+(b.spentCents>=b.limitCents?ui("Sınıra ulaşıldı","Limit reached"):ui("Bütçenin en az %80’i kullanıldı","At least 80% of budget used"))).join(' / ')}
    </p>}
    {budgets.length ? <div className="budget-list">{budgets.map(b => <article key={b.category}><div><strong>{b.category}</strong><button type="button" className="text-button" disabled={busy} onClick={()=>{setCategory(b.category);setAmount((b.limitCents/100).toFixed(2))}}>{ui("Düzenle","Edit")}</button><button type="button" className="text-button" disabled={busy} onClick={()=>void remove(b.category)}>{ui("Kaldır","Remove")}</button><span>{money(b.spentCents)} / {money(b.limitCents)}</span></div><div className="budget-track"><i className={b.spentCents > b.limitCents ? 'over' : ''} style={{ width: `${Math.min(100, b.spentCents / b.limitCents * 100)}%` }} /></div><small>{b.spentCents > b.limitCents ? (language==="en"?`${money(b.spentCents - b.limitCents)} over limit`:`${money(b.spentCents - b.limitCents)} sınırın üzerinde`) : (language==="en"?`${money(b.limitCents - b.spentCents)} remaining`:`${money(b.limitCents - b.spentCents)} kaldı`)}</small></article>)}</div> : !error && <p className="section-description">{ui("Bu ay için kategori bütçesi yok.","No category budgets this month.")}</p>}
  </section>;
}
