import fs from 'node:fs';

/**
 * Environment for the test dev server. Vite sends the browser's console back to
 * the terminal when it thinks an AI agent started it, and that sender throws
 * "send was called before connect" in an endless loop if a page logs an error
 * before its socket is open. The page then never settles, so hide the agent.
 */
export function devServerEnv() {
  const env = { ...process.env };
  for (const name of Object.keys(env)) {
    if (/^(AI_AGENT|CLAUDECODE|CLAUDE_CODE|CURSOR_TRACE_ID|CURSOR_AGENT|GEMINI_CLI|CODEX_.*|ANTIGRAVITY_AGENT|AUGMENT_AGENT|OPENCODE_CLIENT|REPL_ID|COPILOT_.*)$/.test(name)) delete env[name];
  }
  return env;
}

/**
 * Playtests run signed out and without the cloud server or the analytics host.
 * PLAYTEST_LOOK=flat plays the flat boards instead of the 3D miniatures.
 */
export async function stubOutsideServices(page) {
  await page.route('https://analytics.stephens.page/**', (route) => route.fulfill({ body: '' }));
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: null } }));
  // The game keeps an offline copy of itself on every port but 3200. A test must see the current files.
  await page.addInitScript(() => {
    if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});
  });
  if (process.env.PLAYTEST_LOOK === 'flat') await page.addInitScript(() => localStorage.setItem('clowder_miniature', 'off'));
}

/** All pictures and sounds are in and the title screen is up. A fixed wait is a guess on a busy machine. */
export async function waitForTitle(page) {
  await page.waitForFunction(() => window.__clowderGame?.scene.isActive('TitleScene'), null, { timeout: 60_000 });
}

/**
 * Every "how to play" card a scene can show, read from the scenes themselves.
 * Cards are renamed whenever their rules change; a copied list goes stale, the
 * card then pauses the scene, and the playtest finds nothing running.
 */
const SCENES = new URL('../../src/scenes/', import.meta.url);
export const TUTORIAL_KEYS = ['clowder_tutorial_shown', ...new Set(
  fs.readdirSync(SCENES).flatMap((file) => fs.readFileSync(new URL(file, SCENES), 'utf8').match(/clowder_[a-z_]+_tutorial_v\d+/g) ?? []),
)];

/** Counts the checks a playtest prints as failed (✗), so that they fail the run. */
export function countFailedChecks() {
  let failed = 0;
  const log = console.log;
  console.log = (...parts) => {
    if (parts.some((part) => typeof part === 'string' && part.includes('✗'))) failed++;
    log(...parts);
  };
  return () => failed;
}

/**
 * npm starts Vite as its own child, so stopping npm leaves Vite holding the
 * port. Start the server with `detached: true`; this stops the whole group,
 * even when the test is timed out or interrupted.
 */
export function stopServerWithTest(server) {
  const stop = () => {
    try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already gone */ }
  };
  process.once('exit', stop);
  process.once('SIGTERM', () => process.exit(143));
  process.once('SIGINT', () => process.exit(130));
}
