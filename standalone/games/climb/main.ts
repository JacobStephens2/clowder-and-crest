import './climb.css';
import { launch } from '../../shell/shell';
import { BREEDS, CATS, Climb, type Breed, type Event } from './rules';
import { CHAPTERS, climb, CLIMBS, endless, PARS } from './climbs';
import { LOOKS, View } from './view';
import bell from '../../../public/assets/sfx/bell_chime.mp3';
import fish from '../../../public/assets/sfx/fish_earn.mp3';
import splash from '../../../public/assets/sfx/fish_splash_catch.mp3';
import sparkle from '../../../public/assets/sfx/sparkle.mp3';
import bark from '../../../public/assets/sfx/bark.mp3';
import thunder from '../../../public/assets/sfx/thunder.mp3';

const faces = import.meta.glob<string>('../../../public/assets/sprites/*/east.png', { eager: true, query: '?url', import: 'default' });
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '', parent?: Element): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (className) e.className = className; e.textContent = text; parent?.append(e); return e; };

/** A lullaby in five notes: steps above the root, one every quarter second, 0 = rest. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const TUNE = [5, 0, 7, 6, 0, 5, 3, 0, 4, 0, 5, 3, 0, 2, 1, 0, 5, 0, 7, 8, 0, 7, 6, 0, 5, 4, 3, 0, 1, 0, 0, 0];
const BASS = [0, 0, -4, -4, -7, -7, -5, -5];
const ROOTS = [294, 262, 247, 311, 233, 294];
const note = (root: number, k: number) => root * 2 ** ((SCALE[((k % SCALE.length) + SCALE.length) % SCALE.length]) / 12);

/** What to say the first time something new comes into view. */
const NEWS: Record<number, [touch: string, keys: string]> = {
  0: ['Tap to leap. Hold to leap higher.', 'Press Space to leap. Hold it to leap higher.'],
  1: ['Tap again in the air for a second leap.', 'Press again in the air for a second leap.'],
  2: ['On a wall, tap to leap off it.', 'On a wall, press to leap off it.'],
  3: ['Tap just before an awning: a great bounce.', 'Press just before an awning: a great bounce.'],
};
const NIGHTS = [0, 1, 3, 4, 2, 5];

