import type { Spec } from './town';

export interface Level extends Spec { district: number; tip?: { text: string; until: string }; par: number }
export const DISTRICTS = ['Dusk Market', 'Moonlit Old Town', 'Foggy Docks', 'Snowy Castle'] as const;

const KEYS = { r: 'rats', t: 'thieves', k: 'king', f: 'fish', h: 'hounds', b: 'bulldogs', c: 'collies', w: 'washing', g: 'geese', L: 'lamps', o: 'roofs', s: 'sewers', p: 'gates', n: 'bells' } as const;
type Row = [name: string, long: number, short: number, seed: number, what: string, par: number, tip?: string, until?: string];
const ROWS: Row[] = [
  // Dusk Market: rats, dogs that follow a trail, the hiss, washing lines, geese
  ['First Catch', 11, 7, 1101, 'r3 f2', 16, 'Rats! Run them down.', 'rat'],
  ['Someone Followed', 11, 7, 1302, 'r4 f3 h1', 15, 'Paw prints show where a dog will go.', 'rat'],
  ['Purr and Hiss', 13, 7, 503, 'r5 f4 h1', 22, 'Fish fill your purr. When it is full: HISS!', 'hiss'],
  ['Two Noses', 13, 7, 504, 'r5 f4 h2', 16],
  ['Washing Day', 13, 7, 1105, 'r5 f4 h1 w3', 24, 'Run under the washing. It drops on whoever comes next.', 'wrap'],
  ['Clean Sheets', 13, 9, 506, 'r6 f4 h2 w3', 26],
  ['Baker\'s Corner', 15, 9, 607, 'r6 f5 h2 w2', 30],
  ['Goose Gander', 13, 9, 208, 'r6 f4 h2 g2', 23, 'A woken goose calls every dog to her. Then be elsewhere!', 'honk'],
  ['Feathers Fly', 15, 9, 409, 'r7 f5 h2 g2 w2', 33],
  ['Market Close', 15, 9, 810, 'r8 f5 h2 g2 w3', 28],
  // Moonlit Old Town: the bulldog's charge, lamps and shadows, over the roofs
  ['Bull at a Wall', 13, 9, 1311, 'r5 f4 b1', 21, 'He growls, then charges. Step aside, then bop him!', 'bonk'],
  ['Bully Lane', 15, 9, 712, 'r6 f5 b1 h1', 22],
  ['Skittles', 15, 9, 213, 'r6 f5 b2 w2', 29],
  ['Lights Out', 15, 9, 1014, 'r6 f4 b1 h1 L4', 22, 'Run past a lamp to put it out. In the dark, dogs lose you.', 'lamp'],
  ['Night Eyes', 15, 9, 15, 'r6 f5 b2 L5', 34],
  ['Lamplighter\'s Loss', 15, 9, 716, 'r7 f5 b1 h2 L5', 36],
  ['Over the Tiles', 15, 9, 17, 'r7 f5 h2 o3', 35, 'Climb the crates: dogs cannot follow you over the roofs.', 'roof'],
  ['Chimney Hop', 15, 9, 918, 'r7 f5 b1 h2 o3', 28],
  ['Tiles and Lamps', 15, 9, 1119, 'r7 f5 b2 h1 o3 L4', 27],
  ['Old Town Riot', 17, 9, 420, 'r8 f6 b1 h2 o3 w2 g1', 41],
  // Foggy Docks: sewers, the collie that cuts you off, the fish thief
  ['Down the Drain', 13, 9, 1021, 'r6 f4 h2 s1', 27, 'Rats use the drains. So can you!', 'warp'],
  ['Wet Whiskers', 15, 9, 122, 'r7 f5 h1 b1 s2', 34],
  ['Bilge Rats', 15, 9, 1323, 'r8 f5 h2 s2 g1', 36],
  ['The Clever One', 13, 9, 724, 'r5 f4 c1', 22, 'The collie runs to where you are going. Double back!', 'near'],
  ['Heel and Turn', 15, 9, 325, 'r7 f5 c1 h1 w2', 29],
  ['Fogbound', 15, 9, 1126, 'r7 f5 c1 b1 L4 s1', 39],
  ['Stop, Thief!', 15, 9, 27, 't1 r5 f6 h2', 27, 'That big rat steals your fish. Catch him and take them back!', 'stolen'],
  ['Partners in Crime', 15, 9, 1028, 't2 r5 f6 c1 h1 s1', 28],
  ['Smugglers\' Steps', 15, 9, 329, 't1 r6 f6 c1 b1 o2 s1', 24],
  ['High Tide', 17, 11, 1330, 't2 r5 f7 c1 b1 s2 g1', 35],
  // Snowy Castle: gates that shut behind you, the bell, the King of Rats
  ['Mind the Gate', 15, 9, 331, 'r7 f5 h2 p3', 35, 'The gate falls shut behind you. You fit through the bars, dogs do not!', 'gate'],
  ['Portcullis', 15, 9, 132, 'r6 f5 c1 h1 p3 w1 o1', 28],
  ['Cold Paws', 15, 9, 233, 'r6 f5 b1 c1 p2 w1', 21],
  ['Ring the Bell', 15, 9, 834, 'r6 f5 h1 c1 n2 w1', 21, 'Every dog must howl when the bell rings. Bop them!', 'bell'],
  ['Midnight Mass', 15, 9, 335, 't1 r5 f6 h1 b1 c1 n2 w1', 22],
  ['Watch Change', 17, 9, 36, 'r7 f6 h1 b1 c1 n1 p2 L4 w1', 39],
  ['The Rat King', 15, 9, 737, 'k1 r4 f5 h2', 48, 'The King of Rats! It takes three bites.', 'king'],
  ['Royal Guard', 15, 9, 1338, 'k1 r3 f5 h1 c1 w3 p1 n1', 30],
  ['Crown Drains', 17, 9, 139, 'k1 r5 f6 h1 b1 c1 s2 L4', 70],
  ['The Long Midnight', 17, 11, 1740, 'k1 t1 r5 f8 h1 b1 c1 w2 o3 n2', 48],
];
export const LEVELS: Level[] = ROWS.map(([name, long, short, seed, what, par, tip, until], i) => {
  const spec: Level = { name, long, short, seed, district: Math.floor(i / 10), par, rats: 0, thieves: 0, king: 0, fish: 0, hounds: 0, bulldogs: 0, collies: 0, washing: 0, geese: 0, lamps: 0, roofs: 0, sewers: 0, gates: 0, bells: 0, ...(tip ? { tip: { text: tip, until: until! } } : {}) };
  for (const w of what.split(' ')) spec[KEYS[w[0] as keyof typeof KEYS]] = Number(w.slice(1));
  return spec;
});

export interface Breed { id: 'wildcat' | 'russian_blue' | 'tuxedo' | 'maine_coon' | 'siamese' | 'bengal'; name: string; gift: string; stars: number }
export const CATS: Breed[] = [
  { id: 'wildcat', name: 'Wildcat', gift: 'Springs further', stars: 0 },
  { id: 'tuxedo', name: 'Tuxedo', gift: 'Starts nearly full of purr', stars: 8 },
  { id: 'russian_blue', name: 'Russian Blue', gift: 'So quiet that geese sleep on', stars: 20 },
  { id: 'siamese', name: 'Siamese', gift: 'Close shaves purr twice as much', stars: 36 },
  { id: 'maine_coon', name: 'Maine Coon', gift: 'A longer, louder hiss', stars: 55 },
  { id: 'bengal', name: 'Bengal', gift: 'Quicker on her paws', stars: 78 },
];
/** One star for the rats, one for every fish, one for beating the clock. */
export const starsFor = (r: { fishGot: number; fish: unknown[]; time: number }, level: Level): number =>
  1 + (r.fishGot >= r.fish.length ? 1 : 0) + (r.time <= level.par * 60 ? 1 : 0);
