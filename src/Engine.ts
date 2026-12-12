/**
 * The shared engine: one animation state machine + one render loop, used by both
 * the playground and the wallpaper. Apps own the DOM; this owns time and pixels.
 */
import { Renderer } from './graphics/Renderer';
import {
  DEG,
  EYES,
  INT_N,
  LOOP_DUR,
  THETA_TABLE,
  computeHoldState,
  computeState,
  easeInOutCubic,
  easeInQuad,
  easeOutCubic,
  getTheta,
  mix,
  smoothstep,
  themeForEyeMode,
} from './sim';
import type { QualityName, RenderState, ResolutionLock } from './types';

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  cleanMode: boolean;
  headless?: boolean;
  headlessLock?: ResolutionLock | null;
  quality?: QualityName;
  spin?: number;
  /** 0..1 extra time multiplier; 0 freezes animation (reduced motion). */
  motionScale?: number;
  startEye?: number | null;
  sfx?: (kind: 'evolve' | 'glitch', dot: number) => void;
  onFrame?: (state: RenderState) => void;
  onContextChange?: (status: 'lost' | 'restored') => void;
  onResize?: (size: { width: number; height: number; cols: number; rows: number }) => void;
}

/** target frame time used by the rolling FPS estimate */
const FPS_WINDOW = 30;

export class Engine {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: Renderer;

  cleanMode: boolean;
  spin: number;
  motionScale: number;

  private opts: EngineOptions;
  private headless: boolean;
  private lock: ResolutionLock | null;

  private isAuto = true;
  private autoT = 0;
  private holdDot = 0;
  private holdElapsed = 0;
  private holdRot = 0;
  private liveTime = 0;
  private rotAngle = 0;
  private lastAutoTheta = 0;

  private pointerTargetYaw = 0;
  private pointerTargetPitch = 0;
  private pointerYaw = 0;
  private pointerPitch = 0;
  private pointerBlend = 0;
  private pointerTargetSquint = 0;
  private pointerSquint = 0;
  private lastPointerMs = -1e9;
  private isPointerDown = false;
  private downX = 0;
  private downY = 0;

  private fxBlinkAge = -1;
  private pendingSwap: { dot: number; pause: boolean } | null = null;
  private fxGlitchAge = -1;
  private fxGlitchAmp = 0;
  private fxShock: { age: number; tint: number[] } | null = null;

  private rafId = 0;
  private draws = 0;
  private lastRafMs = 0;
  private running = false;
  private disposed = false;

  private frameTimes: number[] = [];
  private lastCpuMs = 0;

  constructor(options: EngineOptions) {
    this.opts = options;
    this.canvas = options.canvas;
    this.cleanMode = options.cleanMode;
    this.spin = options.spin ?? 1;
    this.motionScale = options.motionScale ?? 1;
    this.headless = Boolean(options.headless);
    this.lock = options.headlessLock ?? null;
    this.renderer = new Renderer(this.canvas, { preserveDrawingBuffer: this.headless });
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    this.renderer.quality = options.quality ?? 'balanced';
    this.lastAutoTheta = getTheta(0);
    if (options.startEye != null) {
      this.holdDot = options.startEye;
      this.isAuto = false;
      this.holdElapsed = 1.2;
    }
    if (!this.headless) {
      window.addEventListener('resize', this.onResize);
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  /** Build GPU resources and size the canvas. Call once fonts are ready. */
  boot(): void {
    this.renderer.init();
    this.measure();
    this.renderAt(0.0);
    if (!this.headless) this.start();
  }

  /** Viewport -> canvas size and ASCII grid. */
  private measure(): void {
    if (this.lock) {
      this.renderer.setSize(this.lock);
      this.opts.onResize?.(this.lock);
      return;
    }
    const vw = Math.max(240, document.documentElement.clientWidth || window.innerWidth);
    const vh = Math.max(240, document.documentElement.clientHeight || window.innerHeight);
    const dpr = this.headless ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
    let rw = Math.round(vw * dpr);
    let rh = Math.round(vh * dpr);
    const maxDim = Math.max(rw, rh);
    if (maxDim > 2160) {
      const k = 2160 / maxDim;
      rw = Math.round(rw * k);
      rh = Math.round(rh * k);
    }
    const cellW = rw > rh ? Math.max(7.0, Math.min(10.0, rh / 135)) : Math.max(4.5, Math.min(10.0, rw / 120));
    const cellH = cellW * (16 / 9);
    const size = {
      width: rw,
      height: rh,
      cols: Math.max(48, Math.round(rw / cellW)),
      rows: Math.max(48, Math.round(rh / cellH)),
    };
    this.renderer.setSize(size);
    this.opts.onResize?.(size);
    // setSize reallocates the targets, which clears them. A paused engine (reduced
    // motion) has no next frame, so it must redraw here or the window goes black.
    if (!this.running && !this.disposed) this.draw(computeState(0.0), true);
  }

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.stop();
    } else if (!this.running && !this.disposed) {
      this.lastRafMs = 0; // do not replay the hidden gap as one huge delta
      this.start();
    }
  };

