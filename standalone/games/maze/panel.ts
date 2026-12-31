import type { Host } from '../../shell/shell';
import { CATS, DISTRICTS, LEVELS } from './levels';
import { coat } from './models';
import type { Breed, Round } from './rules';

const NS = 'http://www.w3.org/2000/svg';
function svg(box: string, ...paths: [d: string, fill: string][]): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', box); s.setAttribute('aria-hidden', 'true');
  for (const [d, fill] of paths) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', fill); s.append(p); }
  return s;
}
const rat = () => svg('0 0 32 32', ['M3 24c0-9 7-14 14-13 1-5 8-5 8 0 3 2 5 6 6 9-1 3-5 4-8 4z', '#f0e0d4'], ['M19 12c0-4 5-4 5 0 0 3-5 3-5 0zM30 20l2 1-2 2z', '#ff9aa8'], ['M24 16h2v3h-2z', '#1a1020'], ['M4 23c-5 0-3 6 3 5h10v1H6c-7 1-8-7-2-8z', '#ff9aa8']);
const fish = () => svg('0 0 32 32', ['M2 9l7 5c6-7 16-7 21 2-5 9-15 9-21 2l-7 5c2-5 2-9 0-14z', '#7fdcff'], ['M12 18c5 5 13 4 18-2-5 9-13 9-18 2z', '#eafaff'], ['M23 13h3v3h-3z', '#10203a']);
const face = (b: Breed) => { const k = coat(b); return svg('0 0 44 38', ['M6 3l10 7h12l10-7v20c0 9-8 13-16 13S6 32 6 23z', k.fur], ['M9 8l5 4-5 5zM35 8l-5 4 5 5z', k.ear], ['M22 22c8 0 9 4 8 8-2 4-14 4-16 0-1-4 0-8 8-8z', k.light], ['M12 18h7v5h-7zM25 18h7v5h-7z', k.eye], ['M15 18h2v5h-2zM28 18h2v5h-2zM20 25h4l-2 3z', '#1a1020']); };

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text: string, parent: HTMLElement): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = name; e.textContent = text; parent.append(e); return e; };

/** Counters at the top, and the book of alleys and cats. */
export class Panel {
  private readonly rats: HTMLElement; private readonly fishes: HTMLElement; private readonly purr: HTMLElement; private readonly word: HTMLElement; private readonly clock: HTMLElement;
  private readonly book: HTMLElement; readonly button: HTMLButtonElement;
  private was = '';
  constructor(private readonly host: Host, private readonly pick: { level: () => number; cat: () => Breed; go: (n: number) => void; wear: (b: Breed) => void; reached: () => number }) {
    const ui = document.querySelector<HTMLElement>('.ui')!;
    const bar = ui.querySelector<HTMLElement>('.bar')!;
    const left = bar.querySelector<HTMLElement>('.left')!;
    this.clock = bar.querySelector<HTMLElement>('.right')!;
    const count = (icon: SVGSVGElement, label: string) => { const t = make('span', 'tally', '', left); t.append(icon); const n = make('span', '', '', t); n.setAttribute('aria-label', label); return n; };
    this.rats = count(rat(), 'rats left'); this.fishes = count(fish(), 'fish');
    this.purr = document.createElement('div'); this.purr.className = 'purr'; left.after(this.purr);
    document.createElement('i'); this.purr.append(document.createElement('i')); this.word = make('b', '', 'purr', this.purr);
    this.button = make('button', 'alleys', 'Alleys and cats', ui);
    this.button.addEventListener('click', e => { e.stopPropagation(); this.open(); });
    this.book = make('div', 'book', '', ui); this.book.hidden = true;
    for (const t of ['click', 'keydown']) this.book.addEventListener(t, e => e.stopPropagation());
    window.addEventListener('keydown', e => { if (e.code === 'Escape' && !this.book.hidden) { e.stopImmediatePropagation(); this.book.hidden = true; } }, true);
  }
  draw(g: Round, par: number): void {
    const seconds = Math.floor(g.time / 60);
    const full = g.purr >= 1 && !g.hiss;
    const p = g.hiss ? g.hiss / 270 : g.purr;
    const now = [g.ratsLeft, g.fishGot, seconds, full, g.hiss > 0, p.toFixed(2)].join();
    if (now === this.was) return;
    this.was = now;
    const set = (e: HTMLElement, text: string) => { if (e.textContent === text) return; const pop = e.textContent !== ''; e.textContent = text; if (pop) { const t = e.parentElement!; t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); } };
    set(this.rats, String(g.ratsLeft)); set(this.fishes, `${g.fishGot}/${g.fish.length}`);
    this.clock.textContent = `${seconds}/${par}s`; this.clock.classList.toggle('late', seconds >= par);
    this.purr.classList.toggle('full', full); this.purr.classList.toggle('hiss', g.hiss > 0);
    this.purr.style.setProperty('--p', String(Math.min(1, p)));
    this.word.textContent = full ? 'HISS!' : g.hiss ? 'hiss' : 'purr';
  }
  stars(): number { const s = this.host.store.get<number[]>('stars', []); return s.reduce((a, b) => a + (b || 0), 0); }
  open(): void {
    const b = this.book; const stars = this.host.store.get<number[]>('stars', []); const all = this.stars(); const reached = this.pick.reached();
    b.replaceChildren(); b.hidden = false; b.scrollTop = 0;
    const close = make('button', 'icon close', '✕', b); close.setAttribute('aria-label', 'Close'); close.addEventListener('click', () => { b.hidden = true; });
    make('h2', '', `★ ${all} of ${LEVELS.length * 3}`, b);
    const cats = make('div', 'cats', '', b);
    for (const c of CATS) {
      const open = all >= c.stars;
      const k = make('button', c.id === this.pick.cat() ? 'here' : '', '', cats); k.append(face(c.id)); make('span', '', c.name, k); make('small', '', open ? c.gift : `Comes at ★ ${c.stars}`, k);
      k.disabled = !open; k.addEventListener('click', () => { this.pick.wear(c.id); this.open(); });
    }
    const rows = make('div', 'rows', '', b);
    DISTRICTS.forEach((name, d) => {
      const part = make('div', '', '', rows); make('h3', '', name, part); const tiles = make('div', 'tiles', '', part);
      for (let i = d * 10; i < d * 10 + 10; i++) {
        const t = make('button', i === this.pick.level() ? 'here' : '', String(i + 1), tiles); make('small', '', i <= reached ? '★'.repeat(stars[i] ?? 0).padEnd(3, '·') : '···', t);
        t.disabled = i > reached; t.setAttribute('aria-label', `${LEVELS[i].name}, ${stars[i] ?? 0} stars`);
        t.addEventListener('click', () => { b.hidden = true; this.pick.go(i); });
      }
    });
  }
}
