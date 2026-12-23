# Metis 1.0 öncesi yayın rehberi

## Nereden başlamalı?

Proje klasöründe `npm run check:release` çalıştır. Komut internete bağlanmadan ayarların biçimini, sürüm numaralarını, sürüm notlarını, maliyet kaydını ve kabul listesini denetler. Açık maddeler varsa 1 koduyla çıkar. Sunucuya erişimi veya imzanın geçerliliğini kendi başına kanıtlamaz.

1. Önce bir deneme sunucusu ve API için HTTPS alan adı belirle. Sunucu şablonları Linux, systemd ve Caddy kullanır. Windows masaüstü uygulaması mevcut yerel hizmetiyle çalışmaya devam eder.
2. [Merkezi API](central-api.md), [parola sıfırlama](account-security.md) ve [özel dosya deposu](file-storage.md) hazırlıklarını bitir.
3. Aşağıdaki yedek ve geri yükleme provasını yap. Sonra [Windows kurulumu ve güncelleme](windows-release.md) ile iki cihaz denemesine geç.
4. [Kabul listesini](../deploy/acceptance.example.json) `work/acceptance.json` olarak kopyala. Sürüm alanı incelenen sürümle aynı olmalı. Yalnızca tamamladığın denemeleri true yap. Yeni sürümde eski onaylar geçersizdir.

## Sunucuyu hazırlama

- Proje kökünde `dotnet restore services/api/PersonalOS.Api.csproj --locked-mode` ve `dotnet publish services/api/PersonalOS.Api.csproj -c Release --no-restore -p:UseAppHost=false -o work/j2-api` çalıştır. Yalnızca yayın klasörünün içeriğini sunucuda /opt/metis/api altına al. ASP.NET Core 10 çalışma ortamı gerekir.
- Ayrı bir metis hizmet kullanıcısı ve grubu hazırla. [Ortam şablonunu](../deploy/api.env.example) sunucuda /etc/metis/api.env olarak sakla. Yalnızca yönetici okuyabilsin. PROJECT alanlarını, AllowedHosts değerini ve iki farklı rol parolasını doldur. Havuz bağlantısında kullanıcı adının sonuna proje referansı eklenir. Ayrıntılar [merkezi API rehberinde](central-api.md). Dosya deposu kapalı başlar.
- [Hizmet birimini](../deploy/metis-api.service) /etc/systemd/system/ altına koy. Gerçek dotnet yolu farklıysa düzenle. `systemctl daemon-reload` ve `systemctl enable --now metis-api` ile başlat. Hizmet /var/lib/metis klasörünü oluşturur. İlk denetim sonucunu metis.prom dosyasında kontrol et.
- [Caddy örneğindeki](../deploy/Caddyfile) alan adını değiştir ve mevcut kurulumla birleştir. DNS, HTTPS ve istek sınırlarını doğrula. İnternete yalnızca HTTPS hizmetini sun. 5080 yerel kalır. İstek adreslerini ve gövdelerini günlüklere yazma. Dışarıdan /health yolu Healthy yanıtı vermeli.
- API yayın klasöründe hizmetle aynı ortam değişkenleriyle `dotnet PersonalOS.Api.dll --check-service` çalıştır. Komut dinleme portu açmaz. Reader ve Writer true olmalı. Okuyucu kurulum referansını, 20 geçiş kaydını ve 0019, 0022–0024 işlev işaretlerini kontrol eder. Yazıcıda görev planı ve çalışma alanı izinleri denetlenir. Kullanıcı kayıtları okunmaz. R2 için Storage ready olmalı. Disabled durumunda veritabanı denetimi geçebilir. Depo kontrolü yalnızca kova başlığına erişir. Gerçek yükleme ve indirme ayrıca denenir.
- Masaüstü derleme ortamında VITE_METIS_API_URL değerini bu HTTPS adresine ayarla. Sunucu parolalarını masaüstüne koyma. SMTP için Authentication → Emails altında göndericiyi ve Reset password şablonunu [rehberdeki gibi](account-security.md) ayarla. Deneme hesabında kod teslimini ve kodla parola değiştirmeyi kontrol et.

## Bakım, hata ve maliyet takibi

Bakım için sunucuda `touch /var/lib/metis/maintenance` çalıştır. API çağrıları 503 ve 60 saniyelik yeniden deneme önerisi alır. /health çalışmaya devam eder. Başlamış isteklerin bitmesini bekle. Bakım bittiğinde yalnızca oluşturduğun maintenance dosyasını kaldır, oturum açmayı ve bekleyen kayıtları doğrula.

Her beş dakikada /var/lib/metis/metis.prom yenilenir. Sayaçlar süreç başlangıcından itibaren istekleri, 5xx, 429 ve iki saniyeyi geçen yanıtları sayar. Dosya sayaçları başarılı parça aktarımlarını ölçer. Bayt değerleri mevcut Content-Length ile sınırlıdır. Bakım nedeniyle reddedilen istekler ayrı tutulur. Kullanıcı adı, dosya adı, istek adresi veya anahtar kaydedilmez.

Prometheus textfile collector için metis.prom ve backup.prom dosyalarına salt okuma erişimi ver. Ayrı dizinler için iki kaynağı da topla. [Alarm kurallarını](../deploy/alerts.yml) yükle ve deneme bildiriminin gerçekten ulaştığını kontrol et. Hizmetin /health yanıtı için de harici bir izleme denemesi yap. Günlükleri ve hata bildirimlerini erişim ve saklama sınırlarıyla yönet.

