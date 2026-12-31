import type { SaveData } from '../systems/SaveManager';
import allItems from '../data/furniture.json';
import { BREED_COLORS, BREED_NAMES, STAT_NAMES, ALL_BREED_IDS, SPECIALIZATION_IDS, type SpecializationId } from '../utils/constants';
import { esc } from '../utils/helpers';
import { getJob } from '../systems/JobBoard';
import { getBondPairs, getBondRank } from '../systems/BondSystem';
import { getChapterName, getNextChapterHint } from '../systems/ProgressionManager';
import { getReputationLabel, getReputationBonuses } from '../systems/ReputationSystem';
import { miniatureOn, setMiniature } from '../world3d/preference';
import { toggleMute, isMuted, setBgmVolume, getBgmVolume } from '../systems/MusicManager';
import { toggleSfxMute, isSfxMuted, setSfxVolume, getSfxVolume } from '../systems/SfxManager';
import { validateAndSanitizeSave } from '../systems/SaveManager';
import type { SessionFlowApi } from '../systems/SessionFlow';
import { spendFish } from '../systems/Economy';
import { playSfx } from '../systems/SfxManager';
import { eventBus } from '../utils/events';
import { getTraitLabel } from '../systems/CatManager';
import { pausePlaytimeSession, getCurrentSessionMs, formatPlaytime } from '../systems/PlaytimeTracker';
import { isNative, exportSaveToFilesystem } from '../systems/NativeFeatures';
import { addBondPoints } from '../systems/BondSystem';
import { getDailyWish } from '../systems/GameSystems';
import { showDayOfRestPanel, hasAnyDayOfRestUnlock } from './DayOfRestPanel';
import { showRelationalJournalPanel, hasAnyRelationalJournalEntries } from './RelationalJournal';
import { isRestDay } from '../systems/ProgressionManager';
import { showCloudPanel } from './CloudPanel';

const SPECIALIZATION_CATEGORIES: Record<SpecializationId, { name: string; desc: string; icon: string }> = {
  pest_control: { name: 'Ratcatcher', desc: '+20% pest control, -5% others', icon: '\uD83D\uDC00' },
  courier: { name: 'Courier', desc: '+20% courier jobs, -5% others', icon: '\uD83D\uDCE8' },
  guard: { name: 'Sentinel', desc: '+20% guard duty, -5% others', icon: '\uD83D\uDEE1\uFE0F' },
  sacred: { name: 'Acolyte', desc: '+20% sacred rites, -5% others', icon: '\u271D\uFE0F' },
  detection: { name: 'Sleuth', desc: '+20% detection, -5% others', icon: '\uD83D\uDD0D' },
  shadow: { name: 'Shadow', desc: '+20% shadow ops, -5% others', icon: '\uD83C\uDF19' },
};

/** Dependencies injected from main.ts that can't be imported directly */
export interface PanelDeps {
  getGameState: () => SaveData | null;
  setGameState: (s: SaveData | null) => void;
  overlayLayer: HTMLElement;
  saveGame: (data: SaveData) => void;
  showToast: (msg: string) => void;
  updateStatusBar: () => void;
  switchScene: (target: string, data?: object) => void;
  stopDayTimer: () => void;
  guildEndDayBtn: HTMLElement;
  guildWishBanner: HTMLElement;
  clearCurrentSave: () => void;
  getActiveSlot: SessionFlowApi['getActiveSlot'];
  activateSaveSlot: SessionFlowApi['activateSaveSlot'];
  showNamePrompt: SessionFlowApi['showNamePrompt'];
  isActiveSave: SessionFlowApi['isActiveSave'];
}

let deps: PanelDeps;

export function initPanels(d: PanelDeps): void {
  deps = d;
}

// ──── Cat Panel ────

