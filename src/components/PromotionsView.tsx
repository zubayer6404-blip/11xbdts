import React from 'react';
import { ArrowLeft, Gift, Sparkles, Trophy, Percent } from 'lucide-react';
import { playClickSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface PromotionsViewProps {
  onOpenDeposit: () => void;
  onOpenAuth: () => void;
  isLoggedIn: boolean;
  onBackHome: () => void;
}

export const PromotionsView: React.FC<PromotionsViewProps> = ({
  onOpenDeposit,
  onOpenAuth,
  isLoggedIn,
  onBackHome,
}) => {
  const { isEn } = useLanguage();

  const offers = [
    {
      title: isEn ? '100% First Deposit Welcome Bonus' : '১০০% প্রথম ডিপোজিট ওয়েলকাম বোনাস',
      desc: isEn
        ? 'Get up to ৳5,000 double bonus balance on your very first wallet top-up!'
        : 'প্রথমবার ওয়ালেট টপ-আপ করলেই পাচ্ছেন ৳৫,০০০ পর্যন্ত ডাবল বোনাস ব্যালেন্স!',
      tag: isEn ? 'Welcome Offer' : 'ওয়েলকাম অফার',
      icon: Gift,
    },
    {
      title: isEn ? 'Weekly 10% Cashback Bonus' : 'সাপ্তাহিক ১০% ক্যাশব্যাক বোনাস',
      desc: isEn
        ? 'Enjoy up to 10% automatic weekly cashback across casual games & quizzes.'
        : 'প্রতি সপ্তাহে ক্যাজুয়াল গেমস ও কুইজে অংশ নিলে ১০% পর্যন্ত অটো ক্যাশব্যাক।',
      tag: isEn ? 'Weekly' : 'সাপ্তাহিক',
      icon: Percent,
    },
    {
      title: isEn ? 'Ludo, Carrom & Quiz Mega Tournament' : 'লুডু, ক্যারাম ও কুইজ মেগা টুর্নামেন্ট',
      desc: isEn
        ? 'Exciting weekly prize pools for the top 10 players on the leaderboard!'
        : 'লিডারবোর্ডের শীর্ষ ১০ প্লেয়ারের জন্য প্রতি সপ্তাহে আকর্ষণীয় প্রাইজপুল!',
      tag: isEn ? 'Tournament' : 'টুর্নামেন্ট',
      icon: Trophy,
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3 bg-[#121826] border border-white/10 rounded-2xl p-4 shadow-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              playClickSound();
              onBackHome();
            }}
            className="px-3 py-2 rounded-xl bg-white/8 hover:bg-white/14 text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-amber-400" />
            <span>{isEn ? 'Home' : 'হোম'}</span>
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <span>{isEn ? 'Bonuses & Special Offers' : 'বোনাস ও স্পেশাল অফার'}</span>
            </h1>
            <p className="text-xs text-slate-400">
              {isEn
                ? 'Exciting deposit & cashback bonuses for all players'
                : 'সকল খেলোয়াড়ের জন্য আকর্ষণীয় ডিপোজিট ও ক্যাশব্যাক বোনাস'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {offers.map((offer, idx) => {
          const Icon = offer.icon;
          return (
            <div
              key={idx}
              className="bg-[#121826] border border-white/10 hover:border-amber-400/40 transition-colors rounded-2xl p-5 shadow-md flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-400/25 px-2.5 py-0.5 rounded-md">
                    {offer.tag}
                  </span>
                </div>
                <h3 className="text-base font-black text-white">{offer.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{offer.desc}</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  if (isLoggedIn) {
                    onOpenDeposit();
                  } else {
                    onOpenAuth();
                  }
                }}
                className="w-full py-2.5 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black rounded-xl text-xs cursor-pointer shadow-sm"
              >
                {isLoggedIn
                  ? isEn
                    ? 'Deposit Now'
                    : 'এখনই ডিপোজিট করুন'
                  : isEn
                    ? 'Login to Claim'
                    : 'লগইন করে অফার নিন'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
