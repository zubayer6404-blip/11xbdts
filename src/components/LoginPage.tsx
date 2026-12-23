import React, { useState, useEffect } from 'react';
import { ArrowLeft, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { UserProfile } from '../types';
import { playClickSound, playSuccessSound, playErrorSound } from '../utils/audio';
import {
  getSavedLoginCredentials,
  saveLoginCredentials,
  findAccountRecord,
  registerAccountRecord,
  promptBrowserSaveAccount,
  DEFAULT_SITE_LOGO_URL,
} from '../utils/storage';
import {
  loginPlayerFromFirestore,
  registerPlayerInFirestore,
  fetchPlayerProfileFromFirestore,
} from '../services/firestoreSync';
import { useLanguage } from '../i18n/LanguageContext';

interface LoginPageProps {
  siteName?: string;
  siteLogoUrl?: string;
  onLoginSuccess: (
    user: UserProfile,
    submittedCreds?: { identifier: string; password: string; alreadySaved: boolean }
  ) => void;
  onBackHome: () => void;
  onGoRegister: () => void;
}

const supportsTextSecurity =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('-webkit-text-security', 'disc');

export const LoginPage: React.FC<LoginPageProps> = ({
  siteName = '11xbdts',
  siteLogoUrl,
  onLoginSuccess,
  onBackHome,
  onGoRegister,
}) => {
  const { isEn } = useLanguage();
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [formSessionId] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = getSavedLoginCredentials();
    if (saved) {
      setLoginIdentifier(saved.identifier);
      setPassword(saved.password);
      setRememberMe(true);
    }
  }, []);

  const handleToggleRemember = (checked: boolean) => {
    setRememberMe(checked);
    if (!checked) {
      saveLoginCredentials(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg('');

    const idVal = loginIdentifier.trim();
    if (!idVal || idVal.length < 3) {
      playErrorSound();
      setErrorMsg(
        isEn
          ? 'Please enter your mobile number or username.'
          : 'দয়া করে আপনার মোবাইল নম্বর অথবা ইউজার নেম লিখুন।'
      );
      return;
    }
    if (!password || password.length < 4) {
      playErrorSound();
      setErrorMsg(
        isEn
          ? 'Enter a valid password (at least 4 characters).'
          : 'সঠিক পাসওয়ার্ড লিখুন (কমপক্ষে ৪ অক্ষর)।'
      );
      return;
    }

    setLoading(true);
    try {
      let loggedUser: UserProfile | null = null;
      let cloudFailed = false;

      try {
        const cloudLogin = await loginPlayerFromFirestore(idVal, password);
        if (cloudLogin.status === 'WRONG_PASSWORD') {
          playErrorSound();
          setErrorMsg(
            isEn
              ? 'Incorrect password! Please try again.'
              : 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিয়ে চেষ্টা করুন।'
          );
          setLoading(false);
          return;
        }
        if (cloudLogin.status === 'SUSPENDED') {
          playErrorSound();
          setErrorMsg(
            isEn
              ? 'Your account has been temporarily suspended by admin. Please contact support.'
              : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
          );
          setLoading(false);
          return;
        }
        if (cloudLogin.status === 'OK') {
          loggedUser = cloudLogin.profile;
          registerAccountRecord(loggedUser, password);
        }
      } catch {
        cloudFailed = true;
      }

      if (!loggedUser) {
        const existingAccount = findAccountRecord(idVal);
        if (!existingAccount) {
          playErrorSound();
          setErrorMsg(
            cloudFailed
              ? isEn
                ? 'Could not connect to database! Check your internet and try again.'
                : 'ডাটাবেজে সংযোগ করা যাচ্ছে না! ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
              : isEn
                ? 'No account found with that username or mobile number! Please register first.'
                : 'এই ইউজার নেম বা মোবাইল নম্বরে কোনো অ্যাকাউন্ট পাওয়া যায়নি! অনুগ্রহ করে আগে রেজিস্টার করুন।'
          );
          setLoading(false);
          return;
        }
        if (existingAccount.password !== password) {
          playErrorSound();
          setErrorMsg(
            isEn
              ? 'Incorrect password! Please try again.'
              : 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিয়ে চেষ্টা করুন।'
          );
          setLoading(false);
          return;
        }
        if (existingAccount.profile.suspended) {
          playErrorSound();
          setErrorMsg(
            isEn
              ? 'Your account has been temporarily suspended by admin. Please contact support.'
              : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
          );
          setLoading(false);
          return;
        }
        loggedUser = existingAccount.profile;

        // Auto-migrate legacy local-only account into Firestore so it works on all domains
        if (!cloudFailed) {
          try {
            const cloudLatest = await fetchPlayerProfileFromFirestore(loggedUser.id);
            if (!cloudLatest || !cloudLatest.exists) {
              await registerPlayerInFirestore(loggedUser, password);
            } else if (cloudLatest.suspended) {
              playErrorSound();
              setErrorMsg(
                isEn
                  ? 'Your account has been temporarily suspended by admin. Please contact support.'
                  : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
              );
              setLoading(false);
              return;
            } else {
              loggedUser = {
                ...loggedUser,
                balance: cloudLatest.balance,
                totalEarnings: Math.max(loggedUser.totalEarnings, cloudLatest.totalEarnings),
              };
            }
          } catch {
            // keep local login working if transient migration error occurs
          }
        }
      }

      if (rememberMe) {
        saveLoginCredentials({ identifier: idVal, password });
      } else {
        saveLoginCredentials(null);
      }

      playSuccessSound();
      promptBrowserSaveAccount(idVal, password, loggedUser.name);
      onLoginSuccess(loggedUser, {
        identifier: idVal,
        password,
        alreadySaved: rememberMe,
      });
    } catch {
      playErrorSound();
      setErrorMsg(
        isEn
          ? 'Login failed! Check your internet connection and try again.'
          : 'লগইন করতে সমস্যা হয়েছে! ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto rounded-2xl overflow-hidden shadow-2xl shadow-black/50 border border-amber-500/25 bg-[#111726]">
      {/* Top 11xbdts Login Banner */}
      <div className="relative w-full bg-gradient-to-r from-[#090D16] via-[#22101A] to-[#451A03] border-b border-amber-500/30 px-5 py-7 sm:py-9 text-center overflow-hidden">
        <button
          type="button"
          onClick={() => {
            playClickSound();
            onBackHome();
          }}
          className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 text-[11px] font-bold text-amber-100 bg-black/45 hover:bg-black/65 px-2.5 py-1.5 rounded-lg border border-amber-400/30 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
          <span>{isEn ? 'Back to Home' : 'হোমে ফিরুন'}</span>
        </button>

        <div className="relative z-10 pt-5 sm:pt-2 space-y-2 flex flex-col items-center">
          <img
            src={siteLogoUrl?.trim() || DEFAULT_SITE_LOGO_URL}
            alt={siteName}
            referrerPolicy="no-referrer"
            className="h-24 sm:h-32 w-64 sm:w-80 object-contain object-center drop-shadow-lg"
          />
          <p className="text-xs sm:text-sm font-bold text-amber-100/90">
            {isEn
              ? 'Sign in with your mobile number or username and password'
              : 'আপনার মোবাইল নম্বর অথবা ইউজার নেম ও পাসওয়ার্ড দিয়ে প্রবেশ করুন'}
          </p>
        </div>
      </div>

      {/* Login Form Body */}
      <div className="bg-[#0D131F] px-5 sm:px-10 py-6 sm:py-8">
        <div className="flex justify-center mb-5">
          <div className="px-6 py-1.5 rounded-lg border-2 border-amber-400/70 bg-[#141C2B] text-amber-300 font-black text-base tracking-wide shadow-sm flex items-center gap-2">
            <LogIn className="w-4 h-4" />
            <span>{isEn ? 'Member Login' : 'অ্যাকাউন্ট লগইন'}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} autoComplete="off" className="max-w-md mx-auto space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/90 border border-rose-500/60 text-rose-200 text-xs font-bold text-center">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              {isEn ? 'Mobile Number or Username' : 'মোবাইল নম্বর অথবা ইউজার নেম'}
            </label>
            <input
              type="text"
              name={`hp_login_id_${formSessionId}`}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              placeholder={isEn ? 'Enter mobile number or username' : 'মোবাইল নম্বর বা ইউজার নেম লিখুন'}
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              className="w-full h-11 bg-[#0A0E17] border border-white/15 rounded-xl px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              {isEn ? 'Password' : 'পাসওয়ার্ড'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : supportsTextSecurity ? 'text' : 'password'}
                name={`hp_login_pw_${formSessionId}`}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                placeholder={isEn ? 'Enter your password' : 'আপনার পাসওয়ার্ড লিখুন'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`w-full h-11 bg-[#0A0E17] border border-white/15 rounded-xl pl-3.5 pr-10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors ${
                  !showPassword && supportsTextSecurity ? 'password-mask' : ''
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-300 cursor-pointer"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => handleToggleRemember(e.target.checked)}
              className="w-4 h-4 rounded border-white/20 text-amber-500 focus:ring-amber-400 cursor-pointer accent-amber-500"
            />
            <span className="font-medium">
              {isEn ? 'Remember login info' : 'লগইন তথ্য সেভ রাখুন'}
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black rounded-xl text-sm shadow-lg shadow-amber-500/20 transition-all active:scale-[0.99] cursor-pointer"
          >
            {loading
              ? isEn
                ? 'Verifying...'
                : 'যাচাই করা হচ্ছে...'
              : isEn
                ? 'LOGIN'
                : 'লগইন'}
          </button>

          <div className="pt-2 border-t border-white/10 text-center">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onGoRegister();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>
                {isEn
                  ? "Don't have an account? Register now"
                  : 'নতুন অ্যাকাউন্ট নেই? এখনই রেজিস্টার করুন'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
