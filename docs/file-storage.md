# Dosyaları kullanma ve bulut kurulumu

1 Aralık 2026 · v0.56.0. Dosyaları yerelde kullanmak için R2 gerekmez. Bu çalışmada R2 hesabı, bucket veya ücretli servis açılmadı; canlı R2 aktarımı yapılmadı.

## Önce uygulamayı güncelle

1. Supabase → **SQL Editor → New query**.
2. **0015_notes.sql dosyasını daha önce çalıştırmadıysan** önce onu çalıştır. Zaten başarılı olduysa tekrarlama.
3. [0016_files.sql](../services/api/Database/Migrations/0016_files.sql) dosyasının tamamını yapıştır → **Run**. İçinde parola veya proje bilgisi değiştirmeyeceksin.
4. API terminalinde **Ctrl+C** → `npm.cmd run dev:api`.
5. Metis'i kapat → proje klasöründeki başka terminalde `npm.cmd run desktop`.

Dosya/klasör bilgileri için mevcut Supabase reader/writer bağlantısı kullanılır. SQLite kendiliğinden 21'e yükselir. Bütün cihazlar aynı yeni sürüme yükseltilmelidir.

## R2 olmadan hemen kullan

- **Dosyalar → Klasör oluştur:** adını yaz → Kaydet. Alt klasör için önce üst klasörü aç veya düzenlemedeki Üst klasör alanını seç.
- **Dosya içe aktar:** Windows penceresinde dosyanı seç. Dosya Metis'e kopyalanır; asıl dosya değişmez.
- **Düzenle:** adını/klasörünü/durumunu değiştir → Kaydet. Çöp kutusundaki bir kaydı Aktif yaparak geri al.
- **Dışa aktar:** dosyanın kaydedileceği konumu seç. Metis dosyayı otomatik açmaz/çalıştırmaz.
- **Notlar → kaydedilmiş bir not:** alttaki **Not ekleri → Dosya ekle** ile içe aktar. Bir dosya kaydı bir nota bağlanır; aynı dosyayı başka nota eklemek ayrı bir kopyadır. Not bağlantısı dosya düzenlemesinden kaldırılabilir.

Dosya başına sınır **20 MiB**, ad sınırı 200 karakter. Klasör silme altındaki dosyaları silmez; hepsi **Tüm dosyalar ve klasörler** görünümünde bulunabilir. PDF/Word dönüştürme, dosya içi arama, binary önizleme ve otomatik çalıştırma yoktur.

## İstersen ücretsiz yerel aktarım demosu

Bu adım R2 değildir. Gerçek Supabase hesabı ve 0016 kurulumu gerekir; yalnızca dosya parçaları API'nin çalıştığı bilgisayarda saklanır.

Proje klasöründe şu komutu çalıştır:

```powershell
.\scripts\configure-file-storage.ps1 -LocalDemo
```

API'yi yeniden başlat. Metis → **Dosyalar → Bulut durumunu kontrol et** üzerinde **Yerel demo deposu** yazmalı. **Yükle / sürdür** aktarımı dener. Demo dosyaları `services/api/work/file-demo` altında, Git dışında tutulur. Bu klasör merkezi bulut yedeği değildir ve sadece Development ortamında kullanılabilir.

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
6. **Saved outside the repository** yazınca API'yi yeniden başlat. Metis → **Dosyalar → Bulut durumunu kontrol et**.
7. Küçük, kişisel bilgi içermeyen bir dosyada **Yükle / sürdür**. “R2 yapılandırılmış” yalnızca ayar biçimini doğrular; gerçek erişim ilk başarılı aktarımda doğrulanır.

Anahtarlar API'nin bu Windows kullanıcısına ait .NET User Secrets alanında saklanır; Git ve masaüstü uygulamasının içine girmez. User Secrets geliştirme depolamasıdır, şifreli kasa değildir. Üretim sunucusu anahtarlarının yerleşimi Paket 9 kapsamındadır. İstemci R2'ye doğrudan erişmediği için bucket CORS veya public URL gerekmez.

## Yükleme, indirme ve kesinti

Önce bağlı notu normal eşitlemeyle gönder. **Yükle / sürdür**, gerekli üst klasör ve dosya bilgilerini mevcut kayıt sürümü/çakışma kurallarıyla gönderir; ardından eksik içerik parçalarını yükler. Dosya adı değişince içerik yeniden yüklenmez. İlerleme cihazda kalıcıdır. Durdur, bağlantı kesilmesi, sayfadan çıkma veya uygulamayı kapatmadan sonra aynı düğme yalnızca eksik parçaları tamamlar; uygulama kapalıyken otomatik devam etmez.

Diğer cihazda aynı hesaba giriş yap → güncel kayıtları eşitle → Dosyalar → **İndir / sürdür** → **Dışa aktar**. Hem parçaların hem tam dosyanın SHA-256 özeti doğrulanır. Kayıt görünmesi içeriğin yüklenmiş olduğu anlamına gelmez. Kaynak cihazın yüklemesi tamamlanmamışsa eksik parça hatası verilir.

**Yüklemeyi yeniden hazırla**, bu cihazdaki tamamlanmış yükleme işaretlerini sıfırlar; içerik silinmez. Demo/R2 veya bucket değiştirince eski yükleme işaretleri yeni deponun içeriğini kanıtlamaz. Önce bu düğmeye, ardından Yükle / sürdür'e bas.

## Veri ve yedek sınırları

Dosya/klasör bilgileri merkezi PostgreSQL ve yerel SQLite'ta; içerikler yerelde SQLite parçaları, R2'de kullanıcı/proje/dosya/özet kapsamlı özel nesnelerdir. R2 panelinde bir dosya tek PDF/ZIP nesnesi olarak görünmez; Metis parçaları birleştirir. Dosya içeriği değişmez; değiştirilmiş dosyayı yeni kayıt olarak içe aktar. Metadata değişiklikleri mevcut çakışma çözümünü kullanır. R2 erişimi API üzerinden doğrulanmış kullanıcı ve sahiplik kontrolünden geçer; herkese açık bağlantı üretilmez.

Hesap ve taşınabilir cihaz yedekleri **cihazda bulunan parçaları**, dosya/klasör kayıtlarını ve aktarım ilerlemesini kapsar. Yalnızca bulutta kalan içerik yedeğe kendiliğinden indirilmez. Tam çevrimdışı arşiv için önce bütün dosyaları indir. Mevcut hesap yedeği JSON sınırı **64 MiB**; parçalar hex biçiminde olduğundan yaklaşık iki kat yer kaplar. Toplam yerel içerik büyüyünce bu sınır aşılabilir; yedek işlemi hata verir, sessizce dosya atlamaz. Bu durumda dosyaları ayrıca dışa aktar; tek yedeğin bütün kütüphaneyi kapsadığını varsayma.

Çöp kutusu geri alınabilirdir: yerel parçalar ve R2 nesneleri kalıcı silinmez. Otomatik temizleme/kota boşaltma yoktur; bulutta tutulan nesneler depolama hesabında kalır. Eski parçalara lifecycle ile otomatik silme kuralı eklemek Metis kayıtlarını eksik bırakabilir. Uygulama yedeği ile R2 hesabının bakım/yedek politikası farklı konulardır; canlı işletim kabulü Paket 9'da yapılacak.

Canlı R2 ve iki fiziksel cihaz testi bu dilimde yapılmadı. Odaklı doğrulamalar: gerçek yerel SQLite, izole PostgreSQL motoru, API + yerel demo nesne deposu, gerçek React ekranı + yapay IPC/ağ.