export function showCatPanel(focusCat?: string): void {
  const gameState = deps.getGameState();
  if (!gameState) return;

  // Remove existing panels
  deps.overlayLayer.querySelectorAll('.menu-overlay, .assign-overlay').forEach((el) => el.remove());

  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.style.display = 'block';

  let html = `<button class="panel-close" id="cats-close">&times;</button><h2>Your Cats</h2>`;

  // Compute the daily wish once so each cat card can show its
  // own wish line. Per user feedback (2026-04-08): "show wishes in
  // the cat view under the cat with the wish."
  const dailyWish = getDailyWish(gameState.day, gameState.cats, gameState.furniture.map((f) => f.furnitureId));
  const wishCatId = dailyWish && !gameState.flags[`wish_day_${gameState.day}`] ? dailyWish.catId : null;

  gameState.cats.forEach((cat) => {
    const color = BREED_COLORS[cat.breed] ?? '#8b7355';
    const breedName = BREED_NAMES[cat.breed] ?? cat.breed;
    const stationed = gameState!.stationedCats.find((s) => s.catId === cat.id);
    const stationedJob = stationed ? getJob(stationed.jobId) : undefined;

    const spriteExists = (ALL_BREED_IDS as readonly string[]).includes(cat.breed);
    const catId = esc(cat.id);
    const spec = cat.specialization && (SPECIALIZATION_IDS as readonly string[]).includes(cat.specialization)
      ? SPECIALIZATION_CATEGORIES[cat.specialization as SpecializationId]
      : undefined;
    const specHtml = cat.specialization
      ? ` | ${spec?.icon ?? ''} ${esc(spec?.name ?? cat.specialization)}`
      : '';
    // Wrap the avatar in a tappable button so the player can pull up
    // the high-res neutral portrait. Per user feedback (2026-04-08):
    // "in the cat menu, if a player clicks a cat, show the neutral
    // portrait of that cat."
    const avatarInner = spriteExists
      ? `<img src="assets/sprites/${cat.breed}/south.png" style="width:40px;height:40px;image-rendering:pixelated;border-radius:50%;background:${color};display:block" />`
      : `<div class="cat-avatar" style="background:${color}"></div>`;
    const avatarHtml = `<button class="cat-portrait-btn" data-cat-id="${catId}" title="View portrait" style="background:none;border:none;padding:0;cursor:pointer">${avatarInner}</button>`;

    // Per playtest (2026-04-18): "touching anywhere on a cat's card,
    // except the room assignment, brings up that cat's portrait."
    html += `<div class="cat-card" data-cat-id="${catId}" style="cursor:pointer">
      <div class="cat-card-header">
        ${avatarHtml}
        <div style="flex:1">
          <div class="cat-card-name">${esc(cat.name)}${cat.isPlayer ? ' (You)' : ''} <button class="rename-btn" data-cat-id="${catId}">Rename</button></div>
          <div class="cat-card-breed">${esc(breedName)} | Lv.${cat.level}${specHtml} | ${esc(cat.mood)}</div>
        </div>
      </div>
      ${stationedJob ? `<div class="stationed-badge">Stationed: ${stationedJob.name} (since day ${stationed!.dayStarted})<button class="recall-btn" data-cat-id="${catId}">Recall</button></div>` : ''}
      ${wishCatId === cat.id && dailyWish ? `<div style="margin:6px 0;padding:6px 10px;background:rgba(221,160,85,0.12);border-left:3px solid #dda055;border-radius:3px;font-size:11px;color:#dda055">\u{1F4AD} Wish: <span style="color:#c4956a;font-style:italic">&quot;${esc(dailyWish.wish)}&quot;</span></div>` : ''}
      <div style="font-size:11px;margin-bottom:4px">
        <label style="color:#6b5b3e">Room: </label>
        <select class="room-select" data-cat-id="${catId}" style="background:#2a2520;color:#c4956a;border:1px solid #3a3530;padding:2px 4px;font-size:11px;font-family:Georgia,serif">
          ${gameState!.rooms.filter(r => r.unlocked).map(r => {
            const roomLabel = r.id === 'sleeping' ? 'Sleeping Quarters' : r.id === 'kitchen' ? 'Kitchen' : 'Operations';
            return `<option value="${esc(r.id)}" ${cat.assignedRoom === r.id ? 'selected' : ''}>${roomLabel}</option>`;
          }).join('')}
        </select>
      </div>
      <div style="font-size:12px;color:#8b7355;margin-bottom:4px">${cat.traits.map((rawTrait: string) => {
        const t = getTraitLabel(rawTrait);
        const effects: Record<string, string> = {
          Brave: '+10% hard jobs', Lazy: '-8% all jobs', Curious: '+8% courier',
          Pious: '+5% pest control', 'Night Owl': '+5% all', Skittish: '-10% hard jobs',
          Loyal: '+3% all', Mischievous: 'random ±', Grumpy: '', Playful: '',
        };
        const eff = effects[t];
        return eff ? `<span title="${eff}" style="cursor:help;border-bottom:1px dotted #6b5b3e">${esc(t)}</span>` : esc(t);
      }).join(', ')}</div>
      <div class="cat-stats">
        ${STAT_NAMES.map((s) => {
          const value = cat.stats[s];
          const shown = typeof value === 'number' && Number.isFinite(value) ? String(Math.trunc(value)) : '';
          return `<div class="cat-stat"><span>${s}</span><span class="cat-stat-value">${shown}</span></div>`;
        }).join('')}
      </div>
    </div>`;
  });

  // Show bonds
  html += `<h3>Bonds</h3>`;
  html += `<div style="font-size:10px;color:#555;margin-bottom:8px;padding:0 12px">Cats who work together build bonds. Higher bonds unlock conversations and stat bonuses.</div>`;
  const thresholds = { acquaintance: 10, companion: 25, bonded: 50 };
  for (const [a, b] of getBondPairs()) {
    const catA = gameState.cats.find((c) => c.breed === a);
    const catB = gameState.cats.find((c) => c.breed === b);
    if (!catA || !catB) continue;

    const bond = gameState.bonds.find((bd) => {
      const k = [bd.catA, bd.catB].sort().join('_');
      return k === [a, b].sort().join('_');
    });
    const points = bond?.points ?? 0;
    const rank = getBondRank(points);
    const rankColors: Record<string, string> = { stranger: '#555', acquaintance: '#8a8a4a', companion: '#6b8ea6', bonded: '#c4956a' };
    const nextThreshold = rank === 'stranger' ? 10 : rank === 'acquaintance' ? 25 : rank === 'companion' ? 50 : null;
    const progressText = nextThreshold ? ` — ${nextThreshold - points} pts to next rank` : ' — Max bond!';

    html += `<div class="cat-card" style="padding:8px 12px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:13px">${esc(catA.name)} & ${esc(catB.name)}</span>
        <span style="font-size:12px;color:${rankColors[rank] ?? '#8b7355'}">${rank}</span>
      </div>
      <div style="font-size:10px;color:#6b5b3e">${points} pts${progressText}</div>
    </div>`;
  }

  panel.innerHTML = html;
  deps.overlayLayer.appendChild(panel);

  if (focusCat) {
    const card = Array.from(panel.querySelectorAll<HTMLElement>('.cat-card')).find(c => c.dataset.catId === focusCat);
    if (card) {
      card.tabIndex = -1;
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: 'center' });
      card.classList.add('selected-cat');
    }
  }

  document.getElementById('cats-close')!.addEventListener('click', () => panel.remove());

  panel.querySelectorAll('.rename-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const catId = btn.getAttribute('data-cat-id')!;
      const cat = gameState!.cats.find((c) => c.id === catId);
      if (!cat) return;
      panel.remove();
      showRenamePrompt(cat);
    });
  });

  // Per playtest (2026-04-18): "touching anywhere on a cat's card
  // brings up that cat's portrait." Both the portrait button AND the
  // whole card trigger the popup. Sub-elements (rename, recall, room
  // select) use stopPropagation so they don't also trigger the card.
  panel.querySelectorAll('.cat-card').forEach((card) => {
    card.addEventListener('click', () => {
      const catId = card.getAttribute('data-cat-id')!;
      const cat = gameState!.cats.find((c) => c.id === catId);
      if (!cat) return;
      showCatPortraitPopup(cat);
    });
  });
  panel.querySelectorAll('.cat-portrait-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  });

  panel.querySelectorAll('.recall-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const catId = btn.getAttribute('data-cat-id')!;
      const cat = gameState!.cats.find((c) => c.id === catId);
      gameState!.stationedCats = gameState!.stationedCats.filter((s) => s.catId !== catId);
      deps.saveGame(gameState!);
      deps.showToast(`${cat?.name ?? 'Cat'} recalled from duty`);
      panel.remove();
      showCatPanel();
    });
  });

  panel.querySelectorAll('.room-select').forEach((sel) => {
    sel.addEventListener('change', () => {
      const catId = sel.getAttribute('data-cat-id')!;
      const cat = gameState!.cats.find((c) => c.id === catId);
      if (cat) {
        const oldRoom = cat.assignedRoom ?? 'sleeping';
        const newRoom = (sel as HTMLSelectElement).value;
        cat.assignedRoom = newRoom;
        let toastMessage = `${cat.name} moved to ${newRoom === 'sleeping' ? 'Sleeping Quarters' : newRoom === 'kitchen' ? 'Kitchen' : 'Operations'}`;

        const wish = getDailyWish(gameState!.day, gameState!.cats, gameState!.furniture.map((f) => f.furnitureId));
        if (
          wish &&
          !gameState!.flags[`wish_day_${gameState!.day}`] &&
          wish.wish === 'wants to explore a room' &&
          wish.catId === cat.id &&
          newRoom !== oldRoom
        ) {
          gameState!.flags[`wish_day_${gameState!.day}`] = true;
          if (wish.reward.includes('mood')) cat.mood = 'happy';
          if (wish.reward.includes('bond')) {
            for (const other of gameState!.cats) {
              if (other.id !== cat.id) addBondPoints(gameState!, cat.breed, other.breed, 2);
            }
          }
          toastMessage = `${cat.name} explored a new room! ${wish.reward}`;
        }

        deps.saveGame(gameState!);
        deps.showToast(toastMessage);
      }
    });
  });
}

