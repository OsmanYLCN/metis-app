# Metis 1.0 · Windows yol haritası

Bu belge Windows 1.0 kapsamını izler. [Önceki teslim planı](delivery-plan.md) yapılan altyapı çalışmalarının kaydıdır. Android (React Native ve Expo) ile web sürümleri Windows sonrasında ele alınacak. Sürüm ve tur sayıları hedeftir. Her başlık mevcut özelliklerin gözden geçirilmesini, eksiklerin tamamlanmasını ve birlikte çalıştıklarının doğrulanmasını içerir.

## Paket 0 · 0.66.1 · Paylaşılabilir ön izleme

- [x] Ayrı uygulama ve oturum klasörü, Supabase ile kişisel hesap, yerel veri, Windows x64 ZIP, Türkçe rehber ve yeniden açılış kontrolü.
- [ ] İkinci fiziksel bilgisayarda kurulum ve gerçek doğrulama e-postası J paketinde denenecek. Ön izleme çalışma kayıtlarını eşitlemez.

## A · 0.70.0 · Kişiselleştirme ve ortak arayüz

- [x] **A1 · Pre 0.68.0** Atlanabilir ilk kurulum, kişisel, iş, öğrenci, finans, günlük planlama, minimal ve özel düzenler. Tema, menü, açılış sayfası ve örnek içerik. Profil fotoğrafı, ad, soyad, görünen ad, isteğe bağlı kişisel bilgiler ve saate göre veya özel karşılama. Sürüklenebilir, genişliği ayarlanabilir bölümler, favoriler, özel kısayollar, önemli tarihler, günlük ve haftalık ilerleme, motivasyon mesajları.
- [x] **A2 · Pre 0.70.0** Ortak menüler ve sağ tık işlemleri, tarih ve saat seçicileri, pencereler, iletişim kutuları, geri alma, işlem bildirimleri, anlaşılır hatalar, klavye kısayolları ve yumuşak geçişler. Tema, ölçek, yoğunluk, hareket ve sol menü ayarlarının tüm ekranlarda tutarlılığı.

A1 düzen tercihleri ve kişisel görünüm bu cihazda hesaba özel tutulur. Eski ortak düzen yalnızca başlangıç değeri olarak okunur. Yeni kullanıcı işareti hesap kaydında saklanır. Örnek görevler geçicidir. Favoriler çalışma kayıtlarına kimlikle bağlanır. Ortak favori yönetimi B2 kapsamındadır.

## B · 0.74.0 · Kayıtları düzenleme

- [x] **B1 · Pre 0.72.0** Gelen kutusundan görev, not, etkinlik, proje, hedef, harcama, hatırlatma veya bağlantıya dönüştürme. Hızlı ekle içinde Türkçe tarih, saat, tekrar ve tutarı yerel olarak algılama. Kayıttan önce düzenlenebilir ön izleme.

Gelen kutusu ve bağlantılar Notlar koleksiyonlarını kullanır. Hatırlatmalar ayrı bir takvim türüdür. Bulut eşitlemesi için mevcut 0018 üzerine [0019 geçişini](../services/api/Database/Migrations/0019_calendar_reminders.sql) uygula. Yerel depolamada ek kurulum gerekmez.

- [x] **B2 · Pre 0.74.0** Ortak etiketler, favoriler, sabitler, son görüntülenenler, arşiv ve çöp kutusu. Çoklu seçim ve toplu düzenleme, taşıma, silme, geri yükleme. Kayıtlar arası bağlantı, yazım hatalarına toleranslı arama, tür ve tarih filtreleri, kaydedilmiş aramalar.

Kayıtlar ekranı mevcut SQLite verilerini kullanır. Kayıt türünün kendi alanları mevcut eşitleme ve yedekleme akışında kalır. Kayıtlı aramalar, son görüntülenenler, favoriler ve kayıtta alanı bulunmayan etiket, sabit ve bağlantılar hesap bazında bu cihazda saklanır. Bu tercihler SQLite yedeğine girmez. Ek API veya SQL geçişi gerekmez.

## C · 0.78.0 · Planlama ve zaman

