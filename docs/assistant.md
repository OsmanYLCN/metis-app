# Metis Asistan · Pre 0.90.0

Üst çubuktaki yıldız simgesi tek sohbeti açar. Model ve geçmiş tercihlerini **Ayarlar → Asistan** içinde düzenle. Yeni kurulumda demo seçilidir. Ayarlar bu cihazda oturum açan hesaba özeldir.

## Yanıt kaynağı

- **Yerel demo** örnek plan ve metin alıntıları üretir. Model çağırmaz. Kayıt aramasını ve görev oluşturma akışını deneyebilirsin.
- **Ollama** için aynı bilgisayarda Ollama’yı çalıştır, yerel bir model kur ve **Listeyi yenile** ile modelini seç. Metis model indirmez. [Ollama model listesi](https://docs.ollama.com/api/tags) ve [sohbet](https://docs.ollama.com/api/chat) için yalnızca `127.0.0.1:11434` adresini kullanır. Bulut etiketi veya uzak sunucu bilgisi görülen modelleri kabul etmez. Bilgisayarda çalıştırdığın Ollama servisini ve modelin kaynağını kontrol et.
- **OpenAI · Kişisel anahtar** için erişebildiğin sohbet modelinin adını yaz. Anahtarı yalnızca uygulamadaki parola alanına girip **Kaydet** düğmesine bas. Metis anahtarı Windows kullanıcı hesabıyla şifreler. Sohbete, eşitlemeye ve yerel veritabanı yedeğine eklemez. **Kaldır** yalnızca bu cihazdaki kopyayı siler. Kaydetmek bağlantıyı sınamaz. İlk onaylı mesaj doğrudan OpenAI’a iletilir. Bu kullanım Metis sunucusundaki günlük kotalara dahil olmaz ve kişisel API hesabına ücret yansıyabilir.
- **OpenAI · Metis sunucusu** mevcut [sunucu ayarlarını ve kotaları](package-7.md) kullanır.

## Kayıtları kullan

**Kayıt erişimi** bölümünde izin verdiğin kaynakları seç. Belge, finans ve haftalık özet erişimi başlangıçta kapalıdır.

1. Mesaj alanına “Bu haftaki görevlerimi göster” veya “Dün yazdığım sınav notlarımı bul” yaz. **Mesajı kayıtlarımda ara** ile yerel sonuçları aç. Arama Türkçe kayıt türleri, anahtar sözcükler ve gün veya hafta ifadelerini tanır. Görevlerde son gün, etkinliklerde başlangıç, not ve projelerde son güncelleme kullanılır.
2. **Aç** ile kayda git veya başlığı seçerek taslağa ekle. **+** menüsünde plan, görev, not, belge ve değerlendirme kısayolları da bulunur. Tek mesaja en fazla beş kayıt eklenebilir. Her kaydın en fazla ilk 3.000 karakteri kullanılır.
3. Model kullanıyorsan metni, ekleri ve varsa önceki mesajları incele. **Onayla ve gönder** seçilene kadar içerik modele iletilmez. Beklemeyi durdurmak, başlamış bir isteğin sağlayıcıda işlenmesini veya ücretlendirilmesini önlemeyebilir.
4. Yanıtı göreve veya nota dönüştürmek için başlık ve içeriği gözden geçir. Düzenleme yaparsan onay yeniden istenir. Model kayıtları kendiliğinden değiştiremez.

**Belge incele** için önce Dosyalar’da belgenin aranabilir metnini çıkar. Asistana yalnızca metin alıntısı eklenir. Dosya yüklenmez.

**Finansı incele** bu ayın kayıtlı gelir, gider, net tutar ve en yüksek beş gider kategorisini ayrıca onayla taslağa ekler. PIN veya tutar gizleme açıksa bu işlem kapalıdır. Gönderilen tutarlar sohbet geçmişine girer. Sonradan finansı kilitlemek eski mesajları gizlemez.

**Haftayı değerlendir** pazartesiden bugüne alışkanlık, rutin, süre, adım ve değerlendirme sayılarını hazırlar. Görev izni açıksa aynı döneme planlanan görevlerin toplamı ve bitenler de eklenir. Değerlendirme metinleri paylaşılmaz.

## Geçmiş ve eşitleme

**Geçmişi kapalı başlat** eski mesajları açılışta gizler. Mesajlar silinmez. **Önceki mesajları kullan** seçeneği açıksa son aktif kayıt bölümündeki en fazla üç tamamlanmış soru ve yanıt gönderim önizlemesine eklenir. İzinleri kapatmak daha önce kaydedilmiş içerikleri kaldırmaz.

Mesajlar ve eklenen metinler yerel yedeğe dahildir. Sohbet eşitlemesi ayrıca açılır. Açıldığında o bölüme eklenecek sonraki mesajlar da buluta gider. Bu durum yerel model ve demo yanıtları için de geçerlidir.

Önceki geçişler uygulanmış Supabase projesinde [0022_assistant_models.sql](../services/api/Database/Migrations/0022_assistant_models.sql) dosyasını SQL Editor’da tek seferde çalıştır. Bu geçiş yalnızca eşitlenen sohbetlerin biçim denetimini genişletir. Kişisel anahtar veya model kurulumu gerektirmez.
