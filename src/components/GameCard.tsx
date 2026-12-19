import React from 'react';
import { Play } from 'lucide-react';
import { MiniGame } from '../types';
import { playClickSound } from '../utils/audio';
import { useLanguage, getLocalizedGame } from '../i18n/LanguageContext';

interface GameCardProps {
  game: MiniGame;
  onPlay: (game: MiniGame) => void;
}

export const GameCard: React.FC<GameCardProps> = ({ game, onPlay }) => {
  const { lang, isEn } = useLanguage();
  const localized = getLocalizedGame(game, lang);
  const badgeText = localized.badge || (localized.isLiveBetting ? localized.categoryLabel : undefined);

  return (
    <div
      onClick={() => {
        playClickSound();
        onPlay(game);
      }}
      className="group relative bg-[#121826] border border-white/10 rounded-2xl overflow-hidden shadow-md shadow-black/30 hover:shadow-xl hover:shadow-amber-500/10 hover:border-amber-400/55 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col"
    >
      {/* Thumbnail Aspect Ratio ~ 16:10 */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0B0F17]">
        {localized.coverStyle ? (
          <div
            className={`w-full h-full ${localized.coverStyle.gradient} relative flex flex-col items-center justify-center p-3 text-center group-hover:scale-105 transition-transform duration-500`}
          >
            <div className="relative z-10 flex flex-col items-center gap-1.5 mt-2">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/20 backdrop-blur-xs border border-white/30 flex items-center justify-center text-2xl sm:text-3xl shadow-md">
                {localized.coverStyle.emblem}
              </div>
              <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-white/95 bg-black/35 px-2.5 py-0.5 rounded-md border border-white/15">
                {localized.coverStyle.subtitle}
              </span>
            </div>
          </div>
        ) : (
          <img
            src={localized.image}
            alt={localized.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            referrerPolicy="no-referrer"
          />
        )}

        {/* Top-left badge */}
        {badgeText && (
          <div className="absolute top-2 left-2 bg-[#0B0F17]/90 backdrop-blur-xs text-amber-300 text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-md shadow-xs border border-amber-400/30 z-10">
            {badgeText}
          </div>
        )}

        {/* Multiplier Tag */}
        <div className="absolute top-2 right-2 bg-gradient-to-r from-[#B91C1C] to-[#D97706] text-white text-[10px] sm:text-[11px] font-black px-2 py-0.5 rounded-md shadow-sm font-mono z-10 border border-amber-300/25">
          {localized.multiplier}x {isEn ? 'Prize' : 'পুরস্কার'}
        </div>
      </div>

      {/* Card Content */}
      <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-1">
          <h3 className="text-xs sm:text-sm font-bold text-slate-100 leading-snug line-clamp-1 group-hover:text-amber-300 transition-colors">
            {localized.title}
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed line-clamp-2">
            {localized.description}
          </p>
        </div>

        {/* Bottom Action Row */}
        <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-400 font-medium">
            {isEn ? 'Entry:' : 'এন্ট্রি:'}{' '}
            <span className="font-bold text-amber-300 tabular-nums">৳{localized.minEntryFee}+</span>
          </div>

          <button
            type="button"
            className="bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] group-hover:brightness-110 text-slate-950 font-black text-xs px-3.5 py-1.5 rounded-lg shadow-sm transition-all flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>{isEn ? 'Play' : 'খেলুন'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
