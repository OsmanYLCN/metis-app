# Paket 7 — Asistan

6 Aralık 2026 · v0.60.0 · SQLite 25 · ikinci bölüm (2/2), geliştirme tamamlandı.

Bu bölüm: sohbet ekranı, başlık/arşiv, kalıcı yerel geçmiş ve yedek, seçerek bağlam paylaşma, gönderim önizlemesi, isteğe bağlı geçmiş, yerel demo, API üzerinden OpenAI adaptörü, günlük kullanım sınırı ve belirsiz isteklerde tekrar koruması. Canlı bir sağlayıcı bağlanmadı, ücretli çağrı yapılmadı. Demo ve test yanıtları gerçek model sonucu değildir.

İkinci bölüm tamamlandı: onaylı görev/not oluşturma, kalıcı işlem kayıtları, sohbet bazlı eşitleme izni ve mevcut merkezi veri/çakışma akışına bağlantı. Canlı sağlayıcı, 0018 SQL'in kullanıcının Supabase projesinde uygulanması ve iki fiziksel cihaz kabulü bu geliştirme doğrulaması değildir. Paket 8'e geçilmedi.

## Hemen kullan

1. Üst çubuktaki **Asistan** simgesine tıkla. Kayıtlı mesajların varsa kaldığın yerden devam edersin.
2. Mesajını alttaki kutuya yaz. **Enter** ile gönder, **Shift+Enter** ile yeni satıra geç.
3. Bir kayıt eklemek için **+** düğmesini kullan. Bir mesajla en fazla beş kayıt paylaşabilirsin.
4. Panelin üstündeki dişli simgesi **Ayarlar → Asistan** bölümünü açar. Yanıt kaynağını buradan seçebilirsin.
5. İstersen **Önceki mesajları kullan** seçeneğini aç. Varsayılan olarak kapalıdır. Sağlayıcıya gönderilmeden önce paylaşılacak metinleri incele.

Demo yalnızca akışı gösteren yerel bir şablondur; sorunu anlayan bir yapay zekâ modeli değildir. Demo yanıtında bu açıkça yazılır. API kapalıyken mevcut geçerli oturumla demo çalışır; mevcut uygulama oturum politikası değişmez.

Sohbet geçmişi cihazda saklanır. **Önceki mesajları göster** düğmesi daha eski kayıtları aynı akışa getirir. Önceden arşivlenen mesajlar **Ayarlar → Asistan → Arşivdeki mesajları göster** ile okunabilir. Yeni mesajlar etkin kayda eklenir. 50 mesajlaşma veya boyut sınırı yaklaştığında Metis yerel olarak yeni bir kayıtla devam eder. Her kaydın boyutu en fazla 1 MiB, hesap başına kayıt sayısı en fazla 200’dür. Bu sınır dolduğunda Metis eski mesajları kendiliğinden silmez.

## Gerçek sağlayıcı — isteğe bağlı

Mevcut API hesabında kullanılabilir bir OpenAI API anahtarın ve Chat Completions destekleyen metin modeli varsa aşağıdaki yerel adımı uygulayabilirsin. Model bu çalışmada seçilmedi; erişim/uyumluluk ve ücret, hesabında seçtiğin modele bağlıdır. Demo için bu adım gerekmez. Yeni servis veya ödeme hesabı otomatik açılmaz.

1. Proje klasöründe PowerShell aç.
2. Aşağıdaki komutu çalıştır:

   ```powershell
   .\scripts\configure-assistant.ps1
   ```

3. İlk soruya hesabındaki **model kimliğini** yaz → Enter.
4. İkinci soruya **API anahtarını terminaldeki gizli girişe** yapıştır → Enter. Anahtarı sohbete, `.env.local` içine, ekran görüntüsüne veya Git'e koyma.
5. API terminalinde **Ctrl+C**, ardından `npm.cmd run dev:api`.
6. **Ayarlar → Asistan → Yanıt kaynağı** alanında **OpenAI** seç. Sunucunun tanımladığı model adını ve günlük sınırları kontrol et.
7. Mesajı yaz, gönder okuna tıkla ve metinleri incele. **Onayla ve gönder** düğmesiyle gönderimi başlat. Mesaj veya ekler değişirse önizleme kapanır.

Kapatmak için `.\scripts\configure-assistant.ps1 -Disable` çalıştırıp API'yi yeniden başlat. Bu işlem sağlayıcıyı devre dışı bırakır; anahtarı sağlayıcı hesabında iptal etmez veya önceki kayıtları silmez.

