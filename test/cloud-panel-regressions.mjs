import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';

let server;
let browser;
let context;
let page;
let uploads;
let downloads;
let cloudSlots;
let remoteSave;
let releaseSlots;
let releaseUpload;
let releaseDownload;

function cloudCopy(slot, hash, name, day) {
  return { slot, exists: true, hash, summary: { name, day, chapter: 1, cats: 1 } };
}

before(async () => {
  server = await createServer({ server: { host: '127.0.0.1' }, logLevel: 'error' });
  const listening = once(server.httpServer, 'listening');
  server.httpServer.listen(0, '127.0.0.1');
  await listening;
  browser = await chromium.launch({ headless: true });
});
after(async () => {
  await browser?.close();
  await server?.close();
});
beforeEach(async () => {
  uploads = [];
  downloads = [];
  cloudSlots = [cloudCopy(1, 'remote', 'Remote guild', 5), cloudCopy(2, 'remote-2', 'Cloud slot two', 7)];
  releaseSlots = undefined;
  releaseUpload = undefined;
  releaseDownload = undefined;
  context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  page.setDefaultTimeout(5000);
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  await page.route(`${origin}/`, (route) => route.fulfill({
    contentType: 'text/html',
    body: '<link rel="stylesheet" href="/src/ui/overlay.css"><div id="overlay-layer"></div>',
  }));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let body;
    let status = 200;
    if (path === '/api/auth/me') body = { user: { id: 'panel-player', email: 'player@example.test', emailVerified: true } };
    else if (path === '/api/saves/slots') {
      if (releaseSlots) await releaseSlots.promise;
      body = { slots: cloudSlots };
    } else if (request.method() === 'PUT') {
      uploads.push(request.postDataJSON());
      if (releaseUpload) ({ body, status } = await releaseUpload.promise);
      else body = { ok: true, hash: 'uploaded', status: 'fast-forward' };
    } else if (path.startsWith('/api/saves/slots/')) {
      const slot = Number(path.split('/').at(-1));
      downloads.push(slot);
      if (releaseDownload) await releaseDownload.promise;
      const copy = cloudSlots.find((summary) => summary.slot === slot);
      body = copy ? { ...copy, save: { ...remoteSave, playerCatName: copy.summary.name, day: copy.summary.day } } : { exists: false };
    } else body = { ok: true };
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto(origin);
  remoteSave = await page.evaluate(async () => {
    const Cloud = await import('/src/systems/CloudSync.ts');
    const Panel = await import('/src/ui/CloudPanel.ts');
    const Saves = await import('/src/systems/SaveManager.ts');
    const { initSessionFlow } = await import('/src/systems/SessionFlow.ts');
    const { showToast } = await import('/src/ui/feedback.ts');
    const { getCurrentSessionMs, startPlaytimeSession } = await import('/src/systems/PlaytimeTracker.ts');
    let save = Saves.createDefaultSave('First guild');
    const checkpoints = [];
    const activations = [];
    let completeIntro;
    const overlayLayer = document.getElementById('overlay-layer');
    const noop = () => {};
    const session = initSessionFlow({
      overlayLayer,
      getGameState: () => save, setGameState: (s) => { save = s; },
      switchScene: (scene) => { if (scene === 'GuildhallScene') activations.push(save.playerCatName); },
      playIntroStory: (_name, _gender, complete) => { completeIntro = complete; },
      showTutorial: noop, showGuildReport: noop,
      showToast: noop, updateStatusBar: noop, startBgm: noop,
      clearTransientState: noop, getOfflineStationedEarnings: () => ({ earnings: 0, daysAway: 0 }),
      getDailyUpkeep: () => 0,
    });
    localStorage.setItem('clowder_save_slot_1', JSON.stringify(save));
    Panel.initCloudPanel({
      overlayLayer, showToast: (message) => showToast(overlayLayer, message),
      getGameState: () => save,
      saveGame: (s) => { checkpoints.push(s.playerCatName); session.saveGame(s); },
      activateSaveSlot: session.activateSaveSlot,
      getActiveSlot: session.getActiveSlot, isActiveSave: session.isActiveSave, reopenMenu: noop,
    });
    window.fixture = { Cloud, Panel, Saves, checkpoints, activations, getCurrentSessionMs, startPlaytimeSession,
      showNamePrompt: session.showNamePrompt,
      finishIntro: () => completeIntro(),
      activeName: () => save.playerCatName,
      advance: () => { save.day = 4; },
      persistDay: (day) => { save.day = day; session.saveGame(save); },
      switchGuild: (slot) => {
        Saves.installSaveInSlot(slot, Saves.createDefaultSave('Second guild'));
        const result = session.activateSaveSlot(slot, { kind: 'continue' });
        if (!result.ok) throw new Error(result.reason);
      },
    };
    await Cloud.refreshAuth();
    return Saves.createDefaultSave('Cloud guild');
  });
});
afterEach(async () => {
  releaseSlots?.resolve();
  releaseUpload?.resolve({ body: { ok: true, hash: 'cleanup' }, status: 200 });
  releaseDownload?.resolve();
  await context?.close();
});

