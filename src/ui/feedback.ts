import { getCurrentFestival, getDailyWish } from '../systems/GameSystems';
import { commission } from '../systems/Workday';
import { approaches } from '../systems/Approaches';
import { getAvailableConversation, getBondPairs, getBondRank } from '../systems/BondSystem';
import { getLongWinterDay, isRestDay } from '../systems/ProgressionManager';
import type { SaveData } from '../systems/SaveManager';
import { esc, textFromEsc } from '../utils/helpers';

export function showToast(overlayLayer: HTMLElement, message: string, durationMs = 2500): HTMLDivElement {
  // Keep the latest message legible even when several events land together.
  overlayLayer.querySelectorAll('.toast').forEach(el => el.remove());
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = textFromEsc(message);
  overlayLayer.appendChild(toast);
  setTimeout(() => toast.remove(), durationMs);
  return toast;
}

interface DayRecap {
  feast?: boolean;
  foodCost: number;
  stationedEarned: number;
  events: string[];
  fishRemaining?: number;
}

interface DayTeaser {
  icon: string;
  color: string;
  text: string;
}

function buildDayTeasers(save: SaveData | null, day: number): DayTeaser[] {
  const teasers: DayTeaser[] = [];
  if (!save) return teasers;

  for (const [a, b] of getBondPairs()) {
    const catA = save.cats.find((c) => c.breed === a);
    const catB = save.cats.find((c) => c.breed === b);
    if (!catA || !catB) continue;
    const convoRank = getAvailableConversation(save, a, b);
    if (convoRank) {
      teasers.push({
        icon: '\u2764',
        color: '#cc6677',
        text: `${esc(catA.name)} & ${esc(catB.name)} have something to talk about...`,
      });
      break;
    }
  }

  for (const bond of save.bonds) {
    const rank = getBondRank(bond.points);
    if (rank === 'bonded') continue;
    const nextThreshold = rank === 'stranger' ? 10 : rank === 'acquaintance' ? 25 : 50;
    const progress = bond.points / nextThreshold;
    if (progress >= 0.8 && progress < 1) {
      const catA = save.cats.find((c) => c.breed === bond.catA);
      const catB = save.cats.find((c) => c.breed === bond.catB);
      if (catA && catB) {
        teasers.push({
          icon: '\u{1F31F}',
          color: '#c4956a',
          text: `${esc(catA.name)} & ${esc(catB.name)} are nearly at the next bond rank.`,
        });
        break;
      }
    }
  }

  const unhappyCat = save.cats.find((c) => c.mood === 'unhappy' && c.id !== 'player_wildcat');
  if (unhappyCat) {
    teasers.push({
      icon: '\u{1F622}',
      color: '#6b8ea6',
      text: `${esc(unhappyCat.name)} is feeling down — maybe tomorrow will be better.`,
    });
  }

  const festival = getCurrentFestival(day, save);
  if (festival) {
    teasers.push({
      icon: '\u{1F389}',
      color: '#dda055',
      text: `${festival.name} today!`,
    });
  }

  // Daily wish teaser — show the SPECIFIC wish content (not just a hint)
  // so the player doesn't have to remember to walk back to the guild to
  // check what their cat wants. Per user feedback: "the wishes should
  // be not only hinted at, but the specific of the wish listed".
  const wish = getDailyWish(day, save.cats, save.furniture.map((f) => f.furnitureId));
  if (wish && !save.flags[`wish_day_${day}`]) {
    teasers.push({
      icon: '\u{1F4AD}',
      color: '#dda055',
      text: `${esc(wish.catName)} ${esc(wish.wish)} (5 fish to fulfill)`,
    });
  }

  const request = commission(save);
  if (request) {
    teasers.unshift({
      icon: '◆',
      color: '#f5c46a',
      text: `Today’s seal · ${request.job.name} with ${approaches[request.game][0]}`,
    });
  }

  return teasers.slice(0, 4);
}

export function showDayTransitionOverlay(
  day: number,
  playBell: () => void,
  save: SaveData | null,
  recap?: DayRecap,
): void {
  playBell();
  const overlay = document.createElement('div');
  overlay.className = 'day-transition-overlay';
  const winter = save && getLongWinterDay(save);
  const title = recap?.feast ? 'Guild feast' : save && isRestDay(save) ? 'Day of Rest' : winter ? 'The Long Winter' : 'A new day dawns';
  const cat = save?.cats.find(c => !c.specialization && c.level >= 4);
  const news = buildDayTeasers(save, day);
  const budget = recap ? [
    'Upkeep −' + recap.foodCost,
    recap.stationedEarned ? 'Stations +' + recap.stationedEarned : '',
    recap.fishRemaining !== undefined ? recap.fishRemaining + ' fish left' : '',
  ].filter(Boolean).join(' · ') : '';
  overlay.innerHTML = `
    <div class="dawn-report">
      <span class="desk-label">${title}</span>
      <h2>Day ${day}</h2>
      ${save && recap?.feast ? `<div class="feast-party">
        ${save.cats.map(cat => `<img alt="" src="assets/sprites/${cat.breed}/south.png">`).join('')}
      </div>` : ''}
      ${budget ? `<strong>${budget}</strong>` : ''}
      ${recap?.events.map(event => `<p>${esc(event)}</p>`).join('') ?? ''}
      ${news.map(teaser => `<p class="dawn-tip">${teaser.icon} ${teaser.text}</p>`).join('')}
      ${cat ? `<p>${esc(cat.name)} is close to specialization. Repeat a favourite job type.</p>` : ''}
      <button class="desk-action">Start the day</button>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => {
    overlay.style.opacity = '1';
    overlay.querySelector('button')?.focus({ preventScroll: true });
  });
  overlay.addEventListener('click', () => {
    overlay.style.opacity = '0';
    setTimeout(() => overlay.remove(), 200);
  }, { once: true });
}
