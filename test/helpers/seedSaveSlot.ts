import type { SaveData } from '../../src/systems/SaveManager';

export function seedSaveSlot(storage: Storage, slot: number, save: SaveData): void {
  storage.setItem(`clowder_save_slot_${slot}`, JSON.stringify(save));
}
