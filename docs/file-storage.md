# Dosyaları kullanma ve bulut kurulumu

Pre 0.94.0 · Yerel dosyalar için R2 hesabı gerekmez. H2 ek SQL gerektirmez.

## Dosyalar ekranı

- **Liste** ad, konum ve boyutu gösterir. **Simgeler** seçeneği dosya türlerini büyük simgelerle gösterir. Son seçimin bu cihazda saklanır.
- **Yeni klasör** ile klasör oluştur. Klasör adına tıklayınca içine girersin. Üstteki klasör yolundan geri dönebilirsin. **Tümü** bütün konumları, **Ana dizin** yalnızca en üst düzeydeki kayıtları gösterir.
- **Dosya içe aktar** ile Windows'tan bir dosya seç. Metis bir kopyasını saklar. Özgün dosya değişmez. Dosya başına sınır 20 MiB, ad sınırı 200 karakterdir.
- Arama, seçili konumdaki adlara bakar. **Filtre** üzerinden dosya türünü, klasörü, not eklerini veya 1 MiB ve üzeri dosyaları seç. Sonuç sayısı ve toplam boyut tüm eşleşmeleri kapsar. Boyut belirli bir cihazın disk kullanımı hakkında bilgi vermez.
- Dosyanın yıldızına tıklayarak **Favoriler** listeni düzenle. **Son kullanılanlar** bu hesapla bu cihazda son görüntülenen, içe veya dışa aktarılan 100 dosyayı tutar.
- Dosya adına veya **…** simgesine tıkla. Adını ya da üst klasörünü değiştirip **Kaydet** düğmesine bas. **Dışa aktar** ile seçtiğin konuma kopyala. Metis dosyayı otomatik çalıştırmaz.
- **Çöp kutusuna taşı** işlemi kalıcı silme yapmaz. Klasörün alt öğeleri bağımsız kalır. **Çöp kutusu** sekmesinde öğeyi seçip **Geri yükle** düğmesine bas.
- Kaydedilmiş bir notta **Dosya ekleri → Dosya ekle** yolunu izle. Bir dosya kaydı bir nota bağlanır. Bağlantıyı kaldırmak için dosyanın ayrıntılarında **Not bağlantısını koru** işaretini kaldırıp kaydet.

## Yerel önizleme

Cihazda bulunan en fazla 4 MiB boyutundaki PNG, JPEG, GIF ve WebP dosyaları görüntülenebilir. UTF-8 olarak kaydedilmiş TXT, MD, CSV, TSV, LOG ve JSON dosyalarının ilk 64 KiB bölümü düz metin olarak gösterilir. Önizleme için internet gerekmez. PDF ve Office dosyalarını incelemek için dışa aktar.

## İlk kez bulut kullanacaksan

Supabase tarafında daha önce kurduysan SQL dosyalarını tekrar çalıştırma. İlk kurulumda SQL Editor üzerinden önce **0015_notes.sql**, ardından [0016_files.sql](../services/api/Database/Migrations/0016_files.sql) dosyasını çalıştır. Metis'i tamamen kapatıp aç. Windows önizlemesi yerel API'yi kendisi başlatır. Dosya ve klasör bilgileri mevcut eşitlemeye dahildir. Dosya içeriğini ayrıca yüklemen gerekir.

## İstersen ücretsiz yerel aktarım demosu

Bu adım R2 değildir. Gerçek Supabase hesabı ve 0016 kurulumu gerekir; yalnızca dosya parçaları API'nin çalıştığı bilgisayarda saklanır.

Proje klasöründe şu komutu çalıştır:

```powershell
.\scripts\configure-file-storage.ps1 -LocalDemo
```

API'yi yeniden başlat. Metis → **Dosyalar → Bulut simgesi → Bağlantıyı kontrol et** üzerinde **Yerel demo deposu** yazmalı. **Bulut aktarımı → Buluta yükle** aktarımı dener. Demo dosyaları `services/api/work/file-demo` altında, Git dışında tutulur. Bu klasör merkezi bulut yedeği değildir ve sadece Development ortamında kullanılabilir.

Kapatmak için aynı komutu `-Disable` ile çalıştır, API'yi yeniden başlat. Bu işlem dosyaları veya önceden kaydedilmiş R2 anahtarlarını silmez.

## Gerçek R2 — hazır olduğunda