function deferred() {
  let resolve;
  const promise = new Promise((yes) => { resolve = yes; });
  return { promise, resolve };
}

async function showPanel() {
  await page.evaluate(() => window.fixture.Panel.showCloudPanel());
  await page.locator('#cloud-upload').waitFor();
}

async function clickTitleButton(y) {
  // After Back, Phaser marks TitleScene active before its newly created
  // buttons have a rendered camera transform for hit testing.
  await page.evaluate(() => new Promise(resolve =>
    window.__clowderGame.events.once('postrender', () => resolve())));
  const canvas = await page.locator('#game-container canvas').boundingBox();
  assert.ok(canvas);
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + y * canvas.height / 844);
}

async function openTitlePicker(title = 'Choose a Save', y = 470) {
  const origin = new URL(page.url()).origin;
  await page.unroute(`${origin}/`);
  await page.route('https://analytics.stephens.page/**', (route) => route.fulfill({ status: 204 }));
  await page.reload();
  await page.locator('#boot-screen').waitFor({ state: 'detached', timeout: 12000 });
  await page.waitForFunction(async () => {
    if (!window.__clowderGame?.scene.isActive('TitleScene')) return false;
    const Cloud = await import('/src/systems/CloudSync.ts');
    return Cloud.isSignedIn();
  });
  await clickTitleButton(y);
  await page.getByText(title, { exact: true }).waitFor();
}

test('manual action checkpoints and uploads the live save through the session interface', { timeout: 20000 }, async () => {
  await showPanel();
  if (process.env.CLOUD_PANEL_CAPTURE) await page.screenshot({ path: process.env.CLOUD_PANEL_CAPTURE });
  await page.evaluate(() => window.fixture.advance());
  await page.locator('#cloud-upload').click();
  await page.waitForFunction(() => window.fixture.checkpoints.length === 1);
  await page.waitForFunction(() => !window.fixture.Cloud.hasPending(1));
  assert.equal(uploads[0].save.day, 4);
  assert.equal(await page.evaluate(() => window.fixture.Saves.loadFromSlot(1).day), 4);
});

test('stale panel action cannot checkpoint a previous guild into a newly active slot', { timeout: 20000 }, async () => {
  await showPanel();
  await page.evaluate(() => {
    const button = document.getElementById('cloud-upload');
    window.fixture.switchGuild(2);
    button.click();
  });
  assert.deepEqual(await page.evaluate(() => window.fixture.checkpoints), []);
  assert.equal(await page.evaluate(() => window.fixture.Saves.loadFromSlot(2).playerCatName), 'Second guild');
});

test('a panel refresh that finishes after a guild switch cannot bind stale controls', { timeout: 20000 }, async () => {
  releaseSlots = deferred();
  const requested = page.waitForRequest('**/api/saves/slots');
  await page.evaluate(() => window.fixture.Panel.showCloudPanel());
  await requested;
  await page.evaluate(() => window.fixture.switchGuild(2));
  const responded = page.waitForResponse('**/api/saves/slots');
  releaseSlots.resolve();
  await responded;
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  assert.equal(await page.locator('#cloud-upload').count(), 0);
});

test('an upload conflict arriving after a guild switch cannot open another guild chooser', { timeout: 20000 }, async () => {
  await showPanel();
  releaseUpload = deferred();
  const requested = page.waitForRequest((r) => r.method() === 'PUT');
  await page.locator('#cloud-upload').click();
  await requested;
  await page.evaluate(() => window.fixture.switchGuild(2));
  releaseUpload.resolve({ status: 409, body: { detail: { remoteHash: 'remote' } } });
  await page.waitForResponse((r) => r.request().method() === 'PUT');
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  assert.equal(await page.locator('#conflict-keep-local').count(), 0);
});

