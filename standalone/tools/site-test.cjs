// node standalone/tools/site-test.cjs <game folder> : builds for each site and checks the calls that site receives.
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const http = require('http'); const fs = require('fs'); const path = require('path');
const game = process.argv[2] ?? 'sample'; const root = path.join(__dirname, '../../dist-standalone');
const MOCK = {
  poki: `const c=window.__calls=[];const l=n=>()=>{c.push(n)};window.PokiSDK={init:async()=>{c.push('init')},gameLoadingFinished:l('loaded'),gameplayStart:l('start'),gameplayStop:l('stop'),commercialBreak:async f=>{c.push('advert');f&&f();await new Promise(r=>setTimeout(r,200))},rewardedBreak:async()=>true}`,
  crazygames: `const c=window.__calls=[];const l=n=>()=>{c.push(n)};window.CrazyGames={SDK:{environment:'crazygames',init:async()=>{c.push('init')},game:{loadingStart:l('loading'),loadingStop:l('loaded'),gameplayStart:l('start'),gameplayStop:l('stop'),happytime:l('joy'),settings:{muteAudio:false},addSettingsChangeListener(){}},ad:{requestAd:(k,o)=>{c.push('advert');o.adStarted();setTimeout(o.adFinished,200)}},data:localStorage}}`,
};
(async () => {
  for (const site of ['poki', 'crazygames']) execSync(`npx vite build -c standalone/vite.config.ts --logLevel error`, { cwd: path.join(__dirname, '../..'), env: { ...process.env, GAME: game, SITE: site } });
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png' };
  const server = http.createServer((q, s) => { const f = path.join(root, decodeURI(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0, '127.0.0.1');
  await new Promise(r => server.on('listening', r));
  const installed = '/opt/pw-browsers/chromium';
  const browser = await chromium.launch({ executablePath: fs.existsSync(installed) ? installed : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? '✓' : '✗', name, more); };
  for (const site of ['poki', 'crazygames']) for (const blocked of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } }); const errors = []; const outside = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(u => u.hostname !== '127.0.0.1', r => { outside.push(r.request().url()); return blocked ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: MOCK[site] }); });
    await page.goto(`http://127.0.0.1:${server.address().port}/${game}-${site}/`);
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
    const before = await page.evaluate(() => window.__calls?.join(' '));
    await page.mouse.click(320, 180); await page.waitForTimeout(300);
    await page.keyboard.press('KeyP'); await page.waitForTimeout(100); await page.keyboard.press('KeyP'); await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.__calls?.join(' '));
    const tag = `${site}${blocked ? ' (script blocked)' : ''}`;
    if (!blocked) { check(`${tag}: no play before the first tap`, before && !/start/.test(before), before); check(`${tag}: start, stop, start around a pause`, /start stop start$/.test(after), after); }
    check(`${tag}: playing`, await page.evaluate(() => __solo.state()) === 'play'); check(`${tag}: no errors`, !errors.length, errors.join('; '));
    check(`${tag}: asks only the site's own script`, outside.length === 1, outside.join(' ')); check(`${tag}: no links out`, await page.locator('a[href]').count() === 0);
    await page.close();
  }
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})();
