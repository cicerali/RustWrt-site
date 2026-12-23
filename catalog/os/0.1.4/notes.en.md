Games and video calls stay smooth while someone else downloads (Mi 4A and Zyxel VMG8623-T50B).

**New: "Smooth internet for gaming and video calls" (SQM)**, a card on the Internet page. When the connection is full, everything else waits behind the big
download. With SQM the router keeps that waiting line short and shares the speed fairly between your devices.
- **Leave the speeds empty** and the router finds your line's speed by itself and follows it when it changes. For that it
  sends small test packets to public DNS servers (Cloudflare, Google, Quad9, OpenDNS), only while the line is busy.
- A big upload can be slow for its first few seconds while the router checks the speed again.
- It is **off** until you switch it on.

**Know before you switch it on:** the router's processor then handles every packet, so very fast lines get slower. The Mi 4A
manages about 220 Mbit/s with SQM, by cable. On a line of about 860 Mbit/s the delay added by a full download fell from 18 to 2-3 ms, and the
speed to about 220 Mbit/s. It is made for lines up to about 250 Mbit/s; on a faster one, switch it on when a game or a call
matters more than the download.

**Zyxel VMG8623-T50B:** SQM has not been tried on this router yet, only in an emulator, and its highest speed with SQM is not
known.

**Bullet M2:** this release brings no new features for it.

**Updating:** on System → Firmware update, check for updates and install this release when it is offered; your settings are
kept.
