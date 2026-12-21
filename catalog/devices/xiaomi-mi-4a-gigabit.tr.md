## Başlamadan önce

- RustWrt **OpenWrt üzerinden** kurulur. Router hâlâ Xiaomi'nin yazılımını çalıştırıyorsa önce
  [OpenWrt'nin bu router için sayfasını](https://openwrt.org/toh/xiaomi/mi_router_4a_gigabit_edition) izleyerek
  OpenWrt kurun. Xiaomi yazılımından doğrudan kurulum üzerinde çalışılıyor.
- Bu router'ın kolay bir kurtarma yolu yoktur: kurulum yarıda kalırsa geri getirmek için seri adaptör gerekir.
  Adımları aynen izleyin ve kurmadan önce dosyanın SHA-256 özetini kontrol edin.
- OpenWrt'ye SSH ile bağlanabilen bir bilgisayar gerekir (`ssh root@192.168.1.1`).

## OpenWrt'den kurulum

1. Bu router için **kurulum dosyasını** (`xiaomi-mi-4a-gigabit-…-uImage`) indirin.
2. Dosyayı router'ın `/tmp` klasörüne kopyalayın:
   `scp -O xiaomi-mi-4a-gigabit-…-uImage root@192.168.1.1:/tmp/rustwrt.uImage`
3. Router'da (`ssh root@192.168.1.1`) özeti bu sayfadakiyle karşılaştırın:
   `sha256sum /tmp/rustwrt.uImage`
4. OpenWrt ayarlarını korumadan kurun: `sysupgrade -F -n /tmp/rustwrt.uImage`
5. Yaklaşık iki dakika bekleyin. Router RustWrt ile yeniden başlar.

## İlk açılış

**http://192.168.1.1** adresini açın. RustWrt sizden bir şifre belirlemenizi ister; varsayılan şifre yoktur. Tarayıcı
router'ın kendi sertifikası için uyarı verebilir; bu bir ev router'ında beklenen bir durumdur.

## Güncellemeler

Router'ın sayfasında **Sistem → Yazılım güncelleme** bölümüne gidin ve **güncelleme dosyasını**
(`xiaomi-mi-4a-gigabit-…-sysupgrade.bin`) yükleyin. Dosya, hiçbir şey yazılmadan önce kontrol edilir ve ayarlarınız korunur.

## OpenWrt'ye dönüş

Geri dönüş router'ın açılış yükleyicisi üzerinden yapılır: seri adaptör ve onun TFTP menüsü ile, downloads.openwrt.org
adresindeki bu router'a ait OpenWrt dosyası kullanılır.
