/**
 * Animation model: pure functions of time. Nothing here touches WebGL or the DOM,
 * so a frame can be computed (and asserted on) at any timestamp.
 */
import type { EyeSegment, RenderState, Shock } from './types';

/** Seconds for one full 14-eye awakening cycle. */
export const LOOP_DUR = 32.0;
export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const INT_N = 19200;
export const INT_DT = LOOP_DUR / INT_N;
export const THETA_TABLE = new Float64Array(INT_N + 1);

export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const easeInOutCubic = (x: number): number => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeOutCubic = (x: number): number => 1 - Math.pow(1 - clamp01(x), 3);
export const easeInQuad = (x: number): number => {
  const t = clamp01(x);
  return t * t;
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function omegaDegPerSec(t: number): number {
  let w = 135.0;
  if (t >= 3.85 && t < 4.85) {
    const u = t - 3.85;
    w =
      u < 0.45
        ? mix(130.0, 540.0, easeInOutCubic(u / 0.45))
        : mix(540.0, 165.0, easeInOutCubic((u - 0.45) / 0.55));
  } else if (t >= 4.85 && t < 6.15) {
    w = mix(165.0, 140.0, easeInOutCubic((t - 4.85) / 1.3));
  } else if (t >= 6.15 && t < 7.15) {
    const u = t - 6.15;
    w =
      u < 0.45
        ? mix(140.0, 540.0, easeInOutCubic(u / 0.45))
        : mix(540.0, 175.0, easeInOutCubic((u - 0.45) / 0.55));
  } else if (t >= 7.15 && t < 8.55) {
    w = mix(175.0, 150.0, easeInOutCubic((t - 7.15) / 1.4));
  } else if (t >= 8.55 && t < 9.55) {
    const u = t - 8.55;
    w =
      u < 0.38
        ? mix(150.0, 560.0, easeInOutCubic(u / 0.38))
        : mix(560.0, 160.0, easeInOutCubic((u - 0.38) / 0.62));
  } else if (t >= 9.55 && t < 16.45) {
    w = 140.0;
  } else if (t >= 16.45 && t < 18.95) {
    w = 110.0;
  } else if (t >= 21.55 && t < 24.05) {
    w = 95.0;
  } else if (t >= 31.15) {
    w = mix(175.0, 135.0, easeInOutCubic((t - 31.15) / 0.85));
  }
  return w;
}

(() => {
  let acc = 0.0;
  THETA_TABLE[0] = 0.0;
  for (let i = 1; i <= INT_N; i++) {
    const t0 = (i - 1) * INT_DT;
    const t1 = i * INT_DT;
    acc += 0.5 * (omegaDegPerSec(t0) + omegaDegPerSec(t1)) * DEG * INT_DT;
    THETA_TABLE[i] = acc;
  }
  const turns = 4 * Math.round(acc / (4 * TAU));
  const scale = (turns * TAU) / acc;
  for (let i = 0; i <= INT_N; i++) THETA_TABLE[i] *= scale;
})();

export function getTheta(t: number): number {
  const f = (t / LOOP_DUR) * INT_N;
  const i0 = Math.min(INT_N - 1, Math.max(0, Math.floor(f)));
  return mix(THETA_TABLE[i0], THETA_TABLE[i0 + 1], f - i0);
}

export function blinkEnv(t: number, center: number): number {
  if (t < center - 0.095 || t > center + 0.155) return 0.0;
  if (t < center - 0.015) return easeInQuad((t - (center - 0.095)) / 0.08);
  if (t <= center + 0.015) return 1.0;
  return 1.0 - easeOutCubic((t - (center + 0.015)) / 0.14);
}

export function saccadePulse(
  t: number,
  tStart: number,
  tHoldEnd: number,
  tReturnEnd: number,
  targetVal: number
): number {
  if (t <= tStart || t >= tReturnEnd) return 0.0;
  if (t < tStart + 0.24) return targetVal * (1.0 - Math.pow(1.0 - (t - tStart) / 0.24, 3.5));
  if (t <= tHoldEnd) return targetVal;
  return targetVal * (1.0 - easeInOutCubic((t - tHoldEnd) / (tReturnEnd - tHoldEnd)));
}

export const BLINK_CENTERS = [1.55, 11.25, 13.75, 16.45, 18.95, 21.55, 24.05, 26.55, 29.25, 31.15];

export const EYE_SEGMENTS: EyeSegment[] = [
  {
    t0: 0.0,
    t1: 1.55,
    dot: 13,
    idx: '14',
    pill: 'Rinne Sharingan',
    kanji: '輪廻写輪眼',
    clan: 'ŌTSUTSUKI · KAGUYA',
    titleCase: 'Rinne Sharingan',
    sub: 'Kaguya · Infinite Tsukuyomi',
    accent: '#ff243c',
    glow: 'rgba(255,36,60,0.85)',
    wash: 'rgba(255,36,60,0.14)',
  },
  {
    t0: 1.55,
    t1: 3.85,
    dot: 0,
    idx: '01',
    pill: '1-Tomoe',
    kanji: '写輪眼・一巴',
    clan: 'UCHIHA CLAN',
    titleCase: '1-Tomoe Sharingan',
    sub: 'Uchiha · Initial Awakening',
    accent: '#ff243c',
    glow: 'rgba(255,36,60,0.85)',
    wash: 'rgba(255,36,60,0.13)',
  },
  {
    t0: 3.85,
    t1: 6.15,
    dot: 1,
    idx: '02',
    pill: '2-Tomoe',
    kanji: '写輪眼・二巴',
    clan: 'UCHIHA CLAN',
    titleCase: '2-Tomoe Sharingan',
    sub: 'Uchiha · Dual Wheel',
    accent: '#ff243c',
    glow: 'rgba(255,36,60,0.85)',
    wash: 'rgba(255,36,60,0.13)',
  },
  {
    t0: 6.15,
    t1: 8.55,
    dot: 2,
    idx: '03',
    pill: '3-Tomoe',
    kanji: '写輪眼・三巴',
    clan: 'UCHIHA CLAN',
    titleCase: '3-Tomoe Sharingan',
    sub: 'Uchiha · Mature Copy Wheel',
    accent: '#ff243c',
    glow: 'rgba(255,36,60,0.85)',
    wash: 'rgba(255,36,60,0.13)',
  },
  {
    t0: 8.55,
    t1: 11.25,
    dot: 3,
    idx: '04',
    pill: 'Itachi',
    kanji: '万華鏡写輪眼',
    clan: 'UCHIHA CLAN',
    titleCase: 'Mangekyō · Itachi',
    sub: 'Tsukuyomi & Amaterasu',
    accent: '#ff1e38',
    glow: 'rgba(255,30,56,0.9)',
    wash: 'rgba(255,30,56,0.14)',
  },
  {
    t0: 11.25,
    t1: 13.75,
    dot: 4,
    idx: '05',
    pill: 'Kamui',
    kanji: '神威・万華鏡',
    clan: 'UCHIHA · HATAKE',
    titleCase: 'Mangekyō · Obito & Kakashi',
    sub: 'Kamui Space-Time Pinwheel',
    accent: '#ff243c',
    glow: 'rgba(255,36,60,0.85)',
    wash: 'rgba(255,36,60,0.13)',
  },
  {
    t0: 13.75,
    t1: 16.45,
    dot: 5,
    idx: '06',
    pill: 'Sasuke',
    kanji: '永遠の万華鏡',
    clan: 'UCHIHA CLAN',
    titleCase: 'Eternal Mangekyō · Sasuke',
    sub: '6-Point Atomic Star',
    accent: '#ff243c',
    glow: 'rgba(255,36,60,0.9)',
    wash: 'rgba(255,36,60,0.14)',
  },
  {
    t0: 16.45,
    t1: 18.95,
    dot: 6,
    idx: '07',
    pill: 'Madara',
    kanji: '直巴・万華鏡',
    clan: 'UCHIHA CLAN',
    titleCase: 'Eternal Mangekyō · Madara',
    sub: 'Straight Choku-Tomoe',
    accent: '#ff243c',
    glow: 'rgba(255,36,60,0.85)',
    wash: 'rgba(255,36,60,0.13)',
  },
  {
    t0: 18.95,
    t1: 21.55,
    dot: 7,
    idx: '08',
    pill: 'Byakugan',
    kanji: '白眼',
    clan: 'HYŪGA CLAN',
    titleCase: 'Byakugan',
    sub: 'Hyūga · 360° All-Seeing Eye',
    accent: '#d8ccf2',
    glow: 'rgba(216,204,242,0.85)',
    wash: 'rgba(216,204,242,0.12)',
  },
  {
    t0: 21.55,
    t1: 24.05,
    dot: 8,
    idx: '09',
    pill: 'Tenseigan',
    kanji: '転生眼',
    clan: 'ŌTSUTSUKI CLAN',
    titleCase: 'Tenseigan',
    sub: 'Ōtsutsuki · Reincarnation Eye',
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.9)',
    wash: 'rgba(56,189,248,0.14)',
  },
  {
    t0: 24.05,
    t1: 26.55,
    dot: 9,
    idx: '10',
    pill: 'Toad Sage',
    kanji: '仙人モード',
    clan: 'MOUNT MYŌBOKU',
    titleCase: 'Toad Sage Mode',
    sub: 'Naruto · Mount Myōboku',
    accent: '#f59e0b',
    glow: 'rgba(245,158,11,0.9)',
    wash: 'rgba(245,158,11,0.14)',
  },
  {
    t0: 26.55,
    t1: 27.4,
    dot: 10,
    idx: '11',
    pill: 'Kurama',
    kanji: '九喇嘛モード',
    clan: 'UZUMAKI · KURAMA',
    titleCase: 'Kurama Mode',
    sub: 'Naruto · Nine-Tails Beast Slit',
    accent: '#f97316',
    glow: 'rgba(249,115,22,0.9)',
    wash: 'rgba(249,115,22,0.14)',
  },
  {
    t0: 27.4,
    t1: 29.25,
    dot: 11,
    idx: '12',
    pill: 'Six Paths',
    kanji: '六道仙人モード',
    clan: 'SIX PATHS · KURAMA',
    titleCase: 'Six Paths Sage + Kurama',
    sub: 'Naruto · Nine-Tails Cross Eye',
    accent: '#fbbf24',
    glow: 'rgba(251,191,36,0.9)',
    wash: 'rgba(251,191,36,0.14)',
  },
  {
    t0: 29.25,
    t1: 31.15,
    dot: 12,
    idx: '13',
    pill: 'Rinnegan',
    kanji: '輪廻眼',
    clan: 'SIX PATHS',
    titleCase: 'Rinnegan',
    sub: 'Six Paths · Saṃsāra Eye',
    accent: '#c084fc',
    glow: 'rgba(192,132,252,0.9)',
    wash: 'rgba(192,132,252,0.14)',
  },
  {
    t0: 31.15,
    t1: 32.01,
    dot: 13,
    idx: '14',
    pill: 'Rinne Sharingan',
    kanji: '輪廻写輪眼',
    clan: 'ŌTSUTSUKI · KAGUYA',
    titleCase: 'Rinne Sharingan',
    sub: 'Kaguya · Infinite Tsukuyomi',
    accent: '#ff243c',
    glow: 'rgba(255,36,60,0.85)',
    wash: 'rgba(255,36,60,0.14)',
  },
];

