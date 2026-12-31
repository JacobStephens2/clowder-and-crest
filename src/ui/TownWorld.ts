import { getAvailableRecruits } from '../systems/CatManager';
import { getCurrentPhase, isPaused } from '../systems/DayTimer';
import { getCurrentFestival } from '../systems/GameSystems';
import { getChapterName } from '../systems/ProgressionManager';
import { getReputationRecruitModifier } from '../systems/ReputationSystem';
import type { CatSaveData, SaveData } from '../systems/SaveManager';
import { openOffers, readyCats } from '../systems/Workday';
import { destination } from '../systems/Approaches';
import { eventBus } from '../utils/events';
import { esc } from '../utils/helpers';
import { seeded } from '../world3d/materials';
import { storyMood } from '../world3d/storyMood';
import { FRIEND_SPOTS, MERCHANT_SPOT, openTown, PLACES, SPAWN, STRAY_SPOTS, Town, type Place, type Spot } from '../world3d/town';
import { guildLayout } from './Guildhall';

interface Walk { way: Spot[]; pace: number; then?: () => void; job?: boolean }
interface TownActions {
  enter: (id: string) => void;
  greet: (cat: CatSaveData) => void;
}
interface Tag { el: HTMLElement; spot: () => Spot; height: number; w: number; h: number; id?: string; person?: boolean; shown: boolean }

/** These two open as soon as the cat steps on the doorstep. The rest wait to be asked. */
const OPEN_DOORS = ['jobs', 'guildhall'];
const STROLL = 8.6;

/** Where the cat was left, so coming back out of a door puts it on that doorstep. */
let left: { save: SaveData; day: number; spot: Spot } | null = null;
let greeted = false;

/** The town as the player's story has made it. */
export function townFor(save: SaveData): Town {
  const f = save.flags;
  return openTown({
    season: storyMood(save, getCurrentPhase()).season ?? 'autumn',
    tier: save.chapter >= 4 ? 2 : save.chapter >= 2 ? 1 : 0,
    festival: !!getCurrentFestival(save.day, save),
    plague: !!f.ratPlagueStarted && !f.ratPlagueResolved,
    buried: !!f.longWinterStarted && !f.longWinterResolved,
    inquisition: !!f.inquisitionStarted && !f.inquisitionResolved,
  });
}

/**
 * Everything the player can press in the 3D town, on phone and laptop alike.
 * The signs are ordinary buttons laid over the picture, so they stay sharp and
 * work with a keyboard or a screen reader. Walking runs on Phaser's clock:
 * pausing or leaving town also stops the cat.
 */
export class TownWorld {
  private readonly root = document.getElementById('town-street')!;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly abort = new AbortController();
  private readonly keys = new Set<string>();
  private readonly wide = guildLayout().matches;
  private readonly visitDay: number;
  private readonly signs: HTMLElement;
  private readonly rand = seeded(17);
  private readonly rats: { x: number; z: number; goal: Spot; rest: number }[] = [];
  private tags: Tag[] = [];
  private target?: Walk;
  private bound = '';
  private lead!: CatSaveData;
  private lastView = '';
  private nearby = '';
  private hour: number;
  private phase = '';
  private clock = 0;
  private repaint = 0;
  private wander = 3;
  /** A doorstep the cat is already standing on. It must step away before that door opens by itself. */
  private standing = '';
  private readonly mast: number;
  /** Fixed panels that signs must keep clear of. */
  private panels: { x: number; y: number; w: number; h: number }[] = [];

