# Paket 3 — Takvim, hedefler, alışkanlıklar ve rutinler

30 Kasım 2026 · v0.52.0 · SQLite 17 · merkezi PostgreSQL 0012.

**Paket 3 geliştirmesi tamamlandı:** ilk bölümde takvim ve hedef planlaması; ikinci bölümde alışkanlıklar, rutinler, tekrarlayan görev üretimi, hedef bağlantıları ve bunların veri/eşitleme desteği. Canlı SQL kurulumu kullanıcı tarafından yapılacak; iki fiziksel cihaz kabulü son kurulum sürümüne bırakıldı.

## Supabase tarafında bir kez

1. Önceki paketin 0010 dosyası henüz uygulanmadıysa önce [Paket 2 rehberindeki](package-2.md) kurulumu tamamla. Daha önce başarıyla çalıştırılan dosyaları tekrar çalıştırma.
2. Supabase → **SQL Editor → New query**.
3. Önce [0011_calendar_goal_planning.sql](../services/api/Database/Migrations/0011_calendar_goal_planning.sql) henüz çalıştırılmadıysa tamamını yapıştır → **Run**. Ardından **New query** açıp [0012_cadence.sql](../services/api/Database/Migrations/0012_cadence.sql) dosyasının tamamını yapıştır → **Run**. 0011 zaten çalıştırıldıysa yalnızca 0012 gerekir. Değiştirilecek parola veya proje referansı yok.
4. API terminalinde **Ctrl+C**, sonra `npm.cmd run dev:api`. Masaüstünü kapatıp proje klasöründe `npm.cmd run desktop` ile yeniden aç.

Yerel şema uygulama açılırken otomatik yükselir. 0011 takvim/hedef planlaması, 0012 alışkanlık/rutin planları ve işaretlemelerinin bulut gönderimi için gereklidir; eksik kurulumda yerel kayıtlar kalır. Bu çalışma canlı Supabase hesabına bağlanmadı ve SQL'i uygulamadı.

## İkinci bölüm: Alışkanlıklar alanı

- **Yeni plan → Alışkanlık:** başlık, açıklama, günlük hedef ve birim; günlük/haftalık/aylık/yıllık veya tek seferlik program, başlangıç, saat dilimi, son tarih ve tekrar sınırı. Sayaç, tamamlama ve geri alma; son 30 günlük işaretleme geçmişi ve en çok son 366 program gününden hesaplanan seri.
- **Yeni plan → Rutin:** en çok 30 adım ekle, sırala ve ayrı ayrı işaretle. Adımların kimlikleri korunur; kaldırılmış ancak geçmişte işaretlenmiş adımlar ilgili tarihte görünmeye devam eder.
- **Yeni plan → Tekrarlayan görev:** seçilen program gününde gerçek bir görev üretir; açıklama, tarih, isteğe bağlı proje ve hedef bağlantısı taşınır. Oluşan görev normal Görevler ekranından yönetilir.
- Görev üretimi varsayılan olarak elle yapılır. **Bu cihazda… oluştur** seçeneği açılırsa oturum ve uygulama açıkken bugünün işleri üretilir. Cihaz kapalıyken çalışan servis yok; kaçırılan günler otomatik doldurulmaz. Son 90 gündeki program günleri elle oluşturulabilir.
- Aynı hesap/plan/gün için görev kimliği sabittir; tekrar tıklama ikinci görev üretmez. İki cihazın gönderim işlem kimlikleri ayrıdır. Silinmiş bir oluşumun yerel makbuzu veya bulut silme kaydı biliniyorsa tekrar oluşturulmaz. Önceden oluşmuş görevler plan düzenlenince değiştirilmez.
- Arama, tür ve tarih seçimi, 50 kayıtlık sayfalama, duraklat/sürdür. Plan türü oluşturulduktan sonra değiştirilmez. Bu sürümde plan silme yerine duraklatma kullanılır.
- Hedefe bağlanan planların son 30 günlük katkıları hedef ekranında gösterilir. Bu bölüm hedef yüzdesini değiştirmez; yüzde ilk bölümde seçilen görev/proje/elle ilerleme kaynağından gelir. Genel Bakış ve takvimde seçilen günün ilk beş planı ile toplam sayı görünür.

### Geçmiş, eşitleme ve kurtarma

