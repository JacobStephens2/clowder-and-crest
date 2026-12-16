import jobsData from '../data/jobs.json';
import type { SaveData, CatSaveData } from './SaveManager';
import type { StatName } from '../utils/constants';
import { shuffled } from '../utils/helpers';
import { getCurrentFestival } from './GameSystems';
import { getLongWinterDay, isRestDay } from './ProgressionManager';
import { hasTrait } from './CatManager';

export interface JobDef {
  id: string;
  name: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  keyStats: StatName[];
  baseReward: number;
  maxReward: number;
  puzzleSkin: string;
  description: string;
  contested?: boolean;
}

const allJobs: JobDef[] = jobsData as JobDef[];

export function getAllJobs(): JobDef[] {
  return allJobs;
}

export function getJob(id: string): JobDef | undefined {
  return allJobs.find((j) => j.id === id);
}

export function generateDailyJobs(save: SaveData): JobDef[] {
  let available = [...allJobs];

  // Filter by chapter progression. Per playtest (2026-04-18): Ch.1
  // now opens both pest_control + courier (4 minigames on day 1) to
  // hook the player with variety from the start.
  if (save.chapter < 2) {
    // Chapter 1: pest control + courier, easy only
    available = available.filter((j) => ['pest_control', 'courier'].includes(j.category) && j.difficulty === 'easy');
  } else if (save.chapter < 3) {
    // Chapter 2: pest control + courier + detection, no hard
    available = available.filter((j) => ['pest_control', 'courier', 'detection'].includes(j.category) && j.difficulty !== 'hard');
  } else if (save.chapter < 4) {
    // Chapter 3: all categories unlock, no hard for new ones
    available = available.filter((j) => j.difficulty !== 'hard' || ['pest_control', 'courier', 'detection'].includes(j.category));
  }
  // Chapter 4+: everything available

  if (isRestDay(save) || getLongWinterDay(save)) return [];
  if (save.reputationScore < 10) available = available.filter((job) => job.id !== 'crest_pilgrimage');

  // Keep one tempting, premium offer for guilds outside the shadow pool.
  const stranger = save.chapter >= 3 && save.reputationScore >= -10
    ? shuffled(available.filter(job => job.category === 'shadow'))[0] : undefined;
  if (stranger) available = available.filter(job => job.category !== 'shadow' || job.id === stranger.id);

  // Per playtest (2026-04-18): "make sure there are always enough
  // jobs in a day for the number of cats in the guild." The base is
  // 3 + chapter/2, but never fewer than the roster size so every cat
  // can work if the player wants.
  const baseCount = 3 + Math.floor(save.chapter / 2);
  const count = Math.min(Math.max(baseCount, save.cats.length), available.length);

  const pool = shuffled(available);
  const selected = new Set<JobDef>();
  function reserve(category: string) {
    const job = pool.find(j => j.category === category);
    if (job) selected.add(job);
  }
  const festival = getCurrentFestival(save.day, save);
  if (festival) reserve(festival.category);
  if (save.chapter === 1 || (save.chapter === 3 && !save.flags.ratPlagueResolved)) reserve('pest_control');
  if (save.chapter === 1) reserve('courier');
  if (save.flags.inquisitionStarted && !save.flags.inquisitionResolved) {
    reserve('sacred');
    reserve('guard');
  }
  if (stranger) selected.add(stranger);
  // Give the player as many different games as possible before repeating.
  for (const job of pool) reserve(job.category);
  for (const job of pool) selected.add(job);
  const jobs = [...selected].slice(0, count);
  // The rival contests two ordinary contracts. Never force shadow work.
  const contested = save.chapter === 6 && !save.flags.rivalDefeated
    ? shuffled(jobs.filter(j => j.category !== 'shadow')).slice(0, 2) : [];
  return jobs.map(job => makeOffer(job, job === stranger, contested.includes(job)));
}

export function makeOffer(job: JobDef, premium: boolean, contested: boolean): JobDef {
  if (!premium || job.category !== 'shadow') return { ...job, contested };
  return { ...job, contested, baseReward: Math.floor(job.baseReward * 1.5), maxReward: Math.floor(job.maxReward * 1.5) };
}

