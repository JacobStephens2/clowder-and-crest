import type { Season } from '../mood';
import { openTown, PLACES, SPAWN, STRAY_SPOTS, FRIEND_SPOTS, MERCHANT_SPOT } from '../town';

/** /lab.html?stage=town&at=docks (or at=3,9), plus tier=0..2, festival, sick, buried, trial, cut, frame. */
export function sample() {
  const q = new URLSearchParams(location.search);
  const started = performance.now();
  const town = openTown({
    season: (q.get('season') as Season) ?? 'autumn', tier: Number(q.get('tier') ?? 2),
    festival: q.has('festival'), plague: q.has('sick'), buried: q.has('buried'), inquisition: q.has('trial'),
  });
  console.warn(`town built in ${Math.round(performance.now() - started)} ms`);
  const at = q.get('at') ?? '';
  const spot = PLACES.find(p => p.id === at)?.door ?? (at.includes(',') ? { x: Number(at.split(',')[0]), z: Number(at.split(',')[1]) } : SPAWN);
  town.setLead('wildcat');
  town.lead.facing = 'east';
  town.addVisitor('a', { breed: 'russian_blue' }, FRIEND_SPOTS[0]);
  town.addVisitor('b', { breed: 'tuxedo' }, FRIEND_SPOTS[1], 'south', true);
  town.addVisitor('c', { breed: 'bengal' }, STRAY_SPOTS[0], 'east');
  town.addVisitor('d', { breed: 'siamese' }, STRAY_SPOTS[1]);
  town.addVisitor('m', { picture: 'assets/sprites/guard.png', size: 2 }, MERCHANT_SPOT);
  town.place(spot);
  town.setMood({ time: Number(q.get('time') ?? .3) });
  Object.assign(window, { __town: town });
  return town.stage;
}
