/**
 * Runtime configuration from the URL. Both entry points read the same object so
 * `?eye=`, `?clean=` and `?quality=` mean the same thing everywhere.
 */
import { clamp } from './sim';
import type { QualityName, ResolutionLock } from './types';

/** `?eye=` slugs. Numeric indices 0-13 also work. */
export const EYE_SLUGS: Record<string, number> = {
  '0': 0,
  '1-tomoe': 0,
  tomoe1: 0,
  '1tomoe': 0,
  '1-tomoe sharingan': 0,
  '1': 1,
  '2-tomoe': 1,
  tomoe2: 1,
  '2tomoe': 1,
  '2-tomoe sharingan': 1,
  '2': 2,
  '3-tomoe': 2,
  tomoe3: 2,
  '3tomoe': 2,
  '3-tomoe sharingan': 2,
  '3': 3,
  itachi: 3,
  'mangekyo · itachi': 3,
  '4': 4,
  kamui: 4,
  obito: 4,
  kakashi: 4,
  'mangekyo · obito & kakashi': 4,
  '5': 5,
  sasuke: 5,
  'eternal mangekyo · sasuke': 5,
  '6': 6,
  madara: 6,
  'eternal mangekyo · madara': 6,
  '7': 7,
  byakugan: 7,
  '8': 8,
  tenseigan: 8,
  '9': 9,
  sage: 9,
  toad: 9,
  'toad-sage': 9,
  'toad sage mode': 9,
  '10': 10,
  kurama: 10,
  'kurama mode': 10,
  '11': 11,
  sixpaths: 11,
  'six-paths': 11,
  'six paths sage + kurama': 11,
  '12': 12,
  rinnegan: 12,
  '13': 13,
  rinnesharingan: 13,
  'rinne-sharingan': 13,
  kaguya: 13,
  'rinne sharingan': 13,
};

export function resolveEyeParam(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return -1;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw >= 0 && raw < 14 ? Math.floor(raw) : -1;
  }
  const key = String(raw).trim().toLowerCase();
  return key in EYE_SLUGS ? EYE_SLUGS[key] : -1;
}

export interface AppConfig {
  headless: boolean;
  wallpaperEnv: boolean;
  cleanMode: boolean;
  /** -1 when `?eye=` was not supplied. */
  eye: number;
  forceCycle: boolean;
  clickEvolves: boolean;
  cursorTracking: boolean;
  spin: number;
  quality: QualityName;
  reduceMotion: boolean;
}

/** Fixed internal resolution for deterministic `?headless=1` captures. */
export const HEADLESS_LOCK: ResolutionLock = { width: 1080, height: 1920, cols: 135, rows: 135 };

function readQuality(value: string | null): QualityName {
  return value === 'performance' || value === 'ultra' ? value : 'balanced';
}

export function readConfig(params = new URLSearchParams(window.location.search)): AppConfig {
  const headless = params.get('headless') === '1';
  const wallpaperEnv = Boolean(
    (window as unknown as { __WALLPAPER_MODE__?: boolean }).__WALLPAPER_MODE__ === true ||
    params.get('wallpaper') === '1' ||
    params.get('clean') === '1' ||
    typeof (window as unknown as { wallpaperRegisterAudioListener?: unknown })
      .wallpaperRegisterAudioListener === 'function' ||
    typeof (window as unknown as { livelyCurrentTrack?: unknown }).livelyCurrentTrack !== 'undefined' ||
    navigator.userAgent.toLowerCase().includes('lively')
  );
  const eye = resolveEyeParam(params.get('eye'));
  return {
    headless,
    wallpaperEnv,
    cleanMode: wallpaperEnv && !headless,
    eye,
    forceCycle: params.get('cycle') === '1',
    clickEvolves: params.get('click') !== '0',
    cursorTracking: params.get('track') !== '0',
    spin: clamp(Number(params.get('speed')) || 1.0, 0.2, 2.5),
    quality: readQuality(params.get('quality')),
    reduceMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  };
}
