# Metis’te finans planı

[Metis’e dön](../README.md) · [Hesaplar, kartlar ve bütçeler](package-4.md)

**Finans → Özet** ekranı, girdiğin hesap hareketlerini ve planlarını birlikte gösterir. **Yalnızca kayıtlar** seçeneğiyle tahminleri dışarıda bırakabilirsin. Metis banka hesabına bağlanmaz ve ödeme başlatmaz.

## Günlük takip

- **Özet → Finans takvimi** içinde ayın hareketlerini, kart kesimlerini, ödemeleri ve hedef tarihlerini süzebilirsin. Bir planın adına tıklayarak düzenleyebilirsin.
- **Maaşlar → Gelir kaynakları** bölümüne maaşın dışındaki gelirlerini ekle. **İşlemler → Planlananlar** içinde fatura ve abonelikler başlangıçta aylık tekrarlanır. Tekrarı değiştirebilirsin.
- Düzenli bir tutar değiştiğinde değişikliğin başladığı ayı seç ve planı düzenle. Seçili aydan itibaren değiştirme seçeneği önceki ayları korur. Kısa bir ayda yeni ilk tarihi kontrol et. Bu gün sonraki tekrarlarda da kullanılır.
- **Borçlar → Kişisel borç ve alacak** altında kişi, vade ve tutarı gir. Parça parça ödeme veya tahsilat ekle. **Özet → Birikim** içinde hedef oluştur, para ekle veya çek. Hareket geçmişinden hatalı girişi silebilirsin. Bu iki takip hesap bakiyesini ve net durum tahminini değiştirmez. Gerçek para hareketini hesaplarında ayrıca kaydet.
- Takiplerde TRY, USD, EUR, GBP, CHF, CAD ve AUD kullanabilirsin. Dövizli bir hareket planında bir birimin TL karşılığını elle gir. Plan bu kurla TL'ye çevrilir. Hesap defteri TL olarak kalır.
- Kredide **Erken ödeme** ek bir ödeme planlar. Kalan taksitler borçla sınırlıdır. Bankanın kapama komisyonu veya günlük faiz hesabı modellenmez.

## Geçmişe ve geleceğe bak

- Ayı ve yılı ayrı seçebilir veya oklarla aylar arasında gezinebilirsin. **Bu ay** seni bugüne getirir.
- **Son 12 ay** grafiği seçili ayda biter. Grafikte bir aya tıklayarak o ayın banka bakiyesini, borçlarını, net durumunu ve günlük harcamalarını inceleyebilirsin.
- **36 aylık tahmin** seçtiğin aydan ileriye bakar. **36 aylık tablo → Geçmişe bak** seçtiğin ayla biten üç yılı açar.

**Plan ayarları** bölümündeki devir ayı, banka açılış tutarının uygulanacağı aydır. Otomatik devirde önceki ayın kapanışı kullanılır. Elle girdiğin tutar o ayın banka açılışının yerini alır. Daha eski bir hareketi kaydetmek için devir ayını değiştirmen gerekmez.

## Daha önce çektiğin bir krediyi ekle

İki ay önce başlayan bir krediyi bugün eklediğini düşün.

1. **Borçlar → Borç ekle** yolunu izle. Borcun başladığı tarihi ve o tarihteki borç tutarını gir.
2. **Kredi → Taksit planı ekle** ile ilk taksit tarihini, taksit tutarını ve sayısını belirle.
3. **Özet** ekranında ilk taksit ayına dön. Geçmiş taksitler tahmini borçtan ve banka bakiyesinden düşer. Metis bu işlemle hesabına ödeme kaydı eklemez.
4. Ödenmemiş veya hesap hareketi olarak ayrıca kaydettiğin bir taksiti **İşlemler → Planlananlar** altında ilgili ay için atla. Böylece aynı ödemeyi iki kez saymazsın.

Taksit planını değiştirmek için borcun altındaki tarih ve tutara tıkla. Eski sürümden gelen tarihsiz borçların başlangıcı, ilk planın devir ayının ilk günüdür.

## Düzenli gelir ve harcamalar

**Maaşlar** bölümüne net tutarı yalnızca değiştiği aylarda gir. Boş ay önceki tutarı devralır. Sıfır girmek maaş tahminini durdurur. O ay için **Maaş** kategorisinde gelir kaydı varsa tahmin bu kaydı kullanır.

**İşlemler → Planlananlar** altında gelir, sabit gider, günlük harcama veya borç ödemesi oluşturabilirsin. Hareketi tek seferlik, belirli sayıda ay boyunca veya her ay tekrarlanacak şekilde ayarla. Maaş dışındaki bir planı hesap hareketi olarak ayrıca kaydedersen planda o ayı atla.

## Tutarlar nasıl hesaplanır?

