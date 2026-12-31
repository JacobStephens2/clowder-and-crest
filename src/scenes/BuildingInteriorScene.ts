import Phaser from 'phaser';
import { eventBus } from '../utils/events';
import { DPR, GAME_WIDTH, GAME_HEIGHT } from '../utils/constants';
import { playSfx } from '../systems/SfxManager';
import { getCurrentPhase } from '../systems/DayTimer';
import { TouchJoystick } from '../ui/touchJoystick';
import { getGameState, getWorkedCatIds } from '../main';
import { mountStage } from '../world3d/mount';
import { DEFAULT_MOOD } from '../world3d/mood';
import { storyMood } from '../world3d/storyMood';
import { world3d } from '../world3d/engine';
import { INTERIORS } from '../world3d/interiors';
import type { Room } from '../world3d/interiors/room';
import '../world3d/interiors/panel.css';

// Building interior scene — a single scene that renders the inside
// of any town-map building based on the buildingId passed in init
// data. Per user feedback (2026-04-08): "make each building on the
// map a place the player can enter to view a new scene that is
// inside that building." This is the v1 implementation: themed
// background tint, building name, short prose description, optional
// "Start accepted job" affordance, and an Exit button that walks
// the player back to the town map.
//
// Future iterations can expand any single building into its own
// dedicated scene class — the routing in TownMapScene.enterBuilding
// can dispatch to the more specific scene before falling through to
// this generic one.

interface BuildingDescription {
  title: string;
  prose: string;
  bgColor: number;
  accentColor: number;
}

const BUILDING_INTERIORS: Record<string, BuildingDescription> = {
  cathedral: {
    title: 'The Cathedral',
    prose: 'Stone arches lift toward shadow. Candles gutter in iron sconces. The pews are cool, the air is older than memory, and a cat could nap behind the altar for a week before anyone noticed.',
    bgColor: 0x1a1820,
    accentColor: 0xbfa8d8,
  },
  castle: {
    title: 'The Castle Hall',
    prose: 'Tapestries hang heavy along the walls. Footsteps ring on slate. Guards nod as you slip past — most of them know whose hall this really is, even if the lord doesn\u2019t.',
    bgColor: 0x1c1a18,
    accentColor: 0xc4956a,
  },
  tavern: {
    title: 'The Tavern',
    prose: 'Hearth-smoke and stew. A bard fingers a cittern in the corner. Travelers leave fish scraps on the floor and gossip leaks from every booth — the kind of place where a watchful cat learns the shape of the town.',
    bgColor: 0x201810,
    accentColor: 0xdda055,
  },
  market: {
    title: 'The Market Stalls',
    prose: 'Crates of spice, sacks of grain, baskets of fish on ice. Merchants haggle in three languages. Climb a roof beam and the whole town opens up below you.',
    bgColor: 0x1a1c14,
    accentColor: 0xddc878,
  },
  docks: {
    title: 'The Docks',
    prose: 'Salt air. Nets drying on weathered posts. Gulls argue over scraps the fishermen toss aside. The patient cat eats well here — and learns which boats come back light, and which come back heavy.',
    bgColor: 0x141a20,
    accentColor: 0x8bb3d8,
  },
  mill: {
    title: 'The Mill',
    prose: 'The great wheel grinds slow against the stream. Flour dust hangs in the slanting light. Mice live in the walls and know — every one of them — to fear the patrol cats who hunt this floor.',
    bgColor: 0x1a1814,
    accentColor: 0xc4a878,
  },
  // Only the miniature has a workshop to walk into: with the flat look the
  // carpenter's door opens the furniture shop straight away.
  carpenter: {
    title: 'The Carpenter\u2019s Shop',
    prose: 'Pine and glue, and curls of shaving that drift against the skirting. Half the furniture in the guildhall was a plank in here once. The other half still is.',
    bgColor: 0x1a201c,
    accentColor: 0xd8a468,
  },
};

export class BuildingInteriorScene extends Phaser.Scene {
  private buildingId = '';
  private room: Room | null = null;
  private card: HTMLElement | null = null;
  private way: HTMLButtonElement | null = null;
  private cardTimer = 0;
  /** When the opening words appeared; 0 once they have made way for the room. */
  private opened = 0;
  private phase = '';
  private keys: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key> | null = null;
  private stick: TouchJoystick | null = null;

  constructor() {
    super({ key: 'BuildingInteriorScene' });
  }

  init(data: { buildingId?: string }): void {
    this.buildingId = data?.buildingId ?? 'cathedral';
  }

