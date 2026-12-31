// Play the first day in both versions of town, including a slow asset download.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { stubOutsideServices, waitForTitle } from './helpers/playtestPage.mjs';

const base = process.env.DEV_SERVER_URL ?? 'http://localhost:3200/';
const browser = await chromium.launch();
try {
  for (const flat of [false, true]) {
    const url = new URL(base);
    if (flat) url.searchParams.set('flat', '1');
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    await stubOutsideServices(page);
    page.setDefaultTimeout(15000);
    // Hold one asset so even a fast local boot has an observable loading state.
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/assets/sprites/crest.png', route => held.then(() => route.continue()), { times: 1 });
    try {
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#boot-progress[value]');
      assert.match(await page.locator('#boot-screen').innerText(), /Loading game… [0-9]+%/);
      assert.equal(await page.locator('#status-bar, #bottom-bar').filter({ visible: true }).count(), 0);
    } finally {
      release();
    }
    await waitForTitle(page);
    assert.equal(await page.locator('#boot-screen').count(), 0);
    await page.evaluate(() => new Promise(resolve => window.__clowderGame.events.once('postrender', () => resolve())));
    const canvas = await page.locator('#game-container canvas').boundingBox();
    await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + 470 * canvas.height / 844);
    await page.locator('.cat-name-input').fill('Juniper');
    await page.locator('.cat-name-submit').click();
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await page.locator('.first-job .panel-close').click();
    await page.locator('[data-scene=town]').click();
    await page.waitForSelector('body.in-square .street-player');
    assert.equal(await page.locator('body.town-3d').count(), flat ? 0 : 1);

    // Read world coordinates because the camera follows the cat in the miniature.
    for (const [key, axis, sign] of [['w', 'y', -1], ['a', 'x', -1], ['s', 'y', 1], ['d', 'x', 1]]) {
      const coordinate = !flat && axis === 'y' ? 'z' : axis;
      const start = await page.evaluate(axis => {
        const { street } = window.__clowderGame.scene.getScene('TownMapScene');
        return (street.town?.lead ?? street.pos)[axis];
      }, coordinate);
      await page.keyboard.press(key);
      await page.waitForFunction(({ coordinate, start, sign }) => {
        const { street } = window.__clowderGame.scene.getScene('TownMapScene');
        return ((street.town?.lead ?? street.pos)[coordinate] - start) * sign > 0;
      }, { coordinate, start, sign });
    }
    if (flat) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForSelector('.street-player', { state: 'detached' });
      await page.focus('[data-scene=town]');
      await page.keyboard.press('w');
      await page.waitForFunction(() => window.__clowderGame.scene.getScene('TownMapScene').playerPos.row === 7);
    }
    await page.close();
    console.log('Day one loading, navigation and WASD passed in', flat ? 'flat town' : '3D town');
  }
} finally {
  await browser.close();
}
