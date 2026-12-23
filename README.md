# Metis

**Windows masaüstü v0.99.3** · Ön sürüm · Türkçe ve İngilizce (ön izleme)

[Windows kurulumu ve güncellemeler](docs/windows-release.md) · [Sürüm notları](releases/0.99.3.txt) · [Yayın kontrolleri](docs/production.md)

**Yayın durumu** — Bu sürüm test aşamasında. Canlı hizmetler, yedekten dönüş, imzalı yükseltme ve iki fiziksel cihazdaki denemeler henüz doğrulanmadı. `npm run check:release` yerel hazırlık durumunu gösterir. Görsellerdeki kayıtlar örnektir.

Metis, günlük planını, notlarını, alışkanlıklarını ve bütçeni bir arada tutabileceğin kişisel bir çalışma alanı. Örneğin bir gezi için proje açabilir, hazırlıklarını takvime yerleştirebilir, biletlerini notlarına ekleyebilir ve harcamalarını aylık bütçende izleyebilirsin.

[![Metis genel bakışı. Günlük plan, görev dağılımı, takvim ve hedef ilerlemesi](docs/screenshots/metis/01-genel-bakis.png)](docs/screenshots/metis/01-genel-bakis.png)

| Görevler | Takvim |
| :---: | :---: |
| [![Proje, son tarih ve öncelik sütunlarıyla görev tablosu](docs/screenshots/metis/02-gorevler.png)](docs/screenshots/metis/02-gorevler.png) | [![Ay görünümünde etkinlikler, odak saatleri ve seçili günün görevleri](docs/screenshots/metis/03-takvim.png)](docs/screenshots/metis/03-takvim.png) |
| **Takip** | **Finans** |
| [![Alışkanlıkların 30 günlük renkli geçmişi](docs/screenshots/metis/04-takip.png)](docs/screenshots/metis/04-takip.png) | [![Banka bakiyesi, borç ve günlük harcama grafikleri](docs/screenshots/metis/05-finans.png)](docs/screenshots/metis/05-finans.png) |

Görseller Windows arayüzünden örnek kayıtlarla alındı. Tam boyutta incelemek için bir görsele tıkla.

