import { getIsMuted } from './audio';

let templeCtx: AudioContext | null = null;
let musicInterval: number | null = null;
let drumStep = 0;

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined' || getIsMuted()) return null;
  if (!templeCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      templeCtx = new AudioContextClass();
    }
  }
  if (templeCtx && templeCtx.state === 'suspended') {
    templeCtx.resume().catch(() => {});
  }
  return templeCtx;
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
 * Iconic Temple Run opening sound: deep temple stone gong + demon monkey shriek pack + tribal drums.
 */
export function playTempleOpeningTheme() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // 1. Resonant Ancient Stone Temple Gong
  [110, 165, 224].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = i === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 1.1);
    gain.gain.setValueAtTime(i === 0 ? 0.2 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.2);
  });

  // 2. Demon Monkey Screech & Growl (pack burst)
  [0.24, 0.48].forEach((offset, idx) => {
    const t = now + offset;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(idx === 0 ? 740 : 880, t);
    osc.frequency.linearRampToValueAtTime(1180, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(310, t + 0.34);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(42, t);
    lfoGain.gain.setValueAtTime(65, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1050, t);
    bp.Q.setValueAtTime(1.5, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.36);
    lfo.stop(t + 0.36);
  });

  // 3. Three Heavy Tribal Taiko Beats leading into sprint
  [0.72, 0.96, 1.18].forEach((offset, idx) => {
    const t = now + offset;
    const tom = ctx.createOscillator();
    const tg = ctx.createGain();
    tom.type = 'sine';
    tom.frequency.setValueAtTime(145 - idx * 12, t);
    tom.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    tg.gain.setValueAtTime(0.22, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    tom.connect(tg);
    tg.connect(ctx.destination);
    tom.start(t);
    tom.stop(t + 0.19);
  });
}

/**
 * Crisp metallic Temple coin pickup clink that rises gently in pitch along coin lines.
 */
export function playTempleCoin(combo = 0) {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const step = Math.min(12, combo) * 48;
  const freq = 1396.91 + step;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, now);
  osc1.frequency.setValueAtTime(freq * 1.25, now + 0.035);

  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.1, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(ctx.destination);
  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + 0.13);
  osc2.stop(now + 0.13);
}

/**
 * Sharp pivot footstep + air swipe for 90-degree turns & lane weaves.
 */
export function playTempleTurn() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.08);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(920, now);
  bp.frequency.exponentialRampToValueAtTime(1600, now + 0.06);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.13, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

  noise.connect(bp);
  bp.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
}

/**
 * Athletic leap whoosh.
 */
export function playTempleJump() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.14);

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.09);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(1400, now);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.06, now);
  ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  noise.connect(hp);
  hp.connect(ng);
  ng.connect(ctx.destination);
  noise.start(now);
}

/**
 * Low gravel & stone skid for Temple Run baseball slide under tree arches.
 */
export function playTempleSlide() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.24);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1150, now);
  bp.frequency.exponentialRampToValueAtTime(340, now + 0.22);
  bp.Q.setValueAtTime(1.1, now);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
  noise.connect(bp);
  bp.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
}

/**
 * Winged Resurrection / Shield Angelic Power-Up Chime.
 */
export function playTemplePowerUp() {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  [440, 554.37, 659.25, 880, 1108.73].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = now + i * 0.045;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.23);
  });
}

/**
 * Monkey roar + stone impact on stumble / shield save or fatal fall/crash.
 */
export function playTempleCrash(fatal = true) {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Stone/Water splash crash
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.34);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(fatal ? 640 : 950, now);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.25, now);
  ng.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  noise.connect(lp);
  lp.connect(ng);
  ng.connect(ctx.destination);
  noise.start(now);

  // Demon Monkey Roar
  const osc = ctx.createOscillator();
  const bp = ctx.createBiquadFilter();
  const og = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(fatal ? 520 : 680, now + 0.06);
  osc.frequency.exponentialRampToValueAtTime(160, now + 0.42);
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(750, now + 0.06);
  og.gain.setValueAtTime(0.16, now + 0.06);
  og.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
  osc.connect(bp);
  bp.connect(og);
  og.connect(ctx.destination);
  osc.start(now + 0.06);
  osc.stop(now + 0.45);
}

/**
 * Driving tribal taiko & jungle percussion chase groove (~138 BPM).
 */
export function startTempleLoop() {
  stopTempleLoop();
  if (typeof window === 'undefined') return;
  drumStep = 0;

  const congaPitches = [196, 0, 220, 261.63, 196, 0, 293.66, 220];

  musicInterval = window.setInterval(() => {
    if (getIsMuted()) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const step = drumStep % 8;
    drumStep += 1;
    const now = ctx.currentTime;

    // Deep Taiko Heartbeat on 0, 3, 4
    if (step === 0 || step === 3 || step === 4) {
      const tom = ctx.createOscillator();
      const gain = ctx.createGain();
      tom.type = 'sine';
      tom.frequency.setValueAtTime(step === 0 ? 118 : 96, now);
      tom.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      gain.gain.setValueAtTime(step === 0 ? 0.15 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      tom.connect(gain);
      gain.connect(ctx.destination);
      tom.start(now);
      tom.stop(now + 0.13);
    }

    // Wooden Clave / Conga syncopation
    const cFreq = congaPitches[step];
    if (cFreq > 0) {
      const conga = ctx.createOscillator();
      const cg = ctx.createGain();
      conga.type = 'triangle';
      conga.frequency.setValueAtTime(cFreq, now);
      conga.frequency.exponentialRampToValueAtTime(cFreq * 0.72, now + 0.065);
      cg.gain.setValueAtTime(0.055, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      conga.connect(cg);
      cg.connect(ctx.destination);
      conga.start(now);
      conga.stop(now + 0.08);
    }

    // Jungle Bamboo Shaker every off-beat
    if (step % 2 === 1) {
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.03);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200, now);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.028, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      noise.connect(hp);
      hp.connect(sg);
      sg.connect(ctx.destination);
      noise.start(now);
    }
  }, 112);
}

export function stopTempleLoop() {
  if (musicInterval !== null) {
    window.clearInterval(musicInterval);
    musicInterval = null;
  }
}
