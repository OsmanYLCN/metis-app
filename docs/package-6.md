# Paket 6 — Bildirimler ve otomasyonlar

6 Aralık 2026 · v0.58.0 · SQLite 23 · merkezi PostgreSQL 0017.

**2/2 geliştirme tamamlandı:** otomasyon motoru, Windows bildirimleri, sessiz saatler, cihaz tercihleri, sistem tepsisi ve yerel arka plan çalışma eklendi. Windows bildirim görünürlüğü/tıklaması ve tepsi davranışının kurulu son sürümdeki kabulü final dağıtım aşamasında yapılacak. Paket 7'ye geçilmedi.

## Kurulum — bu ikinci bölümde yeni SQL yok

1. Supabase → **SQL Editor → New query**.
2. Önceki **0015 ve 0016** başarıyla uygulandıysa tekrar çalıştırma. Uygulanmadıysa önce sırayla onları çalıştır.
3. [0017_automations.sql](../services/api/Database/Migrations/0017_automations.sql) dosyasının tamamını yapıştır → **Run**. Dosyada değiştirilecek parola/anahtar/proje referansı yok.
4. API terminalinde **Ctrl+C** → `npm.cmd run dev:api`.
5. Metis'i kapat → diğer terminalde `npm.cmd run desktop`.

SQLite kendiliğinden 23'e yükselir. SQL uygulanana kadar yerel kurallar kullanılabilir; kural bulut gönderimi kurulum tamamlanana kadar başarısız olur ve yerel kayıt korunur. Bu çalışma canlı Supabase üzerinde SQL çalıştırmadı. Yeni servis veya ücretli bağlantı gerekmiyor; R2 bu paketin ön koşulu değil.

## İlk kuralını kullan

1. **Otomasyonlar → Günlük görev şablonu**.
2. Kural adını, kontrol saatini, saat dilimini, başlangıç tarihini ve çalışma günlerini seç. Türkiye için **Europe/Istanbul** kullan.
3. Oluşturulacak görevin başlığını ve açıklamasını yaz. İstersen aktif projeyi seç.
4. **Kural etkin** seçeneğini aç → **Kaydet**. Yeni kurallar başlangıçta kapalıdır.
5. **Önizle**. Önizleme hiçbir görev/not/bildirim oluşturmaz. Seçili gün ve saat henüz gelmediyse veya o işlem tamamlandıysa uygun işlem görünmez.
6. Uygun işlemler görünüyorsa **Uygun işlemleri çalıştır**. Sonucu alttaki **Çalışma geçmişi → Sonucu aç** ile gör.
7. Memnunsan üstteki **Bu cihazda otomatik çalıştır** seçeneğini aç. Elle çalıştırma için bu anahtar gerekmez.

Otomatik çalışma yalnızca oturum geçerli ve Metis çalışırken, yerel süreçte yaklaşık dakikada bir kontrol eder. Pencere gizli olsa da yerel kontrol sürer. Ayar hesap/cihaz bazındadır; yeni cihazda kapalıdır. Bir cihazı çalışma cihazı olarak seç. Çalışma anında koşullar yeniden hesaplanır; önizleme saati ile çalıştırma saati arasında sonuç değişebilir.

## Tetikleyiciler ve koşullar

- **Seçili günlerde, belirtilen saatte:** saat dilimindeki gün + kural kimliği başına bir sonuç. Açılış kontrolü saati geçmişse aynı günün işini yakalar; uygulamanın kapalı kaldığı geçmiş günleri topluca üretmez. Yaz saati geçişinde tekrarlanan saat aynı güne ikinci sonuç oluşturmaz; atlanan saatin ardından ilk uygun kontrol çalışır.
- **Tarihi gelen açık görevler:** o gün veya daha önceye tarihli, henüz tamamlanmamış görevler. İstenirse yalnızca seçili proje. Her görev + vade tarihi + kural için bir bildirim. Görevin vadesi değiştirilirse yeni tetikleyici sayılır; yalnızca başlığının değişmesi yeni tetikleyici değildir. Geçmiş etkinlikler/finans/habit tetikleyicileri bu bölümde yoktur.
- İki tetikleyicide başlangıç günü, haftanın günleri, kontrol saati, saat dilimi, kuralın etkin/aktif olması ve varsa projenin bulunması denetlenir.
- Saat dilimi IANA adıdır; rastgele metin veya bilinmeyen bölge kaydedilmez. Gün alanından en az bir gün seçilmelidir.

