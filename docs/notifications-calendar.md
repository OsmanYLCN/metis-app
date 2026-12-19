# Bildirimler ve takvim bağlantıları

## Bildirimler

**Ayarlar → Bildirimler** bölümünde Windows bildirimlerini aç, saat dilimini ve sessiz saatleri seç, ardından kaydet. Deneme bildirimini sessiz saatler dışındayken gönder. Windows bildirim iznini ve Rahatsız Etmeyin ayarını da kontrol et. Metis açık, oturum geçerli ve arka plan çalışması etkin olmalı. İstersen pencere kapandığında sistem tepsisinde çalışmayı aç.

- Günlük özet o günün, pazartesi özeti önümüzdeki yedi günün okunmamış ve ertelenmemiş hatırlatmalarını sayar. İkisi de günlük hatırlatma saatini kullanır. Başlık ve içerik önizlemesi kapalıysa Windows yalnızca genel bir uyarı gösterir.
- **Bildirimler** bölümünde tür veya durum seçerek listeyi daralt. Okundu olarak işaretleyebilir, yarına veya bir hafta sonrasına erteleyebilir, ertelemeyi kaldırabilirsin. Günlük tekrarı açarsan uygun ve okunmamış kayıtlar sonraki günlerde tekrar bildirilir.
- Belge için Dosyalar'da geçerlilik sonu gir. Finans planındaki sabit gider, abonelik, fatura, borç ödemesi ve açık kişisel borç tarihleri gün başına tek ödeme uyarısında toplanır. Bir harcama kaydı planı otomatik olarak ödenmiş saymaz. Uyarı para transferi başlatmaz.
- Ödeme ve belge uyarısını 1, 3, 7, 14 veya 30 gün erkene alabilirsin. Günlük tekrar kapalıyken önceden bir kez, ardından vade gününde uyarı gelir. Aynı gün için ayrıca bir fatura otomasyonu açarsan iki ayrı bildirim alabilirsin.

## Takvim hesabı ekleme

Bağlantılar isteğe bağlıdır. Yerel takvim ve ICS aktarımı hesap bağlamadan çalışır. Her sağlayıcı için bu cihazda bir hesap bağlayabilirsin. Bu ön sürümde kendi uygulama kaydını kullanırsın. Anahtarları, giriş kodlarını veya istemci dosyasını sohbete, repoya veya dağıtım paketine ekleme.

### Google Takvim

1. [Google Cloud](https://console.cloud.google.com/) içinde bir proje seç. **APIs & Services → Library** üzerinden **Google Calendar API** hizmetini etkinleştir.
2. **Google Auth Platform** bölümünde uygulama adını ve hedef kitleyi ayarla. Test modundaysan bağlanacağın hesabı test kullanıcılarına ekle. Veri erişimi için takvim etkinliklerini okuma, kopyalama gerekiyorsa etkinlik yazma kapsamını ekle.
3. **Clients → Create client → Desktop app** ile bir masaüstü istemcisi oluştur. İndirdiğin JSON dosyasını proje dışında sakla.
4. **Metis → Takvim → Takvimler ve bağlantılar → Google Takvim** yolunu izle. **Dosya seç ve bağlan** ile JSON dosyasını açıp tarayıcıda izin ver.

[Google masaüstü yetkilendirmesi](https://developers.google.com/identity/protocols/oauth2/native-app) · [Etkinlikleri listeleme](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) · [Etkinlik oluşturma](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)

### Outlook

1. [Microsoft Entra](https://entra.microsoft.com/) içinde **App registrations → New registration** yolunu izle. Kuruluş ve kişisel Microsoft hesaplarını destekleyen hesap türünü seç.
2. **Authentication → Add a platform → Mobile and desktop applications** altında dönüş adresini `http://localhost` olarak kaydet. Web veya SPA platformu seçme.
3. **API permissions → Microsoft Graph → Delegated permissions** içinde `Calendars.Read` ve `offline_access` izinlerini ekle. Kopyalama için ayrıca `Calendars.ReadWrite` kullan. Kurumun yönetici onayı isteyebilir.
4. **Overview** ekranındaki **Application (client) ID** değerini **Metis → Takvim → Takvimler ve bağlantılar → Outlook** alanına gir. **Tarayıcıda bağlan** ile izin ver. İstemci parolası oluşturman gerekmez.

[Microsoft masaüstü dönüş adresleri](https://learn.microsoft.com/en-us/entra/identity-platform/reply-url) · [Takvim görünümü](https://learn.microsoft.com/en-us/graph/api/calendar-list-calendarview) · [Etkinlik oluşturma](https://learn.microsoft.com/en-us/graph/api/user-post-events)

## Neler eşitlenir?

Takvim açıkken birincil takvimin görünür dönemindeki etkinlikler alınır. Tarih aralığı değiştiğinde, internet geri geldiğinde ve beş dakikada bir yenilenir. Kaynakta değiştirilen veya kaldırılan etkinlikler başarılı yenileme sonrası görünüme yansır. Harici etkinlikler ayrı bir katmanda gösterilir. Metis kayıtlarına, yedeklerine veya Supabase'e eklenmez. Çevrimdışıyken önceden açılmamış dönemler getirilemez.

Dışarı kopyalama için bağlanırken yazma iznini seç. Daha sonra ilgili bağlantıyı açıp tek seferlik, aynı gün içinde biten bir etkinliği seç ve gönderimi onayla. Yalnızca başlık ve zamanı paylaşılır. Kopya bağımsızdır. Sonradan yapılan düzenleme ve silmeler iki kayıt arasında aktarılmaz. Seri etkinlikler için ICS aracını kullanabilirsin.

Bağlantı bilgileri Windows kullanıcı hesabıyla şifrelenir. **Bu cihazdan kaldır** yerel bağlantıyı siler. Sağlayıcıdaki izinleri tamamen iptal etmek için ilgili hesabın uygulama izinlerini kullan. Yetki hatasında tekrar bağlan. Çok yoğun takvimlerde hafta veya gün görünümünü seç. Bağlantı sorunu yerel etkinlikleri silmez.