// ──── Cat Portrait Popup ────
//
// Per user feedback (2026-04-08): "in the cat menu, if a player
// clicks a cat, show the neutral portrait of that cat." Tapping a
// cat's avatar in the cats panel pops up the high-res illustrated
// portrait (the same asset used by the dialogue scenes) over a dim
// backdrop. The wildcat picks the female variant when the player
// chose she/her at character creation, mirroring the dispatch logic
// in Conversations.portraitSrc.

function showCatPortraitPopup(cat: SaveData['cats'][number]): void {
  const gameState = deps.getGameState();
  // Only a known breed goes into the image path. Anything else is the
  // wildcat portrait, so a tampered breed cannot break the markup.
  const knownBreed = (ALL_BREED_IDS as readonly string[]).includes(cat.breed);
  let portraitFile = 'wildcat_neutral.png';
  if (knownBreed) {
    portraitFile = cat.breed === 'wildcat' && gameState?.playerCatGender === 'female'
      ? 'wildcat_female_neutral.png'
      : `${cat.breed}_neutral.png`;
  }
  const fallbackBreed = knownBreed ? cat.breed : 'wildcat';
  const breedName = BREED_NAMES[cat.breed] ?? cat.breed;

  const overlay = document.createElement('div');
  overlay.className = 'cat-portrait-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(10,9,8,0.85);z-index:9998;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;padding:20px';

  overlay.innerHTML = `
    <div style="position:relative;max-width:320px;background:#1a1612;border:2px solid #6b5b3e;border-radius:8px;padding:14px;display:flex;flex-direction:column;align-items:center">
      <button id="cat-portrait-close" style="position:absolute;top:6px;right:8px;background:none;border:none;color:#8b7355;font-size:20px;line-height:1;cursor:pointer;font-family:Georgia,serif">&times;</button>
      <img id="cat-portrait-img" src="assets/sprites/portraits/${esc(portraitFile)}" alt="" style="width:100%;max-width:280px;height:auto;border-radius:4px;display:block" />
      <div style="margin-top:10px;color:#c4956a;font-family:Georgia,serif;font-size:18px;text-align:center">${esc(cat.name)}</div>
      <div style="color:#8b7355;font-family:Georgia,serif;font-size:12px;text-align:center">${esc(breedName)} \u2022 Lv.${cat.level} \u2022 ${esc(cat.mood)}</div>
    </div>
  `;
  const portraitImg = overlay.querySelector('#cat-portrait-img') as HTMLImageElement | null;
  if (portraitImg) {
    portraitImg.addEventListener('error', () => {
      portraitImg.onerror = null;
      portraitImg.src = `assets/sprites/${fallbackBreed}/south.png`;
      portraitImg.style.imageRendering = 'pixelated';
      portraitImg.style.width = '160px';
      portraitImg.style.height = '160px';
    });
  }
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', close);
  document.getElementById('cat-portrait-close')?.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
  });
}

