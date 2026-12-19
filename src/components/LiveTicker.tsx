import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface LiveTickerProps {
  newsEnabled?: boolean;
  announcementText?: string;
}

export const DEFAULT_TRUST_TICKER_BN =
  '✅ ১০০% নিরাপদ ও ভেরিফাইড প্ল্যাটফর্ম | ⚡ মাত্র ৫–১৫ মিনিটে দ্রুত ডিপোজিট ও উইথড্র নিশ্চয়তা | 🛡️ সরাসরি বিকাশ, নগদ, রকেট ও ব্যাংক সাপোর্ট | 💬 ২৪/৭ সরাসরি হোয়াটসঅ্যাপ ও টেলিগ্রাম হেল্পলাইন';

const DEFAULT_TRUST_ITEMS_BN = [
  '✅ ১০০% নিরাপদ ও ভেরিফাইড প্ল্যাটফর্ম — নিশ্চিন্তে গেম ও কুইজ খেলুন',
  '⚡ মাত্র ৫–১৫ মিনিটে দ্রুত ও নিশ্চিত ডিপোজিট এবং উইথড্র সুবিধা',
  '🛡️ প্রবাসী ও দেশীয় সকল সদস্যের তথ্য ও ব্যালেন্স সম্পূর্ণ সুরক্ষিত',
  '💳 সরাসরি বিকাশ, নগদ, রকেট, উপায় ও ব্যাংক পেমেন্ট সাপোর্ট',
  '💬 যেকোনো প্রয়োজনে ২৪/৭ সরাসরি হোয়াটসঅ্যাপ ও টেলিগ্রাম কাস্টমার কেয়ার',
];

const DEFAULT_TRUST_ITEMS_EN = [
  '✅ 100% Verified & Trusted Platform — Safe & Fair Skill Gaming',
  '⚡ Fast & Guaranteed Deposit & Withdrawal Processing within 5–15 Minutes',
  '🛡️ All Member Accounts & Balances Protected with Encrypted Cloud Ledger',
  '💳 Direct bKash, Nagad, Rocket, Upay & Bank Payment Support',
  '💬 24/7 Live Customer Helpline via WhatsApp & Telegram',
];

export const LiveTicker: React.FC<LiveTickerProps> = ({
  newsEnabled = true,
  announcementText,
}) => {
  const { isEn } = useLanguage();

  if (!newsEnabled) return null;

  const trimmedAnnouncement = (announcementText || '').trim();
  const isDefaultBnAnnouncement =
    !trimmedAnnouncement ||
    trimmedAnnouncement === DEFAULT_TRUST_TICKER_BN ||
    trimmedAnnouncement.includes('১০০% নিরাপদ ও ভেরিফাইড প্ল্যাটফর্ম');

  const customParts = isDefaultBnAnnouncement
    ? []
    : trimmedAnnouncement
        .split(/\||\n/)
        .map((part) => part.trim())
        .filter(Boolean);

  const items =
    customParts.length > 0
      ? customParts
      : isEn
        ? DEFAULT_TRUST_ITEMS_EN
        : DEFAULT_TRUST_ITEMS_BN;

  const loopItems = items.length === 1 ? [items[0], items[0], items[0], items[0]] : [...items, ...items];

  return (
    <div className="bg-gradient-to-r from-[#140B12] via-[#22101A] to-[#140B12] text-amber-50 border-b border-amber-500/20 py-1.5 px-3 overflow-hidden select-none">
      <div className="max-w-7xl mx-auto flex items-center gap-3 text-xs font-bold">
        <span className="inline-flex items-center gap-1.5 text-emerald-300 shrink-0 bg-[#160C13] pr-2.5 z-10">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isEn ? 'Verified Notice:' : 'বিশ্বস্ত ঘোষণা:'}</span>
        </span>

        <div className="flex-1 overflow-hidden">
          <div className="animate-marquee flex items-center gap-10 whitespace-nowrap">
            {loopItems.map((txt, idx) => (
              <span key={idx} className="text-amber-100/95 shrink-0">
                {txt}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
