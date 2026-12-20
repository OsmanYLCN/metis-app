# Taşınabilir hesap yedeği

**Pre 0.96.0** · Ayarlar → Veri ve yedekler → Taşınabilir şifreli yedek

## Başka bir cihaza taşımak

1. Taşımak istediğin hesapta oturum aç. Varsa bekleyen eşitlemeyi tamamla ve kaydedilmemiş düzenlemeleri kaydet.
2. Bu arşive özel en az 12 karakterli bir parolayı iki kez yaz. **Dosyaya yedekle** ile yeni bir dosya adı seç. Var olan dosyanın üzerine yazılmaz.
3. `.metisportable` dosyasını ayrı bir diskte, parolasını farklı bir yerde sakla. Parola kaybolursa arşiv açılamaz.
4. Yeni bilgisayarda aynı Supabase projesindeki aynı Metis hesabına giriş yap. İlk parola alanına yedek parolasını yaz. **Mevcut yedeği seç ve incele** düğmesine bas.

Yalnızca açık hesaba ait veritabanı kayıtları, dosyaların bu cihaza indirilmiş parçaları, gönderim ve kurtarma günlükleri arşivlenir. Eski çok hesaplı yedekler açılırken de yalnızca açık hesap alınır. Parolalar, oturum belirteçleri, şifreleme anahtarları, harici hizmet kimlik bilgileri ve arayüz tercihleri dışarı aktarılmaz. Arşivde AES-256-GCM ve PBKDF2-HMAC-SHA256 kullanılır. Üst sınır 64 MiB’dir.

## Geri yükleme seçenekleri

- **Boş veri alanı** için hazırlanmış kopyayı kontrol et. **YEDEĞİ AÇ** yazıp **Geri yükle ve yeniden başlat** seçeneğini kullan. Metis gönderim günlüklerini de aktarır. Önceki veri alanı ayrı klasörde kalır. Uygulama açıldığında bağlantı varsa eşitleme sürer.
- **Kayıt bulunan cihazda** arşivden bu hesap için şifreli bir yerel geri dönüş noktası oluşturulur. Önizlemeyi incele. Devam etmek istersen [yerel geri yüklemeyi](local-recovery.md) onayla. Diğer hesaplar yerinde kalır. Eski cihazın eşitleme günlüğü mevcut günlüğün üzerine yazılmaz. Bekleyen veya sonucu belirsiz gönderimler engel olursa önce kaynak cihazda eşitlemeyi tamamlayıp tekrar yedek al ya da temiz bir profilde kurtar.
- **Bozuk veya anahtarı eksik veri alanında** kurtarma seçeneği çıkarsa onaydan önce eski klasörün kopyasını koru. Yeni alan yalnızca bu hesaba ait olur. Eski klasör ayrı kalır. Erişim izni veya sürüm hatalarında önce Windows profilini, uygulama sürümünü ve disk alanını kontrol et.

Yedeği geri yüklemek uzaktaki verileri geçmişe döndürmez. Yeni cihazdaki kayıtları kontrol etmeden eski cihazı veya yedeği silme. Arşivleri ve işlem sırasında oluşturulan ayrı kurtarma klasörlerini otomatik yedek rotasyonu temizlemez.
