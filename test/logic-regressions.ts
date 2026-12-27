import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { esc } from '../src/utils/helpers.ts';
import type { SaveData } from '../src/systems/SaveManager.ts';
import type { Approach } from '../src/systems/Approaches.ts';
import { MemoryStorage } from './helpers/MemoryStorage';
import { seedSaveSlot } from './helpers/seedSaveSlot';

const localStorageMock = new MemoryStorage();
const statusTime = { textContent: '' };
Object.assign(globalThis, {
  localStorage: localStorageMock,
  document: { getElementById: (id: string) => id === 'status-time' ? statusTime : null },
  window: { devicePixelRatio: 1 },
});

const saveModule = await import('../src/systems/SaveManager.ts');
const jobBoardModule = await import('../src/systems/JobBoard.ts');
const progressionModule = await import('../src/systems/ProgressionManager.ts');
const playtimeModule = await import('../src/systems/PlaytimeTracker.ts');
const timer = await import('../src/systems/DayTimer.ts');
const { initSessionFlow } = await import('../src/systems/SessionFlow.ts');
const { calculateOfflineStationedEarnings, calculateDailyUpkeep } = await import('../src/systems/GuildMetrics.ts');

const { createDefaultSave, loadFromSlot, loadGame, validateAndSanitizeSave, deleteSlot, getRecentBackup, restoreBackup, pruneExpiredBackups } = saveModule;
const { generateDailyJobs, getAllJobs, getStatMatchScore } = jobBoardModule;
const { checkChapterAdvance, checkLongWinterStart, checkLongWinterResolution, getLongWinterDay } = progressionModule;
const { startPlaytimeSession, pausePlaytimeSession, getCurrentSessionMs, isPlaytimeRunning, commitSessionToSave, formatPlaytime } = playtimeModule;

function withSessionFlow(run: (fixture: ReturnType<typeof sessionFixture>) => void, autosaveOnStartup = false) {
  localStorageMock.clear();
  pausePlaytimeSession();
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_000_000_000 });
  try {
    run(sessionFixture(autosaveOnStartup));
  } finally {
    timer.stopDayTimer();
    pausePlaytimeSession();
    mock.timers.reset();
  }
}

function sessionFixture(autosaveOnStartup: boolean) {
  let live: SaveData | null = null;
  const setLive = (save: SaveData | null) => { live = save; };
  const startups: Array<{ slot: number; name: string; scene: string }> = [];
  const reports: SaveData[] = [];
  const toasts: string[] = [];
  const session = initSessionFlow({
    overlayLayer: {} as HTMLElement,
    getGameState: () => live,
    setGameState: setLive,
    switchScene: (scene) => {
      assert.ok(live);
      startups.push({ slot: session.getActiveSlot(), name: live.playerCatName, scene });
      timer.resumeDayTimer(); // Navigation can resume an outgoing practice run.
      if (autosaveOnStartup) session.saveGame(live);
    },
    playIntroStory: () => {},
    showTutorial: () => {},
    showGuildReport: (save) => { reports.push(save); },
    showToast: (message) => { toasts.push(message); },
    updateStatusBar: () => {},
    startBgm: () => {},
    clearTransientState: () => {},
    getOfflineStationedEarnings: calculateOfflineStationedEarnings,
    getDailyUpkeep: calculateDailyUpkeep,
  });
  return { session, startups, reports, toasts, live: () => live, setLive };
}

function testContinueActivatesTheSelectedSlotBeforeStartup() {
  withSessionFlow(({ session, startups, reports, toasts, live }) => {
    const slot2 = createDefaultSave('Juniper');
    slot2.day = 7;
    slot2.totalJobsCompleted = 1;
    slot2.cats[0].stats.hunting = 0;
    slot2.cats[0].traits = [];
    slot2.stationedCats = [{ catId: slot2.cats[0].id, jobId: 'mill_mousing', dayStarted: 1 }];
    slot2.lastPlayedTimestamp = Date.now() - 26 * 60 * 60 * 1000;
    localStorage.setItem('clowder_save_slot_2', JSON.stringify(slot2));
    seedSaveSlot(localStorage, 1, createDefaultSave('Clover'));
    seedSaveSlot(localStorage, 3, createDefaultSave('Fern'));
    const untouched = [localStorage.getItem('clowder_save_slot_1'), localStorage.getItem('clowder_save_slot_3')];

    startPlaytimeSession();
    mock.timers.tick(30_000);
    assert.equal(session.activateSaveSlot(2, { kind: 'continue' }).ok, true);
    assert.deepEqual(startups, [{ slot: 2, name: 'Juniper', scene: 'GuildhallScene' }]);
    assert.equal(timer.isPaused(), true);
    assert.equal(statusTime.textContent, 'Dawn (paused)');
    const awarded = loadFromSlot(2)!;
    assert.equal(awarded.fish, 20);
    assert.equal(awarded.totalFishEarned, 5);
    assert.equal(awarded.lastPlayedTimestamp, Date.now());
    assert.equal(awarded.totalPlaytimeMs, 0);

    mock.timers.tick(800);
    assert.equal(reports[0], live());
    assert.match(toasts[0], /earned 5 fish.*5 days/);
    session.saveGame(live()!);
    assert.equal(loadFromSlot(2)?.totalPlaytimeMs, 800);
    assert.deepEqual([localStorage.getItem('clowder_save_slot_1'), localStorage.getItem('clowder_save_slot_3')], untouched);
    assert.equal(session.activateSaveSlot(2, { kind: 'continue' }).ok, true);
    assert.equal(loadFromSlot(2)?.fish, 20);

    assert.equal(session.activateSaveSlot(3, { kind: 'continue' }).ok, true);
    assert.equal(timer.isPaused(), false);
    mock.timers.tick(50_000);
    assert.equal(statusTime.textContent, 'Morning');
  }, true);
}

function testRefusedLiveCheckpointPreservesBothCopiesAndWarnsOnce() {
  withSessionFlow(({ session, toasts, live }) => {
    const slotKey = 'clowder_save_slot_2';
    const mirrorKey = 'clowder_and_crest_save';
    const warning = 'Save failed — storage may be full. Export your save from the menu.';
    localStorage.setItem(slotKey, JSON.stringify(createDefaultSave('Juniper')));
    assert.equal(session.activateSaveSlot(2, { kind: 'continue' }).ok, true);
    const save = live()!;
    const previousSlot = localStorage.getItem(slotKey);
    const previousMirror = localStorage.getItem(mirrorKey);
    const write = localStorageMock.setItem.bind(localStorageMock);
    let refusedKey = slotKey;
    const setItem = mock.method(localStorageMock, 'setItem', (key: string, value: string) => {
      if (key === refusedKey) throw new Error('Write refused');
      write(key, value);
    });
    const logError = mock.method(console, 'error', () => {});
    const logWarning = mock.method(console, 'warn', () => {});
    try {
      mock.timers.tick(20_000);
      save.fish = 42;
      session.saveGame(save);
      assert.equal(localStorage.getItem(slotKey), previousSlot);
      assert.equal(localStorage.getItem(mirrorKey), previousMirror, 'a refused numbered write preserves the mirror');
      assert.equal(live(), save);
      assert.equal(save.fish, 42);
      assert.equal(save.totalPlaytimeMs, 20_000);
      assert.deepEqual(toasts, [warning]);

      // A serialization failure in the same streak also keeps both copies intact.
      refusedKey = '';
      Object.assign(save.flags, { circular: save });
      mock.timers.tick(1_000);
      session.saveGame(save);
      delete save.flags.circular;
      assert.equal(localStorage.getItem(slotKey), previousSlot);
      assert.equal(localStorage.getItem(mirrorKey), previousMirror);
      assert.equal(save.totalPlaytimeMs, 21_000);
      assert.deepEqual(toasts, [warning]);

      const unserializable = Object.assign(save, { toJSON: () => undefined }) as SaveData & { toJSON?: () => undefined };
      session.saveGame(unserializable);
      delete unserializable.toJSON;
      assert.equal(localStorage.getItem(slotKey), previousSlot, 'an unserializable root cannot replace the checkpoint');
      assert.equal(localStorage.getItem(mirrorKey), previousMirror);
      assert.deepEqual(toasts, [warning]);

      refusedKey = mirrorKey;
      mock.timers.tick(1_000);
      session.saveGame(save);
      assert.equal(loadFromSlot(2)?.fish, 42);
      assert.equal(loadFromSlot(2)?.totalPlaytimeMs, 22_000);
      assert.equal(localStorage.getItem(mirrorKey), previousMirror);
      assert.match(String(logWarning.mock.calls[0]?.arguments[0]), /compatibility save/);
      assert.deepEqual(toasts, [warning]);

      const recoveredSlot = localStorage.getItem(slotKey);
      refusedKey = slotKey;
      save.fish = 43;
      session.saveGame(save);
      assert.equal(localStorage.getItem(slotKey), recoveredSlot);
      assert.deepEqual(toasts, [warning, warning], 'numbered success resets the warning streak');
    } finally {
      logWarning.mock.restore();
      logError.mock.restore();
      setItem.mock.restore();
    }
  });
}

