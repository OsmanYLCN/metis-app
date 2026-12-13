# Metis

Windows masaüstü v0.66.0 · SQLite şema 26 · **Paket 8 hazır. Genel bakış bölümlerini düzenleyebilir, üst çubukta arayabilir, Ctrl+K ile ayrıntılı aramayı açabilir ve Ctrl+Shift+A ile hızlı kayıt oluşturabilirsin.**

Paket 1’in iki fiziksel cihaz kabulü, kullanıcı kararıyla son kurulum sürümüne ertelendi. Paket 2 kullanım ve sınırları: [Görev/proje rehberi](docs/package-2.md).

Tauri 2 + React + TypeScript + Vite masaüstü; ASP.NET Core 10 API; yerel SQLite ve merkezi PostgreSQL/Supabase. Android ve web henüz uygulanmadı.

**Takip** altında Alışkanlıklar ve Rutinler için haftadan bir gün seçebilirsin. Sayaca tıklayarak miktar gir veya onay düğmesiyle günlük hedefi tamamla. **30 gün** görünümündeki bir tarihe tıklayarak o günün kayıtlarını açabilirsin. İstatistikler son 7 veya 30 gündeki programlı günleri gösterir. Tekrarlayan görevler ayrı sekmededir ve otomatik oluşturma isteğe bağlıdır.

Sol menüde Genel bakış, Takvim, Görevler, Notlar, Takip, Finans, Dosyalar ve Ayarlar bulunur. Projeler ve pano Görevler altında, alışkanlıklar, hedefler ve rutinler Takip altında yer alır. İstatistikleri ilgili bölümden, finans raporlarını **Finans → Raporlar** sekmesinden açabilirsin.

**Görevler → Görevlerim** altında Liste, Ajanda ve Tablo arasında geçebilirsin. Son görünüm cihazda hatırlanır. Arama ve filtreler görünüm değiştirirken korunur. **Filtre** ile durumu, projeyi, tarihi ve önceliği birlikte seçebilirsin. Ajanda günleri sırayla gösterir. Günün yanındaki **+** o tarihe görev ekler. Tabloda son tarih, öncelik veya eklenme başlığına tıklayarak sıralayabilirsin. Görev başlığı ayrıntıları açar. Arşiv ve çöp kutusu **Pano → Filtre → Alan** altında.

Yeni sürüm için proje kökünde `npm run release:version -- X.Y.Z` çalıştır. Sağ alttaki `Pre` etiketi Tauri sürümünü kullanır. Masaüstü derlemesi başlamadan önce npm, Tauri ve Cargo sürümleri karşılaştırılır.

Kayıtta verdiğin adı ve soyadı **Ayarlar → Hesap** bölümünden değiştirebilirsin. Daha önce kayıt olduysan adını buradan ekleyebilirsin.

Genel bakışta **Görev durumu** tüm görevlerin tamamlanma oranını gösterir. **Bu hafta** grafiği görevleri son tarihine göre pazartesiden pazara gruplar. Takvim şeridinde bugünden itibaren yedi günü görebilir, bir güne tıklayarak o tarihi açabilirsin. **İlerleme** bölümündeki sayılar tamamlanan hedef ve proje sayısını toplam sayıya göre gösterir.

**Bölümleri düzenle** ile grafikleri, notları, dosyaları ve diğer önizlemeleri gösterip gizleyebilir, sıralarını değiştirebilirsin. Aylık finans özeti başlangıçta gizlidir. Kişisel karşılamayı ve boş listelerin görünürlüğünü de ayarlayabilirsin.

Üst çubuktaki zil bildirimleri, yıldız simgesi asistanı açar. Esc ile sayfana dönebilirsin. Kuralları **Ayarlar → Otomasyonlar** altında yönetebilirsin. Dosya favorileri ve son kullanılan 100 dosyanın listesi bu cihazda hesaba özel tutulur ve eşitlenmez.

Sol menüyü üst çubuktaki düğmeyle veya **Ctrl+B** ile daraltabilirsin. **Ayarlar → Sol menü** altında sık kullandığın sayfaları seçip sıralayabilirsin. Gizlediğin bölümleri aramadan veya aynı ayar sayfasından açabilirsin. Hesaptan çıkmak için **Ayarlar → Hesap** bölümünü aç. **Ayarlar → Veri ve yedekler** içinden yedekleri, dışa aktarmayı ve çakışmaları yönetebilirsin.

