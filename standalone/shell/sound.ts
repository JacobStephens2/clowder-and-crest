/** One audio context, unlocked by the first touch, silent for adverts and hidden tabs. */
export class Sound {
  private ctx?: AudioContext;
  private out?: GainNode;
  private readonly files = new Map<string, Promise<AudioBuffer | null>>();
  private readonly quiet = new Set<string>();
  private loops = new Map<string, { source: AudioBufferSourceNode; gain: GainNode }>();
  constructor(private readonly urls: Record<string, string>, muted: boolean) {
    if (muted) this.quiet.add('player');
    document.addEventListener('visibilitychange', () => this.hush('hidden', document.hidden));
  }
  get muted(): boolean { return this.quiet.has('player'); }

  /** Call from a real tap or key press: browsers allow sound only after one. */
  unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.connect(this.ctx.destination);
        this.level();
        for (const name of Object.keys(this.urls)) void this.load(name);
      } catch { return; }
    }
    if (!this.quiet.size) void this.ctx.resume().catch(() => undefined);
  }
  /** Each reason to be silent is counted apart, so an advert ending never unmutes a muted player. */
  hush(reason: 'player' | 'site' | 'hidden' | 'advert' | 'paused', on: boolean): void {
    if (on) this.quiet.add(reason); else this.quiet.delete(reason);
    this.level();
  }
  private level(): void {
    if (!this.ctx || !this.out) return;
    this.out.gain.setTargetAtTime(this.quiet.size ? 0 : 1, this.ctx.currentTime, .02);
    if (this.quiet.has('hidden') || this.quiet.has('advert')) void this.ctx.suspend().catch(() => undefined);
    else void this.ctx.resume().catch(() => undefined);
  }
  private load(name: string): Promise<AudioBuffer | null> {
    let file = this.files.get(name);
    if (!file) {
      file = fetch(this.urls[name]).then(r => r.arrayBuffer()).then(b => this.ctx!.decodeAudioData(b)).catch(() => null);
      this.files.set(name, file);
    }
    return file;
  }
  play(name: string, { volume = 1, rate = 1, loop = false }: { volume?: number; rate?: number; loop?: boolean } = {}): void {
    if (!this.ctx || !this.out || !this.urls[name] || (!loop && this.quiet.size)) return;
    const asked = this.ctx.currentTime;
    void this.load(name).then(buffer => {
      if (!buffer || !this.ctx || !this.out || (loop && this.loops.has(name))) return;
      if (!loop && this.ctx.currentTime - asked > .25) return; // too late to belong to what happened
      const source = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      source.buffer = buffer; source.loop = loop; source.playbackRate.value = rate; gain.gain.value = volume;
      source.connect(gain).connect(this.out);
      source.start();
      if (loop) this.loops.set(name, { source, gain });
    });
  }
  stop(name: string): void { this.loops.get(name)?.source.stop(); this.loops.delete(name); }
  /** A short made-up note: `from` and `to` are pitches in hertz. No file needed. */
  tone(from: number, to = from, seconds = .12, volume = .12, type: OscillatorType = 'triangle'): void {
    if (!this.ctx || !this.out || this.quiet.size) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(.0001, t + seconds);
    osc.connect(gain).connect(this.out);
    osc.start(t); osc.stop(t + seconds + .02);
  }
}
