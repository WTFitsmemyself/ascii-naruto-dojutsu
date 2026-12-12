/** Procedural WebAudio SFX. No samples, no network, off by default. */

type AudioContextCtor = typeof AudioContext;

export interface Sfx {
  enabled: boolean;
  setEnabled(on: boolean): void;
  play(kind: 'evolve' | 'glitch', dotIdx: number): void;
}

export function createSfx(): Sfx {
  let soundOn = false;
  let ctx: AudioContext | null = null;

  const ensure = (): AudioContext | null => {
    if (!ctx) {
      const AC: AudioContextCtor | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };

  function play(kind: 'evolve' | 'glitch', dotIdx: number): void {
    if (!soundOn) return;
    const audio = ensure();
    if (!audio) return;
    const now = audio.currentTime;

    if (kind === 'evolve') {
      const osc = audio.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(55, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(37, now + 0.45);
      const subGain = audio.createGain();
      subGain.gain.setValueAtTime(0.001, now + 0.05);
      subGain.gain.linearRampToValueAtTime(0.18, now + 0.08);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.connect(subGain).connect(audio.destination);
      osc.start(now + 0.05);
      osc.stop(now + 0.48);

      const chimeFreq = dotIdx === 8 ? 1046.5 : dotIdx >= 12 ? 659.25 : 880.0;
      const chime = audio.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(chimeFreq, now + 0.06);
      const chimeGain = audio.createGain();
      chimeGain.gain.setValueAtTime(0.001, now + 0.06);
      chimeGain.gain.linearRampToValueAtTime(0.055, now + 0.085);
      chimeGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.56);
      chime.connect(chimeGain).connect(audio.destination);
      chime.start(now + 0.06);
      chime.stop(now + 0.58);
    } else {
      const osc = audio.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
      const lowpass = audio.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(920, now);
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(lowpass).connect(gain).connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  }

  return {
    get enabled() {
      return soundOn;
    },
    setEnabled(on: boolean) {
      soundOn = on;
      if (on) ensure();
    },
    play,
  };
}

/** Resolve once fonts are ready (or after `ms`, whichever comes first). */
export function fontsReady(ms: number): Promise<void> {
  return Promise.race([
    document.fonts ? document.fonts.ready.then(() => undefined) : Promise.resolve(),
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
  ]);
}
