# Metis — mevcut Supabase projesini bağlama

M0.7 kodu hazır; kullanıcı isteğiyle gerçek proje ayarları bu dilimde boş bırakıldı. Yeni proje/ücretli servis oluşturulmaz. Aşağıdaki ayarları kendi bilgisayarında yap; parola, token veya secret key'i sohbete gönderme.

1. Proje kökünde, `apps/desktop/.env.example` dosyasını **`apps/desktop/.env.local`** olarak kopyala. Varsa mevcut `.env.local` dosyanı üzerine yazmadan düzenle.
2. Supabase panelindeki **Project URL** ve **Publishable key** değerlerini bu dosyaya yaz:

```dotenv
VITE_SUPABASE_URL=https://PROJE-REFERANSIN.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_BURAYA_PUBLIC_DEGER
```

Gerçek adresin küçük harfli proje referansını kullan. Bunlar istemciye dağıtılabilen public değerlerdir. `sb_secret_`, `service_role`, JWT secret, kullanıcı parolası veya access/refresh token bu dosyaya konulmaz. Legacy `anon` JWT anahtarı bu ilk giriş diliminde desteklenmez. `.env.local` Git dışında kalır; yalnızca boş `.env.example` commit edilir.

3. Supabase'de e-posta ve parola ile giriş açık olmalı. Mevcut bir Auth hesabı kullanabilir veya proje yeni kayıtlara izin veriyorsa Metis'te **Hesap oluştur** seçeneğini kullanabilirsin. E-posta onayı gerekiyorsa gelen bağlantıyla hesabı doğrulayıp Metis'e geri dön. Supabase yönetim panelindeki hesabın ve Metis hesabın ayrıdır. OAuth, MFA ve CAPTCHA gerektiren akışlar bu ekranda desteklenmez. Mevcut güvenlik kontrollerini kapatma.
4. İmza anahtarı **ES256 veya RS256** olmalı. Eski HS256 tokenı M0.4 doğrulayıcısı kabul etmez. Mevcut anahtarları bu rehber için gelişigüzel döndürme/iptal etme. [Resmî signing keys rehberi](https://supabase.com/docs/guides/auth/signing-keys).
5. Hazır EXE’yi kullanıyorsan Metis’i aç. Kaynak koddan çalıştıracaksan proje kökünde tek terminal yeterlidir.

```powershell
# Projedeki yerel Rust araçlarını kullanıyorsan ilk satırı da çalıştır
. ./scripts/use-workspace-rust.ps1
npm.cmd run desktop
```

Metis, yerel API’yi aynı public proje adresi ile arka planda başlatır. `GET http://127.0.0.1:5080/api/v1/auth/status` yanıtındaki `verificationConfigured` ve doğru public `issuer` yerel yapılandırmayı gösterir. Canlı bulut erişimi ayrıca oturum açmayı gerektirir.

Metis açılışında e-posta ve parolanla giriş yap. İlk girişte yerel API oturumu doğrulayana kadar çalışma alanı açılmaz. Yerel hizmete ulaşılamıyorsa ASP.NET Core Runtime 10’un kurulu olduğunu ve başka bir programın 5080 portunu kullanmadığını kontrol et. Metis hizmeti yeniden başlatmayı otomatik dener.

**Beni hatırla** isteğe bağlıdır. İşaretlersen yenileme bilgisi, hesap kimliği ve yerel erişimin bitiş zamanı Windows hesabınla şifreli saklanır. Son çevrimiçi doğrulamadan sonra en çok yedi gün çevrimdışı açabilirsin. Yerel oturum bulut erişiminden önce yeniden doğrulanır. Parola uygulama tarafından kaydedilmez. Çıkış yapmak için **Ayarlar → Hesap → Bu cihazdan çıkış yap** yolunu izle. Bu işlem kayıtlı oturumu siler. Pencereyi sistem tepsisine küçültmek çıkış yapmaz.

## EXE ve ayar değişiklikleri

`.env.local` değişince çalışan Vite/Tauri sürecini yeniden başlat. Derlenmiş EXE bu dosyayı sonradan okumaz. Kendi proje ayarlarınla yeni EXE üretmek için:

```powershell
. ./scripts/use-workspace-rust.ps1
npm.cmd run build:desktop
```

Windows çıktısı `apps/desktop/src-tauri/target/release/personal-os-desktop.exe` altında oluşur. Public URL ve publishable key derlemeye dahil olur. Çalıştırmak için ASP.NET Core Runtime 10 gerekir. Kullanıcıya özel API ayarları Windows profilinde kalır.

## Sık görülen durumlar

- **Giriş ayarları eksik/eşleşmiyor:** `.env.local`, API issuer ve çalışan build aynı projeyi göstermeli.
- **Giriş yapılamadı:** Auth kullanıcısı, e-posta doğrulaması ve parola yöntemini kontrol et; ham hata/anahtar paylaşma.
- **Metis oturumu doğrulayamadı:** API açık mı, signing key asimetrik mi, issuer doğru mu kontrol et.
- **Çok fazla deneme:** Sağlayıcının bekleme süresi dolmadan tekrar deneme.

Kayıt/sıfırlama, görev verisi, merkezi PostgreSQL veri bağlantısı ve sync sonraki kapsamdır. Kalıcı oturum Windows üzerinde açık seçimle kullanılabilir; canlı hesap testi henüz yapılmadı.
