// node standalone/tools/shot.cjs <out-prefix> <url> [phone|wide|both] ['<js in page after start>'] ; START=0 keeps the title, WAIT=ms
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [, , out, url, which = 'both', script = ''] = process.argv;
  const installed = '/opt/pw-browsers/chromium';
  const browser = await chromium.launch({ executablePath: fs.existsSync(installed) ? installed : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([['phone', 390, 844, 2, true], ['wide', 1280, 720, 1, false], ['small', 640, 360, 1, false]].filter(([k]) => k === which || (which === 'both' && k !== 'small')).map(async ([k, width, height, dpr, touch]) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch });
    let bytes = 0, requests = 0;
    page.on('response', async r => { requests++; if (r.status() > 399) console.log(k, r.status(), r.url()); bytes += (await r.body().catch(() => '')).length; });
    page.on('pageerror', e => console.log(k, 'ERROR', e.message));
    page.on('console', m => { if (m.type() === 'error') console.log(k, m.text().slice(0, 300)); });
    await page.goto(url);
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
    if (process.env.START !== '0') { if (touch) await page.touchscreen.tap(width / 2, height / 2); else await page.mouse.click(width / 2, height / 2); }
    if (script) await page.evaluate(script);
    await page.waitForTimeout(Number(process.env.WAIT || 1500));
    await page.screenshot({ path: `${out}-${k}.png` });
    console.log(k, await page.evaluate(() => JSON.stringify({ state: __solo.state(), ...__solo.world3d.stats() })), `${requests} requests, ${Math.round(bytes / 1024)} KB raw`);
  }));
  await browser.close();
})();
