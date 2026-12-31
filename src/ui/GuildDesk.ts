import { hallHtml } from './Guildhall';
import { esc } from '../utils/helpers';
import { BREED_NAMES, CHAPTER_TRIGGERS } from '../utils/constants';
import type { CatSaveData, SaveData } from '../systems/SaveManager';
import { getChapterName, getLongWinterDay, getPlagueProgress, isRestDay } from '../systems/ProgressionManager';
import { getCurrentFestival } from '../systems/GameSystems';
import { calculateDailyUpkeep, calculateStationedDailyIncome } from '../systems/GuildMetrics';
import { approaches, destination, getApproaches, jobArt } from '../systems/Approaches';
import { commission, openOffers, readyCats, sealCount, workday } from '../systems/Workday';

export function portrait(save: SaveData, cat: CatSaveData, expression: 'neutral' | 'happy' = 'neutral'): string {
  const breed = cat.isPlayer && save.playerCatGender === 'female' ? 'wildcat_female' : cat.breed;
  return `assets/sprites/portraits/${breed}_${expression}.png`;
}

export function sealStrip(save: SaveData): string {
  const count = save.flags.feastTonight ? 3 : sealCount(save);
  return `<span class="seal-strip" aria-label="${count} of 3 seals">${[1,2,3].map(i =>
    `<span class="${i <= count ? 'stamped' : ''}">◆</span>`).join('')}</span>`;
}

function notice(save: SaveData): string {
  if (getLongWinterDay(save)) return `Long Winter · Day ${getLongWinterDay(save)} of 5. The town is snowed in. End the day to weather the storm.`;
  if (isRestDay(save)) return 'Day of Rest · The board reopens tomorrow. Replay your favourite games in the menu.';
  const festival = getCurrentFestival(save.day, save);
  if (festival) return `${festival.name} · ${festival.bonus}`;
  if (save.chapter === 6 && !save.flags.rivalDefeated) {
    const { contested, won } = workday(save);
    return `Silver Paws · Influence ${Number(save.flags.rivalInfluence ?? 0)}. Win both contested jobs to lower it by 2. Defended ${contested.filter(id => won.includes(id)).length}/${contested.length}.`;
  }
  if (save.flags.ratPlagueStarted && !save.flags.ratPlagueResolved) return `Plague relief · ${getPlagueProgress(save)}/5. Finish any job or station a ratcatcher.`;
  if (save.flags.inquisitionStarted && !save.flags.inquisitionResolved) return 'The Inquisitor is watching. Guard and sacred work earn favour.';
  return '';
}

// The compact board on the map and the wide-screen board share one offer list.
export function jobBoardHtml(save: SaveData, place?: string): string {
  const request = commission(save);
  const jobs = openOffers(save).filter(j => !place || destination(j) === place);
  const available = readyCats(save).length;
  const info = notice(save);
  const sealed = save.flags.lastSealDay === save.day;
  const featured = jobs.find(job => job.id === request?.job.id);
  const blurb = save.flags.feastTonight ? 'Guild feast tonight! The town pays your upkeep.'
    : sealed ? 'Seal earned. Three seals earn a feast.'
    : !featured || !request ? 'A new commission arrives next workday.'
    : `Win with <b>${approaches[request.game][0]}</b> for a seal. Earn ★★ to work again. Three seals earn a feast.`;
  const listings = jobs.sort((a,b) => Number(b === featured) - Number(a === featured) || Number(!!b.contested) - Number(!!a.contested));
  return `
    <div class="desk-heading"><h2>${place ? esc(place) : 'Job Board'}</h2><span>Day ${save.day}</span></div>
    ${info ? `<div class="desk-news">${info}</div>` : ''}
    ${request && (!place || featured) ? `<div class="commission"><div><strong>Town commission</strong>${sealStrip(save)}</div><p>${blurb}</p></div>` : ''}
    ${!available && jobs.length ? `<p class="desk-news">No cats free. ${save.stationedCats.length ? 'Recall a stationed cat' : 'Meet a stray in town'} or end the day.</p>` : ''}
    ${!jobs.length && request ? '<p class="desk-news">That’s the last job on the board. Time to head home.</p>' : ''}
    ${listings.map(job => {
      const featuredGame = job === featured ? request?.game : undefined;
      const games = getApproaches(job, save.chapter).map(key =>
        key === featuredGame ? `<b>◆ ${approaches[key][0]}</b>` : approaches[key][0]).join(' · ');
      return `<button class="offer town-job-accept ${featuredGame ? 'featured' : ''}" data-job-id="${job.id}" ${available ? '' : 'disabled'}>
        <img src="${jobArt(job)}" alt="">
        <span class="offer-name">${job.name}</span><span class="offer-arrow">›</span>
        <span class="offer-place">${destination(job)} · ${job.difficulty}${job.contested ? ' · <em>Contested</em>' : ''}${job.category === 'shadow' ? ' · <em>Shadow</em>' : ''}</span>
        <span class="offer-games">${games}</span>
        <span class="offer-pay">${job.baseReward}–${job.maxReward} fish base <small>★★★ ×2</small></span>
      </button>`;
    }).join('')}`;
}

