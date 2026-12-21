# RustWrt downloads

The public download site for **RustWrt**, a small router operating system written in Rust. It runs on these routers:

- Zyxel VMG8623-T50B
- Xiaomi Mi Router 4A Gigabit
- Ubiquiti Bullet M2

This repository holds three things:

- **The site's code:** a static site built with Svelte and served by Cloudflare Pages. It lists the supported routers,
  the firmware releases and the optional apps, each with its release notes and the routers it fits.
- **The catalogue:** signed JSON files under `v1/`. The site reads them, and later the routers do too, to offer updates.
- **The downloads:** firmware images and app packages are attached to this repository's
  [Releases](https://github.com/cicerali/RustWrt-site/releases).

Nothing here is secret: no signing key and no source of the OS. The firmware and the app packages are built and
signed elsewhere, then published here.

## Status

Being set up. The design is in RustWrt's `docs/58-downloads-and-updates.md`.

## License

The site's code is under MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`). The firmware and the apps carry their
own licenses, which are named on the site and in each release.
