import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { MemoryStorage } from './helpers/MemoryStorage';
import { seedSaveSlot } from './helpers/seedSaveSlot';

const storage = new MemoryStorage();
Object.assign(globalThis, {
  localStorage: storage,
  document: { getElementById: () => null },
  window: { devicePixelRatio: 1 },
});
const Cloud = await import('../src/systems/CloudSync');
const { createDefaultSave, loadFromSlot, getRecentCloudBackup, SAVE_VERSION } =
  await import('../src/systems/SaveManager');
const { startPlaytimeSession, pausePlaytimeSession, isPlaytimeRunning } = await import('../src/systems/PlaytimeTracker');

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const success = (hash: string) => response({ ok: true, hash, status: 'fast-forward' });
const user = (id = 'player-1') => ({ user: { id, email: `${id}@example.test`, emailVerified: true } });
const cloudCopy = (hash = 'replacement', slot = 1) => ({ slot, exists: true, hash });
let requests: { path: string; body: any; reply: ReturnType<typeof deferred<Response>> }[];
let identity: string;
let offline: boolean;
let logoutReply: ReturnType<typeof deferred<Response>> | undefined;

beforeEach(async () => {
  storage.clear();
  requests = [];
  identity = 'player-1';
  offline = false;
  logoutReply = undefined;
  mock.method(globalThis, 'fetch', async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/logout' && logoutReply) return logoutReply.promise;
    if (path.startsWith('/api/auth/')) {
      if (offline) throw new Error('Offline');
      return response(user(identity));
    }
    const reply = deferred<Response>();
    requests.push({ path, body: init?.body ? JSON.parse(String(init.body)) : null, reply });
    return reply.promise;
  });
  await Cloud.refreshAuth();
  mock.timers.enable({ apis: ['setTimeout'] });
});

afterEach(async () => {
  pausePlaytimeSession();
  logoutReply?.resolve(response({ ok: true }));
  await Cloud.logout();
  for (const request of requests) request.reply.resolve(response({ detail: 'Test cleanup' }, 500));
  await setImmediate();
  mock.restoreAll();
  mock.timers.reset();
});

async function observeCloud(copy = cloudCopy()) {
  const listing = Cloud.fetchCloudSlots();
  requests.at(-1)!.reply.resolve(response({ slots: [copy] }));
  const summaries = await listing;
  assert.ok(summaries?.[0]);
  return summaries[0];
}

async function prepareOffer(mode: Parameters<typeof Cloud.prepareDownload>[2], copy = cloudCopy()) {
  const prepared = Cloud.prepareDownload(copy.slot, await observeCloud(copy), mode);
  assert.notEqual(prepared.status, 'blocked');
  if (prepared.status === 'blocked') throw new Error(prepared.error);
  return prepared;
}

function replyWithDownload(save: unknown = createDefaultSave('Incoming guild'), hash = 'replacement') {
  const request = requests.at(-1)!;
  assert.match(request.path, /^\/api\/saves\/slots\/[1-3]$/);
  assert.equal(request.body, null);
  request.reply.resolve(response({ exists: true, hash, save }));
}

test('acknowledges only the sent snapshot when the caller advances during upload', async () => {
  const save = createDefaultSave('First guild');
  seedSaveSlot(storage, 1, save);
  const upload = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  save.day = 2;
  seedSaveSlot(storage, 1, save);
  assert.equal(requests[0].body.save.day, 1);
  requests[0].reply.resolve(success('server-day-1'));
  assert.equal((await upload).ok, true);
  assert.equal(Cloud.compareSlot(1, { slot: 1, exists: true, hash: 'server-day-1' }).state, 'local-newer');
});

test('scheduled checkpoint keeps its guild and slot when another guild becomes active', async () => {
  let active = createDefaultSave('First guild');
  seedSaveSlot(storage, 1, active);
  Cloud.schedulePush(1, active);
  active.day = 2;
  active = createDefaultSave('Second guild');
  seedSaveSlot(storage, 2, active);
  mock.timers.tick(8000);
  await setImmediate();
  assert.equal(requests.length, 1, 'scheduled save value must produce an upload');
  assert.equal(requests[0].path, '/api/saves/slots/1');
  assert.equal(requests[0].body.save.playerCatName, 'First guild');
  assert.equal(requests[0].body.save.day, 1);
  requests[0].reply.resolve(success('first-guild'));
  await setImmediate();
});

