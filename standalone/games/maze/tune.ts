import type { Sound } from '../../shell/sound';

/** A sneaking tune made of plucked notes: it walks when all is quiet and runs when a dog is close. No file to load. */
const SCALES = [[0, 3, 5, 7, 10], [0, 2, 3, 7, 8], [0, 3, 5, 6, 10], [0, 2, 5, 7, 9]];
const ROOTS = [110, 98, 92.5, 104];
const WALK = [0, -1, 2, -1, 1, -1, 3, 2, 0, -1, 4, -1, 3, 2, 1, -1];
export class Tune {
  private beat = 0; private left = 0; private on = false; private place = 0;
  constructor(private readonly sound: Sound) {}
  start(place: number): void { this.place = place % 4; this.on = true; this.beat = 0; this.left = 20; }
  stop(): void { this.on = false; }
  private hz(step: number, octave: number): number { const s = SCALES[this.place]; return ROOTS[this.place] * 2 ** (octave + Math.floor(step / 5) + s[((step % 5) + 5) % 5] / 12); }
  /** Call once per rule step. */
  step(dog: number, hissing: boolean): void {
    if (!this.on || --this.left > 0) return;
    const hot = dog < 3 || hissing;
    this.left = hissing ? 7 : hot ? 9 : 12;
    const n = WALK[this.beat % 16] + (Math.floor(this.beat / 16) % 4 === 3 ? 1 : 0);
    if (WALK[this.beat % 16] >= 0) this.sound.tone(this.hz(n, 0), this.hz(n, 0) * .995, .22, .075, 'triangle');
    if (this.beat % 4 === 2) this.sound.tone(hot ? 190 : 150, 60, .05, .05, 'square');
    if (this.beat % 8 === 5 || hot && this.beat % 2) this.sound.tone(this.hz(n + 2, 2), this.hz(n + 2, 2), .1, .018, 'square');
    this.beat++;
  }
  /** Climbs with the length of the purr. */
  chime(n: number): void { const f = this.hz(Math.min(14, Math.max(0, n)), 2); this.sound.tone(f, f * 1.01, .18, .08, 'sine'); this.sound.tone(f * 1.5, f * 1.5, .12, .04, 'sine'); }
}
