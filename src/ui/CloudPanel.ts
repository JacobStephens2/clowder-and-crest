// Cloud Save account panel — sign in / create account / status / sign out.
//
// Opened from the in-game Menu (Panels.ts). Auth only; the per-slot
// upload/download/compare controls and the divergence chooser are added in a
// separate, independently-revertible commit (the highest-risk piece).

import { esc } from '../utils/helpers';
import type { SaveData } from '../systems/SaveManager';
import { pausePlaytimeSession } from '../systems/PlaytimeTracker';
import { eventBus } from '../utils/events';
import { isNative, exportSaveToFilesystem } from '../systems/NativeFeatures';
import * as Cloud from '../systems/CloudSync';
import type { CloudSlotSummary, DownloadOffer } from '../systems/CloudSync';

export interface CloudPanelDeps {
  overlayLayer: HTMLElement;
  showToast: (msg: string) => void;
  getGameState: () => SaveData | null;
  saveGame: (s: SaveData) => void;
  setGameState: (s: SaveData | null) => void;
  switchScene: (target: string, data?: object) => void;
  getActiveSlot: () => number;
  reopenMenu: () => void;
}

let deps: CloudPanelDeps;
let panelRevision = 0;

export function initCloudPanel(d: CloudPanelDeps): void {
  deps = d;
}

const INPUT_STYLE =
  'width:100%;box-sizing:border-box;padding:8px;margin:4px 0;background:#1a1614;' +
  'border:1px solid #3a3530;border-radius:4px;color:#c4956a;font-family:Georgia,serif;font-size:13px';

function removeCloudPanels(): void {
  panelRevision++;
  deps.overlayLayer.querySelectorAll('.cloud-overlay').forEach((el) => el.remove());
}

function isActiveSession(slot: number, save: SaveData | null): boolean {
  return deps.getActiveSlot() === slot && deps.getGameState() === save;
}

/** Render the cloud account panel for the current auth state. Re-call to
 *  refresh after any state change. */