test('debounces each slot independently and coalesces only its latest checkpoint', async () => {
  const first = createDefaultSave('First guild');
  const second = createDefaultSave('Second guild');
  Cloud.schedulePush(1, first);
  mock.timers.tick(4000);
  Cloud.schedulePush(2, second);
  first.day = 3;
  Cloud.schedulePush(1, first);
  mock.timers.tick(7999);
  assert.equal(requests.length, 0);
  mock.timers.tick(1);
  await setImmediate();
  assert.deepEqual(requests.map((r) => [r.path, r.body.save.day]), [
    ['/api/saves/slots/2', 1], ['/api/saves/slots/1', 3],
  ]);
  for (const request of requests) request.reply.resolve(success('independent'));
  await setImmediate();
});

test('serializes same-slot snapshots and takes the base hash when each starts', async () => {
  const save = createDefaultSave('Ordered guild');
  seedSaveSlot(storage, 1, save);
  const first = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  save.day = 2;
  seedSaveSlot(storage, 1, save);
  const second = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  save.day = 3;
  assert.equal(Cloud.hasPending(1), true, 'acceptance must persist pending before the request completes');
  assert.equal(requests.length, 1, 'only one request per slot may be in flight');
  requests[0].reply.resolve(success('day-1'));
  await first;
  await setImmediate();
  assert.equal(Cloud.hasPending(1), true, 'older success cannot clear the newer request');
  assert.equal(requests[1].body.save.day, 2, 'queued uploads are detached at entry');
  assert.equal(requests[1].body.baseHash, 'day-1');
  requests[1].reply.resolve(success('day-2'));
  assert.equal((await second).ok, true);
  assert.equal(Cloud.hasPending(1), false);
});

test('immediate upload supersedes an older unsent debounce', async () => {
  const save = createDefaultSave('Manual guild');
  Cloud.schedulePush(1, save);
  save.day = 2;
  seedSaveSlot(storage, 1, save);
  const manual = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  requests[0].reply.resolve(success('manual'));
  await manual;
  mock.timers.tick(8000);
  await setImmediate();
  assert.equal(requests.length, 1, 'old day-end checkpoint must never follow the manual upload');
});

test('a conflict stops automatic work already waiting and preserves the baseline', async () => {
  const save = createDefaultSave('Conflicted guild');
  seedSaveSlot(storage, 1, save);
  const baseline = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  requests[0].reply.resolve(success('original'));
  await baseline;
  const conflict = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  save.day = 2;
  seedSaveSlot(storage, 1, save);
  Cloud.schedulePush(1, save);
  mock.timers.tick(8000);
  requests[1].reply.resolve(response({ detail: { remoteHash: 'other-device' } }, 409));
  assert.equal((await conflict).conflict?.hash, 'other-device');
  await setImmediate();
  assert.equal(requests.length, 2, 'conflict must stop the queued automatic upload');
  assert.equal(Cloud.compareSlot(1, { slot: 1, exists: true, hash: 'original' }).state, 'local-newer');
  assert.equal(Cloud.hasPending(1), true);
});

test('a background conflict preserves the queued explicit resolution', async () => {
  const save = createDefaultSave('Explicit resolution guild');
  seedSaveSlot(storage, 1, save);
  Cloud.schedulePush(1, save);
  mock.timers.tick(8000);
  assert.equal(requests.length, 1);
  const forced = Cloud.pushSlot(1, save, { reason: 'conflict-resolution', force: true });
  requests[0].reply.resolve(response({ detail: { remoteHash: 'other-device' } }, 409));
  await setImmediate();
  assert.equal(requests.length, 2, 'a background conflict must preserve the queued explicit resolution');
  assert.equal(requests[1].body.force, true);
  requests[1].reply.resolve(response({ ok: true, hash: 'resolved', status: 'forced' }));
  assert.deepEqual(await forced, { ok: true, status: 'forced' });
  assert.equal(Cloud.hasPending(1), false);
});