- [x] **C1 · Pre 0.75.0** Özel durumlar, öncelikler, gruplar, alt görevler, kontrol listeleri, bağımlılıklar, başlangıç ve bitiş, tahmini süre, çoklu hatırlatma, tekrarlama, şablonlar, açıklama ve ekler. Toplu işlemler, sürükleme, kayıtlı filtreler ve görünümler. Liste, pano, tablo, takvim, zaman çizelgesi, Eisenhower matrisi, bugün, yaklaşan ve geciken işler.

C1 için [0020 geçişi](../services/api/Database/Migrations/0020_task_plans.sql) mevcut görev doğrulamasını genişletir. Eski görevler aynı biçimde okunur. Başlangıç, grup, özel durum, kontrol listesi ve dosya kimlikleri görev ayrıntılarıyla SQLite, yedek, API ve eşitleme akışını kullanır. Hatırlatmalar takvimde, tekrar planları Takip bölümünde yönetilir. Şablon ve görünüm tercihleri cihazda hesaba özel kalır.

- [x] **C2 · Pre 0.76.0** Proje özeti, görevler, notlar, dosyalar, takvim, masraflar, kilometre taşları, ilerleme ve geçmiş, Gantt grafiği, teslim tarihleri ve şablonlar. Pomodoro, kronometre, geri sayım, odak modu, görev süreleri, manuel kayıt, proje toplamları, günlük ve haftalık verimlilik. Süre kayıtları cihazda ve yerel yedeklerde tutulur.
- [x] **C3 · Pre 0.78.0** Gün, hafta, ay, yıl ve ajanda. Saatlik plan, taşıma ve yeniden boyutlandırma, renkli çoklu takvimler, resmî tatiller, doğum günleri, tekrarlar ve çakışmalar. Finans, alışkanlık ve hedef bağlantıları. ICS alıp verme, Google ve Outlook hazırlığı.

## D · 0.82.0 · Notlar ve bilgi yönetimi

- [x] **D1 · Pre 0.80.0** Blok editörü, eğik çizgi komutları, başlıklar, kalın, italik, altı ve üstü çizili metin, renk ve vurgu, listeler, kontrol kutuları, alıntı, kod, tablo, görsel, dosya, bağlantı ön izlemesi, ayırıcı, katlanabilir bloklar. Sürükleme, otomatik kayıt ve odak modu.
- [x] **D2 · Pre 0.81.0** İç içe sayfalar, klasör ve koleksiyon, simge ve kapak, bağlantı ve geri bağlantılar, içindekiler, sürüm geçmişi ve geri dönüş. Günlük, toplantı notları, bilgi arşivi, hazır ve özel şablonlar, PDF ve Markdown dışa aktarma.
- [x] **D3 · Pre 0.82.0** Özel tablolar, metin, sayı, tarih, seçim ve onay alanları, formül, ilişkiler, hesaplanan alanlar, filtre, grup ve sıralama. Tablo, liste, pano ve galeri görünümleri ile hazır şablonlar.

## E · 0.86.0 · Finans

- [x] **E1 · Pre 0.84.0** Gelir kaynakları, maaş değişimleri, düzenli ödeme, abonelik, fatura, kişiye bağlı borç ve alacak. Krediler, taksitler, erken ödeme, kart kesim ve ödeme günleri, banka ve nakit, geçmiş dönemler, plan ve takiplerde çoklu para birimi, birikim hedefleri ve finans takvimi.
- [x] **E2 · Pre 0.86.0** Aylık ve yıllık karşılaştırma, gelir, gider ve harcama grafikleri, net varlık, yatırım, borç bitişi ve birikim tahminleri, senaryolar, bütçe uyarıları, kategori ve günlük limitler. Excel ve CSV içe ve dışa aktarma, PDF rapor, tutar gizleme, ek kilit. Planlar için isteğe bağlı bulut ve yerel yedekleme. Canlı bulut doğrulaması 0021 kurulumu sonrasında yapılacak.

## F · 0.89.0 · Dosyalar, kişiler ve takip

- [x] **F1 · Pre 0.87.0** Dosya ve PDF ön izleme, galeri, klasör, sürükleyerek yükleme, toplu işlemler, sürümler, belge süreleri, OCR arama, bulut, çevrimdışı erişim ve kayıt bağlantıları. Rehber, iletişim bilgileri, doğum günü, not ve hatırlatma, kişiyle ilişkili kayıtlar. Bağlantılar, okuma listeleri, kategoriler, favoriler ve ön izlemeler.
- [x] **F2 · Pre 0.89.0** Sayısal alışkanlıklar, günlük ve haftalık hedefler, seriler, ısı haritaları, rutinler, özel ölçümler, hedef adımları ve ilerleme grafikleri. Günlük ve haftalık değerlendirme, aylık ve yıllık raporlar, özelleştirilebilir modüller arası analizler.

