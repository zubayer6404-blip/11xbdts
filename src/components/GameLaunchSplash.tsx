import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { MiniGame } from '../types';
import { getProviderForGame } from './GameProviders';
import { useLanguage, getLocalizedGame } from '../i18n/LanguageContext';
import { playSubwayOpeningTheme } from '../utils/subwayAudio';
import { playTempleOpeningTheme } from '../utils/templeAudio';

interface GameLaunchSplashProps {
  game: MiniGame;
  onComplete: () => void;
  onBack: () => void;
}

const LAUNCH_DURATION_MS = 1850;

export const GameLaunchSplash: React.FC<GameLaunchSplashProps> = ({
  game,
  onComplete,
  onBack,
}) => {
  const { lang, isEn } = useLanguage();
  const [progress, setProgress] = useState<number>(8);
  const provider = getProviderForGame(game.id, game.category);
  const localizedGame = getLocalizedGame(game, lang);
  const isSubway = game.id === 'subway_surfers';
  const isTemple = game.id === 'temple_run';

  useEffect(() => {
    setProgress(8);
    if (isSubway) {
      playSubwayOpeningTheme();
    } else if (isTemple) {
      playTempleOpeningTheme();
    }

    const start = performance.now();
    const duration = isSubway || isTemple ? 2250 : LAUNCH_DURATION_MS;
    let rafId = 0;
    let doneTimer: number | null = null;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - ratio, 2.1);
      const pct = Math.min(100, Math.max(8, Math.round(eased * 100)));
      setProgress(pct);

      if (ratio < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        doneTimer = window.setTimeout(() => {
          onComplete();
        }, 120);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (doneTimer) window.clearTimeout(doneTimer);
    };
  }, [game.id, isSubway, isTemple, onComplete]);

  // Authentic Temple Run Opening Theme Splash
  if (isTemple) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="relative min-h-[520px] sm:min-h-[580px] rounded-3xl overflow-hidden bg-gradient-to-b from-[#0b2926] via-[#133b37] to-[#081a18] border-2 border-amber-500/60 shadow-2xl flex flex-col justify-between p-4 sm:p-6">
          <img
            src="/assets/aistudio/unnamed__11__6d530f50.webp"
            alt="Temple Run"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-70 select-none pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#061816]/75 via-transparent to-[#051110]/90 pointer-events-none"
          />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-2 rounded-xl bg-stone-950/80 hover:bg-stone-900 border border-amber-400/40 text-amber-100 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-md"
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
            </button>

            <div className="px-3 py-1.5 rounded-xl bg-stone-950/85 border border-amber-500/45 flex items-center gap-2 shadow-md">
              {provider.renderLogo('w-5 h-5 shrink-0')}
              <span className="text-[11px] font-black tracking-[0.18em] text-amber-200">IMANGI</span>
            </div>
          </div>

          <div className="relative z-10 flex flex-col items-center my-auto pointer-events-none text-center">
            <div className="px-6 py-3 rounded-2xl bg-stone-950/80 border-2 border-amber-500/65 shadow-2xl">
              <div
                className="text-3xl sm:text-5xl font-black tracking-wider uppercase leading-none"
                style={{
                  color: '#FBBF24',
                  textShadow: '0 3px 0 #78350F, 0 6px 14px rgba(0,0,0,0.9)',
                }}
              >
                TEMPLE RUN
              </div>
              <div className="text-[11px] font-black tracking-[0.26em] text-emerald-300 uppercase mt-1.5">
                STEAL THE CURSED IDOL
              </div>
            </div>
          </div>

          <div className="relative z-10 max-w-md w-full mx-auto space-y-2 pb-1">
            <div className="flex items-center justify-between px-1 text-xs font-black text-amber-100 drop-shadow">
              <span>{isEn ? 'ENTERING ANCIENT TEMPLE...' : 'প্রাচীন মন্দির ও জঙ্গল ট্র্যাক লোড হচ্ছে...'}</span>
              <span className="text-amber-400 tabular-nums">{progress}%</span>
            </div>

            <div className="w-full h-5 rounded-lg bg-stone-950/95 border-2 border-amber-500/80 shadow-xl p-0.5 overflow-hidden">
              <div
                className="h-full rounded bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-300 transition-[width] duration-75 relative overflow-hidden"
                style={{ width: `${progress}%` }}
              >
                <div className="absolute inset-x-0 top-0 h-1.5 bg-white/35" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Authentic Subway Surfers Opening Theme Splash (using user's attached artwork directly)
  if (isSubway) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="relative min-h-[520px] sm:min-h-[580px] rounded-3xl overflow-hidden bg-gradient-to-b from-[#0ea5e9] via-[#38bdf8] to-[#0284c7] border-2 border-amber-300/70 shadow-2xl flex flex-col justify-between p-4 sm:p-6">
          {/* Attached Hero Key Art: Portrait art on small screens, wide key art layered on desktop */}
          <img
            src="/assets/aistudio/unnamed__1__6307acdc.webp"
            alt="Subway Surfers"
            className="sm:hidden absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
          />
          <img
            src="/assets/aistudio/unnamed__7__67f53d5e.webp"
            alt="Subway Surfers"
            className="hidden sm:block absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
          />
          {/* Subtle top & bottom gradient scrims so controls and loading bar pop clearly */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-sky-950/55 via-transparent to-slate-950/85 pointer-events-none"
          />

          {/* Top Bar: Back + SYBO Studios Badge */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-2 rounded-xl bg-slate-950/75 hover:bg-slate-950/90 border border-white/25 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-md"
            >
              <ArrowLeft className="w-4 h-4 text-amber-300" />
              <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
            </button>

            <div className="px-3 py-1.5 rounded-xl bg-slate-950/75 border border-emerald-400/45 flex items-center gap-2 shadow-md">
              {provider.renderLogo('w-5 h-5 shrink-0')}
              <span className="text-[11px] font-black tracking-[0.18em] text-white">SYBO</span>
            </div>
          </div>

          {/* Desktop Stacked Subway Surfers Graffiti Emblem Overlay (already present on unnamed__1__ portrait image) */}
          <div className="hidden sm:flex relative z-10 flex-col items-center mt-2 pointer-events-none">
            <div className="px-6 py-2 rounded-2xl bg-gradient-to-b from-slate-950/70 to-slate-900/50 border border-white/20 shadow-2xl text-center">
              <div
                className="text-3xl md:text-4xl font-black tracking-tight uppercase leading-none"
                style={{
                  color: '#FDE047',
                  textShadow: '0 3px 0 #EA580C, 0 6px 14px rgba(0,0,0,0.75)',
                }}
              >
                SUBWAY SURFERS
              </div>
              <div className="text-[11px] font-black tracking-[0.26em] text-sky-200 uppercase mt-1">
                WORLD TOUR EDITION
              </div>
            </div>
          </div>

          {/* Bottom Authentic Chunky Subway Loading Bar */}
          <div className="relative z-10 max-w-md w-full mx-auto space-y-2 pb-1">
            <div className="flex items-center justify-between px-1 text-xs font-black text-white drop-shadow">
              <span>{isEn ? 'HOP ON THE HOVERBOARD...' : 'ওপেনিং থিম ও ৩ডি ট্র্যাক লোড হচ্ছে...'}</span>
              <span className="text-amber-300 tabular-nums">{progress}%</span>
            </div>

            <div className="w-full h-5 rounded-full bg-slate-950/90 border-[3px] border-white shadow-xl p-0.5 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-500 transition-[width] duration-75 relative overflow-hidden"
                style={{ width: `${progress}%` }}
              >
                <div className="absolute inset-x-0 top-0 h-1.5 bg-white/45 rounded-full" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="relative min-h-[460px] sm:min-h-[520px] rounded-3xl overflow-hidden bg-[#0A0E17] border border-amber-500/30 shadow-2xl flex flex-col justify-between p-5 sm:p-8">
        {/* Subtle Blurred Game Cover Backdrop */}
        <img
          src={game.image}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 blur-md scale-105 pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0A0E17]/85 via-[#0A0E17]/75 to-[#0A0E17]/95 pointer-events-none"
        />

        {/* Top Back Button */}
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-amber-400" />
            <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
          </button>
          <span className="text-xs font-bold text-slate-400">
            {localizedGame.categoryLabel}
          </span>
        </div>

        {/* Center Game Provider Logo & Branding */}
        <div className="relative z-10 flex flex-col items-center text-center my-auto py-8 space-y-5">
          <div className="p-4 sm:p-5 rounded-2xl bg-[#121826]/90 border border-amber-400/25 shadow-2xl shadow-amber-500/15 flex flex-col items-center gap-3 animate-in fade-in zoom-in-95 duration-300">
            {provider.renderLogo('w-16 h-16 sm:w-20 sm:h-20 shrink-0')}
            <div className="text-sm sm:text-base font-black tracking-[0.2em] text-white">
              {provider.name}
            </div>
          </div>

          <div className="space-y-1.5 max-w-md">
            <h1 className="text-xl sm:text-2xl font-black text-amber-300 leading-tight">
              {localizedGame.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              {isEn
                ? `Launching ${provider.name} game environment...`
                : `${provider.name} গেম চালু হচ্ছে...`}
            </p>
          </div>
        </div>

        {/* Bottom Progress Bar */}
        <div className="relative z-10 max-w-md w-full mx-auto space-y-2 pb-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-300">
              {isEn ? 'Loading game assets...' : 'গেম লোড হচ্ছে...'}
            </span>
            <span className="text-amber-300 font-mono tabular-nums font-black">
              {progress}%
            </span>
          </div>
          <svg
            viewBox="0 0 100 3"
            preserveAspectRatio="none"
            className="w-full h-2.5 rounded-full overflow-hidden block"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <defs>
              <linearGradient id="launchBarGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FCD34D" />
                <stop offset="50%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
            </defs>
            <rect x="0" y="0" width="100" height="3" fill="rgba(255,255,255,0.1)" />
            <rect x="0" y="0" width={progress} height="3" fill="url(#launchBarGrad)" />
          </svg>
        </div>
      </div>
    </div>
  );
};
