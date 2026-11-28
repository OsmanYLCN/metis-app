# Paket 2 — Görev ve proje yönetimi

28 Kasım 2026 · v0.50.0 · Yerel SQLite 15 / merkezi PostgreSQL 0010.

Bu paket geliştirmesi tamamlandı. Canlı Supabase'e 0010 henüz bu çalışma tarafından uygulanmadı. İki fiziksel cihaz kabulü ve kurulum EXE'si, kullanıcının isteğiyle son sürüme bırakıldı. Android/web ve Paket 3 bu çalışmanın dışında.

## Bir kez yapacağın kurulum

1. Supabase projenin **SQL Editor** sayfasında **New query** aç.
2. [0010_work_management.sql](../services/api/Database/Migrations/0010_work_management.sql) dosyasının **tamamını** editöre yapıştır ve **Run** düğmesine bas. Bu dosyada parola veya proje referansı doldurulacak yer yok. Önceki 0001–0009 dosyalarını tekrar çalıştırma.
3. Başarılı olduktan sonra yerel API terminalinde **Ctrl+C**, ardından `npm.cmd run dev:api` çalıştır. Masaüstünü de kapatıp `npm.cmd run desktop` ile yeniden aç.

0010 uygulanmadan da yeni özellikler yerelde çalışır ve korunur. Gelişmiş görev/proje gönderimleri sunucunun hazır olmadığı durumda kabul edilmez. Bulut alma/gönderimi **Veri ve eşitleme** ekranındaki mevcut ayarlara bağlıdır. Bu çalışma canlı hesapta kayıt oluşturmadı, silmedi veya şema değiştirmedi.

## Kullanım

- **Görevler → Ayrıntılar:** açıklama/kabul ölçütleri, çalışma durumu, tahmini dakika, etiket, üst görev, ön koşul bağlantıları, özel alanlar ve ilişkili kayıtlar.
- **Görevler → Planlama · Arşiv · Çöp kutusu:** dört sütunlu pano veya liste; başlık, durum ve etiket filtreleri. Filtreler sayfalama öncesinde uygulanır. Pano sayıları yüklenen kayıtları gösterir; 100 kayıttan sonra “Daha fazla göster” kullanılır.
- Alt görev ekleme; görev, üst görev bağlantısı, üst görevin proje bağlantısı ve kalıcı gönderim kaydı tek SQLite işleminde oluşturulur. Tekrar deneme aynı kimliği kullanır. Ayrıntıda ilk 200 alt görev gösterilir; diğerleri ana görev listesinden erişilebilir.
- **Projeler → Portföy:** projeler, etiketler ve kilometre taşı sayıları. Bir projeyi açınca mevcut görev ilerlemesiyle birlikte kilometre taşları, tarihleri ve tamamlanması düzenlenir.
- Özel alan türleri: metin, sayı, tarih, onay. Alanlar kayıt bazlıdır; proje genelinden otomatik yayılan ortak şablon değildir.
- Görev/proje/not/hedef/takvim/finans kayıtları birbirine bağlanabilir. Bağlantıya basmak gerçek kaydı açar. Eksik veya kalıcı silinmiş bağlantı “Kayıt bu cihazda bulunamadı” olarak görünür; bağlantı kaldırılabilir.
- Görev/proje **Sil** düğmesi artık çöp kutusuna taşır. Pano/portföyde **Alan → Çöp kutusu** ile bul; **Kayıt alanı → Çalışma alanında tut / geri getir → Ayrıntıları kaydet** ile aynı kimlikte geri getir. Arşiv de aynı şekilde çalışır. Projeyi arşivlemek/çöpe taşımak bağlı görevleri otomatik taşımaz.
- Arşiv/çöp kutusundaki işler günlük listelerden, özetlerden, takvim görevlerinden, arama ve hatırlatmalardan çıkar. Eşitleme ve yedeklerden çıkarılmaz.
- Geçmiş; bu cihazda gözlenen son 50 oluşturma, düzenleme, tamamlanma ve ayrıntı değişikliğidir. Buluttan alınan değişiklikler de gözlenir. Geçmiş yerel/taşınabilir yedeklere dahildir; bütün cihazların eksiksiz ortak denetim günlüğü veya eski sürüme dönme özelliği değildir.

