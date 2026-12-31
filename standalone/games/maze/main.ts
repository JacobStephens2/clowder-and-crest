import { world3d } from '../../../src/world3d/engine';
import { launch, type Game } from '../../shell/shell';
import { random } from '../../shell/random';
import bark from '../../../public/assets/sfx/bark.mp3';
import bell from '../../../public/assets/sfx/bell_chime.mp3';
import bonk from '../../../public/assets/sfx/block_snap.mp3';
import caught from '../../../public/assets/sfx/cat_sad.mp3';
import clang from '../../../public/assets/sfx/lock_click.mp3';
import fish from '../../../public/assets/sfx/fish_earn.mp3';
import hiss from '../../../public/assets/sfx/cat_hiss.mp3';
import out from '../../../public/assets/sfx/flame_out.mp3';
import purr from '../../../public/assets/sfx/purr.mp3';
import rat from '../../../public/assets/sfx/rat_caught.mp3';
import victory from '../../../public/assets/sfx/victory.mp3';
import './maze.css';
import { CATS, DISTRICTS, LEVELS, starsFor } from './levels';
import { Panel } from './panel';
import { Picture } from './picture';
import { HANDS, Player } from './player';
import { FANG, Round, type Breed, type Happening, type Press } from './rules';
import { Swipe } from './swipe';
import { Tune } from './tune';
import type { Dir } from './town';