for (const cancellation of ['logout', 'identity', 'pull', 'delete'] as const) {
  test(`${cancellation} cancels unsent work and ignores obsolete upload responses`, async () => {
    const save = createDefaultSave('Cancelled guild');
    seedSaveSlot(storage, 1, save);
    const first = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
    const queued = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
    Cloud.schedulePush(1, save);
    let expectedHash: string | null = null;
    if (cancellation === 'logout') {
      logoutReply = deferred<Response>();
      const signingOut = Cloud.logout();
      mock.timers.tick(8000);
      assert.equal(requests.length, 1, 'logout entry must cancel before its network call completes');
      logoutReply.resolve(response({ ok: true }));
      await signingOut;
    } else if (cancellation === 'identity') {
      identity = 'replacement-player';
      await Cloud.refreshAuth();
    } else if (cancellation === 'pull') {
      const { offer } = await prepareOffer('conflict', cloudCopy('pulled'));
      const pulling = Cloud.applyDownload(offer);
      replyWithDownload(createDefaultSave('Downloaded guild'), 'pulled');
      assert.equal((await pulling).ok, true);
      expectedHash = 'pulled';
    } else {
      const deleting = Cloud.deleteCloudSlot(1);
      requests[1].reply.resolve(response({ ok: true }));
      assert.equal(await deleting, true);
    }
    requests[0].reply.resolve(success('obsolete'));
    assert.equal((await first).ok, false, 'late acknowledgment must not surface as current success');
    assert.equal((await queued).ok, false);
    mock.timers.tick(8000);
    await setImmediate();
    assert.equal(requests.filter((r) => r.body?.save).length, 1);
    assert.equal(storage.getItem('clowder_cloud_slot_1_cloudhash'), expectedHash);
    assert.equal(loadFromSlot(1)?.playerCatName, cancellation === 'pull' ? 'Downloaded guild' : 'Cancelled guild');
  });
}

test('retry after reload reads the latest persisted checkpoint and supersedes an old timer', async () => {
  const save = createDefaultSave('Recovered guild');
  seedSaveSlot(storage, 1, save);
  Cloud.schedulePush(1, save);
  assert.equal(Cloud.hasPending(1), true);
  await Cloud.logout(); // discard in-memory work, preserving the durable marker
  const Reloaded = await import('../src/systems/CloudSync.ts?recovery');
  await Reloaded.refreshAuth();
  save.day = 5;
  seedSaveSlot(storage, 1, save);
  const retry = Reloaded.flushPending();
  assert.equal(requests[0].body.save.day, 5);
  assert.equal(requests[0].body.force, false);
  requests[0].reply.resolve(success('recovered'));
  assert.deepEqual(await retry, []);
  assert.equal(Reloaded.hasPending(1), false);
  assert.equal(Reloaded.compareSlot(1, { slot: 1, exists: true, hash: 'recovered' }).state, 'in-sync');
  await Reloaded.logout();
  await Cloud.refreshAuth();
  Cloud.schedulePush(1, save);
  save.day = 6;
  seedSaveSlot(storage, 1, save);
  const secondRetry = Cloud.flushPending();
  assert.equal(requests[1].body.save.day, 6);
  requests[1].reply.resolve(success('retry'));
  await secondRetry;
  mock.timers.tick(8000);
  await setImmediate();
  assert.equal(requests.length, 2);
});

test('a replacement account does not retry a pending upload from the previous account', async () => {
  const save = createDefaultSave('Private guild');
  seedSaveSlot(storage, 1, save);
  Cloud.schedulePush(1, save);
  assert.equal(Cloud.hasPending(1), true);
  await Cloud.logout();
  identity = 'player-2';
  await Cloud.refreshAuth();
  assert.equal(Cloud.getAuthState().status, 'signed-in');
  assert.equal(Cloud.getAuthState().userId, 'player-2');
  const flushed = Cloud.flushPending();
  await setImmediate();
  assert.equal(requests.filter((request) => request.body?.save).length, 0);
  assert.deepEqual(await flushed, []);
  identity = 'player-1';
  await Cloud.refreshAuth();
  const retry = Cloud.flushPending();
  assert.equal(requests[0].body.save.playerCatName, 'Private guild');
  assert.equal(requests[0].body.force, false);
  requests[0].reply.resolve(success('returned'));
  assert.deepEqual(await retry, []);
  assert.equal(Cloud.hasPending(1), false);
});

