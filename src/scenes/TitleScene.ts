import Phaser from 'phaser';
import { hasSave, loadGame, getSlotSummary, loadFromSlot, installSaveInSlot, deleteSlot, pruneExpiredBackups, getRecentBackup, restoreBackup, validateAndSanitizeSave } from '../systems/SaveManager';
import type { SessionFlowApi } from '../systems/SessionFlow';
import { switchToTrackset } from '../systems/MusicManager';
import { eventBus } from '../utils/events';
import * as Cloud from '../systems/CloudSync';
import { DPR, GAME_WIDTH, GAME_HEIGHT } from '../utils/constants';
import { esc } from '../utils/helpers';
import { isNative, readAutoSnapshot } from '../systems/NativeFeatures';
import { enterShowcase, isShowcaseUrlRequested, showTitleScreenDayOfRest, consumePendingTitleDayOfRestReopen } from '../systems/Showcase';
import { showDayOfRestPanel } from '../ui/DayOfRestPanel';
import { showToast as renderToast } from '../ui/feedback';
import { mountStage } from '../world3d/mount';
import { titleStage } from '../world3d/stages/title';

type SlotPickerMode = 'load' | 'new' | 'choose';
type TitleSession = Pick<SessionFlowApi, 'activateSaveSlot' | 'showNamePrompt' | 'isActiveSave'>;

export class TitleScene extends Phaser.Scene {
  private rainGfx: Phaser.GameObjects.Graphics | null = null;
  private rainDrops: { x: number; y: number; speed: number; len: number }[] = [];
  private slotPicker: HTMLElement | null = null;

  constructor(private readonly session: TitleSession) {
    super({ key: 'TitleScene' });
  }

  update(): void {
    if (!this.rainGfx) return;
    this.rainGfx.clear();
    this.rainGfx.lineStyle(1, 0x4a4a4a, 0.15);
    for (const drop of this.rainDrops) {
      drop.y += drop.speed;
      if (drop.y > GAME_HEIGHT) {
        drop.y = -drop.len;
        drop.x = Math.random() * GAME_WIDTH;
      }
      this.rainGfx.lineBetween(drop.x, drop.y, drop.x - 1, drop.y + drop.len);
    }
  }

  create(): void {
    const cx = GAME_WIDTH / 2;
    const showToastFn = (msg: string) => {
      const overlayLayer = document.getElementById('overlay-layer');
      if (overlayLayer) renderToast(overlayLayer, msg);
    };

    // Showcase entry via `?showcase=1` URL parameter — used by portfolio
    // reviewers visiting the web build. Bypass the title screen entirely
    // and drop the user straight into the demo save. Native APK launches
    // can't easily pass URL params so the equivalent there is the 5-tap
    // crest gesture wired up below.
    if (isShowcaseUrlRequested() && enterShowcase(this.session, showToastFn)) return;

    document.body.classList.add('title-view');
    this.cameras.main.setBackgroundColor('#1c1214');
    this.cameras.main.setZoom(DPR);
    this.cameras.main.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);

    // Switch to the title screen's dedicated trackset (Title Screen 1/2 —
    // "Guild Motif"). The shared-leitmotif music identifies the title
    // screen as a distinct moment from the gameplay ambient pool.
    switchToTrackset('title');

    // A gilt-edged hanging banner over the street. The same street art
    // fills the surrounding viewport, with the title kept in the dark sky.
    const stage = mountStage(this, titleStage);
    const veil = this.add.graphics();
    if (stage) {
      // Deepen the sky behind the name; the town below keeps its light.
      for (let y = 9; y < 400; y += 2) {
        veil.fillStyle(0x140d1c, 0.5 * Math.min(1, (400 - y) / 130));
        veil.fillRect(9, y, GAME_WIDTH - 18, 2);
      }
    } else {
      const backdrop = this.add.image(cx, GAME_HEIGHT, 'scene_town_dusk').setOrigin(0.5, 1);
      backdrop.setDisplaySize(666, 426);
      this.children.bringToTop(veil);
      for (let y = 418; y < 844; y += 2) {
        veil.fillStyle(0x1c1214, Math.max(0.12, 1 - (y - 418) / 218));
        veil.fillRect(0, y, GAME_WIDTH, 2);
      }
    }
    for (const inset of [9, 14]) {
      veil.lineStyle(1, 0xd49c58, inset === 9 ? 0.85 : 0.38);
      veil.strokeRect(inset, inset, GAME_WIDTH - inset * 2, GAME_HEIGHT - inset * 2);
    }
    for (const x of [14, GAME_WIDTH - 14]) for (const y of [14, GAME_HEIGHT - 14]) {
      this.add.rectangle(x, y, 9, 9, 0xd49c58).setAngle(45);
    }