// ──── Rename Prompt ────

export function showRenamePrompt(cat: SaveData['cats'][number]): void {
  const gameState = deps.getGameState();
  // Clear any stale name prompts first — prevents stacked prompts where
  // document.getElementById returns the older element and new button clicks
  // silently do nothing.
  document.querySelectorAll('.name-prompt-overlay').forEach((el) => el.remove());

  const prompt = document.createElement('div');
  prompt.className = 'name-prompt-overlay';
  const color = BREED_COLORS[cat.breed] ?? '#8b7355';
  const breedName = BREED_NAMES[cat.breed] ?? cat.breed;
  prompt.innerHTML = `
    <div style="width:60px;height:60px;border-radius:50%;background:${color};border:2px solid #6b5b3e;margin-bottom:16px"></div>
    <h2>Rename ${esc(cat.name)}</h2>
    <p>${breedName} | Lv.${cat.level}</p>
    <input type="text" class="rename-input" placeholder="${esc(cat.name)}" maxlength="20" autocomplete="off" value="${esc(cat.name)}" />
    <button class="rename-submit">Rename</button>
  `;
  deps.overlayLayer.appendChild(prompt);

  // Scope lookups to the new prompt to avoid grabbing any stale DOM node.
  const input = prompt.querySelector<HTMLInputElement>('.rename-input')!;
  const submit = prompt.querySelector<HTMLButtonElement>('.rename-submit')!;
  input.focus();
  input.select();

  const doRename = () => {
    const newName = input.value.trim();
    if (newName && newName !== cat.name) {
      const oldName = cat.name;
      cat.name = newName;
      if (cat.isPlayer) gameState!.playerCatName = newName;
      deps.saveGame(gameState!);
      deps.showToast(`${oldName} is now ${newName}`);
    }
    prompt.remove();
    showCatPanel();
  };

  submit.addEventListener('click', doRename);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doRename();
  });
}

// ──── Menu Panel ────

/** Scene keys that count as "in a minigame" — used to decide whether
 *  the Menu panel should show an "Exit Minigame" affordance. Mirrors
 *  the same set used by main.ts switchScene cleanup. */
const MINIGAME_SCENE_KEYS: ReadonlySet<string> = new Set([
  'PuzzleScene', 'SokobanScene', 'ChaseScene', 'FishingScene', 'HuntScene',
  'NonogramScene', 'BrawlScene', 'StealthScene', 'PounceScene', 'PatrolScene',
  'RitualScene', 'ScentTrailScene', 'HeistScene', 'CourierRunScene',
  'RoofScoutScene', 'DungeonRunScene',
]);

/** Returns the scene key of the currently-active minigame, or null if
 *  none is active. Reads window.__clowderGame which main.ts exposes. */
function activeMinigameSceneKey(): string | null {
  const game = (window as unknown as { __clowderGame?: { scene: { getScenes: (active?: boolean) => Array<{ scene: { key: string } }> } } }).__clowderGame;
  if (!game) return null;
  for (const s of game.scene.getScenes(true)) {
    if (MINIGAME_SCENE_KEYS.has(s.scene.key)) return s.scene.key;
  }
  return null;
}