  private onContextLost = (event: Event): void => {
    // Required for the browser to send webglcontextrestored later.
    event.preventDefault();
    this.stop();
    this.opts.onContextChange?.('lost');
  };

  private onContextRestored = (): void => {
    this.renderer.init();
    this.measure();
    this.opts.onContextChange?.('restored');
    this.start();
  };

  private onResize = (): void => {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => this.measure(), 120);
  };
  private resizeTimer: number | undefined;

  // --- public playback API -------------------------------------------------

  currentDot(): number {
    if (!this.isAuto) return this.holdDot;
    const t = ((this.autoT % LOOP_DUR) + LOOP_DUR) % LOOP_DUR;
    for (const seg of EYES) {
      if (t >= seg.t0 && t < seg.t1) return seg.dot;
    }
    return 13;
  }

  get autoCycle(): boolean {
    return this.isAuto;
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** Frames drawn so far; lets tests prove a static mode still repaints. */
  get drawCount(): number {
    return this.draws;
  }

  jumpToEye(dotIdx: number, pauseOnEye: boolean): void {
    const safeDot = ((dotIdx % 14) + 14) % 14;
    this.fxBlinkAge = 0.0;
    this.fxGlitchAge = 0.0;
    this.fxGlitchAmp = 0.92;
    this.pendingSwap = { dot: safeDot, pause: pauseOnEye };
    this.opts.sfx?.('evolve', safeDot);
  }

  nextEye(): void {
    this.jumpToEye((this.currentDot() + 1) % 14, !this.isAuto);
  }

  cycleAll(): void {
    const dot = this.currentDot();
    this.isAuto = true;
    this.autoT = EYES[dot].t0 + 0.2;
    this.lastAutoTheta = getTheta(this.autoT);
    this.fxShock = { age: 0.0, tint: this.auraTintForDot(dot) };
    this.opts.sfx?.('evolve', dot);
  }

  replay(): void {
    const dot = this.currentDot();
    this.fxShock = { age: 0.0, tint: this.auraTintForDot(dot) };
    if (this.isAuto) this.autoT = EYES[dot].t0 + 0.02;
    else this.holdElapsed = 0.0;
    this.opts.sfx?.('evolve', dot);
  }

  blink(): void {
    this.fxBlinkAge = 0.0;
  }

  glitch(): void {
    const dot = this.currentDot();
    this.fxGlitchAge = 0.0;
    this.fxGlitchAmp = 1.0;
    this.fxShock = { age: 0.0, tint: this.auraTintForDot(dot) };
    this.opts.sfx?.('glitch', dot);
  }

  toggleAutoHold(): void {
    if (this.isAuto) {
      const dot = this.currentDot();
      this.isAuto = false;
      this.holdDot = dot;
      this.holdElapsed = 1.2;
      this.holdRot = this.rotAngle;
    } else {
      this.cycleAll();
    }
  }

  setCleanMode(clean: boolean): void {
    this.cleanMode = clean;
  }

  setSpin(spin: number): void {
    this.spin = spin;
  }

  setMotionScale(scale: number): void {
    this.motionScale = scale;
  }

  setQuality(quality: QualityName): void {
    this.renderer.setQuality(quality);
  }

  /** Start the animation loop. No-op when already running. */
  start(): void {
    if (this.running || this.disposed) return;
    if (this.motionScale === 0) {
      // Reduced motion: draw the static eye once instead of animating forever.
      this.draw(computeState(0.0), true);
      return;
    }
    this.running = true;
    this.lastRafMs = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  /** Render one deterministic frame; used by `?headless=1` captures and tests. */
  renderAt(rawT: number): void {
    const state = computeState(rawT);
    state.rot = getTheta(rawT) * this.spin;
    this.draw(state, true);
  }

  // --- pointer -------------------------------------------------------------

  pointerMove(x: number, y: number): void {
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const eyeYFrac = this.cleanMode ? 0.5 : vw > vh ? 0.405 : 0.455;
    const eyeX = vw * 0.5;
    const eyeY = vh * eyeYFrac;
    const normScale = Math.min(vw, vh) * 0.5;
    const nx = (x - eyeX) / Math.max(1, normScale);
    const ny = (y - eyeY) / Math.max(1, normScale);
    this.pointerTargetYaw = Math.max(-0.52, Math.min(0.52, nx * 0.48));
    this.pointerTargetPitch = Math.max(-0.34, Math.min(0.34, ny * 0.4));

    const eyeRadiusPx = vw > vh ? (0.9 / 2.55) * vh : 0.45 * vw;
    const distPupil = Math.hypot(
      (x - eyeX) / Math.max(1, eyeRadiusPx),
      (y - eyeY) / Math.max(1, eyeRadiusPx)
    );
    this.pointerTargetSquint = distPupil < 0.46 ? smoothstep(0.46, 0.12, distPupil) * 0.88 : 0.0;
    this.lastPointerMs = performance.now();
  }

  pointerDown(x: number, y: number): void {
    this.isPointerDown = true;
    this.downX = x;
    this.downY = y;
    this.pointerMove(x, y);
  }

  /** Returns true when the gesture was a tap (not a drag). */
  pointerUp(x: number, y: number): boolean {
    const wasDown = this.isPointerDown;
    this.isPointerDown = false;
    return wasDown && Math.hypot(x - this.downX, y - this.downY) < 10;
  }

  /** Pointer moved away from the canvas: let the eye drift back to saccades. */
  pointerIdle(): void {
    this.lastPointerMs = -1e9;
  }

  stats(): { fps: number; cpuMs: number } {
    const avg = this.frameTimes.length
      ? this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length
      : 0;
    return { fps: avg > 0 ? 1000 / avg : 0, cpuMs: this.lastCpuMs };
  }

  dispose(): void {
    this.stop();
    this.disposed = true;
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.clearTimeout(this.resizeTimer);
    this.renderer.dispose();
  }

  // --- frame ---------------------------------------------------------------

  private auraTintForDot(dotIdx: number): number[] {
    const modeMap = [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 8, 9];
    return themeForEyeMode(modeMap[dotIdx]).auraTint;
  }

  private interactiveBlinkEnv(age: number): number {
    if (age < 0 || age > 0.21) return 0.0;
    if (age < 0.055) return easeInQuad(age / 0.055);
    if (age <= 0.08) return 1.0;
    return 1.0 - easeOutCubic((age - 0.08) / 0.13);
  }

  private tick = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);
    if (!this.lastRafMs) this.lastRafMs = nowMs;
    const rawDt = Math.max(0.0, (nowMs - this.lastRafMs) / 1000);
    const dt = Math.min(0.05, rawDt) * this.motionScale;
    this.lastRafMs = nowMs;
    this.liveTime += dt;

    let fxBlink = 0.0;
    if (this.fxBlinkAge >= 0.0) {
      this.fxBlinkAge += rawDt * this.motionScale;
      if (this.pendingSwap && this.fxBlinkAge >= 0.058) {
        this.applyEyeSwap(this.pendingSwap.dot, this.pendingSwap.pause);
        this.pendingSwap = null;
      }
      fxBlink = this.interactiveBlinkEnv(this.fxBlinkAge);
      if (this.fxBlinkAge > 0.22) this.fxBlinkAge = -1.0;
    }

    let fxGlitch = 0.0;
    if (this.fxGlitchAge >= 0.0) {
      this.fxGlitchAge += rawDt;
      if (this.fxGlitchAge < 0.3) {
        fxGlitch = this.fxGlitchAmp * Math.pow(1.0 - this.fxGlitchAge / 0.3, 1.6);
      } else {
        this.fxGlitchAge = -1.0;
      }
    }

    if (this.fxShock) {
      this.fxShock.age += rawDt;
      if (this.fxShock.age >= 0.75) this.fxShock = null;
    }

    let state: RenderState;
    if (this.isAuto) {
      const prevT = this.autoT;
      this.autoT = (this.autoT + dt) % LOOP_DUR;
      const theta = getTheta(this.autoT);
      let dTheta = theta - this.lastAutoTheta;
      if (this.autoT < prevT) dTheta += THETA_TABLE[INT_N];
      this.lastAutoTheta = theta;
      this.rotAngle += dTheta * this.spin;
      state = computeState(this.autoT);
    } else {
      this.holdElapsed += dt;
      let holdSpeed = this.holdDot === 6 ? 110.0 : this.holdDot === 8 ? 95.0 : 140.0;
      if ((this.holdDot === 1 || this.holdDot === 2 || this.holdDot === 3) && this.holdElapsed < 0.75) {
        holdSpeed = mix(540.0, 155.0, easeInOutCubic(this.holdElapsed / 0.75));
      }
      this.holdRot += holdSpeed * DEG * dt * this.spin;
      state = computeHoldState(this.holdDot, this.holdElapsed, this.holdRot, this.liveTime);
      this.rotAngle = this.holdRot;
    }
    state.rot = this.rotAngle;

    const damp = 1.0 - Math.exp(-dt * 12.0);
    this.pointerYaw += (this.pointerTargetYaw - this.pointerYaw) * damp;
    this.pointerPitch += (this.pointerTargetPitch - this.pointerPitch) * damp;
    this.pointerSquint += (this.pointerTargetSquint - this.pointerSquint) * (1.0 - Math.exp(-dt * 10.0));

    const pointerIdle = (nowMs - this.lastPointerMs) / 1000.0;
    const pointerActive = this.isPointerDown || pointerIdle < 2.0;
    const targetBlend = pointerActive ? 1.0 : 0.0;
    this.pointerBlend +=
      (targetBlend - this.pointerBlend) * (1.0 - Math.exp(-dt * (pointerActive ? 12.0 : 3.5)));

    state.yaw = mix(state.yaw, this.pointerYaw, this.pointerBlend);
    state.pitch = mix(state.pitch, this.pointerPitch, this.pointerBlend);
    state.squint = Math.max(state.squint, this.pointerSquint * this.pointerBlend);
    state.blink = Math.max(state.blink, fxBlink);
    state.glitch = Math.max(state.glitch, fxGlitch);

    if (this.fxShock) {
      state.activeShocks[1] = { age: this.fxShock.age, str: 1.0, tint: this.fxShock.tint };
    }

    this.draw(state, false);

    this.frameTimes.push(rawDt * 1000);
    if (this.frameTimes.length > FPS_WINDOW) this.frameTimes.shift();
  };

  private applyEyeSwap(dotIdx: number, pauseOnEye: boolean): void {
    const seg = EYES[dotIdx];
    this.fxShock = { age: 0.0, tint: this.auraTintForDot(dotIdx) };
    if (pauseOnEye) {
      this.isAuto = false;
      this.holdDot = dotIdx;
      this.holdElapsed = 0.0;
      this.holdRot = getTheta(seg.t0 + 0.16) * this.spin;
      this.lastAutoTheta = getTheta(seg.t0 + 0.16);
    } else {
      this.isAuto = true;
      this.autoT = seg.t0 + 0.16;
      this.lastAutoTheta = getTheta(this.autoT);
    }
  }

  private draw(state: RenderState, flush: boolean): void {
    this.draws++;
    const start = performance.now();
    this.renderer.render(state, this.cleanMode);
    if (flush) this.renderer.flush();
    this.lastCpuMs = performance.now() - start;
    this.opts.onFrame?.(state);
  }
}