Metis açıkken bağlantı varsa desteklenen kayıtlar ve silmeler otomatik eşitlenir. Önceden bekleyen yerel değişiklikler de buna dahildir. Çevrimdışıyken değişiklikler cihazda kalır. [Oturum, kapsam ve kurtarma](docs/automatic-sync-recovery.md).

**Notlar** bölümünde **Yeni not** ile boş bir sayfa açabilir, yanındaki oktan şablon seçebilirsin. Satır başında `/` yazıp komut ara. Ok tuşlarıyla seç ve Enter ile ekle. **Özellikler** altında koleksiyon, etiket ve not durumu bulunur.

İlk kaydı **Ctrl+S** ile yap. Aktif notlarda özellikler kapalıyken değişiklikler yazmaya ara verdiğinde otomatik kaydedilir. Durum değişikliği ve geçmişten aldığın sürüm için **Kaydet** düğmesini kullan.

## Güncel gerçek kapsam

| Alan | Yerel çalışma | Merkezi veri |
| --- | --- | --- |
| Görevler | Oluşturma/düzenleme/tamamlama, proje/tarih/öncelik, pano, alt görev, bağımlılık, etiket, özel alan, arşiv/çöp kutusu ve yerel değişiklik geçmişi | Create/rename/complete/delete gönderimi ve kalıcı işlem kuyruğu var. Sunucuda değişiklik okuma ve masaüstünde ayrı bulut önbelleği/karşılaştırma var; onaylı yerel uygulama var. Proje/tarih/öncelik merkezi modelde; masaüstü plan gönderimi ortak revision zincirine bağlı; bağlantı kurulduğunda eşitleme otomatik. |
| Notlar, projeler | Notlarda koleksiyon/etiket, yan yana Markdown editörü, şablon, arşiv/çöp kutusu, 50 yerel sürüm ve Markdown içe/dışa aktarma; projelerde portföy, görev ilerlemesi, kilometre taşları, özel alan/etiket/ilişkiler, arşiv/çöp kutusu | Merkezi yazma API’si ve değişiklik günlüğü hazır; bulut önbelleği/karşılaştırma var; onaylı yerel uygulama var; otomatik create/update/delete gönderimi ve kesin reddi kaldırma var |
| Takvim, hedefler | Tekrarlar, saat dilimi, tek tarih istisnaları, zaman blokları; görev/proje kaynaklı hedef yüzdesi | Merkezi yazma ve değişiklik akışı hazır; bulut önbelleği/karşılaştırma var; onaylı yerel uygulama var; otomatik create/update/delete gönderimi ve kesin reddi kaldırma var |
| Alışkanlıklar, rutinler | Günlük sayaç/adım işaretleme, geçmiş ve seri; tekrar programı, hedef bağlantısı, elle veya uygulama açıkken isteğe bağlı görev üretimi | Plan ve gün/adım bazlı eşitleme, çakışma çözümü ve yedek desteği; 0012 kurulumu gerekli |
| Finans, bütçeler | TRY nakit/banka/kredi kartı hesapları, gelir/gider, transfer, taksit planı, hesaplanan ekstre, kısmi/tam ödeme, düzeltme geçmişi, bütçe ve aylık analiz | Hesap/transfer için 0013, kart/taksit için 0014 gerekli; merkezi doğrulama, eşitleme, çakışma ve yedek desteği var |
| Bildirimler | Uygulama içi hatırlatmalar, erteleme/filtre, Windows bildirimi, sessiz saatler, sistem tepsisi ve yerel arka plan | Tercihler ve teslim kayıtları cihaz bazlı; tam kapalı/uyku halinde çalışma yok |
| Genel Bakış, analiz, arama ve ayarlar | 10 bölüm, 11 kayıt türünde arama, komutlar, hızlı ekleme ve dönem analizi | Görünüm tercihleri bu cihazda tutulur. Yeni kayıtlar kendi modüllerinin eşitleme kurallarını izler. |
| Ayarlar → Veri ve yedekler | Hesap bazlı yerel yedekler ve tüm cihazı kapsayan parolalı taşınabilir yedek; iki gönderim günlüğüyle güvenli kurtarma | Otomatik alma/gönderme, ortak snapshot ile birleştirme, görünür çakışma çözümü ve geri yükleme sonrası uzlaştırma |
| Dosyalar | Liste ve simgeler, klasörler, tür ve boyut filtreleri, yerel görsel ve metin önizleme, not ekleri, içe/dışa aktarma, çöp kutusu, 20 MiB dosya sınırı | Metadata eşitlemesi/yedek, özel API üzerinden parça aktarımı ve sürdürme; 0016 gerekli. R2 henüz bağlanmadı; yerel demo ayrı seçenek |
| Otomasyonlar | Gün/saat/proje koşulları, görev tarihi tetikleyicisi, görev/not/bildirim, önizleme ve geçmiş | Kural eşitlemesi için 0017; yerel işlem motoru, opt-in çalışma ve yedek. Uygulama kapalıyken çalışmaz |
| Asistan | Hesaba özel tek sohbet akışı, seçilen kayıt ve geçmiş önizlemesi, açıkça etiketli demo, yerel yedek | İsteğe bağlı OpenAI adaptörü API tarafında; günlük ortak kullanım rezervasyonu ve tekrar makbuzu. Canlı bağlantı kapalı; onaylı görev/not oluşturma ve 0018 ile sohbet bazlı izinli eşitleme/çakışma desteği hazır |

