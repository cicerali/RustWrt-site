## Before you start

- The install goes through the radio's recovery mode, which takes a firmware over the network. It works from Ubiquiti's
  airOS and from OpenWrt alike. **It erases the radio's settings.**
- You need a PC with an Ethernet port, and the radio's PoE adapter.

## Install

1. Download the **install file** (`ubiquiti-bullet-m2-…-factory.bin`) for this radio.
2. Give the PC's Ethernet adapter the fixed address `192.168.1.11`, mask `255.255.255.0`. Connect it to the PoE
   adapter's **LAN** side.
3. Hold the radio's reset button and power it on. Keep holding until the signal LEDs light in turns, then let go.
4. Send the file from the PC:
   - **Windows:** `curl.exe -T ubiquiti-bullet-m2-…-factory.bin tftp://192.168.1.20/firmware.bin`
   - **Linux and macOS:** the same command with `curl`.
5. The radio checks the file, writes it and restarts. Wait about two minutes. Then set the PC's adapter back to
   automatic (DHCP).

## First start

Open **http://192.168.1.1**. RustWrt asks you to choose a password; there is no default one. Your browser may warn
about the radio's own certificate; that is expected. Choose the operating mode (access point, client, repeater or
router) on the **Operating mode** page.

## Updates

On the radio's page, go to **System → Firmware update** and upload the **update file**
(`ubiquiti-bullet-m2-…-sysupgrade.bin`). It is checked before anything is written, and your settings are kept.

## Back to airOS or OpenWrt

Use the recovery steps above with the other system's factory image.
