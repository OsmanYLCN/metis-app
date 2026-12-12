# Paket 8 · Kişisel çalışma alanı

12 Aralık 2026 · Windows v0.61.0 · SQLite 25

## Görünümü ayarla

**Genel bakış → Bölümleri düzenle** bölümünde bölümleri sürükle veya ok düğmeleriyle taşı. Görmek istediğin bölümleri işaretle. On bölümden en az biri açık kalır. Aylık finans özeti ve aktif projeler ilk açılışta gizlidir.

Notlar ve Projeler sayfalarında önce liste açılır. **Filtrele ve sırala** ile ayrıntılı seçenekleri göster. Bir kaydı açtığında düzenleyici sayfanın genişliğini kullanır. **Kapat** ile listeye dön. Takvimde seçilen günün planı takvimin altındadır. Tarihin yanındaki aşağı okla doğrudan plana gidebilirsin.

Üst çubuktaki simge geçerli tema tercihini gösterir. Tıklayınca açık ve koyu görünüm arasında geçiş yaparsın. Windows temasını yeniden takip etmek için **Ayarlar → Görünüm → Tema → Sistem** seç.

## Ayarlar

Ayarlar başlığının altındaki sekmelerden istediğin bölüme geç. Genel kullanım ve görünüm tercihlerin otomatik kaydedilir. Bunlar aynı Windows profilini kullanan Metis hesaplarında ortaktır. Bulut eşitlemesine ve veri yedeğine dahil edilmez. Hesap değişince gezinme geçmişi temizlenir.

| Bölüm | Yapabileceklerin |
| --- | --- |
| Genel | Açılış sayfasını, Hızlı ekle formunu, analiz süresini ve tarihin gösterilmesini seç. Kısayollara ve otomatik işlere ulaş. |
| Görünüm | Temayı, içerik boyutunu, satır aralığını ve hareketli efektleri ayarla. |
| Sol menü | Günlük, İş ve okul veya Tümü düzenlerinden birini seç. Düğmelerle bölümleri ekle ve çıkar, oklarla sırala. Çıkardıklarına Diğer üzerinden erişebilirsin. |
| Genel bakış | Kısayol düğmelerini ve bölümleri göster, gizle veya bölümlerin yerini değiştir. |
| Bildirimler | Windows bildirimleri, sessiz saatler ve arka plan seçeneklerini düzenle. Bu cihazdaki hesabına uygulamak için **Ayarları kaydet** düğmesine bas. |
| Hesap | Bu cihazdan çıkış yap veya bağlantı ve yerel depolama durumunu incele. |
| Veri ve yedekler | Eşitleme sorunlarını incele, yedek al veya geri yükle. |

Başlangıç penceresi en fazla 1140 × 740 mantıksal piksel boyutundadır. Windows’ta görev çubuğu dışındaki kullanılabilir alanın her iki yönde en çok %90’ını kaplar. Pencereyi büyütebilir veya tam ekran boyutuna getirebilirsin.

## Klavyeyle çalış

| Kısayol | İşlev |
| --- | --- |
| Ctrl+B | Sol menüyü daralt veya genişlet |
| Ctrl+K | Arama ve komut paletini aç veya kapat |
| > ayarlar | Palette yalnızca komutları ara ve Ayarlar'a git |
| ↑ / ↓ ve Enter | Sonuç seç ve aç |
| Ctrl+Shift+A | Hızlı ekle penceresini aç |
| Esc | Açık pencereyi kapat |
| Alt+← / Alt+→ | Geri veya ileri git |

Üst çubuktaki **Metis’te ara** alanına yazmaya başla. Kayıtlara ve sayfalara doğrudan ulaşabilirsin. Örneğin “istanbul ulasim” araması “Ulaşım” başlıklı, “İstanbul” kategorisindeki kaydı bulur. Birden çok kelime başlık ve içerikte farklı sırayla da eşleşir. Tam başlık eşleşmeleri önce gelir. Ayrıntılı arama için alanın sağındaki filtre düğmesine tıkla veya **Ctrl+K** kullan. Yazdığın metin korunur.

Arama açık hesaba ait yerel görevleri, notları, projeleri, hedefleri, etkinlikleri, finans kayıtlarını, alışkanlık ve rutinleri, dosyaları, klasörleri, otomasyonları ve sohbet başlıklarını kapsar. Dosya içeriği ve sohbet mesajları taranmaz. Tür düğmeleriyle sonuçları daraltabilirsin.

## Sayfadan ayrılmadan kayıt oluştur

**Hızlı ekle** ile görev, not, proje, hedef veya etkinlik seç. Görev için tarih ve öncelik verebilir, notu sabitleyebilirsin. Etkinliğin tüm gün sürmesi için iki saat alanını da boş bırak. Kaydettikten sonra yeni bir kayıt ekleyebilir veya **Kaydı aç** ile ayrıntılara gidebilirsin.

Görev başlığı, plan bilgisi ve oluşturma kuyruğu tek SQLite işleminde yazılır. Her kayıt kendi modülünün mevcut eşitleme ve yedekleme kurallarını izler. Açık bir düzenleme varsa görünümü yenilemeden önce kaydet.

## Analizleri oku

**Analizler** ekranında bitiş ayını ve 3, 6 veya 12 aylık dönemi seç. Dönem gelirini, giderini ve netini incele. Son ayın gideri bir önceki ayla karşılaştırılır. İçinde bulunduğun ayın verisi henüz tamamlanmamış olabilir. **Aylık döküm ve kategori payları** altında bir aya basarak Finans ekranına geçebilirsin. Görev, proje ve hedef göstergeleri güncel durumu yansıtır.

## Doğrulama

- `npm.cmd run build` TypeScript ve Vite arayüz derlemesini çalıştırır.
- `npm.cmd run test:package8-ui` yerel Edge üzerinde örnek oturum ve masaüstü yanıtlarıyla gezinme, arama, kart düzeni, hızlı kayıt ve dönem seçimini sınar.
- Rust tarafındaki `global_search` testleri geçici SQLite verisiyle hesap ayrımını, aramayı ve planlı görev oluşturmayı kontrol eder.

Bu paket yeni bir SQL dosyası veya harici servis gerektirmez. Canlı bulut bağlantıları, Windows kurulumu ve iki fiziksel cihazdaki son kontrol bu testlerin kapsamı dışındadır.
