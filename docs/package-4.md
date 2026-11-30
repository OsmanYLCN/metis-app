# Paket 4 — Finans

30 Kasım 2026 · v0.54.0 · SQLite 19 · merkezi PostgreSQL 0013–0014.

**İki bölümün geliştirmesi tamamlandı:** nakit/banka/kredi kartı hesapları, hesap bağlantılı gelir/gider, transferler, taksit planı, hesaplanan ekstre, kısmi/tam ödeme, bakiyeler, gerekçeli düzeltme/iptal, raporlar, eşitleme ve yedek desteği. Canlı SQL kurulumu ve iki fiziksel cihaz kabulü ayrı doğrulama adımlarıdır.

## Kurulum — Supabase'de iki dosyanın sırası

1. Supabase → **SQL Editor → New query**.
2. **0013'ü henüz çalıştırmadıysan:** [0013_money.sql](../services/api/Database/Migrations/0013_money.sql) dosyasının tamamını yapıştır → **Run**. Başarılıysa yeni sorguya geç. Daha önce başarıyla uyguladıysan tekrar çalıştırma.
3. Yeni sorguya [0014_cards.sql](../services/api/Database/Migrations/0014_cards.sql) dosyasının tamamını yapıştır → **Run**. Parola veya proje referansı doldurulmaz.
4. API terminalinde **Ctrl+C**, ardından `npm.cmd run dev:api`.
5. Metis'i kapatıp proje klasöründe `npm.cmd run desktop` ile yeniden aç.

Yerel şema açılışta otomatik yükselir. Merkezi kurulum yapılmadan yeni finans alanlarının gönderimi kabul edilmez; yerel kayıtlar korunur. Bu çalışmada canlı Supabase'e SQL uygulanmadı, servis açılmadı ve kurulum EXE'si üretilmedi.

## Kart, taksit ve ödeme kullanımı

- **Finans → Hesap ekle → Kredi kartı:** ad, limit, hesap kesim günü ve kesimden kaç gün sonra ödeme yapılacağı. Başlangıç borcunu eksi bakiye olarak gir. Kart numarası/CVV tutulmaz. Limit sonradan değiştirilebilir; hesap türü ve kredi kartının kesim/ödeme döngüsü geçmişi yeniden yorumlamamak için oluşturulduktan sonra sabittir. Banka koşulu değişirse bu sürümde yeni hesapla takip edilir; tarih aralıklı koşul değişimi yoktur.
- **Taksitli alışveriş:** kart, kategori, toplam alışveriş tutarı, alışveriş tarihi, ilk taksit tarihi ve 1–120 taksit. Her taksit en az bir kuruş olmalı. Bu alışveriş için ayrıca normal gider kaydı ekleme.
- **Kartlar, ekstreler ve taksitler:** üstte seçilen ayın kesimi ve ödeme tarihi, bugünkü toplam borç, kullanılabilir limit, gelecek taksitler ve ekstrede kalan borç. Planları açarak her taksidin tarihini ve tutarını gör; gerekçeyle düzenle veya iptal et. Karttaki son 20 ödeme açılabilir; tüm transferler hareket listesindeki hesap filtresinde bulunur.
- **Ödeme kaydet:** karta giden transfer taslağını kalan ekstre borcuyla doldurur. Gönderen banka/nakit hesabını seç, kısmi ödeme için tutarı azalt, tarihi kontrol et ve kaydet. Kaydetmeden ödeme oluşmaz. Bankaya para göndermez; senin yaptığın ödemeyi kaydeder. Mevcut transfer üzerinden düzenleme/iptal yapılır. Ödeme ikinci kez gider yazılmaz.

## Kart hesaplarının anlamı ve sınırları

Taksit planı tek atomik kayıt olarak saklanır ve eşitlenir. Aylık satırlar bundan türetilir; ayrı finans kayıtları olarak çoğaltılmaz. Toplam tam sayı kuruşa bölünür, kalan kuruşlar ilk taksitlere dağıtılır: 100,00 ₺ / 3 = 33,34 + 33,33 + 33,33. İlk taksit ayın 31'iyse kısa aylarda son güne iner; sonraki uygun ayda yeniden 31 olur. İlk taksit alışverişten önce olamaz.

Toplam alışveriş borcu ve limit etkisi alışveriş tarihinde oluşur. Aylık gider, kategori bütçesi ve analiz ise taksidin tarihindeki tutarı kullanır. Bu yüzden aylık gider ile kart bakiyesindeki değişim aynı olmak zorunda değildir. Gelecek taksitler ayrıca görünür. Planın düzeltilmesi/iptali ilgili tüm dönemleri yeniden hesaplatır; geçmiş sürümler korunur. Bankanın taksit iptali/iade takvimi otomatik alınmaz.