[1.0 yol haritası](docs/roadmap-1.0.md) · [Başlarken](#başlarken) · [Özellikler](#özellikler) · [Veriler ve yedekler](#veriler-ve-yedekler) · [Geliştirici kurulumu](#geliştirici-kurulumu) · [Mimari](#mimari)

## Başlarken

Bir sayfadayken **F1** ile o sayfanın ipuçlarını açabilirsin. Dil seçimi, metin boyutu, yüksek kontrast ve geri bildirim için [kısa kullanım rehberine](docs/usage.md) bak.

**Paylaşılabilir Windows ön izlemesi** için ZIP’i ayıkla ve `Metis.exe` dosyasını aç. Bu sürüm Windows x64 ve WebView2 ile çalışır. Hesap işlemleri Supabase üzerinden yapılır. Çalışma kayıtları ayrı bir yerel klasörde kalır. Bulut eşitlemesi, dosya aktarımı ve çevrimiçi asistan kapalıdır. [Ön izleme rehberi](docs/preview.txt)

Elinde yapılandırılmış bir `Metis.exe` varsa Windows’ta **WebView2** ve **ASP.NET Core Runtime 10** kurulu olmalı. Kaynak koddan başlıyorsan [geliştirici kurulumuna](#geliştirici-kurulumu) geç.

1. **Metis’i aç.** Standart sürüm yerel hizmeti otomatik başlatır. Merkezi sürüm doğrudan sunucuya bağlanır. Ayrı bir terminal açman gerekmez.
2. **Giriş yap** veya **Hesap oluştur** ile kaydol. İlk girişte internet gerekir. E-posta doğrulaması istenirse gelen bağlantıyı açıp Metis’e dön.
3. **Hızlı ekle** ile bir görev oluştur ve bugünün tarihini seç. Görevin hem görev listende hem takvimde görünür.
4. **Genel bakış → Bölümleri düzenle** ile görmek istediğin bölümleri seç ve sırala. **Ayarlar → Sol menü** ile sık kullandığın sayfaları öne al.

### Çalışma alanını kendine göre düzenle

Yeni hesaplarda ilk girişte iki adımlı kurulum açılır. Hazır bir düzen seçebilir, kendi düzenini oluşturabilir veya kurulumu atlayabilirsin. Örnek gün içindeki görevler hesabına eklenmez. Kuruluma dönmek için **Ayarlar → Genel → Kurulumu aç** yolunu kullan. Düzeni uyguladığında seçtiğin açılış sayfasına geçersin.

- **Ayarlar → Hesap** bölümünde ad ve soyadı güncelleyebilirsin. Profil fotoğrafını, görünen adını ve kısa bilgini bu cihaza özel belirleyebilirsin.
- **Genel bakış → Bölümleri düzenle** ile bölümleri sürükle veya oklarla sırala. Tam ve yarım genişlik arasında geçiş yap. Dar pencerelerde bölümler tek sütuna geçer. Saate göre selamlama, özel karşılama metni, günün mesajı ve hızlı işlem sırası da burada ayarlanır.
- **Genel bakış → Yıldız** ile görev, proje, not, hedef ve etkinliklerde ara. En fazla 12 favori seçebilirsin. Birini favorilerden kaldırdığında asıl kayıt korunur.
- **Bugünkü ilerleme** ve haftalık grafik, görevlerin son tarihlerine göre hesaplanır. **Yaklaşan tarihler** önümüzdeki yedi günden en fazla beş görev, etkinlik veya hedef gösterir.

Kişisel düzen, favori bağlantıları, fotoğraf ve görünen ad bu cihazda hesap başına saklanır. Bunlar yerel veritabanı yedeklerine veya bulut eşitlemesine dahil değildir. Önceki ortak menü düzeni başlangıçta korunur. Tema aynı Windows profilinde ortaktır.

### Günlük kullanım

Hızlı ekle’nin yanındaki oktan kayıt türünü seçebilirsin. Tarih ve saat alanlarına doğrudan yazabilir veya alanın sağındaki simgeyle seçiciyi açabilirsin.

Sol menüde bir bölüme sağ tıklayarak sırasını ve açılış sayfasını değiştir. Görev satırlarında düzenleme ve kopyalama, dosyalarda favorilere ekleme ve dışa aktarma gibi işlemlere aynı şekilde ulaşabilirsin.

Görev tamamlama veya yeniden açma, dosya favorileri ve sol menüde sağ tıkla yapılan düzen değişiklikleri için kısa süreli **Geri al** seçeneği görünür. Bu seçenek son bildirime bağlıdır ve sayfadan ayrıldığında kapanır. Silme işlemlerini kapsamaz.

### Gelen kutusu ve hızlı ekleme

**Hızlı ekle → Gelen kutusu** ile bir fikri önce not olarak saklayabilirsin. Bekleyen bir satırda **Dönüştür** seçeneğine bas, kayıt türünü seç, ön izlemeyi kontrol et ve kaydet. Bekleyen kayıtları Notlar’daki **Gelen kutusu** koleksiyonundan da açabilirsin.

| Yazdığın metin | Seçtiğin tür | Ön izlemede göreceğin alanlar |
| --- | --- | --- |
| Yarın 14:00–15:00 Görüşme | Etkinlik | Yarın, başlangıç ve bitiş saati |
| Her salı 09:30 Kitap oku | Hatırlatma | İlk salı, saat ve haftalık tekrar |
| 20 dakika sonra Ara | Hatırlatma | Metnin yazıldığı andan 20 dakika sonrası |
| Dün market 320,50 TL | Harcama | Dünün tarihi ve 320,50 TL |
| Kaynak https://example.org | Bağlantı | Başlık ve web adresi |

Metis bu cihazda Türkçe ve İngilizce ifadeleri tanır. Örneğin etkinlik için “Tomorrow at 14:30 Dentist” de yazabilirsin. Gelen kutusundaki göreli tarihler için notun son güncelleme zamanı esas alınır. Algılamayı kapatabilir veya önerileri değiştirebilirsin. Kaydetmeden önce tarih ve tutarı gözden geçir.

Not ve bağlantı dönüşümleri mevcut notu günceller. Bağlantılar **Notlar → Bağlantılar** içinde saklanır. Başka bir kayıt türü oluşturulduğunda asıl not arşivlenir. Arşivleme aksarsa **Yalnızca arşivlemeyi dene** düğmesi yeni bir kayıt oluşturmaz.

Hatırlatmalar takvimde seçtiğin saatte devreye girer. Etkinlikler için ayarladığın erken uyarı süresi bu kayıtlara uygulanmaz. Windows uyarısı için Metis’in çalışması ve bildirimlerin açık olması gerekir. Sessiz saatler geçerlidir.

### Kayıtları birlikte düzenle

**Ctrl + Shift + K** ile **Kayıtlar** ekranını aç. Ayrıntılı aramadaki **Kayıtları düzenle** bağlantısını da kullanabilirsin. Sayfayı sürekli görmek için **Ayarlar → Sol menü** üzerinden ekle.

- Yıldızla favorilere ekle, iğneyle üstte tut. Zincir simgesinden başka bir kayda bağlan. Bağlantı her iki kayıttan da görünür.
- Satırları işaretleyip ortak etiket ekle veya kaldır. Notları koleksiyona, görevleri projeye, dosya ve klasörleri başka bir klasöre taşı. Üstteki kutu yalnızca açık sayfadaki en fazla 50 kaydı seçer.
- Görev, proje ve notları arşivleyebilir veya çöpe taşıyabilirsin. Sohbetlerde arşiv, dosya, klasör ve otomasyonlarda çöp kutusu kullanılır. **Geri yükle** ile seçili kayıtlar etkin listeye döner. Geri yüklenen otomasyon kapalı kalır. Bir işlem başarısız olursa ilgili kayıt seçili kalır.
- **Filtreler** altında metin, tür ve tarih aralığını birlikte kaydet. Bu aramaları **Ctrl + K** içinde de kullanabilirsin. Görünüm ve etiket süzgeci ayrı çalışır. Tarih aralığı iki uç günü de içerir. Tarihsiz kayıtlar tarih filtresinin dışında kalır.
- Arama Türkçe karakterleri sadeleştirir. En az dört harfli sözcüklerde başlıkta bir harf eksik, fazla, farklı veya yan yana iki harf yer değiştirmiş olabilir. Doğrudan eşleşmeler önce gelir.

**Cihazda kalan tercihler** arasında favoriler, son 100 görüntüleme, en fazla 30 kaydedilmiş arama ve kaydın kendi alanlarına sığmayan düzenleme bilgileri bulunur. Bunlar hesabına özeldir ve SQLite yedeğine dahil değildir. Görev, proje ve not etiketleri, not sabitleri ve desteklenen görev veya proje bağlantıları ise ilgili kayıtla saklanır.

### Özel tablolar

**Notlar** araç çubuğundaki tablo simgesi boş bir tablo açar. **Yeni not** yanındaki oktan okuma listesi, iş takibi, alışveriş veya etkinlik planıyla başlayabilirsin. Koleksiyon seçmediysen tablolar **Tablolar** koleksiyonuna eklenir.

- **Alan ekle** ile sütun oluştur. İlk sütun kayıt adıdır. Adına tıklayarak kaydı, sütun başlığına tıklayarak alanı düzenle. Diğer görünümlerde alanlar **Düzen ve filtre** altında.
- Formülde alan adlarını köşeli paranteze al. Örneğin `[Adet] * [Birim fiyat]` satır toplamını hesaplar. Çıkarma, toplama, çarpma, bölme ve parantez desteklenir. Tarih farkı gün olarak hesaplanır. Boş sayının değeri 0, işaretli onayın değeri 1.
- **İlişki** ile aynı tablodaki başka bir kaydı seç. **İlişki özeti** bu kayda bağlanan satırların sayısını veya sayı ve onay değerlerinin toplamını gösterir. **Not bağlantısı** ile aktif bir sayfayı açabilirsin.
- Tablo, liste, pano ve galeri aynı verileri gösterir. Görünüm, gruplama ve sıralama kaydedilir. Arama ve filtre geçicidir. Toplamlara yalnızca görünen ve sayısal değeri olan satırlar girer.
- Her tablo tek bir not olarak saklanır. Alanlar, satırlar ve sayfa bilgileri birlikte 20.000 karakterle sınırlıdır. Eşitleme ve geçmiş tüm tabloyu kapsar. Markdown ve PDF çıktıları hesaplanan sonuçları içerir.

### Sayfaları düzenle ve paylaş

- **Notlar → Sayfalar ve klasörler** tüm aktif sayfaları ağaç halinde gösterir. Kaydedilmiş bir nottan **Alt sayfa** oluştur veya **Sayfa düzeni** içinde üst sayfayı değiştir. Üst sayfa arşivlenirse alt sayfalar ana düzeyden açılabilir.
- **Sayfa düzeni** ile klasör, simge ve kapak seç. Klasör sayfa ağacını süzer. **Not özellikleri** içindeki koleksiyon ve etiketler bağımsız çalışır.
- **Bağlantılar** ile başka bir nota atıf ekle. Kaydettikten sonra hedef notun geri bağlantılarında kaynak görünür. **İçindekiler** ile başlıklara git. Geçmiş sürümleri taslağa alıp kontrol ettikten sonra kaydet.
- **Yeni not** yanındaki ok günlük, toplantı, araştırma ve bilgi arşivi şablonlarını açar. **Şablon olarak sakla** bir kopyayı Şablonlar koleksiyonuna ekler. Burada düzenleyebilir, arşivleyerek menüden kaldırabilirsin.
- **Diğer işlemler → PDF dışa aktar** ile önizlemeyi aç. Yazdırma ekranında Microsoft Print to PDF seç. Markdown dışa aktarımı düzenlenebilir içeriği verir. Kapak, simge, klasör ve üst sayfa uygulama içinde notun sonunda gizli bir açıklamada saklanır. Bu bilgiler de 20.000 karakter sınırına dahildir.

### Notları bloklarla düzenle

- **Notlar → Yeni not** bir blokla açılır. Başlığı gir, satır başında `/` yaz ve bir komut seç. Ok tuşlarıyla gezip Enter ile ekleyebilirsin. Kod veya katlanabilir bölüm içinde yeni bloka geçmek için **Ctrl+Enter** kullan.
- Metin seçip araç çubuğundan biçim, renk veya vurgu uygula. **Ctrl+B**, **Ctrl+I** ve **Ctrl+U** kısayolları kalın, italik ve altı çizili metin içindir. Düzenlediğin satırda biçim işaretlerini görürsün. Esc ile sonucu oku.
- Soldaki tutamacı sürükle veya tutamaca odaklanıp yukarı ve aşağı oklarını kullan. Tablolarda hücreleri doğrudan düzenle. **Kaynak** düğmesi tablo metnini açar. **Yaz**, **Yan yana** ve **Oku** önceki notlarda da kullanılabilir.
- **Görsel** ve **Dosya** ile kütüphaneden seçebilir veya bilgisayardan içe aktarabilirsin. Not dosyaya kimliğiyle bağlanır. Bloku silmek dosyayı silmez. Yerel JPG, PNG, GIF ve WebP önizlemeleri 4 MB ile sınırlı. Bağlantı önizlemesi, siteyi ziyaret etmeden başlığı ve adresi gösterir.
- Başlıklı aktif notlar düzenlemeye ara verdiğinde kaydedilir. Özellikler paneli açıkken, durum değiştirirken veya geçmiş sürümü taslağa aldığında **Ctrl+S** ile kaydet. Üst çubuktan **Odak modu** açılabilir.
- Notlar metin olarak saklanır. Renk, katlanabilir bölüm ve dosya başvuruları Metis’e özel biçimlendirme içerir. Başka Markdown okuyucuları bu öğeleri farklı gösterebilir. 1.500 bloktan uzun belgelerde **Yaz** veya **Yan yana** kullan.

### Takvimi kullan

- **Yıl** görünümünde koyulaşan günler daha yoğundur. Ay adına basarak ayı, gün numarasına basarak o günü aç. **Gün** ve **Hafta** içinde saatli etkinliği taşı veya alt kenarını sürükleyerek bitişini 15 dakikalık adımlarla değiştir. Saat dilimi farklıysa önce etkinliğin dilimini seç.
- **Takvimler · ICS** içinden renk seç, takvim oluştur veya gizle. **Doğum günü** seçili tarihte her yıl tekrarlanan bir etkinlik başlatır. Kayıtlı etkinliği açarak finans kayıtlarını, alışkanlıkları ve hedefleri bağla. Takvim grupları, renkleri ve bu bağlantılar cihazda hesaba göre saklanır.
- Türkiye katmanında [sabit tatiller](https://mevzuat.adalet.gov.tr/mevzuat/104952) ve 2025–2028 için [Diyanet](https://vakithesaplama.diyanet.gov.tr/dinigunler.php?yil=2025) ve [DHMİ](https://dhmi.gov.tr/AIPDocuments/LT_GEN_2_1_en.pdf#page=3) takvimlerindeki dinî bayramlar görünür. Bunlar kişisel etkinlik oluşturmaz.
- Google Takvim ve Outlook için [hesap bağlantısı](docs/notifications-calendar.md) veya **ICS** dosya alışverişini kullan. ICS dışa aktarımı, ekrandaki dönem ve filtrelerle eşleşen kişisel etkinlikleri açıklamalarıyla alır. Serileri bağımsız tarihlere dönüştürür. Görevler ve resmî tatiller dahil edilmez.
- İçe aktarmadan önce önizlemeyi kontrol et. En fazla 2 MB ve 500 etkinlik kabul edilir. Tek günlük etkinlikler ve basit günlük, haftalık, aylık ve yıllık tekrarlar desteklenir. Çok günlük kayıtlar, istisnalı seriler ve desteklenmeyen kurallar atlanır. Katılımcılar, ekler ve alarmlar aktarılmaz.

### Projeler ve odak

- **Görevler → Projeler** altında boş bir proje aç veya proje planı, etkinlik ve öğrenme şablonlarından biriyle başla. Kaydettikten sonra **Özet** bölümünde teslim tarihini ayarla. **Gantt** görev başlangıç ve bitişlerini, kilometre taşlarını ve teslimi aynı çizelgede gösterir.
- **Notlar**, **Dosyalar**, **Takvim** ve **Masraflar** sekmelerinde mevcut kayıtları projeye bağla. Bağı kaldırmak kaynak kaydı silmez. Masraf toplamına yalnızca iptal edilmemiş giderler girer. Dosya bağlantıları cihazda tutulur.
- **Görevler → Odak** bölümünde proje ve görev seçerek veya serbest çalışarak Pomodoro, geri sayım ve kronometreyi kullan. Sayaç sekme değiştirince devam eder. Pomodoro ve geri sayım süre dolunca kaydolur. Mola çalışma süresine eklenmez. Kronometrede **Bitir ve kaydet** seçeneğini kullan.
- **Elle ekle** ile geçmiş çalışmaları girebilirsin. Süreler başlangıç gününe yazılır. Günlük grafiği yedişer gün geri alabilir, görev ve proje toplamlarını görebilirsin. Kaydedilen süreler bu cihazdaki hesaba ve yerel yedeğe aittir. Buluta gönderilmez.

### Görevlerini planla

- **Görevler → Görevlerim** altında Bugün, Yaklaşan veya Geciken ile listeyi daralt. Arama, grup, çalışma durumu ve diğer filtrelerini belirledikten sonra **Görünümler** ile bu görünümü adlandırıp kaydet.
- Bir görevin başlığına tıkla. Başlangıç, bitiş, özel durum ve grup ekle. Kontrol listesinde adımları sıralayabilir, bağımsız takip gerektiren işleri **Alt görev ekle** ile ayrı oluşturabilirsin. **Dosya ekleri** altında Dosyalar bölümündeki belgeleri bağlayabilirsin.
- **Hatırlatmalar ve tekrar** içinden aynı görev için birden çok takvim hatırlatması oluşturabilirsin. Bunlar ayrı kayıtlardır ve görev tamamlandığında takvimden silinmez. Tekrar planı aynı başlık ve projeyle yeni görevler üretir. Otomatik oluşturmayı **Takip → Tekrarlayan görevler** içinden yönet.
- Ayrıntıları kaydettikten sonra **Şablon olarak sakla** seçeneğini kullan. Şablonlar **Yeni görev** altında görünür. Yeni görev, şablondaki işaretleri sıfırlar ve eski dosya, tarih, bağımlılık veya hatırlatmaları devralmaz.
- **Seç** ile görünen görevleri topluca düzenle. Proje, grup, durum, öncelik, bitiş ve tamamlanma bilgisini değiştirebilir, arşive veya çöp kutusuna taşıyabilirsin. Bir işlem kısmen başarısız olursa değiştirilemeyen görevler seçili kalır.
- **Takvim** görünümünde görevi başka bir güne sürükleyerek bitiş tarihini değiştir. **Pano** üzerinde durum veya gruplar arasında taşı. **Zaman çizelgesi** iki haftayı gösterir. **Eisenhower** görünümünde bugün biten ve geciken işler acil, yüksek ve kritik öncelikler önemli sayılır.

Kayıtlı görünümler ve şablonlar bu cihazda hesabına özel saklanır. SQLite yedeğine dahil değildir. Görev planı ve kontrol listesi görevle birlikte saklanır. Dosya ekleri mevcut belgelere bağlantıdır. Bulut eşitlemesi için 0019 sonrasında [0020 görev planı geçişini](services/api/Database/Migrations/0020_task_plans.sql) uygula ve güncel API sürümünü kullan.

### Klavye kısayolları

| Kısayol | İşlev |
| --- | --- |
| `Ctrl + Shift + K` | Kayıtları düzenle ekranını açar. |
| `Ctrl + K` | Ayrıntılı aramayı ve komutları açar. |
| `Ctrl + Shift + I` | Gelen kutusunu açar. |
| `Ctrl + Shift + A` | Hızlı ekleme formunu açar. Varsayılan kayıt türünü Ayarlar’dan seçebilirsin. |
| `Ctrl + 1` ile `Ctrl + 7` | Genel bakışı veya sol menüdeki sırasına göre görünür bir bölümü açar. |
| `Ctrl + ,` / `Ctrl + /` | Ayarları veya klavye kısayollarını açar. |
| `Shift + F10` | Odaktaki menü öğesi, görev veya dosya için işlem menüsünü açar. |
| `Alt + ↓` | Tarih ve saat alanlarında seçiciyi açar. |
| `Ctrl + Z` | Yazı alanı dışında son bildirimdeki geri alma işlemini çalıştırır. |
| `Ctrl + B` | Sol menüyü daraltır veya genişletir. |
| `Alt + ←` / `Alt + →` | Ziyaret ettiğin sayfalar arasında geri veya ileri gider. |
| `Ctrl + S` | Açık notu veya desteklenen düzenleme formunu kaydeder. |

## Özellikler

| Bölüm | Neler yapabilirsin? |
| --- | --- |
| **Genel bakış** | Bugünkü programını, yaklaşan işleri, sabit notları ve haftalık ilerlemeni gör. Aylık finans özetini istersen aç. |
| **Görevler ve projeler** | Liste, ajanda, tablo, pano, takvim, zaman çizelgesi ve Eisenhower matrisi arasında geçiş yap. Projelerine alt görev, bağımlılık, etiket ve kilometre taşı ekle. Durum, tarih ve önceliği birlikte filtrele. |
| **[Takvim](docs/notifications-calendar.md)** | Google Takvim ve Outlook etkinliklerini birlikte görüntüle. Yıl, ay, hafta, gün ve ajanda arasında geçiş yap. Boş bir saate tıklayarak etkinlik ekle. Tekrarlayan bir etkinliğin yalnızca bir tarihini taşı veya atla. |
| **Notlar** | Şablonla başla, satır başında `/` ile komut seç. Notlarını koleksiyon ve etiketlerle düzenle, Markdown dosyalarını içe veya dışa aktar. |
| **Dosyalar** | [Dosya, rehber ve okuma listesi](docs/files-directory.md) ile belgeleri düzenle, PDF’leri önizle, taranan metinde ara ve son tarihleri izle. Dosya başına sınır 20 MiB. |
| **Takip** | [Ölçümler, hedefler ve raporlar](docs/tracking.md) ile günlük ve haftalık değerleri izle, rutinlerini tamamla, hedeflerini adımlara böl ve ayları veya yılları karşılaştır. |
| **Finans** | Gelir, gider, bütçe, kart, kredi ve taksitleri izle. Geçmiş kayıtlarla gelecek 36 ayın tahminini ayrı incele. [Finans planı rehberi](docs/finance-plan.md) |
| **[Bildirimler](docs/notifications-calendar.md)** | Günlük veya haftalık özet al. Sessiz saatleri, ödeme ve belge uyarılarını, ertelemeyi ve tekrarları ayarla. |
| **[Otomasyonlar](docs/automations.md)** | Ayarlar’dan haftalık plan hazırla, proje ilerlemesini izle veya bütçe ve fatura uyarısı kur. Kaydetmeden önce koşulu dene. |
| **Asistan** | Üst çubuktan tek sohbeti aç. Seçtiğin kayıtları kullanarak yanıtı görev veya not taslağına dönüştür. Kaydetmeden önce gözden geçir. |

**Asistan** varsayılan olarak yerel demo modunda açılır. Demo bir yapay zekâ modeli çağırmaz. [Asistan rehberinden](docs/assistant.md) Ollama, kişisel OpenAI anahtarı veya Metis sunucusu bağlantısını seçebilir, arama ve kayıt izinlerini düzenleyebilirsin.

## Veriler ve yedekler

Metis değişikliklerini önce bu cihazdaki SQLite veritabanına kaydeder. **Beni hatırla** seçiliyse son başarılı doğrulamadan sonra en fazla yedi gün çevrimdışı giriş yapabilirsin.

Uygulama açıkken bağlantı geri geldiğinde, yapılandırılmış bulut hizmetleriyle desteklenen kayıtlar ve silmeler otomatik eşitlenir. Çakışmaları **Ayarlar → Veri ve yedekler** bölümünde inceleyebilirsin. Uygulamayı tamamen kapatırsan eşitleme ve otomasyonlar sonraki açılışa kadar durur.

- **Finans planları** yerel yedeğe girer. Hesap hareketlerinden ayrı olarak Plan ayarları bölümünde isteğe bağlı bulut eşitlemesini açabilirsin.
- **Dosya bilgileri** eşitlenebilir. İçerikleri Dosyalar ekranından elle aktarabilir veya **Ayarlar → Veri ve yedekler** üzerinden otomatik yükleme ve indirmeyi ayrı ayrı açabilirsin. İki seçenek de başlangıçta kapalıdır.
- **Asistan geçmişi** paylaşım izni vermedikçe yerel kalır. Görünüm tercihleri ve Windows bildirim ayarları da cihaza özeldir.

| Yedek | Ne zaman kullanılır? |
| --- | --- |
| [`.metisbackup`](docs/local-recovery.md) | Aynı Windows profilinde tek bir Metis hesabını geri yüklemek için. |
| [`.metisportable`](docs/portable-recovery.md) | Açık hesabın kayıtlarını parolayla koruyarak başka bir cihaza taşımak için. Boş profilde gönderim günlüklerini de taşır. |

[Performans ve kesinti sonrası kurtarma](docs/performance.md) · Pre 0.98.0

**Pre 0.96.0** sürümünden itibaren çalışma veritabanı ve eşitleme önbelleği SQLCipher ile şifrelenir. Anahtarlar Windows profiline bağlıdır. Ayarlar → Veri ve yedekler bölümünden [otomatik yedekleri ve bütünlük denetimini](docs/local-recovery.md) yönetebilirsin. Aynı bilgisayarı başkalarıyla paylaşıyorsan ayrı Windows profilleri kullan. Oturum anahtarları ve veritabanı parolaları yedeklere girmez. Yerel bir yedeği geri yüklemek bulutu aynı tarihe döndürmez.

[Eşitleme ve çevrimdışı kullanım](docs/automatic-sync-recovery.md) · [Çakışma çözümü](docs/incoming-merge.md) · [Dosya aktarımı](docs/file-storage.md)

## Geliştirici kurulumu

Ön izleme paketini üretmek için PowerShell 7 (`pwsh`), aşağıdaki araçlar ve herkese açık iki Supabase değeri gerekir. Proje kökünde `npm.cmd run build:preview` çalıştır. `outputs/Metis-Preview-<sürüm>.zip` yalnızca uygulamayı ve Türkçe rehberi içerir. Bu derlemede yerel API paketlenmez. Oturum, uygulamanın bağlı olduğu Supabase projesinin Auth hizmetinde doğrulanır. Uygulama verileri varsayılan olarak `%LOCALAPPDATA%\com.personalos.preview` altında tutulur.

Yerel kontrol için yeni ürettiğin ZIP’i boş bir test klasörüne ayıkla. `node scripts/preview-smoke.mjs <klasör>` uygulamayı iki defa açar. Geçici profilde örnek hesap yanıtlarıyla giriş yapar ve kaydedilen görevin ikinci açılışta korunduğunu denetler.

### 1. Araçları hazırla

Windows üzerinde Node.js 22.12 veya üzeri, [global.json](global.json) ile uyumlu .NET 10 SDK, Rust MSVC, Visual Studio C++ masaüstü araçları, Windows SDK, Windows için Perl (örneğin Strawberry Perl) ve WebView2 gerekir. OpenSSL ve SQLCipher ilk derlemede kaynaktan hazırlanır. [Depolama kütüphanelerinin lisansları](docs/storage-notices.txt). [Tauri’nin Windows kurulum rehberi](https://v2.tauri.app/start/prerequisites/)

Proje kökünde PowerShell aç ve bağımlılıkları kur.

```powershell
npm.cmd ci
dotnet restore PersonalOS.slnx --locked-mode
```

### 2. Girişi yapılandır

Mevcut ayarları korumak için örnek dosyayı yalnızca ilk kurulumda kopyala.

```powershell
if (-not (Test-Path -LiteralPath 'apps/desktop/.env.local')) {
    Copy-Item -LiteralPath 'apps/desktop/.env.example' -Destination 'apps/desktop/.env.local'
}
```

Supabase projenin bağlantı ekranındaki iki değeri `apps/desktop/.env.local` dosyasına gir.

| Ortam değişkeni | Supabase alanı |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key, `sb_publishable_` ile başlar |

Yalnızca istemciye açık değerleri kullan. `service_role`, gizli API anahtarları, oturum belirteçleri ve veritabanı parolaları `VITE_*` alanlarına veya Git’e girmemeli. [Supabase giriş ayarları](docs/supabase-local-setup.md)

Supabase projesinde e-posta ve parola ile girişi etkinleştir. [Hesap güvenliği kurulumunu](docs/account-security.md) tamamla. Merkezi PostgreSQL okuyucusu etkinse 0024 geçişi oturum doğrulaması için gereklidir. Yerel API, ES256 veya RS256 ile imzalanmış oturumları doğrular. `.env.local` değiştiğinde geliştirme sürecini yeniden başlat. Hazır EXE’nin yeni ayarları kullanması için yeniden derleme gerekir.

### 3. Masaüstünü çalıştır

```powershell
npm.cmd run desktop
```

Bu komut varsayılan ayarlarla masaüstü uygulamasını yerel API ile birlikte başlatır. Rust araçlarını bu çalışma alanındaki `work/rust` dizinine kurduysan aynı PowerShell oturumunda önce `. ./scripts/use-workspace-rust.ps1` çalıştır.

Tarayıcıda yalnızca arayüzü geliştirmek için `npm.cmd run dev` ile [Vite önizlemesini](http://127.0.0.1:1420) açabilirsin. Yerel dosya ve SQLite işlemleri Tauri gerektirir. API’yi bağımsız çalıştırmak için `npm.cmd run dev:api` kullan. [Sağlık denetimi](http://127.0.0.1:5080/health) yalnızca API sürecinin yanıt verdiğini gösterir.

### 4. Bulut eşitlemesini bağla

Birden fazla kullanıcıya dağıtım için [merkezi API rehberine](docs/central-api.md) bak. `VITE_METIS_API_URL` boşsa mevcut yerel hizmet çalışır. Merkezi pakette veritabanı ve dosya deposu parolaları yalnızca sunucuda tutulur.

Giriş ayarları kullanıcı kimliğini doğrular. Ortak veri deposu için PostgreSQL şemasını ve API’nin okuma ve yazma rollerini ayrıca yapılandır. [SQL dosyalarını](services/api/Database/Migrations) numara sırasıyla incele ve yalnızca eksik geçişleri uygula.

<details>
<summary>Veritabanı kurulum rehberleri</summary>

| Geçişler | Alan |
| --- | --- |
| 0001–0005 | [Görev okuma](docs/central-postgres-setup.md) ve [yazma](docs/central-writer-setup.md) |
| 0006–0009 | [Değişiklik akışı](docs/change-feed.md), [notlar ve projeler](docs/central-workspace.md), [diğer kayıtlar](docs/central-domains.md), [görev planı](docs/central-task-planning.md) |
| 0010–0012 | [Görev ayrıntıları](docs/package-2.md), [takvim, hedefler ve rutinler](docs/package-3.md) |
| 0013–0016 | [Finans ve kartlar](docs/package-4.md), [notlar ve dosyalar](docs/package-5.md) |
| 0017–0018 | [Otomasyonlar](docs/package-6.md) ve [asistan](docs/package-7.md) |
| 0019 | [Takvim hatırlatmalarını bulutta eşitleme](services/api/Database/Migrations/0019_calendar_reminders.sql) |
| 0020 | [Görev planları, kontrol listeleri ve dosya bağlantıları](services/api/Database/Migrations/0020_task_plans.sql) |
| 0021 | [Finans planlarını hesaplar arasında yalıtılmış olarak eşitleme](services/api/Database/Migrations/0021_finance_plans.sql) |
| 0022 | [Asistan modelleri](services/api/Database/Migrations/0022_assistant_models.sql) |
| 0023 | [Otomasyon koşulları ve bitiş tarihi](services/api/Database/Migrations/0023_automation_conditions.sql) |
| 0024 | [Oturum denetimi, cihazlar ve hesap silme](services/api/Database/Migrations/0024_account_security.sql) |

</details>

## Mimari

| Katman | Teknoloji ve sorumluluk |
| --- | --- |
| [Arayüz](apps/desktop/src) | React, TypeScript ve Vite ile ekranlar, arama ve gezinme |
| [Masaüstü](apps/desktop/src-tauri) | Tauri 2 ve Rust ile Windows entegrasyonu, yerel SQLite, oturum koruması ve yedekleme |
| [Yerel API](services/api) | ASP.NET Core 10 ve C# ile kimlik doğrulama, modüler monolit ve merkezi veri erişimi |
| [Merkezi veri](services/api/Database/Migrations) | PostgreSQL üzerinde hesaba göre ayrılmış kayıtlar ve değişiklik akışı |

### Test ve derleme

| Komut | İşlev |
| --- | --- |
| `npm.cmd run build` | TypeScript denetimi ve Vite üretim derlemesi |
| `npm.cmd run build:api` | .NET API derlemesi |
| `npm.cmd test -- calendarModel.test.ts` | Örnek birim testi |
| `npm.cmd run test:cadence-ui` | Edge üzerinde örnek kayıtlarla Takip arayüzü testi |
| `npm.cmd run test:storage` | Rust depolama testleri |
| `npm.cmd run build:desktop` | Yerel API’yi içeren Windows çalıştırılabilir dosyası |

Derleme çıktısı `apps/desktop/src-tauri/target/release/personal-os-desktop.exe` yolundadır. Yeni sürüm için `npm.cmd run release:version -- X.Y.Z` komutunda `X.Y.Z` yerine sürüm numarasını yaz. Komut npm, Tauri, Cargo ve README sürümlerini birlikte günceller.

## Sürüm durumu

Windows ön sürümü tek bir çalıştırılabilir dosya olarak derlenir. Kurulum sihirbazı, otomatik güncelleme, Android ve web istemcileri henüz hazır değil. Canlı R2 aktarımı ve iki fiziksel cihazda uçtan uca eşitleme doğrulaması bekliyor.

[Mimari kararlar](docs/adr) · [Geliştirme planı](docs/delivery-plan.md) · [Eşitleme kabul kaydı](docs/package-1-acceptance.md) · [Geçmiş sürüm notları](docs/history/m0-development-notes.md)
