# Paket 7 — Asistan

6 Aralık 2026 · v0.59.0 · SQLite 24 · ilk bölüm (1/2).

Bu bölüm: sohbet ekranı, başlık/arşiv, kalıcı yerel geçmiş ve yedek, seçerek bağlam paylaşma, gönderim önizlemesi, isteğe bağlı geçmiş, yerel demo, API üzerinden OpenAI adaptörü, günlük kullanım sınırı ve belirsiz isteklerde tekrar koruması. Canlı bir sağlayıcı bağlanmadı, ücretli çağrı yapılmadı. Demo ve test yanıtları gerçek model sonucu değildir.

İkinci bölüm: önerilerin açık onayla görev/not gibi sınırlı işlemlere dönüşmesi, işlem doğrulaması/geçmişi, sohbetlerin merkezi eşitleme ve çakışma desteği. Bu iki bölüm tamamlanmadan Paket 7 bütünü bitmiş sayılmaz. Paket 8'e geçilmedi.

## Hemen kullan

1. Metis'i yeniden başlat: `npm.cmd run desktop`.
2. **Asistan → Yeni sohbet**. Başlığı yazıp **Başlığı kaydet**.
3. **Yerel demo** seçili kalsın. Mesajını yaz → **Demo yanıtını oluştur**.
4. **Paylaşılacak bağlamı seç** bölümünde türü seçip kayıt ara, istediğini ekle. En fazla 5 kayıt seçilir. **Gönderim önizlemesi** gerçek gönderilecek metin kopyalarını gösterir.
5. İstersen **Bu sohbetin son 3 tamamlanmış mesajlaşmasını da paylaş** seçeneğini aç. Varsayılan kapalıdır; başka sohbetler veya tüm geçmiş gönderilmez.

Demo yalnızca akışı gösteren yerel bir şablondur; sorunu anlayan bir yapay zekâ modeli değildir. Demo yanıtında bu açıkça yazılır. API kapalıyken mevcut geçerli oturumla demo çalışır; mevcut uygulama oturum politikası değişmez.

Sohbetleri tekrar açabilir, başlıklarını değiştirebilir, arşive alıp geri getirebilir, yanıtı kopyalayabilirsin. Arşiv silmez; arşivde yeni mesaj gönderilmez. Bu bölümde kalıcı silme ve dışa aktarım düğmesi yoktur. Hesap başına 200 sohbet, sohbet başına 50 mesajlaşma, tek sohbet için 1 MiB sınırı vardır. Uzun sohbet için yenisini aç.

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
6. Asistan ekranında **Yanıt kaynağı → OpenAI**, ardından **Sağlayıcı durumunu yenile**.
7. Mesajı ve önizlemeyi kontrol et; **OpenAI sağlayıcısına göndermeyi onaylıyorum** kutusunu işaretle → **Gönder**. Her yeni mesaj veya bağlam değişikliği onayı sıfırlar.

Kapatmak için `.\scripts\configure-assistant.ps1 -Disable` çalıştırıp API'yi yeniden başlat. Bu işlem sağlayıcıyı devre dışı bırakır; anahtarı sağlayıcı hesabında iptal etmez veya önceki kayıtları silmez.

Anahtar, mevcut `metis-local-api` .NET User Secrets alanına standart girdi üzerinden yazılır; süreç argümanına veya masaüstü paketine girmez. User Secrets Git dışında geliştirme depolamasıdır, şifreli kasa değildir. Kullanım günlüğü `%LOCALAPPDATA%\Metis\api-assistant-usage` altında tutulur. Kurulum betiği bu çalışmada çalıştırılmadı ve mevcut sırlar okunmadı.

## Bağlam sınırı

- Yalnızca seçilen görev, not, proje, aktif hedef veya etkinliğin başlığı ve en fazla 3000 karakter metni gönderilir. Görevde açıklama; not/projede gövde; hedefte açıklama; etkinlikte ayrıntı kullanılır. Tüm bağlı kayıtlar, görev grafiği, takvim oluşumları veya özel alanlar kendiliğinden eklenmez.
- Finans, dosya içerikleri, anahtarlar, oturum verileri ve bildirim geçmişi bağlam seçicisine dahil değildir. Kullanıcının mesaja veya seçili nota kendisinin yazdığı bilgiler yine önizlemede yer alır.
- Geçmiş açılırsa yalnızca bu sohbetin son 3 tamamlanmış soru/yanıt çifti gönderilir. Önceki yanıtlar daha eski paylaşılmış bilgileri içerebilir; önizleme bunu açıkça belirtir.
- Seçili kayıt önizlemeden sonra değişirse gönderim durur. **Bağlamı yenile**, metni yeniden incele ve tekrar onayla. Eski onayla yeni içerik gönderilmez.
- Paylaşılan metin kopyaları, hangi bağlamla yanıt alındığının görülebilmesi için sohbetin içinde saklanır. Kaynak kaydı sonradan değiştirmek/silmek eski sohbet kopyasını silmez.
- Sağlayıcı çıktısı metin olarak gösterilir; HTML, komut, bağlantı takibi veya araç eylemi çalıştırılmaz. Sistem istemi bağlamı güvenilmeyen referans veri olarak tanımlar. Eylem uygulama yetkisi bu bölümde yoktur.