test('a stale conflict choice cannot checkpoint the previous guild into the active slot', { timeout: 20000 }, async () => {
  await showPanel();
  releaseUpload = deferred();
  releaseUpload.resolve({ status: 409, body: { detail: { remoteHash: 'remote' } } });
  await page.locator('#cloud-upload').click();
  await page.locator('#conflict-keep-local').waitFor();
  await page.evaluate(() => {
    window.fixture.checkpoints.length = 0;
    window.fixture.switchGuild(2);
    document.getElementById('conflict-keep-local').click();
  });
  assert.deepEqual(await page.evaluate(() => window.fixture.checkpoints), []);
  assert.equal(await page.evaluate(() => window.fixture.Saves.loadFromSlot(2).playerCatName), 'Second guild');
});

test('the title picker downloads into the chosen empty slot and keeps the picker open', { timeout: 20000 }, async () => {
  await openTitlePicker();
  await page.getByRole('button', { name: /Download cloud save.*Cloud slot two/ }).click();
  await page.getByRole('button', { name: /Slot 2: Cloud slot two.*Day 7/ }).waitFor();
  await page.getByText('☁ Cloud: in sync').waitFor();
  assert.ok(await page.evaluate(() => window.__clowderGame.scene.isActive('TitleScene')));
  assert.deepEqual(downloads, [2]);
  assert.equal(await page.evaluate(async () => {
    const { loadFromSlot } = await import('/src/systems/SaveManager.ts');
    return loadFromSlot(1).playerCatName;
  }), 'First guild');
});

test('a signed-in title can restore its first local checkpoint', { timeout: 20000 }, async () => {
  await page.evaluate(() => {
    localStorage.removeItem('clowder_and_crest_save');
    for (const slot of [1, 2, 3]) localStorage.removeItem(`clowder_save_slot_${slot}`);
  });
  await openTitlePicker('Choose a Slot');
  await page.getByRole('button', { name: /Download cloud save.*Cloud slot two/ }).click();
  const restored = page.getByRole('button', { name: /Slot 2: Cloud slot two/ });
  await restored.waitFor();
  assert.deepEqual(downloads, [2]);
  await restored.click();
  await page.waitForFunction(() => window.__clowderGame?.scene.isActive('GuildhallScene'));
  assert.equal(await page.locator('#status-day').textContent(), 'Day 7');
  assert.equal(await page.locator('#status-time').textContent(), 'Dawn (paused)');
});

test('Begin and Restart checkpoint in the chosen slot and open the guild with music', { timeout: 25000 }, async () => {
  await page.addInitScript(() => {
    const playing = new Set();
    HTMLMediaElement.prototype.play = function () {
      playing.add(this);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () { playing.delete(this); };
    window.guildMusicPlaying = () => [...playing].some((audio) => /\/guildhall_[12]\.mp3$/.test(audio.src));
  });
  await openTitlePicker('Choose a Slot', 520);
  const existing = await page.evaluate(() => localStorage.getItem('clowder_save_slot_1'));
  await page.getByRole('button', { name: 'Slot 3: Empty' }).click();
  await page.getByRole('button', { name: /Back/ }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('clowder_save_slot_3')), null);
  await page.waitForFunction(() => window.__clowderGame.scene.isActive('TitleScene'));
  await clickTitleButton(520);
  await page.getByRole('button', { name: 'Slot 3: Empty' }).click();
  const name = page.getByPlaceholder('Enter name...');
  await name.fill('Fern');
  await name.press('Enter');
  const skip = page.getByRole('button', { name: 'Skip', exact: true });
  await skip.waitFor();
  assert.deepEqual(await page.evaluate(async () => {
    const { getGameState } = await import('/src/main.ts');
    return [
      getGameState()?.playerCatName,
      JSON.parse(localStorage.getItem('clowder_save_slot_3')).playerCatName,
      localStorage.getItem('clowder_save_slot_1'),
      window.__clowderGame.scene.isActive('GuildhallScene'),
    ];
  }), ['Fern', 'Fern', existing, false]);

  await skip.click();
  await page.waitForFunction(() => window.__clowderGame.scene.isActive('GuildhallScene'));
  const tutorial = page.getByRole('button', { name: 'Take the first job' });
  await tutorial.waitFor();
  assert.equal(await tutorial.count(), 1);
  await page.waitForFunction(() => window.guildMusicPlaying());

  await page.getByRole('button', { name: 'Dismiss invitation' }).click();
  await tutorial.waitFor({ state: 'detached' });
  await page.locator('[data-scene="menu"]').click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#menu-restart').click();
  await name.fill('Ash');
  await name.press('Enter');
  await skip.waitFor();
  assert.equal(await page.evaluate(() => window.guildMusicPlaying()), false);
  await skip.click();
  await tutorial.waitFor();
  assert.equal(await tutorial.count(), 1);
  assert.equal(await page.evaluate(() => window.guildMusicPlaying()), true);
  assert.deepEqual(await page.evaluate(() => [
    JSON.parse(localStorage.getItem('clowder_save_slot_3')).playerCatName,
    localStorage.getItem('clowder_save_slot_1'),
  ]), ['Ash', existing]);
});

