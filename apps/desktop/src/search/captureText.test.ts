import {describe,expect,it} from 'vitest';
import {parseCapture,safeLink} from './captureText';
import {cents} from '../finance/money';

describe('Türkçe hızlı ekleme',()=>{
  const now=new Date(2026,11,31,22,30);
  it('yıl sınırında saat aralığı ve göreli gün',()=>{
    expect(parseCapture('Yarın saat 14:30–15:15 Toplantı','event',now)).toMatchObject({
      title:'Toplantı',date:'2027-01-01',start:'14:30',end:'15:15'});
    expect(parseCapture("2 gün sonra saat 9'da Ara",'reminder',now)).toMatchObject({
      title:'Ara',date:'2027-01-02',start:'09:00'});
  });
  it('dakika ve saatleri gün sınırında taşır',()=>{
    expect(parseCapture('2 saat sonra raporu gönder','reminder',now)).toMatchObject({date:'2027-01-01',start:'00:30',title:'raporu gönder'});
    expect(parseCapture('15 dk sonra ara','reminder',now)).toMatchObject({date:'2026-12-31',start:'22:45',title:'ara'});
  });
  it('hafta günleri ve aralıklar',()=>{
    expect(parseCapture('Her salı 09:30 Toplantı','reminder',now)).toMatchObject({
      title:'Toplantı',date:'2027-01-05',start:'09:30',frequency:'weekly',weekdays:[2]});
    expect(parseCapture('Her hafta içi kitap oku','event',now)).toMatchObject({weekdays:[1,2,3,4,5],title:'kitap oku'});
    expect(parseCapture('2 haftada bir spor','event',now)).toMatchObject({interval:2,frequency:'weekly',title:'spor'});
    expect(parseCapture("her ayın 15’inde kira",'reminder',now)).toMatchObject({frequency:'monthly',date:'2027-01-15',title:'kira'});
  });
  it('yazılı, sayısal ve geçersiz tarihler',()=>{
    expect(parseCapture('12 Şubat çalışma','task',now).date).toBe('2027-02-12');
    expect(parseCapture('13.12.2026 çalışma','task',now).date).toBe('2026-12-13');
    expect(parseCapture('31/02/2026 başvuru','event',now).warning).toBeTruthy();
    expect(parseCapture('25:75 başvuru','reminder',now).warning).toBeTruthy();
  });
  it('finans tutarları kuruş cinsinden ayrılır',()=>{
    for(const text of ['Dün market 1.250,50 TL','Dün ₺1250,50 market','1250.50 lira dün market']){
      const item=parseCapture(text,'expense',now);
      expect(item).toMatchObject({title:'market',date:'2026-12-30',start:'',suggested:'expense'});
      expect(cents(item.amount)).toBe(125050);
    }
  });
  it('desteklenmeyen bilgileri ve adresleri değiştirmez',()=>{
    expect(parseCapture('Yarın 12:30 market 300 TL','task',now).title).toBe('12:30 market 300 TL');
    expect(parseCapture('Yarın 12:30','note',now).title).toBe('Yarın 12:30');
    const address='https://example.org/2024-01-01?msg=10:00';
    expect(parseCapture(address,'link',now)).toMatchObject({title:'example.org',url:address,date:'',start:''});
    expect(safeLink('javascript:void(0)')).toBe('');
    expect(safeLink('https://user:pass@example.org')).toBe('');
  });
});

it('parses English dates, time ranges, intervals and lira amounts while preserving the title',()=>{
  const now=new Date(2026,11,31,22,30);
  expect(parseCapture('Tomorrow at 14:30–15:15 Dentist','event',now)).toMatchObject({title:'Dentist',date:'2027-01-01',start:'14:30',end:'15:15'});
  expect(parseCapture('Yesterday Groceries 320.50 TL','expense',now)).toMatchObject({title:'Groceries',amount:'320.50',date:'2026-12-30'});
  expect(parseCapture('Every Monday call','reminder',now)).toMatchObject({title:'call',weekdays:[1],date:'2027-01-04'});
  expect(parseCapture('In 2 hours Call','reminder',now)).toMatchObject({title:'Call',start:'00:30',date:'2027-01-01'});
  expect(parseCapture('Every 2 weeks Review','event',now)).toMatchObject({title:'Review',frequency:'weekly',interval:2});
});
