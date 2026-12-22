// Shared code of the site tools: load and check the catalogue's source data (catalog/), the rules for which app fits
// which router, versions, hashing and the catalogue signature. Design: RustWrt docs/58-downloads-and-updates.md.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseToml } from 'smol-toml';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CATALOG = path.join(ROOT, 'catalog');
export const LANGS = ['en', 'tr'];
export const GITHUB_REPO = 'cicerali/RustWrt-site';

// ---- small helpers ----

export function fail(msg) {
  throw new Error(msg);
}

export function readToml(file) {
  try {
    return parseToml(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    fail(`${path.relative(ROOT, file)}: ${e.message}`);
  }
}

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);

export function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** A text in every language: `{en, tr}` with English as the fallback. */
function texts(v, where) {
  if (typeof v === 'string') return { en: v };
  if (!v || typeof v.en !== 'string') fail(`${where}: needs an English text (en)`);
  return Object.fromEntries(LANGS.filter((l) => typeof v[l] === 'string').map((l) => [l, v[l]]));
}

/** Markdown files `<base>.<lang>.md`, English required unless `optional`. */
function markdownFiles(base, where, optional = false) {
  const out = {};
  for (const l of LANGS) {
    const t = read(`${base}.${l}.md`);
    if (t !== null) out[l] = t.trim() + '\n';
  }
  if (!optional && !out.en) fail(`${where}: missing ${path.relative(ROOT, base)}.en.md`);
  return out;
}

// ---- versions ----

/** `1.2.3`, `1.2.3-rc.1`; build metadata (`+...`) is ignored. Returns null for anything else. */
export function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(v));
  return m ? { nums: [+m[1], +m[2], +m[3]], pre: m[4] ? m[4].split('.') : [] } : null;
}

/** Semver precedence: negative if a < b. */
export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) fail(`not a version: ${!x ? a : b}`);
  for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] - y.nums[i];
  if (!x.pre.length || !y.pre.length) return y.pre.length - x.pre.length;
  for (let i = 0; i < Math.min(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    const [pn, qn] = [/^\d+$/.test(p), /^\d+$/.test(q)];
    if (pn && qn && +p !== +q) return +p - +q;
    if (pn !== qn) return pn ? -1 : 1;
    if (p !== q) return p < q ? -1 : 1;
  }
  return x.pre.length - y.pre.length;
}

export const isReleaseVersion = (v) => /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(String(v));

// ---- the catalogue ----

const FILE_ROLES = ['update', 'install', 'tool', 'source'];
const CHANNELS = ['stable', 'testing'];
/** An app's shelf in the store (`category` in store.toml, docs/58 section 4): the store's choice, not the package's. A
 *  router shows a word it does not know as `other`, so a new one here needs no new firmware; name it in i18n.mjs. */
