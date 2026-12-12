# Otomatik gönderim, görev planı ve geri yükleme uzlaştırması

## Kullanım

Metis önce hesabına ait yerel SQLite kayıtlarını günceller. Uygulama açıkken internete, yerel API’ye ve yapılandırılmış bulut hizmetlerine erişebildiğinde otomatik olarak önce bulut değişikliklerini alır, güvenli olanları birleştirir ve bekleyen değişiklikleri gönderir. Önceki sürümde gönderim kapalı olsa bile desteklenen eski kayıtlar ve silmeler de işlenir. Geri yükleme kilidi korunur.

İlk giriş için internet gerekir. **Beni hatırla** ile Windows profilinde şifreli saklanan oturum, son başarılı doğrulamadan itibaren en çok yedi gün çevrimdışı açılabilir. Çevrimdışı kullanım bu süreyi uzatmaz. Önceki sürümden kalan oturumu önce bir kez çevrimiçi aç. Yerel erişim süresi bulut yetkisi vermez. Bağlantı döndüğünde yerel oturum yeniden doğrulanır. Hatırlanmayan bir oturumun yetkisi sona erince yeniden giriş gerekir.

Sol menünün altından bağlantı durumunu izle. **Ayarlar → Veri ve yedekler** içinde yedekleme, dışa aktarma, geri yükleme ve çakışma çözümü bulunur. Yalnızca paylaşımına izin verilen asistan sohbetleri eşitlenir. Dosya bilgileri otomatik eşitlenir, dosya içeriklerinin aktarımı ayrı olarak Dosyalar bölümünden yönetilir.

## Gönderim davranışı

Görev kuyruğu ve diğer modüllerin gönderimleri aynı hesap için tek bir işlem sırasını paylaşır. Bağlantı kesilince yeni ağ istekleri durur. Tam kapanışta çalışan ayrı bir Windows servisi yoktur. Bekleyen kayıtlar sonraki açılışa kadar cihazda kalır.

Kayıttan kısa süre sonra, bağlantı geri geldiğinde ve pencere odaklandığında kontrol yapılır. Normal aralık 30 saniyedir. Hatalarda yeniden deneme aralığı kademeli olarak artar. Sonucu bilinmeyen işlemler aynı kimlikle yeniden denenir.

Bir tur en fazla 100 gönderim ve 10 yerel sayfa işler. Sayfa konumu sonraki tura taşınır; uygulama yeniden açıldığında tarama baştan başlar. Değişmemiş içerik doğrulanmış merkezi snapshot ile karşılaştırılıp atlanır. Her yerel tuş vuruşu ayrı bir ağ olayı değildir: SQLite’taki son kalıcı durum taranır, gönderim öncesi digest tekrar denetlenir ve istek diskte dondurulur. Başarı sonrası yerel yeni düzenlemeler korunur ve sonraki taramada alınır. İlk kez buluta gitmeden oluşturulup silinen bir kayıt için gereksiz bulut kaydı oluşturulmaz.

Gönderim kuyruğu `cloud-inbox.sqlite3` içindedir; dosya silinebilir önbellek değildir. Şema 5, mevcut işlem kimliklerini değiştirmeden hesap ayarı ve indirme tamamlanma/kurtarma bilgisini ekler. Güncel şema sürümü README’de belirtilir. Uygulama dışından dosya silme/disk kaybı kurtarması bu mekanizmanın kapsamı değildir.

## Görev planı

Görevin proje, tarih ve öncelik alanları `/api/v1/workspace/taskPlan/{id}/operations` üzerinden update edilir. Görev önce oluşturulmuş, bağlı proje önce buluta gönderilmiş/uygulanmış olmalıdır. Henüz hazır olmayan bağımlılık sonraki taramaya bırakılır.