Başlık/içerikte `{date}` o günün tarihi, `{source}` tetikleyen görevin adıyla değiştirilir. Günlük zaman kuralında kaynak görev yoktur. Oluşacak başlık boşsa işlem engellenir. Başlık 200, içerik 3000 karakterle sınırlandırılır.

## Eylemler ve bildirimler

- **Görev:** bugüne tarihli açık görev, açıklama ve isteğe bağlı proje. Mevcut görev gönderim kuyruğuna girer; buluta gönderim onayı/ayarları değişmez.
- **Not:** bağımsız not ve ilk yerel sürüm; normal not eşitlemesiyle buluta gider.
- **Uygulama içi bildirim:** **Bildirimler → Otomasyon bildirimleri** bölümüne düşer. Okundu/okunmadı ve kaynağa gitme vardır. Windows bildirimi tercihi ayrıca açılmışsa okunmamış yeni mesajlar sistem bildirimine aday olur.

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

## Windows bildirimleri ve sistem tepsisi — 2/2

1. Metis'i tamamen kapatıp `npm.cmd run desktop` ile yeniden aç. Yeni kurulum dosyası gerekmiyor.
2. **Bildirimler → Windows bildirimleri ve arka plan** bölümünü aç.
3. **Windows bildirimlerini aç**, istediğin kaynakları ve saat dilimini seç. İçerik önizlemesi varsayılan kapalıdır.
4. Sessiz saatleri ayarla (varsayılan 22:00–08:00), **Ayarları kaydet**. Aralık gece yarısını geçebilir. Aynı başlangıç/bitiş reddedilir.
5. Denemek için sessiz saat dışında **Test bildirimi gönder**. Deneme kişisel veri içermez; Windows'un kendi bildirim/rahatsız etmeyin ayarları görünürlüğü etkiler.
6. İstersen **Pencereyi kapatınca sistem tepsisinde çalışmaya devam et** → **Ayarları kaydet**. X pencereyi gizler. Tepsi simgesine sol tıklayınca açılır; sağ tık menüsünden açma, duraklatma/sürdürme veya tamamen çıkış seçilir.

Tepsiye küçültme kapalıyken X uygulamadan çıkış ister; arayüzde kaydedilmemiş değişiklik varsa onay alınır. Tepsideki **tamamen çık** komutu, arayüz yanıt vermese de kullanılabilen yerel bir onay penceresi açar; kaydedilmemiş değişikliklerin kaybolacağını belirtir. Tepsi oluşturulamadıysa X uygulamayı gizlemez. Windows başlangıcında otomatik açılma eklenmedi.

**Arka planı duraklat** yerel otomasyon, tekrar planı ve Windows bildirimi kontrolünü durdurur. Elle çalıştırma ve bulut eşitleme izni ayrı kalır. Duraklatma aynı süreçte oturum yenilense de korunur; tamamen yeniden başlatınca sıfırlanır. Sessiz saatler yalnızca Windows bildirimlerini erteler, veri oluşturan kuralları durdurmaz. Sonraki kontrolde hâlâ uygun kaynaklar bildirilir; geçmiş günlerdeki etkinlikler geriye dönük bildirilmez.

