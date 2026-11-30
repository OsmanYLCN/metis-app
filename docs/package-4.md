# Paket 4 — Finans

30 Kasım 2026 · v0.53.0 · SQLite 18 · merkezi PostgreSQL 0013.

**1/2 tamamlandı:** nakit/banka hesapları, hesap bağlantılı gelir/gider, transferler, bakiyeler, gerekçeli düzeltme/iptal, raporlar, eşitleme ve yedek desteği. **2/2 kalan:** kredi kartı hesapları, taksit planları, ekstreler, borç/ödeme takibi ve bunların aynı veri modeline bağlanması. Paket 4 bütünü henüz tamamlanmadı.

## Tek kurulum adımı

Kullanıcı önceki 0012 SQL kurulumunu tamamladığını bildirdi. Şimdi:

1. Supabase → **SQL Editor → New query**.
2. [0013_money.sql](../services/api/Database/Migrations/0013_money.sql) dosyasının tamamını yapıştır → **Run**. Dosyada parola veya proje referansı doldurulmaz. Önceden başarıyla çalıştırılmış SQL dosyalarını tekrar çalıştırma.
3. API terminalinde **Ctrl+C**, ardından `npm.cmd run dev:api`.
4. Metis'i kapatıp proje klasöründe `npm.cmd run desktop` ile yeniden aç.

Yerel şema açılışta otomatik yükselir. Merkezi kurulum yapılmadan yeni finans alanlarının gönderimi kabul edilmez; yerel kayıtlar korunur. Bu çalışma SQL'i canlı Supabase'e uygulamadı, servis açmadı ve kurulum EXE'si üretmedi.

## Kullanım

- **Finans → Hesap ekle:** banka veya nakit hesabı, ad, başlangıç bakiyesi ve tarihi. Başlangıç bakiyesi gelir değildir; ayrıca gelir kaydı olarak tekrar eklenmemeli. Hesap kartına basarak düzenle veya arşivle. Arşivlenmiş hesap bakiyesi geçmişiyle birlikte görünür; yeni hareketlerde seçilemez.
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

Finans ayrıntıları gelir/gider kaydıyla aynı bulut sürümünü paylaşır. Hesaplar ve transferler ayrı doğrulanan kayıt türleridir. Hesap bulutta onaylanmadan ona bağlı yeni hareket gönderime hazırlanmaz. Farklı hesapların verisine referans reddedilir. Tutar, yön, hesap ve iptal alanları ayrı ayrı birleştirilmez; eşzamanlı değişiklik görünür çakışma olarak çözülür. Eski istemcilerin `book` alanını göndermemesi sunucuda mevcut hesap/iptal bilgisini silmez.

Gelen hesap henüz bu cihaza alınmadıysa hareket korunur ve eksik hesap uyarısı gösterilir. Tam bakiyeler için eşitleme tamamlanmalıdır. Yeni istemciler kullanılmalıdır; eski istemciler yeni hesap/transfer kayıt türlerini görüntüleyemez.

Yerel geçmiş, bu cihazda gözlenen son 100 kayıt sürümünün önceki/sonraki durumunu saklar; buluttan uygulanan değişiklikler dahildir. Bu liste tüm cihazların eksiksiz denetim günlüğü değildir. Sunucudaki başarılı değişiklikler mevcut merkezi değişiklik günlüğüne girer. Daha önceki eski kayıtlar için geçmiş uydurulmaz.

Hesaplar, transferler, gelir/gider hesap bilgisi ve yerel geçmiş hesap yedeği ve taşınabilir yedeğe dahildir. SQLite 17 yedekleri yeni tablolar boş olacak şekilde yükselir. Geri yükleme sonrasında mevcut bulut uzlaştırma koruması devam eder.

## Doğrulama

- TypeScript/Vite üretim derlemesi ve .NET Release derlemesi.
- İki native kontrol grubu: eski kayıt koruması, dengeli transfer, tekrar kaydetme, hesap ayrımı, eski sürüm reddi, gerekçeli iptal ve rapor etkisi, yedek dönüşü, hesap önkoşulu, gönderim sürerken yapılan düzenlemeyi koruma ve ikinci izole veritabanına alma.
- İzole PGlite üzerinde 0001–0013: eski veri/istemci uyumu, referans/yetki kontrolleri, arşiv, sürüm çatışması, düzeltme nedeni, tekrar deneme makbuzu ve değişiklik akışı.
- API sözleşmesi: tutar, tarih, farklı hesaplar ve eski/yeni gelir-gider biçimi. SQLite 18 durum köprüsünün altı testi.
- Gerçek React ekranı + yapay IPC: hesap ekleme, virgüllü tutarı kuruşa çevirme, hesap seçme, gerekçeli iptal ve transfer. Görsel kontrol yapıldı; canlı banka/Supabase verisi kullanılmadı.

Komutlar: `npm.cmd run test:money`, `npm.cmd run test:money-ui`, `dotnet tests/api/bin/Release/net10.0/PersonalOS.Api.Tests.dll --check-money-contract`. Native filtre: `money::tests`.

İki fiziksel cihaz kabulü ve Windows setup, önceki karar doğrultusunda son sürümde yapılacak. Sonraki onayda Paket 4'ün ikinci bölümü tamamlanacak; Paket 5'e henüz geçilmedi.
