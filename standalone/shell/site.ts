/**
 * What a hosting site may ask of a game. The plain build uses `quiet`, which
 * does nothing, so the game always runs without any site's script.
 */
export interface Site {
  /** May the game show a link to another website? */
  readonly links: boolean;
  init(): Promise<void>;
  loaded(): void;
  /** Play has truly started or stopped (menus, results and pauses are "stopped"). */
  playing(on: boolean): void;
  /** A natural gap where the site may show an advert. Resolves when play can go on. */
  gap(hush: (on: boolean) => void): Promise<void>;
  /** An advert the player asked for. Resolves true when it was watched. */
  reward(hush: (on: boolean) => void): Promise<boolean>;
  /** A moment of triumph, for sites that celebrate it. */
  joy(): void;
}
export const quiet: Site = {
  links: true,
  init: async () => undefined, loaded: () => undefined, playing: () => undefined,
  gap: async () => undefined, reward: async () => false, joy: () => undefined,
};
declare const __SITE__: string;
export async function chooseSite(): Promise<Site> {
  if (__SITE__ === 'poki') return (await import('./sites/poki')).poki;
  if (__SITE__ === 'crazygames') return (await import('./sites/crazygames')).crazygames;
  return quiet;
}
