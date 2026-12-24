# Metis hesap e-postaları

Supabase → Authentication → Emails → SMTP Settings altında **Enable custom SMTP** seçeneğini aç. Gönderen adını `Metis`, adresini `noreply@mail.metisapp.dev` olarak kaydet. Sunucu `smtp.resend.com`, port `465`, kullanıcı adı `resend`. Password alanına yalnızca Resend'de bu alan adı için oluşturduğun gönderim anahtarını gir. Anahtarı dosyalara veya ekran görüntülerine ekleme.

Emails → Templates altında ilgili şablonu aç. Konuyu **Subject** alanına, kod bloğunun içeriğini **Body → Source** alanına kopyala. Çift süslü parantezleri olduğu gibi bırak. Her şablonu ayrı kaydet.

## Confirm signup

**Subject** — Metis hesabını doğrula

```html
<div lang="tr" style="background:#f5f5f4;padding:32px 12px;font-family:Arial,sans-serif;color:#202020">
  <div style="max-width:480px;margin:0 auto;border:1px solid #e5e5e4;border-radius:16px;background:#ffffff;padding:32px 24px">
    <div style="font-size:21px;font-weight:bold;letter-spacing:-0.6px">Metis</div>
    <h1 style="font-size:25px;line-height:32px;margin:30px 0 12px">Metis’e hoş geldin!</h1>
    <p style="font-size:16px;line-height:25px;margin:0 0 24px">Hesabını etkinleştirmek için e-posta adresini doğrula. Ardından Metis uygulamasına dönüp giriş yapabilirsin.</p>
    <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#202020;color:#ffffff;text-decoration:none;border-radius:9px;padding:15px 22px;font-size:16px;font-weight:bold">E-posta adresimi doğrula</a>
    <p style="margin:30px 0 0;padding-top:18px;border-top:1px solid #e5e5e4;color:#606060;font-size:14px;line-height:21px">Bu hesabı sen oluşturmadıysan bağlantıya tıklamadan e-postayı silebilirsin.</p>
  </div>
</div>
```

## Reset password

**Subject** — Metis parola sıfırlama kodun

```html
<div lang="tr" style="background:#f5f5f4;padding:32px 12px;font-family:Arial,sans-serif;color:#202020">
  <div style="max-width:480px;margin:0 auto;border:1px solid #e5e5e4;border-radius:16px;background:#ffffff;padding:32px 24px">
    <div style="font-size:21px;font-weight:bold;letter-spacing:-0.6px">Metis</div>
    <h1 style="font-size:25px;line-height:32px;margin:30px 0 12px">Parolanı yenile</h1>
    <p style="font-size:16px;line-height:25px;margin:0 0 20px">Metis’e dönüp aşağıdaki tek kullanımlık kodu <strong>E-posta kodu</strong> alanına gir. Ardından yeni parolanı belirle.</p>
    <div dir="ltr" style="text-align:center;background:#f3f3f2;border-radius:9px;padding:18px 4px;font-family:monospace;font-size:24px;font-weight:bold;letter-spacing:2px">{{ .Token }}</div>
    <p style="margin:24px 0 0;color:#414141;font-size:15px;line-height:23px">Bu kodu kimseyle paylaşma. Metis ekibi senden bu kodu istemez.</p>
    <p style="margin:24px 0 0;padding-top:18px;border-top:1px solid #e5e5e4;color:#606060;font-size:14px;line-height:21px">Bu isteği sen göndermediysen e-postayı silebilirsin. Parolan değişmedi.</p>
  </div>
</div>
```

## Doğrulama dönüş adresi

1. Merkezi API'yi yayımla. `https://api.metisapp.dev/auth/confirm` adresini doğrudan açtığında **E-posta doğrulama** başlığı görünmeli. Doğrudan açılış bir hesabı doğrulamaz.
2. Yalnızca Metis için kullanılan Supabase projesinde **Authentication → URL Configuration → Site URL** alanına `https://api.metisapp.dev/auth/confirm` yazıp kaydet. Projeyi başka uygulamalar da kullanıyorsa ortak varsayılan adresi değiştirmeden önce onların dönüş adreslerini kontrol et. Başka yönlendirme adreslerini silme.
3. Ayarı kaydettikten sonra yeni bir doğrulama e-postası iste. Kayıt şablonundaki `{{ .ConfirmationURL }}` bağlantısı önce Supabase'e gider. Sayfa yalnızca sonucu gösterir. Masaüstü oturumu uygulamada açılır.

## Teslim kontrolü

- Mevcut bir deneme hesabında **Parolamı unuttum → Parola sıfırlama kodu gönder** ile e-postayı kontrol et. Teslimi sınamak için parolayı değiştirmek gerekmez.
- Yeni bir deneme adresiyle doğrulama bağlantısının açıldığını ve uygulamada giriş yapılabildiğini kontrol et. Authentication → URL Configuration içindeki Site URL doğrulamadan sonra açılacak yayındaki sayfayı göstermeli. Resend'de bu alan adı için bağlantı takibini kapalı tut.
- Bu proje başka istemcilerle paylaşılıyorsa onların parola kurtarma bağlantısına ihtiyaç duyup duymadığını kontrol et. Buradaki parola şablonu masaüstünde kodla kurtarma içindir.

[Resend SMTP ayarları](https://resend.com/docs/send-with-supabase-smtp) · [Supabase şablon değişkenleri](https://supabase.com/docs/guides/auth/auth-email-templates)