| Gösterge | Hesaplama |
| --- | --- |
| Net durum | Banka bakiyesine varsa alacak bakiyesi eklenir ve toplam borç çıkarılır. |
| Günlük limit | Aylık gelirden sabit giderler, borç ödemeleri ve günlük harcamalar çıkarılır. Pozitif kalan tutar içinde bulunduğun ay için bugün dahil kalan gün sayısına, gelecek aylar için ayın toplam gün sayısına bölünür. Geçmiş aylarda limit sıfırdır. |
| Borç faizi | Ay başındaki pozitif borç üzerinden hesaplanıp ay sonunda eklenir. Ay içinde başlayan borçta ilk kısmi ay için faiz eklenmez. |
| Kart ödemesi | Kart alışverişi borcu hemen artırır. Hesaba bağlı kartlarda harcama ve taksitler kesim gününe kadar o ekstreye, sonrasında bir sonraki ekstreye girer. Tahmini ödeme kesime kartın ödeme süresi eklenerek bulunur. Kayıtlı ödemeler düşülür. Elle eklenen kart borçlarında genel ödeme günü kullanılır. |

**Hesaplar** bölümündeki kartlar hesaba zaten dahildir. Hesaplanan ekstre ve tahminler yalnızca girdiğin bilgilere dayanır. Gerçek ekstre, bordro ve asgari ödeme tutarlarını ilgili kurumdan kontrol et.

Finans planın bu cihazda hesabına özel saklanır ve yerel yedeğe girer. Desteklenen hesap hareketleri eşitlenebilir. Plan eşitlemesi başlangıçta kapalıdır.

## Raporlar ve sınırlar

**Finans → Raporlar** altında aylık ve yıllık grafikler seçili dönemdeki tüm geçerli kayıtları önceki dönemle karşılaştırır. Yıllık görünüm, yılın tamamına girilmiş kayıtları kapsar. Taksitli alışverişler alışveriş gününde sayılır. Transferler gider değildir. **PDF raporu** ile önizlemeyi açıp yazdırma penceresinden PDF olarak kaydet.

- **Yatırımlar** altında her varlığın toplam maliyetini ve son değerini TL olarak gir. Aynı adın seçili ay sonuna kadarki en son değeri kullanılır. Banka bakiyene zaten dahil bir tutarı ayrıca ekleme.
- **Tahminler** aylık net değişim ile tek seferlik gideri 36 aylık banka tahminine uygular. Mevcut borç bitişleri ve birikim hedefleri ayrı gösterilir. Bu deneme kayıt oluşturmaz.
- **Özet → Günlük harcama sınırı** ile o ay için kişisel bir sınır belirle. Önerilen günlük limitten bağımsızdır. Bu ayın bugünkü kayıtları ve **Bütçeler** bölümündeki kategori kullanımları %80 ve %100 eşiklerinde ekran içinde uyarı verir.
- **Dosya aktarımı** ile aylık veya tüm TL gelir ve gider kayıtlarını Excel ya da CSV olarak indir. Yüklemeden önce örnek dosyayı kullan. İlk çalışma sayfasında beş sütun, en fazla 500 hareket ve 2 MB dosya desteklenir. Formülleri önce değere çevir. UTF-8 CSV için noktalı virgül veya virgül kullan. Tarihi, türü, başlığı, kategorisi ve tutarı aynı olan satırlar atlanır. Onaydan sonra hesap atanmadan eklenir. Aktarım yarıda kalırsa başarılı kayıtlar korunur. Bu dosyalar tam yedek değildir.

## Gizlilik ve bulut

**Finans → Plan ayarları → Gizlilik ve plan eşitleme** içinde 6–12 basamaklı bir ekran PIN’i belirleyebilirsin. PIN ve gizleme tercihi bu cihaz ve hesaba özeldir. PIN veritabanını, dışa aktarılan dosyaları veya diğer bölümlerin arama sonuçlarını şifrelemez. Tutarları gizleme Finans içeriğini perdeler ve genel bakışta finans özetini gizler.

1. Önceki geçişlerin ardından Supabase SQL Editor’da [0021_finance_plans.sql](../services/api/Database/Migrations/0021_finance_plans.sql) dosyasının tamamını bir kez çalıştır.
2. Güncel API ile Metis’i yeniden aç. Plan ayarlarında **Finans planımı hesabımla eşitle** seçeneğini kullanacağın her cihazda etkinleştir.
3. Metis açıkken plan kaydında, bağlantı gelince ve 90 saniyede bir kontrol yapılır. Farklı iki kopya varsa yerel yedek aldıktan sonra aynı ayarda korunacak kopyayı seç. Tercih planın tamamı içindir. Kapatmak bulut kaydını silmez. Bulut son sürümü saklar, sürüm geçmişi için yerel yedek al.