test('Back preserves the live slot and an obsolete intro cannot start a different guild', { timeout: 20000 }, async () => {
  await page.evaluate(() => window.fixture.showNamePrompt(3));
  await page.getByRole('button', { name: /Back/ }).click();
  assert.deepEqual(await page.evaluate(() => {
    window.fixture.persistDay(4);
    return [window.fixture.Saves.loadFromSlot(1).day, window.fixture.Saves.loadFromSlot(3)];
  }), [4, null]);

  await page.evaluate(() => window.fixture.showNamePrompt(3));
  await page.getByPlaceholder('Enter name...').fill('Fern');
  await page.getByRole('button', { name: 'Begin', exact: true }).click();
  assert.deepEqual(await page.evaluate(() => {
    const { activeName, Saves, activations, switchGuild, finishIntro } = window.fixture;
    switchGuild(2);
    finishIntro();
    return [activeName(), Saves.loadFromSlot(3).playerCatName, activations];
  }), ['Second guild', 'Fern', ['Second guild']]);
});

test('a failed Begin checkpoint shows the export guidance above the intro', { timeout: 20000 }, async () => {
  await openTitlePicker('Choose a Slot', 520);
  await page.getByRole('button', { name: 'Slot 3: Empty' }).click();
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'clowder_save_slot_3') throw new DOMException('Full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.getByRole('button', { name: 'Skip' }).waitFor();
  const warning = page.getByText('Save failed — storage may be full. Export your save from the menu.');
  assert.equal(await warning.evaluate((toast) => {
    // Include the non-interactive toast in hit testing to check which layer is painted above.
    toast.style.pointerEvents = 'auto';
    try {
      const { x, y, width, height } = toast.getBoundingClientRect();
      return toast.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    } finally {
      toast.style.pointerEvents = '';
    }
  }), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('clowder_save_slot_3')), null);
});

test('title practice cannot autosave over the last active guild', { timeout: 20000 }, async () => {
  await page.evaluate(() => {
    const { Saves } = window.fixture;
    localStorage.setItem('clowder_save_slot_2', JSON.stringify(Saves.createDefaultSave('Real guild')));
  });
  await openTitlePicker();
  await page.getByRole('button', { name: /Slot 2: Real guild/ }).click();
  await page.waitForFunction(() => window.__clowderGame.scene.isActive('GuildhallScene'));
  await page.locator('[data-scene="menu"]').click();
  await page.locator('#menu-quit-title').click();
  await page.waitForFunction(() => window.__clowderGame.scene.isActive('TitleScene'));
  const previous = await page.evaluate(() => [
    localStorage.getItem('clowder_save_slot_2'), localStorage.getItem('clowder_and_crest_save'),
  ]);

  await clickTitleButton(570);
  await page.getByRole('button', { name: 'Show me anyway' }).click();
  const after = await page.evaluate(() => {
    window.dispatchEvent(new Event('beforeunload'));
    return [localStorage.getItem('clowder_save_slot_2'), localStorage.getItem('clowder_and_crest_save')];
  });
  assert.equal(JSON.parse(after[0]).playerCatName, 'Real guild');
  assert.deepEqual(after, previous);
});

