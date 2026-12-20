# Performans ve kurtarma

Metis Pre 0.98.0 · Windows masaüstü

## Açılış ve yerel veriler

Oturum açılınca çalışma alanı ayrı yüklenir. Genel bakış, gizli bölümlerin tek başına ihtiyaç duyduğu sorguları çalıştırmaz. Not özetleri en fazla üç, proje özetleri beş kayıt ister. Metin gövdeleri önizlemeye gönderilmez.

Şifreli veritabanı ilk bağlantıda ve açıkça durum denetlendiğinde kontrolden geçer. Son başarılı denetimin bilgileri en çok 15 dakika bellekte tutulur. Yeni bağlantı kendi anahtarını açar ve veritabanı kimliğini, şema sürümünü, geçiş günlüğünü ve WAL ayarını karşılaştırır. Değişiklik varsa denetim tekrarlanır. Şifreleme anahtarları ve kullanıcı kayıtları bu önbellekte tutulmaz. Ayarlar → Veri ve yedekler → Bütünlüğü doğrula seçeneği kapsamlı inceleme yapar.

Görevler ve notlar satır satır okunur. Genel arama sonuçları sıralanırken geçerli sayfanın sonuna kadar gerekli en iyi eşleşmeler saklanır. Kayıtlar ekranındaki ters bağlantılar ve not sayfaları için tam dizin hâlâ gereklidir. Dosya ekleme, doğrulama ve dışa aktarma 256 KiB parçalarla çalışır. Mevcut dosya başına 20 MiB sınırı geçerlidir. Metin tanıma gibi işlemler dosyanın tamamına ihtiyaç duyabilir.

## Arka plan

Olağan eşitleme aralığı görünür pencerede 30 saniye, gizli pencerede 2 dakikadır. Yerel kayıt, yeniden bağlantı ve bekleyen gönderimler bu aralığı beklemeden işlenebilir. Son başarılı kontrolden 15 saniye geçmeden yalnızca pencereye dönmek yeni istek başlatmaz. Aynı anda başlayan bağlantı kontrolleri tek ağ isteğini paylaşır. Sonuç sonraki istekler için saklanmaz.

## Kesintiden sonra

- Bir ekran açılamazsa **Tekrar dene** seçeneğini kullan veya başka bir bölüme geç. Kaydedilmemiş düzenlemeler kaybolabilir.
- Dosya aktarımında yarıda kalan yerel içe aktarma işlemi geri alınır. Dışa aktarmada doğrulama tamamlanmadan hedef dosya değiştirilmez.
- Bekleyen geri yükleme doğrulanamazsa ve önceki veri dosyası bulunursa Metis önceki verilerle açılmayı önerir. **Evet** seçeneği önceki alanı denetleyip bekleyen işlemi durdurur. Kurtarma kopyası korunur. **Hayır** seçeneği açılışı durdurur. Bir sonraki açılışta yeniden denersin.
- [Yerel yedek ve anahtarlar](local-recovery.md) · [Taşınabilir yedek](portable-recovery.md)

## Yerel ölçüm

Önceki ve güncel arayüz derlemelerinde sıkıştırılmamış ana JavaScript dosyası yaklaşık 498 KB ve 294 KB çıktı. Oturumdan sonra yüklenen çalışma alanı ayrıca 194 KB.

1.200 yapay görevle Windows üzerinde yapılan son denemede beş tam veritabanı kontrolü toplam 157 ms, beş tekrar bağlantı toplam 28 ms sürdü. Bu karşılaştırma aynı geliştirme derlemesinde iki bağlantı yolunu ölçer. Uygulamanın uçtan uca açılış süresi ayrıca ölçülmelidir.

J2’de kurulu sürümle ilk açılıştan etkileşime kadar geçen süreyi, boşta ve büyük listede bellek ve işlemci kullanımını, ağ kesintisini ve zorla kapatma sonrası kurtarmayı kontrol et. Gerçek kullanıcı verisi kullanma.
