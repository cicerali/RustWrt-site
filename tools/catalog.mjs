// The signed catalogue (v1/, docs/58 section 4).
//
//   node tools/catalog.mjs sign --firmware-key <file> --app-key <file>
//       raise the sequence, set the expiry (a year from today), write v1/*.json and their .sig files
//   node tools/catalog.mjs check
//       v1/ is what catalog/ gives and every signature verifies with catalog/keys/ (exit 1 otherwise)

import fs from 'node:fs';
import path from 'node:path';
import { CATALOG, ROOT, catalogFiles, catalogMedia, loadCatalog, readTrusted, sigKind, signText, verifyText } from './lib.mjs';

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function writeSiteToml(site) {
  const file = path.join(CATALOG, 'site.toml');
  const text = fs.readFileSync(file, 'utf8')
    .replace(/^sequence = \d+$/m, `sequence = ${site.signing.sequence}`)
    .replace(/^expires = "[^"]*"$/m, `expires = "${site.signing.expires}"`);
  fs.writeFileSync(file, text);
}

function sign() {
  const fwKey = arg('--firmware-key'), appKey = arg('--app-key');
  if (!fwKey || !appKey) throw new Error('sign needs --firmware-key <file> and --app-key <file>');
  const keys = { firmware: fs.readFileSync(fwKey), apps: fs.readFileSync(appKey) };
  const cat = loadCatalog();
  const next = new Date(Date.now() + 365 * 86400e3).toISOString().slice(0, 10);
  cat.site.signing = { sequence: cat.site.signing.sequence + 1, expires: next };
  const files = catalogFiles(cat);
  fs.rmSync(path.join(ROOT, 'v1'), { recursive: true, force: true });
  for (const [p, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, p), text);
    const kind = sigKind(p);
    if (kind) fs.writeFileSync(path.join(ROOT, p + '.sig'), signText(kind, text, keys[kind]));
  }
  for (const [p, source] of Object.entries(catalogMedia(cat))) {
    fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true });
    fs.copyFileSync(source, path.join(ROOT, p));
  }
  writeSiteToml(cat.site);
  // a key that is not the one routers trust would make every router refuse the catalogue: check before anyone sees it
  const problems = check();
  if (problems.length) throw new Error('signed, but the check fails:\n  ' + problems.join('\n  '));
  console.log(`v1/ signed: sequence ${cat.site.signing.sequence}, expires ${next}, ${Object.keys(files).length} files`);
}

/** Every difference between v1/ and what catalog/ gives, and every signature that does not verify. */
export function check() {
  const cat = loadCatalog();
  const want = catalogFiles(cat);
  const media = catalogMedia(cat);
  const trusted = { firmware: readTrusted(path.join(CATALOG, 'keys/firmware-keys')), apps: readTrusted(path.join(CATALOG, 'keys/app-keys')) };
  const problems = [];
  const have = new Set();
  const walk = (d) => fs.existsSync(d) && fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else have.add(path.relative(ROOT, p).split(path.sep).join('/'));
  });
  walk(path.join(ROOT, 'v1'));
  for (const [p, text] of Object.entries(want)) {
    const file = path.join(ROOT, p);
    if (!fs.existsSync(file)) { problems.push(`${p}: missing (run: node tools/catalog.mjs sign ...)`); continue; }
    if (fs.readFileSync(file, 'utf8') !== text) { problems.push(`${p}: not what catalog/ gives (sign again)`); continue; }
    const kind = sigKind(p);
    if (!kind) continue;
    if (!fs.existsSync(file + '.sig')) { problems.push(`${p}.sig: missing`); continue; }
    const v = verifyText(kind, text, fs.readFileSync(file + '.sig', 'utf8'), trusted[kind]);
    if (!v.ok) problems.push(`${p}.sig: ${v.why}`);
  }
  for (const [p, source] of Object.entries(media)) {
    const file = path.join(ROOT, p);
    if (!fs.existsSync(file)) problems.push(`${p}: missing (run: node tools/catalog.mjs sign ...)`);
    else if (!fs.readFileSync(file).equals(fs.readFileSync(source))) problems.push(`${p}: not its source file (sign again)`);
  }
  for (const p of have) if (!want[p] && !media[p] && !(p.endsWith('.sig') && want[p.slice(0, -4)])) problems.push(`${p}: not part of the catalogue`);
  return problems;
}

const cmd = process.argv[2];
try {
  if (cmd === 'sign') sign();
  else if (cmd === 'check') {
    const problems = check();
    if (problems.length) { console.error('catalogue check failed:\n  ' + problems.join('\n  ')); process.exit(1); }
    console.log('catalogue ok: v1/ matches catalog/ and every signature verifies');
  } else {
    console.error('usage: node tools/catalog.mjs sign --firmware-key <file> --app-key <file> | check');
    process.exit(2);
  }
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
