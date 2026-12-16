import type { SaveData } from './SaveManager';

// The guild tabs, mobile overview and walkable rooms use the same artwork.
export const roomArt = {
  shelter: 'assets/sprites/scenes/guild-lean-to.webp',
  sleeping: 'assets/sprites/scenes/guild-sleeping.webp',
  kitchen: 'assets/sprites/scenes/guild-kitchen.webp',
  operations: 'assets/sprites/scenes/guild-operations.webp',
};

interface RoomDef {
  id: string;
  name: string;
  description: string;
  backdrop: keyof typeof roomArt;
  floorColor: number;
  wallColor: number;
  cost: number;
}

export function getRooms(chapter: number): RoomDef[] {
  const sleepingName = chapter < 2 ? 'The Lean-To' : 'Sleeping Quarters';
  const sleepingDesc = chapter < 2 ? 'A makeshift shelter behind the grain market' : 'Rest and recovery';
  return [
    { id: 'sleeping', name: sleepingName, description: sleepingDesc, backdrop: chapter < 2 ? 'shelter' : 'sleeping', floorColor: 0x2e2a25, wallColor: 0x3a3530, cost: 0 },
    { id: 'kitchen', name: 'Kitchen & Pantry', description: 'Meals for the guild', backdrop: 'kitchen', floorColor: 0x2e2822, wallColor: 0x3a2e28, cost: 50 },
    { id: 'operations', name: 'Operations Hall', description: 'Plan and dispatch', backdrop: 'operations', floorColor: 0x252e2a, wallColor: 0x2e3530, cost: 100 },
  ];
}

// The overview and the room detail must agree about where each cat lives.
// The player can visit any room even if their bed is elsewhere.
export function catsInRoom(save: SaveData, roomId: string, visiting = false) {
  const assigned = save.cats.some(cat => cat.assignedRoom);
  const open = save.rooms.filter(room => room.unlocked).map(room => room.id);
  const index = open.indexOf(roomId);
  return save.cats.filter((cat, i) => {
    if (visiting && cat.id === 'player_wildcat') return true;
    if (assigned) return (cat.assignedRoom || 'sleeping') === roomId;
    return index >= 0 && i % open.length === index;
  });
}
