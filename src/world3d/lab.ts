/// <reference types="vite/client" />
/**
 * Development page for looking at one stage on its own, without a save:
 *   /lab.html?stage=chase&time=1&season=winter&snow=1&flakes=1
 * Not part of the production build.
 */
import '../ui/overlay.css';
import { world3d, type Stage } from './engine';
import type { Mood } from './mood';

const samples = import.meta.glob<{ sample: () => Stage }>('./samples/*.ts');
const query = new URLSearchParams(location.search);
const name = query.get('stage') ?? 'chase';
const load = samples[`./samples/${name}.ts`];
if (!load) document.body.textContent = `No sample named ${name}. Try: ${Object.keys(samples).map(k => k.slice(10, -3)).join(', ')}`;
else {
  const stage = (await load()).sample();
  const mood: Partial<Mood> = { ...stage.mood };
  for (const key of ['time', 'snow', 'flakes', 'rain', 'fog', 'plague', 'lamps'] as const) if (query.has(key)) mood[key] = Number(query.get(key));
  if (query.has('season')) mood.season = query.get('season') as Mood['season'];
  world3d.show(stage);
  world3d.setMood(mood);
  Object.assign(window, { __world3d: world3d });
  document.body.dataset.ready = '1';
}