Gerçek Supabase oturumu ve görev reader/writer bağlantısı önceki çalışmalarda kullanıcı tarafından doğrulandı. 25 Kasım 2026’da canlı Supabase TLS/rol/kurulum ve 0001–0009 hazırlığı yalnızca metadata okuyarak tekrar doğrulandı; canlı hesap üzerinde yazma testi yapılmadı. Health yalnızca API sürecinin canlılığını gösterir. UI testlerinin bazıları mock sağlayıcı/IPC kullanır; native SQLite ve DPAPI testleri gerçek Windows bileşenleriyle sentetik geçici veride çalışır.

## Paket 8 · Kişisel çalışma alanı

[Ayarlar, kısayollar ve analiz rehberi](docs/package-8.md). Bu paket için yeni SQL veya servis kurulumu gerekmiyor. Önceki paketlerin bulut kurulum gereksinimleri geçerli.

## Paket 7: Asistan — 2/2

[Kullanım, sağlayıcı kurulumu ve sınırlar](docs/package-7.md). Üst çubuktan **Asistan** simgesini açıp mesajını yaz. Enter ile gönder, Shift+Enter ile yeni satıra geç. **Ayarlar → Asistan** içinden yanıt kaynağını, geçmişi ve paylaşımı yönetebilirsin. Varsayılan seçenek yerel demodur. Demo bir model kullanmaz, ücretli çağrı yapmaz. Gerçek sağlayıcı varsayılan kapalıdır; API anahtarı yalnızca sunucudaki geliştirme ayarına girilir. Sohbet eşitlemesi için 0018 SQL uygulanır. Yanıt altından görev/not taslağı açıp içeriği düzenleyerek açık onayla oluşturabilirsin. Sohbetler ayrıca izin vermedikçe yerel kalır; onaylı işlem kayıtları ve eşitleme izinleri yedeklere dahildir.

## Paket 6: otomasyonlar ve Windows bildirimleri — 2/2

[0017 SQL kurulumu, kullanım ve sınırlar](docs/package-6.md). Yeni kurallar ve bu cihazda otomatik çalışma varsayılan kapalıdır. Önizleme veri oluşturmaz; aynı tetikleyicinin sonucu ve geçmişi birlikte saklanır. Kural tanımları eşitlenir, çalışma izni/geçmiş/bildirimler cihaz bazındadır. Windows bildirimleri ve sistem tepsisi Bildirimler ekranından ayrıca açılır. Bu ikinci bölüm yeni Supabase SQL gerektirmez; 0017 daha önce uygulanmadıysa kural eşitlemesi için gereklidir.

## Paket 5: notlar ve dosyalar — geliştirme tamamlandı

