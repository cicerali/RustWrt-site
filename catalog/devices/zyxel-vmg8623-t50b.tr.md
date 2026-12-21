## Başlamadan önce

- İnternet ayarlarınızı not alın (PPPoE kullanıcı adı ve şifresi, sağlayıcınız kullanıyorsa VLAN): RustWrt'te tekrar
  gireceksiniz.
- Ethernet portu olan bir bilgisayar ve kablo gerekir.
- Kurulum, router'ın iki firmware bölümünden birindeki orijinal yazılımın yerine geçer. Diğer bölümde orijinal yazılım
  kalır; geri dönüş aşağıda anlatılıyor.

## Kurulum: orijinal web sayfasından (en kolayı)

Bu yöntem, dosyanın yalnızca biçimini kontrol eden, üretici imzası aramayan orijinal yazılımlarda çalışır. TurkNet'in
`V5.50(ABPM.7.3)F0` sürümü bunlardan biridir. İmza kontrol eden sürümler dosyayı reddeder; o durumda aşağıdaki kurulum
aracını kullanın.

1. Bu router için **kurulum dosyasını** (`zyxel-vmg8623-t50b-…-tclinux.trx`) indirin.
2. Orijinal web sayfasını açın. Firmware yükseltme sayfasını (**Bakım** menüsünde) bulun ve dosyayı yükleyin.
3. Router dosyayı yazar ve RustWrt ile yeniden başlar.

## Kurulum: kurulum aracıyla (her orijinal yazılımda)

Router'ın açılış yükleyicisi, açıldıktan sonraki ilk saniyelerde ağdan firmware alabilir. **Kurulum aracı**
(`zyxel-multiboot.py`) dosyayı ona gönderir. Python 3 dışında bir şey gerekmez.

1. Bilgisayarı bir **LAN** portuna bağlayın (WAN'a değil). Bilgisayarın Ethernet bağdaştırıcısına sabit bir adres verin,
   örneğin `192.168.1.2`, alt ağ maskesi `255.255.255.0`.
2. Aracı başlatın:
   - **Windows:** `python zyxel-multiboot.py --iface-ip 192.168.1.2 --file zyxel-vmg8623-t50b-…-tclinux.trx`
   - **Linux ve macOS:** `python` yerine `python3` yazın.
3. Router'ı kapatın, 3 saniye bekleyin ve açın.
4. Yaklaşık 25 saniye bekleyin. **Power** ve **Internet** ışıkları birlikte yanıp sönmeye başlayınca dosya yazılmıştır.
5. Aracın durduğundan emin olun: 3 dakika sonra kendisi durur, Ctrl+C ile daha önce durdurabilirsiniz. Bir sonraki
   açılışta hâlâ çalışıyorsa diğer bölüme de yazar.
6. Router'ı bir kez daha kapatıp açın. Bilgisayarın bağdaştırıcısını yeniden otomatiğe (DHCP) alın.

## İlk açılış

**http://192.168.1.1** adresini açın. RustWrt sizden bir şifre belirlemenizi ister; varsayılan şifre yoktur. Tarayıcı
router'ın kendi sertifikası için uyarı verebilir; bu bir ev router'ında beklenen bir durumdur.

Sağlayıcınızın modemi ya da başka bir router zaten `192.168.1.x` kullanıyorsa, WAN portunu bağlamadan **önce**
**Yerel Ağ** sayfasından RustWrt'in adresini değiştirin.

## Güncellemeler

Router'ın sayfasında **Sistem → Yazılım güncelleme** bölümüne gidin ve **güncelleme dosyasını**
(`zyxel-vmg8623-t50b-…-sysupgrade.bin`) yükleyin. Dosya, hiçbir şey yazılmadan önce kontrol edilir ve ayarlarınız korunur.

## Orijinal yazılıma dönüş

Kurulum aracını yukarıdaki gibi, RustWrt dosyası yerine Zyxel'in resmi firmware dosyasıyla (`.bin`) kullanın. Geçişte
router'daki ayarlar sıfırlanır. Önce **Sistem → Yedek** bölümünden yedek alın; geri dönerseniz geri yüklersiniz.
