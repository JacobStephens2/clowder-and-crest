/** Keep each press for at least one update, even if keyup arrives between frames. */
export class TownKeys {
  private readonly held = new Set<string>();
  private readonly taps = new Set<string>();

  constructor(signal: AbortSignal) {
    window.addEventListener('keyup', event => this.held.delete(event.key.toLowerCase()), { signal });
    window.addEventListener('blur', () => this.clear(), { signal });
  }

  press(key: string): void {
    this.held.add(key);
    this.taps.add(key);
  }

  clear(): void {
    this.held.clear();
    this.taps.clear();
  }

  get active(): boolean {
    return this.held.size > 0 || this.taps.size > 0;
  }

  read() {
    const pressed = (key: string) => this.held.has(key) || this.taps.has(key);
    const down = (arrow: string, key: string) => Number(pressed(arrow) || pressed(key));
    const x = down('arrowright', 'd') - down('arrowleft', 'a');
    const y = down('arrowdown', 's') - down('arrowup', 'w');
    this.taps.clear();
    return { x, y };
  }
}
