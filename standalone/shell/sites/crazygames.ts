import { script, within, type Site } from '../site';

interface Sdk {
  environment: string;
  init(): Promise<void>;
  game: { loadingStart(): void; loadingStop(): void; gameplayStart(): void; gameplayStop(): void; happytime(): void; settings?: { muteAudio?: boolean }; addSettingsChangeListener?(f: (s: { muteAudio?: boolean }) => void): void };
  ad: { requestAd(kind: 'midgame' | 'rewarded', on: { adStarted(): void; adFinished(): void; adError(e: unknown): void }): void };
  data?: Pick<Storage, 'getItem' | 'setItem'>;
}
let sdk: Sdk | null = null;
/** Outside the site's own pages every call throws, so none may reach the game. */
const safely = (call: (s: Sdk) => void) => { if (sdk) try { call(sdk); } catch { /* not on their site */ } };
const LONGEST = 120_000;

const advert = (kind: 'midgame' | 'rewarded', hush: (on: boolean) => void) => within(LONGEST, new Promise<boolean>(done => {
  if (!sdk) { done(false); return; }
  try {
    sdk.ad.requestAd(kind, { adStarted: () => hush(true), adFinished: () => done(true), adError: () => done(false) });
  } catch { done(false); }
}), false).finally(() => hush(false));

export const crazygames: Site = {
  links: false,
  async init() {
    if (!await script('https://sdk.crazygames.com/crazygames-sdk-v3.js')) return;
    const found = (window as unknown as { CrazyGames?: { SDK: Sdk } }).CrazyGames?.SDK;
    if (!found) return;
    const ready = await within(3000, found.init().then(() => true), false);
    if (!ready || found.environment === 'disabled') return;
    sdk = found;
    safely(s => s.game.loadingStart());
  },
  loaded: () => safely(s => s.game.loadingStop()),
  playing: on => safely(s => { if (on) s.game.gameplayStart(); else s.game.gameplayStop(); }),
  gap: async hush => { await advert('midgame', hush); },
  reward: hush => advert('rewarded', hush),
  joy: () => safely(s => s.game.happytime()),
  storage: () => sdk?.data,
  onMute: change => safely(s => {
    change(!!s.game.settings?.muteAudio);
    s.game.addSettingsChangeListener?.(now => change(!!now.muteAudio));
  }),
};
