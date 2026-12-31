const KEY = 'clowder_miniature';

/** The player can go back to the flat boards from the menu; ?flat=1 does it for one visit. */
export function miniatureOn(): boolean {
  if (new URLSearchParams(location.search).has('flat')) return false;
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setMiniature(on: boolean): void {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private window: lasts for this visit only */ }
}