  create(): void {
    const interior = BUILDING_INTERIORS[this.buildingId] ?? BUILDING_INTERIORS.cathedral;

    this.cameras.main.setBackgroundColor(interior.bgColor);
    this.cameras.main.setZoom(DPR);
    this.cameras.main.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.cameras.main.fadeIn(280, 10, 9, 8);

    if (this.enterRoom(interior)) return;

    // Soft vignette via concentric translucent ovals — sells the
    // "you are inside a stone room" feel without needing per-building
    // sprite art. Future iterations can replace this with a real
    // background image per building.
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    this.add.ellipse(cx, cy, GAME_WIDTH * 1.4, GAME_HEIGHT * 1.4, 0x000000, 0.35);
    this.add.ellipse(cx, cy, GAME_WIDTH * 0.85, GAME_HEIGHT * 0.85, interior.bgColor, 0.4);

    // Drifting dust motes — same atmosphere trick the guildhall and
    // room scenes use, scaled to the interior color palette.
    for (let i = 0; i < 8; i++) {
      const mote = this.add.circle(
        Math.random() * GAME_WIDTH,
        100 + Math.random() * 500,
        1 + Math.random(),
        interior.accentColor,
        0.12 + Math.random() * 0.08,
      );
      this.tweens.add({
        targets: mote,
        x: mote.x + 20 + Math.random() * 40,
        y: mote.y - 8 + Math.random() * 18,
        alpha: 0,
        duration: 4000 + Math.random() * 3000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Title
    this.add.text(cx, 110, interior.title, {
      fontFamily: 'Georgia, serif',
      fontSize: '24px',
      color: '#c4956a',
    }).setOrigin(0.5);
    this.add.rectangle(cx, 138, 200, 1, 0x6b5b3e, 0.6);

    // Prose body — wrapped, italic, accent-tinted to match the room.
    this.add.text(cx, 230, interior.prose, {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      color: '#bfa688',
      align: 'center',
      wordWrap: { width: GAME_WIDTH - 60 },
      lineSpacing: 4,
    }).setOrigin(0.5, 0);

    // Exit button — returns to the town map. Tap-anywhere also exits
    // so the player has a low-friction escape from any spot on screen.
    const exitY = GAME_HEIGHT - 90;
    const exitBg = this.add.rectangle(cx, exitY, 180, 44, 0x2a2520, 0.95)
      .setStrokeStyle(2, 0x6b5b3e);
    this.add.text(cx, exitY, 'Step back outside', {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      color: '#c4956a',
    }).setOrigin(0.5);
    exitBg.setInteractive({ useHandCursor: true });
    exitBg.on('pointerdown', () => this.exit());

    // Tap anywhere on the upper portion of the screen also exits —
    // for players who don't think to look for a button. Excludes the
    // text area so they can read without dismissing.
    const tapZone = this.add.zone(cx, GAME_HEIGHT - 30, GAME_WIDTH, 60).setOrigin(0.5);
    tapZone.setInteractive();
    tapZone.on('pointerdown', () => this.exit());

    eventBus.emit('show-ui');
    eventBus.emit('set-active-tab', 'town');

    this.events.once('shutdown', () => {
      this.tweens.killAll();
      this.input.removeAllListeners();
    });
  }

  // ── the miniature ──
  private outdoors() {
    const save = getGameState();
    this.phase = getCurrentPhase();
    return { ...DEFAULT_MOOD, ...(save ? storyMood(save, this.phase) : {}) };
  }

  /** Build the furnished room. False means the plain page should be drawn instead. */
  private enterRoom(interior: BuildingDescription): boolean {
    this.room = null;
    this.stick = null;
    const build = INTERIORS[this.buildingId];
    if (!build) return false;
    // The same cat that walked here across the town map, and whoever else is free.
    const save = getGameState();
    const worked = getWorkedCatIds();
    const free = (save?.cats ?? []).filter(c => !worked.has(c.id) && !save!.stationedCats.some(s => s.catId === c.id));
    const lead = free[0] ?? save?.cats.find(c => c.isPlayer);
    const others = free.filter(c => c !== lead);
    // Each building gets different company, and the company changes daily.
    const turn = (save?.day ?? 0) + Object.keys(INTERIORS).indexOf(this.buildingId) * 2;
    const visitors = others.length ? [0, 1].slice(0, others.length).map(i => others[(turn + i) % others.length]) : [];
    let room: Room | null = null;
    const stage = mountStage(this, () => {
      room = build(this.outdoors()).build({ lead: lead?.breed ?? 'wildcat', visitors }, interior.title);
      return room.stage;
    });
    if (!stage || !room) return false;
    const here: Room = room;
    this.room = here;
    here.onFind = spot => {
      this.say(spot.name, spot.line);
      playSfx(spot.pose === 'sleep' ? 'purr' : 'tap', 0.22);
      if (spot.act === 'shop') this.time.delayedCall(1500, () => { if (!this.busy()) eventBus.emit('show-furniture-shop'); });
    };
    here.onLeave = () => this.exit();

    this.card = document.createElement('div');
    this.card.className = 'place-line';
    this.card.setAttribute('role', 'status');
    document.getElementById('overlay-layer')?.appendChild(this.card);
    this.say(interior.title, interior.prose, 11000);
    this.opened = this.time.now;

    this.stick = new TouchJoystick(this, { homeX: GAME_WIDTH / 2, homeY: 660, activationMinY: 560, cooldownMs: 120, onMoveTick: () => {} });
    // A page button, because canvas lettering turns to crumbs on a small laptop.
    this.way = document.createElement('button');
    this.way.className = 'place-exit';
    this.way.textContent = 'Step back outside';
    this.way.addEventListener('click', () => this.exit());
    document.getElementById('overlay-layer')?.appendChild(this.way);
    this.stick.bringToTop();

    // A tap walks; a drag is the joystick. They are told apart when the finger lifts.
    let from: { x: number; y: number } | null = null;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => { from = over.length || this.busy() ? null : { x: p.x, y: p.y }; });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!from || Math.hypot(p.x - from.x, p.y - from.y) > 12 * DPR) return;
      from = null;
      const at = world3d.toWindow(p.worldX, p.worldY);
      here.tap(at.x, at.y);
    });
    this.keys = this.input.keyboard?.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D' }) as typeof this.keys ?? null;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.getElementById('pause-screen')) return;
      const close = document.querySelector<HTMLButtonElement>('#overlay-layer :is(.menu-overlay, .panel:not(.hidden)) .panel-close');
      if (close) close.click();
      else if (!this.busy()) this.exit();
    };
    window.addEventListener('keydown', escape);

    eventBus.emit('show-ui');
    eventBus.emit('set-active-tab', 'town');
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', escape);
      window.clearTimeout(this.cardTimer);
      this.card?.remove();
      this.card = null;
      this.way?.remove();
      this.way = null;
      this.room = null;
      this.tweens.killAll();
      this.input.keyboard?.removeAllKeys(true);
      this.input.removeAllListeners();
    });
    return true;
  }

  /** True while a shop, menu, story or the pause screen covers the room. A stopped
   *  day clock is no sign of that: it stands still all through a day of rest. */
  private busy(): boolean {
    return !!document.querySelector('#pause-screen, #overlay-layer > :not(#status-bar, #bottom-bar, .hidden, .toast, .place-line, .place-exit), .narrative-overlay, .day-transition-overlay');
  }

  private say(name: string, line: string, linger = 7000): void {
    if (!this.card) return;
    const title = document.createElement('b');
    title.textContent = name;
    this.card.replaceChildren(title, line);
    this.opened = 0;
    this.card.classList.add('open');
    window.clearTimeout(this.cardTimer);
    this.cardTimer = window.setTimeout(() => this.card?.classList.remove('open'), linger);
  }

  update(): void {
    const room = this.room;
    if (!room) return;
    const k = this.keys;
    const held = this.busy();
    const on = (...names: (keyof NonNullable<typeof k>)[]) => (!held && k && names.some(n => k[n].isDown) ? 1 : 0);
    const stick = !held && this.stick?.isActive ? this.stick.currentDir : { dr: 0, dc: 0 };
    room.push.x = on('right', 'd') - on('left', 'a') || stick.dc;
    room.push.z = on('down', 's') - on('up', 'w') || stick.dr;
    if (this.way) {
      this.way.hidden = held;
      if (this.card) this.card.hidden = held;
      const at = world3d.toWindow(GAME_WIDTH / 2, GAME_HEIGHT - 90);
      Object.assign(this.way.style, { left: `${at.x}px`, top: `${at.y}px` });
    }
    // Setting off means the opening words have been read, or never will be.
    if (this.opened && room.cat.walking && this.time.now - this.opened > 2500) { this.opened = 0; this.card?.classList.remove('open'); }
    if (getCurrentPhase() !== this.phase) room.relight(this.outdoors());
  }

  private exit(): void {
    playSfx('tap', 0.3);
    eventBus.emit('navigate', 'TownMapScene');
  }
}
