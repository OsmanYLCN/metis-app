# Paket 3 — Takvim, hedefler, alışkanlıklar ve rutinler

29 Kasım 2026 · v0.51.0 · SQLite 16 · merkezi PostgreSQL 0011.

**1/2 tamamlandı:** takvim ve hedef planlaması. **2/2 henüz yapılmadı:** alışkanlıklar, rutinler, tekrarlayan görev üretimi ve bunların hedeflerle bağlantısı. Kullanıcı “devam” dediğinde aynı paketin ikinci bölümü yapılacak. Paket bütünü tamamlandı olarak işaretlenmez.

## Supabase tarafında bir kez

1. Önceki paketin 0010 dosyası henüz uygulanmadıysa önce [Paket 2 rehberindeki](package-2.md) kurulumu tamamla. Daha önce başarıyla çalıştırılan dosyaları tekrar çalıştırma.
2. Supabase → **SQL Editor → New query**.
3. [0011_calendar_goal_planning.sql](../services/api/Database/Migrations/0011_calendar_goal_planning.sql) dosyasının tamamını yapıştır → **Run**. Değiştirilecek parola veya proje referansı yok.
4. API terminalinde **Ctrl+C**, sonra `npm.cmd run dev:api`. Masaüstünü kapatıp proje klasöründe `npm.cmd run desktop` ile yeniden aç.

Yerel şema uygulama açılırken otomatik yükselir. 0011 uygulanmazsa yeni takvim/hedef gönderimleri sunucu tarafından kabul edilmez; yerel kayıtlar kalır. Bu çalışma canlı Supabase hesabına bağlanmadı ve SQL'i uygulamadı.

## Bu bölümde kullanılabilenler

- **Takvim:** günlük, haftalık (gün seçimi), aylık ve yıllık tekrar; aralık, son tarih ve tekrar sayısı sınırı. Ay/hafta/ajanda görünümleri tekrarları gösterir.
- Saat dilimi seçimi ve görüntüleme dilimi. Eski kayıtlar `floating` olarak korunur (bulunulan yerde aynı duvar saati); yeni kayıtlar cihazın IANA dilimini kullanır. Tüm gün kayıtları saat diliminden bağımsızdır.
- Seriyi açmak ana kaydı düzenler. **Yalnız bu tarihi taşı / Bu tekrarı atla** sadece o tarihi etkiler. Özel tarihler bölümünden geri alınabilir. Taşıma tarihi serinin saat dilimindedir; mevcut saat korunur. Seri başlangıcı veya tekrar kuralı değiştirilirse özel tarihler sıfırlanır.
- Zaman bloğu: başlangıç/bitiş zorunlu; isteğe bağlı görev bağlantısı ve göreve doğrudan geçiş. Bu henüz süre sayacı değildir.
- Seçili tarihte saat çakışması kontrolü tekrarları ve dilim dönüşümünü kapsar. Tüm serinin gelecekteki bütün çakışmalarını taramaz.
- **Hedefler:** önce hedefi oluştur, ardından **İlerleme kaynağı** bölümünde elle yüzde, seçili görevler veya projenin görevlerini seçip kaydet. Yüzde kayıt okunurken yeniden hesaplanır; hedefin tamamlandı durumu otomatik değiştirilmez. Elle girilmiş yüzde ayrı korunur.
- Seçili görevlerde çöp kutusundaki/silinmiş/henüz bu cihaza alınmamış kaynaklar başarı sayılmaz; eksik kaynak sayısı gösterilir. Arşivdeki seçili görevler geçmiş katkısını korur. Proje modunda yalnız çalışma alanındaki görevler kullanılır; boş projede yüzde sıfırdır.
- Genel Bakış, analiz ve hedef sıralaması hesaplanan yüzdeyi kullanır. Bugünkü takvim sayısı ve uygulama içi hatırlatmalar tekrarları kapsar.

## Veri davranışı ve sınırlar

Takvim/hedef planı ana kaydın mevcut bulut sürümünü paylaşır. Yerel `planning_details` tablosu, hesap bazlı yedek, taşınabilir yedek, gelen değişiklik ve çakışma çözümü birlikte güncellendi. Eski schema 15 yedekleri boş planla yükselir. Aynı hesabın kaydına bağlı olmayan yeni yerel kaynak seçimi reddedilir.

Yeni kayıtların buluta ilk gönderiminde kaynak bağlantıları boş olarak açılır; kaynak görev/proje bulutta onaylandıktan sonra bağlantılar sonraki gönderimde tamamlanır. Tekrar kuralı ilk gönderimde korunur. Elle gönderimde gerekirse bir sonraki güncellemeyi de gönder; otomatik gönderim açıksa mevcut döngü devam eder. İşlem kimliği, tekrar denemede değişmeyen istek ve sürüm denetimleri korunur.

Eski istemci `plan` alanı göndermediğinde sunucu mevcut planı korur. Takvim tarihi/saatleri/tekrar kuralı tek bir çakışma grubu; hedef durumu/elle ilerleme/kaynak birlikte bir gruptur. Birleştirme geçersiz zaman planı üretemez.

- Aylık/yıllık seride bulunmayan gün atlanır (31'i olmayan ay, artık yıl dışındaki 29 Şubat).
- Yaz saati boşluğu ileri alınır; çift yaşanan saatte ilk karşılık seçilir. Değişen saat arayüzde belirtilir.
- Tek takvim sorgusu en çok 93 günlük aralık ve 2.000 görünür tekrar içindir. Aşımda sessiz kesmek yerine hata verilir; hafta görünümüne daraltılır.
- En fazla 250 özel tarih ve hedef başına 100 seçili görev. Uygulama içi hatırlatmalar aynı etkinliğin aynı güne taşınan tekrarlarını o gün için tek hatırlatmada birleştirir.
- Bu bölüm genel iCalendar/RRULE aktarımı, çok günlük etkinlik düzenleyicisi, sistem bildirimi veya harici takvim bağlantısı içermez. Alışkanlık/rutin/tekrarlayan görevler ikinci bölümde.

## Doğrulama

- TypeScript/Vite üretim derlemesi; .NET Release derlemesi.
- Üç odaklı native test: ay sonu/artık yıl/haftalık sayı sınırı; yaz saati ve aralık dışından taşınmış tekrar; atomik kayıt, eski sürüm reddi, hesap ayrımı, hesaplanan ilerleme, yedek dönüşü, eski yedek normalizasyonu, bağlantıların aşamalı gönderimi ve ikinci yerel veritabanına alma.
- İzole PGlite ile 0001–0011 SQL, tekrar deneme makbuzu, geçersiz tekrar/kaynak, eski istemci koruması, farklı hesap ve değişiklik akışı.
- API sözleşmesi kontrolü ve SQLite 16 durum köprüsünün altı testi.
- Tarayıcıda gerçek React ekranı + yapay IPC: seri başlangıcını koruma, zaman bloğu kaydı, tek tekrar atlama, hedefe proje kaynağı kaydetme. Gerçek Supabase testi değildir.

Komutlar: `npm.cmd run test:planning`, `npm.cmd run test:planning-ui`, `dotnet tests/api/bin/Release/net10.0/PersonalOS.Api.Tests.dll --check-planning-contract`. Native filtre: `planning::tests`.

Kurulum EXE'si üretilmedi. İki fiziksel cihaz kabulü, önceki karar doğrultusunda son kurulum sürümünde yapılacak.
