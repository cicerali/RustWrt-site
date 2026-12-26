Xiaomi Mi Router 4A Gigabit Edition için daha kararlı 5 GHz Wi-Fi.

**Düzeltilen:** birkaç günlük kesintisiz kullanımdan sonra Mi 4A'nın 5 GHz radyosu (MT7612E) arada bir iletim takılması
yaşayıp sürücü içi donanım sıfırlaması tetikleyebiliyordu; `mt76x02` çekirdek sürücüsündeki eksik kuyruk uyandırma
çağrısı (upstream Linux `524ef4b42b40`) nedeniyle 5 GHz gönderim kuyrukları sıfırlama sonrasında kalıcı olarak kilitli
kalıyor ve cihaz yeniden başlatılmadan (Wi-Fi yeniden başlatılsa bile) 5 GHz'e tekrar bağlanılamıyordu. Sürücü artık
sıfırlama bitince gönderim kuyruklarını uyandırıyor ve 5 GHz kendiliğinden toparlanıyor.

**Routerınız Zyxel VMG8623-T50B ya da Bullet M2 ise** bu sürüm sizin için bir şey değiştirmez.

**Güncelleme:** Sistem → Firmware güncelleme'de güncellemeleri kontrol edin ve önerilen bu sürümü kurun; ayarlarınız
korunur.