export function showCloudPanel(): void {
  removeCloudPanels();
  const state = Cloud.getAuthState();

  const panel = document.createElement('div');
  panel.className = 'menu-overlay cloud-overlay';

  let body: string;
  if (state.status === 'offline') {
    body = `
      <p style="color:#c8a06a;font-size:13px">You're offline. Your game is saved on this device; cloud sync will resume when you reconnect.</p>
      <button class="menu-btn" id="cloud-retry">Retry connection</button>`;
  } else if (state.status === 'signed-in') {
    const verifyLine = state.emailVerified
      ? `<div style="color:#88bb88;font-size:12px;margin:4px 0">Cloud saves are on. Email verified.</div>`
      : `<div style="color:#c8a06a;font-size:12px;margin:4px 0">Verify your email to enable password recovery.</div>
         <button class="menu-btn" id="cloud-resend">Resend verification email</button>`;
    body = `
      <div style="color:#8b7355;font-size:13px;margin-bottom:6px">Signed in as <span style="color:#c4956a">${esc(state.email || '')}</span></div>
      ${verifyLine}
      <div id="cloud-slot-controls"></div>
      <button class="menu-btn" id="cloud-signout">Sign out</button>`;
  } else {
    // signed-out or unknown → show the auth form.
    body = `
      <p style="color:#8b7355;font-size:12px;margin:0 0 8px">Create an account to back up your guild and play it on another device. Your saves stay on this device too.</p>
      <input type="email" id="cloud-email" placeholder="Email" autocomplete="username" style="${INPUT_STYLE}" />
      <input type="password" id="cloud-password" placeholder="Password (8+ characters)" autocomplete="current-password" style="${INPUT_STYLE}" />
      <div id="cloud-auth-error" style="color:#cc6666;font-size:11px;min-height:14px;margin:2px 0"></div>
      <button class="menu-btn" id="cloud-signin">Sign In</button>
      <button class="menu-btn" id="cloud-register">Create Account</button>
      <button class="menu-btn" id="cloud-forgot" style="border:none;color:#6b8ea6;font-size:11px">Forgot password?</button>`;
  }

  panel.innerHTML = `
    <button class="panel-close" id="cloud-close">&times;</button>
    <h2>Cloud Save</h2>
    ${body}
  `;
  deps.overlayLayer.appendChild(panel);

  document.getElementById('cloud-close')!.addEventListener('click', () => {
    removeCloudPanels();
    deps.reopenMenu();
  });

  // --- offline ---
  document.getElementById('cloud-retry')?.addEventListener('click', async () => {
    await Cloud.refreshAuth();
    showCloudPanel();
  });

  // --- signed-in ---
  document.getElementById('cloud-resend')?.addEventListener('click', async () => {
    const r = await Cloud.resendVerification();
    deps.showToast(r.ok ? 'Verification email sent' : (r.error || 'Could not resend'));
  });
  document.getElementById('cloud-signout')?.addEventListener('click', async () => {
    await Cloud.logout();
    deps.showToast('Signed out. Your saves remain on this device.');
    showCloudPanel();
  });

  if (state.status === 'signed-in') {
    renderSlotControls().catch(() => {});
  }

  // --- signed-out / auth form ---
  const emailEl = document.getElementById('cloud-email') as HTMLInputElement | null;
  const pwEl = document.getElementById('cloud-password') as HTMLInputElement | null;
  const errEl = document.getElementById('cloud-auth-error');
  const setErr = (m: string) => { if (errEl) errEl.textContent = m; };

  document.getElementById('cloud-signin')?.addEventListener('click', async () => {
    const r = await Cloud.login((emailEl?.value || '').trim(), pwEl?.value || '');
    if (r.ok) { deps.showToast('Signed in'); showCloudPanel(); }
    else setErr(r.error || 'Sign in failed');
  });
  document.getElementById('cloud-register')?.addEventListener('click', async () => {
    const r = await Cloud.register((emailEl?.value || '').trim(), pwEl?.value || '');
    if (r.ok) { deps.showToast('Account created — cloud saves are on'); showCloudPanel(); }
    else setErr(r.error || 'Could not create account');
  });
  document.getElementById('cloud-forgot')?.addEventListener('click', async () => {
    const email = (emailEl?.value || '').trim();
    if (!email) { setErr('Enter your email first'); return; }
    await Cloud.requestPasswordReset(email);
    deps.showToast('If that email has a verified account, a reset link is on its way.');
  });
}

/** Handle a verification / password-reset link the user followed from email.
 *  Runs at startup (in whatever context opened the link — usually the mobile
 *  browser). No-op when there's no such link in the URL. */
export async function handleAuthLink(): Promise<void> {
  const link = Cloud.readAuthLink();
  if (!link) return;
  if (link.kind === 'verify') {
    const ok = await Cloud.verifyEmail(link.token);
    Cloud.clearAuthLink();
    deps.showToast(ok ? 'Email verified — account recovery is on' : 'That verification link is invalid or expired');
  } else {
    showResetPasswordPanel(link.token);
  }
}

function showResetPasswordPanel(token: string): void {
  removeCloudPanels();
  const panel = document.createElement('div');
  panel.className = 'menu-overlay cloud-overlay';
  panel.innerHTML = `
    <button class="panel-close" id="reset-close">&times;</button>
    <h2>Set a new password</h2>
    <input type="password" id="reset-pw" placeholder="New password (8+ characters)" autocomplete="new-password" style="${INPUT_STYLE}" />
    <div id="reset-error" style="color:#cc6666;font-size:11px;min-height:14px;margin:2px 0"></div>
    <button class="menu-btn" id="reset-submit">Save new password</button>
  `;
  deps.overlayLayer.appendChild(panel);
  const close = () => { Cloud.clearAuthLink(); removeCloudPanels(); };
  document.getElementById('reset-close')!.addEventListener('click', close);
  document.getElementById('reset-submit')!.addEventListener('click', async () => {
    const pw = (document.getElementById('reset-pw') as HTMLInputElement).value;
    const r = await Cloud.resetPassword(token, pw);
    if (r.ok) { Cloud.clearAuthLink(); removeCloudPanels(); deps.showToast('Password updated — sign in with it'); showCloudPanel(); }
    else { const e = document.getElementById('reset-error'); if (e) e.textContent = r.error || 'Reset failed'; }
  });
}