test('the title picker offers to check again when a slot is occupied during download', { timeout: 20000 }, async () => {
  await openTitlePicker();
  releaseDownload = deferred();
  const requested = page.waitForRequest('**/api/saves/slots/2');
  await page.getByRole('button', { name: /Download cloud save.*Cloud slot two/ }).click();
  await requested;
  await page.evaluate(async () => {
    const Saves = await import('/src/systems/SaveManager.ts');
    localStorage.setItem('clowder_save_slot_2', JSON.stringify(Saves.createDefaultSave('New local guild')));
  });
  releaseDownload.resolve();
  await page.getByRole('button', { name: 'Check again' }).click();
  await page.getByRole('button', { name: /Slot 2: New local guild/ }).waitFor();
  assert.deepEqual(downloads, [2]);
});

test('a title slot that becomes unreadable before cloud decoration can be checked again', {
  timeout: 20000,
}, async () => {
  releaseSlots = deferred();
  // Start listening before reload so the first request cannot race the test.
  // The game has to load the 3D title before the picker asks for slots.
  const listing = page.waitForRequest(
    (request) => new URL(request.url()).pathname === '/api/saves/slots',
    { timeout: 20_000 },
  );
  await openTitlePicker();
  await listing;
  await page.evaluate(() => localStorage.setItem('clowder_save_slot_2', '{'));
  releaseSlots.resolve();

  const retry = page.getByRole('button', { name: 'Check again' });
  await retry.waitFor({ timeout: 5000 });
  await page.getByText('Slot 2: Local save unavailable', { exact: true }).waitFor();
  assert.deepEqual(downloads, []);
  await page.evaluate(() => localStorage.removeItem('clowder_save_slot_2'));
  await retry.click();
  await page.getByRole('button', { name: /Download cloud save.*Cloud slot two/ }).waitFor();
});

test('a malformed local slot leaves another title slot available for download', { timeout: 20000 }, async () => {
  const raw = '{"day":1,"chapter":1}';
  await page.evaluate((raw) => localStorage.setItem('clowder_save_slot_3', raw), raw);
  await openTitlePicker();
  await page.getByText('Slot 3: Local save unavailable', { exact: true }).waitFor();
  await page.getByRole('button', { name: /Download cloud save.*Cloud slot two/ }).click();
  await page.getByRole('button', { name: /Slot 2: Cloud slot two/ }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('clowder_save_slot_3')), raw);
});

test('the title picker keeps the active download and its warning visible', { timeout: 20000 }, async () => {
  cloudSlots.push(cloudCopy(3, 'remote-3', 'Cloud slot three', 9));
  await openTitlePicker();
  releaseDownload = deferred();
  await page.evaluate(() => {
    const removeItem = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (key === 'clowder_cloud_slot_3_pending') throw new Error('Pending cleanup refused');
      return removeItem.call(this, key);
    };
  });

  const requested = page.waitForRequest('**/api/saves/slots/3');
  await page.getByRole('button', { name: /Download cloud save.*Cloud slot three/ }).click();
  await requested;
  const second = page.getByRole('button', { name: /Download cloud save.*Cloud slot two/ });
  assert.equal(await second.isDisabled(), true);

  releaseDownload.resolve();
  await page.getByRole('button', { name: /Slot 3: Cloud slot three/ }).waitFor();
  await page.getByRole('status').getByText(/Sync status could not be saved/).waitFor();
  await second.click();
  await page.getByRole('button', { name: /Slot 2: Cloud slot two/ }).waitFor();
  assert.deepEqual(downloads, [3, 2]);
});

test('the title picker still reports a committed download when backup cleanup is denied', { timeout: 20000 }, async () => {
  await openTitlePicker();
  const download = page.getByRole('button', { name: /Download cloud save.*Cloud slot two/ });
  await download.waitFor();
  await page.evaluate(() => {
    const expired = Date.now() - 72 * 60 * 60 * 1000;
    localStorage.setItem(`clowder_save_slot_1.bak.${expired}`, localStorage.getItem('clowder_save_slot_1'));
    Storage.prototype.removeItem = function () { throw new Error('Storage removals refused'); };
  });
  await download.click();
  await page.waitForFunction(() => {
    const raw = localStorage.getItem('clowder_save_slot_2');
    return raw && JSON.parse(raw).playerCatName === 'Cloud slot two';
  });
  await page.getByRole('button', { name: /Slot 2: Cloud slot two/ }).waitFor();
  await page.getByRole('status').getByText(/Sync status could not be saved/).waitFor();
});

