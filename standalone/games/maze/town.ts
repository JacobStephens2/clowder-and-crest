import { random, type Random } from '../../shell/random';

/** 0 right, 1 down, 2 left, 3 up. */
export type Dir = 0 | 1 | 2 | 3;
export const DX = [1, 0, -1, 0] as const;
export const DY = [0, 1, 0, -1] as const;
export const back = (d: Dir): Dir => ((d + 2) % 4) as Dir;
export const HOUSE = 0, STREET = 1, ROOF = 2, SEWER = 3;

export interface Spec {
  name: string; long: number; short: number; seed: number;
  rats: number; thieves: number; king: number; fish: number;
  hounds: number; bulldogs: number; collies: number;
  washing: number; geese: number; lamps: number; roofs: number; sewers: number; gates: number; bells: number;
}
export interface Town {
  w: number; h: number; cell: Uint8Array;
  start: number; startDir: Dir; kennels: number[]; rats: number[]; fish: number[];
  washing: number[]; geese: number[]; lamps: number[]; gates: number[]; bells: number[];
  /** Sewer mouths, two by two: 0 leads to 1, 2 leads to 3. */
  mouths: number[];
}

/** Split a side into streets with one to three houses between them. */
function streets(length: number, r: Random): number[] {
  for (;;) {
    const at = [0];
    while (at[at.length - 1] < length - 1) at.push(at[at.length - 1] + 2 + (r() < .55 ? 1 : 0) + (r() < .12 ? 1 : 0));
    if (at[at.length - 1] === length - 1) return at;
  }
}

/**
 * Lays out a quarter: crooked blocks of houses, never a dead end, and always a
 * second way round every block. `tall` gives the same quarter on its side, so a
 * phone held upright and a wide screen play the same alley.
 */
