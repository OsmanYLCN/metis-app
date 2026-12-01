# Paket 5 — Notlar ve dosyalar

1 Aralık 2026 · v0.56.0 · SQLite 21 · merkezi PostgreSQL 0016.

**2/2 geliştirme tamamlandı: notlar ve dosyalar.** Dosya kütüphanesi, iç içe klasörler, not ekleri, özel API üzerinden R2 yükleme/indirme, kalıcı parça ilerlemesi, içerik doğrulaması ve yedek kapsamı eklendi. Canlı R2 kurulumu/aktarımı ve iki fiziksel cihaz kabulü henüz yapılmadı. Ücretli servis veya bucket açılmadı.

## Kurulum

Kullanıcı 0013–0014 SQL dosyalarını uyguladığını doğruladı.

1. Supabase → **SQL Editor → New query**.
2. [0015_notes.sql](../services/api/Database/Migrations/0015_notes.sql) henüz uygulanmadıysa çalıştır; başarılı uygulanmış migration tekrar çalıştırılmaz. Ardından [0016_files.sql](../services/api/Database/Migrations/0016_files.sql) dosyasının tamamını yapıştır → **Run**. Parola veya proje referansı doldurulmaz.
3. API terminalinde **Ctrl+C**, sonra `npm.cmd run dev:api`.
4. Metis'i kapatıp `npm.cmd run desktop` ile yeniden aç.

SQLite kendiliğinden şema 21'e yükselir. 0015 uygulanmadan yeni not verisi buluta gönderilmez; yerel notlar korunur. Canlı SQL bu çalışma sırasında uygulanmadı.

## Kullanım

- **Notlar → Yeni not:** boş, toplantı, günlük veya araştırma şablonu. Şablon yeni taslak açar; kaydetmeden kayıt oluşmaz.
- **Koleksiyon:** notları bir ad altında gruplar. Aynı adı kullanarak aynı koleksiyona ekle. Koleksiyonlar düz adlardır; boş bağımsız koleksiyon veya iç içe klasör kaydı henüz yoktur. Bir notun koleksiyonunu değiştirerek taşıyabilirsin.
- **Etiketler:** virgülle ayır, en fazla 20; her etiket 40 karakter. Aynı etiket büyük/küçük harf farkıyla tekrarlanamaz. Koleksiyon adı en fazla 80 karakter.
- Başlık/içerik/etiket araması, koleksiyon ve etiket filtresi, sabit notlar, aktif/arşiv/çöp kutusu görünümleri, üç sıralama ve 50 notluk sayfalama. Filtreler bütün kayıtlar üzerinde çalışır.
- **Yaz / Yan yana / Oku:** metni düzenle, önizlemeyle birlikte çalış veya oku. Araç çubuğu seçilen metne biçim işaretleri ekler; başlık, liste, yapılacak, alıntı, bağlantı, kod bloğu ve tablo desteği vardır. Ctrl+B / Ctrl+I seçimi biçimlendirir; Ctrl+F not içi bul/değiştir, Ctrl+S kaydeder. Bul/değiştir düz metinde ve büyük/küçük harfe duyarlıdır.
- Önizlemede başlık dizini ve işaretlenebilir yapılacaklar bulunur. Kod bloğundaki checkbox metni gerçek yapılacak sayılmaz. İşaretlemeler Kaydet ile kalıcı olur.
- **Arşivle / Çöp kutusu:** taslağın durumunu değiştirir; Kaydet ile uygulanır. Görünümden ilgili alanı açıp not durumunu Aktif yaparak geri al. Fiziksel silme yeni editörde sunulmaz. Arşiv/çöp kutusu genel aktif not listelerinden ve ortak aramadan çıkarılır.
- **Sürüm geçmişi:** bu cihazda gözlenen son 50 kaydedilmiş sürüm. Sürümü seç, metni incele, **Bu sürümü taslağa al**, kontrol et, Kaydet. Geri alma yeni sürüm oluşturur; eski sürümler hemen silinmez. Sıra numarası yedekten dönüşte korunur. Eski notlar için geriye dönük hayali sürüm üretilmez; ilk değişiklikten itibaren önceki ve sonraki durum kaydedilir.
- **Kopyasını oluştur:** bağımsız kimlikli taslak; mevcut not değişmez. Kaydedilmemiş değişikliklerde not değiştirme/kapatma uyarısı ve mevcut uygulama gezinme koruması kullanılır. Taslak bellek içindedir; otomatik kaydetme veya çökme sonrası taslak kurtarma bu bölümde yoktur.

