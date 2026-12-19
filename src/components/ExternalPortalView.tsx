import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Gamepad2,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { MiniGame } from '../types';
import { GameCard } from './GameCard';
import { playClickSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface ExternalPortalViewProps {
  portalUrl: string;
  hiddenGames: MiniGame[];
  onPlayGame: (game: MiniGame) => void;
  onBackHome: () => void;
}

function sanitizePortalUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return 'https://11xbdt.live/';
}

export const ExternalPortalView: React.FC<ExternalPortalViewProps> = ({
  portalUrl,
  hiddenGames,
  onPlayGame,
  onBackHome,
}) => {
  const { isEn } = useLanguage();
  const safeUrl = sanitizePortalUrl(portalUrl);
  const [viewMode, setViewMode] = useState<'portal' | 'inhouse'>('portal');
  const [iframeKey, setIframeKey] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (viewMode !== 'portal') return;
    setLoading(true);
    const timer = window.setTimeout(() => setLoading(false), 3500);
    return () => window.clearTimeout(timer);
  }, [iframeKey, safeUrl, viewMode]);

  return (
    <section className="w-full flex flex-col">
      {/* Slim Portal Control Bar */}
      <div className="bg-[#111622] border-b border-amber-500/25 px-2.5 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={() => {
              playClickSound();
              onBackHome();
            }}
            className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
            <span>{isEn ? 'Home' : 'হোম'}</span>
          </button>

          <div className="inline-flex rounded-lg bg-[#0A0E17] border border-white/10 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setViewMode('portal');
              }}
              className={`px-2.5 py-1 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                viewMode === 'portal'
                  ? 'bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 font-black'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>{isEn ? 'Live Portal' : 'লাইভ গেম সাইট'}</span>
            </button>

            {hiddenGames.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setViewMode('inhouse');
                }}
                className={`px-2.5 py-1 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  viewMode === 'inhouse'
                    ? 'bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 font-black'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Gamepad2 className="w-3 h-3" />
                <span>
                  {isEn
                    ? `Special (${hiddenGames.length})`
                    : `স্পেশাল (${hiddenGames.length})`}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {viewMode === 'portal' && (
            <>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setIframeKey((k) => k + 1);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-amber-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                title={isEn ? 'Reload' : 'রিলোড'}
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isEn ? 'Reload' : 'রিলোড'}</span>
              </button>

              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 font-bold text-[11px] inline-flex items-center gap-1"
                title={isEn ? 'Open in new tab' : 'নতুন ট্যাবে খুলুন'}
              >
                <ExternalLink className="w-3 h-3" />
                <span>{isEn ? 'New Tab' : 'বাইরে খুলুন'}</span>
              </a>
            </>
          )}
        </div>
      </div>

      {/* Main Content Area: Embedded Portal OR In-House Special Games */}
      {viewMode === 'portal' ? (
        <div className="relative w-full h-[calc(100dvh-170px)] sm:h-[calc(100dvh-174px)] lg:h-[calc(100dvh-114px)] min-h-[480px] bg-[#0A0E17]">
          {loading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0A0E17]/90 gap-2.5 pointer-events-none">
              <RefreshCw className="w-7 h-7 text-amber-400 animate-spin" />
              <div className="text-xs font-bold text-amber-200">
                {isEn ? 'Loading live games portal...' : 'লাইভ গেম সাইট লোড হচ্ছে...'}
              </div>
            </div>
          )}
          <iframe
            key={iframeKey}
            src={safeUrl}
            title="Live Betting & Casino Portal"
            onLoad={() => setLoading(false)}
            allow="autoplay; fullscreen; clipboard-read; clipboard-write"
            className="w-full h-full border-0 bg-white"
          />
        </div>
      ) : (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {hiddenGames.map((game) => (
              <GameCard key={game.id} game={game} onPlay={onPlayGame} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