Anahtar, mevcut `metis-local-api` .NET User Secrets alanına standart girdi üzerinden yazılır; süreç argümanına veya masaüstü paketine girmez. User Secrets Git dışında geliştirme depolamasıdır, şifreli kasa değildir. Kullanım günlüğü `%LOCALAPPDATA%\Metis\api-assistant-usage` altında tutulur. Kurulum betiği bu çalışmada çalıştırılmadı ve mevcut sırlar okunmadı.

## Bağlam sınırı

- Yalnızca seçilen görev, not, proje, aktif hedef veya etkinliğin başlığı ve en fazla 3000 karakter metni gönderilir. Görevde açıklama; not/projede gövde; hedefte açıklama; etkinlikte ayrıntı kullanılır. Tüm bağlı kayıtlar, görev grafiği, takvim oluşumları veya özel alanlar kendiliğinden eklenmez.
- Finans, dosya içerikleri, anahtarlar, oturum verileri ve bildirim geçmişi bağlam seçicisine dahil değildir. Kullanıcının mesaja veya seçili nota kendisinin yazdığı bilgiler yine önizlemede yer alır.
- Geçmiş açılırsa etkin kayıttaki son üç tamamlanmış soru ve yanıt gönderilir. Önceki yanıtlar daha eski paylaşılmış bilgileri içerebilir; önizleme bunu açıkça belirtir.
- Seçili kayıt önizlemeden sonra değişirse gönderim durur. **Yenile** düğmesine bas, metni yeniden incele ve tekrar onayla. Eski onayla yeni içerik gönderilmez.
- Paylaşılan metin kopyaları, hangi bağlamla yanıt alındığının görülebilmesi için sohbetin içinde saklanır. Kaynak kaydı sonradan değiştirmek/silmek eski sohbet kopyasını silmez.
- Sağlayıcı çıktısı metin olarak gösterilir; HTML, komut, bağlantı takibi veya araç eylemi çalıştırılmaz. Sistem istemi bağlamı güvenilmeyen referans veri olarak tanımlar. Sağlayıcının eylem uygulama yetkisi yoktur. Yerel görev/not oluşturma yalnızca aşağıdaki ayrı kullanıcı onayıyla çalışır.

## Kullanım ve tekrar sınırları

Sunucu varsayılan olarak günde **20 istek**, **100.000 ihtiyatlı token payı**, yanıt başına **1200 çıkış tokenı** ile yapılandırılır. Gün UTC 00:00'da yenilenir. Bu sınır aynı günlük klasörünü kullanan API'nin bütün hesapları için ortaktır; bir hesap başka hesabın yanıtına erişemez. Durum ekranındaki sayaçlar ortak toplamdır.

Token payı, gönderilecek UTF-8 veri boyutu + sabit mesaj çerçevesi payı + çıkış üst sınırından hesaplanan ihtiyatlı rezervasyondur; kesin token sayısı veya dolar/TL tutarı değildir. Günlük kullanım payı Asistan ayarlarında gösterilir. Sağlayıcıya gönderim başlamadan önce günlük pay kalıcı olarak ayrılır. Başarısız, iptal edilen veya sonucu belirsiz isteklerde pay geri verilmez. Fiyatlandırma ve fatura sağlayıcıya aittir; bu kontrol parasal fatura garantisi değildir.

Aynı kimlik ve aynı içerikte tamamlanmış isteğin tekrarı, gün içindeki saklanmış yanıtı döndürür; yeni model çağrısı yapmaz. Aynı kimlikte farklı içerik/model reddedilir. Niyet kaydedilmiş fakat sonuç kesinleşmemişse otomatik tekrar yapılmaz. **Aynı isteğin sonucunu kontrol et** ile tamamlanan sonucu alabilirsin; belirsizlik sürüyorsa yeni mesaj göndermek yeni ücretli işlem olabilir. Önceki UTC gününe ait istek yeniden ücretli çağrıya dönüştürülmez; cevap yerelde yoksa yeni bir mesaj oluşturman gerekir.

**Beklemeyi durdur**, istemci beklemesini durdurur; sağlayıcının işi durdurduğunu veya ücret oluşmadığını garanti etmez. Yerel soru/bağlam kaydı gönderimden önce yazılır; bağlantı kesilince kaybolmaz. Oturum değişiminden sonra gelen yanıt eski/yeni hesabın ekranına uygulanmaz. Tamamlanan yerel yanıt ikinci kez farklı metinle değiştirilemez.

