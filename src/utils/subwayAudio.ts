import { getIsMuted } from './audio';

let subwayCtx: AudioContext | null = null;
let musicInterval: number | null = null;
let musicStep = 0;

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined' || getIsMuted()) return null;
  if (!subwayCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      subwayCtx = new AudioContextClass();
    }
  }
  if (subwayCtx && subwayCtx.state === 'suspended') {
    subwayCtx.resume().catch(() => {});
  }
  return subwayCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Iconic Subway Surfers opening whistle trill + bulldog bark + energetic brass/synth intro riff.
 */
export function playSubwayOpeningTheme() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // 1. Inspector Pea Whistle Trill (dual high-freq oscillators modulated)
  const whistleOsc = ctx.createOscillator();
  const whistleMod = ctx.createOscillator();
  const whistleModGain = ctx.createGain();
  const whistleGain = ctx.createGain();

  whistleOsc.type = 'sine';
  whistleOsc.frequency.setValueAtTime(2550, now);
  whistleOsc.frequency.linearRampToValueAtTime(2720, now + 0.14);
  whistleOsc.frequency.setValueAtTime(2600, now + 0.25);

  whistleMod.type = 'sine';
  whistleMod.frequency.setValueAtTime(34, now);
  whistleModGain.gain.setValueAtTime(145, now);
  whistleMod.connect(whistleModGain);
  whistleModGain.connect(whistleOsc.frequency);

  whistleGain.gain.setValueAtTime(0.001, now);
  whistleGain.gain.linearRampToValueAtTime(0.14, now + 0.03);
  whistleGain.gain.setValueAtTime(0.14, now + 0.28);
  whistleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

  whistleOsc.connect(whistleGain);
  whistleGain.connect(ctx.destination);
  whistleOsc.start(now);
  whistleMod.start(now);
  whistleOsc.stop(now + 0.44);
  whistleMod.stop(now + 0.44);

  // 2. Bulldog Double Bark ("Woof! Woof!") at 0.34s and 0.56s
  [0.34, 0.56].forEach((offset, idx) => {
    const t = now + offset;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(idx === 0 ? 310 : 350, t);
    osc.frequency.exponentialRampToValueAtTime(125, t + 0.13);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(580, t);
    filter.Q.setValueAtTime(1.8, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  });

  // 3. Upbeat Subway Funk-Rock Opening Riff
  const riffNotes: Array<{ f: number; dt: number; dur: number }> = [
    { f: 329.63, dt: 0.52, dur: 0.12 }, // E4
    { f: 392.0, dt: 0.68, dur: 0.12 }, // G4
    { f: 440.0, dt: 0.84, dur: 0.16 }, // A4
    { f: 493.88, dt: 1.04, dur: 0.12 }, // B4
    { f: 523.25, dt: 1.18, dur: 0.14 }, // C5
    { f: 659.25, dt: 1.36, dur: 0.28 }, // E5
  ];

  riffNotes.forEach(({ f, dt, dur }) => {
    const t = now + dt;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, t);

    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(f * 0.5, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1850, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(lp);
    sub.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    sub.start(t);
    osc.stop(t + dur + 0.02);
    sub.stop(t + dur + 0.02);
  });
}

/**
 * Bright ascending coin chime just like picking up gold coins in Subway Surfers.
 */
export function playSubwayCoin(combo = 0) {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const pitchStep = Math.min(10, combo) * 42;
  const baseFreq = 1174.66 + pitchStep; // D6 ascending

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(baseFreq, now);
  osc1.frequency.setValueAtTime(baseFreq * 1.335, now + 0.042);

  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(baseFreq * 2, now);
  osc2.frequency.setValueAtTime(baseFreq * 2.67, now + 0.042);

  gain.gain.setValueAtTime(0.11, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + 0.15);
  osc2.stop(now + 0.15);
}

/**
 * Snappy lateral lane-change whoosh.
 */
export function playSubwaySwipe() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.09);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(750, now);
  filter.frequency.exponentialRampToValueAtTime(2200, now + 0.07);
  filter.Q.setValueAtTime(1.4, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
}

/**
 * Elastic springy jump sound.
 */
export function playSubwayJump() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(270, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + 0.13);

  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.15);
}

/**
 * Fast low roll / tumble swoosh.
 */
export function playSubwayRoll() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(150, now + 0.11);

  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.13);
}

/**
 * Futuristic hoverboard deploy synth chime.
 */
export function playSubwayBoardOn() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  [330, 495, 660, 990].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = now + i * 0.035;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t);

    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  });
}