İşaretlemeler planın saat dilimine göre gelecekteki tarihe yapılamaz. Alışkanlık kaydı o günkü hedefi; rutin kaydı o gün başlatılırken kullanılan adım sayısını korur. Program veya hedef düzenlemesi eski işaretlemeleri silmez. Seri ve program günü oranı mevcut tekrar kuralına göre hesaplanır; kural değişirse bu özetler değişebilir. Rutin adımları aynı gün değiştirilirse yeni adımlar da işaretlenebilir; tamamlanan sayı ilk adım sayısını aşabilir, eski gün hedefi korunur.

Planlar ve her gün/adım işaretlemesi ayrı bulut kayıtlarıdır. Plan önce gönderilir, ardından bağlı işaretlemeler gönderilebilir. Yeni hedef/proje bağlantıları kaynağın buluta ulaşmasını bekler. Aynı gün/adımın farklı cihazlarda değişen değeri sessizce toplanmaz: mevcut çakışma çözümüyle seçilir. Buluttan alınan değişiklikler açık ekranı yeniler. Gerçek iki cihaz kabulü henüz yapılmadı.

Yerel ve taşınabilir yedekler planları, işaretlemeleri ve görev üretim makbuzlarını taşır; schema 16 yedekler boş yeni tablolarla yükselir. Otomatik görev üretimi cihaz ayarıdır, yedeğe taşınmaz ve geri yüklemede kapanır. Kurtarma uzlaştırması tamamlanmadan görev üretimi engellenir.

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
- Bu paket genel iCalendar/RRULE aktarımı, çok günlük etkinlik düzenleyicisi, sistem bildirimi veya harici takvim bağlantısı içermez.

## İlk bölümün doğrulaması (v0.51.0)

- TypeScript/Vite üretim derlemesi; .NET Release derlemesi.
- Üç odaklı native test: ay sonu/artık yıl/haftalık sayı sınırı; yaz saati ve aralık dışından taşınmış tekrar; atomik kayıt, eski sürüm reddi, hesap ayrımı, hesaplanan ilerleme, yedek dönüşü, eski yedek normalizasyonu, bağlantıların aşamalı gönderimi ve ikinci yerel veritabanına alma.
- İzole PGlite ile 0001–0011 SQL, tekrar deneme makbuzu, geçersiz tekrar/kaynak, eski istemci koruması, farklı hesap ve değişiklik akışı.
- API sözleşmesi kontrolü ve SQLite 16 durum köprüsünün altı testi.
- Tarayıcıda gerçek React ekranı + yapay IPC: seri başlangıcını koruma, zaman bloğu kaydı, tek tekrar atlama, hedefe proje kaynağı kaydetme. Gerçek Supabase testi değildir.

Komutlar: `npm.cmd run test:planning`, `npm.cmd run test:planning-ui`, `dotnet tests/api/bin/Release/net10.0/PersonalOS.Api.Tests.dll --check-planning-contract`. Native filtre: `planning::tests`.

## İkinci bölümün doğrulaması (v0.52.0)

- TypeScript/Vite üretim derlemesi ve .NET Release derlemesi; SQLite 17 durum köprüsünün altı testi.
- Üç odaklı native test: eski sürüm reddi, tekrar tıklama, geçmiş hedef/adım koruması, hesap ayrımı, yedek dönüşü, otomatik üretimin kapalı dönmesi; aynı gün tek görev ve iki ayrı veritabanında aynı görev/farklı işlem kimliği; bekleyen gönderim sırasında yeni düzenlemeyi koruma ve ikinci veritabanına alma.
- İzole PGlite üzerinde 0001–0012 kurulumu, payload/kimlik doğrulaması, hedef bağlantısı, hesap ayrımı, değişiklik akışı ve tekrar deneme makbuzları; API sözleşmesi kontrolü.
- Gerçek React ekranı + yapay IPC ile alışkanlık tamamlama, rutin adımı işaretleme ve tekrarlayan görev oluşturma. Bu ekran testi canlı Supabase veya Tauri köprüsü testi değildir.

Komutlar: `npm.cmd run test:cadence`, `npm.cmd run test:cadence-ui`, `dotnet tests/api/bin/Release/net10.0/PersonalOS.Api.Tests.dll --check-cadence-contract`. Native filtre: `cadence::tests`.

Kurulum EXE'si üretilmedi. İki fiziksel cihaz kabulü, önceki karar doğrultusunda son kurulum sürümünde yapılacak. Sonraki pakete bu çalışma kapsamında geçilmedi.
