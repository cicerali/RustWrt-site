// Build the site into dist/: static HTML in English (/) and Turkish (/tr/), made from catalog/, plus the signed
// catalogue (v1/) as it is committed. No JavaScript on the pages; every page works on its own.
//
//   node tools/build.mjs            build dist/
//   node tools/build.mjs --check    also refuse to build when v1/ does not match catalog/ (used before a deploy)

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { marked } from 'marked';
import { CATALOG, GITHUB_REPO, LANGS, ROOT, appForDevice, latestOs, mediaPath, minimumOs, readTrusted, screenshotsFor } from './lib.mjs';
import { loadCatalog } from './lib.mjs';
import { t } from './i18n.mjs';

const DIST = path.join(ROOT, 'dist');

// ---- helpers ----

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pick = (obj, lang) => (obj ? obj[lang] ?? obj.en : '');
// Markdown from the catalogue sits under the page's own h2: its headings move one level down (## -> h3).
marked.use({ gfm: true, walkTokens: (tok) => { if (tok.type === 'heading') tok.depth = Math.min(tok.depth + 1, 6); } });
const md = (text) => marked.parse(text || '');
const url = (lang, p) => (lang === 'en' ? '' : `/${lang}`) + p;
const mb = (n) => (n >= 1e6 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const date = (d, lang) => new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB',
  { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

function write(rel, html) {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

// ---- the frame of every page ----

function page(lang, p, title, body, { description } = {}) {
  const T = (k, v) => t(lang, k, v);
  const nav = [['/devices/', 'nav.devices'], ['/firmware/', 'nav.firmware'], ['/apps/', 'nav.apps'], ['/verify/', 'nav.verify']]
    .map(([href, k]) => `<a href="${url(lang, href)}"${p.startsWith(href) ? ' aria-current="page"' : ''}>${esc(T(k))}</a>`).join('');
  const real = p !== '/404'; // the not-found page has no address of its own: its language link goes home
  const other = LANGS.filter((l) => l !== lang)
    .map((l) => `<a class="lang" href="${url(l, real ? p : '/')}" hreflang="${l}" lang="${l}">${esc(t(l, 'lang.name'))}</a>`).join('');
  const alternates = real ? LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${url(l, p)}">`).join('') : '';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title ? `${title} · RustWrt` : `RustWrt: ${T('site.tagline')}`)}</title>
<meta name="description" content="${esc(description || T('site.tagline'))}">
<meta name="color-scheme" content="light dark">
${alternates}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="top"><div class="wrap">
<a class="brand" href="${url(lang, '/')}"><img src="/favicon.svg" alt="" width="28" height="28"> RustWrt</a>
<nav>${nav}</nav>${other}
</div></header>
<main class="wrap">
${body}
</main>
<footer><div class="wrap">
<p>${esc(T('footer.note'))}</p>
<p><a href="${url(lang, '/licenses/')}">${esc(T('footer.licenses'))}</a> · <a href="https://github.com/${GITHUB_REPO}">${esc(T('footer.source'))}</a></p>
</div></footer>
</body>
</html>
`;
}

// ---- pieces ----

function badges(lang, release, board) {
  const T = (k) => esc(t(lang, k));
  const out = [];
  if (release.channel === 'testing') out.push(`<span class="badge warn">${T('badge.testing')}</span>`);
  if (board) out.push(release.hardware_tested.includes(board)
    ? `<span class="badge ok">${T('badge.hw')}</span>` : `<span class="badge">${T('badge.qemu')}</span>`);
  return out.join(' ');
}

function fileTable(lang, files, { roles = true } = {}) {
  const T = (k) => esc(t(lang, k));
  const rows = files.map((f) => `<tr>
<td>${roles && f.role ? `<strong>${T(`role.${f.role}`)}</strong><br>` : ''}<a href="${esc(f.url)}" download>${esc(f.name)}</a>${roles && f.role && f.role !== 'source' ? `<div class="help">${T(`role.${f.role}.help`)}</div>` : ''}</td>
<td class="num">${mb(f.size)}</td>
<td><code class="sha">${esc(f.sha256)}</code></td>
</tr>`).join('');
  return `<div class="table"><table><thead><tr><th>${T('file.name')}</th><th>${T('file.size')}</th><th>${T('file.sha256')}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

const ROLE_ORDER = { install: 0, update: 1, tool: 2, source: 3 };
const boardFiles = (release, board) => release.files.filter((f) => f.board === board).sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);

function deviceCard(lang, cat, d) {
  const rel = latestOs(cat, d.id);
  return `<a class="card" href="${url(lang, `/devices/${d.id}/`)}">
<h3>${esc(d.name)}</h3>
<p>${esc(pick(d.summary, lang))}</p>
<p class="meta">${rel ? `RustWrt ${esc(rel.version)} · ${esc(date(rel.date, lang))}` : esc(t(lang, 'device.none'))}</p>
</a>`;
}

/** An app's icon (decoration: no alt text), when it has one. */
const appIcon = (a, side) =>
  a.icon ? `<img class="app-icon" src="/v1/${mediaPath(a.id, a.icon)}" alt="" width="${side}" height="${side}">` : '';

function appCard(lang, cat, a) {
  const runs = cat.devices.filter((d) => appForDevice(cat, a, d));
  return `<a class="card" href="${url(lang, `/apps/${a.id}/`)}">
<h3>${appIcon(a, 40)}${esc(pick(a.name, lang))}</h3>
<p>${esc(pick(a.description, lang))}</p>
<p class="meta">${esc(a.versions[0].version)}${runs.length ? ` · ${esc(runs.map((d) => d.model).join(', '))}` : ''}</p>
</a>`;
}

// ---- pages ----

function home(lang, cat) {
  const T = (k) => esc(t(lang, k));
  const features = ['dashboard', 'wifi', 'internet', 'safety', 'parental', 'vpn', 'storage', 'updates']
    .map((f) => `<li><strong>${T(`home.f.${f}.t`)}</strong> ${T(`home.f.${f}`)}</li>`).join('');
  const shots = [['dashboard.png', 'Dashboard'], ['dashboard-dark.png', 'Dashboard (dark)'], ['devices.png', 'Devices'], ['wifi.png', 'Wi-Fi']]
    .map(([f, alt]) => `<img src="/images/${f}" alt="${esc(alt)}" loading="lazy" width="1280" height="800">`).join('');
  const body = `
<section class="hero">
<div>
<h1>${T('home.title')}</h1>
<p class="lead">${T('home.lead')}</p>
<p class="actions"><a class="button" href="${url(lang, '/devices/')}">${T('home.cta.devices')}</a> <a class="button ghost" href="${url(lang, '/apps/')}">${T('home.cta.apps')}</a></p>
</div>
<img class="tour" src="/images/tour.gif" alt="${T('home.screens')}" width="1280" height="800">
</section>
<h2>${T('home.devices')}</h2>
<div class="cards">${cat.devices.map((d) => deviceCard(lang, cat, d)).join('')}</div>
<h2>${T('home.features')}</h2>
<ul class="features">${features}</ul>
<h2>${T('home.screens')}</h2>
<div class="shots">${shots}</div>
<h2>${T('home.apps')}</h2>
<p>${T('home.apps.lead')}</p>
<div class="cards">${cat.apps.map((a) => appCard(lang, cat, a)).join('') || `<p>${T('apps.none')}</p>`}</div>`;
  return page(lang, '/', '', body);
}

function devicesPage(lang, cat) {
  const T = (k) => esc(t(lang, k));
  return page(lang, '/devices/', t(lang, 'devices.title'), `<h1>${T('devices.title')}</h1><p class="lead">${T('devices.lead')}</p>
<div class="cards">${cat.devices.map((d) => deviceCard(lang, cat, d)).join('')}</div>`);
}

function devicePage(lang, cat, d) {
  const T = (k, v) => esc(t(lang, k, v));
  const rel = latestOs(cat, d.id);
  const testing = cat.os.find((r) => r.boards.includes(d.id));
  const specs = ['cpu', 'memory', 'wifi', 'ports'].filter((k) => d.specs[k])
    .map((k) => `<tr><th>${T(`device.${k}`)}</th><td>${esc(d.specs[k])}</td></tr>`).join('');
  const measured = (d.measured[lang] || d.measured.en || []).map((m) => `<li>${esc(m)}</li>`).join('');
  const download = rel ? `<section class="box">
<h2>${T('device.latest')}: RustWrt ${esc(rel.version)}</h2>
<p class="meta">${T('fw.date', { d: date(rel.date, lang) })} ${badges(lang, rel, d.id)}</p>
${fileTable(lang, boardFiles(rel, d.id))}
<details><summary>${T('device.notes')}</summary>${md(pick(rel.notes, lang))}</details>
${testing && testing !== rel ? `<p class="meta">${T('badge.testing')}: <a href="${url(lang, `/firmware/${testing.version}/`)}">RustWrt ${esc(testing.version)}</a></p>` : ''}
<p><a href="${url(lang, '/firmware/')}">${T('device.older')}</a></p>
</section>` : `<section class="box"><p>${T('device.none')}</p></section>`;
  let apps = `<p>${T('device.noapps')}</p>`;
  if (d.app_store) {
    const rows = cat.apps.map((a) => [a, appForDevice(cat, a, d)]).filter(([, v]) => v).map(([a, v]) => {
      const f = v.files.find((x) => x.abi === d.abi);
      return `<tr><td><a href="${url(lang, `/apps/${a.id}/`)}">${esc(pick(a.name, lang))}</a><div class="help">${esc(pick(a.description, lang))}</div></td>
<td>${esc(v.version)}</td><td><a href="${esc(f.url)}" download>${T('file.download')}</a> <span class="meta">${mb(f.size)}</span></td></tr>`;
    }).join('');
    apps = rows ? `<div class="table"><table><tbody>${rows}</tbody></table></div>` : `<p>${T('apps.none')}</p>`;
  }
  const body = `<h1>${esc(d.name)}</h1>
<p class="lead">${esc(pick(d.summary, lang))}</p>
${download}
<div class="two">
<section><h2>${T('device.specs')}</h2><table class="specs"><tbody>${specs}</tbody></table></section>
<section><h2>${T('device.measured')}</h2><ul>${measured}</ul></section>
</div>
<section class="guide"><h2>${T('device.guide')}</h2>${md(pick(d.guide, lang))}</section>
<section><h2>${T('device.apps')}</h2>${apps}</section>`;
  return page(lang, `/devices/${d.id}/`, d.name, body, { description: pick(d.summary, lang) });
}

function firmwareList(lang, cat) {
  const T = (k, v) => esc(t(lang, k, v));
  const items = cat.os.map((r) => {
    const boards = r.boards.map((b) => cat.devices.find((d) => d.id === b))
      .map((d) => `<li><a href="${url(lang, `/devices/${d.id}/`)}">${esc(d.name)}</a> ${badges(lang, { ...r, channel: 'stable' }, d.id)}</li>`).join('');
    return `<article class="box">
<h2><a href="${url(lang, `/firmware/${r.version}/`)}">${T('fw.release', { v: r.version })}</a> ${r.channel === 'testing' ? `<span class="badge warn">${T('badge.testing')}</span>` : ''}</h2>
<p class="meta">${T('fw.date', { d: date(r.date, lang) })}</p>
<ul class="boards">${boards}</ul>
<details><summary>${T('fw.notes')}</summary>${md(pick(r.notes, lang))}</details>
</article>`;
  }).join('');
  return page(lang, '/firmware/', t(lang, 'fw.title'), `<h1>${T('fw.title')}</h1><p class="lead">${T('fw.lead')}</p>${items || `<p>${T('fw.none')}</p>`}`);
}

function firmwareRelease(lang, cat, r) {
  const T = (k, v) => esc(t(lang, k, v));
  const perBoard = r.boards.map((b) => cat.devices.find((d) => d.id === b)).map((d) => `<section>
<h3><a href="${url(lang, `/devices/${d.id}/`)}">${esc(d.name)}</a> ${badges(lang, { ...r, channel: 'stable' }, d.id)}</h3>
${fileTable(lang, boardFiles(r, d.id))}
</section>`).join('');
  const source = r.files.filter((f) => f.role === 'source');
  const body = `<h1>${T('fw.release', { v: r.version })} ${r.channel === 'testing' ? `<span class="badge warn">${T('badge.testing')}</span>` : ''}</h1>
<p class="meta">${T('fw.date', { d: date(r.date, lang) })} · ${T('fw.apps_api', { n: r.apps_api })}</p>
<section class="notes">${md(pick(r.notes, lang))}</section>
<h2>${T('fw.files')}</h2>
${perBoard}
${source.length ? `<h3>${T('role.source')}</h3>${fileTable(lang, source, { roles: false })}` : ''}`;
  return page(lang, `/firmware/${r.version}/`, t(lang, 'fw.release', { v: r.version }), body);
}

function appsList(lang, cat) {
  const T = (k) => esc(t(lang, k));
  return page(lang, '/apps/', t(lang, 'apps.title'), `<h1>${T('apps.title')}</h1><p class="lead">${T('apps.lead')}</p>
<div class="cards">${cat.apps.map((a) => appCard(lang, cat, a)).join('') || `<p>${T('apps.none')}</p>`}</div>`);
}

function appPage(lang, cat, a) {
  const T = (k, v) => esc(t(lang, k, v));
  const rows = cat.devices.filter((d) => d.app_store).map((d) => [d, appForDevice(cat, a, d)]).filter(([, v]) => v).map(([d, v]) => {
    const f = v.files.find((x) => x.abi === d.abi);
    const min = minimumOs(cat, v, d);
    return `<tr><td><a href="${url(lang, `/devices/${d.id}/`)}">${esc(d.name)}</a>${min ? `<div class="help">${T('app.needs', { v: min })}</div>` : ''}</td>
<td>${esc(v.version)}</td><td><a href="${esc(f.url)}" download>${esc(f.name)}</a><div class="help">${mb(f.size)} · <code class="sha">${esc(f.sha256)}</code></div></td></tr>`;
  }).join('');
  const versions = a.versions.map((v) => `<article>
<h3>${esc(v.version)} <span class="meta">${esc(date(v.date, lang))}</span></h3>
${md(pick(v.notes, lang))}
</article>`).join('');
  const shots = screenshotsFor(a.screenshots, lang).map((s) => {
    const src = `/v1/${mediaPath(a.id, s)}`, caption = esc(pick(s.caption, lang));
    return `<figure><a href="${src}"><img src="${src}" alt="${caption}" width="${s.width}" height="${s.height}" loading="lazy"></a><figcaption>${caption}</figcaption></figure>`;
  }).join('');
  const body = `<h1>${appIcon(a, 56)}${esc(pick(a.name, lang))}</h1>
<p class="lead">${esc(pick(a.description, lang))}</p>
${shots ? `<section><h2>${T('app.screenshots')}</h2><div class="shots">${shots}</div></section>` : ''}
${a.kind === 'command' ? `<p>${T('app.kind.command')}</p>` : ''}
<section class="box"><h2>${T('app.download')}</h2>
${rows ? `<div class="table"><table><thead><tr><th>${T('app.router')}</th><th>${T('app.version')}</th><th>${T('file.name')}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p>${T('app.fitsnone')}</p>`}
<h3>${T('app.install')}</h3><p>${T('app.install.steps')}</p>
</section>
${a.about[lang] || a.about.en ? `<section><h2>${T('app.about')}</h2>${md(pick(a.about, lang))}</section>` : ''}
<p class="meta">${T('app.category')}: ${T(`category.${a.category}`)} · ${T('app.license')}: ${esc(a.license)}${a.homepage ? ` · <a href="${esc(a.homepage)}">${T('app.homepage')}</a>` : ''}</p>
<section><h2>${T('app.versions')}</h2>${versions}</section>`;
  return page(lang, `/apps/${a.id}/`, pick(a.name, lang), body, { description: pick(a.description, lang) });
}

function verifyPage(lang) {
  const T = (k) => esc(t(lang, k));
  const keys = [['verify.keys.firmware', 'firmware-keys'], ['verify.keys.apps', 'app-keys']].map(([k, f]) =>
    readTrusted(path.join(CATALOG, 'keys', f)).map((key) => `<tr><th>${T(k)}</th><td><code>${esc(key.raw.toString('base64'))}</code><div class="help">${esc(key.comment)} · id ${esc(key.id)}</div></td></tr>`).join('')).join('');
  const body = `<h1>${T('verify.title')}</h1><p class="lead">${T('verify.lead')}</p>
<h2>${T('verify.sha')}</h2>
<dl class="cmds">
<dt>Windows (PowerShell)</dt><dd><code>Get-FileHash .\\&lt;file&gt; -Algorithm SHA256</code></dd>
<dt>Windows (cmd)</dt><dd><code>certutil -hashfile &lt;file&gt; SHA256</code></dd>
<dt>Linux</dt><dd><code>sha256sum &lt;file&gt;</code></dd>
<dt>macOS</dt><dd><code>shasum -a 256 &lt;file&gt;</code></dd>
</dl>
<h2>${T('verify.sig')}</h2><p>${T('verify.sig.text')}</p>
<div class="table"><table class="specs"><tbody>${keys}</tbody></table></div>`;
  return page(lang, '/verify/', t(lang, 'verify.title'), body);
}

const THIRD_PARTY = [
  ['Linux', 'GPL-2.0', 'https://kernel.org'],
  ['hostapd, wpa_supplicant', 'BSD-3-Clause', 'https://w1.fi'],
  ['Dropbear SSH', 'MIT', 'https://matt.ucc.asn.au/dropbear/dropbear.html'],
  ['musl libc', 'MIT', 'https://musl.libc.org'],
  ['wireless-regdb', 'ISC', 'https://git.kernel.org/pub/scm/linux/kernel/git/wens/wireless-regdb.git'],
  ['MediaTek Wi-Fi firmware (linux-firmware)', 'redistributable, see its LICENCE file', 'https://git.kernel.org/pub/scm/linux/kernel/git/firmware/linux-firmware.git'],
  ['Rust crates of the system programs', 'MIT, Apache-2.0 and compatible', 'https://crates.io'],
];

function licensesPage(lang, cat) {
  const T = (k) => esc(t(lang, k));
  const sources = cat.os.flatMap((r) => r.files.filter((f) => f.role === 'source').map((f) => ({ ...f, v: r.version })));
  const appSources = cat.apps.flatMap((a) => a.versions.flatMap((v) => (v.source || []).map((f) => ({ ...f, v: `${a.id} ${v.version}` }))));
  const list = [...sources, ...appSources].map((f) => `<tr><td>RustWrt ${esc(f.v)}</td><td><a href="${esc(f.url)}">${esc(f.name)}</a></td><td class="num">${mb(f.size)}</td></tr>`).join('');
  const third = THIRD_PARTY.map(([n, l, u]) => `<tr><td><a href="${esc(u)}">${esc(n)}</a></td><td>${esc(l)}</td></tr>`).join('');
  const body = `<h1>${T('lic.title')}</h1><p class="lead">${T('lic.lead')}</p>
<h2>${T('lic.sources')}</h2>${list ? `<div class="table"><table><tbody>${list}</tbody></table></div>` : `<p>${T('lic.nosources')}</p>`}
<h2>${T('lic.third')}</h2><div class="table"><table><tbody>${third}</tbody></table></div>
<p>${T('lic.site')}</p>`;
  return page(lang, '/licenses/', t(lang, 'lic.title'), body);
}

function notFound(lang) {
  const T = (k) => esc(t(lang, k));
  return page(lang, '/404', t(lang, 'nf.title'), `<h1>${T('nf.title')}</h1><p>${T('nf.text')}</p><p><a href="${url(lang, '/')}">${T('nf.home')}</a></p>`);
}

// ---- build ----

function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  fs.cpSync(from, to, { recursive: true });
}

function main() {
  if (process.argv.includes('--check')) execFileSync(process.execPath, [path.join(ROOT, 'tools/catalog.mjs'), 'check'], { stdio: 'inherit' });
  const cat = loadCatalog();
  fs.rmSync(DIST, { recursive: true, force: true });
  copyDir(path.join(ROOT, 'site'), DIST);
  copyDir(path.join(ROOT, 'v1'), path.join(DIST, 'v1'));
  copyDir(path.join(CATALOG, 'keys'), path.join(DIST, 'keys'));
  let pages = 0;
  for (const lang of LANGS) {
    const at = (p) => (lang === 'en' ? p : `${lang}/${p}`);
    const emit = (p, html) => { write(at(p), html); pages++; };
    emit('index.html', home(lang, cat));
    emit('devices/index.html', devicesPage(lang, cat));
    for (const d of cat.devices) emit(`devices/${d.id}/index.html`, devicePage(lang, cat, d));
    emit('firmware/index.html', firmwareList(lang, cat));
    for (const r of cat.os) emit(`firmware/${r.version}/index.html`, firmwareRelease(lang, cat, r));
    emit('apps/index.html', appsList(lang, cat));
    for (const a of cat.apps) emit(`apps/${a.id}/index.html`, appPage(lang, cat, a));
    emit('verify/index.html', verifyPage(lang));
    emit('licenses/index.html', licensesPage(lang, cat));
  }
  write('404.html', notFound('en'));
  console.log(`dist/: ${pages} pages, ${cat.devices.length} routers, ${cat.os.length} OS releases, ${cat.apps.length} apps`);
}

try {
  main();
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