/**
 * Hoverboard shield shatter impact (saves runner).
 */
export function playSubwayBoardBreak() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.25);
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.setValueAtTime(1600, now);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.24, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  noise.connect(hp);
  hp.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);

  const thud = ctx.createOscillator();
  const tGain = ctx.createGain();
  thud.type = 'triangle';
  thud.frequency.setValueAtTime(180, now);
  thud.frequency.exponentialRampToValueAtTime(52, now + 0.18);
  tGain.gain.setValueAtTime(0.22, now);
  tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
  thud.connect(tGain);
  tGain.connect(ctx.destination);
  thud.start(now);
  thud.stop(now + 0.21);
}

/**
 * Fatal train/barrier crash + inspector whistle catch cue.
 */
export function playSubwayCrash() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.28);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(520, now);
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.26, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
  noise.connect(lp);
  lp.connect(nGain);
  nGain.connect(ctx.destination);
  noise.start(now);

  // Catch whistle
  const w = ctx.createOscillator();
  const wg = ctx.createGain();
  w.type = 'sine';
  w.frequency.setValueAtTime(2400, now + 0.16);
  w.frequency.linearRampToValueAtTime(1950, now + 0.42);
  wg.gain.setValueAtTime(0.001, now + 0.16);
  wg.gain.linearRampToValueAtTime(0.11, now + 0.19);
  wg.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
  w.connect(wg);
  wg.connect(ctx.destination);
  w.start(now + 0.16);
  w.stop(now + 0.45);
}

/**
 * Groovy 136 BPM procedural Subway Surfers chase groove loop during active run.
 */
export function startSubwayLoop() {
  stopSubwayLoop();
  if (typeof window === 'undefined') return;
  musicStep = 0;

  // Classic upbeat E-minor funk-pop bassline & lead pattern (16 steps)
  const bassNotes = [82.41, 0, 82.41, 98.0, 110.0, 0, 98.0, 82.41, 73.42, 0, 73.42, 98.0, 110.0, 123.47, 98.0, 0];
  const leadNotes = [329.63, 0, 392.0, 440.0, 0, 523.25, 493.88, 392.0, 329.63, 0, 293.66, 329.63, 0, 392.0, 440.0, 493.88];

  musicInterval = window.setInterval(() => {
    if (getIsMuted()) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const step = musicStep % 16;
    musicStep += 1;
    const now = ctx.currentTime;

    // Punchy Kick on 0, 4, 8, 12
    if (step % 4 === 0) {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(128, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.085);
      kGain.gain.setValueAtTime(0.14, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      kick.connect(kGain);
      kGain.connect(ctx.destination);
      kick.start(now);
      kick.stop(now + 0.1);
    }

    // Crisp Snare/Clap on 4, 12
    if (step === 4 || step === 12) {
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.06);
      const bp = ctx.createBiquadFilter();
      bp.type = 'highpass';
      bp.frequency.setValueAtTime(1100, now);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.055, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
      noise.connect(bp);
      bp.connect(sGain);
      sGain.connect(ctx.destination);
      noise.start(now);
    }

    // Off-beat Hi-Hat
    if (step % 2 === 1) {
      const hat = ctx.createBufferSource();
      hat.buffer = createNoiseBuffer(ctx, 0.025);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(5200, now);
      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.025, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
      hat.connect(hp);
      hp.connect(hGain);
      hGain.connect(ctx.destination);
      hat.start(now);
    }

    // Groovy Synth Bass
    const bFreq = bassNotes[step];
    if (bFreq > 0) {
      const bass = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const bGain = ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bFreq, now);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(460, now);
      bGain.gain.setValueAtTime(0.075, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      bass.connect(lp);
      lp.connect(bGain);
      bGain.connect(ctx.destination);
      bass.start(now);
      bass.stop(now + 0.12);
    }

    // Bright Pop Synth Lead
    const lFreq = leadNotes[step];
    if (lFreq > 0) {
      const lead = ctx.createOscillator();
      const lGain = ctx.createGain();
      lead.type = 'triangle';
      lead.frequency.setValueAtTime(lFreq, now);
      lGain.gain.setValueAtTime(0.042, now);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      lead.connect(lGain);
      lGain.connect(ctx.destination);
      lead.start(now);
      lead.stop(now + 0.11);
    }
  }, 115); // ~130 BPM 16th-note pulse
}

export function stopSubwayLoop() {
  if (musicInterval !== null) {
    window.clearInterval(musicInterval);
    musicInterval = null;
  }
}