    // Rain particles (subtle lines falling). Animated in update() — using
    // events.on('update') leaks listeners past scene shutdown.
    // The 3D town brings its own rain.
    this.rainGfx = stage ? null : this.add.graphics();
    this.rainDrops = [];
    for (let i = 0; i < 40; i++) {
      this.rainDrops.push({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        speed: 2 + Math.random() * 3,
        len: 6 + Math.random() * 10,
      });
    }

    // Crest logo
    if (this.textures.exists('crest')) {
      const crest = this.add.sprite(cx, 93, 'crest');
      crest.setScale(1.04);
      crest.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      crest.setAlpha(0);
      this.tweens.add({ targets: crest, alpha: 1, duration: 620, ease: 'Sine.easeIn' });

      // Hidden showcase gesture: five quick taps on the crest loads the
      // bundled demo save. Mirrors the URL parameter path above for the
      // native APK, which has no convenient way to pass URL parameters.
      // Reset the counter if the player pauses for more than 1.2s
      // between taps so accidental brushing of the logo never trips it.
      let crestTapCount = 0;
      let crestTapResetTimer: Phaser.Time.TimerEvent | null = null;
      crest.setInteractive({ useHandCursor: false });
      crest.on('pointerdown', () => {
        crestTapCount++;
        crestTapResetTimer?.remove();
        crestTapResetTimer = this.time.delayedCall(1200, () => {
          crestTapCount = 0;
        });
        if (crestTapCount >= 5) {
          crestTapCount = 0;
          crestTapResetTimer?.remove();
          crestTapResetTimer = null;
          enterShowcase(this.session, showToastFn);
        }
      });
    }

    // Title — resolution: DPR so text stays crisp when the camera
    // zoom scales the canvas up to native device pixels. Without
    // this, Phaser renders at the internal resolution (e.g. 390px)
    // and the DPR zoom stretches it, making small text blurry.
    const title1 = this.add.text(cx, 188, 'Clowder', {
      fontFamily: 'Georgia, serif',
      fontSize: '58px',
      color: '#ffe5af',
      resolution: DPR,
    }).setOrigin(0.5).setAlpha(0);

    const title2 = this.add.text(cx, 240, '& Crest', {
      fontFamily: 'Georgia, serif',
      fontSize: '39px',
      color: '#e7ad60',
      resolution: DPR,
    }).setOrigin(0.5).setAlpha(0);

    // Fade in titles
    this.tweens.add({ targets: title1, alpha: 1, duration: 520, ease: 'Sine.easeIn' });
    this.tweens.add({ targets: title2, alpha: 1, duration: 700, delay: 140, ease: 'Sine.easeIn' });

    // Decorative line
    const line = this.add.graphics();
    line.lineStyle(1, 0x6b5b3e, 0.6);
    line.lineBetween(cx - 80, 270, cx + 80, 270);

    this.add.text(cx, 295, 'A stray. A storm. A guild of your own.', {
      fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: '16px',
      color: '#edcda5', resolution: DPR,
    }).setOrigin(0.5);

    this.add.ellipse(cx, 416, 112, stage ? 6 : 12, 0x080505, 0.65);
    for (const x of [cx - 105, cx + 105]) {
      const glow = this.add.circle(x, 381, 26, 0xffb747, 0.07);
      this.tweens.add({ targets: glow, alpha: 0.18, duration: 1300, yoyo: true, repeat: -1 });
      this.add.image(x, 383, 'furniture_lantern').setScale(1.8);
    }

