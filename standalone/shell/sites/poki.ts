import { script, within, type Site } from '../site';

interface Sdk {
  init(): Promise<void>;
  gameLoadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(onStart?: () => void): Promise<void>;
  rewardedBreak(options?: { onStart?: () => void }): Promise<boolean>;
}
let sdk: Sdk | null = null;
/** An advert can be long, but a promise that never settles must not end the game. */
const LONGEST = 120_000;

export const poki: Site = {
  links: false,
  async init() {
    if (!await script('https://game-cdn.poki.com/scripts/v2/poki-sdk.js')) return;
    const found = (window as unknown as { PokiSDK?: Sdk }).PokiSDK;
    // An advert blocker makes init fail; the calls below still work then.
    if (found) { await within(3000, found.init(), undefined); sdk = found; }
  },
  loaded: () => sdk?.gameLoadingFinished(),
  playing: on => { if (on) sdk?.gameplayStart(); else sdk?.gameplayStop(); },
  async gap(hush) { if (sdk) await within(LONGEST, sdk.commercialBreak(() => hush(true)), undefined); hush(false); },
  async reward(hush) {
    const seen = sdk ? await within(LONGEST, sdk.rewardedBreak({ onStart: () => hush(true) }), false) : false;
    hush(false);
    return seen;
  },
  joy: () => undefined,
};