/** The 14 selectable eyes, indexed by dot id (0 = 1-Tomoe ... 13 = Rinne Sharingan). */
export const EYES: EyeSegment[] = EYE_SEGMENTS.slice(1);

const THEME_CACHE = new Map<number, { darkTint: number[]; auraTint: number[] }>();

/** Per-eye tints. Cached because this is called on every frame. */
export function themeForEyeMode(eyeMode: number): { darkTint: number[]; auraTint: number[] } {
  const cached = THEME_CACHE.get(eyeMode);
  if (cached) return cached;
  let darkTint: number[] = [0.11, 0.015, 0.025];
  let auraTint: number[] = [1.0, 0.08, 0.14];
  if (eyeMode === 4) {
    darkTint = [0.1, 0.09, 0.14];
    auraTint = [0.75, 0.7, 0.92];
  } else if (eyeMode === 5) {
    darkTint = [0.02, 0.09, 0.14];
    auraTint = [0.2, 0.76, 1.0];
  } else if (eyeMode === 6 || eyeMode === 7) {
    darkTint = [0.13, 0.07, 0.01];
    auraTint = [1.0, 0.6, 0.06];
  } else if (eyeMode === 8) {
    darkTint = [0.08, 0.05, 0.14];
    auraTint = [0.68, 0.45, 0.96];
  }
  const theme = { darkTint, auraTint };
  THEME_CACHE.set(eyeMode, theme);
  return theme;
}

