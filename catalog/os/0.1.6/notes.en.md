Reliable 5 GHz Wi-Fi on the Xiaomi Mi Router 4A Gigabit Edition.

**Fixed:** after several days of uptime, the Mi 4A's 5 GHz radio (MT7612E) could occasionally hit a transmit hang and
trigger a driver hardware restart; due to a missing queue-wake call in the `mt76x02` kernel driver (upstream Linux
commit `524ef4b42b40`), its 5 GHz transmit queues stayed permanently stalled afterwards so clients could no longer
connect until a reboot (even restarting Wi-Fi did not clear it). The driver now wakes the transmit queues once recovery
finishes so 5 GHz recovers automatically.

**If you have a Zyxel VMG8623-T50B or a Bullet M2:** nothing changes for you in this release.

**Updating:** on System → Firmware update, check for updates and install this release when it is offered; your settings
are kept.
