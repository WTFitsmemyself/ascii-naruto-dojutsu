/** Shared types for the renderer, the animation model and the two app entry points. */

export interface EyeSegment {
  t0: number;
  t1: number;
  dot: number;
  idx: string;
  pill: string;
  kanji: string;
  clan: string;
  titleCase: string;
  sub: string;
  accent: string;
  glow: string;
  wash: string;
}

export interface Shock {
  age: number;
  str: number;
  tint: number[];
}

/** Everything one frame needs. Produced by sim.ts, consumed by the renderer. */
export interface RenderState {
  t: number;
  blink: number;
  yaw: number;
  pitch: number;
  squint: number;
  eyeMode: number;
  tomoeCount: number;
  rot: number;
  wake: number;
  mangekyo: number;
  tearProg: number;
  crossExt: number;
  byakuganSpread: number;
  byakuganPulse: number;
  glitch: number;
  bloomPulse: number;
  activeShocks: Shock[];
  darkTint: number[];
  auraTint: number[];
  seg: EyeSegment;
  dispPrev: EyeSegment;
  dispCurr: EyeSegment;
  prevOp: number;
  currOp: number;
  prevY: number;
  currY: number;
}

export type QualityName = 'performance' | 'balanced' | 'ultra';

export interface QualityProfile {
  name: QualityName;
  /** Multiplier on the internal render resolution. */
  renderScale: number;
  /** Separable blur iterations for the bloom pass. */
  bloomIterations: number;
}

export const QUALITY_PROFILES: Record<QualityName, QualityProfile> = {
  performance: { name: 'performance', renderScale: 0.7, bloomIterations: 1 },
  balanced: { name: 'balanced', renderScale: 1.0, bloomIterations: 2 },
  ultra: { name: 'ultra', renderScale: 1.25, bloomIterations: 2 },
};

/** A fixed internal resolution for deterministic captures (?headless=1). */
export interface ResolutionLock {
  width: number;
  height: number;
  cols: number;
  rows: number;
}

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  /** Clean mode = no HUD framing; the wallpaper runs with this on. */
  cleanMode: boolean;
  headlessLock?: ResolutionLock | null;
  quality?: QualityName;
  reduceMotion?: boolean;
  /** Rotation multiplier (Lively "spin speed" slider). */
  spin?: number;
  /** Start locked on one eye instead of cycling. */
  startEye?: number | null;
  /** Called once per rendered frame, after the draw calls. */
  onFrame?: (state: RenderState) => void;
  /** Called when the context is lost or restored, for UI messaging. */
  onContextChange?: (status: 'lost' | 'restored') => void;
}

export interface FrameStats {
  fps: number;
  cpuMs: number;
  gpuMs: number | null;
  width: number;
  height: number;
  quality: QualityName;
}