Ekstre bankadan alınmış resmî belge değil, kullanıcının kayıtlarından yapılan hesaplamadır. Kesim günü ayın sonuna sınırlandırılır; son ödeme tarihi buna belirtilen takvim günü eklenerek bulunur. Dönem borç/alacak hareketleri önceki kesimden sonraki ve bu kesime kadarki kayıtları içerir. Devreden borç dahildir. Ödeme ve iadeler en eski borcu azaltacak biçimde toplam borçtan düşülür. Geçmiş ekstrede kalan borç bugün yapılan ödemelerle de azalır; bu ekran dondurulmuş tarihsel banka ekstresi değildir. İleri tarihli ödemeler tarihleri gelmeden düşülmez. Açık dönem, ödeme bekleyen, kısmen ödenmiş, borcu kalmamış ve ödeme tarihi geçmiş durumları gösterilir. Bugün henüz kesilmemiş dönemler bugüne kadar hesaplanır.

Faiz, asgari ödeme, tatil/iş günü kaydırması, döviz, banka bağlantısı veya bankaya ödeme talimatı bu sürümde yoktur. Ekstre ve ödeme tarihini bankanın belgesiyle karşılaştır. Limit eksiye düşebilir; bu durum gösterilir ve gerçekte yapılmış kaydı girmeyi engellemez.

## Kullanım

- **Finans → Hesap ekle:** banka, nakit veya kredi kartı hesabı, ad, başlangıç bakiyesi ve tarihi. Başlangıç bakiyesi gelir değildir; ayrıca gelir kaydı olarak tekrar eklenmemeli. Hesap kartına basarak düzenle veya arşivle. Arşivlenmiş hesap bakiyesi geçmişiyle birlikte görünür; yeni hareketlerde seçilemez.
- **Gelir / gider:** hesap, kategori, kuruş hassasiyetinde tutar, tarih ve not. Hesap seçmeden de kayıt tutulabilir; bu tutarlar açıkça **Hesaba bağlanmamış** bölümünde gösterilir.
- **Transfer:** gönderen ve alan hesap farklı olmalı. Tek hareket iki hesabı birlikte etkiler. Transfer tutarı gelir/gider, kategori bütçesi ve aylık net toplamlarına dahil edilmez. Transfer ücreti varsa ayrı gider kaydı olarak eklenir.
- **Hareket → Aç:** tutarı, hesabı ve diğer alanları düzeltirken neden girilir. **Kaydı iptal et** geçmişi korur, hareketin bakiye/rapor etkisini kaldırır. İptalleri göster ile yeniden açıp gerekçeyle etkinleştirmek mümkündür. Yeni ekranda fiziksel silme kullanılmaz.
- **Kopyala:** yeni kimlikle taslak oluşturur; kaydetmeden işlem oluşmaz. Formda Ctrl+S kullanılabilir.
- Ay, hesap, başlık/kategori araması, iptal filtresi ve 50 hareketlik sayfalama. Üst aylık metrikler tüm hesapları kapsar; alttaki hesap/arama filtresi hareket listesini daraltır.
- Kategori gider dağılımı, önceki ay karşılaştırması ve bütçeler korunur. Bütçe, analiz ve aylık toplamlar iptal edilmiş giderleri dışarıda bırakır.

## Verinin korunması ve hesaplama

Eski `finance_entries` satırları taşınıp yeniden oluşturulmaz: kimlikleri, tutarları, tarihleri ve mevcut bulut sürüm bağlantıları korunur. Hesap bilgisi olmayan kayıtlar boş hesap bağlantısıyla yeni modele dahil edilir. İlgili hareketi açıp bir hesap seçmek yeterlidir; tutarı tekrar girmek veya yeniden içe aktarmak gerekmez. Eski kayıtlara varsayımsal banka hesabı veya başlangıç bakiyesi atanmaz.

Her gelir/gider için hesap ve sistem gelir/gider karşılığı; başlangıç bakiyesi için hesap ve başlangıç karşılığı; transfer için iki hesap karşılığı üretilir. Bu dengeli hareketler aynı atomik kayıttan türetilir, bağımsız gönderilen iki transfer satırı değildir. Bakiye sorgusu toplamın sıfır olduğunu doğrular. Tutarlar TRY kuruş tam sayısıdır; döviz dönüşümü veya banka bağlantısı yoktur.

