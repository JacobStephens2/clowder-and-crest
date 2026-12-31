/** Every round can be replayed exactly: rules draw from here, never from Math.random. */
export type Random = (() => number) & { range(a: number, b: number): number; int(n: number): number; pick<T>(list: readonly T[]): T };
export function random(seed: number): Random {
  let s = seed >>> 0 || 1;
  const next = (() => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Random;
  next.range = (a, b) => a + (b - a) * next();
  next.int = n => Math.floor(next() * n);
  next.pick = list => list[next.int(list.length)];
  return next;
}
