# Paket 6 — Bildirimler ve otomasyonlar

2 Aralık 2026 · v0.57.0 · SQLite 22 · merkezi PostgreSQL 0017.

**1/2 tamamlandı:** otomasyon kuralları, yerel zamanlama, koşul denetimi, görev/not/uygulama içi bildirim eylemleri, önizleme, çalışma geçmişi, güvenli tekrar, kural eşitlemesi ve yedek. **2/2 kaldı:** Windows sistem bildirimleri, sistem tepsisi, pencere kapatma/çıkış davranışı ve arka plan yaşam döngüsü. Uygulama tamamen kapalıyken bu sürüm otomasyon çalıştırmaz.

## Kurulum — tek yeni SQL

1. Supabase → **SQL Editor → New query**.
2. Önceki **0015 ve 0016** başarıyla uygulandıysa tekrar çalıştırma. Uygulanmadıysa önce sırayla onları çalıştır.
3. [0017_automations.sql](../services/api/Database/Migrations/0017_automations.sql) dosyasının tamamını yapıştır → **Run**. Dosyada değiştirilecek parola/anahtar/proje referansı yok.
4. API terminalinde **Ctrl+C** → `npm.cmd run dev:api`.
5. Metis'i kapat → diğer terminalde `npm.cmd run desktop`.

SQLite kendiliğinden 22'ye yükselir. SQL uygulanana kadar yerel kurallar kullanılabilir; kural bulut gönderimi kurulum tamamlanana kadar başarısız olur ve yerel kayıt korunur. Bu çalışma canlı Supabase üzerinde SQL çalıştırmadı. Yeni servis veya ücretli bağlantı gerekmiyor; R2 bu paketin ön koşulu değil.

## İlk kuralını kullan

1. **Otomasyonlar → Günlük görev şablonu**.
2. Kural adını, kontrol saatini, saat dilimini, başlangıç tarihini ve çalışma günlerini seç. Türkiye için **Europe/Istanbul** kullan.
3. Oluşturulacak görevin başlığını ve açıklamasını yaz. İstersen aktif projeyi seç.
4. **Kural etkin** seçeneğini aç → **Kaydet**. Yeni kurallar başlangıçta kapalıdır.
5. **Önizle**. Önizleme hiçbir görev/not/bildirim oluşturmaz. Seçili gün ve saat henüz gelmediyse veya o işlem tamamlandıysa uygun işlem görünmez.
6. Uygun işlemler görünüyorsa **Uygun işlemleri çalıştır**. Sonucu alttaki **Çalışma geçmişi → Sonucu aç** ile gör.
7. Memnunsan üstteki **Bu cihazda otomatik çalıştır** seçeneğini aç. Elle çalıştırma için bu anahtar gerekmez.

Otomatik çalışma yalnızca oturum açık ve Metis çalışırken, dakikada bir ve pencere odağa geldiğinde kontrol eder. Ayar hesap/cihaz bazındadır; yeni cihazda kapalıdır. Bir cihazı çalışma cihazı olarak seç. Çalışma anında koşullar yeniden hesaplanır; önizleme saati ile çalıştırma saati arasında sonuç değişebilir.

## Tetikleyiciler ve koşullar

- **Seçili günlerde, belirtilen saatte:** saat dilimindeki gün + kural kimliği başına bir sonuç. Açılış kontrolü saati geçmişse aynı günün işini yakalar; uygulamanın kapalı kaldığı geçmiş günleri topluca üretmez. Yaz saati geçişinde tekrarlanan saat aynı güne ikinci sonuç oluşturmaz; atlanan saatin ardından ilk uygun kontrol çalışır.
- **Tarihi gelen açık görevler:** o gün veya daha önceye tarihli, henüz tamamlanmamış görevler. İstenirse yalnızca seçili proje. Her görev + vade tarihi + kural için bir bildirim. Görevin vadesi değiştirilirse yeni tetikleyici sayılır; yalnızca başlığının değişmesi yeni tetikleyici değildir. Geçmiş etkinlikler/finans/habit tetikleyicileri bu bölümde yoktur.
- İki tetikleyicide başlangıç günü, haftanın günleri, kontrol saati, saat dilimi, kuralın etkin/aktif olması ve varsa projenin bulunması denetlenir.
- Saat dilimi IANA adıdır; rastgele metin veya bilinmeyen bölge kaydedilmez. Gün alanından en az bir gün seçilmelidir.

Başlık/içerikte `{date}` o günün tarihi, `{source}` tetikleyen görevin adıyla değiştirilir. Günlük zaman kuralında kaynak görev yoktur. Oluşacak başlık boşsa işlem engellenir. Başlık 200, içerik 3000 karakterle sınırlandırılır.

## Eylemler ve bildirimler

- **Görev:** bugüne tarihli açık görev, açıklama ve isteğe bağlı proje. Mevcut görev gönderim kuyruğuna girer; buluta gönderim onayı/ayarları değişmez.
- **Not:** bağımsız not ve ilk yerel sürüm; normal not eşitlemesiyle buluta gider.
- **Uygulama içi bildirim:** **Bildirimler → Otomasyon bildirimleri** bölümüne düşer. Okundu/okunmadı ve kaynağa gitme vardır. Bu bildirimler Windows toast bildirimi değildir.

