// node standalone/games/maze/playtest.cjs <url> [touch|keys|mouse] : real events only, from the title to a win, a loss, pause, mute, rotation and blocked storage.
const { chromium } = require('playwright'); const fs = require('fs');
const [, , url, how = 'touch', from = '2'] = process.argv; const touch = how === 'touch';
(async () => {
  const exe = '/opt/pw-browsers/chromium';
  const b = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: touch ? { width: 390, height: 700 } : { width: 640, height: 360 }, hasTouch: touch, isMobile: touch });
  if (how === 'mouse') await c.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
  const p = await c.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(url); await p.waitForFunction(() => document.body.dataset.ready === '1');
  let bad = 0; const check = (n, ok, more = '') => { if (!ok) bad++; console.log(ok ? '✓' : '✗', n, more); };
  const state = () => p.evaluate(() => __solo.state()); const T = js => p.evaluate(js);
  const cdp = await c.newCDPSession(p);
  const go = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] };
  const act = async w => {
    if (how === 'keys') { await p.keyboard.press(w === 'act' ? 'Space' : 'Arrow' + w[0].toUpperCase() + w.slice(1)); return; }
    const x = 200 + Math.random() * 60, y = touch ? 420 : 200;
    if (w === 'act') { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); return; }
    const [dx, dy] = go[w], skew = (Math.random() - .5) * 16;
    if (touch) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let k = 1; k < 4; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * 16 * k + dy * skew * k / 3, y: y + dy * 16 * k + dx * skew * k / 3 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx * 24, y + dy * 24); await p.mouse.move(x + dx * 50, y + dy * 50); await p.mouse.up(); }
  };
  if (touch) await p.touchscreen.tap(200, 500); else if (how === 'keys') await p.keyboard.press('Enter'); else await p.mouse.click(320, 200);
  check('one tap starts play', await state() === 'play');
  let turns = 0, taken = 0, wins = 0;
  for (let round = 0; round < 3 && !wins; round++) {
    await T('__solo.game.test.coach()'); const end = Date.now() + 40000;
    while (await state() === 'play' && Date.now() < end) {
      for (const w of await T('__solo.game.test.wishes()')) { const was = await T('__solo.game.test.round().cat.dir'); await act(w); if (w !== 'act') { turns++; const d = ['right', 'down', 'left', 'up'].indexOf(w); const now = await T('({d:__solo.game.test.round().cat.dir,w:__solo.game.test.round().cat.want,o:__solo.game.test.round().over})'); if (now.d === d || now.w === d || now.o) taken++; void was; } }
      await p.waitForTimeout(15);
    }
    if (await T('__solo.game.test.round().over') === 'won') wins++; else if (await state() === 'over') { if (touch) await p.tap('.card .main'); else await p.click('.card .main'); }
  }
  check(`won with real ${how}`, wins === 1); check('every turn reached the cat', turns > 0 && taken >= turns * .97, `${taken} of ${turns}`);
  await p.waitForTimeout(1300); if (touch) await p.tap('.card .main'); else await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  check('next alley starts', await state() === 'play', await T('__solo.game.test.round().spec.name'));
  await p.keyboard.press('KeyP'); await p.waitForTimeout(80); check('P pauses', await state() === 'pause'); await p.keyboard.press('Escape'); await p.waitForTimeout(80); check('Escape goes on', await state() === 'play');
  await p.click('.bar .icon'); check('mute', await p.locator('[aria-label="Sound on"]').count() === 1);
  await p.setViewportSize({ width: touch ? 700 : 500, height: touch ? 390 : 800 }); await p.waitForTimeout(400); check('turned round, still playing', await state() === 'play');
  // Stand still among the dogs until they win, then see how fast the next try begins.
  await T(`__solo.game.test.go(${from}-1)`);
  const t0 = Date.now(); while (await state() === 'play' && Date.now() - t0 < 60000) { await T('__solo.game.test.round().purr=0'); await p.waitForTimeout(60); }
  check('a loss ends the round', await state() === 'over', await p.locator('.card h2').textContent());
  const t1 = Date.now(); await p.click('.card .main'); await p.waitForFunction(() => __solo.state() === 'play' && __solo.game.test.round().time < 200); check('back in play at once', Date.now() - t1 < 1000, `${Date.now() - t1} ms`);
  check('no errors', !errors.length, errors.join('; '));
  await b.close(); process.exit(bad ? 1 : 0);
})();
