// Visual and input regressions for the laptop guildhall. All save data is
// local to a fresh signed-out browser. Start with a new save, then stage
// chapter two and a large late-game roster in that slot.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const url = process.env.DEV_SERVER_URL ?? `http://localhost:${process.env.PLAYTEST_PORT ?? '3200'}/`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1512, height: 828 }, serviceWorkers: 'block' });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
await page.route('**/api/auth/me', r => r.fulfill({ json: { user: null } }));
await page.route('https://analytics.stephens.page/**', r => r.fulfill({ status: 204 }));
page.setDefaultTimeout(10000);
const shot = name => page.screenshot({ path: 'test/screenshots/wide/' + name + '.png' });
async function roomArt(name) {
  const image = page.locator('.hall-backdrop');
  await image.evaluate(img => img.decode());
  assert.equal(await image.getAttribute('src'), 'assets/sprites/scenes/guild-' + name + '.webp');
  assert.ok(await image.isVisible());
}
const wait = ms => page.waitForTimeout(ms);
const click = selector => page.locator(selector).click();
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('clowder_save_slot_1')));
async function canvas(x, y) {
  const r = await page.locator('#game-container canvas').boundingBox();
  await page.mouse.click(r.x + x * r.width / 390, r.y + y * r.height / 844);
}
async function start(fixture) {
  await page.goto(url);
  await page.waitForFunction(() => window.__clowderGame?.scene.isActive('TitleScene'), null, { timeout: 30000 });
  if (fixture) await page.evaluate(data => localStorage.setItem('clowder_save_slot_1', JSON.stringify(data)), fixture);
  await wait(500);
  await canvas(195, 470);
  if (!fixture) {
    await page.locator('.cat-name-input').fill('Juniper');
    await click('.cat-name-submit');
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
  } else {
    await page.getByRole('button', { name: /Slot 1: Juniper/ }).click();
  }
  await page.waitForSelector('.hall-enter');
  await wait(400);
}
try {
  await start();
  await roomArt('lean-to');
  await shot('welcome');
  await click('.first-job .panel-close');
  await shot('lean-to');
  const guild = await save();
  Object.assign(guild, { day: 11, chapter: 2, fish: 182, totalFishEarned: 158, totalJobsCompleted: 12 });
  guild.rooms[1].unlocked = true;
  guild.flags.guildSeals = 2;
  guild.cats[0].assignedRoom = 'sleeping';
  guild.cats[0].level = 3;
  function addCat(breed, name) {
    guild.cats.push({ ...guild.cats[0], id: breed, breed, name, isPlayer: false, level: 2 });
  }
  addCat('russian_blue', 'Mist');
  addCat('tuxedo', 'Inkwell');
  guild.workday = { day: 11, offers: ['mill_mousing','market_letter','lost_object_recovery','tavern_cellar'],
    won: [], failed: [], worked: [], premium: [], contested: [] };
  guild.furniture = ['woolen_blanket', 'scratching_post'].map((furnitureId, gridX) =>
    ({ furnitureId, room: 'sleeping', gridX, gridY: 1 }));
  await start(guild);
  await roomArt('sleeping');
  for (const [width, height] of [[1512,828],[1366,768],[1280,720],[960,600],[1512,828]]) {
    await page.setViewportSize({ width, height });
    await wait(180);
    const overflow = await page.locator('#jobs-desk .desk-scroll').evaluate(e => e.scrollHeight - e.clientHeight);
    assert.ok(overflow <= 1, `Board overflowed by ${overflow}px at ${width}×${height}`);
    const header = await page.locator('#bottom-bar').boundingBox();
    assert.equal(header.y, 0);
    assert.ok((await page.locator('.hall-room').boundingBox()).width > width / 2);
    await shot('guild-' + width);
  }
  assert.equal(await page.locator('.hall-cat').count(), 3);
  await page.locator('.toast').waitFor({ state:'detached' });
  await shot('guildhall');
  await click('[data-room=kitchen]');
  await roomArt('kitchen');
  await shot('kitchen');
  await click('.hall-enter');
  await page.waitForFunction(() => window.__clowderGame.scene.isActive('RoomScene'));
  await wait(400);
  await shot('kitchen-detail');
  assert.ok(await page.evaluate(() => window.__clowderGame.scene.getScene('RoomScene').children.list
    .some(obj => obj.texture?.key === 'guild_kitchen' && obj.visible)));
  await canvas(50, 55);
  await page.waitForSelector('[data-room=kitchen][aria-pressed=true]');
  await click('[data-room=operations]');
  await roomArt('operations');
  await shot('locked');
  assert.equal((await save()).fish, 182);
  await click('[data-unlock=operations]');
  await page.waitForSelector('[data-enter=operations]');
  await roomArt('operations');
  await shot('operations');
  assert.equal((await save()).fish, 82);
  await click('[data-room=sleeping]');
  await page.setViewportSize({ width:390, height:844 });
  await page.waitForSelector('body > #guild-wish');
  await wait(450);
  await shot('mobile-wish');
  await click('#guild-wish-dismiss');
  await page.setViewportSize({ width:1512, height:828 });
  await page.waitForSelector('.hall-wish #guild-fulfill-wish');
  await click('.hall-cat[data-cat=russian_blue]');
  await page.waitForSelector('#roster-desk[inert]');
  assert.equal(await page.locator('.selected-cat').getAttribute('data-cat-id'), 'russian_blue');
  await shot('cat');
  await page.locator('.selected-cat select').selectOption('kitchen');
  await click('#cats-close');
  await page.waitForSelector('.hall-cat[data-cat=russian_blue]', { state:'detached' });
  await click('[data-wish=move]');
  await page.locator('.selected-cat select').selectOption('sleeping');
  await click('#cats-close');
  await click('#guild-fulfill-wish');
  assert.equal((await save()).fish, 77);
  assert.equal((await save()).flags.wish_day_11, true);
  await click('.hall-shop');
  await click('.shop-item[data-item-id=straw_bed]');
  await wait(400);
  await click('#shop-close');
  await page.waitForSelector('.hall-item[alt="Straw Bed"]');
  assert.equal((await save()).fish, 67);
  await click('#status-pause');
  await page.waitForSelector('#jobs-desk[inert]');
  await page.mouse.click(110, 140);
  await page.waitForSelector('#jobs-desk:not([inert])');
  await click('[data-scene=menu]');
  await click('.menu-overlay .panel-close');
  await click('[data-scene=town]');
  await page.waitForSelector('body.in-square .street-player');
  await page.waitForSelector('.toast', { state:'detached' });
  assert.equal(await page.locator('[data-door]').count(), 8);
  assert.match(await page.locator('[data-door=market]').innerText(), /2 jobs/);
  assert.equal(await page.locator('.street-stray').count(), 2);
  await shot('town');
  const lead = page.locator('.street-player');
  const before = await lead.boundingBox();
  await page.keyboard.down('ArrowRight');
  await page.waitForSelector('[data-door=market].destination');
  await page.keyboard.up('ArrowRight');
  assert.ok((await lead.boundingBox()).x > before.x);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.place-board');
  assert.equal(await page.locator('.place-board .offer').count(), 2);
  await click('[data-all]');
  assert.equal(await page.locator('.town-overlay .offer').count(), 4);
  await click('.town-overlay .panel-close');
  await click('[data-door=mill]');
  await page.waitForSelector('.place-board');
  await click('[data-inside]');
  await page.waitForFunction(() => window.__clowderGame.scene.isActive('BuildingInteriorScene'));
  await wait(300);
  await canvas(195,754);
  await page.waitForSelector('.street-stray');
  await click('[data-friend=russian_blue]');
  await page.waitForSelector('#cat-interact-close');
  assert.match(await page.locator('.cat-interaction-overlay').innerText(), /Mist/);
  await click('#cat-interact-close');
  // The shop opens from the workbench inside the carpenter's.
  await click('[data-door=carpenter]');
  await page.waitForFunction(() => window.__clowderGame.scene.getScene('BuildingInteriorScene').room);
  await page.evaluate(() => { const { room } = window.__clowderGame.scene.getScene('BuildingInteriorScene'); room.visit(room.spots.find(s => s.act === 'shop')); });
  await click('#shop-close');
  await click('.place-exit');
  await page.waitForSelector('.street-player');
  await click('[data-door=castle]');
  await page.waitForFunction(() => window.__clowderGame.scene.isActive('BuildingInteriorScene'));
  await wait(300);
  await canvas(195,754);
  await page.waitForSelector('.street-player');
  await page.setViewportSize({ width:390, height:844 });
  await page.waitForSelector('.street-player', { state:'detached' });
  await wait(400);
  await shot('town-portrait');
  await canvas(105,584);
  await click('.recruit-deny');
  await page.setViewportSize({ width:1512, height:828 });
  await page.waitForSelector('.street-player');
  await click('[data-door=guildhall]');
  await page.waitForSelector('.hall-enter');
  await page.setViewportSize({ width:390, height:844 });
  await page.waitForSelector('canvas:visible');
  await wait(500);
  await shot('mobile');
  assert.equal(await page.locator('#roster-desk').isVisible(), false);
  await page.setViewportSize({ width:1366, height:768 });
  await page.waitForSelector('.hall-enter');
  guild.day = guild.workday.day = 12;
  await start(guild);
  await click('[data-scene=town]');
  await page.waitForSelector('.street-merchant');
  await wait(3100);
  await shot('market-day');
  await click('.street-merchant');
  await click('#merchant-close');
  await page.setViewportSize({ width:960, height:600 });
  const strip = page.locator('.square-crew .desk-roster');
  assert.ok(await strip.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Three cats should fit without paging');
  await page.setViewportSize({ width:1366, height:768 });
  await click('[data-scene=guildhall]');
  addCat('siamese', 'Pascal');
  addCat('bengal', 'Pumpernickel and Jam');
  addCat('maine_coon', 'Moon');
  guild.chapter = 5;
  guild.day = guild.workday.day = 15;
  guild.furniture.push({ furnitureId:'fish_barrel', room:'kitchen', gridX:0, gridY:1 });
  await start(guild);
  await shot('large');
  await click('[data-shift="1"]');
  assert.ok(await page.locator('.desk-roster').evaluate(el => el.scrollLeft > 0));
  await click('.desk-cat[data-cat=maine_coon]');
  assert.equal(await page.locator('.selected-cat').getAttribute('data-cat-id'), 'maine_coon');
  await click('#cats-close');
  await page.setViewportSize({ width:960, height:600 });
  await click('[data-scene=town]');
  await page.waitForSelector('.street-player');
  await wait(3100);
  await shot('small-town');
  const tavern = await page.locator('[data-door=tavern]').boundingBox();
  const note = await page.locator('.square-note').boundingBox();
  assert.ok(tavern.x + tavern.width < note.x, 'The commission card obscured the tavern');
  const crew = await page.locator('.square-crew').boundingBox();
  const wish = await page.locator('.square-crew .wish-line').boundingBox();
  assert.ok(wish.y >= crew.y + 5 && wish.y + wish.height <= crew.y + crew.height - 5, 'The wish ran into the frame');
  await click('[data-scene=guildhall]');
  await click('[data-desk=cellar]');
  await page.waitForFunction(() => window.__clowderGame.scene.isActive('DungeonRunScene'));
  assert.deepEqual(errors, []);
  console.log('Room visits, unlocking, cats, wishes, shop, walking, local jobs, interiors, cat visits, merchant, resizing and cellar passed.');
} catch (error) {
  await shot('failure');
  console.error(errors, (await page.locator('body').innerText()).slice(-320));
  throw error;
} finally {
  await browser.close();
}