Plan, görev başlığı ve tamamlanmasıyla **aynı revision zincirini** kullanır. Plan niyeti varken aynı görevin başlık/tamamlanma/silme gönderimi hazırlanamaz; görev işlemi varken plan hazırlanamaz. Planın kendi yerel alanları ağ sırasında düzenlenebilir; makbuz bunları eski değerlerle ezmez. Başlık/tamamlanma makbuzları da yalnızca gerçekten gönderilmiş alanların merkezi snapshot’ını günceller.

Kesin 409 workspace_conflict ve bilinen 404 workspace_not_found/task_project_not_found yanıtları ret olarak saklanır. Bu SQL yolları önce eski makbuzu kontrol ettiğinden başarılı eski işlemi iptal etmez. Bilinmeyen hata, operation_conflict, okunamayan cevap ve ağ kesintisi sonucu belirsiz kalır; otomatik iptal edilmez.

## Yedekten dönüş

Geri yükleme, görev veya diğer modüllerde sonucu belirsiz istek varken reddedilir. Geri yüklemeden sonra tüm gönderimler kilitli kalır.

1. **Güvenlik yedeği al ve karşılaştırmayı başlat**: mevcut durum şifreli yedeklenir; eski görev gönderim geçmişi ve merkezi sürüm bağları yeni bulut durumundan kurulmak üzere temizlenir. Yerel iş kayıtları değişmez. Otomatik gönderim kapanır, bulut aynası baştan indirilir. Kesinti olursa düğmeyle kaldığın yerden devam edilir.
2. Önizlemede bulut kayıt sayısı, farklar ve yaklaşık yalnızca yerel kayıt sayısı gösterilir. Ayrıntılar mevcut karşılaştırma bölümündedir. **BULUTU ESAS AL** onayı, bulutta bulunan kayıtlar için bulut sürümünü kullanır; bulutta silinen kayıtları yerelden kaldırır. Yalnızca yerel kayıtlar korunur; silinmiş projeye bağlı yerel görevlerin yalnızca proje bağı kaldırılır. Eski yerel içerik güvenlik yedeğinde kalır. Bu yol otomatik alan birleştirmesi veya “bütün eski yerel içeriği buluta zorla yaz” işlemi değildir.
3. **Uzlaştırmayı bitir ve gönderim kilidini aç**: bulut yeniden okunur. Yeni fark varsa işlem durur. Tam indirilmiş, en fazla 120 saniyelik bulut durumu ve değişmemiş yerel/cloud digest gerekir. Karşılaştırılan tüm kayıtlar eşleşince merkezi bağlar ve yalnızca yerel görevlerin create kuyruğu tek ana SQLite transaction’ında kurulur, kilit kaldırılır. Eşitleme otomatik sürer.

Toplu bulut uygulamasından önce tek güvenlik yedeği alınır; proje/görev bağımlılıkları ve bütçe anahtarları dikkate alınır. Bir kayıt uygulanamazsa bütün toplu yerel değişiklikler geri alınır. Sunucuya bu kurtarma adımlarında yazılmaz. İndirme tamamlanmadan veya sonradan veri değişmişken kilidi açan kestirme komut yoktur.

## Doğrulama ve sınırlar

61 native depolama testi geçti; değişiklik sonrası beş yeni akış testi ayrıca geçti. TypeScript/Vite build, 42 oturum/HTTP testi ve 7 koordinatör testi geçti. Testler geçici sentetik SQLite/DPAPI verisi ve mock HTTP kullanır; bu turda canlı Supabase veya iki gerçek cihaz üzerinde test yapılmadı.

Bu üç akış tamamlandı; Paket 1’in tamamı ve ürünün bütün modülleri tamamlanmış sayılmaz. Otomatik bulut indirme ve bağımsız alan birleştirme sonraki bölümde eklendi: [Güncel rehber](incoming-merge.md). Taşınabilir yedek ve outbound dahil disk/profil kaybı kurtarması sonraki bölümde tamamlandı: [rehber](portable-recovery.md). İki fiziksel cihaz/canlı Supabase uçtan uca kabulü bekliyor; [güncel kanıtlar](package-1-acceptance.md). Mevcut DPAPI yedeği aynı Windows profiline bağlıdır.
