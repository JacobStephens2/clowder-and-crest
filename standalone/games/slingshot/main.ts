import type { Breed } from '../../shell/cat';
import { launch, type Host } from '../../shell/shell';
import type { Touch } from '../../shell/input';
import crash from '../../../public/assets/sfx/block_snap_2.mp3';
import knock from '../../../public/assets/sfx/crate_push.mp3';
import squeak from '../../../public/assets/sfx/rat_caught.mp3';
import whoosh from '../../../public/assets/sfx/swipe.mp3';
import bellUrl from '../../../public/assets/sfx/bell_chime.mp3';
import meow from '../../../public/assets/sfx/wildcat_chirp.mp3';
import victory from '../../../public/assets/sfx/victory.mp3';
import sad from '../../../public/assets/sfx/cat_sad.mp3';
import splash from '../../../public/assets/sfx/fish_splash.mp3';
import hiss from '../../../public/assets/sfx/cat_hiss.mp3';
import { BREEDS, Round, SLING, type Ev } from './rules';
import { LEVELS, PLACES, WELCOME, WELCOME_SHOT } from './levels';
import { Street } from './panel';
import { View } from './view';

const faces = import.meta.glob<string>('../../../public/assets/sprites/*/south.png', { eager: true, query: '?url', import: 'default' });
const face = (b: Breed) => faces[`../../../public/assets/sprites/${b}/south.png`];
const NAMES: Record<Breed, string> = { wildcat: 'Wildcat', russian_blue: 'Russian Blue', siamese: 'Siamese', maine_coon: 'Maine Coon', tuxedo: 'Tuxedo', bengal: 'Bengal' };
const TRICKS: Record<Breed, string> = { wildcat: 'dash', russian_blue: 'split into three', siamese: 'fly to your finger', maine_coon: 'drop like a stone', tuxedo: 'blow everything away', bengal: 'leap again in mid-air' };
/** The level where each cat first takes the sling. */
const FIRST = new Map<Breed, number>();
LEVELS.forEach((l, i) => { for (const c of l.cats) if (!FIRST.has(BREEDS[c])) FIRST.set(BREEDS[c], i); });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function create(shell: Host) {
  // One word at a time: a triple must not be printed over its double.
  const host: Host = Object.assign(Object.create(shell) as Host, { say: (text: string, tone?: 'good' | 'bad' | 'plain') => { document.querySelectorAll('.word').forEach(e => e.remove()); shell.say(text, tone); } });
  const { store, sound, input } = host;
  const stars = store.get<number[]>('stars', []);
  const losses = store.get<number[]>('losses', []);
  const reach = () => { let far = 0; for (let i = 0; i < LEVELS.length; i++) if (stars[i] || (losses[i] ?? 0) >= 4) far = i + 1; return Math.min(far, LEVELS.length - 1); };
  let index = clamp(store.get('level', 0), 0, reach());
  const view = new View(host.reduced);
  const newcomer = !stars.length && !losses.length;
  let round = new Round(newcomer ? WELCOME : LEVELS[index]);
  let welcome = newcomer;
  let won = false, stop = 0, owed = 0, speed = 1, clock = 0, phaseFor = 0, closing = 0, close = false;
  let drag: Touch | null = null;
  let aim = { x: 0, y: 0 };
  let keys = { angle: .5, power: .8, on: false };
  let demo = 0, show = { x: .8, y: .4 }, flungOnce = stars.length > 0;
  const quiet = new Map<string, number>();
  view.show(round);

  // ── buttons and the row of waiting cats ──
  const bar = document.querySelector('.bar')!;
  const icon = (text: string, label: string, act: () => void) => { const b = document.createElement('button'); b.className = 'icon'; b.textContent = text; b.setAttribute('aria-label', label); b.addEventListener('click', () => { act(); b.blur(); }); bar.insertBefore(b, bar.querySelector('.icon')); return b; };
  const openStreet = () => { drag = null; street.show(stars, index, reach()); };
  icon('▦', 'Choose a level', openStreet);
  icon('↻', 'Start again', () => { if (!welcome) start(index, false); });
  const street = new Street(document.querySelector('.ui')!, i => start(i, true), () => undefined);
  const waiting = document.createElement('div');
  waiting.className = 'waiting';
  bar.append(waiting);
  const finger = document.createElement('div');
  finger.className = 'finger'; finger.hidden = true;
  document.querySelector('.ui')!.append(finger);
  let shown = '';
  const drawWaiting = () => {
    const key = round.queue.join() + (welcome ? '-' : '');
    if (key === shown) return;
    shown = key;
    waiting.replaceChildren(...(welcome ? [] : round.queue).map((b, i) => {
      const e = document.createElement('button');
      const img = document.createElement('img');
      img.src = face(b); img.alt = ''; img.draggable = false;
      e.append(img);
      e.setAttribute('aria-label', i ? `${NAMES[b]}, use next` : `${NAMES[b]}, up next`);
      e.addEventListener('click', () => { if (round.swap(i)) { sound.tone(520, 780, .1, .08); host.say(`${NAMES[b]}: ${TRICKS[b]}`); } e.blur(); });
      return e;
    }));
  };

  function start(i: number, cut: boolean): void {
    if (cut || i !== index || welcome) { index = i; store.set('level', index); }
    welcome = false;
    round = new Round(LEVELS[index]);
    won = false; stop = 0; owed = 0; speed = 1; closing = 0; close = false; phaseFor = 0; clock = 0; drag = null; aim = { x: 0, y: 0 }; keys.on = false;
    view.show(round); view.reframe(cut); view.shot = 'look';
    const first = [...FIRST].find(([, at]) => at === index);
    // The ghostly finger draws a shot that really works.
    for (let a = .1, hits = 0; a < 1 && index === 0 && hits < 3; a += .05) {
      const x = Math.cos(a) * .92, y = Math.sin(a) * .92, trial = new Round(LEVELS[0]);
      trial.launch(x, y);
      for (let i = 0; i < 400 && (trial.phase === 'fly' || trial.phase === 'rest'); i++) trial.step();
      if (trial.phase !== 'won') { hits = 0; continue; }
      show = { x, y }; hits++;
    }
    host.hint(round.level.hint ?? null);
    if (first && index) host.say(`${NAMES[first[0]]}!`, 'good');
  }

  // ── hands ──
  /** A finger's drag as a pull on the band: the same thumb's length on every phone. */
  const pullOf = (dx: number, dy: number) => {
    const full = clamp(Math.min(innerWidth, innerHeight) * .34, 84, 170);
    let x = -dx / full, y = dy / full;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x: Math.max(-.12 * Math.min(1, l), x), y };
  };
  const setAim = (x: number, y: number) => {
    const before = Math.hypot(aim.x, aim.y), now = Math.hypot(x, y);
    aim = { x, y };
    view.pull = { x: -x * 1.45, y: -y * 1.3 };
    view.path = round.path(x, y);
    if (Math.floor(now * 9) !== Math.floor(before * 9)) sound.tone(150 + now * 190, 150 + now * 210, .05, .05);
  };
  const letGo = () => {
    if (!round.launch(aim.x, aim.y)) { setAim(0, 0); return; }
    keys.on = false; flungOnce = true; finger.hidden = true;
    aim = { x: 0, y: 0 }; host.hint(round.level.hint && round.used < 2 && index ? round.level.hint : null);
    if (index === 1) host.hint(round.level.hint!);
  };
  const press = (x?: number, y?: number) => {
    if (!round.tap(x, y)) return false;
    host.hint(null);
    return true;
  };
  input.onDown = t => {
    if (won || street.open) return;
    if (round.phase === 'fly') { const p = view.toWorld(t.x, t.y); if (press(p.x, p.y)) return; }
    drag = t;
    keys.on = false;
    if (view.shot === 'look') view.shot = 'aim';
    finger.hidden = true;
  };
  input.onMove = t => { if (drag === t && round.phase === 'aim' && !welcome) { const p = pullOf(t.x - t.startX, t.y - t.startY); setAim(p.x, p.y); } };
  input.onUp = (t, cancelled) => {
    if (drag !== t) return;
    drag = null;
    if (cancelled || round.phase !== 'aim' || welcome) setAim(0, 0); else letGo();
  };
  const keyAim = () => setAim(Math.cos(keys.angle) * keys.power, Math.sin(keys.angle) * keys.power);
  input.onAction = down => { if (!down || won || street.open || welcome && round.phase === 'aim') return; if (round.phase === 'fly') press(); else if (round.phase === 'aim') { if (!keys.on) { keys.on = true; keyAim(); } else letGo(); } };
  window.addEventListener('keydown', e => {
    if (e.code === 'KeyR' && document.body.dataset.state === 'play' && !welcome) start(index, false);
    if (e.code === 'Escape' && street.open) { street.hide(); e.stopImmediatePropagation(); }
    const n = Number(e.code.replace('Digit', ''));
    if (n > 1 && document.body.dataset.state === 'play') round.swap(n - 1);
  }, true);

  // ── sound and words for what happens ──
  const play = (name: string, volume: number, rate = 1, gap = 4) => { if (clock - (quiet.get(name) ?? -99) < gap) return; quiet.set(name, clock); sound.play(name, { volume, rate }); };
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const note = (n: number) => 392 * 2 ** (SCALE[Math.min(SCALE.length - 1, n)] / 12);
  function hear(e: Ev): void {
    if (e.t === 'launch') { play('whoosh', .7, .85 + e.power * .4); play('meow', .5, 1.05 + Math.random() * .25); sound.tone(180, 620, .16, .1); }
    else if (e.t === 'hit') { if (e.power > 4) play('knock', Math.min(.8, e.power * .035), e.kind === 'stone' ? .7 : 1.2 + Math.random() * .25, 5); }
    else if (e.t === 'break') {
      if (e.kind === 'glass' || e.kind === 'ice' || e.kind === 'icicle') { play('crash', .8, 1.7 + Math.random() * .5, 2); sound.tone(2300 + Math.random() * 900, 1500, .18, .05, 'sine'); } else play('crash', .9, .75 + Math.random() * .3, 2);
      if (e.w * e.h > .8) stop = Math.max(stop, 2);
    } else if (e.t === 'rat') {
      play(e.splash ? 'splash' : 'squeak', .8, 1 + e.combo * .1, 1); sound.tone(note(e.combo * 2), note(e.combo * 2 + 1), .22, .14);
      stop = Math.max(stop, e.rat === 'king' ? 12 : 5);
      if (e.combo > 1) host.say(['', '', 'Double!', 'Triple!', 'Four!', 'Five!'][Math.min(5, e.combo)], 'good'); else if (e.splash) host.say('Splash!');
      if (e.rat === 'king') host.say('Long live the cats!', 'good');
    } else if (e.t === 'clang') { sound.tone(1500, 900, .25, .16, 'square'); play('squeak', .5, .8); stop = Math.max(stop, 4); host.say(e.rat === 'king' ? 'Ouch!' : 'Clang!'); }
    else if (e.t === 'trick') { play(e.breed === 'tuxedo' || e.breed === 'maine_coon' ? 'hiss' : 'whoosh', .8, 1.25); sound.tone(420, 1100, .14, .1); stop = Math.max(stop, 3); }
    else if (e.t === 'land') sound.tone(220, 160, .07, .07);
    else if (e.t === 'pounce') { play('whoosh', .7, 1.5); sound.tone(e.perfect ? 700 : 400, e.perfect ? 1400 : 700, .16, .12); if (e.perfect) { host.say('Purrfect!', 'good'); stop = Math.max(stop, 4); } }
    else if (e.t === 'splash') play('splash', .5);
    else if ('chain' in e) {
      if (e.chain) sound.tone(note(e.chain), note(e.chain) * 1.02, .2, .1);
      if (e.t === 'ring') play('bell', .9, 1, 20);
      if (e.t === 'bounce') sound.tone(260, 720, .2, .16, 'sine');
      if (e.t === 'boom') { play('knock', 1, .5, 2); play('crash', 1, .55, 2); sound.tone(130, 38, .5, .3); stop = Math.max(stop, 5); }
      if (e.chain >= 5 && e.t !== 'cut') host.say(`Chain ×${e.chain}`, 'good');
    }
  }

  function finish(): void {
    if (welcome) { start(0, false); return; }
    const w = round.phase === 'won';
    if (!w) {
      losses[index] = (losses[index] ?? 0) + 1; store.set('losses', losses); sound.play('sad', { volume: .5 });
      const lines = [round.rats === 1 ? 'One rat got away.' : `${round.rats} rats got away.`];
      if (losses[index] >= 4 && index < LEVELS.length - 1) lines.push('Stuck? The next window is open too.');
      host.over({ won: false, title: round.rats === 1 ? 'So close!' : 'They laugh at us!', lines });
      return;
    }
    const got = lastStars;
    const best = Math.max(stars[index] ?? 0, got);
    stars[index] = best; store.set('stars', stars);
    const newcomerCat = [...FIRST].find(([, at]) => at === index + 1);
    const lines = [round.used === 1 ? 'One cat was enough.' : `${round.used} cats.` + (got < 3 ? ` ${round.level.par === 1 ? 'One can' : `${round.level.par} can`} do it.` : '')];
    const end = index === LEVELS.length - 1;
    if (newcomerCat) lines.push(`Next up: the ${NAMES[newcomerCat[0]]}!`);
    else if (!end && LEVELS[index + 1].place !== round.level.place) lines.push(`On to the ${PLACES[LEVELS[index + 1].place]}!`);
    if (end) lines.push('The town is yours. Any dark lamps left?');
    host.over({ won: true, title: end ? 'Town saved!' : got === 3 ? 'Purrfect!' : 'Rats out!', stars: got, lines, joy: end || round.level.name.includes('King') || !!newcomerCat && got === 3 });
  }
  let lastStars = 0;

  return {
    stage: view.stage,
    begin() { if (welcome) { sound.tone(300, 600, .15, .1); round.launch(WELCOME_SHOT.x, WELCOME_SHOT.y); view.shot = 'fly'; } else { view.shot = 'look'; host.hint(round.level.hint ?? null); } },
    next() {
      const go = round.phase === 'won' ? index + 1 : index;
      if (go >= LEVELS.length) { start(Math.max(0, stars.findIndex(s => s < 3)), true); openStreet(); return; }
      start(go, go !== index);
    },
    step() {
      if (street.open) return;
      clock++; phaseFor++;
      if (!welcome) host.hud(`${PLACES[round.level.place]} ${index % 10 + 1}`, `${round.rats} ${round.rats === 1 ? 'rat' : 'rats'}`); else host.hud('');
      drawWaiting();
      if (view.shot === 'look' && phaseFor > 75) view.shot = 'aim';
      if (round.phase === 'aim' && input.held.size) {
        keys.on = true;
        if (input.held.has('up')) keys.angle = Math.min(1.45, keys.angle + .013);
        if (input.held.has('down')) keys.angle = Math.max(-.5, keys.angle - .013);
        if (input.held.has('right')) keys.power = Math.min(1, keys.power + .012);
        if (input.held.has('left')) keys.power = Math.max(.2, keys.power - .012);
        if (view.shot === 'look') view.shot = 'aim';
        keyAim();
      }
      // The last rat, a cat on its way: time holds its breath.
      let want = 1;
      const cat = round.cats.find(c => c.state !== 'gone');
      if (won) want = closing < 42 ? .16 : Math.min(1, .16 + (closing - 42) * .05);
      else if (round.rats === 1 && cat && round.phase === 'fly') {
        const r = round.nearest(cat.thing.x, cat.thing.y, 3);
        const v = cat.thing.body.velocity;
        close = !!r && Math.hypot(v.x, v.y) > 3 && (r.x - cat.thing.x) * v.x - (r.y - cat.thing.y) * v.y > 0;
        if (close) want = .4;
      }
      speed += (want - speed) * (want < speed ? .5 : .16);
      if (stop > 0) stop--; else owed += speed;
      while (owed >= 1) { owed--; round.step(); }
      for (const e of round.events) {
        view.tell(e, round); hear(e);
        if (e.t === 'launch') view.shot = 'fly';
        if (e.t === 'ready') { view.shot = 'aim'; view.reframe(false); if (drag) { const p = pullOf(drag.x - drag.startX, drag.y - drag.startY); setAim(p.x, p.y); } if (keys.on) keyAim(); }
        if (e.t === 'won') { won = true; closing = 0; lastStars = e.stars; view.shot = 'win'; host.hint(null); sound.play('victory', { volume: .6 }); view.path = []; }
        if (e.t === 'lost') { won = false; closing = 1; host.hint(null); }
      }
      round.events.length = 0;
      for (const [i, c] of round.cats.entries()) if (c.state === 'gone' && c.age > 0) { if (c.thing.y > -1 && c.thing.x < round.right + 4) view.leave(c.breed, i ? `kit${i}` : c.breed, c.thing.x, c.thing.y - .4); c.age = -1; }
      if (won || round.phase === 'lost') { closing++; if (closing === (won ? welcome ? 80 : 105 : 26)) finish(); }
      else if (welcome && round.phase !== 'aim' && phaseFor > 330) start(0, false);
    },
    frame(blend: number, delta: number, playing: boolean) {
      if (!playing) { finger.hidden = true; view.frame(round, 1, delta, document.body.dataset.state === 'pause' ? 0 : 1); return; }
      // Until the first shot a ghostly finger shows the one thing to do.
      if (index === 0 && !flungOnce && !welcome && round.phase === 'aim' && view.shot === 'aim' && !drag && !keys.on) {
        demo += delta;
        const u = (demo % 2.4) / 2.4, q = u < .2 ? 0 : u < .62 ? (1 - Math.cos((u - .2) / .42 * Math.PI)) / 2 : u < .84 ? 1 : 0;
        const full = clamp(Math.min(innerWidth, innerHeight) * .34, 84, 170);
        const dx = -full * show.x * q, dy = full * show.y * q;
        const x = innerWidth * (innerWidth > innerHeight ? .4 : .56), y = innerHeight * .72 - full * .2;
        finger.hidden = u > .9;
        finger.style.transform = `translate(${x + dx}px,${y + dy}px) scale(${u < .2 ? 1.5 - u * 2.5 : u > .84 ? 1.4 : 1})`;
        const p = pullOf(dx, dy);
        aim = p; view.pull = { x: -p.x * 1.45, y: -p.y * 1.3 }; view.path = q > .1 ? round.path(p.x, p.y) : [];
      }
      view.frame(round, Math.min(1, owed + (stop ? 0 : blend * speed)), delta, stop ? .12 : speed);
    },
    resize(w: number, h: number) { view.resize(w, h); view.reframe(true); },
    /** For the test bots only. */
    get round() { return round; }, start, view, SLING,
  };
}

void launch({
  id: 'slingshot', title: 'Pounce Town', tagline: 'Fling cats. Topple the town. Catch every rat.',
  how: { touch: 'Drag back anywhere, let go. Tap in the air for a trick, or on landing to pounce.', keys: 'Drag with the mouse, or arrows and Space. P pauses, R starts again.' },
  sounds: { crash, knock, squeak, whoosh, bell: bellUrl, meow, victory, sad, splash, hiss },
  create,
});