// ──── Per-slot upload / download / compare ────

function relTime(t: number | string | null | undefined): string {
  if (t == null) return '';
  const ms = typeof t === 'string' ? Date.parse(t) : t;
  if (!Number.isFinite(ms)) return '';
  const diff = Date.now() - ms;
  if (diff < 60_000) return 'just now';
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function localSummaryLine(s: SaveData): string {
  return `${esc(s.playerCatName || 'Unnamed')} — Day ${s.day}, Ch.${s.chapter}, ${s.cats.length} cats · played ${relTime(s.lastPlayedTimestamp)}`;
}

function cloudSummaryLine(c: CloudSlotSummary): string {
  const s = c.summary;
  if (!s) return 'Cloud save';
  return `${esc(s.name || 'Unnamed')} — Day ${s.day ?? '?'}, Ch.${s.chapter ?? '?'}, ${s.cats} cats · synced ${relTime(c.serverUpdatedAt)}`;
}

const STATE_LABEL: Record<string, string> = {
  'in-sync': 'In sync with the cloud.',
  'local-only': 'This guild is not backed up yet.',
  'cloud-only': 'A cloud save exists for this slot; nothing on this device.',
  'local-newer': 'This device has changes not yet uploaded.',
  'cloud-newer': 'A newer copy is in the cloud.',
  'diverged': 'This device and the cloud have both changed — choose which to keep.',
  'empty': 'Nothing here yet.',
  'error': 'The local save could not be checked.',
};

/** Fill #cloud-slot-controls for the active slot. Reads cloud state, classifies
 *  it, and offers explicit Upload / Download / Refresh — routing any divergence
 *  through the chooser rather than overwriting. */
async function renderSlotControls(): Promise<void> {
  const container = document.getElementById('cloud-slot-controls');
  if (!container) return;
  const slot = deps.getActiveSlot();
  const gs = deps.getGameState();
  const userId = Cloud.getAuthState().userId;
  container.innerHTML = `<div style="color:#8b7355;font-size:12px;margin:6px 0">Checking cloud…</div>`;

  const slots = await Cloud.fetchCloudSlots();
  // The panel may have been closed/re-rendered while we awaited.
  if (document.getElementById('cloud-slot-controls') !== container ||
      !isActiveSession(slot, gs) || Cloud.getAuthState().userId !== userId) return;
  if (slots === null) {
    container.innerHTML = `
      <div style="color:#c8a06a;font-size:12px;margin:6px 0">Couldn't check the cloud.</div>
      <button class="menu-btn" id="cloud-refresh">Check again</button>
    `;
    container.querySelector('button')?.addEventListener('click', () => { showCloudPanel(); });
    return;
  }
  const cloud = slots.find((s) => s.slot === slot);
  const status = Cloud.compareSlot(slot, cloud);
  const canDownload = !!cloud?.exists;

  container.innerHTML = `
    <div style="margin:8px 0;padding:8px 10px;background:rgba(42,37,32,0.5);border-radius:4px;font-size:12px;color:#8b7355">
      <div style="color:#c4956a;margin-bottom:2px">Slot ${slot}</div>
      <div>${STATE_LABEL[status.state] ?? ''}</div>
      ${cloud?.exists ? `<div style="margin-top:4px;font-size:11px;color:#6b8ea6">Cloud: ${cloudSummaryLine(cloud)}</div>` : ''}
    </div>
    <button class="menu-btn" id="cloud-upload">Upload this guild to the cloud</button>
    ${canDownload ? `<button class="menu-btn" id="cloud-download">Download cloud save</button>` : ''}
    <button class="menu-btn" id="cloud-refresh" style="border:none;color:#6b8ea6;font-size:11px">Check for cloud updates</button>
  `;

  document.getElementById('cloud-upload')?.addEventListener('click', () => { if (gs) doUpload(slot, gs); });
  document.getElementById('cloud-download')?.addEventListener('click', () => {
    if (cloud && isActiveSession(slot, gs)) offerDownload(slot, gs, cloud, 'menu', container);
  });
  document.getElementById('cloud-refresh')?.addEventListener('click', () => { renderSlotControls().catch(() => {}); });
}

async function doUpload(slot: number, expectedSave: SaveData, force = false): Promise<void> {
  // Resolve at action time, then checkpoint only the still-active session.
  const gs = deps.getGameState();
  if (!gs || gs !== expectedSave || !isActiveSession(slot, gs)) return;
  const revision = panelRevision;
  const userId = Cloud.getAuthState().userId;
  deps.saveGame(gs);
  if (!isActiveSession(slot, gs)) return;
  const r = await Cloud.pushSlot(slot, gs, { reason: force ? 'conflict-resolution' : 'manual-upload', force });
  if (r.cancelled || revision !== panelRevision || !isActiveSession(slot, gs) || Cloud.getAuthState().userId !== userId) return;
  if (r.ok) {
    deps.showToast(r.status === 'unchanged' ? 'Already up to date' : 'Uploaded to the cloud');
    renderSlotControls().catch(() => {});
  } else if (r.conflict) {
    offerDownload(slot, gs, r.conflict, 'conflict');
  } else {
    deps.showToast(r.error || 'Upload failed');
  }
}

const DOWNLOAD_FAILURE: Record<Extract<Cloud.DownloadResult, { ok: false }>['error'], string> = {
  stale: 'The cloud copy, local save, or account changed. Check the latest copies.',
  'local-unavailable': 'The local save could not be read. It was kept on this device.',
  occupied: 'The slot already contains a local save.',
  storage: 'Could not save the download or its backup. Your local save was kept.',
  network: 'Could not reach the cloud. Your local save was kept.',
  'version-skew': 'That cloud save is from a newer version of the game. Update first.',
  invalid: 'The cloud save could not be read. Your local save was kept.',
};

function offerDownload(
  slot: number, session: SaveData | null, cloud: CloudSlotSummary, mode: 'menu' | 'conflict', surface?: HTMLElement,
): void {
  const prepared = Cloud.prepareDownload(slot, cloud, mode);
  if (prepared.status === 'blocked') {
    deps.showToast(DOWNLOAD_FAILURE[prepared.error]);
    if (prepared.error === 'stale' || (mode === 'conflict' && surface)) showCloudPanel();
  } else if (prepared.status === 'confirmation-required') {
    showDivergenceChooser(prepared.offer, session, prepared.local, cloud);
  } else if (surface) {
    void applyCloudDownload(prepared.offer, session, surface);
  }
}

async function applyCloudDownload(
  offer: DownloadOffer, session: SaveData | null, surface: HTMLElement, confirmed = false,
): Promise<void> {
  const { slot } = offer;
  if (!isActiveSession(slot, session)) return;
  const userId = Cloud.getAuthState().userId;
  const buttons = surface.querySelectorAll<HTMLButtonElement>('button');
  buttons.forEach((button) => { button.disabled = true; });
  const r = await Cloud.applyDownload(offer);
  if (!isActiveSession(slot, session)) return;
  if (r.ok) {
    pausePlaytimeSession();
    deps.setGameState(r.save);
    eventBus.emit('active-slot', slot);
    eventBus.emit('game-loaded', r.save);
    removeCloudPanels();
    deps.switchScene('GuildhallScene');
    deps.showToast(r.syncWarning ? 'Cloud save loaded. Sync status could not be saved.' : 'Cloud save loaded');
    return;
  }

  deps.showToast(DOWNLOAD_FAILURE[r.error]);
  if (r.error !== 'stale') {
    buttons.forEach((button) => { button.disabled = false; });
    return;
  }
  if (!surface.isConnected) return;
  if (confirmed && Cloud.getAuthState().userId === userId) {
    const slots = await Cloud.fetchCloudSlots();
    if (!surface.isConnected || !isActiveSession(slot, session)) return;
    const cloud = slots?.find((entry) => entry.slot === slot && entry.exists);
    if (cloud) {
      offerDownload(slot, session, cloud, 'conflict', surface);
      return;
    }
  }
  showCloudPanel();
}

/** The conflict resolver. Never auto-resolves: the player explicitly chooses,
 *  and a local .cloudbak backup is written before any overwrite. Per the
 *  Chart35 lesson, "keep this device" is the protective default. */
function showDivergenceChooser(offer: DownloadOffer, session: SaveData | null, localSave: SaveData | null, cloud: CloudSlotSummary): void {
  const { slot } = offer;
  if (!isActiveSession(slot, session)) return;
  const userId = Cloud.getAuthState().userId;
  removeCloudPanels();
  const modal = document.createElement('div');
  modal.className = 'menu-overlay cloud-overlay';
  modal.innerHTML = `
    <h2>Cloud save conflict</h2>
    <p style="color:#8b7355;font-size:12px">Choose which copy to keep in Slot ${slot}. The local checkpoint is backed up before replacement.</p>
    <div style="margin:8px 0;padding:8px 10px;background:rgba(42,37,32,0.6);border-left:3px solid #6b8ea6;border-radius:4px;font-size:12px;color:#c4956a">
      <div style="color:#88bb88;margin-bottom:2px">This device</div>${localSave ? localSummaryLine(localSave) : 'No saved checkpoint'}
    </div>
    <div style="margin:8px 0;padding:8px 10px;background:rgba(42,37,32,0.6);border-left:3px solid #c8a06a;border-radius:4px;font-size:12px;color:#c4956a">
      <div style="color:#c8a06a;margin-bottom:2px">Cloud copy</div>${cloudSummaryLine(cloud)}
    </div>
    <button class="menu-btn" id="conflict-keep-local">Keep this device and upload</button>
    <button class="menu-btn" id="conflict-use-cloud">Use the cloud copy on this device</button>
    ${localSave ? '<button class="menu-btn" id="conflict-export" style="font-size:11px">Export local backup first</button>' : ''}
    <button class="menu-btn" id="conflict-cancel" style="border:none;color:#8b7355;font-size:11px">Cancel — keep playing on this device</button>
  `;
  deps.overlayLayer.appendChild(modal);
  const isCurrentChoice = () => modal.isConnected && isActiveSession(slot, session) && Cloud.getAuthState().userId === userId;

  document.getElementById('conflict-keep-local')!.addEventListener('click', () => {
    if (!isCurrentChoice() || !session) return;
    modal.remove();
    doUpload(slot, session, true);
  });
  document.getElementById('conflict-use-cloud')!.addEventListener('click', () => {
    if (!modal.isConnected || !isActiveSession(slot, session)) return;
    void applyCloudDownload(offer, session, modal, true);
  });
  document.getElementById('conflict-export')?.addEventListener('click', () => {
    if (localSave && isCurrentChoice()) exportLocalBackup(localSave);
  });
  document.getElementById('conflict-cancel')!.addEventListener('click', () => {
    modal.remove();
    deps.showToast('Kept your local save. Cloud sync is paused for this slot until you choose.');
  });
}

/** Download the local save as a file (web) or hand it to the share sheet
 *  (native) — an escape hatch before a destructive conflict resolution. */
function exportLocalBackup(save: SaveData): void {
  const json = JSON.stringify(save);
  const filename = `clowder-save-day${save.day}.json`;
  if (isNative()) {
    exportSaveToFilesystem(filename, json).then((shared) => {
      deps.showToast(shared ? 'Local backup exported' : 'Backup export cancelled');
    });
    return;
  }
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  deps.showToast(`Backup saved as ${filename}`);
}
