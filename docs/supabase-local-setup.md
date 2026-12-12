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
5. Proje kökünde iki terminal aç:

```powershell
# Terminal 1 — API, aynı public proje adresini .env.local'dan okur
npm.cmd run dev:api
```

```powershell
# Terminal 2 — masaüstü; gerekirse yerel Rust yardımcısını yükle
. ./scripts/use-workspace-rust.ps1
npm.cmd run desktop
```

API terminalinde daha önceden `Identity__Provider` veya `Identity__Authority` ayarladıysan bunlar dosyadan türetilen ayara göre önceliklidir. İstenmeyen eski override'ları o terminalde kaldır veya yeni bir terminal aç. `GET http://127.0.0.1:5080/api/v1/auth/status` yanıtında `verificationConfigured` ve doğru public `issuer` görünür; bu tek başına canlı Supabase bağlantı testi değildir.

Metis açılışında e-posta ve parolanla giriş yap. Yerel API oturumu doğrulayana kadar çalışma alanı, komut paleti ve modüller açılmaz. Oturum olmadan giriş veya kayıt formuna erişebilirsin. API kapalıysa önce API'yi çalıştırıp tekrar dene.

**Beni hatırla** isteğe bağlıdır. İşaretlersen yenileme bilgisi, hesap kimliği ve yerel erişimin bitiş zamanı Windows hesabınla şifreli saklanır. Son çevrimiçi doğrulamadan sonra en çok yedi gün çevrimdışı açabilirsin. Yerel oturum bulut erişiminden önce yeniden doğrulanır. Parola uygulama tarafından kaydedilmez. Çıkış yapmak için **Genel bakış → Hesap ve bağlantı → Bu cihazdan çıkış yap** yolunu izle. Bu işlem kayıtlı oturumu siler. Pencereyi sistem tepsisine küçültmek çıkış yapmaz.

## EXE ve ayar değişiklikleri

`.env.local` değişince çalışan Vite/Tauri sürecini yeniden başlat. Derlenmiş EXE bu dosyayı sonradan okumaz. Kendi proje ayarlarınla yeni EXE üretmek için:

```powershell
. ./scripts/use-workspace-rust.ps1
npm.cmd run build:desktop
```

Çıktı: `apps/desktop/src-tauri/target/release/personal-os-desktop.exe`; görünür ürün adı Metis'tir. Public URL/key bu derlemeye dahil olur. `outputs/Metis-M0.7.exe` ayarlar boşken üretilen önizlemedir; canlı giriş için yeniden derleme gerekir. API ayrı terminalde çalışmaya devam etmelidir.

## Sık görülen durumlar

- **Giriş ayarları eksik/eşleşmiyor:** `.env.local`, API issuer ve çalışan build aynı projeyi göstermeli.
- **Giriş yapılamadı:** Auth kullanıcısı, e-posta doğrulaması ve parola yöntemini kontrol et; ham hata/anahtar paylaşma.
- **Metis oturumu doğrulayamadı:** API açık mı, signing key asimetrik mi, issuer doğru mu kontrol et.
- **Çok fazla deneme:** Sağlayıcının bekleme süresi dolmadan tekrar deneme.

Kayıt/sıfırlama, görev verisi, merkezi PostgreSQL veri bağlantısı ve sync sonraki kapsamdır. Kalıcı oturum Windows üzerinde açık seçimle kullanılabilir; canlı hesap testi henüz yapılmadı.
