import { BREED_NAMES, SPECIALIZATION_IDS, type SpecializationId } from '../utils/constants';
import { esc } from '../utils/helpers';
import type { SaveData } from '../systems/SaveManager';
import type { JobDef } from '../systems/JobBoard';
import { getJob, getStatMatchScore } from '../systems/JobBoard';
import { getComboMultiplier } from '../systems/GameSystems';
import { generatePuzzle, getPuzzleByDifficulty } from '../systems/PuzzleGenerator';
import { approaches, destination, getApproaches, jobArt, type Approach } from '../systems/Approaches';
import { commission, fitBonus, readyCats } from '../systems/Workday';
import { getJobMomentLines } from '../systems/GuildFocus';
import { portrait, sealStrip } from './GuildDesk';

export interface ResultInfo {
  jobName: string;
  catName: string;
  catId: string;
  reward: number;
  stars: number;
  moves?: number;
  minMoves?: number;
  xp: number;
  leveled: boolean;
  highlights?: string[];
  approach?: Approach;
  leveledStat?: string | null;
  sealed?: boolean;
  encore?: boolean;
  feast?: boolean;
}

export const SPECIALIZATION_CATEGORIES: Record<SpecializationId, { name: string; desc: string; icon: string }> = {
  pest_control: { name: 'Ratcatcher', desc: '+20% pest control, -5% others', icon: '\uD83D\uDC00' },
  courier: { name: 'Courier', desc: '+20% courier jobs, -5% others', icon: '\uD83D\uDCE8' },
  guard: { name: 'Sentinel', desc: '+20% guard duty, -5% others', icon: '\uD83D\uDEE1\uFE0F' },
  sacred: { name: 'Acolyte', desc: '+20% sacred rites, -5% others', icon: '\u271D\uFE0F' },
  detection: { name: 'Sleuth', desc: '+20% detection, -5% others', icon: '\uD83D\uDD0D' },
  shadow: { name: 'Shadow', desc: '+20% shadow ops, -5% others', icon: '\uD83C\uDF19' },
};

interface JobFlowDeps {
  overlayLayer: HTMLElement;
  getGameState: () => SaveData | null;
  saveGame: (data: SaveData) => void;
  showToast: (message: string) => void;
  switchScene: (target: string, data?: object) => void;
  refreshTownOverlay: () => void;
  pauseDayTimer: () => void;
  switchToFightMusic: () => void;
  switchToPuzzleMusic: () => void;
  switchToNormalMusic: () => void;
  /** Switch to a per-scene track set (e.g. 'chase', 'hunt', 'sokoban').
   *  See MusicManager.TRACK_SETS for valid names. New code should use
   *  this instead of the legacy 3-mode functions. */
  switchToTrackset: (setName: string) => void;
  playSfx: (key: string, volume?: number) => void;
  trackEvent: (event: string, detail?: Record<string, unknown>) => void;
  addJournalEntry: (save: SaveData, text: string, type: 'chapter' | 'recruit' | 'level' | 'bond' | 'event' | 'specialization' | 'reputation') => void;
  onAfterResult: () => void;
  onSpecializationChosen: () => void;
  onStart: (game: Approach) => void;
}

let deps: JobFlowDeps;

export function initJobFlow(d: JobFlowDeps): void {
  deps = d;
}

function closeToTownIfNeeded(): void {
  if (!deps.overlayLayer.querySelector('.town-overlay')) deps.refreshTownOverlay();
}

function offerHeading(job: JobDef): string {
  return `<div class="offer-heading">
    <img src="${jobArt(job)}" alt="">
    <div><span class="desk-label">${destination(job)} · ${job.difficulty}</span><h2>${job.name}</h2></div>
  </div>`;
}

export function showAssignOverlay(job: JobDef): void {
  const save = deps.getGameState();
  if (!save) return;
  const overlay = document.createElement('div');
  overlay.className = 'assign-overlay job-picker';
  const cats = readyCats(save).sort((a,b) => getStatMatchScore(b, job) - getStatMatchScore(a, job));
  overlay.innerHTML = `
    <button class="panel-close" id="assign-close" aria-label="Back to jobs">×</button>
    ${offerHeading(job)}
    <p class="job-desc">Who’s going? · ${job.baseReward}–${job.maxReward} fish before bonuses</p>
    ${cats.map(cat => {
      const skill = fitBonus(job, cat);
      const multiplier = getComboMultiplier(cat, job.category, save.day);
      const stats = job.keyStats.map(key => `${key} ${cat.stats[key]}`).join(' · ');
      return `<button class="assign-cat-btn" data-cat-index="${save.cats.indexOf(cat)}">
        <img alt="" src="${portrait(save, cat)}">
        <span><b>${esc(cat.name)}</b> · ${cat.mood}
          <small>${stats}</small>
          ${multiplier > 1 ? `<small>Streak · ×${multiplier.toFixed(2)} pay</small>` : ''}</span>
        <strong>${skill ? '+' + skill + ' fish' : '›'}</strong>
      </button>`;
    }).join('') || '<p>All cats are busy. Recall one or end the day.</p>'}
  `;
  deps.overlayLayer.appendChild(overlay);
  overlay.querySelector('#assign-close')!.addEventListener('click', () => {
    overlay.remove();
    closeToTownIfNeeded();
  });
  overlay.querySelectorAll<HTMLButtonElement>('.assign-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      overlay.remove();
      showChoiceOverlay(job, Number(btn.dataset.catIndex));
    });
  });
}

