# Otomasyonlar

**Ayarlar → Otomasyonlar** bölümünde bir şablon seç. Yeni kurallar ve kopyalar kapalı başlar.

## İlk kuralını dene

1. **Haftalık plan** şablonunu aç. Günleri, saati ve saat dilimini seç. İstersen bir proje ve bitiş tarihi belirle. Bitiş günü de kurala dahildir.
2. **Koşulu dene** ile bu haftanın görevlerine bak. Bu deneme saat ve etkinlik kısıtlarını atlar. Taslağı kaydetmez, not oluşturmaz.
3. **Kural etkin** seçeneğini işaretle ve **Kaydet**. Elle çalıştırmak için **Önizle** düğmesini kullan. Kural şu anda uygunsa **Uygun işlemleri çalıştır** ile onayla. Arada sonuç değişirse yeniden önizle.
4. Otomatik çalışması için bir cihazda **Bu cihazda otomatik çalıştır** seçeneğini aç. Metis açıkken etkin kurallar her dakika kontrol edilir. Otomatik çalışmada ayrıca onay istenmez.

Haftalık plan, pazartesiden pazara kadar seçtiğin günlerden ilk uygun günde bir kez oluşturulur. Not gövdesindeki `{plan}` alanına o haftaya tarihli ilk 20 açık görev eklenir. Sonraki değişiklikler oluşturulmuş notu değiştirmez.

## Şablonlar

| Şablon | Ne zaman çalışır? |
| --- | --- |
| Günlük görev ve günlük not | Seçilen günlerde, ayarlanan saatten itibaren günde bir kez. |
| Tarihi gelen görev bildirimi | Bugün bitmesi gereken veya gecikmiş her açık görev için aynı tarihe bir kez. |
| Haftalık plan | Haftada bir kez. Proje seçerek listeyi daraltabilirsin. |
| Hedef takibi | Tamamlanmamış aktif hedefin tarihine 0–30 gün kala, hedef ve tarih başına bir kez. |
| Proje ilerlemesi | Seçilen aktif projedeki tamamlanmış görev oranı belirlediğin yüzdeye ulaştığında, aynı eşik için bir kez. |
| Bütçe uyarısı | Aylık bütçelerden birinde kategori giderleri seçilen yüzdeye ulaştığında kural başına ayda bir genel bildirim. |
| Fatura hatırlatması | Finans planındaki fatura tarihine 0–30 gün kala. Aynı günün faturaları tek bildirimde toplanır. Ödeme durumunu kontrol etmez ve ödeme yapmaz. |

Görev vadesi, bütçe ve fatura kuralları yalnızca uygulama içi bildirim üretir. Diğerlerinde görev, not veya bildirim seçebilirsin.

## Geçmiş ve eşitleme

Çalışma geçmişini kurala ve sonuca göre süz. Engellenmiş işlemde **Kuralı incele** ile ilgili kaydı aç, nedeni giderip tekrar önizle. Aynı olay için tamamlanmış işlemler tekrar üretilmez.

Kurallar eşitlenir. Otomatik çalışma tercihi, geçmiş ve otomasyon bildirimleri cihaza özeldir. Oluşturulan görev ve notlar normal eşitlemeye girer. Haftalık not bu nedenle görev başlıklarını da içerebilir.

**Sunucu kurulumu** — 0022 uygulandıysa Supabase SQL Editor’da yeni bir sorgu aç. [0023 dosyasının](../services/api/Database/Migrations/0023_automation_conditions.sql) tamamını yapıştırıp **Run** düğmesine bir kez bas. Bu geçiş yeni koşulların ve bitiş tarihinin bulutta doğrulanmasını sağlar.