export function buildTown(s: Spec, tall: boolean): Town {
  const r = random(s.seed * 7919 + 17);
  const W = s.long, H = s.short;
  const at = (x: number, y: number) => y * W + x;
  const cell = new Uint8Array(W * H);
  const xs = streets(W, r), ys = streets(H, r);
  const nx = xs.length, ny = ys.length;
  // Streets between crossings; some are built over, as long as nobody gets stuck.
  type Edge = { a: number; b: number; on: boolean };
  const edges: Edge[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (i + 1 < nx) edges.push({ a: j * nx + i, b: j * nx + i + 1, on: true });
    if (j + 1 < ny) edges.push({ a: j * nx + i, b: (j + 1) * nx + i, on: true });
  }
  const degree = (n: number) => edges.filter(e => e.on && (e.a === n || e.b === n)).length;
  const joined = () => {
    const seen = new Set([0]); const todo = [0];
    while (todo.length) { const n = todo.pop()!; for (const e of edges) if (e.on) { const o = e.a === n ? e.b : e.b === n ? e.a : -1; if (o >= 0 && !seen.has(o)) { seen.add(o); todo.push(o); } } }
    return seen.size === nx * ny;
  };
  const bridges = () => edges.some(e => { if (!e.on) return false; e.on = false; const bad = !joined(); e.on = true; return bad; });
  const order = edges.map(e => ({ e, k: r() })).sort((a, b) => a.k - b.k).map(o => o.e);
  let cuts = Math.round(edges.length * .24);
  for (const e of order) {
    if (!cuts) break;
    if (degree(e.a) < 3 || degree(e.b) < 3) continue;
    e.on = false;
    if (!joined() || bridges()) { e.on = true; continue; }
    cuts--;
  }
  for (const e of edges) if (e.on) {
    const x0 = xs[e.a % nx], y0 = ys[Math.floor(e.a / nx)], x1 = xs[e.b % nx], y1 = ys[Math.floor(e.b / nx)];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) cell[at(x, y)] = STREET;
  }
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
  const type = (x: number, y: number) => inside(x, y) ? cell[at(x, y)] : HOUSE;
  const near = (i: number) => [0, 1, 2, 3].filter(d => type(i % W + DX[d], Math.floor(i / W) + DY[d]) !== HOUSE);
  const shuffle = (list: number[]) => list.map(v => ({ v, k: r() })).sort((a, b) => a.k - b.k).map(o => o.v);
  const all = Array.from(cell.keys());
  const dist = (from: number) => {
    const d = new Int16Array(W * H).fill(-1); d[from] = 0; const q = [from];
    for (let k = 0; k < q.length; k++) for (let n = 0; n < 4; n++) {
      const x = q[k] % W + DX[n], y = Math.floor(q[k] / W) + DY[n];
      if (type(x, y) === STREET && d[at(x, y)] < 0) { d[at(x, y)] = d[q[k]] + 1; q.push(at(x, y)); }
    }
    return d;
  };
  const gap = (a: number, b: number) => Math.abs(a % W - b % W) + Math.abs(Math.floor(a / W) - Math.floor(b / W));

  // Ways over the roofs: across one thin row of houses, where walking round is long.
  const spans: number[][] = [];
  for (const i of all) if (cell[i] === STREET) for (const d of [0, 1]) {
    const x = i % W, y = Math.floor(i / W); const path: number[] = [];
    let k = 1;
    while (type(x + DX[d] * k, y + DY[d] * k) === HOUSE && inside(x + DX[d] * k, y + DY[d] * k) && k < 4) path.push(at(x + DX[d] * k, y + DY[d] * k)), k++;
    if (path.length && path.length < 3 && type(x + DX[d] * k, y + DY[d] * k) === STREET && dist(i)[at(x + DX[d] * k, y + DY[d] * k)] >= 5) spans.push(path);
  }
  const taken = new Set<number>();
  const clearOf = (p: number) => near(p).every(d => cell[p + DX[d] + DY[d] * W] === STREET);
  const chosen: number[] = [];
  for (const k of shuffle(spans.map((_, n) => n))) {
    if (chosen.length >= s.roofs) break;
    const path = spans[k];
    if (path.some(p => taken.has(p) || !clearOf(p)) || chosen.some(o => gap(spans[o][0], path[0]) < 4)) continue;
    chosen.push(k);
    for (const p of path) { cell[p] = ROOF; taken.add(p); for (let d = 0; d < 4; d++) taken.add(p + DX[d] + DY[d] * W); }
  }
  // Sewer mouths: a hole cut into a house that opens on exactly one street.
  const mouths: number[] = [];
  const holes = shuffle(all.filter(i => cell[i] === HOUSE && near(i).length === 1 && type(i % W + DX[near(i)[0]], Math.floor(i / W) + DY[near(i)[0]]) === STREET && !taken.has(i)));
  for (let k = 0; k < s.sewers; k++) {
    const a = holes.find(h => !taken.has(h) && mouths.every(m => gap(m, h) >= 4));
    if (a === undefined) break;
    const b = holes.filter(h => !taken.has(h) && gap(a, h) >= Math.min(8, W * .5) && mouths.every(m => gap(m, h) >= 3))[0];
    if (b === undefined) break;
    for (const m of [a, b]) { mouths.push(m); cell[m] = SEWER; taken.add(m); for (let d = 0; d < 4; d++) taken.add(m + DX[d] + DY[d] * W); }
  }

  const road = all.filter(i => cell[i] === STREET);
  const mid = Math.floor(H / 2);
  const start = road.slice().sort((a, b) => (a % W * 1.5 + Math.abs(Math.floor(a / W) - mid)) - (b % W * 1.5 + Math.abs(Math.floor(b / W) - mid)))[0];
  const far = dist(start);
  const straight = (i: number) => { const n = near(i); return n.length === 2 && n[0] % 2 === n[1] % 2; };
  const used = new Set([start]);
  const place = (n: number, from: number[], apart: number, others: number[] = []) => {
    const out: number[] = [];
    for (let space = apart; space > 0 && out.length < n; space--) for (const i of from) {
      if (out.length >= n) break;
      if (used.has(i) || [...out, ...others].some(o => gap(o, i) < space)) continue;
      out.push(i); used.add(i);
    }
    return out;
  };
  const middles = shuffle(road.filter(i => straight(i) && far[i] > 2));
  const corners = shuffle(road.filter(i => near(i).filter(d => cell[i + DX[d] + DY[d] * W] === STREET).length > 2 && far[i] > 2));
  const lamps = place(s.lamps, corners, 5);
  const bells = place(s.bells, corners, 6);
  const gates = place(s.gates, middles, 5);
  const washing = place(s.washing, middles, 5, gates);
  const geese = place(s.geese, middles, 5, [...washing, ...gates]);
  const fish = place(s.fish, shuffle(road.filter(i => far[i] > 2)), 4);
  const count = s.hounds + s.bulldogs + s.collies;
  const kennels = place(count, road.slice().sort((a, b) => far[b] - far[a]), 4);
  const rats = place(Math.min(s.rats, Math.max(2, 4 - s.thieves - s.king)) + s.thieves + s.king, shuffle(road.filter(i => far[i] > 3)), 5);
  const first = near(start).find(d => cell[start + DX[d] + DY[d] * W] === STREET) ?? 0;
  const t: Town = { w: W, h: H, cell, start, startDir: first as Dir, kennels, rats, fish, washing, geese, lamps, gates, bells, mouths };
  if (!tall) return t;
  // The same quarter with its long side upright.
  const flip = (i: number) => (i % W) * H + Math.floor(i / W);
  const turned = new Uint8Array(W * H);
  cell.forEach((c, i) => { turned[flip(i)] = c; });
  // Start at the bottom: a phone player looks up the street.
  const down = (i: number) => { const x = i % H, y = Math.floor(i / H); return (W - 1 - y) * H + x; };
  const both = (i: number) => down(flip(i));
  const out = new Uint8Array(W * H);
  turned.forEach((c, i) => { out[down(i)] = c; });
  return {
    w: H, h: W, cell: out, start: both(start), startDir: ([3, 0, 1, 2] as Dir[])[first],
    kennels: kennels.map(both), rats: rats.map(both), fish: fish.map(both), washing: washing.map(both), geese: geese.map(both),
    lamps: lamps.map(both), gates: gates.map(both), bells: bells.map(both), mouths: mouths.map(both),
  };
}