export function showMenuPanel(): void {
  const gameState = deps.getGameState();
  if (!gameState) return;

  deps.overlayLayer.querySelectorAll('.panel:not(#panel-overlay)').forEach((el) => el.remove());

  // Pause all active Phaser scenes so their pointer handlers don't
  // fire on taps that visually land on the menu overlay. Per playtest
  // (2026-04-18): "I was in the menu and clicked guild journal, but
  // then the Siamese recruit screen appeared. I shouldn't be able to
  // do Town clicks while the Menu display is up."
  const clowderGame = (window as unknown as { __clowderGame?: Phaser.Game }).__clowderGame;
  const pausedKeys: string[] = [];
  if (clowderGame) {
    for (const scene of clowderGame.scene.getScenes(true)) {
      const key = scene.scene.key;
      if (key === 'BootScene') continue;
      clowderGame.scene.pause(key);
      pausedKeys.push(key);
    }
  }

  const panel = document.createElement('div');
  panel.className = 'menu-overlay';

  const chapterName = getChapterName(gameState.chapter);
  const progressHint = getNextChapterHint(gameState);
  const activeMinigame = activeMinigameSceneKey();

  panel.innerHTML = `
    <button class="panel-close" id="menu-close">&times;</button>
    <h2>Menu</h2>
    ${activeMinigame ? `<button class="menu-btn" id="menu-exit-minigame" style="border-color:#cc6666;color:#cc6666">\u2715 Exit Minigame</button>` : ''}
    <div style="margin-bottom:12px;color:#8b7355;font-size:14px">
      Chapter ${gameState.chapter}: ${chapterName}<br>
      Day ${gameState.day} | ${gameState.cats.length} cats | ${gameState.totalJobsCompleted} jobs done<br>
      Reputation: ${getReputationLabel(gameState.reputationScore)} (${gameState.reputationScore > 0 ? '+' : ''}${gameState.reputationScore})
    </div>
    <div style="margin-bottom:8px;padding:6px 12px;background:rgba(42,37,32,0.4);border-radius:4px;font-size:11px;color:#8b7355;font-style:italic">
      ${getReputationBonuses(gameState.reputationScore).description}
    </div>
    ${progressHint ? `<div style="margin-bottom:12px;color:#6b8ea6;font-size:12px;font-style:italic">${progressHint}</div>` : ''}
    <div style="margin-bottom:16px;padding:8px 12px;background:rgba(42,37,32,0.6);border-radius:4px;font-size:12px;color:#8b7355">
      <div style="margin-bottom:4px;color:#c4956a">Daily Costs:</div>
      <div>Cat food: ${gameState.cats.reduce((sum, c) => sum + 2 + Math.max(0, c.level - 1), 0)} fish (scales with level)</div>
      <div>Guild upkeep: ${gameState.rooms.filter(r => r.unlocked).length} rooms = ${gameState.rooms.filter(r => r.unlocked).length} fish</div>
      ${Math.max(0, gameState.chapter - 1) > 0 ? `<div>Guild costs: Chapter ${gameState.chapter} = ${Math.max(0, gameState.chapter - 1) * 2} fish</div>` : ''}
      <div style="margin-top:4px;color:#c4956a">Total: ${gameState.cats.reduce((sum, c) => sum + 2 + Math.max(0, c.level - 1), 0) + gameState.rooms.filter(r => r.unlocked).length + Math.max(0, gameState.chapter - 1) * 2} fish/day</div>
    </div>
    <div style="margin-bottom:16px;padding:8px 12px;background:rgba(42,37,32,0.4);border-radius:4px;font-size:11px;color:#6b5b3e">
      <div style="margin-bottom:4px;color:#8b7355">Guild Statistics:</div>
      <div>Playtime: ${formatPlaytime((gameState.totalPlaytimeMs ?? 0) + getCurrentSessionMs())}</div>
      <div>Days survived: ${gameState.day}</div>
      <div>Total fish earned: ${gameState.totalFishEarned}</div>
      <div>Jobs completed: ${gameState.totalJobsCompleted}</div>
      <div>Bonds formed: ${gameState.bonds.filter(b => b.points >= 10).length}/${gameState.bonds.length}</div>
      <div>Furniture owned: ${gameState.furniture.length}</div>
    </div>
    <button class="menu-btn" id="menu-achievements">Achievements</button>
    <button class="menu-btn" id="menu-journal">Guild Journal</button>
    ${(hasAnyDayOfRestUnlock(gameState) || isRestDay(gameState)) ? `<button class="menu-btn" id="menu-day-of-rest"${isRestDay(gameState) ? ' style="border-color:#9d8bb3;color:#bfa8d8"' : ''}>Day of Rest${isRestDay(gameState) ? ' \u00B7 today' : ''}</button>` : ''}
    ${hasAnyRelationalJournalEntries(gameState) ? `<button class="menu-btn" id="menu-relational-journal">Memories</button>` : ''}
    <button class="menu-btn" id="menu-save">Save Game</button>
    <div style="padding:4px 12px;font-size:10px;color:#555;font-style:italic;text-align:center">Visit the Carpenter in town to buy furniture</div>
    <button class="menu-btn" id="menu-mute">${isMuted() ? 'Unmute Music' : 'Mute Music'}</button>
    <div style="display:flex;align-items:center;gap:8px;padding:0 12px;margin:-4px 0 8px">
      <span style="font-size:11px;color:#8b7355;white-space:nowrap">Music Vol</span>
      <input type="range" id="menu-vol-bgm" min="0" max="100" value="${Math.round(getBgmVolume() * 100)}" style="flex:1;accent-color:#c4956a;height:6px;touch-action:pan-y">
    </div>
    <button class="menu-btn" id="menu-mute-sfx">${isSfxMuted() ? 'Unmute Sound Effects' : 'Mute Sound Effects'}</button>
    <div style="display:flex;align-items:center;gap:8px;padding:0 12px;margin:-4px 0 8px">
      <span style="font-size:11px;color:#8b7355;white-space:nowrap">SFX Vol</span>
      <input type="range" id="menu-vol-sfx" min="0" max="100" value="${Math.round(getSfxVolume() * 100)}" style="flex:1;accent-color:#c4956a;height:6px;touch-action:pan-y">
    </div>
    <button class="menu-btn" id="menu-look">${miniatureOn() ? 'Use the Flat Look' : 'Use the 3D Town'}</button>
    <button class="menu-btn" id="menu-cloud">Cloud Save</button>
    <button class="menu-btn" id="menu-export">Export Save</button>
    <button class="menu-btn" id="menu-import">Import Save</button>
    <button class="menu-btn" id="menu-quit-title">Quit to Title Screen</button>
    <button class="menu-btn danger" id="menu-restart">Restart Game</button>
    <button class="menu-btn danger" id="menu-delete">Delete Save</button>
  `;

  deps.overlayLayer.appendChild(panel);

  document.getElementById('menu-close')!.addEventListener('click', () => {
    panel.remove();
    // Resume the scenes we paused on open
    if (clowderGame) {
      for (const key of pausedKeys) {
        if (clowderGame.scene.isPaused(key)) clowderGame.scene.resume(key);
      }
    }
  });

  document.getElementById('menu-achievements')!.addEventListener('click', () => {
    panel.remove();
    const achievements = [
      { name: 'First Steps', desc: 'Complete your first job', done: gameState!.totalJobsCompleted >= 1 },
      { name: 'The Crew', desc: 'Recruit a second cat', done: gameState!.cats.length >= 2 },
      { name: 'Full House', desc: 'Recruit all 5 cats', done: gameState!.cats.length >= 5 },
      { name: 'Rat Slayer', desc: 'Survive the Rat Plague', done: !!gameState!.flags.ratPlagueResolved },
      { name: 'Fish Mogul', desc: 'Earn 500 total fish', done: gameState!.totalFishEarned >= 500 },
      { name: 'Bond Forger', desc: 'Reach Companion rank with any pair', done: gameState!.bonds.some(b => b.points >= 25) },
      { name: 'Bonded', desc: 'Reach Bonded rank with any pair', done: gameState!.bonds.some(b => b.points >= 50) },
      { name: 'Noble Guild', desc: 'Reach Noble reputation', done: gameState!.reputationScore >= 30 },
      { name: 'Shadow Guild', desc: 'Reach Shadowed reputation', done: gameState!.reputationScore <= -30 },
      { name: 'Veteran', desc: 'Complete 50 jobs', done: gameState!.totalJobsCompleted >= 50 },
      { name: 'Interior Designer', desc: 'Own 10+ furniture items', done: gameState!.furniture.length >= 10 },
      { name: 'Rival Defeated', desc: 'Drive away the Silver Paws', done: !!gameState!.flags.rivalDefeated },
      { name: 'Established', desc: 'Reach Chapter 5', done: gameState!.chapter >= 5 },
      { name: 'Survivor', desc: 'Survive 30 days', done: gameState!.day >= 30 },
    ];
    const earned = achievements.filter(a => a.done).length;
    const ap = document.createElement('div');
    ap.className = 'menu-overlay';
    ap.innerHTML = `
      <button class="panel-close" id="ach-close">&times;</button>
      <h2>Achievements</h2>
      <div style="margin-bottom:12px;color:#8b7355;font-size:13px">${earned}/${achievements.length} earned</div>
      ${achievements.map(a => `
        <div style="padding:6px 12px;margin-bottom:4px;background:rgba(42,37,32,${a.done ? 0.6 : 0.2});border-radius:4px;border-left:3px solid ${a.done ? '#4a8a4a' : '#3a3530'}">
          <div style="color:${a.done ? '#c4956a' : '#555'};font-size:13px">${a.done ? '\u2705' : '\u2B1C'} ${esc(a.name)}</div>
          <div style="color:${a.done ? '#8b7355' : '#444'};font-size:10px">${esc(a.desc)}</div>
        </div>
      `).join('')}
    `;
    deps.overlayLayer.appendChild(ap);
    document.getElementById('ach-close')!.addEventListener('click', () => { ap.remove(); showMenuPanel(); });
  });

  document.getElementById('menu-journal')!.addEventListener('click', () => {
    panel.remove();
    const jp = document.createElement('div');
    jp.className = 'menu-overlay';

    const entries = [...(gameState!.journal ?? [])].reverse();
    const typeIcons: Record<string, string> = {
      chapter: '\uD83D\uDCD6', recruit: '\uD83D\uDC3E', level: '\u2B50',
      bond: '\u2764\uFE0F', event: '\u26A0\uFE0F', specialization: '\uD83C\uDFC5', reputation: '\uD83C\uDFAD',
    };

    jp.innerHTML = `
      <button class="panel-close" id="journal-close">&times;</button>
      <h2>Guild Journal</h2>
      <div style="max-height:400px;overflow-y:auto;padding:4px 0">
        ${entries.length === 0 ? '<div style="color:#6b5b3e;text-align:center;padding:20px">No entries yet. Your story is just beginning.</div>' :
          entries.map((e) => `
            <div style="display:flex;gap:8px;padding:6px 8px;border-bottom:1px solid rgba(107,91,62,0.2);font-size:12px">
              <span style="flex-shrink:0;width:50px;color:#6b5b3e">Day ${e.day}</span>
              <span style="flex-shrink:0">${typeIcons[e.type] ?? '\uD83D\uDCDD'}</span>
              <span style="color:#c4956a">${esc(e.text)}</span>
            </div>
          `).join('')}
      </div>
    `;
    deps.overlayLayer.appendChild(jp);
    document.getElementById('journal-close')!.addEventListener('click', () => { jp.remove(); showMenuPanel(); });
  });

  document.getElementById('menu-day-of-rest')?.addEventListener('click', () => {
    panel.remove();
    showDayOfRestPanel();
  });

  // The "Day of Rest \u00B7 All Unlocked" entry was moved to the title
  // screen menu on 2026-04-09 per user feedback. The in-game menu still
  // exposes the campaign-progress-gated entry above. The fully-unlocked
  // catalogue is now a pre-save activity, reachable from the title.

  document.getElementById('menu-relational-journal')?.addEventListener('click', () => {
    panel.remove();
    showRelationalJournalPanel();
  });

  // Exit Minigame — only present when the menu was opened from inside
  // a minigame scene. Routes through puzzle-quit so the existing
  // main.ts handler picks up practice-mode / dungeon-mode / normal-job
  // semantics correctly. Per user feedback (2026-04-08): "if the user
  // opens the menu while they are in a minigame scene, there should be
  // an option there to exit the mini game."
  document.getElementById('menu-exit-minigame')?.addEventListener('click', () => {
    panel.remove();
    eventBus.emit('puzzle-quit', {});
    deps.switchScene('TownMapScene');
  });

  document.getElementById('menu-save')!.addEventListener('click', () => {
    deps.saveGame(gameState!);
    deps.showToast('Game saved!');
  });

  document.getElementById('menu-mute')!.addEventListener('click', () => {
    const muted = toggleMute();
    panel.remove();
    showMenuPanel();
    deps.showToast(muted ? 'Music muted' : 'Music unmuted');
  });

  document.getElementById('menu-mute-sfx')!.addEventListener('click', () => {
    const muted = toggleSfxMute();
    panel.remove();
    showMenuPanel();
    deps.showToast(muted ? 'Sound effects muted' : 'Sound effects unmuted');
  });

  // Every scene picks its look as it is built, so save and start afresh.
  document.getElementById('menu-look')!.addEventListener('click', () => {
    setMiniature(!miniatureOn());
    deps.saveGame(gameState!);
    location.reload();
  });

  document.getElementById('menu-vol-bgm')!.addEventListener('input', (e) => {
    setBgmVolume(parseInt((e.target as HTMLInputElement).value) / 100);
  });

  document.getElementById('menu-vol-sfx')!.addEventListener('input', (e) => {
    setSfxVolume(parseInt((e.target as HTMLInputElement).value) / 100);
  });

  document.getElementById('menu-cloud')!.addEventListener('click', () => {
    panel.remove();
    showCloudPanel();
  });

  document.getElementById('menu-export')!.addEventListener('click', () => {
    deps.saveGame(gameState!);
    const json = JSON.stringify(gameState);
    if (!json) { deps.showToast('No save to export'); return; }
    const filename = `clowder-save-day${gameState!.day}.json`;

    // Capacitor path: open the Android system share sheet so the user
    // picks where the file goes (Drive, email, Files via SAF, etc.).
    // The previous version of this flow wrote silently to scoped
    // storage (Documents/) which the user couldn't browse to with
    // the system Files app — reported as "I can't find the export
    // save file on my phone". The Share API sidesteps scoped storage
    // entirely: write to cache, hand the URI to the system intent,
    // let the user pick the destination.
    if (isNative()) {
      exportSaveToFilesystem(filename, json).then((shared) => {
        if (shared) {
          deps.showToast('Save exported via share sheet');
        } else {
          deps.showToast('Save export cancelled');
        }
      });
      return;
    }

    // Web path: standard <a download>. Works in every desktop browser
    // and modern mobile web; not Capacitor.
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    deps.showToast(`Save exported as ${filename} (check your Downloads folder)`);
  });

  document.getElementById('menu-import')!.addEventListener('click', () => {
    const slot = deps.getActiveSlot();
    const isCurrent = () => deps.isActiveSave(slot, gameState);
    if (!isCurrent()) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (!isCurrent()) return;
        let checkpoint: SaveData | null;
        try {
          checkpoint = validateAndSanitizeSave(JSON.parse(reader.result as string));
        } catch {
          checkpoint = null;
        }
        if (!checkpoint) {
          deps.showToast('Invalid save file');
          return;
        }
        const result = deps.activateSaveSlot(slot, { kind: 'import', checkpoint, previousSave: gameState });
        if (!result.ok) {
          if (result.reason === 'storage') deps.showToast('Could not store the imported save.');
          return;
        }
        panel.remove();
        deps.showToast('Save imported!');
      };
      reader.onerror = () => { if (isCurrent()) deps.showToast('Could not read the save file.'); };
      reader.readAsText(file);
    });
    input.click();
  });

  document.getElementById('menu-quit-title')!.addEventListener('click', () => {
    const gs = deps.getGameState();
    if (gs) deps.saveGame(gs); // commits in-flight playtime delta
    pausePlaytimeSession();    // clear in-memory session before leaving the world
    deps.stopDayTimer();
    deps.setGameState(null);
    deps.overlayLayer.querySelectorAll('.menu-overlay, .town-overlay, .assign-overlay').forEach((el) => el.remove());
    deps.guildEndDayBtn.style.display = 'none';
    deps.guildWishBanner.style.display = 'none';
    deps.switchScene('TitleScene');
  });

  document.getElementById('menu-restart')!.addEventListener('click', () => {
    if (confirm('Restart the game? Your current save will be deleted and you will start fresh.')) {
      deps.clearCurrentSave();
      pausePlaytimeSession();
      deps.setGameState(null);
      deps.stopDayTimer();
      deps.overlayLayer.querySelectorAll('.menu-overlay, .town-overlay, .assign-overlay').forEach((el) => el.remove());
      deps.showNamePrompt();
    }
  });

  document.getElementById('menu-delete')!.addEventListener('click', () => {
    if (confirm('Delete your save? This cannot be undone.')) {
      deps.clearCurrentSave();
      pausePlaytimeSession();
      deps.setGameState(null);
      deps.overlayLayer.querySelectorAll('.menu-overlay').forEach((el) => el.remove());
      deps.switchScene('TitleScene');
      deps.showToast('Save deleted.');
    }
  });
}