function testLiveCheckpointSkipsStaleGuildsAndTitlePractice() {
  withSessionFlow(({ session, live, setLive, toasts }) => {
    seedSaveSlot(localStorage, 2, createDefaultSave('Juniper'));
    assert.equal(session.activateSaveSlot(2, { kind: 'continue' }).ok, true);
    const slot = localStorage.getItem('clowder_save_slot_2');
    const mirror = localStorage.getItem('clowder_and_crest_save');
    const stale = structuredClone(live()!);
    const practice = createDefaultSave('Practice');
    practice.flags.titleDemoState = true;

    mock.timers.tick(3_000);
    session.saveGame(stale);
    setLive(practice);
    session.saveGame(practice);

    assert.equal(stale.totalPlaytimeMs, 0);
    assert.equal(practice.totalPlaytimeMs, 0);
    assert.equal(getCurrentSessionMs(), 3_000);
    assert.equal(localStorage.getItem('clowder_save_slot_2'), slot);
    assert.equal(localStorage.getItem('clowder_and_crest_save'), mirror);
    assert.deepEqual(toasts, []);
  });
}

function testInstallFailureKeepsTheCurrentGuildAndPlaytime() {
  withSessionFlow(({ session, startups, live }) => {
    seedSaveSlot(localStorage, 2, createDefaultSave('Juniper'));
    assert.equal(session.activateSaveSlot(2, { kind: 'continue' }).ok, true);
    const previousSave = live()!;
    const stored = localStorage.getItem('clowder_save_slot_2');
    mock.timers.tick(20_000);
    const checkpoint = createDefaultSave('Imported Fern');
    checkpoint.totalPlaytimeMs = 5_000;
    delete checkpoint.dungeonHistory;
    const setItem = mock.method(localStorageMock, 'setItem', (key: string) => {
      assert.equal(key, 'clowder_save_slot_2');
      throw new Error('Slot write refused');
    });
    try {
      assert.deepEqual(session.activateSaveSlot(2, { kind: 'import', checkpoint, previousSave }),
        { ok: false, reason: 'storage' });
    } finally {
      setItem.mock.restore();
    }
    assert.equal(live(), previousSave);
    assert.equal(session.getActiveSlot(), 2);
    assert.equal(localStorage.getItem('clowder_save_slot_2'), stored);
    assert.equal(getCurrentSessionMs(), 20_000);
    assert.equal(startups.length, 1);

    assert.equal(session.activateSaveSlot(2, { kind: 'import', checkpoint, previousSave }).ok, true);
    assert.equal(live()?.playerCatName, 'Imported Fern');
    assert.equal(localStorage.getItem('clowder_and_crest_save'), localStorage.getItem('clowder_save_slot_2'));
    assert.ok(live()?.dungeonHistory, 'backfill is available to the installed guild');
    assert.equal(loadFromSlot(2)?.totalPlaytimeMs, 5_000);
    assert.equal(getCurrentSessionMs(), 0);
  });
}

function testMirrorFailureDoesNotReportANumberedInstallFailure() {
  withSessionFlow(({ session, live }) => {
    seedSaveSlot(localStorage, 2, createDefaultSave('Current guild'));
    assert.equal(session.activateSaveSlot(2, { kind: 'continue' }).ok, true);
    const previousSave = live()!;
    const legacy = localStorage.getItem('clowder_and_crest_save');
    const setItem = localStorageMock.setItem.bind(localStorageMock);
    const refuseMirror = mock.method(localStorageMock, 'setItem', (key: string, value: string) => {
      if (key === 'clowder_and_crest_save') throw new Error('Compatibility copy write refused');
      setItem(key, value);
    });
    const logWarning = mock.method(console, 'warn', () => {});
    const dom = installCaptureDom();
    try {
      const checkpoint = createDefaultSave('Imported guild');
      assert.equal(session.activateSaveSlot(2, { kind: 'import', checkpoint, previousSave }).ok, true);
      assert.equal(live()?.playerCatName, 'Imported guild');
      assert.equal(loadFromSlot(2)?.playerCatName, 'Imported guild');
      assert.equal(localStorage.getItem('clowder_and_crest_save'), legacy);
      assert.ok(!dom.body.children.some((element) => element.textContent.startsWith('Save failed')));
    } finally {
      dom.restore();
      logWarning.mock.restore();
      refuseMirror.mock.restore();
    }
  });
}

function testAsyncActivationCannotReplaceASupersedingGuild() {
  withSessionFlow(({ session, startups, reports, toasts, live }) => {
    const oldSave = createDefaultSave('Clover');
    oldSave.day = 7;
    oldSave.totalJobsCompleted = 1;
    seedSaveSlot(localStorage, 1, oldSave);
    seedSaveSlot(localStorage, 2, createDefaultSave('Juniper'));
    assert.equal(session.activateSaveSlot(1, { kind: 'continue' }).ok, true);
    const previousSave = live()!;
    const checkpoint = createDefaultSave('Late checkpoint');

    assert.equal(session.activateSaveSlot(2, { kind: 'continue' }).ok, true);
    const originalSlot = localStorage.getItem('clowder_save_slot_1');
    assert.deepEqual(session.activateSaveSlot(1, { kind: 'import', checkpoint, previousSave }),
      { ok: false, reason: 'stale' });
    assert.equal(localStorage.getItem('clowder_save_slot_1'), originalSlot);
    assert.equal(live()?.playerCatName, 'Juniper');

    assert.equal(session.activateSaveSlot(1, { kind: 'continue' }).ok, true);
    assert.deepEqual(session.activateSaveSlot(1, { kind: 'cloud', checkpoint, previousSave }),
      { ok: false, reason: 'stale' });
    mock.timers.tick(2_500);
    assert.deepEqual(reports, []);
    assert.equal(toasts.filter((message) => message.includes('Welcome back')).length, 1);
    assert.equal(toasts.filter((message) => message.includes('A day of rest')).length, 1);
    assert.equal(startups.length, 3);
    assert.equal(localStorage.getItem('clowder_save_slot_1'), originalSlot, 'Continue without earnings preserves slot bytes');
  });
}

function testNativeRecoveryAndShowcaseInstallTheIntendedCheckpoint() {
  withSessionFlow(({ session, live }) => {
    const recovery = createDefaultSave('Recovered guild');
    recovery.totalPlaytimeMs = 2_000;
    assert.equal(session.activateSaveSlot(1, { kind: 'native-recovery', checkpoint: recovery }).ok, true);
    assert.equal(live()?.playerCatName, 'Recovered guild');
    const recovered = localStorage.getItem('clowder_save_slot_1');
    assert.equal(localStorage.getItem('clowder_and_crest_save'), recovered);

    mock.timers.tick(20_000);
    const demo = createDefaultSave('Showcase guild');
    demo.flags.demoSave = true;
    assert.equal(session.activateSaveSlot(1, { kind: 'showcase', checkpoint: demo }).ok, true);
    assert.equal(live()?.playerCatName, 'Showcase guild');
    assert.equal(loadFromSlot(1)?.flags.demoSave, true);
    assert.equal(loadFromSlot(1)?.totalPlaytimeMs, 0);
    assert.equal(localStorage.getItem('clowder_and_crest_save'), recovered);
  });
}

function testSaveMigrationNormalizesTraits() {
  localStorageMock.clear();
  const save = createDefaultSave('Tester');
  save.cats[0].traits = ['Brave', 'Night Owl'];
  localStorage.setItem('clowder_and_crest_save', JSON.stringify(save));
  localStorage.setItem('clowder_save_slot_1', JSON.stringify(save));

  const loaded = loadGame();
  const slotLoaded = loadFromSlot(1);
  assert.deepEqual(loaded?.cats[0].traits, ['brave', 'night_owl']);
  assert.deepEqual(slotLoaded?.cats[0].traits, ['brave', 'night_owl']);
}

function testTraitScoringUsesNormalizedIds() {
  const save = createDefaultSave('Tester');
  save.chapter = 6;
  save.totalJobsCompleted = 60;
  const job = generateDailyJobs(save)[0];
  const cat = save.cats[0];
  cat.traits = ['brave', 'night_owl'];
  const boostedScore = getStatMatchScore(cat, { ...job, difficulty: 'hard', category: 'guard' });
  cat.traits = [];
  const baseScore = getStatMatchScore(cat, { ...job, difficulty: 'hard', category: 'guard' });
  assert.ok(boostedScore > baseScore, 'normalized brave/night_owl traits should improve job scoring');
}

function testContestedJobsDoNotLeakIntoStaticJobDefs() {
  const save = createDefaultSave('Tester');
  save.chapter = 6;
  save.totalJobsCompleted = 60;
  const jobs = generateDailyJobs(save);
  assert.ok(jobs.some((job) => job.contested), 'chapter 6 should generate contested jobs');
  assert.ok(getAllJobs().every((job) => job.contested !== true), 'static job definitions should remain uncontested');
}

