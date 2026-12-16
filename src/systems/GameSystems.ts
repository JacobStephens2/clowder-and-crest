import type { CatSaveData } from './SaveManager';

// The first win sets this cat's streak for the day. An encore neither
// breaks it nor counts as another day. Each save carries its own history.
export function getComboMultiplier(cat: CatSaveData, category: string, day: number): number {
  const streak = cat.streak;
  return streak?.category === category && streak.lastDay === day - 1
    ? 1 + Math.min(streak.count, 5) * 0.05 : 1;
}

export function updateCombo(cat: CatSaveData, category: string, day: number): number {
  const streak = cat.streak;
  if (streak?.lastDay === day) return streak.count;
  const count = streak?.category === category && streak.lastDay === day - 1 ? streak.count + 1 : 1;
  cat.streak = { category, count, lastDay: day };
  return count;
}

// ── Daily cat wish system ──
export function getDailyWish(day: number, cats: { id: string; name: string }[], ownedFurniture?: string[]): { catId: string; catName: string; wish: string; reward: string; requiresFurniture?: string; matchingFurniture?: string } | null {
  if (cats.length < 2) return null;
  const rng = (day * 7919) % cats.length;
  const cat = cats[rng];
  const wishes = [
    { wish: 'wants a fish treat', reward: '+5 mood', furniture: 'fish_barrel' },
    { wish: 'wants to explore a room', reward: '+2 bond' },
    { wish: 'wants to scratch something', reward: '+1 agility', furniture: 'scratching_post' },
    // Per playtest (2026-04-18): "this should be able to be fulfilled
    // by any sleeping furniture." Changed from straw_bed to any of the
    // three sleeping-room items.
    { wish: 'wants to nap in a warm spot', reward: '+3 mood', furniture: 'straw_bed', altFurniture: ['woolen_blanket', 'cushioned_basket'] },
    { wish: 'wants to play with a friend', reward: '+3 bond', furniture: 'potted_catnip' },
  ];
  const pick = wishes[(day * 1013) % wishes.length];

  // Check if player has the required furniture (or an alternative)
  if (pick.furniture && ownedFurniture) {
    const allOptions = [pick.furniture, ...(pick.altFurniture ?? [])];
    const matchingFurniture = allOptions.find(f => ownedFurniture.includes(f));
    if (!matchingFurniture) {
      return { catId: cat.id, catName: cat.name, wish: pick.wish, reward: pick.reward, requiresFurniture: pick.furniture };
    }
    return { catId: cat.id, catName: cat.name, wish: pick.wish, reward: pick.reward, matchingFurniture };
  }

  return { catId: cat.id, catName: cat.name, wish: pick.wish, reward: pick.reward };
}

// ── Festival system ──
const FESTIVALS = [
  { name: 'Feast of St. Gertrude', bonus: 'All pest control jobs pay double today.', category: 'pest_control', multiplier: 2 },
  { name: 'Market Festival', bonus: 'All courier jobs pay double today.', category: 'courier', multiplier: 2 },
  { name: 'Night of the Watch', bonus: 'All guard jobs pay double today.', category: 'guard', multiplier: 2 },
  { name: 'Festival of Lights', bonus: 'All sacred jobs pay double today.', category: 'sacred', multiplier: 2 },
  { name: 'Day of Mysteries', bonus: 'All detection jobs pay double today.', category: 'detection', multiplier: 2 },
  { name: 'Fisherman\'s Bounty', bonus: 'All jobs pay +50% today.', category: 'all', multiplier: 1.5 },
  { name: 'Guild Anniversary', bonus: 'All jobs pay +50%. Celebrate!', category: 'all', multiplier: 1.5 },
];

// Market day comes just before the weekly Day of Rest.
export function getCurrentFestival(day: number, save: { chapter: number; flags: Record<string, unknown> }): typeof FESTIVALS[number] | null {
  if (day % 7 !== 6) return null;
  const f = save.flags;
  if ((f.ratPlagueStarted && !f.ratPlagueResolved) || (f.longWinterStarted && !f.longWinterResolved) ||
      (f.inquisitionStarted && !f.inquisitionResolved)) return null;
  const festival = FESTIVALS[Math.floor(day / 7) % FESTIVALS.length];
  if (save.chapter < 3 && ['guard', 'sacred'].includes(festival.category)) return FESTIVALS[1];
  if (save.chapter < 2 && festival.category === 'detection') return FESTIVALS[0];
  return festival;
}

// ── Analytics ──
export function trackEvent(name: string, params?: Record<string, any>): void {
  try { (window as any).gtag?.('event', name, params); } catch { /* ignore */ }
}
