## Before you start

- RustWrt is installed **from OpenWrt**. If the router still runs Xiaomi's firmware, first install OpenWrt by
  following [OpenWrt's page for this router](https://openwrt.org/toh/xiaomi/mi_router_4a_gigabit_edition). A direct
  install from Xiaomi's firmware is being worked on.
- This router has no easy recovery: if an install fails, bringing it back needs a serial adapter. Follow the steps
  exactly and check the file's SHA-256 before you install.
- You need a PC that can reach OpenWrt over SSH (`ssh root@192.168.1.1`).

## Install from OpenWrt

1. Download the **install file** (`xiaomi-mi-4a-gigabit-…-uImage`) for this router.
2. Copy it to the router's `/tmp`:
   `scp -O xiaomi-mi-4a-gigabit-…-uImage root@192.168.1.1:/tmp/rustwrt.uImage`
3. On the router (`ssh root@192.168.1.1`), compare the checksum with the one on this page:
   `sha256sum /tmp/rustwrt.uImage`
4. Install it without keeping OpenWrt's settings: `sysupgrade -F -n /tmp/rustwrt.uImage`
5. Wait about two minutes. The router restarts into RustWrt.

## First start

Open **http://192.168.1.1**. RustWrt asks you to choose a password; there is no default one. Your browser may warn
about the router's own certificate; that is expected on a home router.

## Updates

On the router's page, go to **System → Firmware update** and upload the **update file**
(`xiaomi-mi-4a-gigabit-…-sysupgrade.bin`). It is checked before anything is written, and your settings are kept.

## Back to OpenWrt

Recovery goes through the router's boot loader: a serial adapter and its TFTP menu, with OpenWrt's image for this
router from downloads.openwrt.org.
