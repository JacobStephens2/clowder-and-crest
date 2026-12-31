import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { devServerEnv } from './playtestPage.mjs';

export function startPlaytestServer(cwd) {
  const child = spawn(process.execPath, ['--input-type=module', '--eval', `
    import { once } from 'node:events';
    import { createServer } from 'vite';
    const vite = await createServer({ logLevel: 'error' });
    const listening = once(vite.httpServer, 'listening');
    vite.httpServer.listen(0, '127.0.0.1');
    await listening;
    process.send(vite.httpServer.address().port);
  `], {
    cwd,
    env: devServerEnv(),
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  const closed = new Promise((resolve) => child.once('close', resolve));
  const origin = Promise.race([
    once(child, 'message').then(([port]) => `http://127.0.0.1:${port}`),
    closed.then((code) => { throw new Error(`Vite exited before startup (${code})`); }),
  ]);

  function kill(signal = 'SIGKILL') {
    if (!child.pid) return;
    try { process.kill(-child.pid, signal); } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  }

  async function close() {
    kill('SIGTERM');
    const force = setTimeout(kill, 500);
    try {
      await closed;
    } finally {
      clearTimeout(force);
      kill();
    }
  }

  return { origin, close, kill };
}