void launch({
  id: 'maze', title: 'Midnight Mouser', tagline: 'Hunt the rats. Mind the dogs.',
  how: { touch: 'Swipe to turn. Tap to hiss.', keys: 'Arrows or WASD to turn. Space to hiss.' },
  sounds: { bark, bell, bonk, caught, clang, fish, hiss, out, purr, rat, victory },
  create(host): Game {
    const { store, sound, input } = host;
    let reached = Math.min(LEVELS.length - 1, store.get('reached', 0));
    let level = Math.min(reached, store.get('last', reached));
    let breed = store.get<Breed>('cat', 'wildcat');
    if (!CATS.some(c => c.id === breed)) breed = 'wildcat';
    const falls = new Map<number, number>();
    const tall = () => innerHeight > innerWidth;
    const picture = new Picture(host.reduced);
    // A newcomer's title shows a full chase, dogs and washing and all.
    const shown = Math.max(level, 5);
    let round = new Round(LEVELS[shown], breed, tall());
    let built = { level: shown, tall: tall() };
    const stage = picture.build(round, LEVELS[shown]);
    let demo: Player | null = new Player(round, { ...HANDS.good, slip: 0, miss: 0 }, random(5));
    let rest = 0;
    const tune = new Tune(sound);
    const swipe = new Swipe();
    const turns: Dir[] = [];
    /** The last turns heard from the hand, for the tests. */
    const heard: Dir[] = [];
    const ask = (d: Dir) => { turns.push(d); heard.push(d); if (heard.length > 60) heard.shift(); };
    let first = false, act = false, finger = false, hold = 0, slow = 1, owed = 0, wait = 0, ending = 0, tip = '', seconds = 0, wantNext: number | null = null, sayRest = 0;
    let result: Parameters<typeof host.over>[0] | null = null;

    /** Same alley: only the round is new, and play goes on within a blink. */
    const start = (n: number) => {
      level = n; store.set('last', n);
      const shape = tall();
      const same = built.level === n && built.tall === shape;
      round = new Round(LEVELS[n], breed, shape, Math.min(.15, Math.max(0, (falls.get(n) ?? 0) - 1) * .04), same ? round.town : undefined);
      if (same) picture.start(round); else { world3d.show(picture.build(round, LEVELS[n])); built = { level: n, tall: shape }; }
      demo = null; turns.length = 0; act = false; hold = 0; slow = 1; owed = 0; wait = 0; ending = 0; result = null;
      const L = LEVELS[n];
      tip = L.tip && !(store.get<number[]>('stars', [])[n] > 0) ? L.tip.until : '';
      first = n === 0 && !!tip;
      host.hint(first ? (matchMedia('(pointer: coarse)').matches ? 'Swipe anywhere to turn' : 'Arrow keys to turn') : tip ? L.tip!.text : null);
      host.say(n % 10 === 0 ? DISTRICTS[L.district] : `${n + 1}. ${L.name}`);
      panel.draw(round, L.par);
      tune.start(L.district);
    };
    const panel = new Panel(host, {
      level: () => level, cat: () => breed, reached: () => reached,
      wear: b => { breed = b; store.set('cat', b); if (demo) { round = new Round(LEVELS[shown], breed, built.tall, 0, round.town); picture.start(round); demo = new Player(round, { ...HANDS.good, slip: 0, miss: 0 }, random(5)); } },
      go: n => {
        // Leave whatever card or title is up by its own button, so the shell keeps count.
        wantNext = n;
        const button = document.querySelector<HTMLButtonElement>('.title') ? document.querySelector<HTMLElement>('.title') : document.querySelector<HTMLElement>('.card .main');
        const paused = document.body.dataset.state === 'pause';
        button?.click();
        if (paused) { wantNext = null; start(n); }
      },
    });
    panel.button.hidden = reached === 0;

    // ── hands ──
    input.onDirection = d => { ask(({ right: 0, down: 1, left: 2, up: 3 } as const)[d]); };
    input.onAction = on => { if (on) act = true; };
    input.onDown = t => { finger = true; swipe.down(t.x, t.y, performance.now()); };
    input.onMove = t => { const d = swipe.move(t.x, t.y, performance.now()); if (d !== null) ask(d); };
    input.onUp = (_t, cancelled) => { finger = input.touches.size > 0; if (!cancelled && swipe.up(performance.now())) act = true; };

    const words = document.querySelector('.words');
    // ── what each happening sounds and feels like ──
    const pop = (n: number) => 1 + Math.min(12, n) * .06;
    const say = (text: string, tone: 'good' | 'bad' | 'plain' = 'good') => { if (sayRest > 0) return; sayRest = .5; words?.replaceChildren(); host.say(text, tone); };
    const happen = (e: Happening) => {
      picture.happen(e);
      if (first && e.type === 'turn') { first = false; host.hint(LEVELS[0].tip!.text); }
      if (tip && (tip === e.type || tip === 'hiss' && e.type === 'saved')) { tip = ''; host.hint(null); }
      switch (e.type) {
        case 'fish': sound.play('fish', { volume: .5, rate: pop(e.n) }); break;
        case 'rat': sound.play('rat', { volume: .7, rate: pop(e.n) }); tune.chime(e.n); hold = 4; if (e.n >= 3) say(`Purr x${e.n}`); if (round.ratsLeft === 1 && round.spec.rats > 2) { sayRest = 0; say('Last one!'); } break;
        case 'king': sound.play('rat', { volume: .8, rate: .7 }); sound.play('bonk', { volume: .6 }); hold = 9; say(e.n === 1 ? 'One more bite!' : 'The crown slips!'); break;
        case 'near': tune.chime(e.n + 2); say('Close shave!'); slow = .45; wait = 12; break;
        case 'lamp': sound.play('out', { volume: .45 }); break;
        case 'relight': sound.tone(500, 900, .1, .03); break;
        case 'leap': sound.tone(300, 760, .11, .07, 'sine'); break;
        case 'turn': sound.tone(210, 170, .03, .025, 'square'); break;
        case 'sheet': sound.tone(700, 260, .12, .05, 'sine'); break;
        case 'wrap': sound.play('bark', { volume: .35, rate: 1.7 }); tune.chime(round.chain); hold = 5; say('Wrapped!'); break;
        case 'honk': sound.tone(330, 240, .22, .16, 'sawtooth'); sound.tone(350, 200, .35, .12, 'square'); say('HONK!', 'bad'); break;
        case 'bell': sound.play('bell', { volume: .7 }); say('Awoooo!'); for (let i = 0; i < 3; i++) sound.tone(260 + i * 70, 420 + i * 90, .9, .04, 'triangle'); break;
        case 'gate': sound.play('clang', { volume: .9, rate: .6 }); sound.tone(120, 60, .16, .14, 'square'); break;
        case 'clang': sound.play('clang', { volume: .8 }); break;
        case 'wind': sound.tone(70, 130, .7, .16, 'sawtooth'); break;
        case 'charge': sound.play('bark', { volume: .7, rate: .75 }); break;
        case 'bonk': sound.play('bonk', { volume: .9, rate: .8 }); hold = 5; break;
        case 'bop': case 'bowl': sound.play('bonk', { volume: .8, rate: 1.2 }); sound.play('bark', { volume: .5, rate: 1.9 }); tune.chime(e.n + 3); hold = 6; sayRest = 0; say(e.type === 'bowl' ? 'Skittled!' : ['Bop!', 'Bop bop!', 'Top cat!'][Math.min(2, Math.max(0, round.bops - 1) % 3)]); break;
        case 'hiss': sound.play('hiss', { volume: .9 }); hold = 7; if (!round.saves) { sayRest = 0; say('HISSSS!'); } break;
        case 'saved': sayRest = 0; say('Nine lives!'); slow = .3; wait = 22; break;
        case 'wake': case 'back': sound.play('bark', { volume: .4 }); break;
        case 'warp': sound.tone(e.n ? 200 : 500, e.n ? 600 : 160, .2, .08, 'sine'); break;
        case 'roof': sound.tone(400, 640, .09, .05, 'sine'); break;
        case 'land': sound.tone(200, 110, .08, .07, 'sine'); break;
        case 'eyes': sound.tone(1500, 2100, .06, .03, 'sine'); break;
        case 'squeak': sound.tone(1900, 1300, .09, .03, 'sine'); break;
        case 'stolen': sound.tone(900, 300, .25, .08); say('Fish thief!', 'bad'); break;
        case 'full': tune.chime(9); if (level < 6) host.hint(matchMedia('(pointer: coarse)').matches ? 'Purr is full: tap to HISS!' : 'Purr is full: Space or click to HISS!'); break;
        case 'caught': sound.play('caught', { volume: .8 }); sound.play('bark', { volume: .7, rate: .9 }); slow = .25; ending = 42; break;
        case 'won': sound.play('victory', { volume: .6 }); slow = .25; ending = 74; break;
      }
      if (e.type === 'hiss' && !tip) host.hint(null);
    };
    const finish = () => {
      const L = LEVELS[level]; const n = level;
      if (round.over === 'won') {
        const stars = starsFor(round, L);
        const book = store.get<number[]>('stars', []);
        const before = panel.stars();
        if ((book[n] ?? 0) < stars) { for (let i = 0; i <= n; i++) book[i] ??= 0; book[n] = stars; store.set('stars', book); }
        const now = panel.stars();
        const friend = CATS.find(c => c.stars > before && c.stars <= now);
        const last = n === LEVELS.length - 1;
        if (!last && n + 1 > reached) { reached = n + 1; store.set('reached', reached); }
        store.set('last', Math.min(LEVELS.length - 1, n + 1));
        falls.delete(n);
        const best = Math.max(store.get('chain', 0), round.bestChain); const record = best > store.get('chain', 0) && best > 5; store.set('chain', best);
        const lines = [`Fish ${round.fishGot} of ${round.fish.length}.  Time ${(round.time / 60).toFixed(1)}s of ${L.par}s.`, `Longest purr x${round.bestChain}${record ? '. Your best yet!' : ''}`];
        if (friend) { lines.unshift(`${friend.name} joins you! ${friend.gift}.`); if (breed === 'wildcat' || true) { breed = friend.id; store.set('cat', breed); } }
        else { const next = CATS.find(c => c.stars > now); if (next && next.stars - now <= 5) lines.push(`${next.name} comes in ${next.stars - now} more ★`); }
        result = { won: true, title: last ? 'The town is yours!' : friend ? 'A new cat!' : stars === 3 ? 'Purrfect!' : 'All caught!', stars, lines, next: last ? 'Play it again' : 'Next alley', joy: !!friend || n % 10 === 9 };
        wantNext = last ? n : n + 1;
      } else {
        falls.set(n, (falls.get(n) ?? 0) + 1);
        const d = round.dogs[round.by];
        const why = { hound: 'The hound had your scent.', bulldog: 'Flattened by the bulldog. Step aside when he growls.', collie: 'The collie cut you off. Double back sooner.' }[d?.kind ?? 'hound'];
        result = { won: false, title: 'Caught!', lines: [round.ratsLeft === 1 ? 'Only one rat was left!' : why], next: 'Again' };
        wantNext = n;
      }
      panel.button.hidden = reached === 0;
      sound.stop('purr'); tune.stop(); edge.style.opacity = '0'; fear = 0;
      host.over(result);
    };
    /** One rule step, with everything that follows from it. */
    const once = () => {
      picture.remember();
      const press: Press = { held: finger || input.held.size > 0 };
      const next = turns.shift(); if (next !== undefined) press.turn = next;
      if (act) { press.act = true; act = false; }
      if (coach?.round === round) { const w = coach.step(); if (w.act) wishes.push('act'); else if (w.turn !== undefined && w.turn !== null) wishes.push(['right', 'down', 'left', 'up'][w.turn]); }
      round.step(robot?.round === round ? robot.step() : press);
      for (const e of round.events.slice()) happen(e);
    };
    const purring = () => { if (round.chain >= 3 && !round.over) sound.play('purr', { loop: true, volume: .5, rate: 1 + Math.min(10, round.chain) * .035 }); else sound.stop('purr'); };

    const edge = document.createElement('div'); edge.className = 'gust'; document.querySelector('.ui')!.prepend(edge); let fear = 0;
    let robot: Player | null = null, coach: Player | null = null;
    const wishes: string[] = [];
    const game: Game & { test: unknown } = {
      // For the test scripts only: jump to an alley, or let a bot hold the reins.
      test: { go: start, robot: (hands = 'good') => { robot = new Player(round, HANDS[hands], random(9)); }, coach: () => { coach = new Player(round, HANDS.good, random(4)); wishes.length = 0; }, wishes: () => wishes.splice(0), heard: () => heard.splice(0), round: () => round, purr: () => { round.purr = 1; } },
      stage,
      begin: () => { start(wantNext ?? level); wantNext = null; },
      next: () => { start(wantNext ?? level); wantNext = null; picture.settle(); },
      step: () => {
        if (hold > 0) { hold--; return; }
        if (ending > 0 && --ending === 0) { finish(); return; }
        if (wait > 0 && --wait === 0 && !round.over) slow = 1;
        owed += slow;
        if (owed < 1) return;
        owed -= 1;
        if (!round.over) once(); else picture.remember();
        if (round.time % 12 === 0) purring();
        panel.draw(round, LEVELS[level].par);
        const near = Math.min(9, ...round.dogs.filter(d => FANG.has(d.state)).map(d => Math.hypot(round.px(d) - round.px(round.cat), round.py(d) - round.py(round.cat))));
        tune.step(near, round.hiss > 0);
        const dread = host.reduced || round.over || near > 2.6 ? 0 : Math.round((2.6 - near) * 4) / 8;
        if (dread !== fear) { fear = dread; edge.style.opacity = String(Math.min(.8, dread)); }
      },
      frame: (blend, delta, playing) => {
        seconds += delta; sayRest -= delta;
        if (demo && !playing) {
          // The title is the game itself, played by a quiet hand.
          rest += delta * 60;
          for (let k = 0; rest >= 1 && k < 4; k++, rest--) { picture.remember(); round.step(demo.step()); for (const e of round.events.slice()) picture.happen(e); }
          if (rest > 4) rest = 0;
          if (round.over || round.time > 2400) { round = new Round(LEVELS[shown], breed, built.tall, 0, round.town); picture.start(round); demo = new Player(round, { ...HANDS.good, slip: 0, miss: 0 }, random(Math.floor(seconds * 9))); }
          blend = Math.min(1, rest);
        }
        picture.frame(playing ? hold ? 1 : Math.min(1, owed + blend * slow) : demo ? blend : 1, delta, seconds, playing || !demo);
      },
      resize: () => { picture.safeTop = host.safe().top || 56; },
    };
    return game;
  },
});