Görev tarihi tetikleyicisi yalnızca bildirim oluşturabilir; görev oluşturarak kendini tekrar tetikleyen zincir kurulamaz. Shell komutu, keyfi kod, e-posta, webhook veya harici servis çağrısı çalıştırılmaz. Bu alan genişletildiğinde yeni eylemler ayrıca açıkça tanımlanacak.

## Tekrar, çakışma ve sınırlar

Her sonuç ve çalışma kaydı aynı SQLite işlemi içinde yazılır. İşlem ortasında hata olursa beraber geri alınır. Aynı tetikleyici tekrar kontrol edildiğinde tamamlanmış sonuç yeniden üretilmez. Görev/not kimlikleri hesap, kural ve tetikleyiciden deterministik türetilir; bilinen mevcut kayıt veya bulut silme kaydı yeniden oluşturulmaz. Sonradan silinen bir sonucu aynı gün yeniden üretebilmek için geçmişi temizleme düğmesi yoktur.

Kural eşitleme çakışması veya eksik/arşivli proje varsa **Kontrol bekliyor** geçmişi oluşur. Sorunu düzeltip aynı kuralı önizle/çalıştır; yeni işlem kopyası yerine aynı çalışma kaydı güncellenir. Otomatik çalışma açıksa sonraki uygun kontrolde yeniden denenir. Depolama/oturum hataları ekranda bildirilir; başarısız veritabanı işlemi tamamlanmış gibi kaydedilmez. Harici servisler için ayrı bir tekrar kuyruğu bu sürümde yoktur.

Kontrol başına en fazla 100 sonuç ve görev tarihi kuralı başına en fazla 50 görev değerlendirilir; tamamlanmışlar sonraki kontrolde atlanır. Hesap başına çöp kutusu dahil 500 kural sınırı vardır. Günlük kuralı düzenlemek aynı gün daha önce tamamlanan sonucu yeniden üretmez. Kuralı çöp kutusuna almak çalışmasını durdurur; eski sonuçları ve geçmişini silmez. Aktif durumuna getirerek geri alabilirsin.

Kural tanımları merkezi API/PostgreSQL, revision denetimi, değişiklik akışı ve görünür çakışma çözümüne dahildir. Bağlı projenin önce eşitlenmesi gerekir. Otomatik çalışma izni, geçmiş, uygulama içi bildirimler ve okunma bilgisi **bu cihaza aittir**; merkezi dağıtık görev çalıştırıcısı kurulmadı. İki cihazda eşzamanlı otomatik çalıştırma açılması özellikle farklı kural sürümleriyle merkezi tek çalıştırma garantisi sağlamaz. Oluşturulmuş görev/not kimlikleri kopyaları sınırlar, normal eşitleme çakışması gerekebilir. Bu nedenle şimdilik tek çalışma cihazı önerilir.

## Yedek ve doğrulama

Kurallar, çalışma geçmişi ve otomasyon bildirimleri hesap ve taşınabilir yedeğe dahildir. Şema 21 yedekleri boş yeni tablolarla yükseltilir. Geri yükleme otomatik çalışma iznini kapatır; mevcut uzlaştırma koruması tamamlanmadan motor veri üretmez. Mevcut yedek boyut sınırları sürer.

- Rust/SQLite odaklı iki test: saat/gün uygunluğu, önizleme, varsayılan kapalı çalışma, tek sonuç, silinen çıktının dirilmemesi, eski sürüm reddi, yedek/iznin sıfırlanması, deterministik kimlik, hesap ayrımı, çakışma sonrası tekrar ve not sürümü.
- İzole PGlite 0001–0017: alan/koşul doğrulaması, sahiplik, işlem tekrar makbuzu, revision çatışması, çöp kutusu ve değişiklik akışı.
- .NET API sözleşmesi: tam alan listesi, saat/tarih/saat dilimi, günler, proje biçimi, eylem kısıtı ve içerik sınırı.
- Edge + gerçek React ekranı, yapay IPC: menü, şablon, etkinleştirme, önizleme, çalıştırma/geçmiş, çöp kutusu/geri alma ve bildirim okundu durumu.
- TypeScript/Vite ve .NET derlemeleri geçti. JavaScript paketinde mevcut 500 kB uyarısı sürüyor. Kurulum/EXE üretilmedi.

Komutlar: `npm.cmd run test:automations`, `npm.cmd run test:automations-ui`; API `--check-automations-contract`; native `automations::tests`. Canlı Supabase, gerçek Windows sistem bildirimi ve iki fiziksel cihaz kabulü bu bölümün testleri değildir.

## İkinci ve son bölüm

Windows bildirim teslimi ve izinleri, bildirim tercihleri/sessiz saatler, sistem tepsisi ve pencerenin kapanmasıyla uygulamadan çıkışın ayrılması, arka plan yaşam döngüsü ve görünür durumu. Mevcut yerel motor bunun üzerine taşınacak; bu bölüm henüz uygulanmadı. Paket 7'ye geçilmedi.
