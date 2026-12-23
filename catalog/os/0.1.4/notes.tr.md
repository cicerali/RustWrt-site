Başkası indirme yaparken oyunlar ve görüntülü görüşmeler akıcı kalır (Mi 4A ve Zyxel VMG8623-T50B).

**Yeni: "Oyun ve görüntülü görüşme için akıcı internet" (SQM)**, İnternet sayfasında bir kart. Hat dolduğunda diğer her şey büyük indirmenin arkasında bekler. SQM ile
router bu bekleme sırasını kısa tutar ve hızı cihazlarınız arasında adil paylaştırır.
- **Hızları boş bırakın:** router hattınızın hızını kendisi bulur ve değiştiğinde ona uyar. Bunun için, yalnızca hat
  yoğunken, herkese açık DNS sunucularına (Cloudflare, Google, Quad9, OpenDNS) küçük deneme paketleri gönderir.
- Büyük bir yükleme, router hızı yeniden denerken ilk birkaç saniye yavaş olabilir.
- Siz açana kadar **kapalıdır**.

**Açmadan önce bilin:** SQM açıkken her paketi routerın işlemcisi işler, bu yüzden çok hızlı hatlar yavaşlar. Mi 4A, SQM ile
kabloda yaklaşık 220 Mbit/s'e ulaşır. Yaklaşık 860 Mbit/s'lik bir hatta, tam hızda indirmenin eklediği gecikme 18 ms'den 2-3 ms'ye,
hız ise yaklaşık 220 Mbit/s'e indi. SQM yaklaşık 250 Mbit/s'e kadar olan hatlar içindir; daha hızlı bir hatta, oyun ya da
görüşme indirmeden önemli olduğunda açın.

**Zyxel VMG8623-T50B:** SQM bu routerda henüz denenmedi, yalnızca emülatörde çalıştırıldı; SQM ile ulaşabileceği en yüksek hız
bilinmiyor.

**Bullet M2:** bu sürüm ona yeni bir özellik getirmiyor.

**Güncelleme:** Sistem → Firmware güncelleme'de güncellemeleri kontrol edin ve önerilen bu sürümü kurun; ayarlarınız korunur.
