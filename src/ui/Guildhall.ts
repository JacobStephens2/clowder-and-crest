import { catsInRoom, getRooms } from '../systems/GuildRooms';
import { getChapterName } from '../systems/ProgressionManager';
import type { SaveData } from '../systems/SaveManager';
import { ALL_BREED_IDS } from '../utils/constants';
import { esc } from '../utils/helpers';
import furniture from '../data/furniture.json';

export function guildLayout() {
  return window.matchMedia('(min-width: 960px) and (min-height: 600px)');
}

// Extend only the repeating masonry in room.png. The door, window and
// corners stay intact even when the room is wider than the mobile sprite.
function stoneRoom() {
  const tiles = Array(6).fill([119, 14]);
  const strips = [[38, 90], ...tiles, [128, 83], ...tiles, [211, 91]];
  return '<div class="hall-stone">' + strips.map(([x, width]) =>
    `<span style="flex:${width}"><img alt="" src="assets/sprites/scenes/room.png"
      style="width:${33600 / width}%;left:${-100 * x / width}%"></span>`).join('') + '</div>';
}

const furnitureSlots = [[14, 69], [79, 76], [84, 46], [35, 45], [65, 46], [12, 41], [57, 77], [43, 77]];
function furnishings(save: SaveData, id: string) {
  const items = save.furniture.filter(f => f.room === id).slice(0, furnitureSlots.length);
  return items.map(({ furnitureId }, i) => {
    const item = furniture.find(f => f.id === furnitureId);
    if (!item) return '';
    const [left, top] = furnitureSlots[i];
    return `<img class="hall-item" alt="${esc(item.name)}" src="assets/sprites/furniture/${item.id}.png"
      style="left:${left}%;top:${top}%">`;
  }).join('');
}

function residents(save: SaveData, room: string) {
  const cats = catsInRoom(save, room).filter(c => !save.stationedCats.some(s => s.catId === c.id));
  // A compact group for small clowders. The full roster remains available below.
  const group = cats.slice(0, 6);
  if (!group.length) return '<button class="hall-assign" data-desk="cats">Assign a cat ›</button>';
  const spacing = Math.min(21, 86 / group.length);
  // Seat the final cat between the standing cats in a group of three.
  if (group.length === 3) [group[1], group[2]] = [group[2], group[1]];
  return group.map((cat, i) => {
    const offset = i - (group.length - 1) / 2;
    const pose = offset === 0 && group.length > 1 ? 'interact/sit/frame_003' : offset < 0 ? 'east' : 'west';
    const breed = ALL_BREED_IDS.find(id => id === cat.breed) ?? 'wildcat';
    return `<button data-cat="${esc(cat.id)}" class="hall-cat" title="View ${esc(cat.name)}"
        style="left:${50 + spacing * offset}%;top:${offset === 0 ? 69 : 63}%;animation-delay:-${i * 0.7}s">
      <img alt="" src="assets/sprites/${breed}/${pose}.png">
      <span>${esc(cat.name)}</span>
    </button>`;
  }).join('');
}

export function hallHtml(save: SaveData, selected: string, goals: string, roster: string) {
  const rooms = getRooms(save.chapter);
  const room = rooms.find(r => r.id === selected) ?? rooms[0];
  const unlocked = (id: string) => save.rooms.some(r => r.id === id && r.unlocked);
  const outdoors = save.chapter < 2 && room.id === 'sleeping';
  const tabs = rooms.map(r => `
    <button data-room="${r.id}" aria-pressed="${r === room}">${r.name}${unlocked(r.id) ? '' : ` <small>· ${r.cost} fish</small>`}</button>
  `).join('');
  const kitchen = room.id === 'kitchen';
  const difference = room.cost - save.fish;
  const scene = unlocked(room.id) ? `
    <button class="hall-enter" data-enter="${room.id}" aria-label="Enter ${room.name}">
      <span>Enter room ›</span>
    </button>
    ${furnishings(save, room.id)}
    ${residents(save, room.id)}
    <button class="hall-shop" data-desk="shop">Furniture shop</button>` : `
    <div class="hall-locked">
      <img alt="" src="assets/sprites/furniture/${kitchen ? 'stone_hearth' : 'notice_board'}.png">
      <div><h2>${room.name}</h2>
        <p>${kitchen ? 'Earn 1 fish each morning.' : 'Get a daily report on available jobs.'} Upkeep rises by 1 fish.</p>
        <button class="desk-action" data-unlock="${room.id}" ${difference > 0 ? 'disabled' : ''}>
          ${difference > 0 ? `Need ${difference} more fish` : `Unlock · ${room.cost} fish`}
        </button>
      </div>
    </div>`;
  return `
    <div class="hall-title">
      <div><span class="desk-label">Chapter ${save.chapter} · ${getChapterName(save.chapter)}</span>
        <h1>${save.chapter < 2 ? 'Behind the Grain Market' : 'The Guildhall'}</h1></div>
      <div class="hall-progress">${goals}</div>
    </div>
    <section class="hall-room">
      <div class="hall-tabs" role="group" aria-label="Rooms">${tabs}
        ${save.chapter >= 5 ? '<button data-desk="cellar">Cellar ›</button>' : ''}
      </div>
      <div class="hall-interior ${outdoors ? 'hall-shelter' : ''}" data-interior="${room.id}">
        ${outdoors ? '' : stoneRoom()}${scene}
      </div>
      <div class="hall-wish"></div>
    </section>
    <section class="hall-crew">${roster}</section>`;
}
