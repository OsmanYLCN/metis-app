import {ui} from '../ui/language';
import { useEffect, useState } from 'react';
import type { TaskOwner } from '../tasks/client';
import { financeTotals } from './totals';

export function adjacentMonth(month: string, delta: number) {
  const date = new Date(`${month}-01T12:00:00`);
  date.setMonth(date.getMonth() + delta);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}
const money = (value: number) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(value / 100);
type Summary = { income: number; expense: number; count: number };
export function MonthComparison({ owner, month }: { owner: TaskOwner; month: string }) {
  const [data, setData] = useState<Summary[] | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { const reload = () => setRefresh(n => n + 1); window.addEventListener('metis:finance-changed', reload); window.addEventListener('metis-workspace-updated', reload); return () => {window.removeEventListener('metis:finance-changed', reload); window.removeEventListener('metis-workspace-updated', reload);}; }, []);
  useEffect(() => {
    let active = true; setData(null); setError('');
    Promise.all([adjacentMonth(month, -1), month].map(key => financeTotals(owner, key).then(rows => rows.reduce((sum, row) => ({ ...sum, [row.kind]: sum[row.kind] + row.amountCents, count: sum.count + row.count }), { income: 0, expense: 0, count: 0 }))))
      .then(value => { if (active) setData(value); }).catch(() => { if (active) setError(ui("Ay karşılaştırması okunamadı.","Monthly comparison unavailable.")); });
    return () => { active = false; };
  }, [owner.projectRef, owner.userId, month, refresh]);
  return <section className="panel month-comparison"><div className="section-heading"><h2>{ui("Önceki ayla karşılaştırma","Previous month comparison")}</h2><button className="text-button" onClick={() => setRefresh(n => n + 1)}>{ui("Yenile","Refresh")}</button></div>
    {error ? <p role="alert">{error}</p> : !data ? <p>{ui("Hesaplanıyor…","Calculating…")}</p> : <>
      <p className="section-description">{adjacentMonth(month, -1)} → {month} {ui("· Seçili ayın kayıtları ile önceki ayın tamamı karşılaştırılır.","· Compares selected entries with the full previous month.")}</p>
      <table><thead><tr><th>{ui("Özet","Summary")}</th><th>{ui("Önceki ay","Previous month")}</th><th>{ui("Seçili ay","Selected month")}</th><th>{ui("Fark","Difference")}</th></tr></thead><tbody>{(['income', 'expense'] as const).map(kind => <tr key={kind}><th>{kind === 'income' ? ui("Gelir","Income") : ui("Gider","Expense")}</th><td>{money(data[0][kind])}</td><td>{money(data[1][kind])}</td><td>{money(data[1][kind] - data[0][kind])}</td></tr>)}</tbody></table>
      {!data[0].count && <p className="section-description">{ui("Önceki ay için kayıt bulunmuyor; önceki tutarlar sıfır gösteriliyor.","No entries last month. Prior amounts shown as zero.")}</p>}
    </>}
  </section>;
}