export function glitchBurst(t: number, tPeak: number, decay: number, amp: number): number {
  const t0 = tPeak - 0.05;
  const t1 = tPeak + decay;
  if (t <= t0 || t >= t1) return 0.0;
  const env = t < tPeak ? easeOutCubic((t - t0) / 0.05) : Math.pow(1.0 - (t - tPeak) / decay, 1.6);
  const step60 = Math.floor(t * 60.0);
  const h = Math.abs(Math.sin((step60 + 1.0) * 127.1 + tPeak * 311.7) * 43758.5453) % 1;
  return amp * env * (0.65 + 0.35 * h);
}

export function computeState(rawT: number): RenderState {
  const t = ((rawT % LOOP_DUR) + LOOP_DUR) % LOOP_DUR;

  let blink = 0.0;
  for (const bc of BLINK_CENTERS) blink = Math.max(blink, blinkEnv(t, bc));

  let yaw = 0.0,
    pitch = 0.0;
  yaw += saccadePulse(t, 1.95, 3.05, 3.45, -0.36);
  pitch += saccadePulse(t, 1.95, 3.05, 3.45, 0.04);
  yaw += saccadePulse(t, 6.65, 7.05, 7.35, 0.26);
  pitch += saccadePulse(t, 6.65, 7.05, 7.35, 0.03);
  yaw += saccadePulse(t, 19.35, 20.45, 20.95, -0.26);
  pitch += saccadePulse(t, 24.45, 25.55, 26.0, 0.08);
  pitch += 0.006 * Math.sin((t / LOOP_DUR) * TAU * 8.0);

  const squint = smoothstep(7.35, 7.55, t) * (1.0 - smoothstep(7.95, 8.2, t));

  let eyeMode = 9,
    tomoeCount = 3.0,
    mangekyo = 0.0,
    wake = 0.0;
  let tearProg = 0.0,
    crossExt = 0.0,
    byakuganSpread = 0.0,
    byakuganPulse = 0.0;

  if (t < 1.55) {
    eyeMode = 9;
  } else if (t < 11.25) {
    eyeMode = 0;
    if (t < 3.85) {
      tomoeCount = 1.0;
    } else if (t < 6.15) {
      const u = t - 3.85;
      tomoeCount = 1.0 + easeInOutCubic((u - 0.25) / 0.55);
      wake = Math.sin(Math.PI * clamp01((u - 0.08) / 0.72));
    } else if (t < 8.55) {
      const u = t - 6.15;
      tomoeCount = 2.0 + easeInOutCubic((u - 0.25) / 0.55);
      wake = Math.sin(Math.PI * clamp01((u - 0.08) / 0.72));
    } else {
      tomoeCount = 3.0;
      mangekyo = easeInOutCubic((t - 8.55) / 0.7);
      if (t >= 9.35) tearProg = clamp01((t - 9.35) / 1.85);
    }
  } else if (t < 13.75) {
    eyeMode = 1;
  } else if (t < 16.45) {
    eyeMode = 2;
  } else if (t < 18.95) {
    eyeMode = 3;
  } else if (t < 21.55) {
    eyeMode = 4;
    if (t >= 19.22) byakuganSpread = easeOutCubic((t - 19.22) / 0.68);
    if (t >= 19.9) byakuganPulse = smoothstep(19.9, 20.15, t);
  } else if (t < 24.05) {
    eyeMode = 5;
  } else if (t < 26.55) {
    eyeMode = 6;
  } else if (t < 29.25) {
    eyeMode = 7;
    if (t >= 27.4) crossExt = easeOutCubic((t - 27.4) / 0.42);
  } else if (t < 31.15) {
    eyeMode = 8;
  } else {
    eyeMode = 9;
  }

  const rot = getTheta(t);

  const shockTriggers = [
    { t0: 1.56, tint: [1.0, 0.14, 0.22] },
    { t0: 3.85, tint: [1.0, 0.14, 0.22] },
    { t0: 6.15, tint: [1.0, 0.14, 0.22] },
    { t0: 8.65, tint: [1.0, 0.12, 0.2] },
    { t0: 11.26, tint: [1.0, 0.14, 0.22] },
    { t0: 13.76, tint: [1.0, 0.14, 0.22] },
    { t0: 16.46, tint: [1.0, 0.14, 0.22] },
    { t0: 19.26, tint: [0.86, 0.78, 1.0] },
    { t0: 21.56, tint: [0.22, 0.78, 1.0] },
    { t0: 24.06, tint: [0.98, 0.65, 0.08] },
    { t0: 27.4, tint: [1.0, 0.78, 0.18] },
    { t0: 29.26, tint: [0.74, 0.52, 0.98] },
    { t0: 31.16, tint: [1.0, 0.14, 0.22] },
  ];
  const activeShocks: Shock[] = [];
  for (const s of shockTriggers) {
    const age = t - s.t0;
    if (age >= 0.0 && age < 0.75) activeShocks.push({ age, str: 1.0, tint: s.tint });
  }
  while (activeShocks.length < 2) activeShocks.push({ age: -1.0, str: 0.0, tint: [1, 0.14, 0.22] });

  const { darkTint, auraTint } = themeForEyeMode(eyeMode);
  const bloomPulse = 0.22 + 0.12 * Math.sin((t / LOOP_DUR) * TAU * 8.0) + mangekyo * 0.25;

  let segIdx = 0;
  for (let i = 0; i < EYE_SEGMENTS.length; i++) {
    if (t >= EYE_SEGMENTS[i].t0 && t < EYE_SEGMENTS[i].t1) {
      segIdx = i;
      break;
    }
  }
  const seg = EYE_SEGMENTS[segIdx];
  const prevSeg = EYE_SEGMENTS[(segIdx - 1 + EYE_SEGMENTS.length) % EYE_SEGMENTS.length];
  const nextSeg = EYE_SEGMENTS[(segIdx + 1) % EYE_SEGMENTS.length];

  let dispPrev = prevSeg,
    dispCurr = seg;
  let prevOp = 0.0,
    currOp = 1.0,
    prevY = 0.0,
    currY = 0.0;
  const dtStart = t - seg.t0;
  const dtEnd = seg.t1 - t;
  if (segIdx > 0 && dtStart < 0.11) {
    const e = easeInOutCubic((dtStart + 0.11) / 0.22);
    dispPrev = prevSeg;
    dispCurr = seg;
    prevOp = Math.pow(clamp01(1.0 - e * 1.75), 1.4);
    currOp = Math.pow(clamp01((e - 0.2) / 0.8), 1.4);
    prevY = -48.0 * e;
    currY = 48.0 * (1.0 - e);
  } else if (segIdx < EYE_SEGMENTS.length - 1 && dtEnd < 0.11) {
    const e = easeInOutCubic((0.11 - dtEnd) / 0.22);
    dispPrev = seg;
    dispCurr = nextSeg;
    prevOp = Math.pow(clamp01(1.0 - e * 1.75), 1.4);
    currOp = Math.pow(clamp01((e - 0.2) / 0.8), 1.4);
    prevY = -48.0 * e;
    currY = 48.0 * (1.0 - e);
  }

  const glitch = Math.max(
    glitchBurst(t, 1.56, 0.14, 0.55),
    glitchBurst(t, 4.12, 0.2, 0.72),
    glitchBurst(t, 6.42, 0.2, 0.72),
    glitchBurst(t, 8.62, 0.28, 1.0),
    glitchBurst(t, 11.27, 0.16, 0.78),
    glitchBurst(t, 13.77, 0.16, 0.78),
    glitchBurst(t, 16.47, 0.16, 0.78),
    glitchBurst(t, 19.26, 0.18, 0.68),
    glitchBurst(t, 21.57, 0.15, 0.62),
    glitchBurst(t, 24.07, 0.15, 0.62),
    glitchBurst(t, 26.57, 0.15, 0.62),
    glitchBurst(t, 27.42, 0.22, 0.88),
    glitchBurst(t, 29.27, 0.16, 0.72),
    glitchBurst(t, 31.17, 0.3, 0.95)
  );

  return {
    t,
    blink,
    yaw,
    pitch,
    squint,
    eyeMode,
    tomoeCount,
    rot,
    wake,
    mangekyo,
    tearProg,
    crossExt,
    byakuganSpread,
    byakuganPulse,
    glitch,
    bloomPulse,
    activeShocks,
    darkTint,
    auraTint,
    seg,
    dispPrev,
    dispCurr,
    prevOp,
    currOp,
    prevY,
    currY,
  };
}

