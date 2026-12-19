import React from 'react';
import { Gift, CircleDollarSign, Headphones, BookOpen, Home } from 'lucide-react';
import { ActiveTab } from '../types';
import { playClickSound } from '../utils/audio';
import { DEFAULT_SITE_LOGO_URL } from '../utils/storage';
import { PaymentLogoStrip } from './PaymentLogos';
import { useLanguage } from '../i18n/LanguageContext';

interface FooterProps {
  siteName?: string;
  siteLogoUrl?: string;
  onNavigate: (tab: ActiveTab) => void;
  onOpenSupport: () => void;
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  siteName = '11xbdts',
  siteLogoUrl,
  onNavigate,
  onOpenSupport,
  onOpenDeposit,
  onOpenWithdraw,
}) => {
  const { isEn } = useLanguage();

  return (
    <footer className="mt-2 bg-[#070A10] text-slate-300 border-t border-amber-500/20 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
        <div className="space-y-2">
          <img
            src={siteLogoUrl?.trim() || DEFAULT_SITE_LOGO_URL}
            alt={siteName}
            referrerPolicy="no-referrer"
            className={`h-12 w-36 ${
              siteLogoUrl?.trim() ? 'object-contain object-left' : 'object-cover object-center -ml-1'
            }`}
          />
          <p className="text-slate-400 leading-relaxed">
            {isEn
              ? 'Your trusted casual gaming platform for Ludo King, Carrom Pool, 8 Ball Pool, Candy Crush, Chess & General Knowledge Quizzes.'
              : 'লুডু কিং, ক্যারাম পুল, ৮ বল পুল, ক্যান্ডি ক্রাশ, দাবা ও সাধারণ জ্ঞান কুইজের নির্ভরযোগ্য বাংলা ক্যাজুয়াল গেমিং প্ল্যাটফর্ম।'}
          </p>
        </div>

        <div className="space-y-2">
          <div className="font-black text-amber-300 text-sm">
            {isEn ? 'Quick Links' : 'দ্রুত লিংক'}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onNavigate('home');
              }}
              className="text-left hover:text-amber-300 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Home className="w-3.5 h-3.5 text-amber-400/80" /> {isEn ? 'All Games' : 'সকল গেমস'}
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onNavigate('quiz');
              }}
              className="text-left hover:text-amber-300 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-400/80" /> {isEn ? 'Play Quiz' : 'কুইজ খেলুন'}
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onOpenDeposit();
              }}
              className="text-left hover:text-amber-300 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <CircleDollarSign className="w-3.5 h-3.5 text-amber-400/80" /> {isEn ? 'Deposit' : 'ডিপোজিট'}
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onOpenWithdraw();
              }}
              className="text-left hover:text-amber-300 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <CircleDollarSign className="w-3.5 h-3.5 text-amber-400/80" /> {isEn ? 'Withdraw' : 'উত্তোলন (উইথড্র)'}
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onOpenSupport();
              }}
              className="text-left hover:text-amber-300 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Headphones className="w-3.5 h-3.5 text-amber-400/80" /> {isEn ? '24/7 Support' : '২৪/৭ সাপোর্ট'}
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onNavigate('promotions');
              }}
              className="text-left hover:text-amber-300 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Gift className="w-3.5 h-3.5 text-amber-400/80" /> {isEn ? 'Bonuses & Offers' : 'বোনাস ও অফার'}
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="font-black text-amber-300 text-sm">
            {isEn ? 'Secure Payment Methods' : 'নিরাপদ পেমেন্ট মাধ্যম'}
          </div>
          <div className="flex justify-start">
            <PaymentLogoStrip compact />
          </div>
          <p className="text-[11px] text-slate-500 pt-1">
            © {new Date().getFullYear()} {siteName} · {isEn ? 'All Rights Reserved' : 'সর্বস্বত্ব সংরক্ষিত'}
          </p>
        </div>
      </div>
    </footer>
  );
};
