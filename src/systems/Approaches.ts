import type { JobDef } from './JobBoard';

// The board, assignment picker and daily commission must offer the same games.
export const approaches = {
  hunt: ['Rat Hunt', 'Tap the rats. Spare the red ones.'],
  chase: ['Chase', 'Gather the dots and dodge the dogs.'],
  courier_run: ['Sprint', 'Switch lanes and deliver the parcel.'],
  sokoban: ['Crates', 'Push each crate onto a marked tile.'],
  scent_trail: ['Track', 'Use distances to find the hidden scent.'],
  fishing: ['Fishing', 'Keep the fish in the catch zone.'],
  roof_scout: ['Rooftops', 'Leap from ledge to ledge to reach the top.'],
  patrol: ['Patrol', 'Drive off prowlers and relight lanterns.'],
  brawl: ['Brawl', 'Dodge the windups and clear each wave.'],
  ritual: ['Ritual', 'Repeat the candle sequence.'],
  nonogram: ['Read Signs', 'Use the numbers to uncover the picture.'],
  puzzle: ['Slide Blocks', 'Clear a path to the exit.'],
  heist: ['Pick Lock', 'Line up the rings of the lock.'],
  stealth: ['Sneak', 'Slip past the patrols unseen.'],
  pounce: ['Pounce', 'Aim your leap and unleash your special move.'],
} as const;
export type Approach = keyof typeof approaches;
const byCategory: Record<string, [Approach, number][]> = {
  pest_control: [['hunt', 1], ['chase', 1]],
  courier: [['courier_run', 1], ['sokoban', 1], ['roof_scout', 3], ['puzzle', 4]],
  guard: [['patrol', 3], ['brawl', 3], ['pounce', 5]],
  sacred: [['fishing', 2], ['ritual', 4], ['nonogram', 4]],
  detection: [['scent_trail', 2], ['chase', 1], ['stealth', 5]],
  shadow: [['heist', 5], ['stealth', 5], ['nonogram', 4]],
};

export function getApproaches(job: JobDef, chapter: number): Approach[] {
  const options = (byCategory[job.category] ?? []).filter(([, min]) => min <= chapter).map(([key]) => key);
  if (options.length < 2 && !options.includes('chase')) options.push('chase');
  if (options.length < 2) options.push('hunt');
  return options;
}

const buildings: Record<string, string> = {
  mill: 'Mill', granary: 'Mill', bakery: 'Mill', tavern: 'Tavern',
  cathedral: 'Cathedral', monastery: 'Cathedral', tower: 'Cathedral',
  docks: 'Docks', ship: 'Docks', warehouse: 'Docks',
  castle: 'Castle', manor: 'Castle', night: 'Market', garden: 'Market', market: 'Market',
};
export function destination(job: JobDef): string {
  return buildings[job.puzzleSkin] ?? 'Market';
}

export function jobArt(job: JobDef): string {
  const skin = ['monastery', 'night', 'ship'].includes(job.puzzleSkin) ? job.puzzleSkin : destination(job).toLowerCase();
  return `assets/sprites/jobs/${skin}.png`;
}
