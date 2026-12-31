import type { SaveData } from '../systems/SaveManager';
import type { Mood, Season } from './mood';

/** Hour of the day, as the light scale used by the miniature. */
export const PHASE_LIGHT: Record<string, number> = { Dawn: .42, Morning: .1, Midday: 0, Afternoon: .3, Dusk: .62, Night: 1 };

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];

/**
 * What the weather is doing in the player's story. Seasons turn every two
 * weeks of guild days, starting in autumn when the first stray comes in from
 * the rain. The Long Winter and the plague overrule the calendar.
 */
export function storyMood(save: Pick<SaveData, 'day' | 'chapter' | 'flags'>, phase: string): Partial<Mood> {
  const flags = save.flags;
  const longWinter = !!flags.longWinterStarted && !flags.longWinterResolved;
  const plague = !!flags.ratPlagueStarted && !flags.ratPlagueResolved;
  const trial = !!flags.inquisitionStarted && !flags.inquisitionResolved;
  const day = Math.max(0, save.day - 1);
  const season = longWinter ? 'winter' : SEASONS[(2 + Math.floor(day / 14)) % 4];
  const wet = season !== 'winter' && !plague && (day * 7919) % 11 < 2;
  const foggy = !plague && !longWinter && (day * 6271) % 13 < 2;
  const cold = season === 'winter';
  return {
    time: PHASE_LIGHT[phase] ?? 0,
    season,
    snow: longWinter ? 1 : cold ? .72 : 0,
    flakes: longWinter ? 1 : cold && day % 3 === 0 ? .5 : 0,
    rain: wet ? .7 : 0,
    fog: plague ? .55 : foggy || trial ? .5 : 0,
    plague: plague ? 1 : 0,
  };
}
