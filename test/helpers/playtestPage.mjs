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

/** Playtests run signed out and without the cloud server or the analytics host. */
export async function stubOutsideServices(page) {
  await page.route('https://analytics.stephens.page/**', (route) => route.fulfill({ body: '' }));
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: null } }));
}

/** All pictures and sounds are in and the title screen is up. A fixed wait is a guess on a busy machine. */
export async function waitForTitle(page) {
  await page.waitForFunction(() => window.__clowderGame?.scene.isActive('TitleScene'), null, { timeout: 60_000 });
}
