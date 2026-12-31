// Play three real commissions with pointer and keyboard input. Use a fresh,
// signed-out browser context. No fabricated saves, scores, or result events.
// Run: node test/guild-playtest.mjs   (DEV_SERVER_URL=... tests a server that is already running)
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startPlaytestServer } from './helpers/PlaytestServer.mjs';

const server = process.env.DEV_SERVER_URL ? null : startPlaytestServer(fileURLToPath(new URL('..', import.meta.url)));
process.once('exit', () => server?.kill());
for (const [signal, code] of [['SIGTERM', 143], ['SIGINT', 130]]) process.once(signal, () => process.exit(code));
const url = process.env.DEV_SERVER_URL ?? await server.origin;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', res => { if (res.status() >= 400) errors.push([res.status(), res.url()]); });
await page.route('**/api/auth/me', route => route.fulfill({ json: { user: null } }));
await page.route('https://analytics.stephens.page/**', route => route.fulfill({ status: 204 }));
page.setDefaultTimeout(12000);
const click = selector => page.locator(selector).click();
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('clowder_save_slot_1')));
const shot = name => page.screenshot({ path: 'test/screenshots/guild/' + name + '.png' });
const sleep = ms => page.waitForTimeout(ms);
async function canvas(x, y) {
  const box = await page.locator('#game-container canvas').boundingBox();
  await page.mouse.click(box.x + x * box.width / 390, box.y + y * box.height / 844);
}
async function title() {
  await page.goto(url);
  await page.waitForFunction(() => window.__clowderGame?.scene.isActive('TitleScene'), null, { timeout: 30000 });
  await sleep(500);
}
async function quitHunt(showTutorial = false) {
  await click('[data-game=hunt]');
  if (showTutorial) await click('.scene-tutorial');
  await page.waitForFunction(() => window.__clowderGame?.scene.isActive('HuntScene'));
  await canvas(195, 770);
}
async function playHunt() {
  let caught = false;
  for (let i = 0; i < 800; i++) {
    const { done, hole, x, y } = await page.evaluate(() => {
      const scene = window.__clowderGame.scene.getScene('HuntScene');
      const rat = scene.activeRats.find(r => !r.caught && r.type !== 'poison');
      return { done: scene.finished, hole: rat?.holeIndex, x: rat?.hitZone.x, y: rat?.hitZone.y };
    });
    if (done) return;
    if (hole != null) {
      if (caught) await page.keyboard.press('QWEASDZXC'[hole]);
      else {
        await canvas(x, y);
        assert.equal(await page.evaluate(() => window.__clowderGame.scene.getScene('HuntScene').combo), 1);
        caught = true;
      }
    }
    await sleep(60);
  }
  assert.fail('Hunt stalled');
}
async function playSprint() {
  for (let i = 0; i < 500; i++) {
    const move = await page.evaluate(() => {
      const s = window.__clowderGame.scene.getScene('CourierRunScene');
      if (s.finished) return null;
      const danger = s.obstacles.filter(o => o.active && o.x > 35 && o.x < 145);
      const lanes = [1, 0, 2].filter(l => !danger.some(o => o.lane === l));
      if (lanes.includes(s.currentLane) || !lanes.length) return 0;
      return Math.sign(lanes[0] - s.currentLane);
    });
    if (move == null) return;
    if (move) await page.keyboard.press(move > 0 ? 'ArrowDown' : 'ArrowUp');
    await sleep(55);
  }
  assert.fail('Sprint stalled');
}
async function playCrates() {
  const { grid, playerStart, crates, targets } = await page.evaluate(() =>
    window.__clowderGame.scene.getScene('SokobanScene').level);
  // Find a route on the displayed board, then actually play the moves.
  const size = grid[0].length;
  const cell = p => p.r * size + p.c;
  const floor = x => grid[Math.floor(x / size)]?.[x % size] === 2;
  const queue = [[cell(playerStart), crates.map(cell), []]];
  const visited = new Set();
  for (const [pos, boxes, moves] of queue) {
    if (targets.every(t => boxes.includes(cell(t)))) {
      for (const key of moves) { await page.keyboard.press(key); await sleep(130); }
      return;
    }
    const key = [pos, ...boxes].join(',');
    if (visited.has(key)) continue;
    visited.add(key);
    for (const [key, delta] of Object.entries({ ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 })) {
      const next = pos + delta;
      if (!floor(next)) continue;
      if (boxes.includes(next) && (!floor(next + delta) || boxes.includes(next + delta))) continue;
      queue.push([next, boxes.map(x => x === next ? x + delta : x), [...moves, key]]);
    }
  }
  assert.fail('Unsolvable crates');
}
try {
  await title();
  await canvas(195, 470);
  await page.locator('.cat-name-input').fill('Juniper');
  await click('.cat-name-submit');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await click('.first-job .desk-action');
  const firstJob = await page.locator('.job-picker h2').innerText();
  for (let attempt = 0; attempt < 2; attempt++) {
    await quitHunt(attempt === 0);
    await page.waitForSelector('.job-picker');
    assert.equal(await page.locator('.job-picker h2').innerText(), firstJob);
    assert.match(await page.locator('.job-lead').innerText(), /Juniper/);
    assert.equal(await page.locator('.job-picker [data-game]').count(), 2);
    const retry = await save();
    assert.equal(retry.fish, 15);
    assert.deepEqual(retry.workday.failed, []);
    assert.deepEqual(retry.workday.worked, []);
  }
  for (const [name, play] of [['hunt', playHunt], ['courier_run', playSprint], ['sokoban', playCrates]]) {
    if (name !== 'hunt') await click('#jobs-desk .featured');
    await click('.minigame-btn.featured[data-game=' + name + ']');
    if (name !== 'hunt') await click('.scene-tutorial');
    await sleep(360);
    await shot(name);
    await play();
    await page.waitForSelector('#result-continue');
    await sleep(360);
    await shot(name + '-won');
    const earned = await save();
    console.log(name, 'day', earned.day, 'fish', earned.fish, 'jobs', earned.totalJobsCompleted);
    assert.equal(earned.flags.lastSealDay, earned.day);
    assert.equal(earned.flags.guildSeals, earned.day % 3);
    assert.equal(earned.totalJobsCompleted, earned.day);
    assert.match(await page.locator('.job-result').innerText(), /Encore/);
    await click('#result-continue');
    await page.waitForSelector('#jobs-desk:not([inert])');
    if (name === 'hunt') {
      await title();
      await canvas(195, 470);
      await page.getByRole('button', { name: /Slot 1: Juniper/ }).click();
      await page.waitForSelector('#jobs-desk .offer');
      assert.equal(await page.locator('#jobs-desk .offer').count(), 2);
      assert.equal(await page.locator('#jobs-desk .stamped').count(), 1);
      assert.equal(await page.locator('#roster-desk .ready').count(), 1);
    }
    if (name === 'sokoban') {
      // Spend the Encore on a different job. The guild always draws pest control in chapter one.
      await click('#jobs-desk .square-jobs');
      const hunt = page.locator('.town-overlay .offer').filter({ hasText: 'Rat Hunt' }).first();
      const jobId = await hunt.getAttribute('data-job-id');
      const pay = parseInt(await hunt.locator('.offer-pay').innerText(), 10);
      await hunt.click();
      await quitHunt();
      await page.locator('#roster-desk .desk-cat').filter({ hasText: 'Worked' }).waitFor();
      const failed = await save();
      assert.deepEqual(failed.workday.failed, [jobId]);
      assert.deepEqual(failed.workday.worked, [earned.cats[0].id]);
      assert.equal(failed.fish, earned.fish - Math.floor(pay * 0.3));
      assert.equal(failed.totalJobsCompleted, 3);
      assert.equal(await page.locator('.job-picker').count(), 0);
      await click('#end-day-yes');
    } else {
      await click('#guild-desks [data-desk=end]');
    }
    await page.waitForSelector('.dawn-report');
    if (name === 'sokoban') {
      assert.match(await page.locator('.dawn-report').innerText(), /Guild feast/);
      assert.equal((await save()).cats[0].mood, 'happy');
      await sleep(380);
      await shot('feast');
    }
    await click('.dawn-report button');
    await page.waitForSelector('.day-transition-overlay', { state: 'detached' });
  }
  assert.equal((await save()).day, 4);
  await click('[data-scene=town]');
  await sleep(700);
  await page.locator('.street-stray').first().click();
  await click('.recruit-deny');
  await page.locator('.street-stray').first().click();
  await page.locator('.recruit-name-input').fill('Moss');
  await click('.recruit-name-submit');
  for (let i = 0; i < 4; i++) { await sleep(300); await page.mouse.click(683, 384); }
  await sleep(900);
  assert.equal((await save()).cats.length, 2);
  await click('#jobs-desk .featured');
  await page.waitForSelector('.assign-cat-btn');
  await sleep(380);
  await shot('assign');
  assert.equal(await page.locator('.assign-cat-btn').count(), 2);
  await click('.assign-cat-btn[data-cat-index="1"]');
  await click('#change-cat');
  await click('.assign-cat-btn[data-cat-index="0"]');
  assert.match(await page.locator('.job-lead').innerText(), /Juniper/);
  await click('#choice-close');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForSelector('.town-overlay .offer');
  await sleep(380);
  await shot('mobile-board');
  assert.equal(await page.locator('#jobs-desk').isVisible(), false);
  assert.equal(await page.locator('.town-overlay .offer').count(), 3);
  assert.deepEqual(errors, []);
  console.log('Free retries, reload, encore, paid quit, feast, recruitment, assignment, responsive board passed.');
} catch (error) {
  await shot('failure');
  console.error(errors, (await page.locator('body').innerText()).slice(-360));
  throw error;
} finally {
  await browser.close();
  await server?.close();
}