// Dedicated state builder for Lock-Single-Eye mode with full signature ability animations
export function computeHoldState(
  dotIdx: number,
  elapsed: number,
  rotAngle: number,
  liveTime: number
): RenderState {
  const seg = EYES[dotIdx];
  let eyeMode = 9,
    tomoeCount = 3.0,
    mangekyo = 0.0,
    wake = 0.0;
  let tearProg = 0.0,
    crossExt = 0.0,
    byakuganSpread = 0.0,
    byakuganPulse = 0.0;

  if (dotIdx === 0) {
    eyeMode = 0;
    tomoeCount = 1.0;
  } else if (dotIdx === 1) {
    eyeMode = 0;
    tomoeCount = 1.0 + easeInOutCubic(clamp01((elapsed - 0.12) / 0.52));
    wake = Math.sin(Math.PI * clamp01(elapsed / 0.72));
  } else if (dotIdx === 2) {
    eyeMode = 0;
    tomoeCount = 2.0 + easeInOutCubic(clamp01((elapsed - 0.12) / 0.52));
    wake = Math.sin(Math.PI * clamp01(elapsed / 0.72));
  } else if (dotIdx === 3) {
    eyeMode = 0;
    tomoeCount = 3.0;
    mangekyo = easeInOutCubic(clamp01(elapsed / 0.65));
    tearProg = clamp01((elapsed - 0.6) / 1.75);
  } else if (dotIdx === 4) {
    eyeMode = 1;
  } else if (dotIdx === 5) {
    eyeMode = 2;
  } else if (dotIdx === 6) {
    eyeMode = 3;
  } else if (dotIdx === 7) {
    eyeMode = 4;
    byakuganSpread = easeOutCubic(clamp01((elapsed - 0.14) / 0.68));
    byakuganPulse = smoothstep(0.82, 1.08, elapsed);
  } else if (dotIdx === 8) {
    eyeMode = 5;
  } else if (dotIdx === 9) {
    eyeMode = 6;
  } else if (dotIdx === 10) {
    eyeMode = 7;
    crossExt = 0.0;
  } else if (dotIdx === 11) {
    eyeMode = 7;
    crossExt = easeOutCubic(clamp01((elapsed - 0.12) / 0.42));
  } else if (dotIdx === 12) {
    eyeMode = 8;
  } else {
    eyeMode = 9;
  }

  const { darkTint, auraTint } = themeForEyeMode(eyeMode);
  const bloomPulse = 0.22 + 0.12 * Math.sin(liveTime * 1.57) + mangekyo * 0.25;

  return {
    t: liveTime,
    blink: 0.0,
    yaw: 0.0,
    pitch: 0.006 * Math.sin(liveTime * 1.57),
    squint: 0.0,
    eyeMode,
    tomoeCount,
    rot: rotAngle,
    wake,
    mangekyo,
    tearProg,
    crossExt,
    byakuganSpread,
    byakuganPulse,
    glitch: 0.0,
    bloomPulse,
    activeShocks: [
      { age: -1.0, str: 0.0, tint: auraTint },
      { age: -1.0, str: 0.0, tint: auraTint },
    ],
    darkTint,
    auraTint,
    seg,
    dispPrev: seg,
    dispCurr: seg,
    prevOp: 0.0,
    currOp: 1.0,
    prevY: 0.0,
    currY: 0.0,
  };
}
