// Plays the production build offline after an update. The service worker keeps
// scripts by name and one copy of the page; if the two ever come from different
// releases, a player without a connection gets an old game or a blank page.
//
// Releases are made from one build by giving every script a new name, which is
// all a real release changes for the cache. The first one is served with the
// service worker of v2.8.0, because that is what players have installed.
import { chromium } from 'playwright';
import { build } from 'vite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TUTORIAL_KEYS } from './helpers/playtestPage.mjs';

const TEST = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TEST, '..');
const PUBLIC = path.join(ROOT, 'public');
const DIST = fs.mkdtempSync(path.join(os.tmpdir(), 'clowder-offline-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const save = JSON.parse(fs.readFileSync(path.join(TEST, 'test_saves/test-save-everything-unlocked.json'), 'utf8'));
save.flags = { ...save.flags, tutorial_complete: true, clowder_intro_shown: true };
save.lastPlayedTimestamp = Date.now();

let release = 1;
let online = true;
let missing = [];
const named = (text) => text.replace(/(-[\w-]{8})\.(js|css)\b/g, `$1.r${release}.$2`);
const server = http.createServer((request, response) => {
  if (!online) { request.socket.destroy(); return; }
  const url = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (url.startsWith('/api/')) { response.writeHead(200, { 'content-type': 'application/json' }).end('{"user":null}'); return; }
  const send = (file, change) => {
    const body = fs.readFileSync(file);
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    response.end(change ? named(body.toString()) : body);
  };
  if (url === '/' || url === '/index.html') return send(path.join(DIST, 'index.html'), true);
  if (url === '/sw.js') return send(release === 0 ? path.join(TEST, 'helpers/sw-v2.8.0.js') : path.join(PUBLIC, 'sw.js'));
  const script = path.join(DIST, url.replace(`.r${release}.`, '.'));
  if (/\.(js|css)$/.test(url) && url.includes(`.r${release}.`) && fs.existsSync(script)) return send(script, true);
  const asset = path.join(PUBLIC, url);
  if (asset.startsWith(PUBLIC) && fs.existsSync(asset) && fs.statSync(asset).isFile()) return send(asset);
  missing.push(url);
  response.writeHead(404).end();
});

let browser;
const cleanUp = () => { server.close(); server.closeAllConnections(); fs.rmSync(DIST, { recursive: true, force: true }); };
const hardStop = setTimeout(() => { console.error('Out of time'); cleanUp(); process.exit(3); }, 400_000);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { cleanUp(); process.exit(130); });

let failed = 0;
async function scenario(name, visits) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.route('https://analytics.stephens.page/**', (route) => route.fulfill({ body: '' }));
    await context.addInitScript(([json, keys]) => {
      if (!localStorage.getItem('clowder_save_slot_1')) localStorage.setItem('clowder_save_slot_1', json);
      for (const key of keys) localStorage.setItem(key, '1');
    }, [JSON.stringify(save), TUTORIAL_KEYS]);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const title = (timeout) => page.waitForFunction(() => window.__clowderGame?.scene.isActive('TitleScene'), null, { timeout });
    online = true;
    missing = [];
    for (const each of visits) {
      release = each;
      await page.goto(origin);
      await title(60_000);
      // Let a new worker take over and finish writing, as it would in a visit of a few seconds.
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.waitForTimeout(3000);
    }
    assert.deepEqual(missing, [], 'files the server does not have');
    const kept = await page.evaluate(async () => {
      const list = {};
      for (const key of await caches.keys()) {
        const requests = await (await caches.open(key)).keys();
        const paths = requests.map((r) => new URL(r.url).pathname);
        list[key] = [`${paths.length} files`, ...paths.filter((p) => /\.(js|css|html)$|^\/$/.test(p))];
      }
      return list;
    });

    online = false;
    await context.setOffline(true);
    try {
      await page.goto(origin);
      await title(20_000);
      const scripts = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((p) => p.startsWith('/assets/') && p.endsWith('.js')));
      assert.ok(scripts.length > 1, 'no scripts were loaded');
      assert.deepEqual(scripts.filter((s) => !s.includes(`.r${release}.`)), [], `scripts of another release than ${release}`);
      await page.evaluate(() => window.__clowderGame.scene.getScene('TitleScene').session.activateSaveSlot(1, { kind: 'continue' }));
      await page.waitForFunction(() => window.__clowderGame.scene.isActive('GuildhallScene'), null, { timeout: 20_000 });
      await page.evaluate(() => window.__clowderGame.scene.start('ChaseScene', { difficulty: 'easy', jobId: 'mill_mousing', catId: 'player_wildcat' }));
      await page.waitForFunction(() => window.__clowderGame.scene.isActive('ChaseScene') && document.body.classList.contains('world3d'), null, { timeout: 20_000 });
      assert.deepEqual(errors, []);
      console.log(`  ✓ ${name}`);
    } catch (error) {
      failed++;
      console.log(`  ✗ ${name}: ${error.message.split('\n')[0]}`);
      console.log(`    page: ${JSON.stringify(await page.evaluate(() => [document.title, document.body?.innerText.slice(0, 80), [...document.scripts].map((s) => s.src)]).catch(() => 'gone'))}`);
      console.log(`    errors: ${JSON.stringify(errors)}`);
      console.log(`    kept: ${JSON.stringify(kept, null, 1)}`);
    }
  } finally {
    await context.close();
  }
}

let origin;
try {
  await build({ root: ROOT, logLevel: 'error', build: { outDir: DIST, emptyOutDir: true, copyPublicDir: false } });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
  await scenario('v2.8.0, then one visit to the new release', [0, 0, 1]);
  await scenario('v2.8.0, then two visits to the new release', [0, 0, 1, 1]);
  await scenario('An update on top of an update', [0, 0, 1, 2]);
  await scenario('First install, two visits', [1, 1]);
  await scenario('First install, one visit', [1]);
} catch (error) {
  failed++;
  console.error(`  ✗ ${error.stack}`);
} finally {
  clearTimeout(hardStop);
  await browser?.close().catch(() => {});
  cleanUp();
}
process.exitCode = failed ? 1 : 0;
