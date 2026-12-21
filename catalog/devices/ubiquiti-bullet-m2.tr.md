## Başlamadan önce

- Kurulum, telsizin ağdan firmware alan kurtarma modu üzerinden yapılır. Hem Ubiquiti'nin airOS'undan hem de
  OpenWrt'den çalışır. **Telsizin ayarlarını siler.**
- Ethernet portu olan bir bilgisayar ve telsizin PoE adaptörü gerekir.

## Kurulum

1. Bu telsiz için **kurulum dosyasını** (`ubiquiti-bullet-m2-…-factory.bin`) indirin.
2. Bilgisayarın Ethernet bağdaştırıcısına `192.168.1.11` sabit adresini, `255.255.255.0` maskesiyle verin. Bilgisayarı
   PoE adaptörünün **LAN** tarafına bağlayın.
3. Telsizin reset düğmesine basılı tutarak gücü verin. Sinyal LED'leri sırayla yanana kadar basılı tutun, sonra
   bırakın.
4. Dosyayı bilgisayardan gönderin:
   - **Windows:** `curl.exe -T ubiquiti-bullet-m2-…-factory.bin tftp://192.168.1.20/firmware.bin`
   - **Linux ve macOS:** aynı komutu `curl` ile.
5. Telsiz dosyayı kontrol eder, yazar ve yeniden başlar. Yaklaşık iki dakika bekleyin. Sonra bilgisayarın bağdaştırıcısını
   yeniden otomatiğe (DHCP) alın.

## İlk açılış

**http://192.168.1.1** adresini açın. RustWrt sizden bir şifre belirlemenizi ister; varsayılan şifre yoktur. Tarayıcı
telsizin kendi sertifikası için uyarı verebilir; bu beklenen bir durumdur. Çalışma modunu (erişim noktası, istemci,
tekrarlayıcı ya da router) **Çalışma modu** sayfasından seçin.

## Güncellemeler

Telsizin sayfasında **Sistem → Yazılım güncelleme** bölümüne gidin ve **güncelleme dosyasını**
(`ubiquiti-bullet-m2-…-sysupgrade.bin`) yükleyin. Dosya, hiçbir şey yazılmadan önce kontrol edilir ve ayarlarınız korunur.

## airOS'a ya da OpenWrt'ye dönüş

Yukarıdaki kurtarma adımlarını diğer sistemin factory dosyasıyla uygulayın.