[0015–0016 kurulumu, kullanım ve doğrulamalar](docs/package-5.md). [Dosyaları kullanma ve isteğe bağlı R2 kurulumu](docs/file-storage.md). Not koleksiyonları/etiketleri, Markdown, yerel sürüm geçmişi; dosya kütüphanesi, klasörler, not ekleri ve kesilen aktarımı sürdürme hazır. Dosya içeriği metadata eşitlemesinden ayrı, elle yüklenir/indirilir. R2 varsayılan kapalı; ücretsiz yerel demo yalnızca Development ortamında. Canlı R2 ve iki cihaz kabulü henüz yapılmadı. Yedek boyut sınırları dosya rehberinde açıklanmıştır.

## Takvim · Pre 0.65.0

- Ay, hafta, gün ve ajanda görünümleri aynı seçili tarihi kullanır. Tarih başlığına tıklayarak istediğin güne git. “Bugün” seçili saat dilimindeki günü açar.
- Ay kutusundaki artı işaretiyle veya hafta ve gün çizelgesinde boş bir yarım saate tıklayarak etkinlik oluştur. Çizelgede yön tuşlarıyla saat seçip Enter ile de açabilirsin. Saatli bir etkinlikte 15, 30, 60 veya 90 dakikalık süre seçebilirsin.
- Gün planından görevleri tamamlayabilir veya yeniden açabilirsin. Büyüteç görünen tarih aralığında başlıkları ve etkinlik notlarını arar. Filtrelerden tür, proje, tamamlanma durumu ve saat dilimini seç.
- Tekrarlayan etkinliğin ana formu tüm seriyi değiştirir. “Yalnızca” bölümünde bir tarihi taşıyabilir veya atlayabilirsin. Özel tarihlerden bu değişikliği geri alabilirsin.

## Finans planı · Pre 0.64.2

**Finans → Özet** ekranında ayı ve yılı ayrı seçebilirsin. Oklar yıl sınırlarını da geçer. “Bu ay” bugüne döner. Grafik seçilen ayla biten son 12 ayı gösterir. “36 aylık tahmin” seçilen aydan ileriye bakar. 36 aylık tabloda “Geçmişe bak” aynı ayla biten üç yılı açar.

**Plan ayarları** içindeki devir ayı, banka açılış tutarının uygulanacağı aydır. Otomatik devirde önceki ayın kapanışı kullanılır. Elle girilen tutar o ayın banka açılışının yerine geçer. Daha eski hareketleri incelemek veya eklemek için devir ayını değiştirmek gerekmez.

- **Maaşlar** bölümünde net tutarı yalnızca değiştiği ay gir. Boş ay önceki tutarı devralır, sıfır maaşı durdurur. “Maaş” kategorisinde bir gelir kaydedildiğinde o ayın tahmininde bu kayıt kullanılır.
- **Borçlar → Borç ekle** bölümünde borcun başladığı tarihi ve o tarihteki tutarı gir. Önceden kaydedilen tarihsiz borçlar ilk planın devir ayının ilk gününden başlar. Hesaplar bölümündeki kartlar zaten dahildir. Faiz ay başındaki pozitif tutar üzerinden hesaplanır ve ay sonunda eklenir. Ay içinde başlayan bir borca ilk kısmi ay için faiz eklenmez.
- **Kredi → Taksit planı ekle** ile ilk taksit tarihini, tutarı ve sayıyı seçebilirsin. Geçmiş taksitler de tahmini borçtan ve banka bakiyesinden düşülür. Bu işlem hesaba ödeme kaydı yazmaz. Ödenmemiş bir taksiti “İşlemler → Planlananlar” altında ilgili ay için atla. Taksit planını borcun altındaki tarih ve tutara tıklayarak düzenleyebilirsin.
- **İşlemler → Planlananlar** ile gelir, sabit gider, günlük harcama veya borç ödemesi tanımla. Tek sefer, belirli sayıda ay veya her ay seçenekleri var. Maaş dışındaki bir planı hesap hareketi olarak da kaydettiğinde o ayı atla.
- **Özet** bölümündeki eğriden bir ay seçerek banka, borç, net durum ve günlük harcamayı incele. “Yalnızca kayıtlar” görünümü tahminleri dışarıda bırakır. Günlük limit, aylık gelirden banka giderleri ve borç ödemeleri çıkarıldıktan sonra kalan pozitif tutarın bugünü de kapsayan kalan günlere bölünmesiyle hesaplanır.
- Kart alışverişi borcu hemen artırır. Ödeme tahmini açıkken önceki ayın kart harcamaları ve o aya düşen taksitlerden bu ay girilmiş kart ödemeleri düşülür. Tahminler banka işlemi başlatmaz. Gerçek ekstrenin, bordronun ve asgari ödeme hesabının yerini tutmaz.

