import '@fontsource/zilla-slab/latin-600.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import './style.css';
import { CASES, caseByNumber } from './cases/index.ts';
import { App } from './ui/app.ts';
import { GAME_NAME } from './config.ts';

document.title = GAME_NAME;
const t0 = performance.now();
const root = document.getElementById('app')!;
const params = new URLSearchParams(location.search);
const fromHash = /^#case-(\d+)$/.exec(location.hash)?.[1];
const sheet = caseByNumber(Number(fromHash ?? params.get('case') ?? 1)) ?? CASES[0];
window.addEventListener('hashchange', () => location.reload());

async function boot() {
  const { Stage, hasWebGL } = await import('./scene/stage.ts');
  const stageEl = document.createElement('div');
  stageEl.id = 'stage';
  root.append(stageEl);
  const tooltip = document.createElement('div');
  tooltip.className = 'tooltip';
  tooltip.hidden = true;
  root.append(tooltip);

  let stage: InstanceType<typeof Stage> | null = null;
  if (hasWebGL() && !new URLSearchParams(location.search).has('2d')) {
    try {
      stage = new Stage(stageEl, tooltip);
    } catch (e) {
      console.warn('WebGL failed, using 2D fallback', e);
      stage = null;
    }
  }
  if (!stage) root.classList.add('no-webgl');
  const app = new App(root, sheet, stage);
  if (stage) {
    stage.start((dt) => app.tick(dt));
  } else {
    let last = performance.now();
    const loop = (now: number) => {
      app.tick(Math.min((now - last) / 1000, 0.1));
      last = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  (window as unknown as { __game: unknown }).__game = { app, stage, loadMs: Math.round(performance.now() - t0) };
}

boot();
