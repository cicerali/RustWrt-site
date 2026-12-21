## Before you start

- Take a note of your internet settings (PPPoE user name and password, VLAN if your provider uses one): you will enter
  them again in RustWrt.
- You need a PC with an Ethernet port and a cable.
- Installing replaces the stock firmware in one of the router's two firmware banks. The other bank keeps a stock
  firmware, and the way back is described below.

## Install: from the stock web page (simplest)

This works on stock firmware that checks only the file's format and not a vendor signature. TurkNet's
`V5.50(ABPM.7.3)F0` is one of them. Firmware that checks a signature refuses the file; in that case, use the install
tool below.

1. Download the **install file** (`zyxel-vmg8623-t50b-…-tclinux.trx`) for this router.
2. Open the stock web page. Find its firmware upgrade page (under **Maintenance**) and upload the file.
3. The router writes it and restarts into RustWrt.

## Install: with the install tool (any stock firmware)

The router's boot loader takes a firmware over the network during its first seconds after power-on. The **install tool**
(`zyxel-multiboot.py`) sends it. It needs Python 3 and nothing else.

1. Connect the PC to a **LAN** port (not WAN). Give the PC's Ethernet adapter a fixed address, for example
   `192.168.1.2`, mask `255.255.255.0`.
2. Start the tool:
   - **Windows:** `python zyxel-multiboot.py --iface-ip 192.168.1.2 --file zyxel-vmg8623-t50b-…-tclinux.trx`
   - **Linux and macOS:** use `python3` in place of `python`.
3. Turn the router off, wait 3 seconds, and turn it on.
4. Wait about 25 seconds. When the **Power** and **Internet** lights blink together, the image is written.
5. Make sure the tool has stopped: it stops by itself after 3 minutes, and Ctrl+C stops it sooner. If it still runs at
   the next start, it writes the other bank as well.
6. Turn the router off and on once more. Set the PC's adapter back to automatic (DHCP).

## First start

Open **http://192.168.1.1**. RustWrt asks you to choose a password; there is no default one. Your browser may warn
about the router's own certificate; that is expected on a home router.

If your provider's modem or another router already uses `192.168.1.x`, change RustWrt's address on the **Local Network**
page **before** you connect the WAN port.

## Updates

On the router's page, go to **System → Firmware update** and upload the **update file**
(`zyxel-vmg8623-t50b-…-sysupgrade.bin`). It is checked before anything is written, and your settings are kept.

## Back to the stock firmware

Use the install tool as above, with the official Zyxel firmware file (`.bin`) instead of RustWrt's. The settings on
the router are reset when you switch. Take a backup on **System → Backup** first, to restore it if you come back.