## Markdown dosyaları

**Markdown içe aktar**, Windows dosya seçicisinden UTF-8 `.md`, `.markdown` veya `.txt` seçtirir. İlk UTF-8 BOM kaldırılır; ad dosya adından, içerik metinden gelir. Sonuç yeni taslaktır; dosya yolu kayda veya buluta girmez. En fazla 20.000 karakterlik mevcut not sınırı korunur. Büyük/binary/UTF-8 olmayan içerik reddedilir; PDF veya Word dönüştürülmez.

**Markdown dışa aktar**, mevcut taslağın gövdesini kullanıcı tarafından seçilen `.md` dosyasına yazar. Hedef dosyayı değiştirmeden önce geçici dosyaya yazıp kapatır. Başlık, koleksiyon, etiket ve sürümler Markdown gövdesine gömülmez; bunları korumak için uygulama yedeği kullanılır. İptal edilen dosya seçimi kayıt oluşturmaz.

Önizleme desteklenen Markdown alt kümesini işler: başlık, kalın/italik/üstü çizili, satır içi/kod bloğu, liste, alıntı, ayırıcı, tablo, HTTP(S) bağlantı ve yapılacaklar. Tam CommonMark/GFM uyumu, iç içe karmaşık biçimleme, görsel/ikili ek önizleme iddiası yoktur. Ham HTML metin olarak kalır; script çalıştırılmaz, uzak görseller otomatik çekilmez, javascript/file bağlantıları etkinleştirilmez.

## Veri, eşitleme ve yedek

Eski `workspace_entries` kimlikleri ve metinleri korunur. `note_details` koleksiyon/etiket/durumu; `note_history` yerel sürümleri saklar. Not metni ve `library` metadata aynı merkezi revision ve aynı kalıcı gönderim makbuzunu kullanır. Eski istemcinin `library` alanını göndermemesi sunucuda koleksiyon veya çöp kutusunu sıfırlamaz. Eski uygulama yeni filtreleri bilmediğinden bütün cihazlar güncellenmelidir.

Bağımsız metin ve metadata değişiklikleri mevcut üç yönlü birleştirmeyle birleşebilir. Aynı metindeki iki farklı değişiklik veya aynı metadata grubunun iki farklı hali görünür çakışmadır; sessiz üzerine yazılmaz. Yerel Kaydet de tam kayıt özetiyle eski sürümü reddeder. Gelen bulut değişiklikleri yerel geçmişe eklenir. Geçmiş bütün cihazların eksiksiz merkezi versiyon arşivi değildir.

Her sorgu ve mutation kullanıcı/proje kapsamlıdır. API ve PostgreSQL etiket, alan, boyut, sahiplik ve revision denetimini yapar. Yeni tablolar hesap yedeğine ve taşınabilir cihaz yedeğine dahildir; şema 19 yedekleri boş not detay/geçmiş tablolarıyla yükselir. Mevcut yedek boyut sınırları geçerlidir.

## Odaklı doğrulama

- TypeScript/Vite ve .NET Release derlemesi. Mevcut tek ana JavaScript paketi için 500 kB uyarısı var; derleme hatası değil.
- İki native grup: eski notun korunması, metadata, filtreler, arşiv/geri alma, tekrar kaydetme, eski sürüm reddi, yedek dönüşü ve kalıcı sürüm sırası; sahiplik, etiket doğrulama, gönderim/gelen kayıt ve metin çakışması.
- İzole PGlite 0001–0015: eski istemci uyumu, alan doğrulama, işlem tekrarı, revision çatışması, çöp kutusu korunumu, değişiklik akışı ve hesap ayrımı.
- API not sözleşmesi: eski/yeni biçim, metadata tür kısıtı, etiket tekrarı, yaşam döngüsü ve içerik sınırı.
- Gerçek React ekranı + yapay IPC: not/etiket/koleksiyon kaydı, güvenli Markdown, sürüm geri alma taslağı, çöp kutusu/geri dönüş ve dosya içe/dışa aktarma çağrıları. Windows dosya seçicisindeki gerçek kullanıcı seçimi ve canlı Supabase yazması bu testin parçası değildir.

