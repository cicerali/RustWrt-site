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
  apps/<id>/             an app: app.toml (its store category is set here by hand); <version>/release.toml and
                         notes.<lang>.md per version
  keys/                  the public keys routers trust (firmware, apps)
v1/                      the signed catalogue routers read, generated from catalog/ (never edited by hand)
site/                    stylesheet, icon, images, Cloudflare headers: copied as they are
tools/                   the code: lib.mjs (rules), build.mjs (pages), catalog.mjs (sign, check),
                         publish.mjs (a release), check.mjs (tests), serve.mjs (local preview)
```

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
