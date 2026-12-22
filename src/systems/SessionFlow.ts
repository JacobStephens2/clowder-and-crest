import {
  createDefaultSave, deleteSave, deleteSlot, installSaveInSlot, loadFromSlot,
  refreshSaveMirror, writeLiveCheckpoint, type SaveData,
} from './SaveManager';
import { workday } from './Workday';
import { isRestDay } from './ProgressionManager';
import { pauseDayTimer, startDayTimer, stopDayTimer, updateTimeDisplay } from './DayTimer';
import { pausePlaytimeSession, startPlaytimeSession } from './PlaytimeTracker';

export interface SessionFlowDeps {
  overlayLayer: HTMLElement;
  getGameState: () => SaveData | null;
  setGameState: (save: SaveData | null) => void;
  switchScene: (target: string, data?: object) => void;
  playIntroStory: (catName: string, gender: 'male' | 'female', onComplete: () => void) => void;
  showTutorial: () => void;
  showGuildReport: (save: SaveData) => void;
  showToast: (message: string, kind?: 'save-failure') => void;
  updateStatusBar: () => void;
  startBgm: () => void;
  clearTransientState: () => void;
  getOfflineStationedEarnings: (save: SaveData) => { earnings: number; daysAway: number };
  getDailyUpkeep: (save: SaveData) => number;
}

type SaveSlotSource =
  | { kind: 'continue' }
  | { kind: 'native-recovery' | 'showcase' | 'intro'; checkpoint: SaveData }
  | { kind: 'import' | 'cloud'; checkpoint: SaveData; previousSave: SaveData };

type ActivationOutcome =
  | { ok: true; save: SaveData }
  | { ok: false; reason: 'stale' | 'unavailable' | 'storage' };

export interface SessionFlowApi {
  activateSaveSlot: (slot: number, source: SaveSlotSource) => ActivationOutcome;
  showNamePrompt: (slot?: number) => void;
  saveGame: (save: SaveData) => void;
  clearCurrentSave: () => void;
  getActiveSlot: () => number;
  isActiveSave: (slot: number, save: SaveData | null) => boolean;
}