  constructor(private readonly town: Town, private readonly save: SaveData, private readonly places: { id: string; name: string }[], private readonly actions: TownActions,
    /** Push of the thumb stick, right and down. */
    private readonly stick: () => { x: number; y: number } = () => ({ x: 0, y: 0 })) {
    this.visitDay = save.day;
    const jobs = openOffers(save);
    const work = (id: string) => {
      const name = this.name(id);
      const count = jobs.filter(j => destination(j) === name).length;
      return { name, count, label: `${name}${count ? `, ${count} job${count === 1 ? '' : 's'}` : ''}` };
    };
    const merchant = save.chapter >= 2 && save.day % 3 === 0;
    this.root.innerHTML = `
      <div class="street-heading"><span class="desk-label">Chapter ${save.chapter} · ${getChapterName(save.chapter)}</span>
        <h1>Market Square</h1></div>
      <div class="town-places">
        <button class="town-places-open" aria-expanded="false" aria-controls="town-places-list">Places ▾</button>
        <div id="town-places-list" role="group" aria-label="Places in town">${PLACES.map(p => {
          const { name, count, label } = work(p.id);
          return `<button data-place="${p.id}" aria-label="Go to ${label}">${name}${count ? ` <small>${count}</small>` : ''}</button>`;
        }).join('')}</div>
      </div>
      <div class="town-signs">${PLACES.map(p => {
        const { name, count, label } = work(p.id);
        return `<button class="town-tag" data-door="${p.id}" aria-label="${label}" title="Visit the ${label}" hidden>${name}${count ? ` · ${count} job${count === 1 ? '' : 's'}` : ''}</button>`;
      }).join('')}</div>
      ${merchant ? '<button class="town-tag street-merchant" title="Talk to the travelling merchant" hidden><span>Merchant</span></button>' : ''}
      <div class="street-cats"></div>
      <div class="street-walking" role="status"></div>`;
    this.signs = this.root.querySelector('.street-walking')!;
    this.mast = this.wide ? document.getElementById('status-bar')?.offsetHeight ?? 60 : 44;
    document.body.classList.add('town-3d');

    const mood = storyMood(save, (this.phase = getCurrentPhase()));
    this.hour = mood.time ?? 0;
    town.setMood(mood);
    town.still = this.reduced.matches;
    town.frame = this.wide ? { x: .45, y: .5 } : { x: .5, y: .59 };
    town.clearVisitors();
    this.refresh();
    if (save.flags.ratPlagueStarted && !save.flags.ratPlagueResolved) for (let i = 0; i < 5; i++) {
      const spot = town.nav.nearest(-8 + i * 4.4, i % 2 ? -2 : 9);
      this.rats.push({ ...spot, goal: spot, rest: i });
    }
    this.cast();
    // Start a new day in the square, where the strays are in view.
    if (left?.save !== save || left.day !== save.day) left = null;
    if (!left) town.lead.facing = 'east';
    town.place(left?.spot ?? SPAWN);
    this.standing = this.doorstep(1.7)?.id ?? '';
    if (!greeted) { greeted = true; town.arrive(); }
    if (!this.wide) this.hint();
    town.onFrame = () => this.pin();

    const { signal } = this.abort;
    this.root.addEventListener('click', this.click, { signal });
    window.addEventListener('keydown', this.key, { signal });
    window.addEventListener('keyup', this.release, { signal });
    window.addEventListener('blur', () => this.keys.clear(), { signal });
  }

  private name(id: string): string { return this.places.find(b => b.id === id)!.name; }

  destroy(): void {
    left = { save: this.save, day: this.visitDay, spot: { x: this.town.lead.x, z: this.town.lead.z } };
    this.abort.abort();
    this.town.onFrame = undefined;
    this.town.goal(null);
    this.root.replaceChildren();
    document.body.classList.remove('town-3d');
  }

  private hint(): void {
    this.signs.textContent = 'Tap to walk or visit · drag below to stroll';
    const timer = window.setTimeout(() => { if (!this.target && !this.nearby) this.signs.textContent = ''; }, 6000);
    this.abort.signal.addEventListener('abort', () => clearTimeout(timer));
  }

