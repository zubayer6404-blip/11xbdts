import React from 'react';
import {
  ArrowLeft,
  Headphones,
  MessageCircle,
  Send,
  HelpCircle,
  PlayCircle,
  ExternalLink,
} from 'lucide-react';
import { UserProfile, SiteSettings } from '../types';
import { playClickSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface SupportPageProps {
  user?: UserProfile | null;
  siteSettings: SiteSettings;
  onBackHome: () => void;
}

export const SupportPage: React.FC<SupportPageProps> = ({ siteSettings, onBackHome }) => {
  const { isEn } = useLanguage();

  const faqs = [
    {
      q: isEn ? 'How long does a deposit take?' : 'ডিপোজিট করতে কত সময় লাগে?',
      a: isEn
        ? 'After sending funds via bKash, Nagad, Rocket or Upay and submitting the form, your balance is usually credited within 5 to 15 minutes.'
        : 'বিকাশ, নগদ, রকেট বা উপায়-এ টাকা পাঠানোর পর ডিপোজিট ফর্ম পূরণ করলে সাধারণত ৫ থেকে ১৫ মিনিটের মধ্যে ব্যালেন্স যুক্ত হয়ে যায়।',
    },
    {
      q: isEn ? 'How do I withdraw my funds?' : 'উইথড্র বা টাকা উত্তোলন কীভাবে করব?',
      a: isEn
        ? `Go to the Withdraw page, choose your payment method, enter the amount (minimum ৳${siteSettings.minWithdraw}) and your mobile number, then submit.`
        : `উত্তোলন পেজে গিয়ে আপনার পেমেন্ট মাধ্যম, পরিমাণ (সর্বনিম্ন ৳${siteSettings.minWithdraw}) এবং আপনার মোবাইল নম্বর দিয়ে আবেদন জমা দিন।`,
    },
    {
      q: isEn ? 'How do I earn from General Knowledge Quizzes?' : 'সাধারণ জ্ঞান কুইজ খেলে কীভাবে আয় হয়?',
      a: isEn
        ? 'Each correct answer adds +৳10 to your wallet, while an incorrect answer deducts -৳5.'
        : 'প্রতিটি সঠিক উত্তরে +৳১০ আপনার ওয়ালেটে যুক্ত হবে এবং ভুল উত্তরে -৳৫ কাটা হবে।',
    },
    {
      q: isEn ? 'How are rewards calculated in skill & casual games?' : 'স্কিল ও ক্যাজুয়াল গেমগুলোতে জয়ের হিসাব কীভাবে হয়?',
      a: isEn
        ? 'Your entry fee is multiplied by the game multiplier upon winning and credited directly to your main wallet balance.'
        : 'প্রতিটি গেমের নির্ধারিত স্কোর ও মাল্টিপ্লায়ার অনুযায়ী আপনার এন্ট্রি ফি গুণ হয়ে সরাসরি মূল ব্যালেন্সে যোগ হয়।',
    },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center gap-3 bg-[#121826] border border-white/10 rounded-2xl p-4 shadow-md">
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
            <Headphones className="w-5 h-5 text-amber-400" />
            <span>{isEn ? '24/7 Help & Customer Support' : '২৪/৭ হেল্প ও কাস্টমার সাপোর্ট'}</span>
          </h1>
          <p className="text-xs text-slate-400">
            {isEn
              ? 'For any help with deposits, withdrawals, or gameplay'
              : 'ডিপোজিট, উইথড্র বা গেম সংক্রান্ত যেকোনো সহায়তার জন্য'}
          </p>
        </div>
      </div>

      {/* Contact Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <a
          href={
            siteSettings.whatsappNumber.replace(/[^\d]/g, '')
              ? `https://wa.me/${siteSettings.whatsappNumber.replace(/[^\d]/g, '')}`
              : '#'
          }
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[#121826] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-5 shadow-md flex items-center gap-3.5 transition-colors"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-400 flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div className="text-sm sm:text-base font-black text-white">
            {isEn ? 'WhatsApp Support' : 'হোয়াটসঅ্যাপ সাপোর্ট'}
          </div>
        </a>

        <a
          href={
            siteSettings.telegramSupport.trim().startsWith('http')
              ? siteSettings.telegramSupport.trim()
              : siteSettings.telegramSupport.trim()
                ? `https://t.me/${siteSettings.telegramSupport.trim().replace(/^@/, '')}`
                : '#'
          }
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[#121826] border border-sky-500/20 hover:border-sky-400/50 rounded-2xl p-5 shadow-md flex items-center gap-3.5 transition-colors"
        >
          <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/25 text-sky-400 flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div className="text-sm sm:text-base font-black text-white">
            {isEn ? 'Telegram Support' : 'টেলিগ্রাম সাপোর্ট'}
          </div>
        </a>
      </div>

      {/* Video Guides & Tutorials (Managed from Admin Panel) */}
      {(siteSettings.tutorials || []).length > 0 && (
        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 shadow-md space-y-3">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <PlayCircle className="w-4 h-4 text-amber-400" />
            <span>{isEn ? 'Video Guides & Tutorials' : 'ভিডিও গাইড ও টিউটোরিয়াল'}</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(siteSettings.tutorials || []).map((tut) => (
              <div
                key={tut.id}
                className="rounded-xl bg-[#0A0E17] border border-white/10 p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-black text-amber-200">{tut.title}</div>
                  {tut.description && (
                    <p className="text-[11px] text-slate-400 leading-relaxed">{tut.description}</p>
                  )}
                </div>
                {tut.videoUrl && (
                  <a
                    href={tut.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-[11px] font-black transition-colors"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Watch Video' : 'ভিডিও দেখুন'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FAQ */}
      <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 shadow-md space-y-3">
        <h2 className="text-sm font-black text-white flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-amber-400" />
          <span>{isEn ? 'Frequently Asked Questions (FAQ)' : 'সাধারণ জিজ্ঞাসা (FAQ)'}</span>
        </h2>
        <div className="divide-y divide-white/10">
          {faqs.map((item, idx) => (
            <div key={idx} className="py-3 space-y-1">
              <div className="text-xs font-black text-amber-200">{item.q}</div>
              <p className="text-xs text-slate-400 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
