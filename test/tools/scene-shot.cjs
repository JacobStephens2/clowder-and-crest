// node test/tools/scene-shot.cjs <out-prefix> <SceneKey> ['<json scene data>'] [phone|laptop|both] ['<js run in page before the shot>']
// Starts a real game scene from the everything-unlocked save and photographs it.
// Needs the dev server: LAB=http://127.0.0.1:3201   Add FLAT=1 for the old flat look.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const installed = '/opt/pw-browsers/chromium';
(async () => {
  const [, , out, scene, data = '{}', which = 'both', script = ''] = process.argv;
  const save = JSON.parse(fs.readFileSync(path.join(__dirname, '../test_saves/test-save-everything-unlocked.json'), 'utf8'));
  save.lastPlayedTimestamp = Date.now(); // no "welcome back" report
  save.flags = { ...save.flags, tutorial_complete: true, clowder_intro_shown: true };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || (fs.existsSync(installed) ? installed : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const sizes = { phone: { width: 390, height: 844, dpr: 2, touch: true }, laptop: { width: 1366, height: 768, dpr: 1, touch: false } };
  await Promise.all(Object.entries(sizes).filter(([k]) => which === 'both' || which === k).map(async ([k, s]) => {
    const page = await browser.newPage({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.dpr, hasTouch: s.touch, isMobile: s.touch });
    page.on('pageerror', e => console.log(k, 'ERROR', e.message));
    page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Failed to load resource|AudioContext/.test(m.text())) console.log(k, m.text().slice(0, 400)); });
    await page.route(/analytics|\/api\//, r => r.abort());
    await page.addInitScript(json => { localStorage.setItem('clowder_save_slot_1', json); localStorage.setItem('clowder_tutorial_shown', '1'); }, JSON.stringify(save));
    await page.goto(`${process.env.LAB || 'http://127.0.0.1:3201'}/${process.env.FLAT ? '?flat=1' : ''}`);
    await page.waitForFunction(() => window.__clowderGame?.scene.isActive('TitleScene'), null, { timeout: 60000 });
    await page.evaluate(async () => { const t = window.__clowderGame.scene.getScene('TitleScene'); await t.session.activateSaveSlot(1, { kind: 'continue' }); });
    await page.waitForTimeout(700);
    await page.evaluate(([key, d]) => {
      document.querySelectorAll('.narrative-overlay,.day-transition-overlay,#overlay-layer > div:not([id])').forEach(e => e.remove());
      const g = window.__clowderGame;
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key);
      document.body.classList.remove('title-view', 'in-town', 'in-square', 'at-home');
      // A real job hides the guild's bars; see `body.on-job` in overlay.css.
      document.body.classList.toggle('on-job', !!d.jobId);
      g.scene.start(key, d);
    }, [scene, JSON.parse(data)]);
    await page.waitForTimeout(700);
    // Tutorials pause the scene until their button is pressed.
    for (let i = 0; i < 3; i++) { const b = page.locator('.scene-tutorial button').first(); if (await b.count()) { await b.evaluate(e => e.click()); await page.waitForTimeout(200); } }
    if (script) await page.evaluate(script);
    await page.waitForTimeout(Number(process.env.WAIT || 1200));
    await page.screenshot({ path: `${out}-${k}.png` });
    console.log(k, 'active:', await page.evaluate(() => window.__clowderGame.scene.getScenes(true).map(s => s.scene.key).join()));
  }));
  await browser.close();
})();