Şimdilik bu adımı yapmak zorunda değilsin. Cloudflare R2 etkinleştirme/satın alma adımı istiyorsa otomatik devam etme; maliyet kararını ayrıca ver. Aşağıdaki adımlar zaten etkin R2 hesabı içindir. [Cloudflare R2 kimlik doğrulama rehberi](https://developers.cloudflare.com/r2/api/tokens/).

1. Cloudflare paneli → **R2 Object Storage** → bir **private bucket** oluştur (örneğin `metis-files`). Bu sürüm standart/global S3 adresini kullanır; ayrı EU/US/FedRAMP jurisdiction bucket seçme. **Public Development URL / public access açma.** [Bucket rehberi](https://developers.cloudflare.com/r2/buckets/create-buckets/).
2. R2 ana sayfasındaki **Account Details → API Tokens → Manage** alanını aç → token oluştur. İzin **Object Read & Write**, kapsam **yalnızca bu bucket** olsun. Bucket yönetim yetkisi gerekmez.
3. Ekrandaki **Account ID**, bucket adı, **Access Key ID** ve **Secret Access Key** bilgilerini hazır tut. Anahtarları sohbete, `.env.local` dosyasına veya Git'e koyma.
4. Proje klasöründeki PowerShell'e yalnızca şunu yaz:

```powershell
.\scripts\configure-file-storage.ps1
```

5. Terminalin her sorusuna **sadece istediği değeri** yazıp Enter'a bas. Önce Account ID, sonra bucket adı; son iki alanda anahtar girişi gizlidir. Başka PowerShell komutunu bu sorulara cevap olarak yapıştırma.
6. **Saved outside the repository** yazınca API'yi yeniden başlat. Metis → **Dosyalar → Bulut simgesi → Bağlantıyı kontrol et**.
7. Küçük, kişisel bilgi içermeyen bir dosyada **Bulut aktarımı → Buluta yükle**. “Bulut deposu ayarlandı” yalnızca ayar biçimini doğrular; gerçek erişim ilk başarılı aktarımda doğrulanır.

Anahtarlar API'nin bu Windows kullanıcısına ait .NET User Secrets alanında saklanır; Git ve masaüstü uygulamasının içine girmez. User Secrets geliştirme depolamasıdır, şifreli kasa değildir. Üretim sunucusu anahtarlarının yerleşimi Paket 9 kapsamındadır. İstemci R2'ye doğrudan erişmediği için bucket CORS veya public URL gerekmez.

## Otomatik aktarım

**Ayarlar → Veri ve yedekler → Dosya içerikleri** bölümünde otomatik yüklemeyi ve indirmeyi ayrı ayrı açabilirsin. Tercihler başlangıçta kapalıdır ve mevcut dosyaları da kapsar. Yalnızca bulut bilgileri doğrulanmış, etkin ve çakışmasız dosyalar aktarılır. Otomatik aktarım için özel R2 deposu gerekir. Uygulama açıkken eksik parçalar bağlantı geri geldiğinde tamamlanır. Bir dosyanın beklemesi görev ve not eşitlemesini durdurmaz.

[Merkezi sunucu kurulumu ve kabul adımları](central-api.md)

## Elle yükleme, indirme ve kesinti

Önce bağlı notu normal eşitlemeyle gönder. **Bulut aktarımı → Buluta yükle**, gerekli üst klasör ve dosya bilgilerini mevcut kayıt sürümü/çakışma kurallarıyla gönderir; ardından eksik içerik parçalarını yükler. Dosya adı değişince içerik yeniden yüklenmez. İlerleme cihazda kalıcıdır. Durdur, bağlantı kesilmesi, sayfadan çıkma veya uygulamayı kapatmadan sonra aynı düğme yalnızca eksik parçaları tamamlar; uygulama kapalıyken otomatik devam etmez.

Diğer cihazda aynı hesaba giriş yap → güncel kayıtları eşitle → Dosyalar → **Cihaza indir** → **Dışa aktar**. Hem parçaların hem tam dosyanın SHA-256 özeti doğrulanır. Kayıt görünmesi içeriğin yüklenmiş olduğu anlamına gelmez. Kaynak cihazın yüklemesi tamamlanmamışsa eksik parça hatası verilir.

**Yüklemeyi yeniden hazırla**, bu cihazdaki tamamlanmış yükleme işaretlerini sıfırlar; içerik silinmez. Demo/R2 veya bucket değiştirince eski yükleme işaretleri yeni deponun içeriğini kanıtlamaz. Önce bu düğmeye, ardından **Buluta yükle** düğmesine bas.

## Veri ve yedek sınırları

Dosya/klasör bilgileri merkezi PostgreSQL ve yerel SQLite'ta; içerikler yerelde SQLite parçaları, R2'de kullanıcı/proje/dosya/özet kapsamlı özel nesnelerdir. R2 panelinde bir dosya tek PDF/ZIP nesnesi olarak görünmez; Metis parçaları birleştirir. Dosya içeriği değişmez; değiştirilmiş dosyayı yeni kayıt olarak içe aktar. Metadata değişiklikleri mevcut çakışma çözümünü kullanır. R2 erişimi API üzerinden doğrulanmış kullanıcı ve sahiplik kontrolünden geçer; herkese açık bağlantı üretilmez.

Hesap ve taşınabilir cihaz yedekleri **cihazda bulunan parçaları**, dosya/klasör kayıtlarını ve aktarım ilerlemesini kapsar. Yalnızca bulutta kalan içerik yedeğe kendiliğinden indirilmez. Tam çevrimdışı arşiv için önce bütün dosyaları indir. Mevcut hesap yedeği JSON sınırı **64 MiB**; parçalar hex biçiminde olduğundan yaklaşık iki kat yer kaplar. Toplam yerel içerik büyüyünce bu sınır aşılabilir; yedek işlemi hata verir, sessizce dosya atlamaz. Bu durumda dosyaları ayrıca dışa aktar; tek yedeğin bütün kütüphaneyi kapsadığını varsayma.

Çöp kutusu geri alınabilirdir: yerel parçalar ve R2 nesneleri kalıcı silinmez. Otomatik temizleme/kota boşaltma yoktur; bulutta tutulan nesneler depolama hesabında kalır. Eski parçalara lifecycle ile otomatik silme kuralı eklemek Metis kayıtlarını eksik bırakabilir. Uygulama yedeği ile R2 hesabının bakım/yedek politikası farklı konulardır; canlı işletim kabulü Paket 9'da yapılacak.

Canlı R2 ve iki fiziksel cihaz testi bu dilimde yapılmadı. Odaklı doğrulamalar: gerçek yerel SQLite, izole PostgreSQL motoru, API + yerel demo nesne deposu, gerçek React ekranı + yapay IPC/ağ.
