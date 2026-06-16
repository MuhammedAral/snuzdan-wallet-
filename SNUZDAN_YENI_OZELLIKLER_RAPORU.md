# Snuzdan — Yapay Zeka Entegrasyonları ve Kaldıraçlı İşlem Modülü Geliştirme Raporu

Bu raporda, Snuzdan Kişisel Finans uygulamasına sıfırdan bizim eklediğimiz modüller, yaptığımız geliştirmeler ve kullandığımız tüm teknolojiler temel ve anlaşılır düzeyde özetlenmiştir.

---

## 🚀 1. BİZ NELER YAPTIK? (3 Ana Geliştirme)

Sisteme tamamen bizim tarafımızdan tasarlanan ve kodlanan 3 temel özellik eklenmiştir:

### 🎤 A. Telegram Botu ile Sesli ve Metinsel İşlem Girişi
Kullanıcıların harcamalarını el ile girmek yerine Telegram üzerinden pratik bir şekilde ekleyebilmesi sağlandı.
* **Nasıl Çalışıyor?** 
  * Kullanıcı `@snuwallet_bot` botuna sesli mesaj atar (Örn: *"Bugün markete 250 TL verdim"* veya *"100 dolarlık Bitcoin aldım"*) ya da metin olarak yazar.
  * Bot, bu ses dosyasını (`.ogg`/`.mp3` formatında) Telegram sunucularından çeker ve veriyi Base64 formatına dönüştürür.
  * Ardından ses kaydı (veya metin), yapay zekaya gönderilerek otomatik olarak analiz edilir.
  * Yapay zeka bu konuşmadan tutarı, para birimini, harcama kategorisini ve işlem tarihini ayrıştırarak veritabanına otomatik olarak kaydeder.
  * Bot, kullanıcıya *"İşlem Başarıyla Kaydedildi"* şeklinde bir özet rapor mesajı gönderir.

### 📸 B. Web Arayüzünden Fiş / Fatura Tarama (Yapay Zeka Destekli OCR)
Kullanıcıların fatura ve fişlerini taratarak harcamalarını tek tıkla sisteme aktarması sağlandı.
* **Nasıl Çalışıyor?**
  * Kullanıcı web arayüzünde bulunan yükleme alanına fişin fotoğrafını (veya PDF formatını) yükler.
  * Uygulama bu dosyayı okuyarak yapay zekaya iletir.
  * Yapay zeka fiş görselini tarayarak (OCR işlemiyle) fişin üzerindeki toplam tutarı, tarihi, harcama yerini (açıklama) ve para birimini otomatik bulur.
  * Bulduğu verileri doğrudan Snuzdan veritabanına gider işlemi olarak ekler.

### 📈 C. Kaldıraçlı (Futures) İşlem Modülü
Kullanıcıların kripto ve hisse senedi yatırımlarında kaldıraçlı (vadeli) işlemlerini de takip edebileceği profesyonel bir finansal modül eklendi.
* **Nasıl Çalışıyor?**
  * Kullanıcı arayüzden işlem yönünü (**LONG** veya **SHORT**), kaldıraç oranını (**1x - 125x** arası) ve teminat (Margin) tutarını belirleyerek pozisyon açar.
  * Sistem, giriş fiyatı ve kaldıraç oranına göre otomatik olarak **Likidasyon (Liq) Fiyatını** hesaplar.
  * Canlı fiyat verileri kullanılarak kullanıcının gerçekleşmemiş kâr/zarar (**PnL**) durumu anlık olarak güncellenir.
  * Eğer fiyat likidasyon seviyesine ulaşırsa, pozisyon otomatik olarak **LIQUIDATED** (tasfiye edildi) durumuna düşer.

---

## 🛠️ 2. HANGİ TEKNOLOJİLERİ KULLANDIK?

Projeyi ayağa kaldırmak ve yeni özellikleri entegre etmek için kullandığımız temel teknolojiler şunlardır:

* **Google Gemini API (`gemini-flash-latest`):** Çok modlu (multimodal) yapay zeka entegrasyonu. Hem Telegram'dan gelen ses kayıtlarını dinleyip anlamak hem de web sitesine yüklenen fiş/fatura fotoğraflarını okumak (OCR) için kullanıldı.
* **Ngrok & Localhost.run (Tünelleme Servisleri):** Yerel bilgisayarımızda (`localhost`) çalışan uygulamayı güvenli bir şekilde internete açmak için kullanıldı. Bu sayede Telegram sunucuları, kullanıcının bota attığı mesajları bilgisayarımızda çalışan uygulamaya anında yönlendirebildi.
* **Telegram Bot API:** Telegram `@snuwallet_bot` botunun kullanıcılarla mesajlaşmasını ve atılan ses/fotoğraf dosyalarının uygulamamız tarafından indirilmesini sağladı.
* **Laravel 11 & React JS (Inertia.js & TypeScript):** Uygulamanın temel iskeleti. Arka planda Laravel veritabanı işlemlerini, API rotalarını ve iş mantığını yönetirken; ön yüzde React dinamik, modern ve kullanıcı dostu arayüzleri sundu.
* **Laravel Reverb (WebSockets):** Kaldıraçlı işlemlerin fiyatlarını ve kâr/zarar (PnL) oranlarını arayüzde sayfayı yenilemeye gerek kalmadan anlık (real-time) güncellemek için kullanıldı.
* **Binance & Yahoo Finance APIs:** Kripto paralar ve hisse senetleri için anlık fiyat verilerini çeken canlı fiyat sağlayıcılar.
* **PostgreSQL 16 & Redis:** Verilerin güvenli saklanması (PostgreSQL) ve anlık fiyat verilerinin önbelleğe alınarak sistemin hızlı çalışması (Redis) sağlandı.