Planlar bu cihazda hesaba özel saklanır ve yerel yedeğe dahildir. Mevcut işlemlerin eşitlemesi korunur. Planlar buluta gönderilmez. SQLite geçişi 26 otomatik uygulanır, bu güncelleme için sunucuda SQL çalıştırılmaz.

## Paket 4: finans — geliştirme tamamlandı

[0013–0014 SQL kurulumu, kullanım ve sınırlar](docs/package-4.md). Kullanıcı 1 Aralık 2026'da 0013–0014 kurulumunu tamamladığını bildirdi. Eski finans kayıtları kimlikleriyle korunur. Kart ödemeleri transferdir; tekrar gider yazılmaz. Taksitler aylık raporlara kendi tarihlerinde girer, toplam alışveriş kart limitini baştan kullanır. Ekstre kullanıcı kayıtlarından hesaplanır; bankadan veri alınmaz. Ekstreye gerçek faiz veya asgari ödeme eklenmez. [Kabul edilen tüm paketler](docs/delivery-plan.md).

## Paket 3: planlama — tamamlandı

[0011–0012 SQL kurulumu, kullanım ve sınırlar](docs/package-3.md). Takvim ve hedef planlamasına alışkanlık/rutin takibi, tekrarlayan görev üretimi, hedef katkıları, Genel Bakış/takvim özetleri ve yedek/eşitleme desteği eklendi. Kullanıcı 0012 kurulumunu tamamladığını bildirdi; iki fiziksel cihaz kabulü ertelenmiş durumda.

## Paket 2: görev ve proje yönetimi

[0010 SQL kurulumu, kullanım, doğrulamalar ve sınırlar](docs/package-2.md). Gelişmiş ayrıntılar mevcut görev/proje kaydının bulut sürümünü paylaşır; yerel ve taşınabilir yedeklere dahildir. Paket 2 tamamlandı; sonraki çalışmanın durumu yukarıdadır.

## Paket 1: veri koruma ve eşitleme

İş sırası, tamamlananlar ve kabul ölçütleri: [Paket 1 takip belgesi](docs/package-1.md).
Yeni sunucu değişiklik akışı ve tek SQL kurulum adımı: [0006 kurulumu](docs/change-feed.md).
Proje/not sunucu kurulumu: [0007 kurulumu](docs/central-workspace.md).
Hedef/takvim/finans/bütçe sunucu kurulumu: [0008 kurulumu](docs/central-domains.md).
Görev planı ve proje bağlantısı: [0009 kurulumu](docs/central-task-planning.md).
Masaüstünde bulut kayıtlarını indirme ve inceleme: [Bulut karşılaştırması](docs/cloud-inbox.md).
[Eski elle gönderim akışının teknik geçmişi](docs/manual-cloud-upload.md).
Otomatik gönderim, görev planı ve geri yükleme sonrası uzlaştırma: [Kullanım rehberi](docs/automatic-sync-recovery.md).
Güvenli gelen birleştirme ve iki izole istemci doğrulaması: [Kullanım ve kapsam](docs/incoming-merge.md).
Geri yüklemenin kapsamı ve kullanımı: [Yerel yedekleme](docs/local-recovery.md).

İki yedek türü vardır: `.metisbackup` aynı Windows profiline bağlı hesap yedeğidir; `.metisportable` parola ile korunan ve tüm yerel hesaplarla iki gönderim günlüğünü taşıyan cihaz yedeğidir. Canlı SQLite dosyası şifreli değildir. Oturum tokenları ve API/veritabanı parolaları yedeklere girmez. Taşınabilir geri yükleme tüm yerel veri alanını değiştirir ve eski dosyaları korur; bulutu eski hale döndürmez. [Taşınabilir kurtarma](docs/portable-recovery.md), [Paket 1 kabul kaydı](docs/package-1-acceptance.md).

