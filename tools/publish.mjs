// Publish a release (docs/58 section 7). It checks every file with RustWrt's own tools, uploads them as a GitHub
// Release of this repository, writes the catalogue entry (catalog/), and signs the catalogue (v1/) when keys are given.
// The same tool runs in GitHub Actions and by hand.
//
//   node tools/publish.mjs os  --version 0.1.1 --rustwrt ../RustWrt [--images <dir>] [--source <gpl tar>] [options]
//       <dir>/<board>/<board>-sysupgrade.bin and the board's install file (default: ../RustWrt/build)
//   node tools/publish.mjs app --id adblock --version 0.1.5 --apps ../RustWrt-apps --rustwrt ../RustWrt
//                              [--packages <dir>] [--source <tar>] [--category <shelf>] [options]
//       <dir>/<abi>/<id>-<version>.rwa for each ABI with an app store (default: ../RustWrt-apps/dist)
//       --category: the app's shelf in the store (lib.mjs CATEGORIES); needed only for an app new to the catalogue
//
// options: --dry-run (check and write nothing), --no-upload (write the catalogue entry, upload nothing),
//          --firmware-key <file> --app-key <file> (sign the catalogue afterwards)

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { CATALOG, CATEGORIES, GITHUB_REPO, ROOT, fail, isReleaseVersion, loadCatalog, sha256File } from './lib.mjs';

const args = process.argv.slice(2);
const kind = args[0];
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i > 0 ? args[i + 1] : def; };
const flag = (name) => args.includes(`--${name}`);
const DRY = flag('dry-run'), NO_UPLOAD = flag('no-upload');
const today = () => new Date().toISOString().slice(0, 10);
const say = (s) => console.log(s);