export const CATEGORIES = ['network', 'privacy', 'vpn', 'storage', 'tools', 'other'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHA = /^[0-9a-f]{64}$/;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;

function checkFile(f, where) {
  for (const k of ['name', 'size', 'sha256', 'url']) if (f[k] === undefined) fail(`${where}: a file without ${k}`);
  if (!NAME.test(f.name)) fail(`${where}: bad file name ${f.name}`);
  if (!Number.isInteger(f.size) || f.size <= 0) fail(`${where}: ${f.name}: bad size`);
  if (!SHA.test(f.sha256)) fail(`${where}: ${f.name}: bad sha256`);
  if (!/^https:\/\//.test(f.url)) fail(`${where}: ${f.name}: the url must be https`);
}

function loadDevices() {
  const dir = path.join(CATALOG, 'devices');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.toml')).map((f) => {
    const d = readToml(path.join(dir, f));
    const where = `devices/${f}`;
    if (d.id !== f.replace(/\.toml$/, '')) fail(`${where}: id must match the file name`);
    for (const k of ['vendor', 'model', 'abi']) if (typeof d[k] !== 'string') fail(`${where}: missing ${k}`);
    if (typeof d.app_store !== 'boolean') fail(`${where}: app_store must be true or false`);
    return {
      id: d.id, vendor: d.vendor, model: d.model, name: `${d.vendor} ${d.model}`, abi: d.abi, app_store: d.app_store,
      order: d.order ?? 99, summary: texts(d.summary, `${where} summary`), specs: d.specs || {}, release: d.release || {},
      measured: d.measured || {}, guide: markdownFiles(path.join(dir, d.id), where),
    };
  }).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

function loadOs(devices) {
  const dir = path.join(CATALOG, 'os');
  if (!fs.existsSync(dir)) return [];
  const boards = new Set(devices.map((d) => d.id));
  return fs.readdirSync(dir).filter((v) => fs.statSync(path.join(dir, v)).isDirectory()).map((v) => {
    const where = `os/${v}`;
    const r = readToml(path.join(dir, v, 'release.toml'));
    if (r.version !== v || !isReleaseVersion(v)) fail(`${where}: version must be the folder name and a plain version`);
    if (!DATE.test(r.date)) fail(`${where}: date must be YYYY-MM-DD`);
    if (!CHANNELS.includes(r.channel)) fail(`${where}: channel must be one of ${CHANNELS.join(', ')}`);
    if (!Number.isInteger(r.apps_api)) fail(`${where}: apps_api must be a number`);
    const tested = r.hardware_tested || [];
    const files = r.files || [];
    for (const f of files) {
      checkFile(f, where);
      if (!FILE_ROLES.includes(f.role)) fail(`${where}: ${f.name}: role must be one of ${FILE_ROLES.join(', ')}`);
      if (f.board !== undefined && !boards.has(f.board)) fail(`${where}: ${f.name}: unknown board ${f.board}`);
      if (f.role !== 'source' && f.board === undefined) fail(`${where}: ${f.name}: needs a board`);
    }
    for (const b of tested) if (!boards.has(b)) fail(`${where}: hardware_tested names an unknown board ${b}`);
    const capabilities = r.capabilities || {};
    return {
      version: v, date: r.date, channel: r.channel, apps_api: r.apps_api, hardware_tested: tested,
      capabilities, files, notes: markdownFiles(path.join(dir, v, 'notes'), where),
      boards: [...new Set(files.filter((f) => f.board).map((f) => f.board))],
    };
  }).sort((a, b) => compareVersions(b.version, a.version));
}

// ---- an app's pictures: an icon and screenshots (RustWrt docs/58 section 4) ----

/** The limits of an app's pictures. They are decoration: the browser of whoever opens the store loads them from this
 *  site (the router only passes their addresses on), and the install trusts only the signed catalogue and package. */
export const MEDIA = {
  /** A square icon, at least 64 px (shown at 40 px; 128 or 256 px looks sharp on every screen). */
  iconMinSide: 64, iconMaxSide: 512, iconMaxBytes: 16 * 1024,
  /** Screenshots of the app's page in the router's UI. */
  screenshots: 6, shotMaxSide: 2000, shotMaxBytes: 400 * 1024,
};

/** The width and height of a PNG or WebP file, or null for anything else. */
export function imageSize(b) {
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.toString('latin1', 12, 16) === 'IHDR') {
    return { type: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  }
  if (b.length >= 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const chunk = b.toString('latin1', 12, 16);
    if (chunk === 'VP8 ') return { type: 'webp', width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return { type: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') return { type: 'webp', width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  }
  return null;
}

/** A picture of the app's folder: a .png or .webp file named in app.toml. */
function picture(dir, file, where) {
  if (typeof file !== 'string' || !/^[a-z0-9][a-z0-9_/-]*\.(png|webp)$/.test(file)) {
    fail(`${where}: ${file}: a .png or .webp file in the app's folder (lowercase letters, digits, - _ /)`);
  }
  const source = path.join(dir, file);
  if (!fs.existsSync(source)) fail(`${where}: ${file} is missing`);
  const bytes = fs.readFileSync(source);
  const size = imageSize(bytes);
  if (!size || `.${size.type}` !== path.extname(file)) fail(`${where}: ${file} is not the PNG or WebP its name says`);
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  return { source, file, bytes: bytes.length, width: size.width, height: size.height, sha256 };
}

/** The icon and screenshots app.toml names, checked against MEDIA. */
function loadPictures(dir, a, where) {
  const icon = a.icon === undefined ? null : picture(dir, a.icon, `${where} icon`);
  if (icon) {
    if (icon.width !== icon.height) fail(`${where}: the icon must be square (${icon.width}x${icon.height})`);
    if (icon.width < MEDIA.iconMinSide || icon.width > MEDIA.iconMaxSide) fail(`${where}: the icon must be ${MEDIA.iconMinSide} to ${MEDIA.iconMaxSide} px`);
    if (icon.bytes > MEDIA.iconMaxBytes) fail(`${where}: the icon is ${icon.bytes} bytes, at most ${MEDIA.iconMaxBytes}`);
  }
  const shots = a.screenshots || [];
  if (shots.length > MEDIA.screenshots) fail(`${where}: at most ${MEDIA.screenshots} screenshots`);
  const screenshots = shots.map((s, i) => {
    const w = `${where} screenshots[${i}]`;
    const p = picture(dir, s.file, w);
    if (Math.max(p.width, p.height) > MEDIA.shotMaxSide) fail(`${w}: at most ${MEDIA.shotMaxSide} px on a side`);
    if (p.bytes > MEDIA.shotMaxBytes) fail(`${w}: ${p.bytes} bytes, at most ${MEDIA.shotMaxBytes}`);
    if (s.lang !== undefined && !LANGS.includes(s.lang)) fail(`${w}: lang must be one of ${LANGS.join(', ')}`);
    return { ...p, lang: s.lang || null, caption: texts(s.caption, `${w} caption`) };
  });
  return { icon, screenshots };
}

/** Where a picture is published, under v1/: named after its content, so that it can be cached for good and a new
 *  picture never mixes with an old catalogue. */
export const mediaPath = (id, p) => `media/${id}/${path.basename(p.file).replace(/\.[a-z]+$/, '')}-${p.sha256.slice(0, 12)}${path.extname(p.file)}`;

/** The screenshots shown in `lang`, in their order: those for that language and those for every language; when there
 *  are none, the English ones. The router's UI uses the same rule (RustWrt ui/src/lib/storeList.ts). */
export function screenshotsFor(screenshots, lang) {
  const shown = screenshots.filter((s) => !s.lang || s.lang === lang);
  return shown.length ? shown : screenshots.filter((s) => s.lang === 'en');
}

/** The pictures of the catalogue: their path under the site's root (`v1/media/...`) -> their source file. */
export function catalogMedia(cat) {
  const out = {};
  for (const a of cat.apps) for (const p of [a.icon, ...a.screenshots].filter(Boolean)) out[`v1/${mediaPath(a.id, p)}`] = p.source;
  return out;
}

function loadApps() {
  const dir = path.join(CATALOG, 'apps');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((id) => fs.statSync(path.join(dir, id)).isDirectory()).map((id) => {
    const where = `apps/${id}`;
    const a = readToml(path.join(dir, id, 'app.toml'));
    if (a.id !== id) fail(`${where}: id must match the folder name`);
    // the folders of an app are its versions, except media/ (its pictures, store.toml)
    const versions = fs.readdirSync(path.join(dir, id)).filter((v) => v !== 'media' && fs.statSync(path.join(dir, id, v)).isDirectory()).map((v) => {
      const w = `${where}/${v}`;
      const r = readToml(path.join(dir, id, v, 'release.toml'));
      if (r.version !== v || !isReleaseVersion(v)) fail(`${w}: version must be the folder name and a plain version`);
      if (!DATE.test(r.date)) fail(`${w}: date must be YYYY-MM-DD`);
      if (!Number.isInteger(r.api)) fail(`${w}: api must be a number`);
      const files = r.files || [];
      if (!files.length) fail(`${w}: no files`);
      for (const f of files) {
        checkFile(f, w);
        if (typeof f.abi !== 'string') fail(`${w}: ${f.name}: needs an abi`);
      }
      const source = r.source || [];
      for (const f of source) checkFile(f, w);
      return {
        version: v, date: r.date, api: r.api, capabilities: r.capabilities || [], files, source,
        notes: markdownFiles(path.join(dir, id, v, 'notes'), w),
      };
    }).sort((x, y) => compareVersions(y.version, x.version));
    if (!versions.length) fail(`${where}: no version`);
    // the store's own listing, written by hand; app.toml is written by publish.mjs from the manifest
    if (!fs.existsSync(path.join(dir, id, 'store.toml'))) fail(`${where}: store.toml is missing (the store's listing: category, icon, screenshots)`);
    const s = readToml(path.join(dir, id, 'store.toml'));
    if (!CATEGORIES.includes(s.category)) fail(`${where}/store.toml: category must be one of ${CATEGORIES.join(', ')}`);
    const { icon, screenshots } = loadPictures(path.join(dir, id), s, `${where}/store.toml`);
    return {
      id, name: texts(a.name, `${where} name`), description: texts(a.description, `${where} description`),
      license: a.license, homepage: a.homepage || null, kind: a.kind || 'service', category: s.category,
      icon, screenshots,
      about: markdownFiles(path.join(dir, id, 'about'), where, true), versions,
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

export function loadCatalog() {
  const site = readToml(path.join(CATALOG, 'site.toml'));
  const devices = loadDevices();
  const os = loadOs(devices);
  const apps = loadApps();
  return { site, devices, os, apps };
}

// ---- the rules: which release and which app fit a router ----

/** The newest OS release for a board on a channel (stable also counts for testing). */
export function latestOs(cat, board, channel = 'stable') {
  return cat.os.find((r) => r.boards.includes(board) && (channel === 'testing' || r.channel === 'stable')) || null;
}

/**
 * Whether an app version runs on a router with a given OS release (docs/58 section 4): the router has an app store,
 * a file for its ABI exists, the app's API is one the firmware supports, the capabilities it asks for are offered.
 */
export function appFits(version, device, osRelease) {
  if (!device.app_store || !osRelease) return false;
  if (!version.files.some((f) => f.abi === device.abi)) return false;
  if (version.api > osRelease.apps_api) return false;
  const offered = osRelease.capabilities[device.id] || [];
  return version.capabilities.every((c) => offered.includes(c));
}

/** The newest version of an app that fits a router, with its latest stable OS. */
export function appForDevice(cat, app, device) {
  const osRel = latestOs(cat, device.id);
  return app.versions.find((v) => appFits(v, device, osRel)) || null;
}

/** The oldest OS version (of a board) an app version needs: the first release with enough API and capabilities. */
export function minimumOs(cat, version, device) {
  const fitting = cat.os.filter((r) => r.boards.includes(device.id) && appFits(version, device, r));
  return fitting.length ? fitting[fitting.length - 1].version : null;
}

// ---- the signed catalogue files (v1/) ----

/** JSON with sorted keys, two-space indent, LF: the exact bytes that are signed. */
export function canonicalJson(v) {
  const sort = (x) => Array.isArray(x) ? x.map(sort)
    : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort(x[k])])) : x;
  return JSON.stringify(sort(v), null, 2) + '\n';
}

export const SIG_CONTEXT = { firmware: 'rustwrt-catalog-v1\0firmware\0', apps: 'rustwrt-catalog-v1\0apps\0' };

const rawPublic = (key) => Buffer.from(crypto.createPublicKey(key).export({ format: 'jwk' }).x, 'base64url');
const keyIdOf = (raw) => crypto.createHash('sha256').update(raw).digest().subarray(0, 8).toString('hex');

/** The `.sig` file: `ed25519 <key id> <base64 signature>`, over the context string followed by the JSON's bytes. */
export function signText(kind, text, privateKeyPem) {
  const key = crypto.createPrivateKey(privateKeyPem);
  const sig = crypto.sign(null, Buffer.concat([Buffer.from(SIG_CONTEXT[kind]), Buffer.from(text)]), key);
  return `ed25519 ${keyIdOf(rawPublic(key))} ${sig.toString('base64')}\n`;
}

/** Public keys from a trusted keys file (`ed25519 <base64> <comment>` lines). */
export function readTrusted(file) {
  return fs.readFileSync(file, 'utf8').split('\n').map((l) => /^ed25519\s+([A-Za-z0-9+/]+={0,2})(?:\s+(.*))?$/.exec(l.trim()))
    .filter(Boolean).map((m) => ({ raw: Buffer.from(m[1], 'base64'), comment: (m[2] || '').trim() }))
    .filter((k) => k.raw.length === 32).map((k) => ({ ...k, id: keyIdOf(k.raw) }));
}

export function verifyText(kind, text, sigLine, trusted) {
  const m = /^ed25519 ([0-9a-f]{16}) ([A-Za-z0-9+/]+={0,2})\n?$/.exec(sigLine);
  if (!m) return { ok: false, why: 'malformed signature file' };
  const k = trusted.find((t) => t.id === m[1]);
  if (!k) return { ok: false, why: `signed by an unknown key ${m[1]}` };
  const pub = crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), k.raw]), format: 'der', type: 'spki' });
  const ok = crypto.verify(null, Buffer.concat([Buffer.from(SIG_CONTEXT[kind]), Buffer.from(text)]), pub, Buffer.from(m[2], 'base64'));
  return ok ? { ok: true, key: k.comment } : { ok: false, why: 'the signature does not match' };
}

