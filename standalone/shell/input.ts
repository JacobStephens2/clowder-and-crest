export type Direction = 'up' | 'down' | 'left' | 'right';
const KEYS: Record<string, Direction> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
/** Where a finger or the mouse is, in window pixels, and where it first went down. */
export interface Touch { id: number; x: number; y: number; startX: number; startY: number; startedAt: number }

/**
 * Touch, mouse and keys in one place. Events are handled the moment they
 * arrive, never polled, so a fast tap between two frames is not lost.
 */
export class Input {
  readonly held = new Set<Direction>();
  readonly touches = new Map<number, Touch>();
  /** Set these from the game. */
  onDown?: (t: Touch) => void;
  onMove?: (t: Touch) => void;
  onUp?: (t: Touch, cancelled: boolean) => void;
  onDirection?: (d: Direction) => void;
  onAction?: (down: boolean) => void;
  /** The shell turns this off for menus and adverts. */
  on = false;

  constructor(surface: HTMLElement) {
    surface.style.touchAction = 'none';
    surface.addEventListener('pointerdown', e => {
      if (!this.on || e.button > 0) return;
      e.preventDefault();
      try { surface.setPointerCapture(e.pointerId); } catch { /* already gone */ }
      const t: Touch = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, startedAt: e.timeStamp };
      this.touches.set(t.id, t);
      this.onDown?.(t);
    });
    surface.addEventListener('pointermove', e => {
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      t.x = e.clientX; t.y = e.clientY;
      this.onMove?.(t);
    });
    const end = (cancelled: boolean) => (e: PointerEvent) => {
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      this.touches.delete(e.pointerId);
      if (!cancelled) { t.x = e.clientX; t.y = e.clientY; }
      this.onUp?.(t, cancelled);
    };
    surface.addEventListener('pointerup', end(false));
    surface.addEventListener('pointercancel', end(true));
    surface.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      const d = KEYS[e.code];
      const act = e.code === 'Space' || e.code === 'Enter';
      // The page around the game must not scroll while someone plays.
      if ((d || act) && !(e.target instanceof HTMLButtonElement && act)) e.preventDefault();
      if (!this.on || e.repeat) return;
      if (d) { this.held.add(d); this.onDirection?.(d); }
      if (act) this.onAction?.(true);
    }, { passive: false });
    window.addEventListener('keyup', e => {
      const d = KEYS[e.code];
      if (d) this.held.delete(d);
      if (e.code === 'Space' || e.code === 'Enter') this.onAction?.(false);
    });
    window.addEventListener('blur', () => this.release());
  }
  /** Let go of everything, as when a menu opens under a held finger. */
  release(): void {
    this.held.clear();
    for (const t of [...this.touches.values()]) { this.touches.delete(t.id); this.onUp?.(t, true); }
    this.onAction?.(false);
  }
}
