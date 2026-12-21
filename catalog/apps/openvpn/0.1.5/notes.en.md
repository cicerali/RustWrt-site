The first public release. It connects the router to your VPN provider, so every device on your network uses the VPN
with nothing to set up on it.

- **Setup:** use the `.ovpn` profile your provider gives you, with a user name and password if it needs them.
- **What goes through the VPN:** all internet traffic, or only the networks the server names.
- **Kill switch:** when it is on and the VPN drops, the devices have no internet until it is back.
- **Inside:** OpenVPN 2.7.9 (GPL-2.0) with Mbed TLS 4.1.2 (Apache-2.0). Their source code is published with this
  release.