Günlük sunucu dosyaları soru/bağlam/anahtar/token yerine istek özeti hash'i, ayrılan pay ve geri oynatma için yanıt metnini tutar. 7 günden eski tarihli dosyalar sonraki erişimde temizlenir. Yerel sohbet ve yedekler bu saklama süresinden bağımsızdır. Günlük klasörünü silmek/taşımak kullanım kayıtlarını sıfırlar; dağıtımda kalıcı ve erişimi kısıtlı depolama zorunludur. Birbirinden bağımsız günlük klasörleri kullanan çoklu sunucuda ortak sınır garantisi yoktur; canlı barındırma/çoklu sunucu düzeni Paket 9 kapsamındadır.

Sağlayıcı adresi sabit HTTPS OpenAI adresidir; istemci URL, model, anahtar, sistem rolü veya araç listesi belirleyemez. Yönlendirmeler kapalı; yanıt boyutu ve bekleme süresi sınırlı. Adaptör [`max_completion_tokens`, `store: false` ve metin mesajları](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) kullanır. `store: false` sağlayıcının tüm saklama politikalarının yerine geçmez. Canlı model uyumluluğu henüz denenmedi.

## Veri ve doğrulama

SQLite 25 otomatik uygulanır; bulut için 0018 SQL gerekir. `assistant_threads`, `assistant_permissions`, `assistant_receipts` hesap ve taşınabilir yedeğe dahildir. Eski şema 23/24 yedekleri boş yeni tablolarla yükseltilir. Sağlayıcı anahtarı ve sunucu kullanım günlüğü masaüstü yedeğine girmez. Yedekten dönüşte mevcut uzlaştırma koruması devam eder.

Odaklı kontroller: native SQLite bağlam/sahiplik, eski önizleme reddi, kalıcı bekleyen istek, idempotent yanıt, arşiv, geçmiş sınırı ve yedek; API kimlik doğrulama/izinli alanlar, hesap ayrımı, ortak kota, kalıcı rezervasyon, tekrar ve belirsiz sonuç; Edge üzerinde demo, seçim/önizleme, izin, kesinti sonrası aynı istek ve arşiv. API ve arayüz sağlayıcı testleri sentetik yanıt kullanır; gerçek anahtar, gerçek finans verisi veya ücretli çağrı yoktur. Kurulum paketi oluşturulmaz.

### İlk bölümün kontrol sonucu

6 Aralık 2026: arayüz üretim derlemesi geçti; yerel depolama sürümü için 6 test, Asistan native depolaması için 2 test, API sözleşme kontrolü ve Edge sohbet senaryosu geçti. Yapılandırma betiğinin PowerShell sözdizimi doğrulandı; betik gerçek anahtarla çalıştırılmadı. Vite tek JavaScript parçasının 500 kB üzerinde olduğunu bildirdi (yaklaşık 580 kB, gzip 159 kB); bu bir derleme hatası değil, sonraki performans çalışmasına kalan paket bölme ihtiyacıdır. EXE/kurulum paketi üretilmedi.

## Yeni bölümün kullanımı

1. Asistan'da bir yanıtın altındaki **Göreve dönüştür** veya **Nota dönüştür** düğmesine bas.
2. **Oluşacak başlık** ve **Oluşacak içerik** alanlarını düzenle. Başlangıç başlığı sorundan, içerik yanıttan gelir; otomatik anlamsal eylem çıkarımı yapılmaz.
3. Önizlemeyi inceleyip onay kutusunu işaretle → **Onayla ve oluştur**. Başlığı/içeriği değiştirmek onayı kaldırır; **Vazgeç** hiçbir kayıt oluşturmaz.
4. Yanıt altında oluşan işlem geçmişini açıp **Oluşturulan kaydı aç** düğmesini kullan. Görev açık, tarihsiz ve projesiz oluşturulur; içerik açıklamasına yazılır. Not aktif oluşturulur. Düzenlemeye ilgili modülde devam edilir.

Bir yanıt her türden en fazla bir kayıt oluşturabilir. İşlem ve kayıt aynı SQLite transaction içinde yazılır. Sabit hedef kimliği ve bağımsız işlem makbuzu, tekrar tıklama/kesinti/diğer cihazdan gelen geçmişin ikinci kayıt üretmesini önler. İçe alınan işlem geçmişi hiçbir eylem çalıştırmaz. Oluşan görev/not ayrı bir çalışma alanı kaydıdır; sohbeti arşivlemek onu silmez. Silinen bir çıktıyı aynı işlem yeniden oluşturmaz. Çakışma veya yedekten dönüş uzlaştırması çözülmeden yeni işlem uygulanmaz. Mevcut kayıt düzenleme/silme, finans işlemi, komut çalıştırma ve toplu eylem bu dar izinli eylem kümesine dahil değildir.