[Maliyet örneğini](../deploy/budget.example.json) `work/budget.json` olarak kaydet. UTC ayını YYYY-MM biçiminde yaz. Sağlayıcı panellerindeki o ayın birikmiş hizmet giderlerini ve bütçe sınırını aynı para biriminin en küçük biriminde tam sayı olarak gir. Kullanılmayan kalemlere 0 yaz. Eksik veya eski ay kabul edilmez. %80 uyarı, %100 açık yayın maddesi üretir. Faturalara otomatik erişim yoktur. Sağlayıcı tarafında da harcama ve kota uyarısı aç.

## Yedekleme ve geri dönüş

1. Sağlayıcıda tam veritabanı yedeğini ve geri dönüş süresini doğrula. [Ek yedek](../deploy/backup.sh) yalnızca metis şemasını ve açık ise R2 parçalarını kapsar. Auth hesaplarını, genel şemadaki işlevleri, rolleri ve sunucu ayarlarını tam yedek üzerinden kurtar. Masaüstü için ayrıca [taşınabilir yedek](portable-recovery.md) al.
2. Sunucuda Bash, flock, rclone, psql, pg_dump ve pg_restore hazırla. PostgreSQL araçlarını sunucu sürümüyle eşleştir. metis-backup kullanıcısını ve grubunu oluştur. API rollerinden ayrı, tüm gerekli satırları yedekleyebilen bir yedek hesabı kullan. SSL kök sertifikasını ve yalnız bu kullanıcının okuyacağı 0600 izinli parola dosyasını /etc/metis altında hazırla.
3. [Yedek ayarlarını](../deploy/backup.env.example) /etc/metis/backup.env olarak sakla. backup.conf içinde archive hedefini ayrı yedek alanına, source kaynağını salt okunur R2 erişimine bağla. vault için rclone crypt ile oluşturulan iki gizli değeri rclone yapılandırma biçiminde ver. Kurtarma anahtarlarını sunucu dışında koru. R2 açıksa METIS_FILES=r2 ve METIS_BUCKET değerini ayarla. Dosyalara genel erişim verme.
4. Betiği /opt/metis/ops/backup.sh yoluna, [hizmeti](../deploy/metis-backup.service) ve [zamanlayıcıyı](../deploy/metis-backup.timer) /etc/systemd/system/ altına kur. `systemctl daemon-reload` ardından `systemctl start metis-backup` çalıştır. Başarıda /var/lib/metis-backup/backup.prom güncellenir. `systemctl enable --now metis-backup.timer` günlük çalışmayı açar.
5. Her denemede şema arşivi şifreli hedeften geri okunur ve pg_restore ile açılır. Parçalar silmeden kopyalanır, varlık ve boyutları karşılaştırılır. Bu adım tam içerik doğrulaması veya tutarlı bir anlık görüntü garantisi vermez. İlk provada bakım aç, aktarımları bitir, ardından yedek al. Son başarılı kaydı ve sağlayıcıdaki tam yedeğin zamanını not et.
6. Geri yüklemeyi üretimden ayrı bir ortamda dene. Sağlayıcı yedeğini ve ayrı bir özel dosya kovasını kullan. Gerekirse metis arşivini yalnızca uyumlu, boş bir şemaya geri yükle. Hesapların kimlikleri ve proje referansı korunmalı. Test kullanıcısıyla dosya indirip özetini karşılaştır, diğer hesabın erişemediğini doğrula. Kurtarma süresini kaydet. Deneme tamamlanmadan canlı ortama geri yazma.
7. Şema kopyaları ve eski dosya parçaları otomatik silinmez. Yedek hedefinde saklama ve hesap silme politikasını tanımla. Güncel yedeklerin kullandığı parçaları yaşlarına göre silme.

## Kabul denemesi

| Kontrol | Beklenen sonuç |
|---|---|
| İki ayrı hesap | A hesabında örnek not ve dosya oluştur. B hesabında arama, bildirimler, yedekler ve geçmişte görünmemeli. |
| İki Windows cihazı | Aynı hesapla A’da görev oluştur. B’de gör. B çevrimdışıyken ikisinde değiştir. Bağlanınca çakışmayı çöz ve tekrar aç. Silmeyi de dene. |
| Kesinti ve R2 | Büyük örnek dosya aktarımını kes. Devam ettikten sonra iki kopyanın SHA-256 değerlerini karşılaştır. Kotayı deneme ortamında kontrol et. |
| Güvenlik | İkinci adım doğrulamasını ve diğer cihazdaki oturumu sonlandırmayı dene. Parola sıfırlama kodunun yeniden kullanılamadığını doğrula. |
| Windows | Temiz kurulum, kısayollar, güncelleme iptali, bozuk imza reddi, geçerli yükseltme, kaldırma ve kayıtların korunması. |
| Erişilebilirlik | Türkçe ve İngilizce görünümü %125, %150 ve %200 ölçekle, klavyeyle ve ekran okuyucuyla dene. Geri bildirimleri değerlendir. |

`npm run screenshots` örnek verilerle beş görüntüyü work/gallery altına alır. İncelemeden sonra docs/screenshots/metis altına kopyala. Gerçek hesap, kişisel veri veya erişim bilgisi kullanma.
