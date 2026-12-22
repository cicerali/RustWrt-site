Updates from the router itself: new firmware and apps come to you, nothing to download by hand.

**New:**
- **Firmware updates on System → Firmware update.** Once a day the router reads the signed list of releases on the
  download site. When a newer RustWrt is published for your router, the page shows it with its notes, and one button
  downloads, checks and installs it. Your settings are kept. Uploading an update file by hand still works.
- **The app store** (Zyxel VMG8623-T50B and Mi 4A): a page of the apps published for your router, with shelves, search,
  screenshots and notes. Install or update an app with one button, or all updates at once with **Update all**. An update
  that adds a new port, command or DNS hook still asks you first.
- **Update settings** (in either place): turn the daily check off, or read the lists from another address. They are
  part of the router's settings, and a change is confirmed like any other.

**Safety:** the lists and every file are signed, and the router checks the signature, the size and the checksum
before it installs anything. An older or replayed list is refused.

**Updating:** from a router running 0.1.1, upload the update file on System → Firmware update; your settings are
kept. From this release on, the router offers the next ones itself.
