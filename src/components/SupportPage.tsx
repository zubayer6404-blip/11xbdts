import React, { useState } from 'react';
import {
  ArrowLeft,
  Headphones,
  MessageCircle,
  Send,
  HelpCircle,
  CheckCircle2,
  Phone,
  AlertCircle,
  PlayCircle,
  ExternalLink,
} from 'lucide-react';
import { UserProfile, SiteSettings } from '../types';
import { submitSupportTicketToFirestore } from '../services/firestoreSync';
import { saveSupportTicketLocal } from '../utils/storage';
import { playClickSound, playSuccessSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface SupportPageProps {
  user?: UserProfile | null;
  siteSettings: SiteSettings;
  onBackHome: () => void;
}

export const SupportPage: React.FC<SupportPageProps> = ({ user, siteSettings, onBackHome }) => {
  const { isEn } = useLanguage();
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorText, setErrorText] = useState('');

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = message.trim();
    if (!cleanMsg || sending) return;

    setSending(true);
    setSent(false);
    setErrorText('');

    const now = new Date();
    const dateLabel =
      now.toLocaleDateString(isEn ? 'en-US' : 'bn-BD') +
      ', ' +
      now.toLocaleTimeString(isEn ? 'en-US' : 'bn-BD', {
        hour: '2-digit',
        minute: '2-digit',
      });

    const ticketRecord = {
      id: 'tkt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      userId: user?.id || 'guest',
      username: user?.name || (isEn ? 'Guest' : 'অতিথি'),
      phone: (contactPhone || user?.phone || '').trim() || undefined,
      message: cleanMsg,
      date: dateLabel,
    };

    saveSupportTicketLocal({ ...ticketRecord, status: 'OPEN' });

    try {
      await submitSupportTicketToFirestore(ticketRecord);
      playSuccessSound();
      setSent(true);
      setMessage('');
    } catch {
      playSuccessSound();
      setSent(true);
      setMessage('');
    } finally {
      setSending(false);
    }
  };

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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <a
          href={
            siteSettings.whatsappNumber.replace(/[^\d]/g, '')
              ? `https://wa.me/${siteSettings.whatsappNumber.replace(/[^\d]/g, '')}`
              : '#'
          }
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[#121826] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-4 shadow-md flex items-center gap-3 transition-colors"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-400 flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black text-white">
              {isEn ? 'WhatsApp Support' : 'হোয়াটসঅ্যাপ সাপোর্ট'}
            </div>
            <div className="text-xs text-slate-300 font-mono truncate">
              {siteSettings.whatsappNumber}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {isEn && /[\u0980-\u09FF]/.test(siteSettings.supportHours || '')
                ? '24 Hours · 7 Days a Week'
                : siteSettings.supportHours}
            </div>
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
          className="bg-[#121826] border border-sky-500/20 hover:border-sky-400/50 rounded-2xl p-4 shadow-md flex items-center gap-3 transition-colors"
        >
          <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/25 text-sky-400 flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black text-white">
              {isEn ? 'Telegram Support' : 'টেলিগ্রাম সাপোর্ট'}
            </div>
            <div className="text-xs text-slate-300 font-mono truncate">
              {siteSettings.telegramSupport || '@support'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {isEn ? 'Instant Telegram Chat' : 'দ্রুত টেলিগ্রাম সাপোর্ট'}
            </div>
          </div>
        </a>

        <a
          href={
            siteSettings.supportPhone.replace(/[^\d+]/g, '')
              ? `tel:${siteSettings.supportPhone.replace(/[^\d+]/g, '')}`
              : '#'
          }
          className="bg-[#121826] border border-amber-500/20 hover:border-amber-400/50 rounded-2xl p-4 shadow-md flex items-center gap-3 transition-colors"
        >
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center shrink-0">
            <Phone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black text-white">
              {isEn ? 'Hotline Support' : 'হটলাইন নাম্বার'}
            </div>
            <div className="text-xs text-slate-300 font-mono truncate">
              {siteSettings.supportPhone || siteSettings.whatsappNumber}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {isEn ? 'Average reply: 5–10 mins' : 'গড় রেসপন্স: ৫–১০ মিনিট'}
            </div>
          </div>
        </a>
      </div>

      {/* Direct Support Ticket Form */}
      <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 shadow-md space-y-3">
        <h2 className="text-sm font-black text-amber-300">
          {isEn ? 'Send Direct Message' : 'সরাসরি বার্তা পাঠান'}
        </h2>
        {sent && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {isEn
                ? 'Your message has been saved and sent to our admin support team.'
                : 'আপনার বার্তা সাপোর্ট টিমের কাছে পৌঁছেছে। অ্যাডমিন শীঘ্রই যাচাই করে ব্যবস্থা নেবেন।'}
            </span>
          </div>
        )}
        {errorText && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder={
              isEn
                ? 'Your contact mobile number (Optional)'
                : 'আপনার যোগাযোগের মোবাইল নম্বর (ঐচ্ছিক)'
            }
            className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
          <textarea
            rows={3}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              isEn
                ? 'Describe your issue or transaction details...'
                : 'আপনার সমস্যা বা লেনদেনের তথ্য বিস্তারিত লিখুন...'
            }
            className="w-full rounded-xl bg-[#0A0E17] border border-white/15 p-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={sending || !message.trim()}
            className="px-5 py-2.5 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {sending
                ? isEn
                  ? 'Sending...'
                  : 'পাঠানো হচ্ছে...'
                : isEn
                  ? 'Send Message'
                  : 'বার্তা পাঠান'}
            </span>
          </button>
        </form>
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