## G · 0.92.0 · Asistan, otomasyonlar ve bağlantılar

- [x] **G1 · Pre 0.90.0** Sağlayıcı, yerel model ve kişisel API bağlantısı. Tek sohbet, geçmiş tercihleri, izinli kayıt erişimi, doğal dilde arama, plan ve görev hazırlama, not özetleme, belge ve finans inceleme, haftalık değerlendirme. İşlem ön izlemesi ve onay.

[Asistan rehberi](assistant.md) yerel model, kişisel anahtar, izinler ve geçmiş seçeneklerini açıklar. Eşitlenen sohbetlerde yeni sağlayıcılar ve belge metni için [0022 geçişi](../services/api/Database/Migrations/0022_assistant_models.sql) gerekir.

- [x] **G2 · Pre 0.91.0** Kodsuz otomasyonlar, tetikleyici, koşul, işlem, zamanlama, çalışma geçmişi ve hata yönetimi. Hedef, bütçe, fatura, haftalık plan ve proje kuralları.
  - [Kural oluşturma ve deneme](automations.md) · Yeni koşulların eşitlenmesi için [0023](../services/api/Database/Migrations/0023_automation_conditions.sql) gerekir. Otomatik çalışma cihaz bazında açılır.
- [x] **G3 · Pre 0.92.0** Windows ve uygulama içi bildirimler, erteleme, sessiz saatler, tekrarlar, günlük ve haftalık özetler, ödeme ve belge hatırlatmaları. Google Calendar ve Outlook eşitlemesi, izin ve bağlantı hatalarının yönetimi.
  - [Kurulum ve kapsam](notifications-calendar.md) · Dış takvimden otomatik yenileme ve seçili tek seferlik etkinliği izinle dışarı kopyalama. Kopyalar bağımsızdır. Canlı Google ve Microsoft hesaplarıyla doğrulama bekliyor.

## Son kurulumda yapılacaklar

- [ ] Özel SMTP sağlayıcısını bağla. Şu anda Supabase e-posta şablonlarının düzenlenmesini kilitliyor. [Hesap güvenliği rehberindeki](account-security.md) kurtarma kodunu Reset Password şablonuna ekle. Gerçek test hesabıyla teslimi, kod girişini, parola değişimini ve TOTP ile yeni girişi doğrula. Bu adım tamamlanana kadar kodla parola kurtarma kullanıma hazır değil.

## H · 0.96.0 · Hesap, güvenlik ve bulut

- [x] **H1 · Pre 0.93.0** Parola sıfırlama ve değiştirme, e-posta değişimi, doğrulamayı yeniden gönderme, hesap silme, cihaz listesi ve uzaktan çıkış. İki aşamalı doğrulama, Windows Hello, otomatik kilit ve yerel PIN.
  - [Kurulum, kapsam ve doğrulama](account-security.md) · 0024 ve kurtarma e-postası şablonu gerekir. Canlı hesaplarla ve Windows Hello destekli donanımla doğrulama bekliyor.
- [x] **H2 · Pre 0.94.0** Merkezi API, bağımsız kullanıcılar, tüm desteklenen modüllerde otomatik eşitleme, çevrimdışı kuyruk, güvenli dosya aktarımı, çakışmalar, silmeler, büyük veri ve yeniden deneme.
  - [Merkezi hizmet ve kapsam](central-api.md) · Kod ve yerel kontroller tamamlandı. Sunucu yayını, canlı R2, iki fiziksel cihaz ve hesap ayrımı kabulü J2’de. Dosya içerikleri için yükleme ve indirme ayrı izinlerle açılır.
