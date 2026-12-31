import type { Stage } from '../engine';
import { DEFAULT_MOOD, type Mood } from '../mood';
import { INTERIORS } from './index';

const SKIES: Record<string, Partial<Mood>> = {
  day: { time: .1 }, gold: { time: .38 }, dusk: { time: .62 }, night: { time: 1 },
  snow: { season: 'winter', snow: 1, flakes: 1 }, rain: { rain: .8 }, fog: { fog: .5 }, plague: { plague: 1, fog: .55 },
};

/**
 * One room for lab.html. Its weather is chosen with ?sky=night,snow and not
 * with the lab's own switches, which would let it snow on the furniture.
 */
export function sampleRoom(id: string): Stage {
  const sky: Mood = { ...DEFAULT_MOOD, time: .1 };
  for (const name of (new URLSearchParams(location.search).get('sky') ?? 'day').split(',')) Object.assign(sky, SKIES[name]);
  const room = INTERIORS[id](sky).build({ lead: 'wildcat', visitors: [{ name: 'Mist', breed: 'russian_blue' }, { name: 'Duchess', breed: 'siamese' }] }, id);
  Object.assign(window, { __room: room });
  return room.stage;
}