async function showDownloadChoice() {
  await showPanel();
  await page.getByRole('button', { name: 'Download cloud save' }).click();
  await page.getByRole('heading', { name: 'Cloud save conflict' }).waitFor();
  assert.deepEqual(downloads, []);
  return page.getByRole('button', { name: 'Use the cloud copy on this device' });
}

for (const outcome of ['loaded', 'loaded with warning', 'write refused']) {
  test(`the menu reports a confirmed download as ${outcome}`, { timeout: 20000 }, async () => {
    const choose = await showDownloadChoice();
    await page.evaluate((outcome) => {
      const { Cloud, startPlaytimeSession } = window.fixture;
      let now = Date.now();
      Date.now = () => now;
      startPlaytimeSession();
      now += 20000;
      Cloud.markPending(1);
      const setItem = Storage.prototype.setItem;
      window.fixture.slotWrites = [];
      Storage.prototype.setItem = function (key, value) {
        if (key === 'clowder_save_slot_1') {
          if (outcome === 'write refused') throw new Error('Slot write refused');
          window.fixture.slotWrites.push(value);
        }
        return setItem.call(this, key, value);
      };
      if (outcome === 'loaded with warning') {
        const removeItem = Storage.prototype.removeItem;
        Storage.prototype.removeItem = function (key) {
          if (key === 'clowder_cloud_slot_1_pending') throw new Error('Pending cleanup refused');
          return removeItem.call(this, key);
        };
      }
    }, outcome);
    await choose.click();
    if (outcome === 'write refused') {
      await page.getByText('Could not save the download or its backup. Your local save was kept.').waitFor();
      assert.deepEqual(await page.evaluate(() => {
        const { activeName, activations, Cloud, Saves } = window.fixture;
        return [activeName(), Saves.loadFromSlot(1).playerCatName, activations, Cloud.hasPending(1)];
      }), ['First guild', 'First guild', [], true]);
    } else {
      const message = outcome === 'loaded' ? 'Cloud save loaded' : 'Cloud save loaded. Sync status could not be saved.';
      await page.getByText(message, { exact: true }).waitFor();
      assert.deepEqual(await page.evaluate(() => {
        const { activeName, activations, Cloud, Saves, getCurrentSessionMs } = window.fixture;
        const persisted = Saves.loadFromSlot(1);
        return [
          activeName(), persisted.playerCatName, persisted.day, activations,
          Cloud.compareSlot(1, { slot: 1, exists: true, hash: 'remote' }).state,
          persisted.totalPlaytimeMs, getCurrentSessionMs(),
        ];
      }), ['Remote guild', 'Remote guild', 5, ['Remote guild'], 'in-sync', 0, 0]);
      assert.ok(await page.evaluate(() => {
        const { slotWrites } = window.fixture;
        return slotWrites.length === 1 && slotWrites[0] === localStorage.getItem('clowder_save_slot_1');
      }), 'activation must preserve the exact bytes committed by Cloud Sync');
    }
    assert.deepEqual(downloads, [1]);
  });
}

test('a stale confirmation presents new local and cloud copies before asking again', { timeout: 20000 }, async () => {
  const choose = await showDownloadChoice();
  await page.evaluate(() => window.fixture.persistDay(4));
  cloudSlots[0] = cloudCopy(1, 'updated-remote', 'Updated cloud guild', 8);
  await choose.click();
  await page.getByText(/Updated cloud guild — Day 8/).waitFor();
  await page.getByText(/First guild — Day 4/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.fixture.activations), []);
  assert.deepEqual(downloads, [1]);
  await choose.click();
  await page.getByText('Cloud save loaded', { exact: true }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.fixture.activations), ['Updated cloud guild']);
});

test('a persisted download cannot activate a guild after the player switches slots', { timeout: 20000 }, async () => {
  const choose = await showDownloadChoice();
  releaseDownload = deferred();
  const requested = page.waitForRequest('**/api/saves/slots/1');
  await choose.click();
  await requested;
  await page.evaluate(() => window.fixture.switchGuild(2));
  releaseDownload.resolve();
  await page.waitForFunction(() => window.fixture.Saves.loadFromSlot(1).playerCatName === 'Remote guild');
  assert.deepEqual(await page.evaluate(() => [window.fixture.activeName(), window.fixture.activations]), ['Second guild', ['Second guild']]);
});
