import './shell.css';
import { world3d, type Stage } from '../../src/world3d/engine';
import { Input } from './input';
import { chooseSite, type Site } from './site';
import { Sound } from './sound';
import { Store } from './store';

export interface Result { won: boolean; title: string; stars?: number; lines?: string[]; /** Label of the main button. */ next?: string; /** A rare triumph: a last level, a new cat. */ joy?: boolean }
export interface Host {
  readonly input: Input;
  readonly sound: Sound;
  readonly store: Store;
  readonly reduced: boolean;
  /** Left and right text at the top. Plain text only. */
  hud(left: string, right?: string): void;
  /** A short word over the action, gone after a moment. */
  say(text: string, tone?: 'good' | 'bad' | 'plain'): void;
  /** A quiet hint near the bottom until `null`. */
  hint(text: string | null): void;
  /** The round is over. Shows the card; one tap goes on. */
  over(result: Result): void;
  /** Leave the title or a card and play what `next` (or `begin`) sets up, as after a choice in the game's own menu. */
  go(): void;
  /** Pixels lost to the HUD and the phone's own bars. */
  safe(): { top: number; right: number; bottom: number; left: number };
}
export interface Game {
  readonly stage: Stage;
  /** The rules, always in steps of exactly 1/60 second. Only called while playing. */
  step(): void;
  /** The picture, once per drawn frame, also on the title. `blend` is how far we are towards the next step. */
  frame(blend: number, delta: number, playing: boolean): void;
  /** Go to the round that follows the last result (or the same one again after a loss). */
  next(): void;
  /** The first tap has just started play. */
  begin?(): void;
  resize?(width: number, height: number): void;
  /** Small extra buttons under the main one, on the title and on every card. Return none to a new player. */
  tray?(): { label: string; act: () => void }[];
}
export interface Definition {
  id: string;
  title: string;
  tagline: string;
  how: { touch: string; keys: string };
  sounds: Record<string, string>;
  /** Address of the full game, shown only where the site allows links. */
  more?: { label: string; url: string };
  create(host: Host): Game;
}

const STEP = 1 / 60;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '', parent?: HTMLElement): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = className; e.textContent = text;
  parent?.append(e);
  return e;
};