/**
 * The files of v1/ (docs/58 section 4), as {path: text}. `sequence` and `expires` come from catalog/site.toml, so the
 * same catalogue always gives the same bytes.
 */
export function catalogFiles(cat) {
  const { sequence, expires } = cat.site.signing;
  const head = { schema: 1, sequence, expires };
  const out = {};
  out['v1/devices.json'] = canonicalJson({
    ...head, devices: cat.devices.map((d) => ({ id: d.id, name: d.name, abi: d.abi, app_store: d.app_store,
      page: `${cat.site.base_url}/devices/${d.id}/` })),
  });
  for (const d of cat.devices) {
    const releases = cat.os.filter((r) => r.boards.includes(d.id)).map((r) => ({
      version: r.version, date: r.date, channel: r.channel, apps_api: r.apps_api,
      capabilities: r.capabilities[d.id] || [], hardware_tested: r.hardware_tested.includes(d.id), notes: r.notes,
      files: r.files.filter((f) => f.board === d.id).map(({ board, ...f }) => f),
      page: `${cat.site.base_url}/firmware/${r.version}/`,
    }));
    out[`v1/firmware/${d.id}.json`] = canonicalJson({ ...head, board: d.id, releases });
  }
  for (const abi of [...new Set(cat.devices.filter((d) => d.app_store).map((d) => d.abi))].sort()) {
    const apps = cat.apps.map((a) => ({
      id: a.id, name: a.name, description: a.description, license: a.license, homepage: a.homepage,
      page: `${cat.site.base_url}/apps/${a.id}/`, category: a.category,
      // relative to v1/: a router resolves them against the address it read the catalogue from
      ...(a.icon ? { icon: { path: mediaPath(a.id, a.icon), width: a.icon.width, height: a.icon.height } } : {}),
      ...(a.screenshots.length ? { screenshots: a.screenshots.map((s) => ({
        path: mediaPath(a.id, s), width: s.width, height: s.height, caption: s.caption, ...(s.lang ? { lang: s.lang } : {}),
      })) } : {}),
      versions: a.versions.filter((v) => v.files.some((f) => f.abi === abi)).map((v) => ({
        version: v.version, date: v.date, api: v.api, capabilities: v.capabilities, notes: v.notes,
        file: (({ abi: _, ...f }) => f)(v.files.find((f) => f.abi === abi)),
      })),
    })).filter((a) => a.versions.length);
    out[`v1/apps/${abi}.json`] = canonicalJson({ ...head, abi, apps });
  }
  return out;
}

export const sigKind = (p) => (p.startsWith('v1/firmware/') ? 'firmware' : p.startsWith('v1/apps/') ? 'apps' : null);