export function initSessionFlow(deps: SessionFlowDeps): SessionFlowApi {
  let activeSlot = 1;
  let pendingIntro: SaveData | null = null;
  let liveSaveFailed = false;

  const isActiveSave = (slot: number, save: SaveData | null): boolean =>
    activeSlot === slot && deps.getGameState() === save;

  const afterStartup = (slot: number, save: SaveData, delay: number, callback: () => void): void => {
    setTimeout(() => {
      if (isActiveSave(slot, save)) callback();
    }, delay);
  };

  const saveGame = (save: SaveData): void => {
    if (deps.getGameState() !== save || save.flags.titleDemoState === true) return;
    const written = writeLiveCheckpoint(activeSlot, save);
    const shouldWarn = !written && !liveSaveFailed;
    liveSaveFailed = !written;
    if (shouldWarn) deps.showToast('Save failed — storage may be full. Export your save from the menu.', 'save-failure');
  };

  const clearCurrentSave = (): void => {
    deleteSave();
    deleteSlot(activeSlot);
  };

  const activateSaveSlot: SessionFlowApi['activateSaveSlot'] = (slot, source) => {
    if ((source.kind === 'import' || source.kind === 'cloud') && !isActiveSave(slot, source.previousSave)) {
      return { ok: false, reason: 'stale' };
    }
    if (source.kind === 'intro' && (pendingIntro !== source.checkpoint || !isActiveSave(slot, source.checkpoint))) {
      return { ok: false, reason: 'stale' };
    }

    let save = source.kind === 'continue' ? loadFromSlot(slot) : source.checkpoint;
    if (!save) return { ok: false, reason: 'unavailable' };

    let earnings = 0;
    let daysAway = 0;
    let hoursAway = 0;
    if (source.kind === 'continue') {
      ({ earnings, daysAway } = deps.getOfflineStationedEarnings(save));
      hoursAway = save.lastPlayedTimestamp ? (Date.now() - save.lastPlayedTimestamp) / (60 * 60 * 1000) : 0;
      if (earnings > 0) {
        save.fish += earnings;
        save.totalFishEarned += earnings;
      }
    }

    if (earnings > 0 || source.kind === 'import' || source.kind === 'native-recovery' || source.kind === 'showcase') {
      const result = installSaveInSlot(slot, save);
      if (result.status === 'storage') return { ok: false, reason: 'storage' };
      save = result.checkpoint;
    }

    pausePlaytimeSession();
    pendingIntro = null;
    activeSlot = slot;
    deps.setGameState(save);
    if (source.kind === 'continue' || source.kind === 'import' || source.kind === 'native-recovery') {
      refreshSaveMirror(save);
    }
    deps.clearTransientState();
    deps.updateStatusBar();
    deps.startBgm();
    startPlaytimeSession();
    deps.switchScene('GuildhallScene');
    startDayTimer();
    if (isRestDay(save)) {
      pauseDayTimer();
      updateTimeDisplay();
      afterStartup(slot, save, 1500, () => {
        deps.showToast('A day of rest. The cats observe quiet hours \u2014 the day timer is paused.');
      });
    }

    if (source.kind === 'intro') deps.showTutorial();
    if (source.kind === 'continue') {
      showReturnFeedback(slot, save, hoursAway, earnings, daysAway);
    }
    return { ok: true, save };
  };

  const showNamePrompt = (slot = activeSlot): void => {
    document.querySelectorAll('.name-prompt-overlay').forEach((el) => el.remove());

    const prompt = document.createElement('div');
    prompt.className = 'name-prompt-overlay';
    // Back button (top-left of the overlay) cancels the new-game flow
    // and returns to the title screen. Per user feedback (2026-04-08):
    // "after the player clicks new game, make a way for them to go
    // back to the main screen, such as a back button or something."
    prompt.innerHTML = `
      <button class="name-prompt-back" id="name-prompt-back" style="position:absolute;top:10px;left:10px;background:none;border:1px solid #3a3530;color:#8b7355;padding:4px 10px;border-radius:4px;font-family:Georgia,serif;font-size:12px;cursor:pointer">\u2190 Back</button>
      <h2>Name Your Cat</h2>
      <p>You are a wildcat stray, arriving at a crumbling settlement in a storm. What is your name?</p>
      <div style="display:flex;justify-content:center;margin:8px 0 4px">
        <img class="name-prompt-portrait" src="assets/sprites/portraits/wildcat_female_neutral.png" alt="" style="width:140px;height:auto;image-rendering:pixelated;border:1px solid #3a3530;border-radius:6px;background:#1a1614" />
      </div>
      <input type="text" class="cat-name-input" placeholder="Enter name..." maxlength="20" autocomplete="off" />
      <div style="margin-top:12px;color:#8b7355;font-size:11px;font-family:Georgia,serif">Cat</div>
      <div style="display:flex;gap:6px;margin-top:6px">
        <button class="gender-btn" data-gender="female" style="flex:1;background:#3a3530;border:1px solid #6b5b3e;color:#c4956a;padding:6px;border-radius:4px;font-family:Georgia,serif;font-size:12px;cursor:pointer">queen<br><span style="font-size:10px;color:#8b7355">she / her</span></button>
        <button class="gender-btn" data-gender="male" style="flex:1;background:#2a2520;border:1px solid #3a3530;color:#8b7355;padding:6px;border-radius:4px;font-family:Georgia,serif;font-size:12px;cursor:pointer">tomcat<br><span style="font-size:10px;color:#8b7355">he / him</span></button>
      </div>
      <button class="cat-name-submit" style="margin-top:12px">Begin</button>
    `;
    deps.overlayLayer.appendChild(prompt);

    const input = prompt.querySelector<HTMLInputElement>('.cat-name-input')!;
    const submit = prompt.querySelector<HTMLButtonElement>('.cat-name-submit')!;
    const backBtn = prompt.querySelector<HTMLButtonElement>('.name-prompt-back')!;
    input.focus();

    backBtn.addEventListener('click', () => {
      prompt.remove();
      deps.switchScene('TitleScene');
    });

    // Gender selection — defaults to 'female' (queen / she / her is
    // highlighted by default). The 'they' option was removed per user
    // feedback (2026-04-08); legacy saves still resolve via the
    // pronouns helper, but new games choose between tomcat (he/him)
    // and queen (she/her). Per user feedback (2026-04-09): the prompt
    // now shows the matching wildcat portrait above the input and
    // swaps it live when the player picks a different option, so they
    // can see the cat they're committing to before clicking Begin.
    let chosenGender: 'male' | 'female' = 'female';
    const portraitImg = prompt.querySelector<HTMLImageElement>('.name-prompt-portrait')!;
    const genderBtns = prompt.querySelectorAll<HTMLButtonElement>('.gender-btn');
    genderBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        chosenGender = (btn.dataset.gender as 'male' | 'female') ?? 'female';
        portraitImg.src = chosenGender === 'female'
          ? 'assets/sprites/portraits/wildcat_female_neutral.png'
          : 'assets/sprites/portraits/wildcat_neutral.png';
        genderBtns.forEach((b) => {
          const isSelected = b === btn;
          b.style.background = isSelected ? '#3a3530' : '#2a2520';
          b.style.borderColor = isSelected ? '#6b5b3e' : '#3a3530';
          b.style.color = isSelected ? '#c4956a' : '#8b7355';
        });
      });
    });

    let submitted = false;
    const doSubmit = () => {
      if (submitted) return;
      submitted = true;
      const name = input.value.trim() || 'Stray';
      prompt.remove();
      const save = createDefaultSave(name);
      save.playerCatGender = chosenGender;
      workday(save);
      pausePlaytimeSession();
      stopDayTimer();
      activeSlot = slot;
      pendingIntro = save;
      deps.setGameState(save);
      saveGame(save);
      deps.playIntroStory(name, chosenGender, () => {
        activateSaveSlot(slot, { kind: 'intro', checkpoint: save });
      });
    };

    submit.addEventListener('click', doSubmit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doSubmit();
    });
  };

  function showReturnFeedback(slot: number, save: SaveData, hoursAway: number, earnings: number, daysAway: number): void {
    if (earnings > 0) {
      afterStartup(slot, save, 500, () => deps.showToast(`Your stationed cats earned ${earnings} fish while you were away! (${daysAway} day${daysAway > 1 ? 's' : ''})`));
    }

    if (hoursAway >= 24 && save.totalJobsCompleted > 0) {
      afterStartup(slot, save, 800, () => deps.showGuildReport(save));
    } else if (save.totalJobsCompleted > 0) {
      const catNames = save.cats.slice(0, 3).map((c) => c.name).join(', ');
      afterStartup(slot, save, 500, () => deps.showToast(`Welcome back! ${catNames}${save.cats.length > 3 ? ` and ${save.cats.length - 3} others` : ''} await your orders.`));
    }

    const dailyCost = deps.getDailyUpkeep(save);
    if (save.fish < dailyCost && save.cats.length > 1 && hoursAway < 24) {
      afterStartup(slot, save, 2500, () => {
        deps.showToast(`Warning: You have ${save.fish} fish but need ${dailyCost} for today's upkeep. Earn fish or a cat may leave!`);
      });
    }
  }

  return {
    activateSaveSlot,
    showNamePrompt,
    saveGame,
    clearCurrentSave,
    getActiveSlot: () => activeSlot,
    isActiveSave,
  };
}
