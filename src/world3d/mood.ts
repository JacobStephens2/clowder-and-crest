import { Color } from 'three';

/** Everything about light and weather that a view can ask for. `time` runs
 *  0 = bright day, .35 = golden hour, .62 = dusk, 1 = deep night. */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export interface Mood {
  time: number;
  season: Season;
  /** 0..1 lying snow, on every upward face. */
  snow: number;
  /** 0..1 falling flakes / rain drops, drawn in the final pass. */
  flakes: number;
  rain: number;
  /** 0..1 thick ground fog. */
  fog: number;
  /** 0..1 sickly green cast during the rat plague. */
  plague: number;
  /** Indoors the sun is a weak shaft and lamps do the work. */
  indoor: boolean;
  /** Extra multiplier on lamp and candle light. */
  lamps: number;
}

export const DEFAULT_MOOD: Mood = {
  time: 1, season: 'autumn', snow: 0, flakes: 0, rain: 0, fog: 0, plague: 0, indoor: false, lamps: 1,
};

interface Key {
  t: number; sun: string; si: number; az: number; el: number; sky: string; ground: string; hemi: number;
  top: string; mid: string; bot: string; fog: string; deep: string; glint: string; lamp: number; lit: number; night: number;
}

const KEYS: Key[] = [
  { t: 0, sun: '#fff0d0', si: 3.9, az: -.6, el: .95, sky: '#a8c8f0', ground: '#a08870', hemi: 2.3, top: '#4f8ed0', mid: '#93c0e6', bot: '#e8e6d8', fog: '#b8cfe2', deep: '#2a5f80', glint: '#ffffff', lamp: 0, lit: 0, night: 0 },
  { t: .35, sun: '#ffb060', si: 4.6, az: -.8, el: .5, sky: '#a8a0d8', ground: '#a07868', hemi: 2, top: '#5470b8', mid: '#d898a0', bot: '#ffc880', fog: '#e8b8a4', deep: '#3a4a78', glint: '#ffd090', lamp: .3, lit: .35, night: 0 },
  { t: .62, sun: '#f09a98', si: 1.7, az: -1.2, el: .38, sky: '#8488e0', ground: '#75508a', hemi: 1.6, top: '#2a2a68', mid: '#6a4a94', bot: '#f09078', fog: '#7a5c98', deep: '#20285c', glint: '#f0a0a0', lamp: .95, lit: .95, night: .5 },
  { t: 1, sun: '#8aa4f0', si: 1.5, az: .55, el: .8, sky: '#7488dc', ground: '#4c4078', hemi: 1.55, top: '#0d1236', mid: '#1f2a62', bot: '#46508c', fog: '#2e386e', deep: '#0c1440', glint: '#a0b8f0', lamp: 1.05, lit: 1.1, night: 1 },
];

export interface Light {
  sun: Color; sunPower: number; azimuth: number; elevation: number;
  sky: Color; ground: Color; hemi: number;
  top: Color; mid: Color; bot: Color; fog: Color; deep: Color; glint: Color;
  lamp: number; lit: number; night: number;
}

/** Blend the four hand-picked light keys, then bend them for weather. */
export function lightFor(mood: Mood): Light {
  let i = 0;
  while (i < KEYS.length - 2 && mood.time > KEYS[i + 1].t) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const f = Math.min(1, Math.max(0, (mood.time - a.t) / (b.t - a.t)));
  const color = (k: 'sun' | 'sky' | 'ground' | 'top' | 'mid' | 'bot' | 'fog' | 'deep' | 'glint') => new Color(a[k]).lerp(new Color(b[k]), f);
  const num = (k: 'si' | 'az' | 'el' | 'hemi' | 'lamp' | 'lit' | 'night') => a[k] + (b[k] - a[k]) * f;
  const out: Light = {
    sun: color('sun'), sunPower: num('si'), azimuth: num('az'), elevation: num('el'),
    sky: color('sky'), ground: color('ground'), hemi: num('hemi'),
    top: color('top'), mid: color('mid'), bot: color('bot'), fog: color('fog'), deep: color('deep'), glint: color('glint'),
    lamp: num('lamp'), lit: num('lit'), night: num('night'),
  };
  // The sun sets and the moon rises between dusk and night: fade through dark
  // rather than sweeping one light across the whole sky.
  if (i === 2) {
    const early = f < .5;
    out.azimuth = early ? a.az : b.az;
    out.elevation = early ? a.el : b.el;
    out.sunPower = early ? a.si * (1 - f * 2) : b.si * (f * 2 - 1);
  }
  if (mood.fog > 0) {
    out.sunPower *= 1 - mood.fog * .55;
    out.sky.lerp(out.fog, mood.fog * .5);
    out.hemi *= 1 + mood.fog * .15;
  }
  if (mood.plague > 0) {
    const sick = new Color('#6f8a4a');
    for (const c of [out.sky, out.mid, out.bot, out.fog]) c.lerp(sick, mood.plague * .42);
    out.sunPower *= 1 - mood.plague * .3;
  }
  if (mood.indoor) {
    out.sunPower = .55 + out.sunPower * .12;
    out.azimuth = -.75;
    out.elevation = .9;
    out.sky = new Color('#8f86b8').lerp(out.sky, .35);
    out.ground = new Color('#7a4a38');
    out.hemi = 1.25;
    out.lamp = 1.15;
    out.lit = Math.max(out.lit, .15);
  }
  out.lamp *= mood.lamps;
  return out;
}