export async function launch(def: Definition): Promise<void> {
  const site: Site = await chooseSite();
  await site.init().catch(() => undefined);
  document.title = def.title;
  const ui = make('div', 'ui', '', document.body);
  const surface = make('div', 'touch', '', ui);
  const bar = make('div', 'bar', '', ui);
  const left = make('div', 'left', '', bar);
  const right = make('div', 'right', '', bar);
  const mute = make('button', 'icon', '', bar);
  const pause = make('button', 'icon', 'II', bar);
  pause.setAttribute('aria-label', 'Pause');
  const words = make('div', 'words', '', ui);
  words.setAttribute('aria-live', 'polite');
  const hint = make('div', 'hint', '', ui);
  hint.hidden = true;
  const card = make('div', 'card', '', ui);
  card.setAttribute('role', 'dialog');

  const store = new Store(def.id, site.storage?.());
  const sound = new Sound(def.sounds, store.get('muted', false));
  site.onMute?.(on => sound.hush('site', on));
  const input = new Input(surface);
  let state: 'title' | 'play' | 'pause' | 'over' | 'gap' = 'title';
  let rounds = 0;

  const drawMute = () => { mute.textContent = sound.muted ? '♪̸' : '♪'; mute.setAttribute('aria-label', sound.muted ? 'Sound on' : 'Sound off'); };
  drawMute();
  const set = (next: typeof state) => {
    const was = state === 'play';
    state = next;
    const is = next === 'play';
    document.body.dataset.state = next;
    if (!is) input.release();
    input.on = is;
    sound.hush('paused', next === 'pause');
    if (was !== is) site.playing(is);
  };
  const host: Host = {
    input, sound, store,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    hud: (l, r = '') => { if (left.textContent !== l) left.textContent = l; if (right.textContent !== r) right.textContent = r; },
    say: (text, tone = 'plain') => {
      const w = make('div', `word ${tone}`, text, words);
      setTimeout(() => w.remove(), 1100);
      while (words.children.length > 3) words.firstChild!.remove();
    },
    hint: text => { hint.hidden = !text; if (text) hint.textContent = text; },
    safe: () => {
      const s = getComputedStyle(ui);
      const n = (k: string) => parseFloat(s.getPropertyValue(k)) || 0;
      return { top: bar.offsetTop + bar.offsetHeight, right: n('padding-right'), bottom: n('padding-bottom'), left: n('padding-left') };
    },
    go: () => { if (state === 'title') begin(); else if (state !== 'play' && state !== 'gap') void go(); },
    over: result => {
      if (state !== 'play') return;
      set('over');
      // Kept for rare moments: sites ask for it not to be fired at every win.
      if (result.joy) site.joy();
      show(result.title, result.lines ?? [], result.next ?? (result.won ? 'Next' : 'Try again'), () => void go(), result.stars);
    },
  };

  const tray = (parent: HTMLElement) => {
    const extra = game.tray?.() ?? [];
    if (!extra.length) return;
    const row = make('div', 'tray', '', parent);
    for (const { label, act } of extra) make('button', 'small', label, row).addEventListener('click', e => { e.stopPropagation(); sound.unlock(); act(); });
  };
  /** Everything on the card is built from text, never from markup. */
  const show = (title: string, lines: string[], button: string, act: () => void, stars?: number, extra = false) => {
    card.replaceChildren();
    make('h2', '', title, card);
    if (stars !== undefined) {
      const row = make('div', 'stars', '', card);
      row.setAttribute('aria-label', `${stars} of 3 stars`);
      for (let i = 0; i < 3; i++) make('span', i < stars ? 'on' : '', '★', row);
    }
    for (const l of lines) make('p', '', l, card);
    const b = make('button', 'main', button, card);
    b.addEventListener('click', act);
    if ((extra || stars !== undefined) && def.more && site.links) {
      const a = make('a', 'more', def.more.label, card);
      a.href = def.more.url; a.target = '_blank'; a.rel = 'noopener';
    }
    tray(card);
    card.hidden = false;
    b.focus({ preventScroll: true });
  };

  const game = def.create(host);
  const go = async () => {
    card.hidden = true;
    rounds++;
    // Adverts only between rounds, and never before the player has had a good go.
    if (rounds >= 2) { set('gap'); await site.gap(on => sound.hush('advert', on)).catch(() => undefined); sound.hush('advert', false); }
    game.next();
    set('play');
  };
  const resume = () => { card.hidden = true; set('play'); };
  const halt = () => { if (state === 'play') { set('pause'); show('Paused', [matchMedia('(pointer: coarse)').matches ? def.how.touch : def.how.keys], 'Keep playing', resume, undefined, true); } };
  pause.addEventListener('click', halt);
  mute.addEventListener('click', () => { sound.unlock(); sound.hush('player', !sound.muted); store.set('muted', sound.muted); drawMute(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });
  window.addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') halt(); else if (state === 'pause') resume(); } });
  // Browsers let sound start only from the tap itself.
  window.addEventListener('pointerup', () => sound.unlock());
  window.addEventListener('keydown', () => sound.unlock());

  // ── title: the living world, a name, and one tap ──
  const title = make('div', 'title', '', ui);
  make('h1', '', def.title, title);
  make('p', '', def.tagline, title);
  const play = make('button', 'main', 'Play', title);
  tray(title);
  make('p', 'how', matchMedia('(pointer: coarse)').matches ? def.how.touch : def.how.keys, title);
  let begun = false;
  const begin = () => {
    if (begun) return;
    begun = true;
    sound.unlock();
    title.remove();
    set('play');
    game.begin?.();
  };
  title.addEventListener('click', begin);
  window.addEventListener('keydown', e => { if (!begun && (e.code === 'Space' || e.code === 'Enter' || e.code.startsWith('Arrow'))) { e.preventDefault(); begin(); } });

  // ── the loop: rules in even steps, one picture per frame ──
  let last = performance.now();
  let owed = 0;
  const resize = () => { game.resize?.(innerWidth, innerHeight); };
  addEventListener('resize', resize);
  if (!world3d.show(Object.assign(game.stage, { driven: true }))) {
    title.replaceChildren();
    make('p', '', 'This game needs WebGL, which is switched off in this browser.', title);
    return;
  }
  resize();
  document.body.dataset.state = state;
  card.hidden = true;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const delta = Math.min(.1, (now - last) / 1000);
    last = now;
    if (state === 'play') {
      owed += delta;
      while (owed >= STEP && state === 'play') { owed -= STEP; game.step(); }
    }
    game.frame(owed / STEP, delta, state === 'play');
    world3d.step();
  };
  requestAnimationFrame(tick);
  document.body.dataset.ready = '1';
  play.focus({ preventScroll: true });
  site.loaded();
  // For the test bots only: lets them read the state without touching the rules.
  (window as unknown as { __solo: unknown }).__solo = { game, world3d, state: () => state };
}