function testChapterAdvanceStillRespectsSpecialFlags() {
  const save = createDefaultSave('Tester');
  save.chapter = 3;
  save.cats.push({ ...save.cats[0], id: 'cat_2', isPlayer: false, breed: 'tuxedo', name: 'Tux' });
  save.cats.push({ ...save.cats[0], id: 'cat_3', isPlayer: false, breed: 'maine_coon', name: 'Maine' });
  save.cats.push({ ...save.cats[0], id: 'cat_4', isPlayer: false, breed: 'siamese', name: 'Sia' });
  save.totalJobsCompleted = 15;
  save.totalFishEarned = 300;
  save.flags.ratPlagueResolved = false;
  assert.equal(checkChapterAdvance(save), false, 'chapter 4 should stay locked until the plague resolves');
  save.flags.ratPlagueResolved = true;
  assert.equal(checkChapterAdvance(save), true, 'chapter 4 should unlock once the plague resolves');
}

// ──── New unit tests (T1) ────
//
// These cover the sanitizer + backup/recovery code added in the
// XSS-fix and save-safety pass. They're cheap, deterministic, and run
// in the same script as the existing logic regressions.

function testSanitizerClampsLongNames() {
  const longName = 'A'.repeat(100);
  const raw = {
    ...createDefaultSave('Tester'),
    playerCatName: longName,
    cats: [{ id: 'p', name: longName, breed: 'wildcat', level: 1, xp: 0, mood: 'content', traits: [], stats: {}, isPlayer: true }],
  };
  const result = validateAndSanitizeSave(raw);
  assert.ok(result, 'sanitizer should accept structurally-valid save');
  assert.equal(result!.playerCatName.length, 32, 'playerCatName should be clamped to 32 chars');
  assert.equal(result!.cats[0].name.length, 32, 'cat name should be clamped to 32 chars');
}

function testSanitizerStripsControlCharacters() {
  const malicious = 'Whisker\x00\x01\x07\x1Fs';
  const raw = {
    ...createDefaultSave('Tester'),
    playerCatName: malicious,
  };
  const result = validateAndSanitizeSave(raw);
  assert.ok(result);
  assert.equal(result!.playerCatName, 'Whiskers', 'control characters should be stripped');
}

function testSanitizerKeepsHtmlEntitiesAsLiteralText() {
  // The sanitizer is NOT supposed to escape HTML entities — that's the
  // render layer's job. It's supposed to keep them as literal text so
  // the render-time esc() can produce a properly-escaped innerHTML.
  const payload = '<img src=x onerror=alert(1)>';
  const raw = {
    ...createDefaultSave('Tester'),
    playerCatName: payload,
  };
  const result = validateAndSanitizeSave(raw);
  assert.ok(result);
  assert.equal(result!.playerCatName, payload, 'HTML in name should pass through (escape happens at render time)');
}

function testSanitizerRejectsInvalidStructure() {
  assert.equal(validateAndSanitizeSave(null), null);
  assert.equal(validateAndSanitizeSave(undefined), null);
  assert.equal(validateAndSanitizeSave('not an object'), null);
  assert.equal(validateAndSanitizeSave({}), null);
  assert.equal(validateAndSanitizeSave({ day: 'one' }), null);
  assert.equal(validateAndSanitizeSave({ day: 1, chapter: 1, cats: [] }), null, 'empty cats array should be rejected');
  assert.equal(validateAndSanitizeSave({ day: -5, chapter: 1, cats: [{ id: 'a', breed: 'b' }] }), null, 'day < 1 should be rejected');
  assert.equal(validateAndSanitizeSave({ day: 999999999, chapter: 1, cats: [{ id: 'a', breed: 'b' }] }), null, 'day > 100000 should be rejected');
}

function testSanitizerClampsDangerousNumericFields() {
  const raw = {
    ...createDefaultSave('Tester'),
    fish: 999_999_999_999,
    reputationScore: -9999,
    totalFishEarned: -100,
  };
  const result = validateAndSanitizeSave(raw);
  assert.ok(result);
  assert.equal(result!.fish, 999_999, 'fish should clamp to 999_999');
  assert.equal(result!.reputationScore, -100, 'reputationScore should clamp to -100');
  assert.equal(result!.totalFishEarned, 0, 'negative totalFishEarned should clamp to 0');
}

function testEscEncodesApostrophesWithTheOtherHtmlCharacters() {
  assert.equal(esc("O'Malley"), 'O&#39;Malley');
  assert.equal(
    esc(`<img src="x" onerror='alert(1)'>`),
    '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt;',
  );
  assert.equal(esc('a&b'), 'a&amp;b');
}

function testSanitizerReplacesCatBreedSpecializationAndIdThatDoNotFit() {
  const raw = {
    ...createDefaultSave('Tester'),
    cats: [
      {
        id: 'cat_1',
        name: "O'Malley",
        breed: 'siamese',
        level: 2,
        xp: 0,
        mood: 'content',
        traits: [],
        stats: {},
        isPlayer: false,
        specialization: 'courier',
      },
      {
        id: 'bad id',
        name: 'Pew',
        breed: '<img>',
        level: 1,
        xp: 0,
        mood: 'content',
        traits: [],
        stats: {},
        isPlayer: false,
        specialization: '<script>',
      },
      {
        id: null,
        name: 'Nope',
        breed: 12,
        level: 1,
        xp: 0,
        mood: 'content',
        traits: [],
        stats: {},
        isPlayer: false,
        specialization: '',
      },
    ],
  };
  const result = validateAndSanitizeSave(raw);
  assert.ok(result, 'a save with a bad breed, specialization, or id is still accepted');
  assert.equal(result!.cats.length, 3);
  assert.equal(result!.cats[0].breed, 'siamese');
  assert.equal(result!.cats[0].specialization, 'courier');
  assert.equal(result!.cats[0].id, 'cat_1');
  assert.equal(result!.cats[0].name, "O'Malley");
  assert.equal(result!.cats[1].breed, 'wildcat');
  assert.equal(result!.cats[1].specialization, undefined);
  assert.equal(result!.cats[1].id, 'cat_1_2');
  assert.equal(result!.cats[2].breed, 'wildcat');
  assert.equal(result!.cats[2].specialization, undefined);
  assert.equal(result!.cats[2].id, 'cat_2');
}

function testSanitizerKeepsOnlyTheThreeKnownRooms() {
  const raw = {
    ...createDefaultSave('Tester'),
    rooms: [
      { id: 'sleeping', unlocked: true },
      { id: '"><img src=x onerror=alert(1)>', unlocked: true },
      { id: 'kitchen', unlocked: false },
      { id: 'attic', unlocked: true },
      { id: 7, unlocked: true },
      null,
      'operations',
      { id: 'operations', unlocked: true },
    ],
  };
  const result = validateAndSanitizeSave(raw);
  assert.ok(result, 'a save with an unknown room is still accepted');
  assert.deepEqual(result!.rooms, [
    { id: 'sleeping', unlocked: true },
    { id: 'kitchen', unlocked: false },
    { id: 'operations', unlocked: true },
  ]);
}

class FakeEl {
  tagName: string;
  className = '';
  id = '';
  style: { cssText?: string; display?: string } = {};
  children: FakeEl[] = [];
  html = '';
  cards: FakeEl[] = [];
  listeners: Record<string, Array<() => void>> = {};
  textContent = '';
  attrs: Record<string, string> = {};
  found = new Map<string, FakeEl[]>();
  constructor(tag: string) { this.tagName = tag; }
  set innerHTML(value: string) {
    this.html = value;
    this.cards = [];
    this.found.clear();
    if (value.includes('class="cat-card"')) {
      const card = new FakeEl('div');
      card.html = value;
      this.cards = [card];
    }
  }
  get innerHTML() { return this.html; }
  appendChild(child: FakeEl) { this.children.push(child); return child; }
  addEventListener(type: string, fn: () => void) {
    (this.listeners[type] ??= []).push(fn);
  }
  getAttribute(name: string): string | null {
    if (name in this.attrs) return this.attrs[name];
    if (name !== 'data-cat-id') return null;
    const match = this.html.match(/class="cat-card" data-cat-id="([^"]*)"/);
    if (!match) return null;
    return decodeAttribute(match[1]);
  }
  querySelectorAll(sel: string): FakeEl[] {
    if (sel === '.cat-card') return this.cards;
    const match = sel.match(/^\.([\w-]+)(?::not\(\.([\w-]+)\))?$/);
    if (!match) return [];
    if (!this.found.has(sel)) this.found.set(sel, elementsWithClass(this.html, match[1], match[2]));
    return this.found.get(sel)!;
  }
  querySelector() { return new FakeEl('img'); }
  remove() {}
}

