/**
 * Where everything in the town stands. The numbers are world units: x runs
 * east, z runs south to the harbour, and every front door looks south, because
 * the camera always looks north.
 */
export interface Place {
  id: string;
  /** Middle of the building. */
  x: number;
  z: number;
  /** Footprint that blocks walking and takes taps, and how tall it is. */
  w: number;
  d: number;
  h: number;
  /** Where a visitor stands to go in. */
  door: { x: number; z: number };
  /** Height of the name sign above the doorstep. */
  sign: number;
}

export const PLACES: Place[] = [
  { id: 'cathedral', x: -15.4, z: -20, w: 19, d: 12, h: 13, door: { x: -12.2, z: -12.6 }, sign: 5.2 },
  { id: 'guildhall', x: 0, z: -9.4, w: 9.4, d: 6, h: 9.5, door: { x: 0, z: -5.1 }, sign: 2.75 },
  { id: 'castle', x: 15, z: -21, w: 16, d: 12, h: 11, door: { x: 15, z: -13.4 }, sign: 5.2 },
  { id: 'tavern', x: -12.4, z: -3, w: 6.6, d: 4.6, h: 6.6, door: { x: -13.2, z: .7 }, sign: 3.8 },
  { id: 'market', x: 12.6, z: -4.4, w: 8, d: 4.8, h: 6.4, door: { x: 12.6, z: -.7 }, sign: 4 },
  { id: 'jobs', x: -3.2, z: .5, w: 3.6, d: .9, h: 2.9, door: { x: -3.2, z: 2.1 }, sign: 3.4 },
  { id: 'docks', x: -19.6, z: 8.3, w: 7.6, d: 5, h: 6.5, door: { x: -19, z: 12 }, sign: 3.8 },
  { id: 'carpenter', x: 20.4, z: 8.3, w: 6.4, d: 4.6, h: 5.6, door: { x: 19.6, z: 11.8 }, sign: 3.8 },
  { id: 'mill', x: 24.6, z: -7, w: 5.4, d: 5.4, h: 11, door: { x: 24, z: -3.2 }, sign: 4 },
];
export const place = (id: string): Place => PLACES.find(p => p.id === id)!;

/** The cat's first step into town. */
export const SPAWN = { x: .8, z: 7.2 };
/** Spots kept clear for visitors: two guild cats, two strays and the merchant. */
export const FRIEND_SPOTS = [{ x: 4.3, z: 4.6 }, { x: -7.6, z: 1.8 }];
export const STRAY_SPOTS = [{ x: -1.7, z: 9.9 }, { x: 3.7, z: 10 }];
export const MERCHANT_SPOT = { x: 9.2, z: .7 };

export const PIERS = [{ x: -9, long: 9 }, { x: 3.4, long: 8 }, { x: 14, long: 9 }];
export const PIER_W = 2.7;
export const QUAY = 15.8;

/** Plain houses: x, z, turn, floors. The two low ones stand between the camera and the doors of the mill and the cathedral. */
export const HOUSES: [number, number, number, number][] = [
  [-23.4, -4.6, 0, 3], [-23.6, 1.4, Math.PI / 2, 2], [-26, 8.6, 0, 3], [-25.4, -9.4, 0, 2],
  [21.6, -14.8, .1, 2], [27.2, 7.6, 0, 1],
  [-4, -19.6, 0, 3], [.6, -20.4, .06, 3], [5, -19.6, 0, 2], [-1.8, -25, 0, 2], [3.4, -25.4, 0, 3],
  [26.8, -13.6, 0, 3], [26, -20.4, .2, 2], [-7.2, -9.2, 0, 1], [7.4, -10, 0, 2],
];

export const LAMPS: [number, number][] = [
  [-5.6, -4.6], [5.6, -4.6], [-7.6, 5.4], [7.8, 5.8], [-5.9, .7], [3.6, -.8], [-9, -7.6], [9.4, -8.4],
  [-15.6, -11.6], [-8.8, -12], [11, -12.6], [19, -12.6], [-17.6, 1.6], [-20.4, 3.4], [16.8, 2.2], [21.6, -3.6],
  [22.8, 3.2], [-14, 12.8], [-4.4, 12.8], [8.4, 12.8], [15.4, 13], [-24, 13], [25, 13],
];

/** Wall corners, clockwise from the south-west quay tower. */
export const WALLS: [number, number][] = [
  [-29.4, 15.6], [-30.4, -4], [-27.6, -23], [-13, -30], [5, -31], [23.6, -29], [31, -16], [32, 1], [30.6, 15.6],
];
