# Metis Windows kurulumu ve güncellemeler

## Kullanıcı için

Windows x64 kurulumunu çalıştır. Türkçe veya İngilizce seç. Kurulum mevcut Windows kullanıcısı içindir. Başlat menüsünden Metis’i aç. Masaüstü kısayolunu kurulumun son ekranından seçebilirsin. WebView2 yüklü değilse ilk kurulum internet ister.

**Ayarlar → Güncellemeler** altında sürümü görebilirsin. Güncelleme kanalı açıksa Metis çalışma alanını açtığında ve açık kaldığı sürece altı saatte bir denetim yapar. Yeni paketi indirir ve imzasını doğrular. Otomatik denetim ve indirmeyi bu ekrandan kapatabilirsin. Elle denetim de aynı imza kontrolünü kullanır.

Yeni sürüm hazır olduğunda sol menüden sürüm notlarını aç. Açık çalışmalarını kaydet ve **Ayarlar → Veri ve yedekler** üzerinden yedeğini kontrol et. Kurulumu onayladığında Metis kapanır. Metis’i kurulumdan önce kapatırsan indirme sonraki açılışta yeniden yapılabilir.

Kaldırmak için Metis’i sistem tepsisinden de kapat. Windows **Ayarlar → Uygulamalar → Yüklü uygulamalar → Metis → Kaldır** yolunu izle. Yerel kayıtları korumak istiyorsan uygulama verilerini silme seçeneğini işaretleme. Bilgisayar değiştirirken önce taşınabilir yedek al.

## Sürüm hazırlayan kişi için

1. Windows x64, Rust MSVC ve Visual Studio C++ araçlarıyla README’deki geliştirme ortamını hazırla. NSIS araçları ve WebView2 başlatıcısı ilk paketlemede indirilebilir.
2. [Merkezi bağlantıyı](central-api.md) hazırla. Uygulama için VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY ve VITE_METIS_API_URL gerekir. Kurulum paketi merkezi HTTPS hizmetine bağlanır. Son kullanıcının .NET veya PostgreSQL kurması gerekmez. Geliştirme ve ayrı ön izleme komutları korunur.
3. Her sürüm için `npm run release:version -- x.y.z` ile sürümü eşitle ve `releases/x.y.z.txt` dosyasına kısa sürüm notları yaz. Mevcut sürüm için bu adım hazır.
4. Elle dağıtılan kurulum için `npm run build:setup` çalıştır. Bu pakette güncelleme kanalı kapalıdır. İmzalı kanala ilk geçiş için kanalın açık olduğu kurulum dosyasını elle çalıştır.
5. Otomatik güncelleme için ilk dağıtımdan önce proje kökünden `npx tauri signer generate -w "$HOME/metis-updater.key"` ile bir defa anahtar çifti oluştur. Özel anahtarı ve parolayı güvenli biçimde yedekle. Anahtar değişirse eski istemciler yeni imzayı kabul etmez.
6. Yalnızca güvenilir derleme ortamında aşağıdaki değişkenleri tanımla. Anahtarı, parolayı ve sertifika dosyalarını depoya veya sohbete koyma. Gizli değerlerde VITE_ öneki kullanma.

| Değişken | Değer |
|---|---|
| METIS_UPDATE_BASE | Sonunda eğik çizgi olmayan HTTPS yayın dizini, örneğin https://updates.example.org/metis |
| METIS_UPDATE_PUBLIC_KEY | .pub dosyasının tek satırlık içeriği |
| TAURI_SIGNING_PRIVATE_KEY | Deponun dışındaki Tauri özel anahtarının tam dosya yolu |
| TAURI_SIGNING_PRIVATE_KEY_PASSWORD | Derleme ortamının gizli değer deposundan alınan parola |
| METIS_WINDOWS_CERT | İsteğe bağlı Windows kod imzalama sertifikasının 40 haneli parmak izi |

7. Windows yayıncı imzası için sertifikayı özel anahtarıyla Windows sertifika deposuna kur ve Windows SDK imzalama araçlarını hazırla. METIS_WINDOWS_CERT verilirse SHA-256 ve DigiCert zaman damgası kullanılır. Bu imza olmadan Windows bilinmeyen yayıncı uyarısı gösterebilir. Güncelleme paketinin Tauri imzası her zaman zorunludur.
8. `npm run test:release` ardından `npm run build:release` çalıştır. Çıktı `outputs/Metis-x.y.z-release` altındadır. Önceden oluşturulmuş çıktı dizininin üzerine yazılmaz. Anahtarları ve derleme klasörlerini paylaşma.
9. Kurulumu, .sig dosyasını ve SHA256SUMS listesini kontrol et. Deneme kanalında bir önceki sürümden güncelle. Yayın onayından sonra sürümlü kurulum ve imza dosyalarını yayın dizinine yükle. İndirme adresini doğrula ve **latest.json dosyasını en son** kısa önbellek süresiyle yayınla. Komutlar kendiliğinden yayın yapmaz.

## Yayın kabulü

- Temiz Windows hesabında kurulum, WebView2, Başlat ve masaüstü kısayolları, ilk giriş ve kaldırmayı doğrula.
- Yükseltmeden önce yedek al. Kullanıcı verilerinin uygulama klasöründen bağımsız kaldığını, aynı com.personalos.desktop kimliğiyle açıldığını ve ön izleme profilinin ayrı kaldığını kontrol et.
- İki ardışık imzalı sürümle güncellemeyi, iptali, çevrimdışı açılışı, bozuk paket reddini ve eski sürüme dönüş engelini dene.
- Sorunlu dağıtımda yeni indirmeleri durdur. Düzeltilmiş daha yüksek sürümü aynı anahtarla yayınla. Kullanıcı verilerinin üzerine eski bir veritabanı kopyalama.