Görevler/aktif hedefler günlük kontrol saatinden sonra, saatli etkinlikler seçilen 0/5/15/30/60 dakika önce aday olur. Gece yarısından hemen sonraki etkinlikler önceki akşamdan değerlendirilebilir. Takvim saat dilimi ve tekrarlanan oluşumlar mevcut planlama motorundan alınır. Okundu, ertelendi, tamamlandı veya silindi durumları sonraki kontrolde yeniden değerlendirilir. Aynı görev/hedef vadesi ve etkinlik oluşumu yeniden gönderilmez; aynı gün etkinliğin yalnızca saatini değiştirmek ikinci bildirim üretmez. Ertelemeyi farklı güne almak yeni bildirim adayı oluşturur. Otomasyon mesajlarında son 7 günün okunmamış kayıtları değerlendirilir.

Kontrol başına en fazla 3 bildirim, bunun en fazla 2'si otomasyon mesajıdır. Hatırlatmalar 500 satırlık dönen tarama penceresiyle değerlendirilir; çok büyük listelerde gecikme olabilir. İşlem niyeti önce SQLite'a kaydedilir. Hazırlama hataları 60 ve 300 saniye beklemeyle en fazla 3 kez denenir. Çökme sırasında sonucu belirsiz kalan gönderim otomatik tekrarlanmaz; **Son bildirim denemeleri → Yeniden dene** olası çift bildirim uyarısıyla yeniden açılabilir. Kaynağı artık uygun olmayan kayıt tekrar gönderilmez.

**Altyapıya iletildi**, Windows'un bildirimi gösterdiği veya kullanıcının okuduğu anlamına gelmez. Kullanılan eklenti OS çağrısını arka plana bırakır; Windows kaynaklı son gösterim hataları için teslim garantisi vermez. [Tauri Windows bildirim notları](https://v2.tauri.app/plugin/notification/): geliştirmede PowerShell adı/simgesi görülebilir; Metis kimliği ve tıklama kabulü kurulu son sürümde doğrulanacak. Bildirim üzerinden açılma başarısızsa tepsi veya uygulama penceresinden Bildirimler'e girilebilir.

Oturum kimliği ve bitiş zamanı bellekte tutulur; token/parola arka plan motoruna taşınmaz. Oturum süresi biterse veya çıkış yapılırsa yeni işler durur. Uyku ve tamamen kapalı süreçte çalışma yoktur; uyanışta geçerli oturumla mevcut güne ait uygun işler kontrol edilir. Gizli pencerenin ağ eşitlemesi hâlâ mevcut web arayüzü çalışma döngüsüne bağlıdır; kesintisiz arka plan bulut eşitlemesi iddiası yoktur.

Bildirim makbuzları hesap/taşınabilir yedeğe dahildir. Şema 22 yedekleri 23'e yükseltilir. Bildirim/tepsi tercihleri ve tarama imleci yedeğe taşınmaz; geri yükleme bunları kapalı varsayılanlara sıfırlar. Mevcut uzlaştırma koruması sürer.

İkinci bölüm kontrolleri: native bildirim zamanlaması/tekrar/yedek testleri; eski SQLite geçişi; oturum bağlama ve yerel şema kontrolleri; Edge üzerinde yapay IPC ile gerçek ayar ekranı, kaydetme çatışması, sessiz saat reddi, duraklatma, belirsiz gönderim onayı ve kirli formdan çıkış. Canlı Supabase veya gerçek OS bildirimi bu otomatik testlerin parçası değildir. API/SQL bu bölümde değişmedi; kurulum/EXE paketi üretilmedi.

İkinci bölüm sonucu: 5 odaklı native test + 2 SQLite kurulum/yükseltme testi, 4 dosyada 63 oturum/şema testi ve 1 Edge arayüz senaryosu geçti. TypeScript/Vite derlemesi geçti; mevcut büyük JavaScript parçası uyarısı sürüyor. Test derlemesi yapıldı, dağıtılabilir EXE/kurulum oluşturulmadı. `npm.cmd run test:desktop-ui` yalnızca izole yapay IPC kullanır.