function goals(save: SaveData): string {
  const next = CHAPTER_TRIGGERS[save.chapter];
  if (!next) return `<p>${save.totalJobsCompleted} jobs · ${save.totalFishEarned} fish earned</p>`;
  const bars = ([
    ['Jobs', save.totalJobsCompleted, next.jobs],
    ['Cats', save.cats.length, next.cats],
    ['Fish earned', save.totalFishEarned, next.fish],
  ] as const).filter(([, value, target]) => target && value < target).map(([name, value, target]) =>
    `<div class="chapter-goal"><span>${name}</span><progress aria-label="${name}" max="${target}" value="${value}"></progress>${value}/${target}</div>`).join('');
  const extra = save.chapter === 4 && !save.flags.longWinterResolved ? 'Prepare for five days without a job board.' : '';
  return `<span class="desk-label">Next · ${getChapterName(next.chapter)}</span>${bars || '<p>Chapter goals met</p>'}${extra ? `<p>${extra}</p>` : ''}`;
}

function squareCommission(save: SaveData): string {
  const request = commission(save);
  const jobs = openOffers(save);
  const featured = jobs.find(j => j.id === request?.job.id);
  const pick = featured ?? jobs[0];
  const earned = save.flags.lastSealDay === save.day;
  const free = readyCats(save).length;
  const board = jobs.length ? `View all ${jobs.length} job${jobs.length > 1 ? 's' : ''}` : 'Job board & stations';
  const lead = !pick ? 'Off duty' : featured && !earned ? 'Town commission' : 'Open job';
  const blurb = !jobs.length ? notice(save) || 'The board is clear. Fresh jobs arrive next workday.'
    : !free ? 'No free paws. Recruit a stray or recall a stationed cat.'
    : request && featured && !earned
      ? `Win at <b>${approaches[request.game][0]}</b> for ${sealCount(save) === 2 ? 'your third seal and a feast' : 'a seal'}. Two stars let your cat work again.`
      : save.flags.feastTonight ? 'Feast tonight! The town pays your upkeep.'
      : earned ? 'Seal earned. There’s still time for another job.' : 'A new commission arrives next workday.';
  return `<div class="square-note">
    <div class="desk-label">${sealStrip(save)}${lead}</div>
    <h2>${pick?.name ?? (isRestDay(save) ? 'Day of Rest' : getLongWinterDay(save) ? 'Long Winter' : 'All done')}</h2>
    <p>${blurb}</p>
    ${pick && free ? `<button class="desk-action ${featured ? 'featured' : ''}" data-job-id="${pick.id}">
      Go to the ${destination(pick).toLowerCase()} ›</button>` : ''}
    <button class="square-jobs" data-desk="board">${board} →</button>
  </div>`;
}

function rosterHtml(save: SaveData, selectedRoom?: string): string {
  const ready = readyCats(save);
  const upkeep = save.flags.feastTonight ? 0 : calculateDailyUpkeep(save);
  const income = calculateStationedDailyIncome(save);
  const cats = save.cats.map(cat => {
    const status = ready.includes(cat) ? 'Ready' : save.stationedCats.some(s => s.catId === cat.id) ? 'Stationed' : 'Worked';
    return `<button data-cat="${esc(cat.id)}" class="desk-cat">
      <img alt="" src="${portrait(save, cat)}">
      <span><b>${esc(cat.name)}</b><small>Lv. ${cat.level} · ${esc(BREED_NAMES[cat.breed])}</small></span>
      <span class="${status === 'Ready' ? 'ready' : ''}">${status}<small>${esc(cat.mood)}</small></span>
    </button>`;
  }).join('');
  const more = save.cats.length > 3;
  const strip = `
    ${more ? '<button class="hall-page" data-shift="-1" aria-label="Previous cats">‹</button>' : ''}
    <div class="desk-roster">${cats}
      ${selectedRoom && save.cats.length < 2 ? '<button class="hall-recruit" data-desk="town">Meet a stray in town ›</button>' : ''}
    </div>
    ${more ? '<button class="hall-page" data-shift="1" aria-label="Next cats">›</button>' : ''}`;
  if (!selectedRoom) {
    return `<section class="hall-crew square-crew">
      ${strip}<div class="hall-wish"></div>
      ${save.cats.length === 1 ? `<div class="street-guide">
        <b>Click a stray to meet them</b><span>WASD or arrows to walk · Enter to visit</span>
      </div>` : ''}
      <button class="desk-action" data-desk="end">End day</button>
    </section>`;
  }
  return hallHtml(save, selectedRoom, goals(save), `<div class="hall-count"><h2>Your clowder</h2>
      <p>${ready.length} ready · ${upkeep} fish upkeep</p>
      ${income ? `<p>Stations ~+${income} fish</p>` : ''}
    </div>${strip}`);
}

let lastRoster = '';
let lastBoard = '';

export function renderGuildDesk(save: SaveData, wish: HTMLElement, selectedRoom?: string): void {
  const left = document.getElementById('roster-desk')!;
  const right = document.getElementById('jobs-desk')!;
  const roster = rosterHtml(save, selectedRoom);
  const board = selectedRoom ? jobBoardHtml(save) : squareCommission(save);
  // Keep focus and scroll position through unconnected HUD changes.
  if (roster !== lastRoster) {
    lastRoster = roster;
    const scroll = left.querySelector('.desk-roster')?.scrollLeft ?? 0;
    left.innerHTML = roster;
    if (scroll) left.querySelector('.desk-roster')!.scrollLeft = scroll;
  }
  const slot = left.querySelector('.hall-wish') ?? left;
  if (wish.parentElement !== slot) slot.appendChild(wish);
  if (board === lastBoard) return;
  lastBoard = board;
  right.innerHTML = selectedRoom ? `<div class="desk-scroll">${board}</div>
    <footer><button class="desk-action" data-desk="jobs">Manage jobs &amp; stations</button>
    <button class="desk-action" data-desk="end">End day</button></footer>` : board;
}
