/// <reference types="vite/client" />
// Throwaway. Compare three laptop layouts on /?variant=A, B, or C using one in-memory guild.
import './Laptop.prototype.css';
import { createDefaultSave, type SaveData } from '../systems/SaveManager';
import { getBreed } from '../systems/CatManager';
import { getDailyWish } from '../systems/GameSystems';
import { calculateDailyUpkeep } from '../systems/GuildMetrics';
import { openOffers, commission } from '../systems/Workday';
import { jobBoardHtml, portrait } from './GuildDesk';
import { eventBus } from '../utils/events';
import { approaches } from '../systems/Approaches';
import { switcher } from './Switcher.prototype.js';

const guild = createDefaultSave('Juniper');
guild.day = 11;
guild.chapter = 2;
guild.fish = 82;
guild.totalFishEarned = 158;
guild.totalJobsCompleted = 12;
guild.flags = { titleDemoState: true, guildSeals: 2 };
guild.rooms[1].unlocked = true;
guild.cats[0].level = 3;
guild.cats[0].assignedRoom = 'sleeping';
guild.cats[0].mood = 'happy';
for (const [breed, name, level] of [['russian_blue','Mist',2],['tuxedo','Inkwell',2]] as const) {
  guild.cats.push({ id: breed, breed, name, level, assignedRoom: 'sleeping', stats: getBreed(breed)!.baseStats,
    traits: [], mood: 'content', xp: 0, isPlayer: false });
}
guild.workday = { day: 11, offers: ['mill_mousing','market_letter','lost_object_recovery','tavern_cellar'],
  won: [], failed: [], worked: [], premium: [], contested: [] };
guild.furniture = ['straw_bed', 'woolen_blanket', 'scratching_post'].map((furnitureId, i) =>
  ({ furnitureId, room: 'sleeping', gridX: i, gridY: 1 }));
const assets = '/assets/sprites/';
const art = (id: string, cls = '') => `<img alt="" class="${cls}" src="${assets + id}.png">`;
const wish = getDailyWish(guild.day, guild.cats, guild.furniture.map(f => f.furnitureId))!;
const goal = commission(guild)!;
const cats = (save: SaveData) => save.cats.map(c => `<div class="pcat"><img src="/${portrait(save,c)}">
  <div><strong>${c.name}</strong><small>Lv. ${c.level} · ${getBreed(c.breed)?.name}</small>
  <small class="mint">Ready</small></div></div>`).join('');
const roof = (page: string) => `<header class="phead"><div class="brand">${art('crest')}Clowder &amp; Crest</div>
  <nav>${['Guild','Town','Jobs','Cats','Menu'].map(label=>`<span class="${label===page?'selected':''}">${label}</span>`).join('')}</nav>
  <div class="ptime">${art('fish')} <strong>${guild.fish} fish</strong><span>Day 11 · Dawn</span><span>Ⅱ</span></div></header>`;
const cat = (i: number, pose: string) => `<div class="wander w${i}">${art(guild.cats[i].breed + '/' + pose)}<b>${guild.cats[i].name}</b></div>`;
const board = `<section class="board">${jobBoardHtml(guild)}<div class="pend"><span>Manage stations</span><b>End day</b></div></section>`;
const request = `<div class="pwish">${art('furniture/straw_bed')}<span><strong>${wish.catName}’s wish</strong> <i>${wish.wish}</i></span><b>Fulfill · 5 fish</b></div>`;

// Keep the door and furnishings at their original proportions while repeating the masonry.
function hallArt() {
  const slices = [[38, 90], [119, 14], [119, 14], [119, 14], [119, 14],
    [119, 14], [119, 14], [128, 83], [118, 14], [118, 14], [118, 14],
    [118, 14], [118, 14], [118, 14], [211, 91]];
  return '<div class="floor">'+slices.map(([x,w]) =>
    `<div style="flex:${w}"><img alt="" src="/assets/sprites/scenes/room.png" style="width:${33600/w}%;left:${-100*x/w}%"></div>`
    ).join('')+'</div>';
}
export function VariantB() {
  return roof('Guild') + `<main class="guild-wide"><section class="wing"><div class="room-top">
    <div><small class="kicker">Chapter 2 · The Crew</small><h1>The Guildhall</h1></div>
    <div class="next"><small class="kicker">Next · The Rat Plague</small><span>Fish earned <progress max="200" value="158"></progress> 158 / 200</span></div>
  </div>
  <div class="hall">
    <div class="roomtabs"><b>Sleeping Quarters</b><span>Kitchen &amp; Pantry</span><span>Operations Hall · 100 fish</span></div>
    <div class="inside">
      ${hallArt()}
      ${art('furniture/straw_bed','bed')}${art('furniture/woolen_blanket','blanket')}${art('furniture/scratching_post','post')}
      ${cat(0,'east')}${cat(1,'west')}${cat(2,'interact/sit/frame_003')}
    </div>
    ${request}
  </div>
  <div class="crew"><div class="theading"><strong>Your clowder</strong><small>3 ready · ${calculateDailyUpkeep(guild)} fish upkeep</small></div>${cats(guild)}</div>
  </section>${board}</main>`;
}
export function VariantC() {
  return roof('Town') + `<main class="town-wide">
    <div class="citytitle"><div class="kicker">Chapter 2 · The Crew</div><h1>Market Square</h1></div>
    <div class="marker m1">Guildhall</div><div class="marker m2">Market · 2 jobs</div>
    <div class="marker m3">Mill</div><div class="marker m4">Tavern</div>
    ${cat(0,'east')}${cat(1,'west')}${cat(2,'interact/sit/frame_003')}
    <aside class="dispatch"><small class="kicker">◆ ◆ ◇ &nbsp; Town commission</small>
      <h2>${goal.job.name}</h2><p>Win at ${approaches[goal.game][0]} to earn your third seal. Two stars let your cat work again.</p>
      <b>Go to the mill ›</b><div>View all ${openOffers(guild).length} jobs &nbsp; →</div>
    </aside>
    <footer class="crew">${cats(guild)}${request}<b class="rest">End day</b></footer>
  </main>`;
}
export function preview() {
  eventBus.emit('set-transient-game-state', guild);
  eventBus.emit('navigate', 'GuildhallScene');
  const root = document.createElement('div');
  root.id = 'proposals';
  root.innerHTML = `<div class="ver b">${VariantB()}</div><div class="ver c">${VariantC()}</div>`;
  root.inert = true;
  document.body.append(root);
  for (const el of document.querySelectorAll<HTMLElement>('#game-wrapper,.guild-desk')) el.inert = true;
  switcher();
}
