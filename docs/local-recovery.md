# Veri koruması ve yerel kurtarma

**Pre 0.96.0** · Ayarlar → Veri ve yedekler

## Güncellemeden önce

1. Eski sürümde parolalı bir [taşınabilir yedek](portable-recovery.md) oluştur. Ayrı bir diskte sakla. Eski sürümlerin yedeği birden çok hesabı içerebilir.
2. Metis’i kapat. Yeni sürümün şifreli bir kopya oluşturabilmesi için diskte veritabanı ve eşitleme önbelleği boyutundan fazla boş alan bırak.
3. Yeni sürümde oturum açıp **Bütünlüğü doğrula** seçeneğini kullan. Eski sürümler şifreli dosyaları açamaz. Eski sürüme ait bir kopyayı güncel verilerin üzerine yazma.

## Korunan veriler

Çalışma veritabanı ve bulut değişikliklerinin tutulduğu SQLite önbelleği açılırken SQLCipher kullanılır. Her dosyanın ayrı bir rastgele anahtarı vardır. Anahtarlar Windows DPAPI ile korunur. Veritabanıyla aynı klasördeki `.key` dosyalarını silme veya değiştirme. Windows profilini taşımadan ya da silmeden önce parolalı bir yedek oluştur.

Eski veritabanı geçişinde önce kaynak dosyanın kimliği ve bütünlüğü kontrol edilir. Şifreli geçici kopya yeniden açılır. Tablo satır sayıları, şema sürümü ve bütünlük kontrolleri geçerse aynı diskte kaynak dosyanın yerine alınır. İki veritabanı için geçiş ayrı yapılır. Anahtar kaybında şifreli dosyanın üzerine boş veritabanı yazılmaz.

Bu koruma açık Windows profilindeki diğer programları veya uygulamayı kullanan birini engellemez. Ortak bilgisayarda ayrı Windows profilleri kullan. Arayüz tercihleri, kayıtlı aramalar, favoriler, dışa aktarılan belgeler, eski veri klasörleri ve Windows’un kendi kopyaları bu şifreleme kapsamında değildir. **Bu cihazdaki geçmiş** alanından yeni açılan kayıtları hatırlamayı kapatabilir, eski listeyi ayrıca temizleyebilirsin. Temizlik diğer hesapların geçmişine veya favorilerine dokunmaz.

## Otomatik yedekler

Metis girişten kısa süre sonra ve açık kaldığı sürece 15 dakikada bir yedek zamanını kontrol eder. İnternet gerekmez. Varsayılan sıklık günde bir, saklama sınırı son 7 otomatik kopyadır. Saatlik, 6 saatlik, günlük veya haftalık aralık seçebilirsin. 3, 7, 14 veya 30 kopya saklayabilir ya da otomatik yedeklemeyi kapatabilirsin.

- **Değişiklikleri yedekle** hemen denetler. Son sağlam kopyayla veriler aynıysa tekrar kopya oluşturmaz. Sürmekte olan görev gönderiminin sonucu belirsizse işlem bekler.
- Yalnızca bu hesabın otomatik oluşturduğu ve hâlâ okunabilen eski kopyalar sınırın dışında kalınca temizlenir. Sınırı düşürmek sonraki başarılı yedek kontrolünde etkili olur. Elle alınanlar, güvenlik kopyaları ve okunamayan yedekler kendiliğinden silinmez.
- **Bütünlüğü doğrula** iki veritabanını, dosya parçalarını, tam dosyaların özetlerini ve varsa son otomatik yedeği kontrol eder. Bu denetim bulutta saklanan dosyaları indirmez.
- Yerel yedekler Windows profiline ve Metis hesabına bağlıdır. Disk kaybına karşı başka bir diskte taşınabilir bir kopya da sakla. Yerel yedek dosyası en çok 64 MiB, tablo başına üst sınır 200.000 satırdır. Dosya parçalarının yedekteki metin gösterimi daha fazla yer kaplar.

## Geri yükleme

1. **Son 30 yedek** listesinden **Geri yüklemeyi incele** düğmesini seç. Aynı hesabın mevcut kayıtlarını ve yedekteki satır sayılarını karşılaştır.
2. **GERİ YÜKLE** yazıp işlemi onayla. Önizlemeden sonra değişiklik olduysa karşılaştırmayı tekrarla. Sonucu belirsiz gönderimleri önce tamamla.
3. Metis önce güncel durumun güvenlik kopyasını alır. Geri yükleme, açık hesaba ait yerel kayıtları değiştirir. İşlem tamamlanmazsa değişiklikler geri alınır.
4. Bulutun geçmişi değişmez. Eşitlemeli sürümde göndermeye devam etmeden önce **Yedekten dönüşü uzlaştır** adımlarını tamamla. Bulut verilerini karşılaştırırken cihazdaki güvenlik kopyanı koru.

Yerel yedek hesap kayıtlarını ve görev gönderim geçmişini içerir. Ayrı eşitleme günlüğü, hizmet parolaları, oturum belirteçleri, cihaz kilidi ve tarayıcı tercihleri dahil değildir. Bulut kuyruğunda belirsiz kayıtlar varken bu dosyaları elle temizleme.
