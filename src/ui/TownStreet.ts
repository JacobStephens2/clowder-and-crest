import { getAvailableRecruits } from '../systems/CatManager';
import { getCurrentPhase, isPaused } from '../systems/DayTimer';
import { getChapterName } from '../systems/ProgressionManager';
import { getReputationRecruitModifier } from '../systems/ReputationSystem';
import type { CatSaveData, SaveData } from '../systems/SaveManager';
import { openOffers, readyCats } from '../systems/Workday';
import { destination } from '../systems/Approaches';
import { eventBus } from '../utils/events';
import { clamp, esc } from '../utils/helpers';

// Locations along the street, in percentages of the visible map. A sign in
// the upper row leads down a side street rather than into a storefront.
const doors: Record<string, number> = {
  guildhall: 11, market: 27, mill: 55, tavern: 69,
  docks: 6, cathedral: 32, castle: 65, carpenter: 92, jobs: 46,
};
const shopfronts = ['guildhall', 'market', 'mill', 'tavern'];
interface Point { x: number; y: number }
interface Walk extends Point { then?: () => void; job?: boolean }
interface StreetActions {
  enter: (id: string) => void;
  greet: (cat: CatSaveData) => void;
}
const sprites = 'assets/sprites/';
const image = (path: string) => `<img alt="" draggable="false" src="${sprites}${path}.png">`;

// Scene-owned desktop controls. Time and movement are driven by Phaser's
// update loop, so pausing or leaving town also stops the walk.
export class TownStreet {
  private readonly root = document.getElementById('town-street')!;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly pos: Point = { x: 21, y: 87 };
  private readonly abort = new AbortController();
  private readonly keys = new Set<string>();
  private target?: Walk;
  private lead!: CatSaveData;
  private player!: HTMLElement;
  private lastFrame = '';
  private lastView = '';
  private elapsed = 0;
  private direction = 'east';
  private light = '';
  private nearby = '';
  private lastClock = 0;
  private readonly signs: HTMLElement;

  constructor(private save: SaveData, private places: { id: string; name: string }[], private actions: StreetActions) {
    const jobs = openOffers(save);
    const sign = (id: string) => {
      const name = places.find(b => b.id === id)!.name;
      const count = jobs.filter(j => destination(j) === name).length;
      const work = `${count} job${count === 1 ? '' : 's'}`;
      const label = !count ? '' : shopfronts.includes(id) ? ` · ${work}` : ` <small title="${work}">${count}</small>`;
      return `<button data-door="${id}" aria-label="${name}${count ? ', ' + work : ''}" style="--door:${doors[id]}%">${name}${label}</button>`;
    };
    const merchant = save.chapter >= 2 && save.day % 3 === 0;
    const plague = save.flags.ratPlagueStarted && !save.flags.ratPlagueResolved;
    this.root.innerHTML = `
      <div class="street-heading"><span class="desk-label">Chapter ${save.chapter} · ${getChapterName(save.chapter)}</span>
        <h1>Market Square</h1></div>
      <div class="street-routes" role="group" aria-label="Side streets">
        ${['docks','cathedral','castle','carpenter'].map(sign).join('')}
      </div>
      <div class="street-doors">${shopfronts.map(sign).join('')}</div>
      ${merchant ? `<button class="street-merchant">${image('guard')}<span>Merchant</span></button>` : ''}
      ${plague ? [0,1,2].map(i => `<div class="street-rat" style="left:${24 + 22 * i}%;animation-delay:-${i * 2}s">${image('rat')}</div>`).join('') : ''}
      <div class="street-cats"></div>
      <div class="street-walking" role="status"></div>`;
    this.signs = this.root.querySelector('.street-walking')!;
    this.refresh();
    const { signal } = this.abort;
    this.root.addEventListener('click', this.click, { signal });
    window.addEventListener('keydown', this.key, { signal });
    window.addEventListener('keyup', this.release, { signal });
    window.addEventListener('blur', () => this.keys.clear(), { signal });
  }

  destroy() {
    this.abort.abort();
    this.root.replaceChildren();
  }

  refresh() {
    const save = this.save;
    this.lead = readyCats(save)[0] ?? save.cats.find(c => c.isPlayer) ?? save.cats[0];
    const friends = save.cats.filter(cat => cat !== this.lead && !save.stationedCats.some(s => s.catId === cat.id)).slice(0, 2);
    const strays = getAvailableRecruits(save).slice(0, 2);
    const cat = (friend: CatSaveData, index: number) => `
      <button class="street-cat street-friend" data-friend="${esc(friend.id)}"
        style="left:${36 + index * 15}%;top:${index ? 87 : 84}%">
        ${image(friend.breed + (index ? '/interact/sit/frame_003' : '/west'))}
        <span>${esc(friend.name)}</span>
      </button>`;
    const companions = friends.map(cat).join('') + strays.map((breed, i) => {
      const cost = Math.floor(breed.recruitCost * getReputationRecruitModifier(save.reputationScore));
      const [skill, value] = Object.entries(breed.baseStats).sort((a,b) => b[1] - a[1])[0];
      return `<button class="street-cat street-stray" data-stray="${breed.id}" title="Meet the ${breed.name} · ${skill} ${value}"
          style="left:${69 + i * 19}%;top:${i ? 88 : 85}%">
          ${image(breed.id + '/west')}
          <span>${breed.name} · ${cost} fish</span>
        </button>`;
    }).join('');
    const view = `<div class="street-cat street-player">${image(this.lead.breed + '/east')}<span>${esc(this.lead.name)}</span></div>${companions}`;
    if (view === this.lastView) return;
    this.lastView = view;
    this.root.querySelector('.street-cats')!.innerHTML = view;
    this.player = this.root.querySelector('.street-player')!;
    this.lastFrame = '';
    this.paint(false);
  }