## Supabase'de yapılacak tek yeni adım

1. [0018_assistant.sql](../services/api/Database/Migrations/0018_assistant.sql) dosyasını açıp **tamamını** kopyala.
2. Supabase'de bu projenin **SQL Editor** bölümüne gir → **New query** → yapıştır → **Run**. İçinde değiştirilecek parola veya yer tutucu yok. Önceki 0017 uygulanmış olmalı; dosyayı bir kez çalıştır.
3. API terminalinde **Ctrl+C** → `npm.cmd run dev:api`. Masaüstünü yeniden aç: `npm.cmd run desktop`.
4. **Ayarlar → Asistan → Sohbet geçmişi** altında **Eşitlemeye aç** düğmesine tıkla. Kapsamı okuyup onayla. İzin yalnızca etkin kayıt için geçerlidir. Yeni kayıtlar varsayılan olarak cihazda kalır.
5. Eşitleme durumunu **Ayarlar → Veri ve yedekler** bölümünde görebilirsin.

Yeni ve eski yerel sohbetler varsayılan olarak paylaşılmaz. İzin yalnızca seçilen sohbetin mevcut/sonraki mesajlarını, bağlam kopyalarını ve işlem geçmişini kapsar. OpenAI'ye gönderim izninden ayrıdır; bulut izni model çağrısı yapmaz. Oluşan görev/not, sohbet izninden bağımsız olarak mevcut çalışma alanı eşitleme ayarına tabidir.

Buluttan alınan sohbet kendi hesabında eşitlemeye açık gelir; yeni görev/not çalıştırılmaz. Çıktı kaydı sohbetten sonra ayrı sırada gelirse kaydı açmak için o modülün eşitlemesinin bitmesini bekle. Bu sürümde sohbet bazlı izni geri alma/buluttaki kopyayı silme yoktur; otomatik gönderimi **Veri ve eşitleme** ekranından kapatabilir, özel yeni mesajlar için paylaşılmamış yeni bir sohbet açabilirsin. Arşivleme bulut kopyasını silmez veya eşitlemeyi durdurmaz.

İki cihaz aynı konuşmayı değiştirirse tüm konuşma için açık çakışma oluşur; mesajlar veya onay kayıtları sessizce harmanlanmaz. Karşılaştırmada sorular, yanıtlar, paylaşılan bağlam/geçmiş ve işlem bilgileri okunabilir. Seçim öncesi güvenlik yedeği alınır. Açık ekran yerel taslağını korur; bulut değişiminden sonra **Sohbeti yenile** ile son sürümü yükle. Bu sürümde kalıcı sohbet silme yerine arşivleme kullanılır.

## İkinci bölüm doğrulaması

- 3 native Asistan senaryosu: onay/CAS reddi, atomik görev/not oluşturma ve tekrar makbuzu; izinsiz sohbetin gönderim listesinde olmaması; iki ayrı yerel veri alanında aktarım, eylemsiz içe alma, çakışma çözümü ve yedek korunması.
- ASP.NET sözleşmesi: sohbet alanları, izinli geçmiş rolleri ve eylemler; mevcut sağlayıcı/kota kontrolleri. Canlı sağlayıcıya çağrı yapılmadı.
- PGlite üzerinde 0001–0018 migration zinciri, yazma/tekrar/sürüm çakışması, arşiv, değişiklik akışı ve hesap izolasyonu geçti. Bu, kullanıcının Supabase kurulumunun doğrulandığı anlamına gelmez.
- Edge senaryosu: düzenlenebilir görev önizlemesi, onay sıfırlama, işlem geçmişi ve paylaşım onayı geçti. UI/API sağlayıcı yanıtları sentetikti.

Arayüz üretim derlemesi, yerel depolama sürümünün 6 testi ve SQLite 25 ilk açılış/migration kontrolü geçti. Derleyicinin yaklaşık 586 kB JavaScript parçası uyarısı devam ediyor (gzip 160 kB); paket bölme/performans düzenlemesi sonraki arayüz çalışmasına kalıyor. Büyük sohbetlerde değişiklik sayfası kayıt sayısının yanında serileştirilmiş bayt bütçesiyle de sınırlandırılır; bir sonraki sayfa tüketilmeyen kayıttan devam eder.

EXE veya kurulum paketi üretilmedi. Canlı sağlayıcı ve son iki fiziksel cihaz kabulü yapılmadı. Sıradaki onaylı geliştirme paketi: Paket 8 (Genel Bakış, ortak arama/komut paleti, hızlı ekleme, analiz ve ayarlar).