function decodeAttribute(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** The start tags in `html` whose class list has `cls` and not `without`.
 *  Like a browser, a tag ends at the first `>` outside a quoted value, so
 *  an attribute that was not escaped is cut short here too. */
function elementsWithClass(html: string, cls: string, without?: string): FakeEl[] {
  const found: FakeEl[] = [];
  for (const [, tag, attrText] of html.matchAll(/<([a-z]+)((?:[^>"]|"[^"]*")*)>/gi)) {
    const attrs: Record<string, string> = {};
    for (const [, name, value] of attrText.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[name] = decodeAttribute(value);
    const classes = (attrs.class ?? '').split(/\s+/);
    if (!classes.includes(cls) || (without !== undefined && classes.includes(without))) continue;
    const el = new FakeEl(tag);
    el.attrs = attrs;
    found.push(el);
  }
  return found;
}

function installCaptureDom() {
  const previousGet = document.getElementById;
  const body = new FakeEl('body');
  document.createElement = ((tag: string) => new FakeEl(tag)) as typeof document.createElement;
  document.body = body as unknown as HTMLElement;
  document.getElementById = ((id: string) => id === 'overlay-layer' ? body : new FakeEl('div')) as typeof document.getElementById;
  globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;
  return {
    body,
    restore() {
      document.getElementById = previousGet;
    },
  };
}

async function testDayEndScreenEscapesCatTextIncludingApostrophes() {
  const { showDayTransitionOverlay } = await import('../src/ui/feedback.ts');
  const dom = installCaptureDom();
  try {
    const save = createDefaultSave('Tester');
    save.cats[0].name = "O'<b>";
    save.cats[0].level = 4;
    delete save.cats[0].specialization;
    save.flags[`wish_day_${save.day}`] = true;
    showDayTransitionOverlay(save.day, () => {}, save, {
      foodCost: 1,
      stationedEarned: 0,
      events: ["O'<b> found a stash"],
      fishRemaining: 4,
    });
    const html = dom.body.children.at(-1)?.innerHTML ?? '';
    assert.ok(html.includes('O&#39;&lt;b&gt; is close to specialization'), html);
    assert.ok(html.includes('O&#39;&lt;b&gt; found a stash'), html);
    assert.equal(html.includes("O'<b>"), false);
  } finally {
    dom.restore();
  }
}

async function testCatCardAndPortraitEscapeCatTextIncludingApostrophes() {
  const { initPanels, showCatPanel } = await import('../src/ui/Panels.ts');
  const dom = installCaptureDom();
  try {
    const save = createDefaultSave('Tester');
    const cat = save.cats[0];
    cat.id = `a"b'c`;
    cat.name = "O'Malley";
    cat.breed = "x'<b>";
    cat.specialization = "bad'<spec>";
    (cat as { mood: string }).mood = "glad'<i>";
    cat.traits = ['<b>'];
    const layer = new FakeEl('div');
    initPanels({
      getGameState: () => save,
      setGameState: () => {},
      overlayLayer: layer as unknown as HTMLElement,
      saveGame: () => {},
      showToast: () => {},
      updateStatusBar: () => {},
      switchScene: () => {},
      stopDayTimer: () => {},
      guildEndDayBtn: new FakeEl('button') as unknown as HTMLElement,
      guildWishBanner: new FakeEl('div') as unknown as HTMLElement,
      clearCurrentSave: () => {},
      getActiveSlot: () => 1,
      activateSaveSlot: () => ({ ok: false, reason: 'unavailable' }),
      showNamePrompt: () => {},
      isActiveSave: () => true,
    });
    showCatPanel();
    const panel = layer.children[0];
    assert.ok(panel, 'cat panel should be shown');
    const cardHtml = panel.innerHTML;
    assert.ok(cardHtml.includes('O&#39;Malley'), cardHtml);
    assert.ok(cardHtml.includes('x&#39;&lt;b&gt;'), cardHtml);
    assert.ok(cardHtml.includes('bad&#39;&lt;spec&gt;'), cardHtml);
    assert.ok(cardHtml.includes('glad&#39;&lt;i&gt;'), cardHtml);
    assert.ok(cardHtml.includes('&lt;b&gt;'), cardHtml);
    assert.ok(cardHtml.includes('data-cat-id="a&quot;b&#39;c"'), cardHtml);
    assert.equal(cardHtml.includes("x'<b>"), false);
    assert.equal(cardHtml.includes("bad'<spec>"), false);

    const card = panel.querySelectorAll('.cat-card')[0];
    card.listeners.click[0]();
    const portraitHtml = dom.body.children.at(-1)?.innerHTML ?? '';
    assert.ok(portraitHtml.includes('O&#39;Malley'), portraitHtml);
    assert.ok(portraitHtml.includes('x&#39;&lt;b&gt;'), portraitHtml);
    assert.ok(portraitHtml.includes('glad&#39;&lt;i&gt;'), portraitHtml);
    assert.ok(portraitHtml.includes('assets/sprites/portraits/wildcat_neutral.png'), portraitHtml);
    assert.equal(portraitHtml.includes('onerror'), false, portraitHtml);
    assert.equal(portraitHtml.includes("x'<b>"), false, portraitHtml);
  } finally {
    dom.restore();
  }
}

async function testSanitizerReplacesNonNumericCatStats() {
  const save = createDefaultSave('Tester');
  (save.cats[0].stats as { hunting: unknown }).hunting = '<img src=x onerror=alert(1)>';
  const cleaned = validateAndSanitizeSave(save);
  assert.ok(cleaned);
  assert.equal(typeof cleaned!.cats[0].stats.hunting, 'number');

  const { initPanels, showCatPanel } = await import('../src/ui/Panels.ts');
  const dom = installCaptureDom();
  try {
    const layer = new FakeEl('div');
    initPanels({
      getGameState: () => cleaned,
      setGameState: () => {},
      overlayLayer: layer as unknown as HTMLElement,
      saveGame: () => {},
      showToast: () => {},
      updateStatusBar: () => {},
      switchScene: () => {},
      stopDayTimer: () => {},
      guildEndDayBtn: new FakeEl('button') as unknown as HTMLElement,
      guildWishBanner: new FakeEl('div') as unknown as HTMLElement,
      clearCurrentSave: () => {},
      getActiveSlot: () => 1,
      activateSaveSlot: () => ({ ok: false, reason: 'unavailable' }),
      showNamePrompt: () => {},
      isActiveSave: () => true,
    });
    showCatPanel();
    const html = layer.children[0]?.innerHTML ?? '';
    assert.equal(html.includes('onerror=alert(1)'), false, html);
  } finally {
    dom.restore();
  }
}

async function testResultOverlayEscapesCatName() {
  const { initJobFlow, showResultOverlay } = await import('../src/ui/jobFlow.ts');
  const dom = installCaptureDom();
  try {
    const layer = new FakeEl('div');
    initJobFlow({
      overlayLayer: layer as unknown as HTMLElement,
      getGameState: () => null,
      saveGame: () => {},
      showToast: () => {},
      switchScene: () => {},
      refreshTownOverlay: () => {},
      pauseDayTimer: () => {},
      switchToFightMusic: () => {},
      switchToPuzzleMusic: () => {},
      switchToNormalMusic: () => {},
      switchToTrackset: () => {},
      playSfx: () => {},
      trackEvent: () => {},
      addJournalEntry: () => {},
      onAfterResult: () => {},
      onSpecializationChosen: () => {},
      onStart: () => {},
    });
    showResultOverlay({
      jobName: 'Nest',
      catName: "O'<b>",
      catId: 'player_wildcat',
      reward: 1,
      stars: 1,
      moves: 1,
      minMoves: 1,
      xp: 1,
      leveled: false,
      highlights: [],
    });
    const html = layer.children[0]?.innerHTML ?? '';
    assert.equal(html.includes("O'<b>"), false, html);
    assert.ok(html.includes('O&#39;&lt;b&gt;'), html);
  } finally {
    dom.restore();
  }
}

async function testTextSinksShowApostrophesInsteadOfEntities() {
  const { showToast } = await import('../src/ui/feedback.ts');
  const { showNarrativeOverlay } = await import('../src/ui/narrativeOverlay.ts');
  const dom = installCaptureDom();
  try {
    const layer = new FakeEl('div');
    showToast(layer as unknown as HTMLElement, `${esc("O'Malley")} is delighted!`);
    assert.equal(layer.children[0]?.textContent, "O'Malley is delighted!");

    showNarrativeOverlay({ scenes: [`${esc("O'Malley")} kept watch.`] });
    const shown = dom.body.children.at(-1)?.children.map((child) => child.textContent).join('\n') ?? '';
    assert.ok(shown.includes("O'Malley kept watch."), shown);
    assert.equal(shown.includes('&#39;'), false, shown);
  } finally {
    dom.restore();
  }
}

// A room id that breaks out of the attribute it is written into unless
// it is escaped, and the same id escaped.
const MARKUP_ROOM_ID = 'x"><img src=x onerror=alert(1)>';
const MARKUP_ROOM_ID_ESCAPED = 'x&quot;&gt;&lt;img src=x onerror=alert(1)&gt;';

async function initPanelsWith(save: ReturnType<typeof createDefaultSave>, layer: FakeEl) {
  const panels = await import('../src/ui/Panels.ts');
  panels.initPanels({
    getGameState: () => save,
    setGameState: () => {},
    overlayLayer: layer as unknown as HTMLElement,
    saveGame: () => {},
    showToast: () => {},
    updateStatusBar: () => {},
    switchScene: () => {},
    stopDayTimer: () => {},
    guildEndDayBtn: new FakeEl('button') as unknown as HTMLElement,
    guildWishBanner: new FakeEl('div') as unknown as HTMLElement,
    clearCurrentSave: () => {},
    getActiveSlot: () => 1,
    activateSaveSlot: () => ({ ok: false, reason: 'unavailable' }),
    showNamePrompt: () => {},
    isActiveSave: () => true,
  });
  return panels;
}

async function testCatCardRoomSelectEscapesTheRoomId() {
  const dom = installCaptureDom();
  try {
    const save = createDefaultSave('Tester');
    save.rooms = [{ id: MARKUP_ROOM_ID, unlocked: true }];
    const layer = new FakeEl('div');
    const { showCatPanel } = await initPanelsWith(save, layer);
    showCatPanel();
    const html = layer.children[0]?.innerHTML ?? '';
    assert.ok(html.includes(`<option value="${MARKUP_ROOM_ID_ESCAPED}"`), html);
    assert.equal(html.includes('<img src=x'), false, html);
  } finally {
    dom.restore();
  }
}

async function waitFor<T>(get: () => T | undefined): Promise<T> {
  for (let i = 0; i < 200; i++) {
    const value = get();
    if (value !== undefined) return value;
    await sleep(10);
  }
  throw new Error('timed out waiting for the overlay');
}

async function testShopRoomPickerEscapesTheRoomId() {
  const dom = installCaptureDom();
  try {
    const save = createDefaultSave('Tester');
    save.rooms = [{ id: 'sleeping', unlocked: true }, { id: MARKUP_ROOM_ID, unlocked: true }];
    const layer = new FakeEl('div');
    const { showFurnitureShop } = await initPanelsWith(save, layer);
    showFurnitureShop();
    const shop = await waitFor(() => layer.children[0]);
    const lantern = shop.querySelectorAll('.shop-item:not(.disabled)').find((el) => el.getAttribute('data-item-id') === 'lantern');
    assert.ok(lantern, shop.innerHTML);
    lantern.listeners.click[0]();
    const html = layer.children[1]?.innerHTML ?? '';
    assert.ok(html.includes(`data-room="${MARKUP_ROOM_ID_ESCAPED}"`), html);
    assert.equal(html.includes('<img src=x'), false, html);
  } finally {
    dom.restore();
  }
}

async function testMovePickerHandsThePickedRoomToTheRoomScene() {
  const { showMoveFurniturePicker } = await import('../src/ui/overlays/MoveFurniturePicker.ts');
  const dom = installCaptureDom();
  try {
    const picked: string[] = [];
    showMoveFurniturePicker({
      furnitureId: 'straw_bed',
      rooms: [{ id: 'kitchen', unlocked: true }, { id: 'operations', unlocked: true }],
      onMove: (roomId) => picked.push(roomId),
      onClose: () => {},
    });
    const picker = dom.body.children[0];
    assert.ok(picker?.innerHTML.includes('<h2>Move Straw Bed</h2>'), picker?.innerHTML);
    const buttons = picker.querySelectorAll('.move-furn-btn');
    assert.deepEqual(buttons.map((b) => b.getAttribute('data-room')), ['kitchen', 'operations']);
    buttons[1].listeners.click[0]();
    assert.deepEqual(picked, ['operations']);
  } finally {
    dom.restore();
  }
}

async function testMovePickerEscapesTheRoomId() {
  const { showMoveFurniturePicker } = await import('../src/ui/overlays/MoveFurniturePicker.ts');
  const dom = installCaptureDom();
  try {
    const picked: string[] = [];
    showMoveFurniturePicker({
      furnitureId: 'straw_bed',
      rooms: [{ id: MARKUP_ROOM_ID, unlocked: true }],
      onMove: (roomId) => picked.push(roomId),
      onClose: () => {},
    });
    const picker = dom.body.children[0];
    assert.ok(picker?.innerHTML.includes(`data-room="${MARKUP_ROOM_ID_ESCAPED}"`), picker?.innerHTML);
    assert.equal(picker.innerHTML.includes('<img src=x'), false, picker.innerHTML);
    picker.querySelectorAll('.move-furn-btn')[0].listeners.click[0]();
    assert.deepEqual(picked, [MARKUP_ROOM_ID], 'the picked id reaches the room scene as text');
  } finally {
    dom.restore();
  }
}

async function testMovePickerEscapesTheFurnitureName() {
  const { showMoveFurniturePicker } = await import('../src/ui/overlays/MoveFurniturePicker.ts');
  const dom = installCaptureDom();
  try {
    showMoveFurniturePicker({
      furnitureId: '<img src=x onerror=alert(1)>',
      rooms: [{ id: 'kitchen', unlocked: true }],
      onMove: () => {},
      onClose: () => {},
    });
    const html = dom.body.children[0]?.innerHTML ?? '';
    assert.ok(html.includes('<h2>Move &lt;Img Src=X Onerror=Alert(1)&gt;</h2>'), html);
    assert.equal(/<img/i.test(html), false, html);
  } finally {
    dom.restore();
  }
}

function testSanitizerLimitsCatArrayLength() {
  const oneCat = { id: 'a', name: 'A', breed: 'wildcat', level: 1, xp: 0, mood: 'content', traits: [], stats: {}, isPlayer: false };
  const cats = Array.from({ length: 50 }, (_, i) => ({ ...oneCat, id: `cat_${i}` }));
  const raw = { ...createDefaultSave('Tester'), cats };
  const result = validateAndSanitizeSave(raw);
  assert.ok(result);
  assert.ok(result!.cats.length <= 20, `cat array should be capped at 20 (got ${result!.cats.length})`);
}

function testSaveBackupOnDelete() {
  localStorageMock.clear();
  const save = createDefaultSave('Backup-Test-Player');
  seedSaveSlot(localStorage, 2, save);
  // Verify the slot exists
  assert.ok(loadFromSlot(2), 'slot 2 should have a save');
  // Delete it — should create a backup
  deleteSlot(2);
  // Slot should be gone
  assert.equal(loadFromSlot(2), null, 'slot 2 should be empty after delete');
  // Backup should be findable
  const backup = getRecentBackup(2);
  assert.ok(backup, 'a recent backup should exist after delete');
  assert.equal(backup!.summary.name, 'Backup-Test-Player', 'backup summary should match deleted save');
}

function testSaveBackupRestore() {
  localStorageMock.clear();
  const save = createDefaultSave('Restore-Test-Player');
  save.day = 42;
  seedSaveSlot(localStorage, 3, save);
  deleteSlot(3);
  const backup = getRecentBackup(3);
  assert.ok(backup);
  const ok = restoreBackup(3, backup!.key);
  assert.equal(ok, true, 'restoreBackup should return true on success');
  const restored = loadFromSlot(3);
  assert.ok(restored, 'slot 3 should have a save again after restore');
  assert.equal(restored!.day, 42, 'restored save should preserve day');
  assert.equal(restored!.playerCatName, 'Restore-Test-Player');
}

function testPruneExpiredBackupsRemovesOldOnes() {
  localStorageMock.clear();
  // Manually plant a backup with an old timestamp (49 hours ago)
  const oldTs = Date.now() - 49 * 60 * 60 * 1000;
  const recentTs = Date.now() - 1 * 60 * 60 * 1000;
  const sampleSave = JSON.stringify(createDefaultSave('Prune-Test'));
  localStorage.setItem(`clowder_save_slot_1.bak.${oldTs}`, sampleSave);
  localStorage.setItem(`clowder_save_slot_1.bak.${recentTs}`, sampleSave);
  pruneExpiredBackups();
  assert.equal(localStorage.getItem(`clowder_save_slot_1.bak.${oldTs}`), null, 'old backup should be pruned');
  assert.ok(localStorage.getItem(`clowder_save_slot_1.bak.${recentTs}`), 'recent backup should remain');
}

// ──── Long Winter regression tests ────
//
// The Long Winter is the structural fall added per story-audit-council.md.
// These tests pin the trigger window, the chapter 5 gate, and the resolution
// timing so future refactors don't accidentally break the rags-to-riches arc.

function makeChapter4Save() {
  const save = createDefaultSave('Winter-Test');
  save.chapter = 4;
  save.totalJobsCompleted = 30;
  save.cats.push({ ...save.cats[0], id: 'cat_2', isPlayer: false, breed: 'tuxedo', name: 'Tux' });
  save.cats.push({ ...save.cats[0], id: 'cat_3', isPlayer: false, breed: 'maine_coon', name: 'Maine' });
  save.cats.push({ ...save.cats[0], id: 'cat_4', isPlayer: false, breed: 'siamese', name: 'Sia' });
  save.cats.push({ ...save.cats[0], id: 'cat_5', isPlayer: false, breed: 'bengal', name: 'Ben' });
  return save;
}

function testLongWinterFiresAfterChapter4Settles() {
  const save = makeChapter4Save();
  save.day = 20;
  // First check stamps the start day; winter shouldn't fire immediately.
  let started = checkLongWinterStart(save);
  assert.equal(started, false, 'first check should only stamp chapter4StartDay');
  assert.equal(save.flags.chapter4StartDay, 20);
  assert.equal(save.flags.longWinterStarted, undefined);
  // Same day repeat: still doesn't fire.
  started = checkLongWinterStart(save);
  assert.equal(started, false);
  // Advance 4 days — still below the 5-day threshold.
  save.day = 24;
  assert.equal(checkLongWinterStart(save), false, 'winter should not fire on day 24 (4 days after chapter 4)');
  // Day 25 = 5 days after chapter 4 start — winter triggers.
  save.day = 25;
  assert.equal(checkLongWinterStart(save), true, 'winter should fire on day 25 (5 days after chapter 4)');
  assert.equal(save.flags.longWinterStarted, true);
  assert.equal(save.flags.longWinterDayStarted, 25);
}

function testLongWinterBlocksChapter5Advance() {
  const save = makeChapter4Save();
  // Meet all chapter 5 numerics — bumped to 45 jobs in the post-v2.4.0
  // pacing slowdown so the player can't speedrun chapter 5 by day 30.
  save.totalJobsCompleted = 45;
  save.totalFishEarned = 500;
  save.cats.push({ ...save.cats[0], id: 'cat_6', isPlayer: false, breed: 'russian_blue', name: 'Blue' });
  save.flags.ratPlagueResolved = true;
  // Without the winter being resolved, advance must fail.
  save.flags.longWinterResolved = false;
  assert.equal(checkChapterAdvance(save), false, 'chapter 5 should be locked until the Long Winter resolves');
  // Once resolved, advance succeeds.
  save.flags.longWinterResolved = true;
  assert.equal(checkChapterAdvance(save), true, 'chapter 5 should unlock once the Long Winter resolves');
  assert.equal(save.chapter, 5);
}

function testLongWinterResolvesAfterFiveDays() {
  const save = makeChapter4Save();
  save.flags.longWinterStarted = true;
  save.flags.longWinterDayStarted = 30;
  // Day 4 of winter — too early to resolve.
  save.day = 34;
  assert.equal(checkLongWinterResolution(save), false, 'winter should not resolve before day 5');
  assert.equal(save.flags.longWinterResolved, undefined);
  // Day 5 of winter — resolves.
  save.day = 35;
  assert.equal(checkLongWinterResolution(save), true, 'winter should resolve on day 5');
  assert.equal(save.flags.longWinterResolved, true);
}

function testGetLongWinterDayReturnsZeroWhenNotActive() {
  const save = createDefaultSave('Winter-Test');
  // Not started — day 0.
  assert.equal(getLongWinterDay(save), 0);
  // Started but already resolved — day 0.
  save.flags.longWinterStarted = true;
  save.flags.longWinterResolved = true;
  assert.equal(getLongWinterDay(save), 0);
  // Active and counting.
  save.flags.longWinterResolved = false;
  save.flags.longWinterDayStarted = 30;
  save.day = 32;
  assert.equal(getLongWinterDay(save), 3, 'day 32 - day 30 + 1 = winter day 3');
}

// ──── Playtime tracker regression tests ────
//
// The tracker holds module-level state, so each test pauses the session
// at the end to leave the module in a clean state for the next test.

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function testFormatPlaytime() {
  assert.equal(formatPlaytime(0), '0m');
  assert.equal(formatPlaytime(45_000), '0m', 'sub-minute rounds down to 0m');
  assert.equal(formatPlaytime(60_000), '1m');
  assert.equal(formatPlaytime(120_000), '2m');
  assert.equal(formatPlaytime(59 * 60_000), '59m');
  assert.equal(formatPlaytime(60 * 60_000), '1h 0m');
  assert.equal(formatPlaytime(60 * 60_000 + 30 * 60_000), '1h 30m');
  assert.equal(formatPlaytime(2 * 60 * 60_000 + 10 * 60_000), '2h 10m');
  assert.equal(formatPlaytime(-1), '0m', 'negative input clamps to 0m');
  assert.equal(formatPlaytime(NaN), '0m', 'NaN clamps to 0m');
}

async function testPlaytimeStartAndPauseRoundtrip() {
  pausePlaytimeSession(); // ensure clean state
  assert.equal(isPlaytimeRunning(), false);
  startPlaytimeSession();
  assert.equal(isPlaytimeRunning(), true);
  await sleep(20);
  const elapsed = pausePlaytimeSession();
  assert.equal(isPlaytimeRunning(), false);
  assert.ok(elapsed >= 15, `paused session should report ~20ms elapsed, got ${elapsed}`);
  assert.ok(elapsed < 200, `paused session shouldn't report wildly more than 20ms, got ${elapsed}`);
}

async function testStartIsIdempotent() {
  pausePlaytimeSession();
  startPlaytimeSession();
  await sleep(10);
  startPlaytimeSession(); // should be a no-op, NOT reset the session start
  await sleep(10);
  const elapsed = pausePlaytimeSession();
  assert.ok(elapsed >= 18, `idempotent start should preserve original timer (~20ms), got ${elapsed}`);
}

async function testCommitSessionFoldsIntoSave() {
  pausePlaytimeSession();
  const save: { totalPlaytimeMs?: number } = { totalPlaytimeMs: 5_000 };
  startPlaytimeSession();
  await sleep(20);
  commitSessionToSave(save);
  assert.ok(
    save.totalPlaytimeMs! >= 5_015 && save.totalPlaytimeMs! < 5_500,
    `commit should add ~20ms to existing 5000ms total, got ${save.totalPlaytimeMs}`,
  );
  // After commit, session should still be running (restarted with delta=0)
  assert.equal(isPlaytimeRunning(), true);
  // A second immediate commit should add roughly 0 more
  const before = save.totalPlaytimeMs!;
  commitSessionToSave(save);
  const added = save.totalPlaytimeMs! - before;
  assert.ok(added >= 0 && added < 50, `second immediate commit should add ~0ms, got ${added}`);
  pausePlaytimeSession();
}

function testCommitOnPausedTrackerIsNoop() {
  pausePlaytimeSession();
  const save: { totalPlaytimeMs?: number } = { totalPlaytimeMs: 1_000 };
  commitSessionToSave(save);
  assert.equal(save.totalPlaytimeMs, 1_000, 'commit on paused tracker should not change the total');
}

function testCommitInitializesUndefinedTotal() {
  pausePlaytimeSession();
  const save: { totalPlaytimeMs?: number } = {};
  startPlaytimeSession();
  commitSessionToSave(save);
  assert.equal(typeof save.totalPlaytimeMs, 'number', 'commit should initialize undefined total to a number');
  assert.ok(save.totalPlaytimeMs! >= 0);
  pausePlaytimeSession();
}

function testLiveCheckpointPersistsOneSerializationWithPlaytime() {
  withSessionFlow(({ session, live }) => {
    seedSaveSlot(localStorage, 2, createDefaultSave('Juniper'));
    assert.equal(session.activateSaveSlot(2, { kind: 'continue' }).ok, true);
    const save = live()!;
    mock.timers.tick(1_500);
    const checkpointTime = Date.now();
    // Let time pass during serialization to distinguish one checkpoint from two.
    Object.defineProperty(save, 'fish', { get: () => { mock.timers.tick(10); return 42; } });
    session.saveGame(save);

    const slot = loadFromSlot(2);
    assert.equal(slot?.fish, 42);
    assert.equal(slot?.totalPlaytimeMs, 1_500);
    assert.equal(slot?.lastPlayedTimestamp, checkpointTime);
    assert.equal(getCurrentSessionMs(), 10);
    assert.equal(localStorage.getItem('clowder_save_slot_2'), localStorage.getItem('clowder_and_crest_save'));
  });
}

function testMigrationBackfillsTotalPlaytimeMs() {
  localStorageMock.clear();
  const v1Save = { ...createDefaultSave('Backfill-Test') };
  delete v1Save.totalPlaytimeMs;
  seedSaveSlot(localStorage, 2, v1Save);
  const loaded = loadFromSlot(2);
  assert.ok(loaded);
  assert.equal(loaded!.totalPlaytimeMs, 0, 'missing totalPlaytimeMs should backfill to 0');
}

function testMigrationStampsCurrentVersion() {
  const v1Save = { ...createDefaultSave('Version-Test'), version: 1 };
  delete (v1Save as any).dungeonHistory; // simulate v1 schema (no dungeonHistory)
  delete (v1Save as any).journal;
  localStorageMock.clear();
  seedSaveSlot(localStorage, 1, v1Save);
  const loaded = loadFromSlot(1);
  assert.ok(loaded);
  assert.equal(loaded!.version, 2, 'loaded save should be stamped with current version');
  assert.ok(Array.isArray(loaded!.journal), 'missing journal should be backfilled to []');
  assert.ok(loaded!.dungeonHistory, 'missing dungeonHistory should be backfilled');
}

const { getApproaches, destination } = await import('../src/systems/Approaches.ts');
const { getCurrentFestival, updateCombo, getComboMultiplier } = await import('../src/systems/GameSystems.ts');
const { dailyOffers, workday, openOffers, readyCats, commission, resolveJobAttempt, fitBonus, settleRivalDay } =
  await import('../src/systems/Workday.ts');

function testWorkdayDrawsAndCalendar() {
  const opening = ['hunt', 'courier_run', 'sokoban', 'chase'];
  const save = createDefaultSave('Mallow');
  for (let day = 1; day <= 4; day++) {
    save.day = day;
    const offers = dailyOffers(save);
    assert.deepEqual(new Set(offers.flatMap(job => getApproaches(job, 1))), new Set(opening));
    assert.equal(commission(save)?.game, opening[day - 1]);
  }
  for (let chapter = 1; chapter <= 7; chapter++) {
    save.chapter = chapter;
    for (let day = 1; day <= 49; day++) {
      save.day = day;
      const jobs = dailyOffers(save);
      const request = commission(save);
      const festival = getCurrentFestival(day, save);
      assert.equal(!!festival, day % 7 === 6);
      if (day % 7 === 0) {
        assert.deepEqual(jobs, []);
        assert.equal(request, undefined);
        continue;
      }
      assert.equal(new Set(jobs.map(job => job.id)).size, jobs.length);
      assert.ok(request && jobs.some(job => job.id === request.job.id));
      assert.ok(getApproaches(request.job, chapter).includes(request.game));
      if (festival && festival.category !== 'all') assert.equal(request.job.category, festival.category);
      for (const job of jobs) {
        const options = getApproaches(job, chapter);
        assert.ok(options.length >= 2 && options.length === new Set(options).size);
        assert.ok(['Tavern', 'Docks', 'Mill', 'Cathedral', 'Castle', 'Market'].includes(destination(job)));
      }
    }
  }
  save.day = 6;
  save.flags.ratPlagueStarted = true;
  assert.equal(getCurrentFestival(6, save), null);
  save.day = 7;
  assert.ok(dailyOffers(save).length > 0);
  save.flags.ratPlagueResolved = true;
  save.flags.longWinterStarted = true;
  save.day = 8;
  assert.equal(commission(save), undefined);
  assert.deepEqual(openOffers(save), []);
}

function testFreeRetriesUntilFirstWin() {
  const save = createDefaultSave('Clover');
  const cat = save.cats[0];
  const { job, game } = commission(save)!;
  const ids = { jobId: job.id, catId: cat.id };
  const original = structuredClone(save);
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = resolveJobAttempt(save, { ...ids, kind: 'quit' });
    assert.equal(result.kind, 'retry');
    assert.deepEqual(result.job, job);
    assert.equal(result.cat, cat);
    assert.deepEqual(save, original);
  }
  const win = { ...ids, kind: 'win', approach: game, stars: 2 } as const;
  const result = resolveJobAttempt(save, win);
  assert.equal(result.kind, 'won');
  assert.ok(result.sealed && result.encore && !result.feast);
  assert.equal(save.totalJobsCompleted, 1);
  assert.deepEqual(save.completedJobs, [job.id]);
  assert.deepEqual(readyCats(save), [cat]);
  assert.deepEqual(commission(save), { job, game });
  const afterWin = structuredClone(save);
  assert.equal(resolveJobAttempt(save, win).kind, 'ignored');
  assert.equal(resolveJobAttempt(save, { ...ids, kind: 'quit' }).kind, 'ignored');
  assert.deepEqual(save, afterWin);

  const next = openOffers(save)[0];
  save.fish = 1;
  const quit = { kind: 'quit', jobId: next.id, catId: cat.id } as const;
  const failure = resolveJobAttempt(save, quit);
  assert.equal(failure.kind, 'failed');
  assert.equal(failure.fishLost, 1);
  assert.equal(save.fish, 0);
  assert.equal(cat.mood, 'tired');
  assert.deepEqual(readyCats(save), []);
  assert.deepEqual(workday(save).failed, [next.id]);
  assert.deepEqual(commission(save), { job, game });
  assert.equal(save.totalJobsCompleted, 1);
  assert.deepEqual(save.completedJobs, [job.id]);
}

function testQuitCostsOnRestoredPremiumOffers() {
  const guild = createDefaultSave('Ivy');
  guild.chapter = 6;
  guild.totalJobsCompleted = 1;
  guild.fish = 50;
  const job = dailyOffers(guild).find(offer => offer.category === 'shadow')!;
  const base = jobBoardModule.getJob(job.id)!.baseReward;
  assert.equal(job.baseReward, Math.floor(base * 1.5));
  const penalty = Math.floor(job.baseReward * 0.3);
  for (const [before, after] of [
    ['happy', 'content'], ['content', 'tired'], ['tired', 'unhappy'], ['unhappy', 'unhappy'],
  ] as const) {
    const save = validateAndSanitizeSave(guild)!;
    const cat = save.cats[0];
    cat.mood = before;
    const result = resolveJobAttempt(save, { kind: 'quit', jobId: job.id, catId: cat.id });
    assert.equal(result.kind, 'failed');
    assert.equal(result.fishLost, penalty);
    assert.equal(save.fish, 50 - penalty);
    assert.equal(cat.mood, after);
    assert.deepEqual(result.job, job);
    assert.equal(result.cat, cat);
    assert.deepEqual(readyCats(save), []);
    assert.ok(!openOffers(save).some(offer => offer.id === job.id));
  }
}

function testIneligibleJobAttempts() {
  const save = createDefaultSave('Birch');
  const { job, game } = commission(save)!;
  const cat = save.cats[0];
  const win = { kind: 'win', jobId: job.id, catId: cat.id, approach: game, stars: 3 } as const;
  const quit = { kind: 'quit', jobId: job.id, catId: cat.id } as const;
  const original = structuredClone(save);
  assert.equal(resolveJobAttempt(save, { kind: 'quit' }).kind, 'ignored');
  assert.equal(resolveJobAttempt(save, { ...win, approach: undefined }).kind, 'ignored');
  for (const attempt of [win, quit]) {
    assert.equal(resolveJobAttempt(save, { ...attempt, jobId: 'missing' }).kind, 'ignored');
    assert.equal(resolveJobAttempt(save, { ...attempt, catId: 'missing' }).kind, 'ignored');
  }
  assert.deepEqual(save, original);

  save.stationedCats.push({ catId: cat.id, jobId: openOffers(save).find(j => j.id !== job.id)!.id, dayStarted: save.day });
  const stationed = structuredClone(save);
  assert.equal(resolveJobAttempt(save, win).kind, 'ignored');
  assert.equal(resolveJobAttempt(save, quit).kind, 'ignored');
  assert.deepEqual(save, stationed);
}

function testCommissionWhenPlagueResolves() {
  const save = createDefaultSave('Clover');
  save.day = 6;
  save.chapter = 3;
  save.totalJobsCompleted = 14;
  save.flags = { ratPlagueStarted: true, prePlaguePestJobs: 10 };
  save.workday = {
    day: 6,
    offers: ['mill_mousing', 'shadow_eavesdrop', 'market_letter', 'estate_nightwatch'],
    premium: ['shadow_eavesdrop'],
    contested: [], won: [], failed: [], worked: [],
  };
  const first = commission(save)!;
  const result = resolveJobAttempt(save, {
    kind: 'win', jobId: first.job.id, catId: save.cats[0].id,
    approach: first.game, stars: 2,
  });
  assert.equal(result.kind, 'won');
  assert.equal(result.encore, true);
  assert.equal(progressionModule.checkRatPlagueResolution(save), true);
  assert.deepEqual(commission(save), first);
  assert.deepEqual(commission(validateAndSanitizeSave(save)!), first);
}

function testEarnedSealsAndReload() {
  const save = createDefaultSave('Willow');
  const cat = save.cats[0];
  function win(jobId: string, approach: Approach, stars: number) {
    const result = resolveJobAttempt(save, { kind: 'win', jobId, catId: cat.id, approach, stars });
    assert.equal(result.kind, 'won');
    return result;
  }
  const first = commission(save)!;
  updateCombo(cat, 'pest_control', 1);
  updateCombo(cat, 'courier', 1);
  assert.equal(getComboMultiplier(validateAndSanitizeSave(save)!.cats[0], 'pest_control', 2), 1.05);
  assert.equal(getComboMultiplier(createDefaultSave('Other').cats[0], 'pest_control', 2), 1);
  assert.ok(win(first.job.id, first.game, 2).encore);
  assert.deepEqual(readyCats(save), [cat]);
  assert.deepEqual(commission(save), first);
  const other = openOffers(save)[0];
  assert.ok(!win(other.id, getApproaches(other, 1)[0], 3).encore);
  assert.equal(save.flags.guildSeals, 1);
  assert.equal(readyCats(save).length, 0);
  const last = openOffers(save)[0];
  const quit = { kind: 'quit', jobId: last.id, catId: cat.id } as const;
  const worked = structuredClone(save);
  assert.equal(resolveJobAttempt(save, quit).kind, 'ignored');
  assert.equal(resolveJobAttempt(save, { ...quit, kind: 'win', approach: getApproaches(last, 1)[0], stars: 3 }).kind, 'ignored');
  assert.deepEqual(save, worked);

  const helper = { ...createDefaultSave('Moss').cats[0], id: 'moss', isPlayer: false };
  save.cats.push(helper);
  const loss = resolveJobAttempt(save, { ...quit, catId: helper.id });
  assert.equal(loss.kind, 'failed');
  assert.equal(save.fish, 15 - Math.floor(last.baseReward * 0.3));
  assert.equal(helper.mood, 'tired');
  assert.deepEqual(openOffers(save), []);
  assert.deepEqual(readyCats(save), []);
  assert.deepEqual(commission(save), first);
  assert.equal(saveModule.writeLiveCheckpoint(1, save), true);
  const restored = loadFromSlot(1)!;
  assert.deepEqual(restored.workday, save.workday);
  assert.equal(restored.fish, save.fish);
  assert.deepEqual(restored.cats.map(c => c.mood), ['content', 'tired']);
  assert.equal(restored.totalJobsCompleted, 2);
  assert.deepEqual(restored.completedJobs, [first.job.id, other.id]);
  assert.deepEqual(commission(restored), first);
  assert.deepEqual(openOffers(restored), []);
  assert.deepEqual(readyCats(restored), []);
  assert.equal(validateAndSanitizeSave({ ...restored, day: 2 })!.workday, undefined);
  const spare = { ...helper, id: 'fern', name: 'Fern' };
  restored.cats.push(spare);
  const afterReload = structuredClone(restored);
  assert.equal(resolveJobAttempt(restored, { ...quit, catId: spare.id }).kind, 'ignored');
  assert.deepEqual(restored, afterReload);

  save.day++;
  const second = commission(save)!;
  assert.deepEqual(readyCats(save), [cat, helper]);
  const single = win(second.job.id, second.game, 1);
  assert.ok(single.sealed && !single.encore && !single.feast);
  assert.deepEqual(readyCats(save), [helper]);
  save.day++;
  const third = commission(save)!;
  const alternate = getApproaches(third.job, 1).find(option => option !== third.game)!;
  const ordinary = win(third.job.id, alternate, 3);
  assert.ok(!ordinary.sealed && !ordinary.encore);
  assert.deepEqual(readyCats(save), [helper]);
  assert.equal(save.flags.guildSeals, 2);
  save.day++;
  const fourth = commission(save)!;
  assert.ok(win(fourth.job.id, fourth.game, 3).feast);
  assert.equal(save.totalJobsCompleted, 5);
  assert.deepEqual(save.completedJobs, [...new Set([first.job.id, other.id, second.job.id, third.job.id, fourth.job.id])]);
  assert.equal(save.flags.guildSeals, 0);
  assert.equal(validateAndSanitizeSave(save)!.flags.feastTonight, true);

  cat.traits = [];
  cat.mood = 'content';
  for (const stat of first.job.keyStats) cat.stats[stat] = 10;
  assert.equal(fitBonus(first.job, cat), 3);
  for (const stat of first.job.keyStats) cat.stats[stat] = 1;
  assert.equal(fitBonus(first.job, cat), 0);
  localStorageMock.clear();
}

function testSavedPremiumAndRivalContracts() {
  const save = createDefaultSave('Mica');
  save.chapter = 6;
  save.cats = Array.from({ length: 5 }, (_, i) => ({ ...save.cats[0], id: 'cat_' + i }));
  save.totalJobsCompleted = 100;
  save.totalFishEarned = 1000;
  const today = workday(save);
  assert.equal(today.premium.length, 1);
  assert.equal(today.contested.length, 2);
  assert.ok(!today.contested.includes(today.premium[0]));
  assert.deepEqual(dailyOffers(validateAndSanitizeSave(save)!), dailyOffers(save));
  assert.equal(checkChapterAdvance(save), false);
  const lost = structuredClone(save);
  assert.deepEqual(settleRivalDay(lost), { lost: 2, influence: 2 });
  assert.ok(!lost.flags.rivalDefeated);
  for (const jobId of today.contested) {
    const job = openOffers(save).find(offer => offer.id === jobId)!;
    const result = resolveJobAttempt(save, {
      kind: 'win', jobId, catId: readyCats(save)[0].id, approach: getApproaches(job, save.chapter)[0], stars: 2,
    });
    assert.equal(result.kind, 'won');
    assert.equal(result.job.contested, true);
  }
  assert.deepEqual(settleRivalDay(save), { lost: 0, influence: 0 });
  assert.equal(checkChapterAdvance(save), true);
  assert.equal(save.chapter, 7);

  const plague = createDefaultSave('Pip');
  plague.flags = { ratPlagueStarted: true, prePlaguePestJobs: 12, plaguePestDone: 1, plagueStationed: 2 };
  plague.totalJobsCompleted = 14;
  assert.equal(progressionModule.getPlagueProgress(plague), 4);
  assert.equal(progressionModule.checkRatPlagueResolution(plague), false);
  plague.totalJobsCompleted++;
  assert.equal(progressionModule.checkRatPlagueResolution(plague), true);
}

testWorkdayDrawsAndCalendar();
testFreeRetriesUntilFirstWin();
testQuitCostsOnRestoredPremiumOffers();
testIneligibleJobAttempts();
testEarnedSealsAndReload();
testCommissionWhenPlagueResolves();
testSavedPremiumAndRivalContracts();

testSaveMigrationNormalizesTraits();
testTraitScoringUsesNormalizedIds();
testContestedJobsDoNotLeakIntoStaticJobDefs();
testChapterAdvanceStillRespectsSpecialFlags();
testSanitizerClampsLongNames();
testSanitizerStripsControlCharacters();
testSanitizerKeepsHtmlEntitiesAsLiteralText();
testEscEncodesApostrophesWithTheOtherHtmlCharacters();
testSanitizerReplacesCatBreedSpecializationAndIdThatDoNotFit();
testSanitizerKeepsOnlyTheThreeKnownRooms();
testSanitizerRejectsInvalidStructure();
testSanitizerClampsDangerousNumericFields();
testSanitizerLimitsCatArrayLength();
testSaveBackupOnDelete();
testSaveBackupRestore();
testPruneExpiredBackupsRemovesOldOnes();
testMigrationStampsCurrentVersion();
testLongWinterFiresAfterChapter4Settles();
testLongWinterBlocksChapter5Advance();
testLongWinterResolvesAfterFiveDays();
testGetLongWinterDayReturnsZeroWhenNotActive();
testFormatPlaytime();
await testPlaytimeStartAndPauseRoundtrip();
await testStartIsIdempotent();
await testCommitSessionFoldsIntoSave();
testCommitOnPausedTrackerIsNoop();
testCommitInitializesUndefinedTotal();
testLiveCheckpointPersistsOneSerializationWithPlaytime();
testMigrationBackfillsTotalPlaytimeMs();
await testDayEndScreenEscapesCatTextIncludingApostrophes();
await testCatCardAndPortraitEscapeCatTextIncludingApostrophes();
await testSanitizerReplacesNonNumericCatStats();
await testResultOverlayEscapesCatName();
await testTextSinksShowApostrophesInsteadOfEntities();
await testMovePickerHandsThePickedRoomToTheRoomScene();
await testCatCardRoomSelectEscapesTheRoomId();
await testShopRoomPickerEscapesTheRoomId();
await testMovePickerEscapesTheRoomId();
await testMovePickerEscapesTheFurnitureName();
testContinueActivatesTheSelectedSlotBeforeStartup();
testRefusedLiveCheckpointPreservesBothCopiesAndWarnsOnce();
testLiveCheckpointSkipsStaleGuildsAndTitlePractice();
testInstallFailureKeepsTheCurrentGuildAndPlaytime();
testMirrorFailureDoesNotReportANumberedInstallFailure();
testAsyncActivationCannotReplaceASupersedingGuild();
testNativeRecoveryAndShowcaseInstallTheIntendedCheckpoint();

console.log('Logic regression tests passed.');