export function getStatMatchScore(cat: CatSaveData, job: JobDef): number {
  if (job.keyStats.length === 0) return 0.5;
  const total = job.keyStats.reduce((sum, s) => sum + cat.stats[s], 0);
  const max = job.keyStats.length * 10;
  let score = total / max;

  // Trait modifiers
  if (hasTrait(cat, 'brave') && job.difficulty === 'hard') score += 0.1;
  if (hasTrait(cat, 'lazy')) score -= 0.08;
  if (hasTrait(cat, 'curious') && (job.category === 'courier' || job.category === 'detection')) score += 0.08;
  if (hasTrait(cat, 'pious') && (job.category === 'pest_control' || job.category === 'sacred')) score += 0.08;
  if (hasTrait(cat, 'brave') && job.category === 'guard') score += 0.08;
  if (hasTrait(cat, 'loyal') && job.category === 'guard') score += 0.05;
  if (hasTrait(cat, 'night_owl')) score += 0.05;
  if (hasTrait(cat, 'skittish') && job.difficulty === 'hard') score -= 0.1;
  if (hasTrait(cat, 'loyal')) score += 0.03;
  // A mischievous cat has a knack for some jobs. Keep previews and pay in sync.
  if (hasTrait(cat, 'mischievous')) score += (job.id.length + cat.breed.length) % 2 ? 0.1 : -0.05;

  // Mood modifiers
  if (cat.mood === 'happy') score += 0.1;
  else if (cat.mood === 'tired') score -= 0.08;
  else if (cat.mood === 'unhappy') score -= 0.15;

  // Specialization bonus/penalty (level 5 choice)
  if (cat.specialization) {
    if (cat.specialization === job.category) {
      score += 0.2; // +20% in specialized category
    } else {
      score -= 0.05; // -5% in other categories
    }
  }

  return Math.max(0, Math.min(1, score));
}

// Procedural job flavor text — varies each day for repeat jobs
const JOB_FLAVOR: Record<string, string[]> = {
  pest_control: [
    'The scratching in the walls is getting louder.',
    'Droppings found near the food stores again.',
    'A bold rat was spotted in broad daylight.',
    'The merchant is desperate — rats chewed through his best grain sack.',
  ],
  courier: [
    'An urgent message needs delivering before sunset.',
    'The recipient is impatient — speed is essential.',
    'The route passes through narrow alleys. Stay alert.',
    'A sealed letter, heavy with wax. Someone important awaits.',
  ],
  guard: [
    'Strange noises were heard last night near the perimeter.',
    'The night watch reported shadows moving near the gate.',
    'A valuable shipment arrives today. Extra vigilance required.',
    'The previous guard fell asleep on duty. Do better.',
  ],
  sacred: [
    'The candles have been flickering without wind.',
    'The faithful gather tonight. Your presence brings comfort.',
    'An old monk claims to have seen an omen in the smoke.',
    'The relics must be watched. Not all visitors are pilgrims.',
  ],
  detection: [
    'Something doesn\'t add up in the merchant\'s ledger.',
    'A trail of muddy pawprints leads somewhere unexpected.',
    'The witness keeps changing their story.',
    'Follow the scent. Trust your senses.',
  ],
  shadow: [
    'The target leaves at dusk. Be ready.',
    'No one can know you were here.',
    'The guild needs this done. Don\'t ask questions.',
    'A necessary evil. The fish will ease your conscience.',
  ],
};

export function getJobFlavor(jobId: string, category: string, day: number): string {
  const pool = JOB_FLAVOR[category];
  if (!pool || pool.length === 0) return '';
  const hash = (day * 31 + jobId.length * 17) % pool.length;
  return pool[hash];
}

export function getDifficultyThreshold(difficulty: string): number {
  switch (difficulty) {
    case 'easy': return 4;
    case 'medium': return 6;
    case 'hard': return 8;
    default: return 5;
  }
}
