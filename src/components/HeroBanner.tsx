import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { playClickSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';
import heroBannerImg from '../assets/images/halal_play_hero_banner_1794072345567.jpg';

interface HeroBannerProps {
  onOpenRegister: () => void;
  isLoggedIn: boolean;
  heroBannerUrl?: string;
  siteName?: string;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  onOpenRegister,
  isLoggedIn,
  heroBannerUrl,
  siteName = '11xbdts',
}) => {
  const { isEn } = useLanguage();
  const displayName = siteName.trim() || '11xbdts';
  const bannerSrc = heroBannerUrl?.trim() || heroBannerImg;

  return (
    <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-amber-500/30 bg-[#111624] shadow-xl shadow-black/40 min-h-[185px] sm:min-h-[230px] md:min-h-[260px] flex items-center">
      <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none">
        <img
          src={bannerSrc}
          alt={isEn ? `${displayName} Gaming Banner` : `${displayName} গেমিং ব্যানার`}
          className="w-full h-full object-cover object-right sm:object-center opacity-35 sm:opacity-45 transition-all duration-300"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#090D16]/95 via-[#1B1018]/85 to-[#7C2D12]/35" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent" />
      </div>

      <div className="relative z-10 w-full p-5 sm:p-8 md:p-10 flex flex-col justify-center max-w-2xl">
        <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-black text-white tracking-wide leading-tight drop-shadow-sm">
          <span className="bg-gradient-to-r from-[#FDE68A] via-[#F59E0B] to-[#FBBF24] bg-clip-text text-transparent">
            {displayName}
          </span>{' '}
          {isEn ? 'Gaming & Quiz Hub' : 'গেমিং ও কুইজ হাব'}
        </h1>

        <p className="text-sm sm:text-lg md:text-xl font-bold text-slate-200 mt-2 sm:mt-3 leading-snug max-w-xl">
          {isEn
            ? 'Play skill-based mobile games and general knowledge quizzes to win double cash rewards every round'
            : 'দক্ষতাভিত্তিক মোবাইল গেম ও সাধারণ জ্ঞান কুইজ খেলে প্রতি রাউন্ডে জিতে নিন দ্বিগুন নগদ টাকা'}
        </p>

        {!isLoggedIn ? (
          <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onOpenRegister();
              }}
              className="px-6 sm:px-7 py-3 sm:py-3.5 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black text-sm sm:text-base rounded-xl shadow-lg shadow-amber-500/25 active:scale-95 transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <span>{isEn ? 'Register Now' : 'রেজিস্টার করুন'}</span>
              <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-slate-950" />
            </button>
          </div>
        ) : (
          <div className="mt-3.5 sm:mt-4">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-500/15 backdrop-blur-xs border border-amber-400/35 text-amber-100 text-xs sm:text-sm font-bold">
              <CheckCircle2 className="w-4 h-4 text-amber-400" />
              {isEn ? 'Your gaming session is active' : 'আপনার গেমিং সেশন সক্রিয় রয়েছে'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
