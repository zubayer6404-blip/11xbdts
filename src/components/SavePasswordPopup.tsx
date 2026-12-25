import React, { useState } from 'react';
import { KeyRound, X, Eye, EyeOff, Check } from 'lucide-react';
import { playClickSound, playSuccessSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface SavePasswordPopupProps {
  pendingCreds: { identifier: string; password: string; displayName?: string } | null;
  title?: string;
  subtitle?: string;
  onSave: () => void;
  onDismiss: () => void;
}

export const SavePasswordPopup: React.FC<SavePasswordPopupProps> = ({
  pendingCreds,
  title,
  subtitle,
  onSave,
  onDismiss,
}) => {
  const { isEn } = useLanguage();
  const [showPw, setShowPw] = useState(false);

  if (!pendingCreds) return null;

  return (
    <div className="fixed top-3 right-3 left-3 sm:left-auto sm:right-6 z-[70] sm:w-[360px] bg-[#121826] border border-amber-500/35 rounded-2xl shadow-2xl shadow-black/60 overflow-hidden animate-in fade-in slide-in-from-top-3 duration-200">
      {/* Top Gold Accent Strip */}
      <div className="h-1 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#DC2626] w-full" />

      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white leading-tight">
                {title || (isEn ? 'Save password?' : 'পাসওয়ার্ড সেভ করবেন?')}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {subtitle ||
                  (isEn
                    ? 'Keep your 11xbdts login details saved for next time'
                    : 'পরবর্তী লগইনের জন্য 11xbdts অ্যাকাউন্ট তথ্য সেভ রাখুন')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playClickSound();
              onDismiss();
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close save password popup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#0A0E17] border border-white/10 rounded-xl p-2.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 font-medium">
              {isEn ? 'Username / Phone:' : 'ইউজার নেম / নম্বর:'}
            </span>
            <span className="font-bold text-amber-200 truncate max-w-[180px]">
              {pendingCreds.identifier}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 font-medium">
              {isEn ? 'Password:' : 'পাসওয়ার্ড:'}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-bold text-slate-100">
                {showPw ? pendingCreds.password : '••••••••'}
              </span>
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="text-slate-400 hover:text-amber-300 cursor-pointer"
                aria-label="Toggle saved password preview"
              >
                {showPw ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              playClickSound();
              onDismiss();
            }}
            className="flex-1 py-2 px-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs transition-colors cursor-pointer"
          >
            {isEn ? 'Not Now' : 'এখন নয়'}
          </button>
          <button
            type="button"
            onClick={() => {
              playSuccessSound();
              onSave();
            }}
            className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isEn ? 'Save' : 'সেভ করুন'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
