# Hesap güvenliği · Pre 0.93.0

## Supabase kurulumu

1. **SQL Editor → New query** ekranında [0024_account_security.sql](../services/api/Database/Migrations/0024_account_security.sql) dosyasının tamamını çalıştır. Bu kurulum hesap veya oturum silmez. Merkezi okuyucu açıksa yeni API her istekte aktif oturumu ve gerekli ikinci adımı bu işlevle kontrol eder. Dosya uygulamadan önce yüklenmeli.
2. **Son kuruluma ertelendi.** Önce Authentication → Emails → Set up SMTP bölümünden özel göndericiyi yapılandır. Şablon düzenleme açıldıktan sonra **Authentication → Email Templates → Reset Password** şablonunda kodu göster. Örnek metin aşağıda. Metis'e dönüp e-postadaki kodu gir. Bağlantıya tıklaman gerekmez. Aynı projede bağlantıyla kurtarma yapan başka bir uygulama varsa mevcut bağlantıyı koru.
3. **Authentication → Multi-Factor Authentication** bölümünde doğrulayıcı uygulama (TOTP) kaydı ve doğrulaması açık olmalı. Cihaz listesi, tekil uzaktan çıkış ve hesap silme için Data API üzerinden `public` şemasındaki üç RPC işlevine erişim gerekir. `auth` ve `metis` şemalarını dışarı açma.
4. API ve uygulamayı yeni kodla yeniden başlat. Eski kurulum paketi bu özellikleri içermez.

```html
<p>Metis parola sıfırlama kodun</p>
<p><strong>{{ .Token }}</strong></p>
<p>Bu isteği sen yapmadıysan kodu paylaşma ve bu e-postayı yok say.</p>
```

[Supabase e-posta şablonları](https://supabase.com/docs/guides/auth/auth-email-templates) · [Doğrulayıcı uygulama kurulumu](https://supabase.com/docs/guides/auth/auth-mfa/totp)

## Metis'te kullanım

- **Giriş → Parolamı unuttum** üzerinden kod iste veya kayıt doğrulamasını yeniden gönder. İki aşamalı giriş açıksa e-posta koduna ek olarak doğrulayıcı kodunu da gir. Posta teslimi ve gönderim sınırları Supabase projesinin e-posta ayarlarına bağlıdır.
- **Ayarlar → Hesap → Güvenlik ve erişim** içinde parola ve e-posta değişikliği için mevcut parolanı gir. E-posta değişikliği, projenin ayarlarına göre iki adresin de onayını gerektirebilir.
- **İki aşamalı giriş** bölümünden QR kodunu doğrulayıcı uygulamana okut ve altı haneli kodu gir. Onaydan sonra tekrar giriş yap. Kurulum anahtarını ve QR kodunu paylaşma. Telefon değiştirmeden önce doğrulayıcı hesabını taşı. Parola sıfırlama ikinci adımı kaldırmaz.
- **Uygulama kilidi** bölümünde 6–12 rakamlı PIN ve bekleme süresi seç. Windows Hello isteğe bağlıdır. Windows doğrulama penceresi kabul edilirse etkinleşir. **Ctrl + Shift + L** anında kilitler. Hatırlanan oturum yeniden açıldığında da kilit gösterilir. PIN unutulursa çıkış yapıp hesap bilgilerinle çevrimiçi giriş yapabilirsin. Kilit ayarını kaldırmak veya değiştirmek için mevcut PIN gerekir.
- **Cihazlar ve açık oturumlar** aynı cihazdan birden fazla oturum gösterebilir. İşletim sistemi bilgisi tahminidir. Son yenileme zamanı son kullanıcı etkinliği anlamına gelmez. Tek bir başka oturumu veya diğer oturumların tamamını kapatabilirsin.

## Sınırlar

- Kilit, bu Windows kullanıcısının Metis arayüzünü korur. SQLite dosyasını şifrelemez, arka plan işlemlerini durdurmaz. Windows bildirim içeriği ayrı bir tercihtir. PIN doğrulama verisi rastgele tuz ve PBKDF2 ile üretilir, Windows kullanıcı korumasında saklanır. Beş başarısız girişten sonra bekleme süresi artar.
- Merkezi PostgreSQL okuyucusu açıkken API, imzalı oturum kimliğini ve ikinci adım durumunu her istekte kontrol eder. Masaüstü açıkken üç dakikada bir oturumu denetler. Erişim kesintisi tek başına uzaktan çıkış sayılmaz. Önceden verilmiş çevrimdışı erişim, bağlantı geri gelene veya yerel izin bitene kadar sürebilir. Diğer hizmetlerin belirteçleri kendi süreleri dolana kadar geçerli kalabilir. [Supabase oturumları](https://supabase.com/docs/guides/auth/sessions)
- **Hesabı kalıcı olarak sil** işlemi için parolanla son beş dakika içinde giriş yapman, varsa ikinci adımı tamamlaman ve ekrandaki onayı vermen gerekir. Hesap ve ona bağlı merkezi kayıtlar silinir. Yerel SQLite, cihaz kilidi, cihazdaki anahtarlar, dış takvim izinleri, harici dosyalar ve yedekler ayrıca yönetilir. Silme öncesi gerekli dosyaları dışarı aktar ve dış hizmetlerin bağlantılarını kaldır. Paylaşılabilir sınırlı ön izleme paketinde Data API işlemleri kapalıdır.
- 0024, Supabase'in yönettiği oturum, kullanıcı ve doğrulayıcı tablolarına bağlıdır. Sağlayıcı güncellemesinde yetkileri ve tablo yapısını tekrar doğrula. Bu sürümde yerel test verileri kullanıldı. Canlı birincil hesapta silme denemesi yapma.
