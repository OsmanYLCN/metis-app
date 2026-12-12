# Paket 8 · Kişisel çalışma alanı

12 Aralık 2026 · Windows v0.61.0 · SQLite 25

## Görünümü ayarla

**Genel bakış → Kartları düzenle** bölümünde kartları sürükle veya ok düğmeleriyle taşı. Görmek istediğin kartları işaretle. On karttan en az biri açık kalır. Aylık finans özeti ve aktif projeler ilk açılışta gizlidir.

**Ayarlar** bölümünden açılış sayfasını, temayı, ekran yoğunluğunu, varsayılan analiz dönemini ve kart düzenini seçebilirsin. Bu tercihler aynı Windows profilinde Metis hesapları arasında ortaktır. Eşitleme ve veri yedeği bu tercihleri içermez. Hesap değişince gezinme geçmişi temizlenir.

## Klavyeyle çalış

| Kısayol | İşlev |
| --- | --- |
| Ctrl+K | Arama ve komut paletini aç veya kapat |
| > ayarlar | Palette yalnızca komutları ara ve Ayarlar'a git |
| ↑ / ↓ ve Enter | Sonuç seç ve aç |
| Ctrl+Shift+A | Hızlı ekle penceresini aç |
| Esc | Açık pencereyi kapat |
| Alt+← / Alt+→ | Geri veya ileri git |

Arama açık hesaba ait yerel görevleri, notları, projeleri, hedefleri, etkinlikleri, finans kayıtlarını, alışkanlık ve rutinleri, dosyaları, klasörleri, otomasyonları ve sohbet başlıklarını kapsar. Dosya içeriği ve sohbet mesajları taranmaz. Tür düğmeleriyle sonuçları daraltabilirsin. Komutlar oturum olmadan da bulunabilir.

## Sayfadan ayrılmadan kayıt oluştur

**Hızlı ekle** ile görev, not, proje, hedef veya etkinlik seç. Görev için tarih ve öncelik verebilir, notu sabitleyebilirsin. Etkinliğin tüm gün sürmesi için iki saat alanını da boş bırak. Kaydettikten sonra yeni bir kayıt ekleyebilir veya **Kaydı aç** ile ayrıntılara gidebilirsin.

Görev başlığı, plan bilgisi ve oluşturma kuyruğu tek SQLite işleminde yazılır. Her kayıt kendi modülünün mevcut eşitleme ve yedekleme kurallarını izler. Açık bir düzenleme varsa görünümü yenilemeden önce kaydet.

## Analizleri oku

**Analizler** ekranında bitiş ayını ve 3, 6 veya 12 aylık dönemi seç. Dönem gelirini, giderini ve netini incele. Son ayın gideri bir önceki ayla karşılaştırılır. İçinde bulunduğun ayın verisi henüz tamamlanmamış olabilir. **Aylık döküm ve kategori payları** altında bir aya basarak Finans ekranına geçebilirsin. Görev, proje ve hedef göstergeleri güncel durumu yansıtır.

## Doğrulama

- `npm.cmd run build` TypeScript ve Vite arayüz derlemesini çalıştırır.
- `npm.cmd run test:package8-ui` yerel Edge üzerinde örnek oturum ve masaüstü yanıtlarıyla gezinme, arama, kart düzeni, hızlı kayıt ve dönem seçimini sınar.
- Rust tarafındaki `global_search` testleri geçici SQLite verisiyle hesap ayrımını, aramayı ve planlı görev oluşturmayı kontrol eder.

Bu paket yeni bir SQL dosyası veya harici servis gerektirmez. Canlı bulut bağlantıları, Windows kurulumu ve iki fiziksel cihazdaki son kontrol bu testlerin kapsamı dışındadır.