  visit(id: string, job = false) {
    const door = this.root.querySelector<HTMLElement>(`[data-door="${id}"]`);
    const name = this.places.find(place => place.id === id)!.name;
    this.walk({ x: doors[id], y: 77, job, then: () => this.actions.enter(id) }, name);
    door?.classList.add('destination');
  }

  private walk(target: Walk, name = '') {
    this.reset();
    this.target = target;
    if (name) this.signs.textContent = `${this.lead.name} → ${name}`;
  }

  private reset() {
    this.target = undefined;
    this.signs.textContent = '';
    this.root.querySelector('.destination')?.classList.remove('destination');
    this.nearby = '';
    this.keys.clear();
  }

  private click = (event: MouseEvent) => {
    if (this.root.inert || this.target?.job) return;
    const btn = (event.target as HTMLElement).closest('button');
    if (btn?.dataset.door) this.visit(btn.dataset.door);
    else if (btn?.classList.contains('street-merchant')) {
      this.walk({ x: 25, y: 78, then: () => eventBus.emit('show-merchant-overlay') }, 'Merchant');
    } else if (btn) {
      const { stray, friend } = btn.dataset;
      const cat = this.save.cats.find(c => c.id === friend);
      const x = parseFloat(btn.style.left);
      this.walk({ x: x - 8, y: 87, then: () => {
        if (stray) eventBus.emit('recruit-cat', stray);
        if (cat) this.actions.greet(cat);
      } }, cat?.name ?? 'Stray');
    } else {
      const rect = this.root.getBoundingClientRect();
      this.walk({ x: clamp(100 * (event.clientX - rect.left) / rect.width, 5, 95),
        y: clamp(100 * (event.clientY - rect.top) / rect.height, 76, 89) });
    }
  };

  private key = (event: KeyboardEvent) => {
    if (this.root.inert || this.target?.job || document.querySelector('.day-transition-overlay, .narrative-overlay') || event.metaKey || event.altKey || event.ctrlKey ||
        (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable]'))) return;
    const key = event.key.toLowerCase();
    if (['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(key)) {
      event.preventDefault();
      if (this.target) this.reset();
      if (event.target instanceof HTMLButtonElement) event.target.blur();
      this.keys.add(key);
    } else if ((key === 'enter' || key === ' ') && !(event.target instanceof HTMLButtonElement) && !event.repeat) {
      event.preventDefault();
      this.visit(this.nearestDoor());
    }
  };
  private release = (event: KeyboardEvent) => { this.keys.delete(event.key.toLowerCase()); };

  private nearestDoor(): string {
    return Object.keys(doors).reduce((best, id) =>
      Math.abs(doors[id] - this.pos.x) < Math.abs(doors[best] - this.pos.x) ? id : best);
  }

  private highlightDoor() {
    const closest = this.nearestDoor();
    if (closest === this.nearby) return;
    this.nearby = closest;
    this.root.querySelector('.destination')?.classList.remove('destination');
    const door = this.root.querySelector<HTMLElement>(`[data-door="${closest}"]`);
    door?.classList.add('destination');
    this.signs.textContent = `Enter · ${door?.getAttribute('aria-label') ?? 'Job Board'}`;
  }

  update(delta: number) {
    this.lastClock -= delta;
    if (this.lastClock <= 0) {
      this.lastClock = 1000;
      const phase = getCurrentPhase();
      if (phase !== this.light) this.root.dataset.phase = this.light = phase;
    }
    if (this.target?.job && isPaused()) return;
    if (this.root.inert && !this.target?.job) {
      if (this.keys.size || this.target || this.nearby) { this.reset(); this.paint(false); }
      return;
    }
    const step = Math.min(delta, 50) / 1000;
    const { x, y } = this.pos;
    const goal = this.target;
    if (goal) {
      const distance = Math.hypot(goal.x - x, (goal.y - y) / 2);
      const fraction = this.reduced.matches || distance === 0 ? 1 : Math.min(1, 57 * step / distance);
      this.pos.x += (goal.x - x) * fraction;
      this.pos.y += (goal.y - y) * fraction;
      if (fraction === 1) {
        this.reset();
        this.paint(false);
        goal.then?.();
        return;
      }
    } else if (this.keys.size) {
      const down = (arrow: string, key: string) => Number(this.keys.has(arrow) || this.keys.has(key));
      this.pos.x = clamp(x + (down('arrowright','d') - down('arrowleft','a')) * 30 * step, 5, 95);
      this.pos.y = clamp(y + (down('arrowdown','s') - down('arrowup','w')) * 22 * step, 76, 89);
      this.highlightDoor();
    }
    const moving = this.pos.x !== x || this.pos.y !== y;
    if (moving) {
      this.direction = this.pos.x < x ? 'west' : this.pos.x > x ? 'east' : this.pos.y > y ? 'south' : 'north';
      this.elapsed += delta;
    }
    if (moving || this.lastFrame.includes('walk/')) this.paint(moving);
  }

  private paint(moving: boolean) {
    this.player.style.left = this.pos.x + '%';
    this.player.style.top = this.pos.y + '%';
    const frame = moving && !this.reduced.matches
      ? `walk/${this.direction}/frame_00${Math.floor(this.elapsed / 74) % 6}` : this.direction;
    if (this.lastFrame !== frame) {
      this.player.querySelector('img')!.src = sprites + this.lead.breed + '/' + frame + '.png';
      this.lastFrame = frame;
    }
  }
}