test('network failure and offline refresh retain the identity, pending request and baseline', async () => {
  const save = createDefaultSave('Offline guild');
  seedSaveSlot(storage, 1, save);
  const baseline = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  requests[0].reply.resolve(success('baseline'));
  await baseline;
  save.day = 2;
  seedSaveSlot(storage, 1, save);
  const upload = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  requests[1].reply.reject(new Error('Offline'));
  assert.equal((await upload).ok, false);
  offline = true;
  await Cloud.refreshAuth();
  assert.equal(Cloud.getAuthState().status, 'offline');
  assert.equal(Cloud.getAuthState().userId, 'player-1');
  assert.equal(Cloud.hasPending(1), true);
  offline = false;
  await Cloud.refreshAuth();
  const retry = Cloud.flushPending();
  assert.equal(requests[2].body.baseHash, 'baseline');
  requests[2].reply.resolve(success('reconnected'));
  await retry;
  assert.equal(Cloud.hasPending(1), false);
});

test('fingerprints the JSON representation including omitted optional properties', async () => {
  const save = createDefaultSave('Optional fields');
  save.tutorialDone = undefined;
  seedSaveSlot(storage, 1, save);
  const upload = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  assert.equal(Object.hasOwn(requests[0].body.save, 'tutorialDone'), false);
  requests[0].reply.resolve(success('optional'));
  await upload;
  assert.equal(Cloud.compareSlot(1, { slot: 1, exists: true, hash: 'optional' }).state, 'in-sync');
});

test('capture and pending-marker failures return errors without sending invalid requests', async () => {
  const save = createDefaultSave('Uncapturable guild');
  Object.defineProperty(save, 'cycle', { value: save, enumerable: true });
  assert.equal((await Cloud.pushSlot(1, save, { reason: 'manual-upload' })).ok, false);
  assert.doesNotThrow(() => Cloud.schedulePush(1, save));
  assert.equal(Cloud.hasPending(1), true);
  mock.method(storage, 'setItem', () => { throw new Error('Storage full'); });
  assert.equal((await Cloud.pushSlot(2, createDefaultSave('Full storage'), { reason: 'manual-upload' })).ok, false);
  mock.timers.tick(8000);
  await setImmediate();
  assert.equal(requests.length, 0);
});

test('older success preserves pending work recorded for a newer failed scheduled capture', async () => {
  const save = createDefaultSave('Capture failure guild');
  seedSaveSlot(storage, 1, save);
  const first = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  const newer = { ...save, day: 2 };
  Object.defineProperty(newer, 'cycle', { value: newer, enumerable: true });
  Cloud.schedulePush(1, newer);
  assert.equal(Cloud.hasPending(1), true);
  requests[0].reply.resolve(success('day-1'));
  assert.equal((await first).ok, true);
  assert.equal(Cloud.hasPending(1), true, 'older success cannot clear pending for a failed newer capture');
});

test('baseline persistence failure never reports a successful sync', async () => {
  const save = createDefaultSave('Storage failure');
  seedSaveSlot(storage, 1, save);
  const upload = Cloud.pushSlot(1, save, { reason: 'manual-upload' });
  const original = storage.setItem.bind(storage);
  mock.method(storage, 'setItem', (key, value) => {
    if (key.endsWith('_localhash')) throw new Error('Storage full');
    original(key, value);
  });
  requests[0].reply.resolve(success('unrecorded'));
  assert.equal((await upload).ok, false);
  assert.equal(Cloud.hasPending(1), true);
  assert.notEqual(Cloud.compareSlot(1, { slot: 1, exists: true, hash: 'unrecorded' }).state, 'in-sync');
});

test('a download requires a recovery copy before replacing an occupied slot', async () => {
  const local = createDefaultSave('Protected guild');
  seedSaveSlot(storage, 1, local);
  const baseline = Cloud.pushSlot(1, local, { reason: 'manual-upload' });
  requests[0].reply.resolve(success('original'));
  await baseline;
  Cloud.markPending(1);
  const originalWrite = storage.setItem.bind(storage);
  mock.method(storage, 'setItem', (key, value) => {
    if (key.includes('.cloudbak.')) throw new Error('Backup write refused');
    originalWrite(key, value);
  });

  const { offer } = await prepareOffer('menu');
  const download = Cloud.applyDownload(offer);
  replyWithDownload();
  assert.equal((await download).ok, false);
  assert.equal(loadFromSlot(1)?.playerCatName, 'Protected guild');
  assert.equal(Cloud.compareSlot(1, { slot: 1, exists: true, hash: 'original' }).state, 'in-sync');
  assert.equal(Cloud.hasPending(1), true);
});