    // Pixel art cat sitting on wall — only show breeds the player has
    // actually recruited across their saves (per user feedback
    // 2026-04-08: "Only show cats on the main title screen that have
    // been recruited in saves. If there are no save, show the wildcat
    // only."). The wildcat is always available since the player IS one.
    const recruitedBreeds = new Set<string>(['wildcat']);
    for (const slot of [1, 2, 3] as const) {
      try {
        const save = loadFromSlot(slot);
        if (!save) continue;
        for (const cat of save.cats) recruitedBreeds.add(cat.breed);
      } catch {
        // Ignore corrupt slot — wildcat fallback covers it
      }
    }
    const breeds = Array.from(recruitedBreeds);
    const dirs = ['south', 'east', 'west'];
    const titleBreed = breeds[Math.floor(Math.random() * breeds.length)];
    const titleDir = dirs[Math.floor(Math.random() * dirs.length)];
    const titleKey = `${titleBreed}_idle_${titleDir}`;
    const catKey = this.textures.exists(titleKey) ? titleKey : 'wildcat_idle_south';
    // Small enough that a raised tail stays below the line of text above it.
    const catSprite = this.add.sprite(cx, 373, catKey);
    catSprite.setScale(2.7);
    catSprite.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);

    // Gentle idle bob
    this.tweens.add({
      targets: catSprite,
      y: catSprite.y - 2,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Occasionally switch to a walk animation then back to idle
    this.time.addEvent({
      delay: 5000 + Math.random() * 5000,
      callback: () => {
        if (!catSprite.active) return;
        const walkDir = dirs[Math.floor(Math.random() * dirs.length)];
        const walkKey = `${titleBreed}_walk_${walkDir}`;
        if (this.anims.exists(walkKey)) {
          catSprite.play(walkKey);
          this.time.delayedCall(1500, () => {
            if (!catSprite.active) return;
            const idleDir = `${titleBreed}_idle_${walkDir}`;
            if (this.textures.exists(idleDir)) {
              catSprite.stop();
              catSprite.setTexture(idleDir);
            }
          });
        }
      },
      loop: true,
    });

    // Save slots
    const btnY = 470;
    const hasLegacy = hasSave();

    // Migrate legacy save to slot 1 if needed
    if (hasLegacy && getSlotSummary(1).status === 'empty') {
      const legacy = loadGame();
      if (legacy) installSaveInSlot(1, legacy);
    }

    const anySlotUsed = [1, 2, 3].some((s) => getSlotSummary(s).status !== 'empty');

    // Day of Rest button is always shown — pre-save activity that
    // browses the full minigame catalogue without committing to a
    // campaign run. Spoiler-warned. Per user feedback (2026-04-09):
    // moved here from the in-game menu.
    const dayOfRestY = anySlotUsed ? btnY + 100 : btnY + 50;

    if (anySlotUsed) {
      this.createButton(cx, btnY, 'Continue', () => {
        this.showSlotPicker('load');
      });
      this.createButton(cx, btnY + 50, 'New Game', () => {
        this.showSlotPicker('new');
      });
    } else {
      const label = this.createButton(cx, btnY, Cloud.isSignedIn() ? 'Start or Restore' : 'New Game', () => {
        if (Cloud.isSignedIn()) this.showSlotPicker('choose');
        else this.session.showNamePrompt(1);
      });
      const unsubscribe = Cloud.subscribeAuth((state) => {
        label.setText(state.status === 'signed-in' ? 'Start or Restore' : 'New Game');
      });
      this.events.once('shutdown', unsubscribe);

      // Post-reinstall recovery: if no localStorage saves exist but a
      // Capacitor Filesystem auto-snapshot is sitting in Documents, offer
      // to restore it. Async — the check resolves a few hundred ms after
      // the title finishes painting and a "Restore from Backup" button
      // appears above New Game when the snapshot is found.
      if (isNative()) {
        let offeringRecovery = true;
        this.events.once('shutdown', () => { offeringRecovery = false; });
        readAutoSnapshot().then((snapshot) => {
          if (!snapshot || !offeringRecovery) return;
          let parsed: ReturnType<typeof validateAndSanitizeSave>;
          try {
            parsed = validateAndSanitizeSave(JSON.parse(snapshot));
          } catch {
            return;
          }
          const checkpoint = parsed;
          if (!checkpoint) return;
          // Render a green "restore" button above the New Game button.
          // Phaser createButton handles the styling.
          this.createButton(cx, btnY - 60, `\u21BA Restore Save (Day ${checkpoint.day}, Ch.${checkpoint.chapter})`, () => {
            if (!this.session.activateSaveSlot(1, { kind: 'native-recovery', checkpoint }).ok) {
              showToastFn('Could not store the recovered save.');
            }
          });
        });
      }
    }

    // Day of Rest entry — sits below the save buttons. Tinted purple
    // to match the in-game "rest day" entry. Tap → spoiler warning →
    // confirm → loads transient demo save + opens the catalogue.
    this.createButton(cx, dayOfRestY, 'Day of Rest', () => {
      showTitleScreenDayOfRest(showToastFn);
    }, { tint: 'purple' });

    // Credits
    this.add.text(cx, GAME_HEIGHT - 48, 'A game about cats, saints, and rats', {
      fontFamily: 'Georgia, serif',
      fontSize: '13px',
      color: '#f1d197', backgroundColor: '#1c1214', padding: { x: 10, y: 6 },
      resolution: DPR,
    }).setOrigin(0.5);

    // Hide overlays on title
    this.events.once('shutdown', () => {
      this.time.removeAllEvents();
      this.tweens.killAll();
      document.body.classList.remove('title-view');
      this.rainGfx = null;
      this.rainDrops = [];
      this.slotPicker?.remove();
      this.slotPicker = null;
    });

    eventBus.emit('hide-ui');

    // If the player just finished a title-screen Day of Rest practice
    // run, the puzzle-complete handler in main.ts set this flag and
    // re-stubbed gameState before navigating here. Re-open the
    // catalogue immediately. This bypasses the setTimeout race that
    // previously left the player on a blank screen — particularly
    // after Pounce, where Matter physics teardown takes longer than
    // an Arcade scene shutdown. Per user feedback (2026-04-10).
    if (consumePendingTitleDayOfRestReopen()) {
      // One animation frame so TitleScene's first paint completes
      // before the panel slides on top of it.
      this.time.delayedCall(50, () => {
        showDayOfRestPanel(true);
      });
    }
  }

  private showSlotPicker(mode: SlotPickerMode, notice?: string): void {
    if (this.slotPicker?.isConnected) return;
    const overlay = document.createElement('div');
    this.slotPicker = overlay;
    // Near-solid backdrop + blur so the title scene behind doesn't bleed through.
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(12,10,8,0.97);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;';

    const title = mode === 'load' ? 'Choose a Save' : 'Choose a Slot';
    let html = `<div style="color:#c4956a;font-family:Georgia,serif;font-size:22px;margin-bottom:20px">${title}</div>`;
    if (notice) {
      html += `<div role="status" style="width:300px;margin-bottom:12px;color:#c8a06a;font-size:12px">${esc(notice)}</div>`;
    }

    // Expired backup cleanup is best-effort. A refused removal must leave the picker usable.
    try { pruneExpiredBackups(); } catch { /* Storage may be read-only. */ }

    for (let slot = 1; slot <= 3; slot++) {
      const summary = getSlotSummary(slot);
      if (summary.status === 'loaded') {
        const label = `Slot ${slot}: ${esc(summary.name)} — Day ${summary.day}, Ch.${summary.chapter}, ${summary.cats} cats`;
        const action = mode === 'new' ? 'new' : 'load';
        html += `<button class="slot-btn" data-slot="${slot}" data-action="${action}" style="display:block;width:300px;padding:12px;margin:6px 0;background:#2a2520;border:1px solid #6b5b3e;border-radius:6px;color:#c4956a;font-family:Georgia,serif;font-size:13px;cursor:pointer;text-align:left">${label}</button>`;
        // Keep deletion available from Continue as well as New Game.
        html += `<button class="slot-del" data-slot="${slot}" style="display:block;width:300px;padding:4px;margin:0 0 8px 0;background:none;border:none;color:#8b4444;font-family:Georgia,serif;font-size:10px;cursor:pointer;text-align:center">Delete this save</button>`;
      } else if (summary.status === 'unavailable') {
        html += `<div style="width:300px;padding:12px;margin:6px 0;color:#c8a06a;font-family:Georgia,serif;font-size:13px">Slot ${slot}: Local save unavailable</div>`;
      } else {
        if (mode !== 'load') {
          html += `<button class="slot-btn" data-slot="${slot}" data-action="new" data-empty-slot="${slot}" style="display:block;width:300px;padding:12px;margin:6px 0;background:#1a1614;border:1px dashed #3a3530;border-radius:6px;color:#6b5b3e;font-family:Georgia,serif;font-size:13px;cursor:pointer;text-align:left">Slot ${slot}: Empty</button>`;
        } else {
          html += `<div data-empty-slot="${slot}" style="width:300px;padding:12px;margin:6px 0;background:#15110f;border:1px dashed #2a2520;border-radius:6px;color:#4a4034;font-family:Georgia,serif;font-size:13px;text-align:left">Slot ${slot}: Empty</div>`;
        }

        // If a recent backup exists for this empty slot, surface a
        // Recover button so the player can undo an accidental delete
        // within the 48h retention window.
        const backup = getRecentBackup(slot);
        if (backup) {
          const ageHours = Math.max(1, Math.floor(backup.ageMs / (60 * 60 * 1000)));
          const recoverLabel = `\u21BA Recover "${esc(backup.summary.name)}" — Day ${backup.summary.day}, Ch.${backup.summary.chapter} (${ageHours}h ago)`;
          html += `<button class="slot-recover" data-slot="${slot}" data-bak="${esc(backup.key)}" style="display:block;width:300px;padding:6px;margin:0 0 8px 0;background:#1a2018;border:1px solid #4a8a4a;border-radius:4px;color:#88dd88;font-family:Georgia,serif;font-size:11px;cursor:pointer;text-align:center">${recoverLabel}</button>`;
        }
      }
      // Cloud status for this slot is filled in asynchronously by
      // decorateSlotsWithCloud once cloud summaries load (signed-in only).
      html += `<div class="cloud-slot-line" data-slot="${slot}" style="width:300px;margin:-2px 0 10px;font-size:11px;color:#6b8ea6;text-align:left"></div>`;
    }

    html += `<button id="slot-cancel" style="margin-top:16px;padding:8px 24px;background:none;border:1px solid #3a3530;border-radius:4px;color:#6b5b3e;font-family:Georgia,serif;font-size:13px;cursor:pointer">Cancel</button>`;

    overlay.innerHTML = html;
    document.body.appendChild(overlay);

    overlay.querySelectorAll<HTMLButtonElement>('.slot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = parseInt(btn.dataset.slot!, 10);
        overlay.remove();
        if (btn.dataset.action === 'load') {
          const result = this.session.activateSaveSlot(slot, { kind: 'continue' });
          if (!result.ok) {
            this.showSlotPicker(mode, result.reason === 'storage'
              ? 'Could not save the guild’s offline earnings.'
              : 'The local save could not be read.');
          }
        } else {
          const existing = getSlotSummary(slot);
          if (existing.status === 'unavailable') {
            this.showSlotPicker(mode, 'The local save could not be read.');
            return;
          }
          if (existing.status === 'loaded') {
            if (!confirm(`Overwrite "${existing.name}"'s save?`)) return;
            deleteSlot(slot);
          }
          this.session.showNamePrompt(slot);
        }
      });
    });

    overlay.querySelectorAll('.slot-del').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const slot = parseInt((btn as HTMLElement).dataset.slot!, 10);
        const summary = getSlotSummary(slot);
        if (summary.status === 'loaded' && confirm(`Delete "${summary.name}"'s save?\n\nThe save will be backed up for 48 hours and can be recovered from the title screen during that window.`)) {
          deleteSlot(slot);
          overlay.remove();
          this.showSlotPicker(mode);
        }
      });
    });

    overlay.querySelectorAll('.slot-recover').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const slot = parseInt((btn as HTMLElement).dataset.slot!, 10);
        const bakKey = (btn as HTMLElement).dataset.bak!;
        const ok = restoreBackup(slot, bakKey);
        if (ok) {
          overlay.remove();
          this.showSlotPicker(mode);
        }
      });
    });

    document.getElementById('slot-cancel')!.addEventListener('click', () => overlay.remove());

    // Decorate slots with cloud status (and a safe cloud-only download)
    // once summaries load. Fire-and-forget; the picker is fully usable
    // offline / signed-out without it.
    this.decorateSlotsWithCloud(overlay, mode);
  }

  /** Fill each slot's `.cloud-slot-line` with its cloud sync state. For a
   *  cloud-only slot (nothing local to lose) offer a one-tap download; for a
   *  divergence, point the player at the in-game Cloud Save menu to resolve.
   *  Signed-in only; silent no-op otherwise. */
  private decorateSlotsWithCloud(overlay: HTMLElement, mode: SlotPickerMode): void {
    if (!Cloud.isSignedIn()) return;
    Cloud.fetchCloudSlots().then((slots) => {
      if (!slots || !document.body.contains(overlay)) return;
      const cloudButtons: HTMLButtonElement[] = [];
      const addCloudButton = (line: HTMLElement): HTMLButtonElement => {
        const button = document.createElement('button');
        button.style.cssText = 'display:block;width:300px;padding:6px;background:#16201c;border:1px solid #4a8a6a;border-radius:4px;color:#88ddbb;font-family:Georgia,serif;font-size:11px;cursor:pointer;text-align:center';
        cloudButtons.push(button);
        line.appendChild(button);
        return button;
      };
      const refreshPicker = (notice?: string) => {
        if (!overlay.isConnected) return;
        overlay.remove();
        this.showSlotPicker(mode, notice);
      };
      const offerRetry = (line: HTMLElement, button: HTMLButtonElement, message: string) => {
        const status = document.createElement('div');
        status.role = 'status';
        status.textContent = message;
        line.prepend(status);
        button.disabled = false;
        button.textContent = 'Check again';
        button.addEventListener('click', () => refreshPicker());
      };
      for (let slot = 1; slot <= 3; slot++) {
        const line = overlay.querySelector<HTMLElement>(`.cloud-slot-line[data-slot="${slot}"]`);
        if (!line) continue;
        const cloud = slots.find((s) => s.slot === slot);
        const status = Cloud.compareSlot(slot, cloud);
        switch (status.state) {
          case 'in-sync': line.textContent = '☁ Cloud: in sync'; break;
          case 'local-newer': line.textContent = '☁ Cloud: local changes not uploaded'; break;
          case 'cloud-newer': line.textContent = '☁ Cloud: newer copy available'; break;
          case 'diverged':
            line.textContent = '☁ Cloud: differs — resolve in the in-game Cloud Save menu';
            line.style.color = '#c8a06a';
            break;
          case 'error': {
            const emptyRow = overlay.querySelector<HTMLElement>(`[data-empty-slot="${slot}"]`);
            if (emptyRow) {
              emptyRow.textContent = `Slot ${slot}: Local save unavailable`;
              emptyRow.style.color = '#c8a06a';
              if (emptyRow instanceof HTMLButtonElement) emptyRow.disabled = true;
            }
            if (cloud?.exists) offerRetry(line, addCloudButton(line), 'The local save could not be checked.');
            break;
          }
          case 'cloud-only': {
            if (!cloud) break;
            const btn = addCloudButton(line);
            btn.textContent = cloud.summary?.name
              ? `☁ Download cloud save: ${cloud.summary.name}`
              : '☁ Download cloud save into this slot';
            btn.addEventListener('click', async () => {
              if (!overlay.isConnected) return;
              const prepared = Cloud.prepareDownload(slot, cloud, 'empty-slot');
              if (prepared.status !== 'ready') {
                offerRetry(line, btn, 'The local slot or cloud account changed.');
                return;
              }
              // Completion redraws the picker, so let a single download own the result.
              cloudButtons.forEach((button) => { button.disabled = true; });
              btn.textContent = 'Downloading…';
              const r = await Cloud.applyDownload(prepared.offer);
              if (!overlay.isConnected) return;
              if (r.ok) {
                refreshPicker(r.syncWarning ? 'Cloud save downloaded. Sync status could not be saved.' : undefined);
                return;
              }
              cloudButtons.forEach((button) => { button.disabled = false; });
              if (r.error === 'version-skew') offerRetry(line, btn, 'Newer game version — update first.');
              else if (r.error === 'stale') offerRetry(line, btn, 'The local slot, cloud copy, or account changed.');
              else offerRetry(line, btn, 'Download failed. The slot was kept as it was.');
            }, { once: true });
            break;
          }
          default: line.textContent = '';
        }
      }
    }).catch(() => { /* offline / transient — leave slots undecorated */ });
  }

  private createButton(
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    opts?: { tint?: 'purple' }
  ): Phaser.GameObjects.Text {
    const isPurple = opts?.tint === 'purple';
    const baseFill = isPurple ? 0x2d2333 : 0x406148;
    const hoverFill = isPurple ? 0x453251 : 0x517c59;
    const stroke = isPurple ? 0x987e91 : 0xe5b972;
    const baseColor = isPurple ? '#e0cbe8' : '#fff1c9';
    const hoverColor = isPurple ? '#fff3fb' : '#ffffff';

    const bg = this.add.rectangle(x, y, 244, 44, baseFill, 1);
    bg.setStrokeStyle(1, stroke);
    bg.setInteractive({ useHandCursor: true });

    const text = this.add.text(x, y, label, {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: baseColor,
      resolution: DPR,
    }).setOrigin(0.5);

    bg.on('pointerover', () => {
      bg.setFillStyle(hoverFill, 0.9);
      text.setColor(hoverColor);
    });
    bg.on('pointerout', () => {
      bg.setFillStyle(baseFill, 0.9);
      text.setColor(baseColor);
    });
    bg.on('pointerdown', onClick);
    return text;
  }
}
