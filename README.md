# RustWrt downloads

The public download site for **RustWrt**, a small router operating system written in Rust. It serves the firmware for
each supported router and the optional apps, with release notes, install guides and checksums. Routers running RustWrt
will read the same signed catalogue to offer updates.

Nothing here is secret: no signing key and no source of the OS. Firmware and apps are built and signed in their own
repositories, then published here. The files are this repository's
[Releases](https://github.com/cicerali/RustWrt-site/releases), and the site is on Cloudflare Pages.

The design is in RustWrt's `docs/58-downloads-and-updates.md`.

## Layout

```
catalog/                 the source of everything, edited by hand or by tools/publish.mjs
  site.toml              the site's address; the catalogue's sequence and expiry (written by catalog.mjs sign)
  devices/<board>.toml   a router: name, ABI, app store, specs; <board>.<lang>.md is its install guide
  os/<version>/          an OS release: release.toml (files, boards, channel) and notes.<lang>.md
  apps/<id>/             an app: app.toml (written by publish.mjs from its manifest), store.toml and media/ (the
                         store's listing, by hand), <version>/release.toml and notes.<lang>.md per version
  keys/                  the public keys routers trust (firmware, apps)
v1/                      the signed catalogue routers read, generated from catalog/ (never edited by hand)
site/                    stylesheet, icon, images, Cloudflare headers: copied as they are
tools/                   the code: lib.mjs (rules), build.mjs (pages), catalog.mjs (sign, check),
                         publish.mjs (a release), check.mjs (tests), serve.mjs (local preview)
```

## An app's listing in the store

`catalog/apps/<id>/store.toml` is the store's own listing of an app, written by hand (`publish.mjs` never touches it;
a new app needs one before it is published):

```toml
category = "privacy"              # network, privacy, vpn, storage, tools or other (tools/lib.mjs CATEGORIES)
icon = "media/icon.png"           # optional

[[screenshots]]                   # optional, at most 6, in the order shown
file = "media/settings-tr.png"
lang = "tr"                       # optional: shown only to that language (else to every language)
caption.en = "The settings page"
caption.tr = "Ayarlar sayfası"
```

The pictures are PNG or WebP files in the app's `media/` folder (tools/lib.mjs `MEDIA`): a square icon of 64 to 512 px
and at most 16 KB (256 px is sharp everywhere), screenshots of at most 2000 px on a side and 400 KB. Keep the icon's
source (`media/icon.svg`) next to it. `catalog.mjs sign` publishes them under `v1/media/<id>/`, named after their
content, and the catalogue names them with their size. They are decoration: the browser of whoever opens a router's
store loads them from this site (the router passes only their addresses on, without a referrer), while the install
trusts only the signed catalogue and the signed package.

## Commands

Node 22 or newer; `npm ci` once.

```bash
node tools/check.mjs                 # the tests, the catalogue's signatures, the build, the links
node tools/build.mjs && npm run serve   # the site at http://localhost:8090

# a release (keys stay on the machine that runs this)
node tools/publish.mjs os  --version 0.1.2 --rustwrt ../RustWrt --images ../RustWrt/build
node tools/publish.mjs app --id adblock --version 0.1.6 --apps ../RustWrt-apps --rustwrt ../RustWrt
node tools/catalog.mjs sign --firmware-key <file> --app-key <file>
```

`publish.mjs`:
1. Checks every file with RustWrt's own tools: board, version, signature, CRC.
2. Creates the GitHub Release (`os-<version>` or `app-<id>-<version>`) with the files, `SHA256SUMS` and the GPL
   sources, and confirms that each upload arrived intact.
3. Writes the catalogue entry.

`--dry-run` checks everything and writes nothing.

A push to `main` runs the checks and deploys the site (`.github/workflows/deploy.yml`). The workflow needs two
repository secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## License

The site's code is under MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`). The firmware and the apps carry their
own licenses, which are named on the site and in each release.
