import { SiteSettings } from '../types';

const CYCLE_STORAGE_PREFIX = '11xbdts_wr_cycle_v1_';

let runtimeEffectiveWinRate: number | null = null;

/**
 * Priority:
 * 1. Per-user customWinRate (0..100) if set by Admin
 * 2. Global siteSettings.globalWinRatePercent (0..100) if globalWinRateEnabled is true
 * 3. null -> keep each game's exact default behavior
 */
export function resolveEffectiveWinRate(
  userCustomWinRate?: number | null,
  siteSettings?: Pick<SiteSettings, 'globalWinRateEnabled' | 'globalWinRatePercent'> | null
): number | null {
  if (typeof userCustomWinRate === 'number' && Number.isFinite(userCustomWinRate)) {
    return Math.min(100, Math.max(0, Math.round(userCustomWinRate)));
  }
  if (
    siteSettings?.globalWinRateEnabled === true &&
    typeof siteSettings.globalWinRatePercent === 'number' &&
    Number.isFinite(siteSettings.globalWinRatePercent)
  ) {
    return Math.min(100, Math.max(0, Math.round(siteSettings.globalWinRatePercent)));
  }
  return null;
}

export function setRuntimeEffectiveWinRate(rate: number | null): void {
  runtimeEffectiveWinRate =
    typeof rate === 'number' && Number.isFinite(rate)
      ? Math.min(100, Math.max(0, Math.round(rate)))
      : null;
}

export function getRuntimeEffectiveWinRate(): number | null {
  return runtimeEffectiveWinRate;
}

function cryptoRandInt(max: number): number {
  if (max <= 1) return 0;
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const limit = Math.floor(0x100000000 / max) * max;
      const buf = new Uint32Array(1);
      let val = 0;
      do {
        window.crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return val % max;
    }
  } catch {
    // fallback below
  }
  return Math.floor(Math.random() * max);
}

/**
 * Draws a smoothed boolean outcome matching the given percentage (0..100)
 * using a shuffled 20-slot bag so win rates stay balanced without unnatural streaks.
 */
export function drawWinOutcomeByRate(
  ratePercent: number | null,
  cycleKey: string,
  defaultProb = 0.25
): boolean {
  const effectivePct =
    ratePercent !== null && Number.isFinite(ratePercent)
      ? Math.min(100, Math.max(0, Math.round(ratePercent)))
      : Math.round(defaultProb * 100);

  if (effectivePct <= 0) return false;
  if (effectivePct >= 100) return true;

  const storageKey = `${CYCLE_STORAGE_PREFIX}${cycleKey}_${effectivePct}`;
  try {
    const raw = window.localStorage.getItem(storageKey);
    let bag: boolean[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(bag) || bag.length === 0) {
      const totalSlots = 20;
      const winSlots = Math.round((effectivePct / 100) * totalSlots);
      bag = Array.from({ length: totalSlots }, (_, idx) => idx < winSlots);
      // Fisher-Yates shuffle
      for (let i = bag.length - 1; i > 0; i--) {
        const j = cryptoRandInt(i + 1);
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
    }
    const next = Boolean(bag.shift());
    window.localStorage.setItem(storageKey, JSON.stringify(bag));
    return next;
  } catch {
    return cryptoRandInt(100) < effectivePct;
  }
}

/**
 * Probabilistic single roll honoring the active admin override if present.
 * Returns null when no override is active (caller uses default game logic).
 */
export function rollAdminOutcomeIfActive(): boolean | null {
  const rate = runtimeEffectiveWinRate;
  if (rate === null) return null;
  if (rate <= 0) return false;
  if (rate >= 100) return true;
  return cryptoRandInt(100) < rate;
}