## Kullanım ve tekrar sınırları

Sunucu varsayılan olarak günde **20 istek**, **100.000 ihtiyatlı token payı**, yanıt başına **1200 çıkış tokenı** ile yapılandırılır. Gün UTC 00:00'da yenilenir. Bu sınır aynı günlük klasörünü kullanan API'nin bütün hesapları için ortaktır; bir hesap başka hesabın yanıtına erişemez. Durum ekranındaki sayaçlar ortak toplamdır.

Token payı, gönderilecek UTF-8 veri boyutu + sabit mesaj çerçevesi payı + çıkış üst sınırından hesaplanan ihtiyatlı rezervasyondur; kesin token sayısı veya dolar/TL tutarı değildir. Gerçek giriş/çıkış kullanımı başarılı yanıtın altında ayrıca gösterilir. Sağlayıcıya gönderim başlamadan önce günlük pay kalıcı olarak ayrılır. Başarısız, iptal edilen veya sonucu belirsiz isteklerde pay geri verilmez. Fiyatlandırma ve fatura sağlayıcıya aittir; bu kontrol parasal fatura garantisi değildir.

Aynı kimlik ve aynı içerikte tamamlanmış isteğin tekrarı, gün içindeki saklanmış yanıtı döndürür; yeni model çağrısı yapmaz. Aynı kimlikte farklı içerik/model reddedilir. Niyet kaydedilmiş fakat sonuç kesinleşmemişse otomatik tekrar yapılmaz. **Aynı isteğin sonucunu kontrol et** ile tamamlanan sonucu alabilirsin; belirsizlik sürüyorsa yeni mesaj göndermek yeni ücretli işlem olabilir. Önceki UTC gününe ait istek yeniden ücretli çağrıya dönüştürülmez; cevap yerelde yoksa yeni bir mesaj oluşturman gerekir.

**Beklemeyi durdur**, istemci beklemesini durdurur; sağlayıcının işi durdurduğunu veya ücret oluşmadığını garanti etmez. Yerel soru/bağlam kaydı gönderimden önce yazılır; bağlantı kesilince kaybolmaz. Oturum değişiminden sonra gelen yanıt eski/yeni hesabın ekranına uygulanmaz. Tamamlanan yerel yanıt ikinci kez farklı metinle değiştirilemez.

Günlük sunucu dosyaları soru/bağlam/anahtar/token yerine istek özeti hash'i, ayrılan pay ve geri oynatma için yanıt metnini tutar. 7 günden eski tarihli dosyalar sonraki erişimde temizlenir. Yerel sohbet ve yedekler bu saklama süresinden bağımsızdır. Günlük klasörünü silmek/taşımak kullanım kayıtlarını sıfırlar; dağıtımda kalıcı ve erişimi kısıtlı depolama zorunludur. Birbirinden bağımsız günlük klasörleri kullanan çoklu sunucuda ortak sınır garantisi yoktur; canlı barındırma/çoklu sunucu düzeni Paket 9 kapsamındadır.

Sağlayıcı adresi sabit HTTPS OpenAI adresidir; istemci URL, model, anahtar, sistem rolü veya araç listesi belirleyemez. Yönlendirmeler kapalı; yanıt boyutu ve bekleme süresi sınırlı. Adaptör [`max_completion_tokens`, `store: false` ve metin mesajları](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) kullanır. `store: false` sağlayıcının tüm saklama politikalarının yerine geçmez. Canlı model uyumluluğu henüz denenmedi.

## Veri ve doğrulama

SQLite 24 otomatik uygulanır; yeni Supabase SQL yoktur. `assistant_threads` hesap ve taşınabilir yedeğe dahildir. Eski şema 23 yedekleri boş sohbet tablosuyla yükseltilir. Sağlayıcı anahtarı ve sunucu kullanım günlüğü masaüstü yedeğine girmez. Sohbetler bu bölümde merkezi eşitlemeye dahil değildir.

Odaklı kontroller: native SQLite bağlam/sahiplik, eski önizleme reddi, kalıcı bekleyen istek, idempotent yanıt, arşiv, geçmiş sınırı ve yedek; API kimlik doğrulama/izinli alanlar, hesap ayrımı, ortak kota, kalıcı rezervasyon, tekrar ve belirsiz sonuç; Edge üzerinde demo, seçim/önizleme, izin, kesinti sonrası aynı istek ve arşiv. API ve arayüz sağlayıcı testleri sentetik yanıt kullanır; gerçek anahtar, gerçek finans verisi veya ücretli çağrı yoktur. Kurulum paketi oluşturulmaz.

### Bu bölümün kontrol sonucu

6 Aralık 2026: arayüz üretim derlemesi geçti; yerel depolama sürümü için 6 test, Asistan native depolaması için 2 test, API sözleşme kontrolü ve Edge sohbet senaryosu geçti. Yapılandırma betiğinin PowerShell sözdizimi doğrulandı; betik gerçek anahtarla çalıştırılmadı. Vite tek JavaScript parçasının 500 kB üzerinde olduğunu bildirdi (yaklaşık 580 kB, gzip 159 kB); bu bir derleme hatası değil, sonraki performans çalışmasına kalan paket bölme ihtiyacıdır. EXE/kurulum paketi üretilmedi.
