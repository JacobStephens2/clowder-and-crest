import { LEVELS, PLACES } from './levels';
import './panel.css';

/** The street at night: every level is a window, and a lamp burns in it for each star won. */
export class Street {
  readonly root = document.createElement('div');
  open = false;
  constructor(parent: HTMLElement, private readonly pick: (level: number) => void, private readonly closed: () => void) {
    this.root.className = 'street'; this.root.hidden = true;
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Choose a window');
    parent.append(this.root);
    this.root.addEventListener('click', e => { if (e.target === this.root) this.hide(); });
  }
  show(stars: readonly number[], current: number, reach: number): void {
    const row = document.createElement('div');
    row.className = 'houses';
    PLACES.forEach((name, p) => {
      const house = document.createElement('section');
      house.className = `house h${p}`;
      const roof = document.createElement('h3');
      roof.textContent = name;
      const wall = document.createElement('div');
      wall.className = 'wall';
      LEVELS.forEach((l, i) => {
        if (l.place !== p) return;
        const b = document.createElement('button');
        const s = stars[i] ?? 0;
        b.className = `pane s${s}${i === current ? ' now' : ''}`;
        b.disabled = i > reach;
        b.textContent = i > reach ? '' : String(i % 10 + 1);
        b.setAttribute('aria-label', i > reach ? 'Dark window' : `${name} ${i % 10 + 1}, ${l.name}, ${s} of 3 lamps`);
        const lamps = document.createElement('i');
        for (let q = 0; q < 3; q++) { const d = document.createElement('u'); if (q < s) d.className = 'on'; lamps.append(d); }
        if (i <= reach) b.append(lamps);
        b.addEventListener('click', () => { this.hide(); this.pick(i); });
        wall.append(b);
      });
      house.append(roof, wall);
      row.append(house);
    });
    const close = document.createElement('button');
    close.className = 'icon shut'; close.textContent = '✕'; close.setAttribute('aria-label', 'Back to the game');
    close.addEventListener('click', () => this.hide());
    this.root.replaceChildren(row, close);
    this.root.hidden = false; this.open = true;
    const now = this.root.querySelector<HTMLElement>('.now');
    now?.scrollIntoView({ block: 'center' }); now?.focus({ preventScroll: true });
  }
  hide(): void { if (!this.open) return; this.open = false; this.root.hidden = true; this.closed(); }
}