Komutlar: `npm.cmd run test:notes`, `npm.cmd run test:notes-ui`; API `--check-notes-contract`; native filtre `notes::tests`. Kurulum EXE'si üretilmedi. İki fiziksel cihaz kabulü son sürümde yapılacak.

## Dosyalar — ikinci bölüm

[Basit kullanım ve R2 kurulum rehberi](file-storage.md). Dosyalar ekranında içe/dışa aktarma, ad/klasör düzenleme, arama, 50'li sayfalama, çöp kutusu/geri alma var. Kaydedilmiş notlarda Not ekleri bölümü bulunur. Kaynak dosya değişmez; dosya başına 20 MiB sınırı vardır.

Dosya adı/klasör/not ilişkisi metadata eşitlemesine dahildir. İçerik 256 KiB parçalarla ayrı aktarılır; otomatik içerik yükleme yoktur. Kesilen yüklemenin makbuzları ve indirilen parçalar SQLite'ta kalır. İki yön de tamamlanınca tam dosya özeti kontrol edilir. API her parçada kullanıcı sahipliğini denetler; R2 anahtarları istemciye gitmez. Gerçek R2 hazırlığı varsayılan kapalıdır; Development için açıkça etiketlenmiş LocalDemo seçeneği vardır.

Çöp kutusu kalıcı dosya silmez veya alt klasörleri topluca taşımaz. Yerel parçalar hesap/taşınabilir yedeğe dahildir; bulutta olup indirilmemiş içerik dahil değildir. Mevcut 64 MiB hesap yedeği sınırı ve hex kodlamanın alan maliyeti geçerlidir; büyük kütüphanelerde ayrıca dosya dışa aktarma gerekir. Ayrıntı ve sınırlamalar rehberde kayıtlıdır.

İkinci bölüm doğrulamaları:

- TypeScript/Vite, .NET API ve Rust derlemesi; kurulum paketi üretilmedi.
- İki native dosya testi: eksik/bozuk parça, tam içerik özeti, kesinti sonrası devam, tekrarlı makbuz, yedek dönüşü, değişmez içerik, klasör döngüsü, hesap ayrımı, gönderim bağımlılığı ve çöp kutusu.
- İzole PGlite 0001–0016: eski kuralları koruyan migration, klasör döngüsü, not bağlantısı, sahiplik/RLS, alan sınırı, işlem tekrarı, sürüm çatışması, çöp kutusu ve değişiklik akışı.
- API bellek içi HTTP hattı + gerçek geçici LocalDemo dosyaları: girişsiz/başka hesap erişiminin reddi, boyut/özet, güvenli tekrar, birebir indirme, depodaki bozulma, üretimde demo reddi. Kimlik taşıması ve metadata kaynağı bu testte yapaydır; Supabase JWT testleri mevcut ayrı kimlik grubundadır.
- Edge üzerinde gerçek React ekranı + yapay IPC/ağ: menü bağlantısı, klasör, dosya adı/taşıma, not eki, dışa aktarma, çöp kutusu/geri alma ve ikinci parçada kesilip sadece eksik parçadan devam eden yükleme. Windows seçim penceresindeki gerçek seçim ve canlı R2 bu testin parçası değildir.

Komutlar: `npm.cmd run test:files`, `npm.cmd run test:files-ui`; API `--check-files-contract`; native `files::tests`.

## Sonraki paket

Paket 6: bildirimler, zamanlama/arka plan ve otomasyonlar. Bu çalışmada başlanmadı; kullanıcı onayıyla devam edilecek.