test('an empty-slot offer installs the selected cloud copy and is immediately in sync', async () => {
  seedSaveSlot(storage, 1, createDefaultSave('Other guild'));
  const prepared = await prepareOffer('empty-slot', cloudCopy('replacement', 2));
  assert.equal(prepared.status, 'ready');
  const download = Cloud.applyDownload(prepared.offer);
  assert.equal(requests.at(-1)?.path, '/api/saves/slots/2');
  replyWithDownload();
  const result = await download;
  assert.ok(result.ok);
  assert.equal(result.syncWarning, false);
  assert.deepEqual(result.save, loadFromSlot(2));
  assert.equal(result.save.playerCatName, 'Incoming guild');
  assert.equal(loadFromSlot(1)?.playerCatName, 'Other guild');
  assert.equal(Cloud.compareSlot(2, cloudCopy('replacement', 2)).state, 'in-sync');
  assert.equal(getRecentCloudBackup(2), null);
});

for (const [label, local, error] of [
  ['occupied', JSON.stringify(createDefaultSave('New local guild')), 'occupied'],
  ['blank but unreadable', '', 'local-unavailable'],
  ['malformed', '{unreadable', 'local-unavailable'],
  ['truncated', '{"day":1,"chapter":1}', 'local-unavailable'],
]) {
  test(`the title picker preserves a newly ${label} slot`, async () => {
    const cloud = await observeCloud();
    const prepared = Cloud.prepareDownload(1, cloud, 'empty-slot');
    assert.equal(prepared.status, 'ready');
    if (prepared.status !== 'ready') throw new Error('Expected an empty Save slot');
    const download = Cloud.applyDownload(prepared.offer);
    storage.setItem('clowder_save_slot_1', local);
    replyWithDownload();
    assert.deepEqual(await download, { ok: false, error: 'stale' });
    assert.deepEqual(Cloud.prepareDownload(1, cloud, 'empty-slot'), { status: 'blocked', error });
    if (error === 'local-unavailable') {
      assert.deepEqual(Cloud.prepareDownload(1, cloud, 'menu'), { status: 'blocked', error });
    }
    assert.equal(storage.getItem('clowder_save_slot_1'), local);
    assert.equal(getRecentCloudBackup(1), null);
  });
}

test('a menu offer asks for confirmation for both local-newer and diverged copies', async () => {
  const local = createDefaultSave('Local guild');
  seedSaveSlot(storage, 1, local);
  const baseline = Cloud.pushSlot(1, local, { reason: 'manual-upload' });
  requests[0].reply.resolve(success('original'));
  await baseline;
  local.day = 3;
  seedSaveSlot(storage, 1, local);
  for (const hash of ['original', 'replacement']) {
    const prepared = await prepareOffer('menu', cloudCopy(hash));
    assert.equal(prepared.status, 'confirmation-required');
    if (prepared.status === 'confirmation-required') assert.equal(prepared.local?.day, 3);
  }
});

test('a confirmed offer preserves the exact previous bytes and does not charge outgoing playtime', async () => {
  const raw = JSON.stringify(createDefaultSave('Local guild'), null, 2);
  storage.setItem('clowder_save_slot_1', raw);
  Cloud.schedulePush(1, createDefaultSave('Obsolete guild'));
  const prepared = await prepareOffer('menu');
  assert.equal(prepared.status, 'confirmation-required');

  let now = Date.now();
  mock.method(Date, 'now', () => now);
  startPlaytimeSession();
  now += 5000;
  const download = Cloud.applyDownload(prepared.offer);
  replyWithDownload();
  const result = await download;
  assert.ok(result.ok);
  assert.deepEqual(result.save, loadFromSlot(1));
  assert.equal(result.save.totalPlaytimeMs, 0);
  assert.equal(result.save.lastPlayedTimestamp, now);
  assert.equal(isPlaytimeRunning(), true);
  assert.equal(pausePlaytimeSession(), 5000);
  const backup = getRecentCloudBackup(1);
  assert.ok(backup);
  assert.equal(storage.getItem(backup.key), raw);
  assert.equal(Cloud.compareSlot(1, cloudCopy()).state, 'in-sync');
  assert.equal(Cloud.hasPending(1), false);
  mock.timers.tick(8000);
  assert.equal(requests.filter((request) => request.body?.save).length, 0);
});