## Davranış sınırları

Çalışma durumları Yapılacak / Devam ediyor / Bekliyor; Tamamlandı sütunu mevcut tamamlanma kutucuğundan türetilir. Bu sürümde kişisel sütun tanımlama ve sürükleyip bırakma yok. Ön koşullar planlama ilişkileridir: döngüler reddedilir, tamamlanmamış işler gösterilir; tamamlamayı zorla engellemezler. Tekrarlayan görevler, takvim tekrarları ve alışkanlıklar Paket 3 kapsamıdır.

En çok 20 etiket, 30 özel alan, 50 ön koşul, 50 kayıt bağlantısı ve proje başına 50 kilometre taşı. Ayrıntı payload'ı yerelde/API'de 30 KB ile sınırlandırılır; açıklama 10.000 karakter üst sınırı bu toplam bütçeye tabidir. Sınıra ulaşılırsa içerik kesilmez, kayıt reddedilir.

## Mimari ve veri güvenliği

`work` zarfı görev planına ve proje payload'ına eklendi. Mevcut kayıt kimliği, merkezi revision, idempotency receipt ve gönderim günlüğü kullanılır. Ayrı bir eşitleme kanalı açılmadı. Başlık/gövde ile planın farklı cihazlarda değişmesi birleştirilebilir; iki tarafta farklı gelişmiş ayrıntılar varsa bu alan bir bütün olarak görünür çakışmaya dönüşür. Eski istemcinin `work` içermeyen isteği merkezi ayrıntıları sıfırlamaz.

Yerel değişiklikler digest ile eski ekranın yeni kaydı ezmesini önler. Üst görev ve bağımlılık grafikleri hesap kapsamında döngü kontrolünden geçer. Sunucu aynı kontrolleri, sahiplik doğrulamasını ve hesap kilidini uygular. Yeni bağlı kayıtlar buluta ulaşana kadar ilgili güncelleme bekler. Birbirine bağlı yeni projelerin kilitlenmemesi için önce proje oluşturulur, bağlantıları sonraki sürümde gönderilir. Arşiv/çöp kutusu mantıksal durumdur; merkezi kalıcı silme mezar taşını yeniden açmaz.

SQLite 13/14 hesap yedekleri ve 14 şemalı taşınabilir yedekler yeni boş ayrıntı/geçmiş tablolarıyla açılır. Geçmiş tetikleyicilerinin geri yükleme sırasında ürettiği geçici satırlar, yedekteki asıl geçmişle değiştirilir.

## Doğrulama

- Gerçek SQLite üzerinde mevcut depolama kontrolleri; yeni tablolar nedeniyle eski tablo-listesi beklentisi güncellendi ve yeniden doğrulandı.
- Beş odaklı native kontrol: sahiplik, döngü, eski taslak reddi, çöp kutusu/geri getirme, atomik alt görev/tekrar, karşılıklı proje bağlantıları, gelişmiş payload gönderimi, gelen değişiklik/çakışma çözümü ve yedek dönüşü.
- İzole PGlite/PostgreSQL SQL kontrolü: 0001–0010 migration, receipt tekrarları, eski istemci koruması, döngüler, hesap ayrımı, arşiv/geri getirme ve change feed. Canlı Supabase'e bağlanmaz.
- ASP.NET payload sözleşmesi kontrolleri; .NET Release derlemesi.
- TypeScript/Vite derlemesi. Tarayıcı arayüz kontrolü yapay IPC verileriyle çalışır; gerçek Supabase kabulünün yerine geçmez.

Hedefli komutlar: `npm.cmd run test:work-management`, `npm.cmd run test:work-ui`, `dotnet tests/api/bin/Release/net10.0/PersonalOS.Api.Tests.dll --check-work-contract`. Native test filtresi `storage::work::`.

Sonraki paket: **Paket 3 — Takvim, hedefler, alışkanlıklar ve rutinler**. Kullanıcı devam dediğinde başlanır; normal paket en çok iki, çok büyük paket en çok üç çalışma turu hedefi korunur.