Bakiyeler seçili ayın sonuna kadarki kayıtları kapsar. Başlangıç bakiyesi belirtilen tarihte eklenir; ondan önceki tarihli hareketler de kendi tarihlerinde hesaba katılır. Aynı geçmiş tutarın hem başlangıç bakiyesinde hem eski hareketlerde bulunması çift sayım yaratır; başlangıç değeri buna göre girilmelidir. Düzeltme ve iptal ilgili hareketin özgün tarihindeki raporu yeniden hesaplatır; kapatılmış muhasebe dönemi veya ters kayıtla dönem kilidi bu bölümde yoktur.

Finans ayrıntıları gelir/gider kaydıyla aynı bulut sürümünü paylaşır. Hesaplar, transferler ve taksit planları ayrı doğrulanan kayıt türleridir. Taksit hesabı kullanıcıya ait bir kredi kartı olmalıdır. Hesap bulutta onaylanmadan ona bağlı yeni hareket gönderime hazırlanmaz. Farklı hesapların verisine referans reddedilir. Tutar, yön, hesap ve iptal alanları ayrı ayrı birleştirilmez; eşzamanlı değişiklik görünür çakışma olarak çözülür. Eski istemcilerin `book` alanını göndermemesi sunucuda mevcut hesap/iptal bilgisini silmez.

Gelen hesap henüz bu cihaza alınmadıysa hareket korunur ve eksik hesap uyarısı gösterilir. Tam bakiyeler için eşitleme tamamlanmalıdır. Yeni istemciler kullanılmalıdır; eski istemciler yeni hesap/transfer/taksit kayıt türlerini görüntüleyemez.

Yerel geçmiş, bu cihazda gözlenen son 100 kayıt sürümünün önceki/sonraki durumunu saklar; buluttan uygulanan değişiklikler dahildir. Bu liste tüm cihazların eksiksiz denetim günlüğü değildir. Sunucudaki başarılı değişiklikler mevcut merkezi değişiklik günlüğüne girer. Daha önceki eski kayıtlar için geçmiş uydurulmaz.

Hesaplar, transferler, taksit planları, gelir/gider hesap bilgisi ve yerel geçmiş hesap yedeği ve taşınabilir yedeğe dahildir. SQLite 17 yedekleri yeni tablolar boş olacak şekilde yükselir; SQLite 18 yedekleri şema 19 için normalleştirilir. Geri yükleme sonrasında mevcut bulut uzlaştırma koruması devam eder.

## Doğrulama

İlk bölümdeki doğrulamalara ek olarak bu bölümde:

- TypeScript/Vite üretim derlemesi ve .NET Release derlemesi geçti. Vite mevcut tek ana paket için 500 kB boyut uyarısı veriyor; derleme başarısız değil.
- İki native kontrol grubu: artık yıl/ay sonu, kuruş korunumu, SQLite ve Rust taksit tarih/tutarlarının aynı olması, bütçe/rapor, kısmi/tam ödeme ve iptal, aynı işlem tekrarı, kredi kartı koşulu, hesap ayrımı, gönderim önkoşulu, yedek dönüşü ve ikinci izole veritabanına alma.
- İzole PGlite üzerinde 0001–0014: sahiplik, yalnızca kredi kartına taksit, tarih/tutar sınırları, sabit kesim döngüsü, limit değişimi, arşiv, düzeltme nedeni, tekrar makbuzu, sürüm çakışması ve değişiklik akışı.
- API sözleşmesi: kredi kartı alanları, eksik alan reddi, taksit tutarı ve tarih sınırları.
- Gerçek React ekranı + yapay IPC: hesap, kart, kuruşlu tutar, taksit, ödeme taslağında doğru hedef/tutar, kısmi ödeme ve gerekçeli iptal. Hesaplama doğruluğu yapay IPC'den değil yukarıdaki native kontrollerden gelir.

Komutlar: `npm.cmd run test:cards`, `npm.cmd run test:money-ui`, `dotnet tests/api/bin/Release/net10.0/PersonalOS.Api.Tests.dll --check-money-contract`. Native filtre: `cards::tests`.

Canlı banka/Supabase üzerinde yazma testi yapılmadı. İki fiziksel cihaz kabulü ve Windows setup, önceki karar doğrultusunda son sürümde yapılacak. Sonraki paket **Paket 5: notlar ve dosyalar**; kullanıcı onayı beklenir.