## Yerel geliştirme (Windows / PowerShell)

Önkoşullar: Node.js 22.12+ (bu çalışmada 24.16.0), .NET SDK 10.0.300+ (`global.json`, 10.0.x feature roll-forward). Native masaüstü için ayrıca Rust MSVC, Visual Studio C++ masaüstü araçları / Windows SDK ve Edge WebView2 gerekir. [Tauri'nin resmi Windows kurulum rehberi](https://v2.tauri.app/start/prerequisites/) bu araçları açıklar.

Repo kökünde:

```powershell
npm.cmd ci
dotnet restore PersonalOS.slnx --locked-mode
npm.cmd run build:api
```

Windows’ta Metis.exe açıldığında yerel API görünür terminal olmadan otomatik başlar. Bu sürüm için .NET 10 ASP.NET Core Runtime gerekir. API, aynı Windows kullanıcısının mevcut Metis ayarlarını okur. Sistem tepsisine küçültünce çalışmaya devam eder. **Metis’ten tamamen çık** ile uygulamanın başlattığı API de kapanır.

Geliştirme sırasında masaüstünü ve API’yi birlikte başlatmak için aşağıdaki komutu kullanabilirsin.

```powershell
npm.cmd run desktop
```

Rust kurulumu henüz hazır değilse aynı React kabuğunun tarayıcı önizlemesi:

```powershell
npm.cmd run dev
# http://127.0.0.1:1420
```

Tarayıcı önizlemesinde veya bağımsız API geliştirmesinde `npm.cmd run dev:api` ayrı çalıştırılabilir. Metis, 127.0.0.1 üzerindeki 5080 portu kullanımdayken ikinci bir süreç başlatmaz. Elle başlatılan servisi kapatmak için kendi terminalinde `Ctrl+C` kullan.

Rust araçları proje kökündeki `work/rust` dizininde bulunuyorsa, aynı PowerShell oturumunda önce:

```powershell
. ./scripts/use-workspace-rust.ps1
npm.cmd run desktop
```

Bu yardımcı proje kökündeki `work/rust` araçlarını kullanır; sistem PATH'ini kalıcı değiştirmez.

Giriş için `apps/desktop/.env.example` dosyasını `.env.local` olarak kopyalayıp yalnızca public Project URL ve `sb_publishable_` değerini yaz. `dev:api` açık bir Identity ortam override'ı yoksa aynı adresten issuer türetir; `desktop`/`build:desktop` yalnızca seçilen proje host'unu Tauri CSP'ye ekler. Parola/secret key dosyaya veya sohbete yazılmaz. Ayrıntılı adımlar [bağlantı rehberinde](docs/supabase-local-setup.md).


## Doğrulama ve dağıtım

- Arayüz: npm.cmd run build
- İlgili arayüz testleri: npm.cmd test -- <test yolu>
- Native depolama: yerel Rust araçlarıyla cargo test --offline --manifest-path apps/desktop/src-tauri/Cargo.toml
- API değişince: npm.cmd run build:api ve ilgili API testleri.

`npm.cmd run build:desktop` Windows için API’yi yayımlar ve yalnızca API çalıştırılabilir dosyasını masaüstü uygulamasına gömer. Metis açılışta kullanıcı veri klasöründeki `runtime/PersonalOS.Api.exe` kopyasını doğrular ve gerekirse yeniler. API kapanırsa artan aralıklarla yeniden başlatmayı dener. Eski EXE’ler bu özelliği içermez. Hosting, kurulum paketi ve otomatik güncelleme yoktur.

## Güvenlik ve servisler

Hesap kapsamı bütün yerel/merkezi veri erişiminde korunur. Aynı Windows kullanıcısına karşı yerel kayıt ayrımı bir güvenlik sınırı değildir. Gizli anahtarlar sohbete veya VITE_* alanlarına yazılmaz. .env.local ve kullanıcı sırları Git dışında kalır.

Supabase Free, R2 ve öğrenci hosting kredileri adaydır; ücretli servis veya deploy açılmadı. R2 bağlantısı henüz yoktur.

## Tarihçe

[Eski aşama notları](docs/history/m0-development-notes.md) tarihsel kayıttır; güncel tamamlanma bilgisi değildir. Mimari kararlar docs/adr/ altında korunur.