  // ── who is about ──
  refresh(): void {
    const save = this.save;
    this.lead = readyCats(save)[0] ?? save.cats.find(c => c.isPlayer) ?? save.cats[0];
    this.town.setLead(this.lead.breed);
    const friends = save.cats.filter(cat => cat !== this.lead && !save.stationedCats.some(s => s.catId === cat.id)).slice(0, 2);
    const strays = getAvailableRecruits(save).slice(0, 2);
    const view = `<div class="town-tag street-player"><span>${esc(this.lead.name)}</span></div>` + friends.map(cat =>
      `<button class="town-tag street-friend" data-friend="${esc(cat.id)}" title="Say hello to ${esc(cat.name)}" hidden><span>${esc(cat.name)}</span></button>`).join('') +
      strays.map(breed => {
        const cost = Math.floor(breed.recruitCost * getReputationRecruitModifier(save.reputationScore));
        const [skill, value] = Object.entries(breed.baseStats).sort((a, b) => b[1] - a[1])[0];
        return `<button class="town-tag street-stray" data-stray="${breed.id}" title="Meet the ${breed.name} · ${skill} ${value}" aria-label="Meet the stray ${breed.name}, ${cost} fish" hidden><span>${breed.name} · ${cost} fish</span></button>`;
      }).join('');
    if (view === this.lastView) return;
    const first = !this.lastView;
    this.lastView = view;
    this.root.querySelector('.street-cats')!.innerHTML = view;
    this.town.clearVisitors();
    friends.forEach((cat, i) => this.town.addVisitor(`friend:${cat.id}`, { breed: cat.breed }, FRIEND_SPOTS[i], i ? 'south' : 'west', i > 0));
    strays.forEach((breed, i) => this.town.addVisitor(`stray:${breed.id}`, { breed: breed.id }, STRAY_SPOTS[i], i ? 'west' : 'east'));
    if (!first) this.cast();
  }

