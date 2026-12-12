/**
 * Interactive playground entry: HUD, 14-eye pill strip, keyboard and pointer controls.
 * All rendering and animation lives in the shared Engine.
 */
import { Engine } from '../Engine';
import { EYES } from '../sim';
import type { EyeSegment, RenderState } from '../types';
import { HEADLESS_LOCK, readConfig } from '../config';
import { createSfx, fontsReady } from '../audio';
import { hasWebGL2, showWebglFallback } from '../dom';

const canvasEl = document.getElementById('gl') as HTMLCanvasElement;

// No WebGL2 means no picture at all: say so instead of showing a black screen.
if (hasWebGL2()) {
  start();
} else {
  showWebglFallback(canvasEl);
}

function start(): void {
  const config = readConfig();
  const canvas = document.getElementById('gl') as HTMLCanvasElement;

  document.body.classList.toggle('headless', config.headless);
  document.body.classList.toggle('wallpaper-mode', config.wallpaperEnv && !config.headless);
  document.body.classList.toggle('clean-mode', config.cleanMode);

  const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

  const edTopIdxEl = el('edTopIdx');
  const edWrapPrevEl = el('edWrapPrev');
  const edEyePrevEl = el('edEyePrev');
  const edTitlePrevEl = el('edTitlePrev');
  const edSubPrevEl = el('edSubPrev');
  const edKanjiPrevEl = el('edKanjiPrev');
  const edWrapCurrEl = el('edWrapCurr');
  const edEyeCurrEl = el('edEyeCurr');
  const edTitleCurrEl = el('edTitleCurr');
  const edSubCurrEl = el('edSubCurr');
  const edKanjiCurrEl = el('edKanjiCurr');
  const edTicksEl = el('edTicks');
  const edPillsEl = el('edPills');

  const pillCycleEl = el('pillCycle');
  const btnReplayEl = el('btnReplay');
  const btnBlinkEl = el('btnBlink');
  const btnGlitchEl = el('btnGlitch');
  const btnSoundEl = el<HTMLButtonElement>('btnSound');
  const btnCleanEl = el('btnClean');
  const btnShowUiEl = el('btnShowUi');

  const sfx = createSfx();

  // --- 14-eye chooser -------------------------------------------------------

  const tickEls: HTMLButtonElement[] = [];
  const pillEls: HTMLButtonElement[] = [];

  function buildEyeChrome(): void {
    for (let i = 0; i < EYES.length; i++) {
      const seg = EYES[i];
      const tick = document.createElement('button');
      tick.type = 'button';
      tick.className = 'ed-tick';
      tick.title = `${seg.idx} · ${seg.titleCase}`;
      tick.setAttribute('aria-label', `${seg.idx} ${seg.titleCase}`);
      const bar = document.createElement('span');
      bar.className = 'ed-tick-bar';
      tick.appendChild(bar);
      tick.addEventListener('click', (e) => {
        e.stopPropagation();
        engine.jumpToEye(i, true);
        syncChrome();
      });
      edTicksEl.appendChild(tick);
      tickEls.push(tick);

      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'ed-pill';
      pill.textContent = seg.pill;
      pill.title = `Lock ${seg.titleCase}`;
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        engine.jumpToEye(i, true);
        syncChrome();
      });
      edPillsEl.appendChild(pill);
      pillEls.push(pill);
    }
  }

  function syncChrome(): void {
    pillCycleEl.classList.toggle('is-active', engine.autoCycle);
    const activeDot = engine.autoCycle ? -1 : engine.currentDot();
    for (let i = 0; i < EYES.length; i++) pillEls[i].classList.toggle('is-active', i === activeDot);
    btnCleanEl.classList.toggle('is-on', engine.cleanMode);
    btnSoundEl.textContent = sfx.enabled ? '[SOUND: ON]' : '[SOUND: OFF]';
    btnSoundEl.classList.toggle('is-on', sfx.enabled);
  }

  // --- HUD ----------------------------------------------------------------

  let lastThemeKey = '';
  let lastTextKey = '';
  let activeTickDot = -1;

  let peekTimer: number | undefined;

  function triggerCleanPeek(): void {
    if (!engine.cleanMode || config.wallpaperEnv || config.headless) return;
    document.body.classList.add('clean-peek');
    clearTimeout(peekTimer);
    peekTimer = window.setTimeout(() => document.body.classList.remove('clean-peek'), 2200);
  }

  function updateHud(state: RenderState): void {
    if (engine.cleanMode && !config.headless) return;
    const seg: EyeSegment = state.seg;
    const themeKey = `${seg.dot}|${seg.accent}|${seg.idx}`;
    if (themeKey !== lastThemeKey) {
      lastThemeKey = themeKey;
      document.body.style.setProperty('--accent', seg.accent);
      document.body.style.setProperty('--accent-glow', seg.glow);
      document.body.style.setProperty('--accent-wash', seg.wash);
    }
    if (activeTickDot !== seg.dot) {
      if (activeTickDot >= 0 && tickEls[activeTickDot]) tickEls[activeTickDot].classList.remove('active-seg');
      if (tickEls[seg.dot]) tickEls[seg.dot].classList.add('active-seg');
      activeTickDot = seg.dot;
    }

    const textKey = `${state.dispPrev.titleCase}|${state.dispCurr.titleCase}|${seg.idx}`;
    if (textKey !== lastTextKey) {
      lastTextKey = textKey;
      edTopIdxEl.textContent = `${seg.idx} — 14`;
      edEyePrevEl.textContent = `${state.dispPrev.idx} / 14  ·  ${state.dispPrev.clan}`;
      edTitlePrevEl.textContent = state.dispPrev.titleCase;
      edSubPrevEl.textContent = state.dispPrev.sub;
      edKanjiPrevEl.textContent = state.dispPrev.kanji;
      edKanjiPrevEl.style.fontSize = config.headless
        ? state.dispPrev.kanji.length >= 5
          ? '36px'
          : '40px'
        : '';
      edEyeCurrEl.textContent = `${state.dispCurr.idx} / 14  ·  ${state.dispCurr.clan}`;
      edTitleCurrEl.textContent = state.dispCurr.titleCase;
      edSubCurrEl.textContent = state.dispCurr.sub;
      edKanjiCurrEl.textContent = state.dispCurr.kanji;
      edKanjiCurrEl.style.fontSize = config.headless
        ? state.dispCurr.kanji.length >= 5
          ? '36px'
          : '40px'
        : '';
    }
    edWrapPrevEl.style.opacity = state.prevOp.toFixed(4);
    edWrapPrevEl.style.transform = `translateY(${state.prevY.toFixed(2)}px)`;
    edWrapCurrEl.style.opacity = state.currOp.toFixed(4);
    edWrapCurrEl.style.transform = `translateY(${state.currY.toFixed(2)}px)`;

    if (state.glitch > 0.15) {
      const dx = (state.glitch * 2.2).toFixed(2);
      const split = `${dx}px 0 rgba(255,30,60,0.85), ${-dx}px 0 rgba(0,230,255,0.85)`;
      edWrapPrevEl.style.textShadow = split;
      edWrapCurrEl.style.textShadow = split;
    } else {
      edWrapPrevEl.style.textShadow = '';
      edWrapCurrEl.style.textShadow = '';
    }
  }

  // --- engine -------------------------------------------------------------

  const engine = new Engine({
    canvas,
    cleanMode: config.cleanMode,
    headless: config.headless,
    headlessLock: config.headless ? HEADLESS_LOCK : null,
    quality: config.quality,
    spin: config.spin,
    motionScale: config.reduceMotion ? 0 : 1,
    startEye: config.eye >= 0 && !config.forceCycle ? config.eye : null,
    sfx: (kind, dot) => sfx.play(kind, dot),
    onFrame: updateHud,
  });

  function toggleCleanMode(): void {
    if (config.headless || config.wallpaperEnv) return;
    engine.setCleanMode(!engine.cleanMode);
    document.body.classList.toggle('clean-mode', engine.cleanMode);
    if (engine.cleanMode) triggerCleanPeek();
    else document.body.classList.remove('clean-peek');
    syncChrome();
  }

  function toggleSound(): void {
    sfx.setEnabled(!sfx.enabled);
    if (sfx.enabled) sfx.play('evolve', engine.currentDot());
    syncChrome();
  }

  // --- pointer ------------------------------------------------------------

  let downX = 0;
  let downY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (config.headless) return;
    downX = e.clientX;
    downY = e.clientY;
    engine.pointerDown(e.clientX, e.clientY);
    triggerCleanPeek();
  });

  window.addEventListener('pointermove', (e) => {
    if (config.headless) return;
    engine.pointerMove(e.clientX, e.clientY);
    triggerCleanPeek();
  });

  window.addEventListener('pointerup', (e) => {
    if (config.headless) return;
    const tapped = engine.pointerUp(e.clientX, e.clientY);
    if (tapped && e.target === canvas && Math.hypot(e.clientX - downX, e.clientY - downY) < 10) {
      engine.jumpToEye((engine.currentDot() + 1) % 14, !engine.autoCycle);
      syncChrome();
    }
  });

  window.addEventListener('pointercancel', () => engine.pointerIdle());

  pillCycleEl.addEventListener('click', (e) => {
    e.stopPropagation();
    engine.cycleAll();
    syncChrome();
  });
  btnReplayEl.addEventListener('click', (e) => {
    e.stopPropagation();
    engine.replay();
  });
  btnBlinkEl.addEventListener('click', (e) => {
    e.stopPropagation();
    engine.blink();
  });
  btnGlitchEl.addEventListener('click', (e) => {
    e.stopPropagation();
    engine.glitch();
  });
  btnCleanEl.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCleanMode();
  });
  btnShowUiEl.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCleanMode();
  });
  btnSoundEl.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSound();
  });

  window.addEventListener('keydown', (e) => {
    if (config.headless) return;
    if (e.code === 'Space') {
      e.preventDefault();
      engine.toggleAutoHold();
      syncChrome();
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      engine.jumpToEye((engine.currentDot() + 1) % 14, !engine.autoCycle);
      syncChrome();
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      engine.jumpToEye((engine.currentDot() + 13) % 14, !engine.autoCycle);
      syncChrome();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      engine.replay();
    } else if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      engine.blink();
    } else if (e.key === 'g' || e.key === 'G') {
      e.preventDefault();
      engine.glitch();
    } else if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      toggleCleanMode();
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      toggleSound();
    }
  });

  // --- boot ---------------------------------------------------------------

  buildEyeChrome();
  syncChrome();

  window.renderAt = (t: number): void => engine.renderAt(t);
  window.__engine = engine; // test/debug handle

  fontsReady(config.headless ? 4000 : config.wallpaperEnv ? 250 : 900).then(() => {
    // The glyph atlas is rasterised from the loaded font, so boot waits for it.
    engine.boot();
    syncChrome();
    window.__ready = true;
  });
}

declare global {
  interface Window {
    renderAt: (t: number) => void;
    __ready: boolean;
    __engine?: unknown;
  }
}