void launch({
  id: 'belfry', title: 'Up the Belfry', tagline: 'The river is rising. Ring the bells!',
  how: { touch: 'Tap to leap. Hold to leap higher.', keys: 'Space to leap. Hold to go higher.' },
  sounds: { bell, fish, splash, sparkle, bark, thunder },
  create(host) {
    const { store, sound, input } = host;
    const stars = store.get<number[]>('stars', []);
    let at = Math.min(CLIMBS.length - 1, store.get('at', 0));
    let night = false;
    let purse = store.get('fish', 0);
    let breed = store.get<Breed>('cat', 'wildcat');
    if (!CATS[breed]) breed = 'wildcat';
    let high = store.get('high', 0);
    let losses = 0;
    let seed = 1 + (Date.now() % 100000);
    const view = new View();
    view.shake = host.reduced ? 0 : 1;

    let game!: Climb;
    let more: ((y: number) => boolean) | null = null;
    let was = { x: 0, y: 0 };
    /** Presses that have not reached the rules yet: none is ever dropped. */
    let presses = 0, action = false, gift = 0;
    let pace = 1, owed = 0, still = 0, ended = 0, beat = 0, chain = 0, stretch = 0, phase = 0, beaten = false;
    let hinted = '', idle = 0;
    const done = () => stars.filter(Boolean).length;
    const open = () => Math.min(CLIMBS.length, done() + 1);
    const total = () => game.plan.items.reduce((n, i) => n + (i.kind === 'fish' ? 1 : 0), 0);
    let fishes = 0;

    const start = () => {
      ended = 0; pace = 1; owed = 0; still = 0; presses = 0; chain = 0; stretch = 0; phase = 0; beaten = false;
      if (night) {
        const e = endless(seed++);
        more = e.more; game = new Climb(e.plan, breed);
        view.begin(game, LOOKS[0]);
      } else {
        more = null;
        const plan = climb(at);
        // After a few splashes the river takes pity, without a word about it.
        plan.flow *= 1 - Math.min(.4, Math.max(0, losses - 1) * .08);
        game = new Climb(plan, breed);
        view.begin(game, LOOKS[CLIMBS[at].chapter]);
      }
      fishes = total();
      was = { x: game.cat.x, y: game.cat.y };
    };

    // ── how high, how close the water: a thin line at the edge ──
    const track = make('div', 'track', '', document.querySelector('.ui')!);
    const wet = make('i', '', '', track), me = make('b', '', '', track);
    const panel = make('div', 'panel', '', document.querySelector('.ui')!);
    panel.hidden = true;
    const shut = () => { panel.hidden = true; };
    const sheet = (title: string) => { panel.replaceChildren(); panel.hidden = false; make('h2', '', title, panel); return panel; };
    const back = () => { const b = make('button', 'small', 'Back', panel); b.addEventListener('click', shut); (panel.querySelector<HTMLElement>('.now') ?? b).focus({ preventScroll: true }); };
    panel.addEventListener('click', e => e.stopPropagation());
    const pick = (n: number) => { shut(); night = n < 0; if (n >= 0) { at = n; store.set('at', at); } losses = 0; chosen = true; host.go(); };
    let chosen = false;
    const climbs = () => {
      sheet('Climbs');
      const grid = make('div', 'grid', '', panel);
      CLIMBS.forEach((c, n) => {
        if (!n || CLIMBS[n - 1].chapter !== c.chapter) make('h3', '', CHAPTERS[c.chapter].name, grid);
        const b = make('button', n === at && !night ? 'now' : '', String(n + 1), grid);
        b.disabled = n >= open();
        b.setAttribute('aria-label', `Climb ${n + 1}, ${c.name}`);
        const s = make('small', '', '', b);
        for (const bit of [1, 2, 4]) make((stars[n] ?? 0) & bit ? 'span' : 's', '', '★', s);
        b.addEventListener('click', () => pick(n));
      });
      back();
    };
    const cats = () => {
      sheet('Cats');
      make('p', '', `${purse} fish caught so far`, panel);
      const row = make('div', 'cats', '', panel);
      for (const b of BREEDS) {
        const t = CATS[b], has = purse >= t.price;
        const e = make('button', b === breed ? 'now' : '', '', row);
        const face = make('img', '', '', e); face.src = faces[`../../../public/assets/sprites/${b}/east.png`]; face.alt = '';
        make('strong', '', has ? t.name : '?', e); make('span', '', has ? t.gift : `At ${t.price} fish`, e);
        e.disabled = !has;
        e.addEventListener('click', () => { breed = b; store.set('cat', b); start(); cats(); });
      }
      back();
    };

    // ── hands ──
    const press = () => { presses++; };
    input.onDown = press;
    input.onDirection = press;
    input.onAction = down => { action = down; if (down) press(); };

    const sing = (e: Event) => {
      const root = ROOTS[night ? phase % 6 : CLIMBS[at].chapter];
      switch (e.type) {
        case 'leap': sound.tone(300, 520, .13, .09, 'sine'); break;
        case 'kick': sound.tone(380, 700, .13, .1, 'sine'); break;
        case 'hop': sound.tone(520, 880, .14, .08, 'sine'); break;
        // Every landing plays the next note of the way up.
        case 'land': case 'grab': chain++; sound.tone(note(root, chain % 11), undefined, .22, .055); break;
        case 'bounce': sound.tone(200, 640, .24, .13); break;
        case 'super': sound.tone(200, 980, .34, .16); sound.play('sparkle', { volume: .5, rate: 1.2 }); host.say('Great bounce!', 'good'); break;
        case 'ring': chain += 2; sound.play('bell', { volume: .5, rate: 2 ** (SCALE[chain % 6] / 12) * 1.25 }); break;
        case 'fish': sound.play('fish', { volume: .5, rate: 1 + game.caught * .06 }); break;
        case 'bump': sound.tone(240, 90, .25, .16, 'square'); if (near('dog')) sound.play('bark', { volume: .5 }); break;
        case 'zap': sound.play('thunder', { volume: .6 }); break;
        case 'crack': sound.tone(140, 70, .2, .1, 'sawtooth'); break;
        case 'board': sound.tone(700, 900, .1, .06, 'sine'); sound.tone(500, 640, .2, .05, 'sine'); break;
        case 'saved': sound.play('splash', { volume: .8, rate: 1.2 }); host.say('Lucky!', 'good'); break;
        case 'flail': sound.tone(260, 200, .08, .04, 'sine'); break;
        case 'splash': sound.play('splash', { volume: .9 }); break;
        case 'puff': sound.tone(120, 260, .4, .04, 'sine'); break;
        case 'won': sound.play('bell', { volume: 1, rate: .62 }); sound.play('bell', { volume: .6, rate: .93 }); break;
        default:
      }
    };
    const near = (kind: string) => game.plan.items.some((i, id) => i.kind === kind && Math.abs(i.y - game.cat.y) < 3 && Math.abs(game.x(id) - game.cat.x) < 3);

    const music = () => {
      // One soft plucked note at a time, quicker when the water is near.
      const close = game.plan.flow && game.started && game.cat.y - game.water < 5.5;
      if (--beat % (close ? 12 : 16) !== 0) return;
      stretch++;
      const root = ROOTS[night ? phase % 6 : CLIMBS[at].chapter];
      const k = TUNE[stretch % TUNE.length];
      if (k) sound.tone(note(root, k), undefined, .5, .02, 'triangle');
      if (stretch % 4 === 0) sound.tone(root / 2 * 2 ** (BASS[(stretch >> 2) % BASS.length] / 12), undefined, .9, .035, 'sine');
      if (close) sound.tone(80, 60, .16, .1, 'sine');
    };

    const win = () => {
      const secs = game.t / 60;
      const first = !stars[at];
      const all = game.caught >= fishes, quick = secs <= PARS[at];
      const got = 1 | (all ? 2 : 0) | (quick ? 4 : 0);
      stars[at] = (stars[at] ?? 0) | got; store.set('stars', stars);
      const joined = earn(game.caught);
      const last = at === CLIMBS.length - 1;
      const lines = [`${all ? 'All' : `${game.caught} of`} ${fishes} fish${all ? ' ✓' : ''}`, `${secs.toFixed(1)} s ${quick ? '✓' : `(star at ${PARS[at]} s)`}`];
      if (joined) lines.unshift(`${CATS[joined].name} joins you! ${CATS[joined].gift}.`);
      const chapter = CLIMBS[at].chapter;
      const turn = !last && CLIMBS[at + 1].chapter !== chapter;
      host.over({
        won: true, stars: [1, 2, 4].filter(b => got & b).length, lines, joy: !!joined || (first && (last || turn)),
        title: last ? 'The town is awake!' : turn && first ? `${CHAPTERS[chapter].name} is safe!` : 'Ding dong!',
        next: last ? 'Night climb' : 'Next climb',
      });
      losses = 0;
      if (last) night = true; else at++;
      store.set('at', at);
    };
    /** Fish go into the purse; a new cat may come for them. */
    const earn = (n: number): Breed | null => {
      const before = purse; purse += n; store.set('fish', purse);
      const joined = BREEDS.find(b => CATS[b].price > before && CATS[b].price <= purse) ?? null;
      if (joined) { breed = joined; store.set('cat', joined); }
      return joined;
    };
    const fell = () => {
      const h = Math.floor(game.best);
      const record = h > high;
      if (record) { high = h; store.set('high', high); }
      const joined = earn(game.caught);
      const lines = [record ? 'Your highest yet!' : `Your best: ${high} m`, `${game.caught} fish`];
      if (joined) lines.unshift(`${CATS[joined].name} joins you! ${CATS[joined].gift}.`);
      host.over({ won: false, title: `${h} m`, lines, next: 'Climb again', joy: !!joined });
    };

    const hint = () => {
      let text = '';
      if (!night && !ended) {
        const say = NEWS[at]?.[matchMedia('(pointer: coarse)').matches ? 0 : 1];
        if (say && (at !== 2 || game.cat.wall || game.t < 200) && game.t < (at ? 420 : 520)) text = say;
      }
      if (text !== hinted) { hinted = text; host.hint(text || null); }
    };

    start();
    const self = {
      stage: view.stage,
      tray: () => done() ? [{ label: 'Climbs', act: climbs }, { label: 'Cats', act: cats }, ...(done() > 2 ? [{ label: high ? `Night climb ${high} m` : 'Night climb', act: () => pick(-1) }] : [])] : [],
      begin() {
        shut();
        if (chosen) { chosen = false; start(); } else if (night) start();
        // The tap that starts the game is already the first leap.
        presses = 1; gift = 16;
      },
      /** For test scripts. */
      peek: () => ({ game, view, at, night, go: (n: number) => { night = n < 0; if (n >= 0) at = n; start(); } }),
      next() { shut(); chosen = false; start(); },
      resize: (w: number, h: number) => view.resize(w, h),
      step() {
        if (still > 0) { still--; return; }
        owed += pace;
        if (owed < 1) return;
        owed -= 1;
        was.x = game.cat.x; was.y = game.cat.y;
        const go = presses > 0 && !ended;
        if (go) presses--;
        if (gift > 0) gift--;
        game.step(go, action || gift > 0 || input.touches.size > 0 || input.held.size > 0);
        if (more?.(game.cat.y)) { game.grow(); fishes = 0; }
        for (const e of game.events) {
          view.feel(e); sing(e);
          if (e.type === 'ring' || e.type === 'super') still = host.reduced ? 0 : 3;
          if (e.type === 'bump' || e.type === 'zap') { still = host.reduced ? 0 : 4; navigator.vibrate?.(25); }
          if (e.type === 'won') { ended = 1; still = 5; pace = .3; navigator.vibrate?.([30, 60, 60]); host.say('DONG!', 'good'); }
          if (e.type === 'splash') { ended = 1; host.say('Splash!', 'bad'); }
        }
        game.events.length = 0;
        music();
        if (ended) {
          ended++;
          if (game.state === 'won') {
            pace = Math.min(1, pace + .02);
            if (ended === 40) sound.play('bell', { volume: .7, rate: .62 });
            if (ended > 105) { win(); return; }
          } else if (ended > 40) { if (night) fell(); else { losses++; start(); } return; }
        }
        hint();
        if (night) {
          const p = Math.floor(game.best / 60);
          if (p > phase) { phase = p; view.setMood(LOOKS[NIGHTS[p % 6]].mood); host.say(`${p * 60} m`, 'good'); sound.play('sparkle', { volume: .6 }); }
          if (high > 20 && !beaten && game.best > high) { beaten = true; host.say('New best!', 'good'); sound.play('bell', { volume: .6, rate: 1.2 }); }
          host.hud(`${Math.floor(game.best)} m`, high ? `best ${high} m` : '');
        } else host.hud(`${at + 1} · ${CLIMBS[at].name}`, `${game.caught}/${fishes} fish`);
        // ── the thin line ──
        const span = game.plan.top || Math.max(60, high * 1.1, game.best * 1.2);
        me.style.bottom = `${Math.max(0, Math.min(100, game.cat.y / span * 100)).toFixed(1)}%`;
        wet.style.height = `${game.plan.flow ? Math.max(0, Math.min(100, game.water / span * 100)).toFixed(1) : 0}%`;
        track.classList.toggle('open', night);
      },
      frame(blend: number, delta: number, playing: boolean) {
        const title = document.body.dataset.state === 'title' || !document.body.dataset.state;
        // The cat strolls on the title too, so the first tap is a leap from right where it runs.
        if (title) { idle += Math.min(delta, .05) * 36; while (idle >= 1) { idle--; was.x = game.cat.x; was.y = game.cat.y; game.step(false, false); game.events.length = 0; } }
        if (title) { view.frame(idle, was, delta, true, 0); return; }
        view.frame(Math.min(1, owed + (playing ? blend * pace : 0)), was, delta, title, game.state === 'won' ? Math.min(1, ended / 60) : 0);
      },
    };
    return self;
  },
});