- [x] **H3 · Pre 0.96.0** Yerel şifreleme, hesap ayrımı, anahtar saklama, sunucu erişimleri, otomatik şifreli yedek ve geri yükleme, bütünlük, hesap dışa aktarımı, kurtarma, güvenli günlükler, gizlilik ve saklama süreleri.
  - [Veri koruması](local-recovery.md) · [Hesap taşıma](portable-recovery.md) · SQLCipher ve Windows DPAPI, otomatik yedek sıklığı ve saklama sayısı, hesap bazında kurtarma ve geçmiş tercihleri. Canlı yükseltme ve temiz cihaz kabulü J2’de.

## I · 0.99.0 · Performans ve kullanım

- [x] **I1 · Pre 0.98.0** Açılış, RAM ve işlemci, büyük listeler, veri sorguları, ağ istekleri, önbellek, arka plan işleri, büyük dosyalar, çökme kurtarma ve veri koruması.
  - [Ölçümler ve kurtarma](performance.md) · Hedefli yerel kontroller tamamlandı. Kurulu Windows sürümünde kaynak kullanımı ve kesinti denemeleri J2’de.
- [x] **I2 · Pre 0.99.1** Tüm ekranlar, çözünürlükler, Windows ölçeği, temalar, klavye ve erişilebilirlik, boş ve yüklenme durumları. Türkçe metinler, İngilizce, yardım, ipuçları ve son kullanıcı geri bildirimleri.
  - [x] [Görünüm, dil ve yardım](usage.md) · Dar pencere, klavye, kontrast, yüklenme ve boş görünüm düzenlemeleri, İngilizce ön izleme, sayfaya özel yardım ve kullanıcı denetimli geri bildirim metni.
  - [x] Gelişmiş finans, asistan, veri kurtarma, otomasyon ve hata metinlerinde İngilizce desteği genişletildi. İki dilde hızlı ekleme, finans aktarımı ve not formülleri kontrol edildi. Küçük pencerede 2× piksel yoğunluğu, %120 metin boyutu ve azaltılmış hareketle giriş ve klavye yardımı denendi.

## J · 1.0.0 · Dağıtım ve yayın

- [x] **J1 · Pre 0.99.2** [Windows kurulumu ve güncelleme altyapısı](windows-release.md). Kullanıcı bazlı NSIS kurulumu, kısayollar, kaldırma, WebView2, otomatik denetim ve indirme, imza doğrulama, onaylı kurulum, sürüm notları ve isteğe bağlı Windows yayıncı imzası.
  - [ ] Yayın kabulünde merkezi adresleri ve imza anahtarlarını hazırla. Temiz Windows üzerinde kurulumu, kısayolları, iki imzalı sürüm arasında veri kaybetmeden geçişi ve kaldırmayı doğrula.
- [ ] **J2** Sunucu, veritabanı ve dosya deposu, bakım ve yedek, hata ve maliyet takibi. İki fiziksel cihaz, temiz Windows kurulumu, hesap ayrımı, bağlantı kesintisi ve kabul testleri. Güncel README, rehber ve tanıtım görselleri.
  - [x] **Pre 0.99.3** [Sunucu ve yayın hazırlığı](production.md), bakım anahtarı, hizmet ölçümleri, uyarılar, yedekleme betiği, maliyet ve kabul listesi, güncel beş ekran. Geçici PostgreSQL üzerinde 0001–0024 uygulandı.
  - [ ] HTTPS, canlı veritabanı, SMTP ve R2, yedekten geri yükleme, hata bildirimleri, gerçek cihazlar ve imzalı kurulum için yayın kabulü.
  - [ ] İngilizce ön izlemede kalan Windows bildirimlerini, hizmet hatalarını ve sabit onay ifadelerini gözden geçir. Kurulu uygulamada %125, %150 ve %200 ekran ölçeklerini ve ekran okuyucuyu dene. Gerçek kullanıcı geri bildirimlerini değerlendir.
- [ ] Gerekirse üçüncü turda cihaz testlerinde bulunan sorunların giderilmesi.

## Her teslimde

Kullanıcının onayladığı turda kal. Arayüzü sade tut, ayrıntıları isteğe bağlı aç. Yeni bir kayıt türünde hesap sınırını, veri geçişini, yerel ve çevrimdışı davranışı, API gereksinimini, eşitleme ile yedek kapsamını o turda belirle. Hedefli test yap, sürüm etiketini güncelle ve İngilizce commit önerisi ver. Kurulum veya EXE yalnızca gerektiğinde hazırlanır. Ücretli hizmet ve yayın için ayrıca onay gerekir.
