// node test/tools/stage-shot.cjs <out-prefix> "<query>" [phone|laptop|both]
// Photographs a stage from lab.html. Needs the dev server: LAB=http://127.0.0.1:3201
const { chromium } = require('playwright');
const fs = require('fs');
const installed = '/opt/pw-browsers/chromium';
(async () => {
  const [, , out, query, which = 'both'] = process.argv;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || (fs.existsSync(installed) ? installed : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const sizes = { phone: { width: 390, height: 844, dpr: 2 }, laptop: { width: 1366, height: 768, dpr: 1 } };
  await Promise.all(Object.entries(sizes).filter(([k]) => which === 'both' || which === k).map(async ([k, s]) => {
    const page = await browser.newPage({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.dpr });
    page.on('pageerror', e => console.log(k, 'ERROR', e.message));
    page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Failed to load resource/.test(m.text())) console.log(k, m.text().slice(0, 600)); });
    await page.goto(`${process.env.LAB || 'http://127.0.0.1:3201'}/lab.html?${query}`);
    await page.waitForSelector('body[data-ready]', { timeout: 60000 }).catch(() => console.log(k, 'never became ready'));
    await page.waitForTimeout(1200);
    console.log(k, JSON.stringify(await page.evaluate(() => window.__world3d?.stats())));
    await page.screenshot({ path: `${out}-${k}.png` });
  }));
  await browser.close();
})();
