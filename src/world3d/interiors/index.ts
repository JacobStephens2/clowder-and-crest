import type { Mood } from '../mood';
import { carpenter } from './carpenter';
import { castle } from './castle';
import { cathedral } from './cathedral';
import { docks } from './docks';
import { market } from './market';
import { mill } from './mill';
import type { RoomKit } from './room';
import { tavern } from './tavern';

/** Every place on the town map that has an inside. */
export const INTERIORS: Record<string, (sky: Mood) => RoomKit> = { cathedral, castle, tavern, market, docks, mill, carpenter };
