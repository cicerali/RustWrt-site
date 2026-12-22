// The site's checks: the rules (versions, which app fits which router), the catalogue (v1/ matches catalog/ and is
// signed), the build, and every link between the built pages. Run before every commit and before a deploy.
//
//   node tools/check.mjs

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, LANGS, ROOT, appFits, imageSize, screenshotsFor, compareVersions, isReleaseVersion, readTrusted, signText, verifyText } from './lib.mjs';
import { STRINGS } from './i18n.mjs';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log(`  ok: ${name}`); } catch (e) { failures++; console.log(`  FAIL: ${name}: ${e.message}`); }
}

console.log('==> rules');
test('versions compare as semver, build metadata ignored', () => {
  assert.ok(compareVersions('0.1.10', '0.1.9') > 0);
  assert.ok(compareVersions('0.2.0', '0.1.99') > 0);
  assert.ok(compareVersions('1.0.0-rc.1', '1.0.0') < 0);
  assert.ok(compareVersions('1.0.0-rc.2', '1.0.0-rc.10') < 0);
  assert.equal(compareVersions('0.1.0+abc', '0.1.0'), 0);
  assert.ok(isReleaseVersion('0.1.1') && !isReleaseVersion('0.1.1+2c6f4c9') && !isReleaseVersion('v0.1.1'));
});
test('an app fits only a router with a store, its ABI, enough API and the capabilities', () => {
  const dev = { id: 'r', abi: 'mips', app_store: true };
  const os = { apps_api: 6, capabilities: { r: ['tun'] } };
  const v = (o) => ({ api: 3, capabilities: [], files: [{ abi: 'mips' }], ...o });
  assert.ok(appFits(v(), dev, os));
  assert.ok(!appFits(v(), { ...dev, app_store: false }, os));
  assert.ok(!appFits(v({ files: [{ abi: 'mipsel' }] }), dev, os));
  assert.ok(!appFits(v({ api: 7 }), dev, os));
  assert.ok(appFits(v({ capabilities: ['tun'] }), dev, os));
  assert.ok(!appFits(v({ capabilities: ['tun'] }), dev, { ...os, capabilities: { r: [] } }));
  assert.ok(!appFits(v(), dev, null));
});
test('every app category has a name in every language', () => {
  for (const lang of LANGS) for (const c of CATEGORIES) assert.ok(STRINGS[lang][`category.${c}`], `${lang}: category.${c}`);
});
test('a picture is a PNG or a WebP whose size is read from its header', () => {
  const png = Buffer.alloc(32);
  png.writeUInt32BE(0x89504e47, 0); png.writeUInt32BE(0x0d0a1a0a, 4); png.write('IHDR', 12, 'latin1');
  png.writeUInt32BE(256, 16); png.writeUInt32BE(128, 20);
  assert.deepEqual(imageSize(png), { type: 'png', width: 256, height: 128 });
  const webp = (chunk, fill) => { const b = Buffer.alloc(32); b.write('RIFF', 0, 'latin1'); b.write('WEBP', 8, 'latin1'); b.write(chunk, 12, 'latin1'); fill(b); return b; };
  assert.deepEqual(imageSize(webp('VP8 ', (b) => { b.writeUInt16LE(640, 26); b.writeUInt16LE(400, 28); })), { type: 'webp', width: 640, height: 400 });
  // VP8L: 14 bits of width - 1, then 14 bits of height - 1
  assert.deepEqual(imageSize(webp('VP8L', (b) => b.writeUInt32LE((255) | (99 << 14), 21))), { type: 'webp', width: 256, height: 100 });
  assert.deepEqual(imageSize(webp('VP8X', (b) => { b.writeUIntLE(1279, 24, 3); b.writeUIntLE(799, 27, 3); })), { type: 'webp', width: 1280, height: 800 });
  assert.equal(imageSize(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
  assert.equal(imageSize(Buffer.alloc(8)), null);
});
test('screenshots shown in a language: its own and the untagged ones, else the English ones', () => {
  const s = (file, lang) => ({ file, lang: lang || null });
  const ids = (list, lang) => screenshotsFor(list, lang).map((x) => x.file);
  assert.deepEqual(ids([s('a', 'en'), s('b', 'tr'), s('c')], 'tr'), ['b', 'c']);
  assert.deepEqual(ids([s('a', 'en'), s('b', 'tr'), s('c')], 'en'), ['a', 'c']);
  assert.deepEqual(ids([s('a', 'en'), s('b', 'tr')], 'de'), ['a'], 'no German ones: the English ones');
  assert.deepEqual(ids([], 'tr'), []);
});
test('a catalogue signature verifies only with its own context and key', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const raw = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url');
  const keysFile = path.join(fs.mkdtempSync(path.join(ROOT, '.check-')), 'keys');
  fs.writeFileSync(keysFile, `ed25519 ${raw.toString('base64')} test\n`);
  try {
    const trusted = readTrusted(keysFile);
    const pem = privateKey.export({ format: 'pem', type: 'pkcs8' });
    const sig = signText('firmware', '{"a":1}\n', pem);
    assert.ok(verifyText('firmware', '{"a":1}\n', sig, trusted).ok);
    assert.ok(!verifyText('apps', '{"a":1}\n', sig, trusted).ok, 'a firmware signature must not pass for apps');
    assert.ok(!verifyText('firmware', '{"a":2}\n', sig, trusted).ok, 'a changed file must not verify');
    assert.ok(!verifyText('firmware', '{"a":1}\n', sig, []).ok, 'an unknown key must not verify');
  } finally {
    fs.rmSync(path.dirname(keysFile), { recursive: true, force: true });
  }
});

console.log('==> catalogue and build');
const node = (...a) => execFileSync(process.execPath, a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
test('v1/ matches catalog/ and every signature verifies', () => { node('tools/catalog.mjs', 'check'); });
test('the site builds', () => { node('tools/build.mjs'); });

console.log('==> links between the pages');
test('every local link and image points at a built file', () => {
  const dist = path.join(ROOT, 'dist');
  const pages = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html')) pages.push(p);
  });
  walk(dist);
  const broken = new Set();
  for (const p of pages) {
    for (const [, ref] of fs.readFileSync(p, 'utf8').matchAll(/(?:href|src)="(\/[^"#?]*)"/g)) {
      let f = path.join(dist, ref);
      if (ref.endsWith('/')) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) broken.add(`${path.relative(dist, p)} -> ${ref}`);
    }
  }
  assert.equal(broken.size, 0, [...broken].slice(0, 10).join(', '));
  assert.ok(pages.length > 10, `only ${pages.length} pages`);
});

if (failures) { console.log(`${failures} check(s) failed`); process.exit(1); }
console.log('All site checks passed.');
