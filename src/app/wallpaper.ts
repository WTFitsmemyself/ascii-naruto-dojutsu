/**
 * Wallpaper entry: zero UI, Lively/`?eye=` configuration, click-to-evolve.
 * Same engine as the playground, different chrome (none).
 */
import { Engine } from '../Engine';
import { readConfig, resolveEyeParam } from '../config';
import { fontsReady } from '../audio';
import { hasWebGL2, showWebglFallback } from '../dom';

const canvasEl = document.getElementById('gl') as HTMLCanvasElement;

// No WebGL2 means no picture at all: say so instead of showing a black screen.
if (hasWebGL2()) {
  start();
} else {
  showWebglFallback(canvasEl);
}

function start(): void {
  interface LivelyProps {
    playMode?: { value: number };
    selectedEye?: { value: number };
    clickEvolves?: { value: boolean };
    cursorTracking?: { value: boolean };
    spinSpeed?: { value: number };
  }

  const config = readConfig();
  const canvas = document.getElementById('gl') as HTMLCanvasElement;
  document.body.classList.toggle('headless', config.headless);

  const engine = new Engine({
    canvas,
    cleanMode: true,
    headless: config.headless,
    // The wallpaper follows the host viewport, even for `?headless=1` captures.
    headlessLock: null,
    quality: config.quality,
    spin: config.spin,
    motionScale: config.reduceMotion ? 0 : 1,
    startEye: config.eye >= 0 && !config.forceCycle ? config.eye : null,
  });

  let clickEvolves = config.clickEvolves;
  let cursorTracking = config.cursorTracking;
  let selectedEye = config.eye >= 0 ? config.eye : 3;
  let lockedByPlayMode = config.eye >= 0 && !config.forceCycle;

  function evolve(): void {
    engine.jumpToEye((engine.currentDot() + 1) % 14, !engine.autoCycle);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (config.headless) return;
    engine.pointerDown(e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    if (config.headless || !cursorTracking) return;
    engine.pointerMove(e.clientX, e.clientY);
  });

  window.addEventListener('pointerup', (e) => {
    if (config.headless) return;
    const tapped = engine.pointerUp(e.clientX, e.clientY);
    if (clickEvolves && tapped && e.target === canvas) evolve();
  });

  window.addEventListener('pointercancel', () => engine.pointerIdle());
  document.addEventListener('mouseleave', () => engine.pointerIdle());

  /** Lively Wallpaper's native Customize menu calls this by name. */
  window.livelyPropertyListener = (name: string, value: unknown): void => {
    if (name === 'playMode') {
      const lock = value === 1 || value === '1' || String(value).toLowerCase().includes('lock');
      lockedByPlayMode = lock;
      if (lock) engine.jumpToEye(selectedEye, true);
      else if (!engine.autoCycle) engine.cycleAll();
    } else if (name === 'selectedEye') {
      const idx = resolveEyeParam(value);
      if (idx >= 0) {
        selectedEye = idx;
        if (!engine.autoCycle || lockedByPlayMode) engine.jumpToEye(idx, true);
      }
    } else if (name === 'clickEvolves') {
      clickEvolves = Boolean(value);
    } else if (name === 'cursorTracking') {
      cursorTracking = Boolean(value);
      if (!cursorTracking) engine.pointerIdle();
    } else if (name === 'spinSpeed') {
      const speed = Number(value);
      if (Number.isFinite(speed)) engine.setSpin(Math.min(2.5, Math.max(0.2, speed)));
    }
  };

  // Lively sends track metadata; this build has no audio-reactive mode yet.
  window.wallpaperRegisterAudioListener = (): void => {};

  window.renderAt = (t: number): void => engine.renderAt(t);
  window.__engine = engine; // test/debug handle

  async function boot(): Promise<void> {
    if (!config.headless && config.eye < 0) {
      try {
        const res = await fetch('LivelyProperties.json');
        if (res.ok) {
          const props = (await res.json()) as LivelyProps;
          clickEvolves = props.clickEvolves?.value ?? clickEvolves;
          cursorTracking = props.cursorTracking?.value ?? cursorTracking;
          selectedEye = props.selectedEye?.value ?? selectedEye;
          engine.setSpin(props.spinSpeed?.value ?? engine.spin);
          if (props.playMode?.value === 1) {
            lockedByPlayMode = true;
            engine.jumpToEye(selectedEye, true);
          }
        }
      } catch {
        // No sidecar next to the HTML (e.g. served from a subpath): URL params win.
      }
    }
    engine.boot();
    window.__ready = true;
  }

  fontsReady(config.headless ? 4000 : 1200).then(boot);
}

declare global {
  interface Window {
    renderAt: (t: number) => void;
    __ready: boolean;
    livelyPropertyListener: (name: string, value: unknown) => void;
    wallpaperRegisterAudioListener: () => void;
    __engine?: unknown;
  }
}
