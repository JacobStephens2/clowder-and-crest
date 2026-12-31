import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startPlaytestServer } from './helpers/PlaytestServer.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let server;
let browser;

function abort(code) {
  void browser?.close().catch(() => {});
  server?.kill();
  process.exit(code);
}

const deadline = setTimeout(() => {
  console.error('Room playtest exceeded 90 seconds');
  abort(3);
}, 90_000);
deadline.unref();
process.once('SIGINT', () => abort(130));
process.once('SIGTERM', () => abort(143));

test('Room furniture moves immediately checkpoint the selected Save slot', { timeout: 45_000 }, async () => {
  server = startPlaytestServer(ROOT);
  try {
    const origin = await server.origin;
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await context.newPage();
      const failures = [];
      page.on('pageerror', (error) => failures.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') failures.push(message.text());
      });
      page.on('requestfailed', (request) => failures.push(`${request.url()}: ${request.failure()?.errorText}`));
      page.on('response', (response) => {
        if (response.status() >= 500) failures.push(`${response.status()} ${response.url()}`);
      });
      await page.route('https://analytics.stephens.page/**', (route) => route.fulfill({ body: '' }));
      await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: null } }));
      if (process.env.PLAYTEST_LOOK === 'flat') await page.addInitScript(() => localStorage.setItem('clowder_miniature', 'off'));

      // Seed a fresh browser context before boot so Continue sees all three slots.
      await page.addInitScript(async () => {
        const { createDefaultSave } = await import('/src/systems/SaveManager.ts');
        const save = createDefaultSave('Juniper');
        save.chapter = 2;
        save.rooms.find((room) => room.id === 'kitchen').unlocked = true;
        save.flags = { tutorial_complete: true, clowder_intro_shown: true, wish_day_1: true };
        save.furniture = [{ furnitureId: 'straw_bed', room: 'sleeping', gridX: 1, gridY: 2 }];
        localStorage.setItem('clowder_save_slot_1', JSON.stringify(createDefaultSave('Clover')));
        localStorage.setItem('clowder_save_slot_2', JSON.stringify(save));
        localStorage.setItem('clowder_save_slot_3', JSON.stringify(createDefaultSave('Fern')));
      });
      const waitForScene = (scene) => page.waitForFunction((key) => window.__clowderGame?.scene.isActive(key), scene);
      await page.goto(origin);
      await waitForScene('TitleScene');
      const canvas = await page.locator('#game-container canvas').boundingBox();
      const point = (x, y) => [canvas.x + x / 390 * canvas.width, canvas.y + y / 844 * canvas.height];
      await page.mouse.click(...point(195, 470));
      await page.getByRole('button', { name: /^Slot 2: Juniper/ }).click();
      await waitForScene('GuildhallScene');
      await page.locator('[data-enter="sleeping"]').click();
      await waitForScene('RoomScene');

      const untouchedSlots = () => page.evaluate(() => [1, 3].map((slot) => localStorage.getItem(`clowder_save_slot_${slot}`)));
      const readPlacement = () => page.evaluate(() => {
        const stored = JSON.parse(localStorage.getItem('clowder_save_slot_2'));
        return stored.furniture.find(({ furnitureId }) => furnitureId === 'straw_bed');
      });
      const untouched = await untouchedSlots();
      const drag = async (from, to) => {
        await page.mouse.move(...point(...from));
        await page.mouse.down();
        await page.mouse.move(...point(...to), { steps: 12 });
        await page.mouse.up();
      };
      const [bedX, bedY] = [195, 368];
      await page.evaluate(() => { window.oldRoom = window.__clowderGame.scene.getScene('RoomScene').children.list[0]; });
      await drag([99, 320], [bedX, bedY]);
      const rearranged = await readPlacement();

      // Phaser restarts the current room after an in-grid move. The bed itself is a
      // picture or part of the 3D room; what can be dragged is there in both.
      await page.waitForFunction(([x, y]) => {
        const { list } = window.__clowderGame.scene.getScene('RoomScene').children;
        return list[0] && list[0] !== window.oldRoom && list.some((o) => o.input?.draggable && Math.hypot(o.x - x, o.y - y) < 4);
      }, [bedX, bedY]);
      await drag([195, 368], [195, 550]);
      await page.getByRole('heading', { name: 'Move Straw Bed' }).waitFor();
      await page.getByRole('button', { name: 'Kitchen', exact: true }).click();
      const movedToKitchen = await readPlacement();

      assert.deepEqual(failures, [], 'unexpected browser errors');
      assert.deepEqual(await untouchedSlots(), untouched, 'inactive slots stay byte-for-byte intact');
      assert.deepEqual(rearranged, { furnitureId: 'straw_bed', room: 'sleeping', gridX: 3, gridY: 3 });
      assert.deepEqual(movedToKitchen, { furnitureId: 'straw_bed', room: 'kitchen', gridX: 1, gridY: 0 });
    } finally {
      await context.close();
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      await server.close();
      clearTimeout(deadline);
    }
  }
});