export function showChoiceOverlay(job: JobDef, catIndex: number): void {
  const gameState = deps.getGameState();
  if (!gameState) return;
  const cat = gameState.cats[catIndex];
  const match = getStatMatchScore(cat, job);
  const skill = fitBonus(job, cat);
  const standardRate = getJob(job.id)!.baseReward;
  const dailyEarning = Math.max(1, Math.floor(standardRate * 0.5 + standardRate * match * 0.5));
  const overlay = document.createElement('div');
  overlay.className = 'assign-overlay job-picker';
  const request = commission(gameState);
  const target = request?.job.id === job.id ? request.game : null;
  const moment = getJobMomentLines(gameState, job, cat)[0];
  const games = getApproaches(job, gameState.chapter);
  overlay.innerHTML = `
    <button class="panel-close" id="choice-close" aria-label="Back to jobs">×</button>
    ${offerHeading(job)}
    <div class="job-lead"><img alt="" src="${portrait(gameState, cat)}">
      <div><b>${esc(cat.name)}</b> · Lv. ${cat.level} ${esc(BREED_NAMES[cat.breed])}
        <small>${job.baseReward}–${job.maxReward} fish base${skill ? ' · +' + skill + ' skill' : ''}</small>
        ${readyCats(gameState).length > 1 ? '<button id="change-cat">Switch cat</button>' : ''}
      </div>
    </div>
    ${moment ? `<p class="job-note">${esc(moment)}</p>` : ''}
    <div class="assign-choice">
      ${games.map(game => `<button class="btn-puzzle minigame-btn ${game === target ? 'featured' : ''}" data-game="${game}">
        <strong>${approaches[game][0]}${game === target ? ' <span>◆ Seal</span>' : ''}</strong>
        <small>${approaches[game][1]}</small>
      </button>`).join('')}
    </div>
    ${target ? '<p class="job-note">Earn two stars on the marked game for an extra job today.</p>' : ''}
    ${gameState.totalJobsCompleted === 0 ? '<p class="job-note">First job · Free retries until you win.</p>' : ''}
    <div class="job-station">
      ${cat.level >= 2
        ? `<button class="btn-station" id="btn-do-station">Station Here (~${dailyEarning} fish/day)</button>
           <div style="font-size:11px;color:#6b5b3e;margin-top:6px;text-align:center">Stationing trades today's active reward for steadier income. Rotate after 5 days for best returns.</div>`
        : `<div style="font-size:12px;color:#555;text-align:center;padding:8px 0">Stationing unlocks at level 2</div>`
      }
    </div>
  `;

  deps.overlayLayer.appendChild(overlay);
  document.getElementById('choice-close')?.addEventListener('click', () => {
    overlay.remove();
    closeToTownIfNeeded();
  });

  overlay.querySelector('#change-cat')?.addEventListener('click', () => {
    overlay.remove();
    showAssignOverlay(job);
  });

  const startMinigame = (gameType: Approach) => {
    deps.onStart(gameType);
    overlay.remove();
    deps.overlayLayer.querySelectorAll('.town-overlay, .assign-overlay').forEach((el) => el.remove());
    // Each minigame has its own dedicated track in the shared-leitmotif
    // music set. The gameType string ('chase', 'hunt', 'sokoban', etc.)
    // matches the track-set name in MusicManager directly.
    deps.switchToTrackset(gameType);
    deps.pauseDayTimer();

    switch (gameType) {
      case 'fishing':
        deps.switchScene('FishingScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id });
        break;
      case 'chase':
        deps.switchScene('ChaseScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id });
        break;
      case 'sokoban':
        deps.switchScene('SokobanScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id });
        break;
      case 'hunt':
        deps.switchScene('HuntScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id, catBreed: cat.breed });
        break;
      case 'nonogram':
        deps.switchScene('NonogramScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id });
        break;
      case 'stealth':
        deps.switchScene('StealthScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id, catBreed: cat.breed });
        break;
      case 'patrol':
        deps.switchScene('PatrolScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id });
        break;
      case 'ritual':
        deps.switchScene('RitualScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id });
        break;
      case 'scent_trail':
        deps.switchScene('ScentTrailScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id });
        break;
      case 'heist':
        deps.switchScene('HeistScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id });
        break;
      case 'courier_run':
        deps.switchScene('CourierRunScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id, catBreed: cat.breed });
        break;
      case 'roof_scout':
        deps.switchScene('RoofScoutScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id, catBreed: cat.breed });
        break;
      case 'pounce':
        deps.switchScene('PounceScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id, catBreed: cat.breed });
        break;
      case 'brawl':
        deps.switchScene('BrawlScene', { difficulty: job.difficulty, jobId: job.id, catId: cat.id, catBreed: cat.breed });
        break;
      case 'puzzle':
      default: {
        const puzzle = generatePuzzle(job.difficulty) ?? getPuzzleByDifficulty(job.difficulty);
        if (!puzzle) {
          deps.showToast('No puzzle available!');
          return;
        }
        deps.switchScene('PuzzleScene', { puzzle, jobId: job.id, catId: cat.id });
        break;
      }
    }
  };

  overlay.querySelectorAll('.minigame-btn').forEach((btn) => {
    btn.addEventListener('click', () => startMinigame(btn.getAttribute('data-game') as Approach));
  });

  document.getElementById('btn-do-station')?.addEventListener('click', () => {
    overlay.remove();
    gameState.stationedCats.push({ catId: cat.id, jobId: job.id, dayStarted: gameState.day });
    deps.saveGame(gameState);
    deps.showToast(`${esc(cat.name)} stationed at ${job.name}`);
    deps.switchScene('TownMapScene');
  });
}

export function showSpecializationChoice(catId: string, catName: string): void {
  const gameState = deps.getGameState();
  if (!gameState) return;

  const overlay = document.createElement('div');
  overlay.className = 'assign-overlay';
  const buttons = Object.entries(SPECIALIZATION_CATEGORIES).map(([key, spec]) => `
    <button class="spec-btn" data-spec="${key}" style="display:flex;align-items:center;gap:8px;padding:10px 16px;margin:4px 0;width:100%;background:rgba(42,37,32,0.6);border:1px solid #6b5b3e;border-radius:6px;color:#c4956a;font-size:13px;cursor:pointer;font-family:Georgia,serif">
      <span style="font-size:20px">${spec.icon}</span>
      <span><strong>${spec.name}</strong><br><span style="font-size:11px;color:#8b7355">${spec.desc}</span></span>
    </button>
  `).join('');

  overlay.innerHTML = `
    <h2 style="color:#dda055">Specialization!</h2>
    <div style="color:#c4956a;font-size:14px;margin-bottom:8px;text-align:center">${esc(catName)} has reached maximum level.</div>
    <div style="color:#8b7355;font-size:12px;margin-bottom:16px;text-align:center">
      Choose a permanent specialization. This locks in a role, gives +20% in one category, and slightly weakens the others.
    </div>
    <div style="display:flex;flex-direction:column;gap:4px;max-height:260px;overflow-y:auto">${buttons}</div>
  `;
  deps.overlayLayer.appendChild(overlay);

  overlay.querySelectorAll('.spec-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const spec = (btn as HTMLElement).dataset.spec!;
      const cat = gameState.cats.find((entry) => entry.id === catId);
      if (cat) {
        cat.specialization = spec;
        const specName = SPECIALIZATION_CATEGORIES[spec as SpecializationId].name;
        deps.addJournalEntry(gameState, `${catName} specialized as a ${specName}.`, 'specialization');
        deps.saveGame(gameState);
        deps.playSfx('chapter');
        deps.showToast(`${catName} specialized as a ${specName}!`);
      }
      overlay.remove();
      deps.onSpecializationChosen();
    });
  });
}

/** Lightweight result overlay for Day of Rest practice runs. No fish,
 *  XP, level-up, or specialization plumbing — just a star rating and a
 *  Continue button that calls the provided callback. Used by both
 *  in-game and title-screen Day of Rest practice flows so the player
 *  always gets a real "click OK to leave" beat instead of being dumped
 *  back to the menu by a silent toast. Per user feedback (2026-04-10):
 *  "i got a success message, but then i got stuck in the game, it
 *  didnt take me to a star rating screen at which i could click ok and
 *  go back to the minigame menu." */
export function showPracticeResultOverlay(opts: {
  stars: number;
  jobName?: string;
  outcome: 'win' | 'quit';
  onReplay?: () => void;
  best?: number;
  onContinue: () => void;
}): void {
  // Tear down any old result overlays so we never stack two on the
  // same practice run.
  deps.overlayLayer.querySelectorAll('.result-overlay').forEach((el) => el.remove());

  const overlay = document.createElement('div');
  overlay.className = 'result-overlay';
  const stars = Math.max(0, Math.min(3, opts.stars));
  const starsStr = '&#11088;'.repeat(stars) + '&#9734;'.repeat(3 - stars);
  const heading = opts.outcome === 'win'
    ? (stars === 3 ? '\u2728 Perfect Practice! \u2728' : 'Practice Run Complete')
    : 'Practice Run Ended';
  const sub = opts.outcome === 'win'
    ? 'No fish, no XP, no penalties \u2014 just the game.'
    : 'Bow out any time \u2014 the cats won\u2019t mind.';

  overlay.innerHTML = `
    <h2>${heading}</h2>
    ${opts.outcome === 'win' ? `<div class="result-stars">${starsStr}</div>` : ''}
    <div class="result-details">
      ${opts.jobName ? `<strong>${esc(opts.jobName)}</strong><br>` : ''}
      <span style="color:#8b7355;font-size:12px">${sub}</span>
    </div>
    ${opts.best ? `<div class="job-note">Best on this device · ${'★'.repeat(opts.best)}</div>` : ''}
    ${opts.onReplay ? '<button id="practice-replay">Play again</button>' : ''}
    <button id="practice-continue">Back to Day of Rest</button>
  `;
  deps.overlayLayer.appendChild(overlay);
  overlay.querySelector('#practice-replay')?.addEventListener('click', () => {
    overlay.remove();
    opts.onReplay?.();
  });
  document.getElementById('practice-continue')?.addEventListener('click', () => {
    overlay.remove();
    opts.onContinue();
  });
}

export function showResultOverlay(info: ResultInfo): void {
  const gameState = deps.getGameState();
  const overlay = document.createElement('div');
  overlay.className = 'result-overlay';
  const cat = gameState?.cats.find(c => c.id === info.catId);
  const showMoves = info.approach === 'puzzle' || info.approach === 'sokoban';
  const highlightHtml = (info.highlights ?? []).map(line => `<p class="job-note">${esc(line)}</p>`).join('');
  const title = info.stars === 3 ? 'Perfect!' : 'Job complete';
  overlay.className = 'result-overlay job-result';
  deps.playSfx('victory');
  deps.trackEvent('job_completed', { stars: info.stars, reward: info.reward, job: info.jobName });
  if (info.stars === 3) deps.playSfx('chapter', 0.3);

  overlay.innerHTML = `
    ${cat && gameState ? `<img class="victor" alt="" src="${portrait(gameState, cat, 'happy')}">` : ''}
    <div class="result-stars" aria-label="${info.stars} stars">${[1,2,3].map(i => `<span>${i <= info.stars ? '★' : '☆'}</span>`).join('')}</div>
    <h2>${title}</h2>
    <div class="result-details">
      <strong>${esc(info.catName)}</strong> · ${esc(info.jobName)}
      ${showMoves ? `<br>${info.moves} moves · Target ${info.minMoves}` : ''}
      <div class="fish-earned">+${info.reward} fish · +${info.xp} XP</div>
      ${cat && cat.level < 5 ? `<progress value="${cat.xp}" max="${cat.level * 100}"></progress><small>${cat.xp} / ${cat.level * 100} XP to level ${cat.level + 1}</small>` : ''}
      ${info.leveled ? `<b>Level ${cat?.level} · ${esc(info.leveledStat ?? 'stat')} +1</b>` : ''}
    </div>
    ${info.sealed && gameState ? `<div class="commission">
      <div><strong>Guild seal earned</strong>${sealStrip(gameState)}</div>
      <p>${info.feast ? 'The town will cover tonight’s upkeep. Feast for everyone!' : 'Collect three seals for a guild feast.'}</p>
      ${info.encore ? `<p><b>Encore! ${esc(info.catName)} can work again today.</b></p>` : ''}
    </div>` : ''}
    ${highlightHtml}
    <div class="job-note">Guild balance · ${gameState?.fish ?? 0} fish</div>
    <button id="result-continue">Continue</button>
  `;

  deps.overlayLayer.appendChild(overlay);
  document.getElementById('result-continue')?.addEventListener('click', () => {
    overlay.remove();
    const resultCat = deps.getGameState()?.cats.find((c) => c.id === info.catId);
    if (info.leveled && resultCat && resultCat.level >= 5 && !resultCat.specialization) {
      showSpecializationChoice(info.catId, info.catName);
      return;
    }
    deps.onAfterResult();
  });
}