test('a local checkpoint written during backup is preserved', async () => {
  const slotKey = 'clowder_save_slot_1';
  const local = createDefaultSave('Displayed guild');
  seedSaveSlot(storage, 1, local);
  const { offer } = await prepareOffer('menu');
  const newer = JSON.stringify({ ...local, day: 8 });
  const setItem = storage.setItem.bind(storage);
  mock.method(storage, 'setItem', (key, value) => {
    setItem(key, value);
    if (key.includes('.cloudbak.')) setItem(slotKey, newer);
  });

  const download = Cloud.applyDownload(offer);
  replyWithDownload();
  assert.deepEqual(await download, { ok: false, error: 'stale' });
  assert.equal(storage.getItem(slotKey), newer);
});

test('repeated quota failures leave the original checkpoint without accumulating duplicate backups', async () => {
  const slotKey = 'clowder_save_slot_1';
  seedSaveSlot(storage, 1, createDefaultSave('Protected guild'));
  const raw = storage.getItem(slotKey);
  const setItem = storage.setItem.bind(storage);
  mock.method(storage, 'setItem', (key, value) => {
    if (key === slotKey) throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    setItem(key, value);
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const { offer } = await prepareOffer('menu');
    const download = Cloud.applyDownload(offer);
    replyWithDownload();
    assert.deepEqual(await download, { ok: false, error: 'storage' });
  }
  assert.equal(storage.getItem(slotKey), raw);
  assert.ok([...storage.store.keys()].filter((key) => key.includes('.cloudbak.')).length <= 1);
});

test('a copied offer cannot move a download or its Sync baseline to another slot', async () => {
  const listing = Cloud.fetchCloudSlots();
  requests[0].reply.resolve(response({ slots: [cloudCopy('same-copy', 1), cloudCopy('same-copy', 2)] }));
  const summaries = await listing;
  assert.ok(summaries?.[0]);
  const prepared = Cloud.prepareDownload(1, summaries[0], 'empty-slot');
  assert.equal(prepared.status, 'ready');
  if (prepared.status !== 'ready') throw new Error('Expected an empty Save slot');

  const download = Cloud.applyDownload({ ...prepared.offer, slot: 2 });
  if (requests.length > 1) replyWithDownload(createDefaultSave('Same remote guild'), 'same-copy');
  assert.deepEqual(await download, { ok: false, error: 'stale' });
  assert.equal(requests.length, 1);
  assert.equal(loadFromSlot(1), null);
  assert.equal(loadFromSlot(2), null);
  assert.equal(storage.getItem('clowder_cloud_slot_2_cloudhash'), null);
});

for (const change of ['local bytes', 'cloud hash', 'account', 'slot generation'] as const) {
  test(`a change to ${change} in flight makes a confirmed offer stale`, async () => {
    const local = createDefaultSave('Displayed guild');
    const slotKey = 'clowder_save_slot_1';
    const original = JSON.stringify(local);
    storage.setItem(slotKey, original);
    Cloud.markPending(1);
    const { offer } = await prepareOffer('menu');
    const download = Cloud.applyDownload(offer);
    const request = requests.at(-1)!;
    let current = original;
    if (change === 'local bytes') {
      current = JSON.stringify(local, null, 2);
      storage.setItem(slotKey, current);
    } else if (change === 'account') {
      identity = 'replacement-player';
      await Cloud.refreshAuth();
    } else if (change === 'slot generation') {
      const deleting = Cloud.deleteCloudSlot(1);
      requests.at(-1)!.reply.resolve(response({ ok: true }));
      assert.equal(await deleting, true);
    }
    const pending = storage.getItem('clowder_cloud_slot_1_pending');
    request.reply.resolve(response({
      exists: true, hash: change === 'cloud hash' ? 'changed' : 'replacement', save: createDefaultSave('Incoming guild'),
    }));
    assert.deepEqual(await download, { ok: false, error: 'stale' });
    assert.equal(storage.getItem(slotKey), current);
    assert.equal(storage.getItem('clowder_cloud_slot_1_pending'), pending);
    assert.equal(getRecentCloudBackup(1), null);
  });
}

test('an acknowledged upload invalidates the old cloud response', async () => {
  const local = createDefaultSave('Local guild');
  seedSaveSlot(storage, 1, local);
  const baseline = Cloud.pushSlot(1, local, { reason: 'manual-upload' });
  requests.at(-1)!.reply.resolve(success('replacement'));
  assert.equal((await baseline).ok, true);

  local.day = 2;
  seedSaveSlot(storage, 1, local);
  const upload = Cloud.pushSlot(1, local, { reason: 'manual-upload' });
  const writing = requests.at(-1)!;
  assert.equal(writing.body.baseHash, 'replacement');
  const prepared = await prepareOffer('menu');
  assert.equal(prepared.status, 'confirmation-required');
  const download = Cloud.applyDownload(prepared.offer);
  const reading = requests.at(-1)!;
  writing.reply.resolve(success('uploaded'));
  assert.equal((await upload).ok, true);
  reading.reply.resolve(response({
    exists: true, hash: 'replacement', save: createDefaultSave('Old cloud copy'),
  }));
  assert.deepEqual(await download, { ok: false, error: 'stale' });
  assert.equal(loadFromSlot(1)?.day, 2);
  assert.equal(Cloud.compareSlot(1, cloudCopy('uploaded')).state, 'in-sync');
  assert.equal(getRecentCloudBackup(1), null);
});

test('a checkpoint without a roster is unavailable', async () => {
  const key = 'clowder_save_slot_1';
  const raw = JSON.stringify({ playerCatName: 'Truncated guild', day: 1, chapter: 1 });
  storage.setItem(key, raw);
  Cloud.markPending(1);
  const cloud = await observeCloud();
  assert.equal(Cloud.compareSlot(1, cloud).state, 'error');
  assert.deepEqual(Cloud.prepareDownload(1, cloud, 'menu'), { status: 'blocked', error: 'local-unavailable' });
  assert.equal(storage.getItem(key), raw);
  assert.equal(Cloud.hasPending(1), true);
});

test('a local checkpoint missing the roster blocks a download', async () => {
  const key = 'clowder_save_slot_1';
  const raw = JSON.stringify({
    version: SAVE_VERSION,
    playerCatName: 'Damaged guild',
    day: 4,
    chapter: 1,
  });
  storage.setItem(key, raw);
  const cloud = await observeCloud();
  assert.deepEqual(Cloud.prepareDownload(1, cloud, 'menu'), {
    status: 'blocked',
    error: 'local-unavailable',
  });
  assert.equal(storage.getItem(key), raw);
});

test('signing in again invalidates an offer and any summaries from the superseded sign-in', async () => {
  const oldSummary = await observeCloud();
  const prepared = Cloud.prepareDownload(1, oldSummary, 'empty-slot');
  assert.equal(prepared.status, 'ready');
  if (prepared.status !== 'ready') throw new Error('Expected an empty Save slot');
  const listing = Cloud.fetchCloudSlots();
  const request = requests.at(-1)!;
  await Cloud.logout();
  await Cloud.refreshAuth();
  request.reply.resolve(response({ slots: [cloudCopy()] }));
  assert.equal(await listing, null);
  assert.deepEqual(Cloud.prepareDownload(1, oldSummary, 'empty-slot'), { status: 'blocked', error: 'stale' });
  assert.deepEqual(await Cloud.applyDownload(prepared.offer), { ok: false, error: 'stale' });
  assert.equal(requests.length, 2, 'obsolete offers must stop before fetching the save');
});

for (const failure of ['read', 'write', 'invalid', 'version-skew'] as const) {
  test(`failure during ${failure} preserves the slot, Sync baseline and pending upload`, async () => {
    const local = createDefaultSave('Protected guild');
    seedSaveSlot(storage, 1, local);
    const baseline = Cloud.pushSlot(1, local, { reason: 'manual-upload' });
    requests[0].reply.resolve(success('original'));
    await baseline;
    Cloud.markPending(1);
    const raw = storage.getItem('clowder_save_slot_1');
    const { offer } = await prepareOffer('menu');
    const download = Cloud.applyDownload(offer);
    const getItem = storage.getItem.bind(storage);
    const setItem = storage.setItem.bind(storage);
    const reads = mock.method(storage, 'getItem', (key) => {
      if (key === 'clowder_save_slot_1' && failure === 'read') throw new Error('Read refused');
      return getItem(key);
    });
    const writes = mock.method(storage, 'setItem', (key, value) => {
      if (key === 'clowder_save_slot_1' && failure === 'write') throw new Error('Write refused');
      setItem(key, value);
    });
    const incoming = createDefaultSave('Incoming guild');
    replyWithDownload(failure === 'invalid' ? {} : {
      ...incoming, version: failure === 'version-skew' ? SAVE_VERSION + 1 : SAVE_VERSION,
    });
    assert.deepEqual(await download, {
      ok: false, error: failure === 'read' || failure === 'write' ? 'storage' : failure,
    });
    reads.mock.restore();
    writes.mock.restore();
    assert.equal(storage.getItem('clowder_save_slot_1'), raw);
    assert.equal(Cloud.compareSlot(1, cloudCopy('original')).state, 'in-sync');
    assert.equal(Cloud.hasPending(1), true);
    const backup = getRecentCloudBackup(1);
    if (failure === 'write' && backup) assert.equal(storage.getItem(backup.key), raw);
    else assert.equal(backup, null);
  });
}

for (const failure of ['baseline', 'pending cleanup'] as const) {
  test(`a ${failure} failure after the write returns the downloaded checkpoint and a warning`, async () => {
    const local = createDefaultSave('Local guild');
    seedSaveSlot(storage, 1, local);
    Cloud.markPending(1);
    const { offer } = await prepareOffer('menu');
    const setItem = storage.setItem.bind(storage);
    const removeItem = storage.removeItem.bind(storage);
    mock.method(storage, 'setItem', (key, value) => {
      if (key.endsWith('_localhash') && failure === 'baseline') throw new Error('Baseline write refused');
      setItem(key, value);
    });
    const removals = mock.method(storage, 'removeItem', (key) => {
      if (key.endsWith('_pending') && failure === 'pending cleanup') throw new Error('Pending removal refused');
      removeItem(key);
    });
    const download = Cloud.applyDownload(offer);
    replyWithDownload();
    const result = await download;
    assert.ok(result.ok);
    assert.equal(result.syncWarning, true);
    assert.equal(result.save.playerCatName, 'Incoming guild');
    assert.deepEqual(result.save, loadFromSlot(1));
    if (failure === 'baseline') {
      assert.equal(Cloud.hasPending(1), false, 'baseline failure must not prevent pending cleanup');
    } else {
      assert.equal(Cloud.hasPending(1), true);
      assert.equal(Cloud.compareSlot(1, cloudCopy()).state, 'in-sync');
      removals.mock.restore();
      const retry = Cloud.flushPending();
      const request = requests.at(-1)!;
      assert.equal(request.path, '/api/saves/slots/1');
      assert.equal(request.body.baseHash, 'replacement');
      assert.equal(request.body.force, false);
      assert.equal(request.body.save.playerCatName, 'Incoming guild');
      request.reply.resolve(response({ detail: { remoteHash: 'changed-on-server' } }, 409));
      assert.deepEqual(await retry, [1]);
    }
  });
}

for (const status of ['created', 'unchanged', 'forced'] as const) {
  test(`preserves ${status} results and the explicit force option`, async () => {
    const save = createDefaultSave('Result guild');
    seedSaveSlot(storage, 1, save);
    const upload = Cloud.pushSlot(1, save, { reason: 'manual-upload', force: status === 'forced' });
    assert.equal(requests[0].body.force, status === 'forced');
    requests[0].reply.resolve(response({ ok: true, hash: status, status }));
    assert.deepEqual(await upload, { ok: true, status });
    assert.equal(Cloud.hasPending(1), false);
  });
}