// ──── Furniture Shop ────

export function showFurnitureShop(): void {
  const gameState = deps.getGameState();
  if (!gameState) return;

  // Per playtest (2026-04-18): "unlock furniture throughout the
  // game, by chapter progression." Filter by minChapter so the
  // player discovers new items as they advance.
  const chapter = gameState.chapter ?? 1;
  const items = allItems.filter(it => (it.minChapter ?? 1) <= chapter);

  const panel = document.createElement('div');
  panel.className = 'menu-overlay';

  let html = `<button class="panel-close" id="shop-close">&times;</button><h2>Furniture Shop</h2>`;
  html += `<div style="margin-bottom:12px;font-size:14px;color:#8b7355">Fish: ${gameState.fish}</div>`;

  // Group by room
  const rooms = ['sleeping', 'kitchen', 'operations', 'any'];
  for (const room of rooms) {
    const roomItems = items.filter((it) => it.room === room);
    if (roomItems.length === 0) continue;

    const roomUnlocked = room === 'any' || gameState.rooms.find((r) => r.id === room)?.unlocked;
    html += `<h3>${room === 'any' ? 'Any Room' : room.charAt(0).toUpperCase() + room.slice(1)}${!roomUnlocked ? ' (Locked)' : ''}</h3>`;
    html += `<div class="shop-grid">`;

    for (const item of roomItems) {
      const canBuy = roomUnlocked && gameState.fish >= item.cost;
      const spriteExists = true; // All furniture items have sprites
      const spriteImg = spriteExists ? `<img src="assets/sprites/furniture/${item.id}.png" style="width:32px;height:32px;image-rendering:pixelated;margin-bottom:4px" />` : '';
      html += `<div class="shop-item ${canBuy ? '' : 'disabled'}" data-item-id="${item.id}">
        ${spriteImg}
        <div class="shop-item-name">${esc(item.name)}</div>
        <div class="shop-item-cost">${item.cost > 0 ? item.cost + ' Fish' : 'Free'}</div>
      </div>`;
    }

    html += `</div>`;
  }

  panel.innerHTML = html;
  deps.overlayLayer.appendChild(panel);

  document.getElementById('shop-close')!.addEventListener('click', () => panel.remove());

  const placeFurniture = (item: typeof items[number], targetRoom: string) => {
    if (!spendFish(gameState, item.cost)) return;

    gameState.furniture.push({
      furnitureId: item.id,
      room: targetRoom,
      gridX: gameState.furniture.filter((f) => f.room === targetRoom).length % 5,
      gridY: Math.floor(gameState.furniture.filter((f) => f.room === targetRoom).length / 5),
    });

    deps.saveGame(gameState);
    const roomLabel = targetRoom === 'sleeping' ? 'Sleeping Quarters' : targetRoom === 'kitchen' ? 'Kitchen' : 'Operations';
    playSfx('furniture');
    deps.showToast(`Placed ${item.name} in ${roomLabel}!`);
    panel.remove();
    showFurnitureShop();
  };

  panel.querySelectorAll('.shop-item:not(.disabled)').forEach((el) => {
    el.addEventListener('click', () => {
      const itemId = el.getAttribute('data-item-id')!;
      const item = items.find((it) => it.id === itemId)!;

      if (item.room !== 'any') {
        placeFurniture(item, item.room);
      } else {
        // Let the player choose which room
        const unlockedRooms = gameState.rooms.filter((r) => r.unlocked);
        if (unlockedRooms.length === 1) {
          placeFurniture(item, unlockedRooms[0].id);
        } else {
          const roomPicker = document.createElement('div');
          roomPicker.className = 'assign-overlay';
          roomPicker.innerHTML = `
            <button class="panel-close" id="room-pick-close">&times;</button>
            <h2>Place ${esc(item.name)}</h2>
            <div style="color:#8b7355;margin-bottom:12px">Choose a room:</div>
            ${unlockedRooms.map((r) => {
              const label = r.id === 'sleeping' ? 'Sleeping Quarters' : r.id === 'kitchen' ? 'Kitchen' : 'Operations';
              return `<button class="menu-btn room-pick-btn" data-room="${esc(r.id)}">${label}</button>`;
            }).join('')}
          `;
          deps.overlayLayer.appendChild(roomPicker);
          document.getElementById('room-pick-close')!.addEventListener('click', () => roomPicker.remove());
          roomPicker.querySelectorAll('.room-pick-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              roomPicker.remove();
              placeFurniture(item, btn.getAttribute('data-room')!);
            });
          });
        }
      }
    });
  });
}
