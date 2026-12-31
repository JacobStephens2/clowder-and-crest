/** Remembers progress in this browser, and quietly forgets where storage is blocked. */
export class Store {
  private readonly memory = new Map<string, string>();
  constructor(private readonly game: string, private readonly site?: Pick<Storage, 'getItem' | 'setItem'>) {}
  private get shelf() { return this.site ?? localStorage; }
  get<T>(key: string, fallback: T): T {
    const name = `${this.game}:${key}`;
    try {
      const raw = this.memory.get(name) ?? this.shelf.getItem(name);
      return raw === null ? fallback : JSON.parse(raw) as T;
    } catch { return fallback; }
  }
  set(key: string, value: unknown): void {
    const name = `${this.game}:${key}`;
    const raw = JSON.stringify(value);
    this.memory.set(name, raw);
    try { this.shelf.setItem(name, raw); } catch { /* restricted frame: kept for this visit */ }
  }
}
