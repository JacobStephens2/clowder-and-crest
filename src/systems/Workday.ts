import type { CatSaveData, SaveData, Workday } from './SaveManager';
import { getApproaches, type Approach } from './Approaches';
import { generateDailyJobs, getJob, getStatMatchScore, makeOffer, type JobDef } from './JobBoard';
import { getCurrentFestival } from './GameSystems';
import { isRestDay, getLongWinterDay } from './ProgressionManager';

// Only identifiers travel with the guild. Names, stats and pay always come
// from the game's catalogue, even for imported or cloud-restored games.
export function workday(save: SaveData): Workday {
  if (save.workday?.day === save.day) return save.workday;
  const jobs = generateDailyJobs(save);
  save.workday = {
    day: save.day,
    offers: jobs.map(j => j.id),
    premium: jobs.filter(j => j.baseReward !== getJob(j.id)?.baseReward).map(j => j.id),
    contested: jobs.filter(j => j.contested).map(j => j.id),
    won: [], failed: [], worked: [],
  };
  return save.workday;
}

export function dailyOffers(save: SaveData): JobDef[] {
  if (isRestDay(save) || getLongWinterDay(save)) return [];
  const today = workday(save);
  return today.offers.flatMap(id => {
    const job = getJob(id);
    return job ? [makeOffer(job, today.premium.includes(id), today.contested.includes(id))] : [];
  });
}

export function openOffers(save: SaveData): JobDef[] {
  const { won, failed } = workday(save);
  return dailyOffers(save).filter(job => !won.includes(job.id) && !failed.includes(job.id));
}

export function readyCats(save: SaveData): CatSaveData[] {
  const { worked } = workday(save);
  return save.cats.filter(cat => !worked.includes(cat.id) && !save.stationedCats.some(s => s.catId === cat.id));
}

export function fitBonus(job: JobDef, cat: CatSaveData): number {
  // A high match is worth up to three fish, never multiplied by stars.
  return Math.max(0, Math.floor(getStatMatchScore(cat, job) * 5) - 2);
}

export function commission(save: SaveData): { job: JobDef; game: Approach } | undefined {
  // Rotate through distinct approaches, so a board full of similar jobs
  // cannot crowd out the less common ones. Include completed offers here:
  // completing one job should never move today's seal onto a second job.
  const options = new Map<Approach, JobDef>();
  const festival = getCurrentFestival(save.day, save);
  for (const job of dailyOffers(save)) {
    if (festival && festival.category !== 'all' && job.category !== festival.category) continue;
    for (const key of getApproaches(job, save.chapter)) {
      if (!options.has(key)) options.set(key, job);
    }
  }
  if (!options.size) return;
  const opening: Approach[] = ['hunt', 'courier_run', 'sokoban', 'chase'];
  const games = save.chapter === 1 && !festival ? opening : [...options.keys()];
  const game = games[(save.day - 1) % games.length];
  const job = options.get(game);
  return job && { job, game };
}

export function sealCount(save: SaveData): number {
  return Math.max(0, Math.floor(Number(save.flags.guildSeals) || 0)) % 3;
}

export function recordSuccess(save: SaveData, job: JobDef, cat: CatSaveData, game: Approach, stars: number) {
  const today = workday(save);
  const request = commission(save);
  const sealed = request?.job.id === job.id && request.game === game && save.flags.lastSealDay !== save.day;
  const encore = sealed && stars >= 2;
  if (sealed) {
    const count = sealCount(save) + 1;
    save.flags.lastSealDay = save.day;
    save.flags.guildSeals = count % 3;
    if (count === 3) save.flags.feastTonight = true;
  }
  today.won.push(job.id);
  if (!encore) today.worked.push(cat.id);
  return { sealed, encore, feast: sealed && !!save.flags.feastTonight };
}

export function settleRivalDay(save: SaveData) {
  if (save.chapter !== 6 || save.flags.rivalDefeated) return;
  const contested = dailyOffers(save).filter(job => job.contested);
  if (!contested.length) return;
  const lost = contested.filter(job => !workday(save).won.includes(job.id)).length;
  // A clean sweep wins even if the player has never lost a contract.
  const influence = Math.max(0, (Number(save.flags.rivalInfluence) || 0) + (lost || -2));
  save.flags.rivalInfluence = influence;
  if (influence === 0) save.flags.rivalDefeated = true;
  return { lost, influence };
}