function run(cmd, argv, opts = {}) {
  return execFileSync(cmd, argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}

/** Run a RustWrt script tool (fwimage.js, openxm.js, rwapp.js) and return its output, failing on a non-zero exit. */
function tool(rustwrt, name, argv) {
  try {
    return run(process.execPath, [path.join(rustwrt, 'scripts/lib', name), ...argv]);
  } catch (e) {
    fail(`${name} ${argv.join(' ')}: ${(e.stdout || '') + (e.stderr || '')}`.trim());
  }
}

// ---- TOML writing (the catalogue's own small files) ----

const q = (s) => JSON.stringify(String(s));
const tomlFile = (f) => `{ ${Object.entries(f).map(([k, v]) => `${k} = ${typeof v === 'number' ? v : q(v)}`).join(', ')} }`;

function writeText(file, text) {
  if (DRY) { say(`  (dry run) would write ${path.relative(ROOT, file)}`); return; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

// ---- GitHub ----

/** gh, or gh.exe from Windows when this runs in WSL (its paths then need converting). */
function gh(argv, files = []) {
  let bin = 'gh', conv = (p) => p;
  try { run('gh', ['--version']); } catch {
    bin = 'gh.exe';
    conv = (p) => run('wslpath', ['-w', p]).trim();
  }
  return run(bin, [...argv, ...files.map(conv)], { stdio: ['ignore', 'pipe', 'inherit'] });
}

function releaseExists(tag) {
  try { gh(['release', 'view', tag, '-R', GITHUB_REPO]); return true; } catch { return false; }
}

// latest: only an OS release is GitHub's "Latest" (an app release must not take it)
function upload(tag, title, notes, files, latest) {
  if (DRY || NO_UPLOAD) { say(`  (${DRY ? 'dry run' : 'no upload'}) would create release ${tag} with ${files.length} files`); return; }
  const notesFile = path.join(os.tmpdir(), `rustwrt-${tag}-notes.md`);
  fs.writeFileSync(notesFile, notes);
  say(`  uploading ${tag} (${files.length} files)...`);
  gh(['release', 'create', tag, '-R', GITHUB_REPO, '--title', title, `--latest=${latest}`, '--notes-file'], [notesFile, ...files]);
  // what GitHub holds must be what was checked here
  const assets = JSON.parse(gh(['api', `repos/${GITHUB_REPO}/releases/tags/${tag}`]));
  for (const f of files) {
    const a = assets.assets.find((x) => x.name === path.basename(f));
    if (!a || a.size !== fs.statSync(f).size || (a.digest && a.digest !== `sha256:${sha256File(f)}`)) fail(`${tag}: ${path.basename(f)} did not arrive intact`);
  }
}

const assetUrl = (tag, name) => `https://github.com/${GITHUB_REPO}/releases/download/${tag}/${name}`;

function describe(file, tag, extra = {}) {
  return { ...extra, name: path.basename(file), size: fs.statSync(file).size, sha256: sha256File(file), url: assetUrl(tag, path.basename(file)) };
}

/** A copy under its published name, in a staging directory. */
function stage(dir, from, name) {
  const to = path.join(dir, name);
  fs.copyFileSync(from, to);
  return to;
}

// ---- the release notes of the OS: <rustwrt>/docs/releases/<version>.md (+ .tr.md) ----

function osNotes(rustwrt, version) {
  const file = path.join(rustwrt, 'docs/releases', `${version}.md`);
  if (!fs.existsSync(file)) fail(`no release notes: ${file}`);
  const m = /^\+\+\+\n([\s\S]*?)\n\+\+\+\n([\s\S]*)$/.exec(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
  if (!m) fail(`${file}: needs a front matter between +++ lines (docs/releases/README.md)`);
  const front = parseToml(m[1]);
  const tr = path.join(rustwrt, 'docs/releases', `${version}.tr.md`);
  return { front, en: m[2].trim() + '\n', tr: fs.existsSync(tr) ? fs.readFileSync(tr, 'utf8').trim() + '\n' : null };
}

// ---- OS ----

const INSTALL_FILES = [['-tclinux.trx', '-tclinux.trx'], ['.uImage', '.uImage'], ['-factory.bin', '-factory.bin']];

function boardFacts(rustwrt, board) {
  const target = fs.readFileSync(path.join(rustwrt, 'devices', board, 'target.toml'), 'utf8');
  const appsFragment = fs.readFileSync(path.join(rustwrt, 'kernel/configs/apps.fragment'), 'utf8');
  const hasStore = /^app_partition\s*=/m.test(target);
  const withApps = /apps\.fragment/.test(target);
  if (hasStore !== withApps) fail(`${board}: an app store needs kernel/configs/apps.fragment and the other way round`);
  return { capabilities: hasStore && /^CONFIG_TUN=y$/m.test(appsFragment) ? ['tun'] : [] };
}

function publishOs() {
  const version = opt('version');
  const rustwrt = path.resolve(opt('rustwrt', '../RustWrt'));
  const images = path.resolve(opt('images', path.join(rustwrt, 'build')));
  if (!isReleaseVersion(version)) fail('--version must be a plain release version such as 0.1.1');
  const tag = `os-${version}`;
  const dir = path.join(CATALOG, 'os', version);
  if (fs.existsSync(dir)) fail(`RustWrt ${version} is already in the catalogue`);
  const cat = loadCatalog();
  const notes = osNotes(rustwrt, version);
  for (const b of notes.front.hardware_tested || []) if (!cat.devices.some((d) => d.id === b)) fail(`hardware_tested: unknown board ${b}`);
  const api = /pub const API_VERSION: u16 = (\d+);/.exec(fs.readFileSync(path.join(rustwrt, 'crates/rustwrt-config/src/app.rs'), 'utf8'));
  if (!api) fail('cannot read API_VERSION from crates/rustwrt-config/src/app.rs');
  const keys = path.join(CATALOG, 'keys/firmware-keys');

  const work = fs.mkdtempSync(path.join(os.tmpdir(), `rustwrt-${tag}-`));
  const files = [], staged = [], capabilities = {};
  for (const d of cat.devices) {
    const b = d.id, src = path.join(images, b);
    say(`== ${b}`);
    // the update file: signed for this board, this version, by the key the routers trust
    const upd = path.join(src, `${b}-sysupgrade.bin`);
    if (!fs.existsSync(upd)) fail(`missing ${upd}`);
    const out = tool(rustwrt, 'fwimage.js', ['inspect', upd, '--board', b, '--keys', keys]);
    if (!new RegExp(`version "${version.replace(/\./g, '\\.')}"`).test(out)) fail(`${upd}: not version ${version}:\n${out}`);
    if (!/signature ok/.test(out)) fail(`${upd}: the signature does not verify with catalog/keys/firmware-keys:\n${out}`);
    const u = stage(work, upd, `${b}-${version}-sysupgrade.bin`);
    staged.push(u); files.push(describe(u, tag, { board: b, role: 'update' }));
    say(`  update   ${path.basename(u)}: signed, version ${version}`);
    // the first-install file, whatever this board's boot loader takes
    const inst = INSTALL_FILES.map(([suffix, out2]) => [path.join(src, `${b}${suffix}`), out2]).filter(([f]) => fs.existsSync(f));
    if (inst.length !== 1) fail(`${b}: expected one install file (${INSTALL_FILES.map(([s]) => b + s).join(', ')}) in ${src}`);
    const insp = tool(rustwrt, 'openxm.js', ['inspect', inst[0][0]]);
    if (/neither|BAD/.test(insp.split('\n')[0]) || !/ok/.test(insp)) fail(`${inst[0][0]}: does not read back:\n${insp}`);
    const i = stage(work, inst[0][0], `${b}-${version}${inst[0][1]}`);
    staged.push(i); files.push(describe(i, tag, { board: b, role: 'install' }));
    say(`  install  ${path.basename(i)}: ${insp.split('\n')[0]}`);
    for (const t of d.release.tools || []) {
      const from = path.join(rustwrt, t.from);
      if (!fs.existsSync(from)) fail(`${b}: tool ${t.from} is missing`);
      const f = stage(work, from, t.name);
      staged.push(f); files.push(describe(f, tag, { board: b, role: 'tool' }));
      say(`  tool     ${t.name}`);
    }
    capabilities[b] = boardFacts(rustwrt, b).capabilities;
  }
  // the GPL sources: made by RustWrt itself, which knows what its images contain
  let source = opt('source');
  if (!source) {
    source = path.join(work, `rustwrt-${version}-gpl-source.tar`);
    say(`== GPL sources`);
    run('bash', [path.join(rustwrt, 'scripts/gpl-sources.sh'), version, source], { cwd: rustwrt, stdio: ['ignore', 'pipe', 'inherit'] });
  }
  const s = stage(work, source, `rustwrt-${version}-gpl-source.tar`);
  staged.push(s); files.push(describe(s, tag, { role: 'source' }));

  const sums = path.join(work, 'SHA256SUMS');
  fs.writeFileSync(sums, files.map((f) => `${f.sha256}  ${f.name}\n`).join(''));
  staged.push(sums);

  if (!DRY && !NO_UPLOAD && releaseExists(tag)) fail(`the GitHub release ${tag} already exists`);
  const siteUrl = `${cat.site.base_url}/firmware/${version}/`;
  upload(tag, `RustWrt ${version}`, `${notes.en}\nFiles per router, install guides and checksums: ${siteUrl}\n`, staged, true);

  const date = notes.front.date || today();
  const toml = [
    `# Written by tools/publish.mjs: the release ${tag} of ${GITHUB_REPO}.`,
    `version = ${q(version)}`, `date = ${q(date)}`, `channel = ${q(notes.front.channel || 'stable')}`,
    `apps_api = ${api[1]}`,
    `hardware_tested = [${(notes.front.hardware_tested || []).map(q).join(', ')}]`,
    '', '[capabilities]', ...Object.entries(capabilities).map(([b, c]) => `${q(b)} = [${c.map(q).join(', ')}]`),
    '', ...files.flatMap((f) => ['[[files]]', ...Object.entries(f).map(([k, v]) => `${k} = ${typeof v === 'number' ? v : q(v)}`), '']),
  ].join('\n');
  writeText(path.join(dir, 'release.toml'), toml);
  writeText(path.join(dir, 'notes.en.md'), notes.en);
  if (notes.tr) writeText(path.join(dir, 'notes.tr.md'), notes.tr);
  fs.rmSync(work, { recursive: true, force: true });
  return `RustWrt ${version}`;
}

// ---- apps ----

/**
 * The fields of a manifest this tool needs. Manifests are read by the router's own parser, which allows what strict
 * TOML does not (`setting.x` and `setting.x.help` side by side), so only these lines are read here, each as TOML.
 */
function readManifest(file) {
  const m = { text: { tr: {} }, command: false, service: false };
  let table = '';
  for (const raw of fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.replace(/\s+#[^"]*$/, '').trim();
    const h = /^\[\[?([^\]]+)\]\]?$/.exec(line);
    if (h) {
      table = h[1].trim();
      if (line.startsWith('[[') && table === 'command') m.command = true;
      if (line.startsWith('[[') && table === 'service') m.service = true;
      continue;
    }
    const kv = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(line);
    if (!kv) continue;
    const value = () => parseToml(`v = ${kv[2]}`).v;
    if (table === '' && ['id', 'name', 'version', 'api', 'abi', 'description', 'license', 'homepage', 'capabilities'].includes(kv[1])) m[kv[1]] = value();
    if (table === 'text.tr' && ['name', 'description'].includes(kv[1])) m.text.tr[kv[1]] = value();
  }
  for (const k of ['id', 'name', 'version', 'api', 'description', 'license']) if (m[k] === undefined) fail(`${file}: no ${k}`);
  return m;
}

/** The section `## <version> (<date>)` of a changelog, without its heading. */
function changelogSection(file, version) {
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const re = new RegExp(`^## ${version.replace(/\./g, '\\.')} \\((\\d{4}-\\d{2}-\\d{2})\\)\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm');
  const m = re.exec(text);
  return m ? { date: m[1], text: m[2].trim() + '\n' } : null;
}

function publishApp() {
  const id = opt('id'), version = opt('version');
  const apps = path.resolve(opt('apps', '../RustWrt-apps'));
  const rustwrt = path.resolve(opt('rustwrt', '../RustWrt'));
  const packages = path.resolve(opt('packages', path.join(apps, 'dist')));
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id || '')) fail('--id must be an app id');
  if (!isReleaseVersion(version)) fail('--version must be a plain release version');
  const tag = `app-${id}-${version}`;
  const dir = path.join(CATALOG, 'apps', id);
  if (fs.existsSync(path.join(dir, version))) fail(`${id} ${version} is already in the catalogue`);
  const manifest = readManifest(path.join(apps, id, 'manifest.toml'));
  if (manifest.version !== version) fail(`${id}/manifest.toml says version ${manifest.version}, not ${version}`);
  const en = changelogSection(path.join(apps, id, 'CHANGELOG.md'), version);
  if (!en) fail(`${id}/CHANGELOG.md has no section "## ${version} (<date>)"`);
  const tr = changelogSection(path.join(apps, id, 'CHANGELOG.tr.md'), version);
  const cat = loadCatalog();
  const keys = path.join(CATALOG, 'keys/app-keys');

  const work = fs.mkdtempSync(path.join(os.tmpdir(), `rustwrt-${tag}-`));
  const files = [], staged = [];
  for (const abi of [...new Set(cat.devices.filter((d) => d.app_store).map((d) => d.abi))].sort()) {
    const pkg = path.join(packages, abi, `${id}-${version}.rwa`);
    if (!fs.existsSync(pkg)) fail(`missing ${pkg}: build it with TARGET=<a board of ${abi}> scripts/build.sh ${id}`);
    const out = tool(rustwrt, 'rwapp.js', ['inspect', pkg, '--keys', keys]);
    const head = new RegExp(`^RustWrt app: ${id} ${version.replace(/\./g, '\\.')}, ${abi}, api (\\d+)`, 'm').exec(out);
    if (!head) fail(`${pkg}: not ${id} ${version} for ${abi}:\n${out.split('\n').slice(0, 3).join('\n')}`);
    if (+head[1] !== manifest.api) fail(`${pkg}: api ${head[1]}, the manifest says ${manifest.api}`);
    if (!/signature ok/.test(out)) fail(`${pkg}: the signature does not verify with catalog/keys/app-keys`);
    const f = stage(work, pkg, `${id}-${version}-${abi}.rwa`);
    staged.push(f); files.push(describe(f, tag, { abi }));
    say(`  ${path.basename(f)}: signed, api ${manifest.api}`);
  }
  // a third-party program brings its source with it (scripts/gpl-sources.sh of the apps repository)
  const source = [];
  if (fs.existsSync(path.join(apps, id, 'third_party'))) {
    let src = opt('source');
    if (!src) {
      src = path.join(work, `${id}-${version}-source.tar`);
      run('bash', [path.join(apps, 'scripts/gpl-sources.sh'), id, version, src], { cwd: apps, stdio: ['ignore', 'pipe', 'inherit'] });
    }
    const s = stage(work, src, `${id}-${version}-source.tar`);
    staged.push(s); source.push(describe(s, tag));
    say(`  ${path.basename(s)}: source of the third-party programs`);
  }
  const sums = path.join(work, 'SHA256SUMS');
  fs.writeFileSync(sums, [...files, ...source].map((f) => `${f.sha256}  ${f.name}\n`).join(''));
  staged.push(sums);

  if (!DRY && !NO_UPLOAD && releaseExists(tag)) fail(`the GitHub release ${tag} already exists`);
  const name = manifest.name;
  upload(tag, `${name} ${version}`, `${en.text}\nWhich file for which router, and how to install: ${cat.site.base_url}/apps/${id}/\n`, staged, false);

  // the shelf is the store's choice: kept from the app's entry, or given for a new app
  const category = opt('category') || cat.apps.find((a) => a.id === id)?.category;
  if (!CATEGORIES.includes(category)) fail(`--category must be one of ${CATEGORIES.join(', ')} for an app new to the catalogue`);
  const trText = manifest.text?.tr || {};
  const isCommand = manifest.command && !manifest.service;
  writeText(path.join(dir, 'app.toml'), [
    `# Written by tools/publish.mjs from ${id}/manifest.toml of the latest release.`,
    `id = ${q(id)}`, `license = ${q(manifest.license)}`, ...(manifest.homepage ? [`homepage = ${q(manifest.homepage)}`] : []),
    `kind = ${q(isCommand ? 'command' : 'service')}`, `category = ${q(category)}`, '',
    '[name]', `en = ${q(manifest.name)}`, ...(trText.name ? [`tr = ${q(trText.name)}`] : []), '',
    '[description]', `en = ${q(manifest.description)}`, ...(trText.description ? [`tr = ${q(trText.description)}`] : []), '',
  ].join('\n'));
  writeText(path.join(dir, version, 'release.toml'), [
    `# Written by tools/publish.mjs: the release ${tag} of ${GITHUB_REPO}.`,
    `version = ${q(version)}`, `date = ${q(en.date)}`, `api = ${manifest.api}`,
    `capabilities = [${(manifest.capabilities || []).map(q).join(', ')}]`, '',
    ...files.flatMap((f) => ['[[files]]', ...Object.entries(f).map(([k, v]) => `${k} = ${typeof v === 'number' ? v : q(v)}`), '']),
    ...source.flatMap((f) => ['[[source]]', ...Object.entries(f).map(([k, v]) => `${k} = ${typeof v === 'number' ? v : q(v)}`), '']),
  ].join('\n'));
  writeText(path.join(dir, version, 'notes.en.md'), en.text);
  if (tr) writeText(path.join(dir, version, 'notes.tr.md'), tr.text);
  fs.rmSync(work, { recursive: true, force: true });
  return `${id} ${version}`;
}

// ---- main ----

try {
  let what;
  if (kind === 'os') what = publishOs();
  else if (kind === 'app') what = publishApp();
  else {
    console.error('usage: node tools/publish.mjs os|app ... (see the top of tools/publish.mjs)');
    process.exit(2);
  }
  if (!DRY) {
    loadCatalog(); // the new entry must load
    const fk = opt('firmware-key'), ak = opt('app-key');
    if (fk && ak) run(process.execPath, [path.join(ROOT, 'tools/catalog.mjs'), 'sign', '--firmware-key', fk, '--app-key', ak], { stdio: 'inherit' });
    else say('next: node tools/catalog.mjs sign --firmware-key <file> --app-key <file>');
  }
  say(`${what}: ${DRY ? 'checked (dry run)' : 'done'}`);
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
