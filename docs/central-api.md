# H2 · Merkezi bağlantı ve otomatik eşitleme

Pre 0.94.0 ile iki çalışma biçimi var. Ayarlar → Veri ve yedekler ekranında hangisinin kullanıldığını görebilirsin.

- **Bu cihazdaki hizmet** varsayılan seçenektir. Windows masaüstü sürümü yerel API’yi açar. Mevcut kurulum çalışıyorsa ayar değiştirme.
- **Merkezi sunucu** seçildiğinde aynı Metis sürümünü kullanan kişiler kendi hesaplarıyla giriş yapar. Bilgisayarlarında PostgreSQL parolası, R2 anahtarı veya yerel API kurulumu gerekmez. Ortak sunucu kullanmak çalışma alanlarını paylaşmaz.
- **Paylaşılabilir ön izleme** yalnızca hesap hizmetine bağlanır. Eşitleme ve dosya aktarımı kapalıdır.

## Heroku Cedar üzerinde merkezi API

GitHub bağlantısında otomatik dağıtımı kapalı tut. İlk kurulumda Settings → Buildpacks altında yalnızca `heroku/dotnet` kullan. [Heroku .NET derlemesi](https://devcenter.heroku.com/articles/dotnet-behavior-in-heroku) kökteki `PersonalOS.slnx` dosyasını kullanır. `.slugignore` masaüstü ve Node dosyalarını derlemenin dışında tutar. Test projesi yayımlanmaz.

Settings → Domains bölümünden uygulamanın tam Heroku alan adını kopyala. Adın sonunda Heroku'nun eklediği karakterleri koru. Settings → Config Vars altında şu beş değeri ayarla.

| Anahtar | Değer |
| --- | --- |
| `METIS_API_HOST` | İlk kontrolde Heroku alan adı. Yalnızca sunucu adı gir, `https://` ve yol ekleme. |
| `METIS_SUPABASE_PROJECT` | Supabase projesinin Reference ID değeri |
| `METIS_SUPABASE_POOLER` | Supabase → Connect → [Session pooler](https://supabase.com/docs/guides/database/connecting-to-postgres) içindeki `aws-…pooler.supabase.com` sunucu adı. Port 5432 otomatik kullanılır. |
| `METIS_READER_PASSWORD` | `metis_reader` rolünün parolası |
| `METIS_WRITER_PASSWORD` | `metis_writer` rolünün ayrı parolası |

Parolaları doğrudan gir. Bağlantı dizesini, yönetici parolasını veya API anahtarını kullanma. Değerleri Git'e, ekran görüntüsüne ya da sohbete ekleme. `PORT` değerini Heroku sağlar. Üretim ortamı varsayılanını koru. `METIS_DESKTOP_API` ve `METIS_OPS_DIR` tanımlama. R2 ayarlanana kadar dosya deposu kapalı kalır.

1. Değişiklikleri GitHub'a gönderdikten sonra Deploy → Manual deploy kısmında gönderilen dalı doğrula. İlk dağıtımda [Procfile](../Procfile) içindeki [release adımı](https://devcenter.heroku.com/articles/release-phase) veritabanına yazmadan iki rolü ve şemayı denetler. Başarısız olursa Activity üzerinden ilgili sürümün çıktısını incele. Bu adım SQL kurulumunu yapmaz.
2. Web işlemi başladıktan sonra tarayıcıda `https://<Heroku alan adı>/health` adresinde `Healthy` yanıtını doğrula. Bu kontrol yalnızca sürecin çalıştığını gösterir. Oturum ve eşitlemeyi ayrıca dene.
3. Özel alan adını Heroku'ya ekleyip DNS ve HTTPS sertifikasını doğruladıktan sonra `METIS_API_HOST` değerini `api.metisapp.dev` olarak değiştir. Tek alan adına izin verilir. Kontrolü yeni alan adıyla tekrarla. Masaüstü paketine bu adresi ver.

### Yayın denetimi başarısız olursa

Heroku paketi her iki rol için [Supabase kök sertifikasını](../services/api/Certificates/supabase-prod-ca-2021.crt) içerir. Bu dosya yalnızca herkese açık CA sertifikasıdır. Supabase sertifikayı değiştirdiğinde veya 26 Nisan 2031'den önce [Database Settings üzerinden güncel sertifikayı al](https://supabase.com/docs/guides/platform/ssl-enforcement), paket içindeki dosyayı güncelle ve yeniden yayımla. TLS doğrulaması `VerifyFull` olarak kalmalı.

Release log içinde `ReaderError` ve `WriterError` yalnızca ilgili kontrol başarısız olduğunda görünür. `tls` veya `file_missing` için sertifikayı, `dns` veya `network` için Session pooler adresini, `authentication` için proje referansını ve ilgili rol parolasını kontrol et. `role`, `permission`, `schema`, `installation_or_migrations` veya `write_permissions` için önce kurulu rolleri ve geçişleri incele. `Storage` alanının `disabled` olması tek başına yayını engellemez.

Heroku'da systemd, Caddy ve kalıcı yerel disk varsayan yedekleme ya da izleme betikleri çalışmaz. Bunlar için bağımsız hizmetler gerekir.

## Kendi Linux sunucunda kurulum

Bu bölüm sunucuyu yöneten kişi içindir. H2 yeni SQL dosyası eklemez. [Mevcut geçişlerin](../services/api/Database/Migrations) sırasını ve özellikle [0024 oturum denetimini](account-security.md) doğrula. Kurulu geçişleri tekrar çalıştırma.

1. Sunucuda .NET 10 ile `services/api/PersonalOS.Api.csproj` projesini yayımla. Yayımlanan dizinde `dotnet PersonalOS.Api.dll` çalışacak şekilde bir hizmet tanımla. Başlatmadan önce aşağıdaki ortam değişkenlerini hizmete tanımla.
2. Aynı makinedeki HTTPS sunucusunu yalnızca belirlediğin alan adından gelen istekleri `http://127.0.0.1:5080` adresine iletecek şekilde ayarla. Orijinal Host başlığını, Authorization ve Content-Type başlıklarını ve OPTIONS isteklerini koru. 5080 portunu internete açma. İstek gövdelerini, oturum belirteçlerini ve sorgu dizilerini günlüklere yazma. Önbelleği kapat ve istek sınırlarını yapılandır.
3. API’nin dış adresindeki `/health` yanıtını kontrol et. Bu yalnızca sürecin çalıştığını gösterir. Hesaba erişimi ve veri aktarımını ayrı ayrı dene.

| Hizmet değişkeni | Değer |
| --- | --- |
| DOTNET_ENVIRONMENT ve ASPNETCORE_ENVIRONMENT | Production |
| METIS_CENTRAL_API | 1 |
| METIS_DESKTOP_API | Tanımsız bırak |
| AllowedHosts | Tek alan adı, örneğin api.example.org |
| Identity__Provider | Supabase |
| Identity__Authority | Supabase proje URL’sinin sonuna /auth/v1 ekle |
| CentralTasks__Provider ve CentralTaskWriter__Provider | PostgreSql |
| CentralTasks__ProjectRef ve CentralTaskWriter__ProjectRef | Aynı Supabase projesinin referansı |
| CentralTasks__Host ve CentralTaskWriter__Host | Supabase doğrudan bağlantı veya Session Pooler sunucusu |
| CentralTasks__Port ve CentralTaskWriter__Port | 5432 |
| CentralTasks__Database ve CentralTaskWriter__Database | postgres |
| CentralTasks__Username ve CentralTaskWriter__Username | Doğrudan bağlantıda metis_reader ve metis_writer. Pooler için her adın sonuna nokta ve proje referansını ekle. |
| CentralTasks__Password ve CentralTaskWriter__Password | Her rolün ayrı parolasını sunucunun gizli değer yöneticisinden ver |
| CentralTasks__RootCertificate ve CentralTaskWriter__RootCertificate | Gerekirse sunucudaki güvenilen sertifika dosyasının yolu |
| FileStorage__Provider | Dosya deposu hazırlanana kadar Disabled. Özel depoyla R2. |

R2 etkinse hizmete `FileStorage__AccountId`, `FileStorage__Bucket`, `FileStorage__AccessKeyId` ve `FileStorage__SecretAccessKey` değerlerini yalnızca sunucu tarafında ver. [Özel dosya deposu](file-storage.md) için ayrılmış sınırlı erişim kullan. Geliştirme modunu ve AllowLocalDevelopment seçeneklerini açma. Okuyucu ve yazıcı için [okuma](central-postgres-setup.md) ve [yazma](central-writer-setup.md) rehberlerini incele.

## Masaüstü dağıtımı

`apps/desktop/.env.local` içindeki iki herkese açık Supabase değeri aynı projeyi göstermeli. `VITE_METIS_API_URL` için kendi sunucunun HTTPS adresini yaz. Örnek biçim `https://api.example.org`. Yol, kullanıcı adı, parola veya sorgu ekleme. Adres derleme sırasında sabitlenir. Güvenilen adresi değiştirmek için paketi yeniden oluştur. Sunucuya ait gizli değerleri bu dosyaya veya Git’e koyma.

Yayın hazırlığında proje kökünden `npm.cmd run build:desktop` kullan. Bu seçimde yerel API pakete gömülmez. Sunucu yalnızca Windows uygulamasının `http://tauri.localhost` kaynağına tarayıcı erişimi verir. Geliştirme sunucusu için yerel API kullan. Ayarı boş bırakıp tekrar derleyerek yerel çalışma biçimine dönebilirsin.

## Hangi veriler taşınır?

- Görevler ve planları, projeler, notlar, hedefler, takvim etkinlikleri, alışkanlık ve rutin kayıtları, finans hareketleri, hesaplar, transferler, taksitler, bütçeler, klasör ve dosya bilgileri, otomasyon kuralları mevcut eşitleme kapsamındadır.
- Finans planı kendi tercihini, asistan geçmişi paylaşım iznini kullanır. Kişisel API anahtarları, cihaz tercihleri, yerel dizin kayıtları, ek takip verileri ve zaman kayıtları bu kuyruğa girmez.
- Dosya içerikleri için Ayarlar → Veri ve yedekler altında yükleme ve indirme ayrı ayrı açılır. Her iki tercih başlangıçta kapalıdır. Seçim bu cihaz, sunucu, proje ve hesaba özeldir. Açıldığında mevcut dosyaları da kapsar. Kapatmak daha önce aktarılmış kopyaları silmez.
- Yerel kayıtlar bağlantı bekler. Uygulama açıkken erişim döndüğünde kalıcı kuyruk aynı işlem kimlikleriyle sürer. Başarısız denemelerin arası yaklaşık üç dakikaya kadar uzar. Değişiklikler tur başına en fazla sekiz sayfa alınır. Son sayfa kaydedilmeden birleştirme ve yeni gönderim başlamaz. Her turda en fazla 100 gönderim denenir. Gelen kayıt önbelleğinde hesap başına 20.000 farklı kayıt sınırı sürer.
- Çakışmaları Ayarlar → Veri ve yedekler altında incele. Silmeler de sürüm kontrolünden geçer. Yedekten dönüşte uzlaştırma tamamlanana kadar otomatik gönderim durur. Çöp kutusuna taşıma, depodaki dosya parçalarını kalıcı olarak temizlemez.

## H3 erişim ve günlükler

Merkezi modda yeni API yolları da varsayılan olarak geçerli oturum gerektirir. Sağlık ve kimlik hizmeti durumu herkese açıktır. Oturum denetimi kendi kimlik kontrolünü yapar. İşlem yollarında sahiplik doğrulaması ayrıca uygulanır.

Paketli ve merkezi modlarda uygulama günlükleri hizmet hatasının durum koduyla sınırlıdır. İstek adresi, başlıkları, kullanıcı veya kayıt kimliği ve ham hata ayrıntısı uygulama günlüğüne yazılmaz. API günlük arşivi oluşturmaz. Ters vekil, işletim sistemi, Supabase ve dosya deposundaki kayıtların saklama sürelerini yayında ayrıca doğrula. Geliştirme ortamını gerçek kullanıcı verileriyle çalıştırma.

## J2 kabul listesi

[Sunucu kurulumu ve kabul adımları](production.md) dağıtım dosyalarını, aylık maliyet kontrolünü ve kurtarma denemesini kapsar.

- [ ] Canlı HTTPS, 0024, iki ayrı hesapta erişim ayrımı, uzaktan oturum kapatma ve ikinci adım doğrulaması.
- [ ] Aynı hesabın iki fiziksel cihazında çevrimdışı düzenleme, silme, çakışma, yeniden açma ve büyük kayıt listesi.
- [ ] Özel R2 deposunda kesintili aktarım, indirilen dosyanın bütünlüğü, kota ve saklama politikası.
- [ ] [Parola kurtarma](account-security.md) için özel SMTP, kod şablonu ve gerçek teslim denemesi.