  /** The merchant and the rats stay when the cats change. Then hang a tag on everyone. */
  private cast(): void {
    const { town } = this;
    const merchant = this.root.querySelector<HTMLElement>('.street-merchant');
    if (merchant) town.addVisitor('merchant', { picture: 'assets/sprites/guard.png', size: 2.1 }, MERCHANT_SPOT);
    this.rats.forEach((r, i) => town.addVisitor(`rat:${i}`, { picture: 'assets/sprites/rat.png', size: .95 }, r));
    const actor = (key: string) => town.visitors.find(v => v.key === key)!.actor;
    this.tags = [];
    const tag = (el: HTMLElement, spot: () => Spot, height: number, extra: Partial<Tag> = {}) => {
      el.hidden = false;
      this.tags.push({ el, spot, height, w: el.offsetWidth, h: el.offsetHeight, shown: true, ...extra });
    };
    tag(this.root.querySelector<HTMLElement>('.street-player')!, () => town.lead, .55, { person: true });
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-friend]')) { const a = actor(`friend:${el.dataset.friend}`); tag(el, () => a, .55, { person: true }); }
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-stray]')) { const a = actor(`stray:${el.dataset.stray}`); tag(el, () => a, .55, { person: true }); }
    if (merchant) tag(merchant, () => MERCHANT_SPOT, .9, { person: true });
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-door]')) {
      const p = PLACES.find(q => q.id === el.dataset.door)!;
      tag(el, () => p.door, p.sign, { id: p.id });
    }
  }

  /** The desks are drawn by other code and come and go, so look again now and then. */
  private measure(): void {
    this.panels = [];
    for (const el of [this.root.querySelector(this.wide ? '#town-places-list' : '.town-places-open'), this.root.querySelector('.town-places-open'), this.root.querySelector('.street-heading'), this.wide && document.querySelector('.square-note'), this.wide && document.querySelector('.square-crew')]) {
      const r = el ? el.getBoundingClientRect() : null;
      if (r?.width) this.panels.push({ x: r.x - 4, y: r.y - 4, w: r.width + 8, h: r.height + 8 });
    }
  }

  // ── going places ──
  visit(id: string, job = false): void {
    const p = PLACES.find(q => q.id === id)!;
    this.walk(p.door, () => this.arrive(id), this.name(id), job);
    this.bound = id;
    this.town.goal(p.door, 1.1);
    this.root.querySelector(`[data-door="${id}"]`)?.classList.add('destination');
  }

  private arrive(id: string): void {
    this.standing = id;
    this.actions.enter(id);
  }

  private walk(to: Spot, then?: () => void, name = '', job = false): void {
    this.reset();
    this.fold();
    const { town } = this;
    const way = town.nav.route(town.lead, to);
    let length = 0;
    way.reduce((a: Spot, b) => { length += Math.hypot(b.x - a.x, b.z - a.z); return b; }, town.lead);
    // Any errand takes about three seconds at most, however far the door is.
    this.target = { way, then, job, pace: job ? Math.min(20, Math.max(11, length / 2.5)) : name ? Math.min(17, Math.max(9.5, length / 3)) : 9.5 };
    if (name) this.signs.textContent = `${this.lead.name} → ${name}`;
    else town.goal(way[way.length - 1], .6);
  }

  private reset(): void {
    this.target = undefined;
    this.bound = '';
    this.nearby = '';
    this.signs.textContent = '';
    this.town.goal(null);
    this.root.querySelector('.destination')?.classList.remove('destination');
    this.keys.clear();
  }

  private fold(open = false): void {
    this.root.querySelector('.town-places')?.classList.toggle('open', open);
    this.root.querySelector('.town-places-open')?.setAttribute('aria-expanded', String(open));
  }

  private click = (event: MouseEvent): void => {
    if (this.root.inert || this.target?.job) return;
    const btn = (event.target as HTMLElement).closest('button');
    if (!btn) { this.tap(event.clientX, event.clientY); return; }
    const { door, place, stray, friend } = btn.dataset;
    if (btn.classList.contains('town-places-open')) this.fold(!btn.parentElement!.classList.contains('open'));
    else if (door ?? place) this.visit((door ?? place)!);
    else if (btn.classList.contains('street-merchant')) this.walk({ x: MERCHANT_SPOT.x - 1.3, z: MERCHANT_SPOT.z + .5 }, () => eventBus.emit('show-merchant-overlay'), 'Merchant');
    else {
      const key = stray ? `stray:${stray}` : `friend:${friend}`;
      const actor = this.town.visitors.find(v => v.key === key)?.actor;
      if (!actor) return;
      const cat = this.save.cats.find(c => c.id === friend);
      const side = this.town.lead.x < actor.x ? -1 : 1;
      this.walk({ x: actor.x + side * 1.9, z: actor.z + .3 }, () => {
        const { right } = Town.screen(actor.x - this.town.lead.x, actor.z - this.town.lead.z);
        this.town.lead.facing = right > 0 ? 'east' : 'west';
        if (!actor.sitting) actor.facing = right > 0 ? 'west' : 'east';
        if (stray) eventBus.emit('recruit-cat', stray);
        if (cat) this.actions.greet(cat);
      }, cat?.name ?? 'Stray');
    }
  };

  /** A press on the picture itself: a building, or a spot on the ground. */
  tap(windowX: number, windowY: number): void {
    if (this.root.inert || this.target?.job) return;
    this.fold();
    const hit = this.town.pick(windowX, windowY);
    if (hit?.place) this.visit(hit.place.id);
    else if (hit) this.walk(hit.spot);
  }

  private key = (event: KeyboardEvent): void => {
    if (this.root.inert || this.target?.job || document.querySelector('.day-transition-overlay, .narrative-overlay') || event.metaKey || event.altKey || event.ctrlKey ||
        (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable]'))) return;
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key)) {
      event.preventDefault();
      if (this.target) this.reset();
      if (event.target instanceof HTMLButtonElement) event.target.blur();
      this.keys.add(key);
    } else if ((key === 'enter' || key === ' ') && !(event.target instanceof HTMLButtonElement) && !event.repeat) {
      event.preventDefault();
      this.visit(this.closest().id);
    }
  };
  private release = (event: KeyboardEvent): void => { this.keys.delete(event.key.toLowerCase()); };

  private distance(p: Place): number { return Math.hypot(p.door.x - this.town.lead.x, p.door.z - this.town.lead.z); }
  private closest(): Place { return PLACES.reduce((best, p) => this.distance(p) < this.distance(best) ? p : best); }
  private doorstep(reach: number): Place | null { const p = this.closest(); return this.distance(p) < reach ? p : null; }

  /** Walking by hand: name the door within reach, and open the two that open by themselves. */
  private feelForDoors(): void {
    const here = this.doorstep(3.4);
    if (this.standing && this.standing !== this.doorstep(1.7)?.id) this.standing = '';
    if ((here?.id ?? '') !== this.nearby) {
      this.root.querySelector('.destination')?.classList.remove('destination');
      this.nearby = here?.id ?? '';
      const door = here && this.root.querySelector<HTMLElement>(`[data-door="${here.id}"]`);
      door?.classList.add('destination');
      this.signs.textContent = door ? `Enter · ${door.getAttribute('aria-label')}` : '';
    }
    const step = this.doorstep(.95);
    if (step && OPEN_DOORS.includes(step.id) && this.standing !== step.id) { this.reset(); this.rest(); this.arrive(step.id); }
  }

  private rest(): void { this.town.lead.walking = false; }

  // ── time ──
  update(delta: number): void {
    const step = Math.min(delta, 50) / 1000;
    this.tellTime(step);
    if (this.target?.job && isPaused()) { this.rest(); return; }
    if (this.root.inert && !this.target?.job) {
      if (this.keys.size || this.target || this.nearby) this.reset();
      this.rest();
      return;
    }
    this.stir(step);
    const { lead, nav } = this.town;
    const goal = this.target;
    if (goal) {
      let reach = this.reduced.matches ? Infinity : goal.pace * Math.min(delta, 200) / 1000;
      while (reach > 0 && goal.way.length) {
        const next = goal.way[0];
        const dx = next.x - lead.x;
        const dz = next.z - lead.z;
        const d = Math.hypot(dx, dz);
        const f = d <= reach ? 1 : reach / d;
        lead.x += dx * f;
        lead.z += dz * f;
        this.face(dx, dz);
        reach -= d;
        if (f === 1) goal.way.shift();
      }
      lead.walking = goal.way.length > 0;
      this.town.pace = goal.pace * 1.35;
      if (!lead.walking) {
        this.reset();
        if (goal.then) goal.then();
        else this.feelForDoors();
      }
      return;
    }
    const down = (arrow: string, key: string) => Number(this.keys.has(arrow) || this.keys.has(key));
    const thumb = this.stick();
    let right = down('arrowright', 'd') - down('arrowleft', 'a') + thumb.x;
    let up = down('arrowup', 'w') - down('arrowdown', 's') - thumb.y;
    const push = Math.hypot(right, up);
    if (push < .05) { this.rest(); return; }
    if (push > 1) { right /= push; up /= push; }
    const go = Town.ground(right, up);
    const x = lead.x + go.x * STROLL * step;
    const z = lead.z + go.z * STROLL * step;
    const from = { x: lead.x, z: lead.z };
    // Slide along whatever is in the way rather than stopping dead.
    if (nav.free(x, z)) { lead.x = x; lead.z = z; }
    else if (nav.free(x, lead.z) && Math.abs(go.x) > .15) lead.x = x;
    else if (nav.free(lead.x, z) && Math.abs(go.z) > .15) lead.z = z;
    else if (!nav.free(lead.x, lead.z)) Object.assign(lead, nav.nearest(lead.x, lead.z));
    this.face(go.x, go.z);
    lead.walking = Math.hypot(lead.x - from.x, lead.z - from.z) > .002;
    this.town.pace = 5 + Math.min(1, push) * 7;
    this.feelForDoors();
  }

  private face(dx: number, dz: number): void {
    const { right, up } = Town.screen(dx, dz);
    this.town.lead.look(right, up);
  }

  /** The light follows the clock slowly, so an afternoon slides into dusk. */
  private tellTime(step: number): void {
    this.clock -= step;
    if (this.clock <= 0) { this.clock = 1; this.phase = getCurrentPhase(); this.measure(); }
    const mood = storyMood(this.save, this.phase);
    const goal = mood.time ?? 0;
    if (goal === this.hour) return;
    this.hour += Math.sign(goal - this.hour) * Math.min(Math.abs(goal - this.hour), step * .05);
    this.repaint -= step;
    if (this.repaint > 0 && this.hour !== goal) return;
    this.repaint = .16;
    this.town.setMood({ ...mood, time: this.hour });
  }

  /** Small lives: strays look about, a friend strolls, rats skitter. */
  private stir(step: number): void {
    if (this.reduced.matches) return;
    this.wander -= step;
    if (this.wander < 0) {
      this.wander = 2.5 + this.rand() * 3;
      const strays = this.town.visitors.filter(v => v.key.startsWith('stray:'));
      const who = strays[Math.floor(this.rand() * strays.length)];
      if (who) who.actor.facing = (['east', 'west', 'south'] as const)[Math.floor(this.rand() * 3)];
    }
    this.rats.forEach((r, i) => {
      const actor = this.town.visitors.find(v => v.key === `rat:${i}`)?.actor;
      if (!actor) return;
      if ((r.rest -= step) < 0) {
        r.rest = 1.6 + this.rand() * 3;
        r.goal = this.town.nav.nearest(r.x + (this.rand() - .5) * 8, r.z + (this.rand() - .5) * 6);
        if (!this.town.nav.clear(r, r.goal)) r.goal = { x: r.x, z: r.z };
      }
      const dx = r.goal.x - r.x;
      const dz = r.goal.z - r.z;
      const d = Math.hypot(dx, dz);
      if (d > .02) { const f = Math.min(1, 7 * step / d); r.x += dx * f; r.z += dz * f; }
      actor.x = r.x;
      actor.z = r.z;
      if (Math.abs(dx) > .05) actor.mesh.scale.x = Math.abs(actor.mesh.scale.x) * (dx > 0 ? 1 : -1);
    });
  }

  // ── signs ──
  /** Move every button to its spot in the picture. Runs once per drawn frame. */
  private pin(): void {
    const { town } = this;
    const { lead } = town;
    const active = this.bound || this.nearby;
    const taken = [...this.panels];
    const rank = (t: Tag) => t.el.classList.contains('street-player') ? -2 : t.id && t.id === active ? -1 : Math.hypot(t.spot().x - lead.x, t.spot().z - lead.z) + (t.person ? 0 : 1);
    const bottom = window.innerHeight - (this.wide ? 0 : 84);
    for (const tag of [...this.tags].sort((a, b) => rank(a) - rank(b))) {
      const spot = tag.spot();
      const p = town.project(spot, tag.height);
      const top = tag.person ? p.y - tag.h / 2 : p.y - tag.h;
      const box = { x: p.x - tag.w / 2, y: top, w: tag.w, h: tag.h };
      const middle = p.x > 0 && p.x < window.innerWidth;
      // A sign by the edge leans in, so its name can always be read.
      if (tag.id) box.x = Math.max(6, Math.min(window.innerWidth - tag.w - 6, box.x));
      const near = this.wide || rank(tag) < 15;
      const show = !p.behind && near && middle && box.y > this.mast + 4 && box.y + 20 < bottom &&
        // Names never pile up: the closer one wins.
        (rank(tag) === -2 || !taken.some(t => t.x < box.x + box.w && box.x < t.x + t.w && t.y < box.y + box.h && box.y < t.y + t.h));
      if (show !== tag.shown) { tag.shown = show; tag.el.hidden = !show; }
      if (!show) continue;
      if (!tag.el.classList.contains('street-player')) taken.push(box);
      tag.el.style.transform = `translate(${Math.round(box.x)}px,${Math.round(box.y)}px)`;
    }
  }
}
