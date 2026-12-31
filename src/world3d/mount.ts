import Phaser from 'phaser';
import { world3d, type Stage } from './engine';

const KEY = 'clowder_miniature';

/** The player can go back to the flat boards from the menu; ?flat=1 does it for one visit. */
export function miniatureOn(): boolean {
  if (new URLSearchParams(location.search).has('flat')) return false;
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setMiniature(on: boolean): void {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private window: lasts for this visit only */ }
}

/** Muted browns that vanish against a lit street, and what to use there instead. */
const BRIGHTER: Record<string, string> = {
  '#8b7355': '#f0d6a8', '#6b5b3e': '#d8bd8c', '#c4956a': '#ffd9a0', '#4a4540': '#c8b89c', '#3a3530': '#c8b89c', '#555555': '#d0c4b0', '#666666': '#d8ccb8',
};

function legible(object: Phaser.GameObjects.GameObject): void {
  if (!(object instanceof Phaser.GameObjects.Text)) return;
  const color = String(object.style.color).toLowerCase();
  if (BRIGHTER[color]) object.setColor(BRIGHTER[color]);
  if (!object.style.strokeThickness) object.setStroke('#140d16', 3);
}

/**
 * Put a 3D stage behind a Phaser scene until that scene shuts down.
 * Returns null when the player or the device wants the flat look, and the
 * scene must then draw its own floor exactly as it always has.
 *
 * Call it in create() after the background colour is set, and BEFORE adding
 * any text, so every label gets an outline that reads over a lit street.
 */
export function mountStage(scene: Phaser.Scene, build: () => Stage): Stage | null {
  if (!miniatureOn() || !world3d.available) return null;
  let stage: Stage;
  try {
    stage = build();
  } catch (error) {
    console.error('Miniature stage failed; using the flat board', error);
    return null;
  }
  if (!world3d.show(stage)) return null;
  scene.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
  scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, legible);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, legible);
    world3d.hide(stage);
  });
  return stage;
}
