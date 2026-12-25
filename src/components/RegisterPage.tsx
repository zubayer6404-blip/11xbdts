import React, { useState, useEffect, useCallback } from 'react';
import {
  Eye,
  EyeOff,
  ArrowLeft,
  Gift,
  CheckCircle2,
  AlertCircle,
  Share2,
  Copy,
  Check,
  Clock,
  RefreshCw,
  Link as LinkIcon,
  Search,
} from 'lucide-react';
import { UserProfile, Transaction } from '../types';
import { playClickSound, playSuccessSound, playErrorSound } from '../utils/audio';
import {
  registerAccountRecord,
  isUsernameTaken,
  promptBrowserSaveAccount,
  DEFAULT_SITE_LOGO_URL,
  getLastAffiliateSubmission,
  saveLastAffiliateSubmission,
  SavedAffiliateSubmission,
} from '../utils/storage';
import {
  checkUsernameAvailabilityInFirestore,
  lookupReferralCodeInFirestore,
  normalizeRegistrationUsername,
  ReferralCodeLookupResult,
  registerPlayerInFirestore,
  submitAffiliateRequestToFirestore,
} from '../services/firestoreSync';
import { useLanguage } from '../i18n/LanguageContext';
import {
  buildShortReferralDisplay,
  buildShortReferralUrl,
  readReferralCodeFromLocation,
} from '../utils/referralUrl';

interface RegisterPageProps {
  siteName?: string;
  siteLogoUrl?: string;
  regBannerUrl?: string;
  initialRefCode?: string;
  onRegisterSuccess: (user: UserProfile, password: string, bonusTx?: Transaction) => void;
  onAffiliateSubmitted?: (payload: {
    eventId: string;
    applicantName: string;
    phone: string;
    desiredCode: string;
    promotionInfo: string;
  }) => void;
  onBackHome: () => void;
  onGoLogin?: () => void;
}

const supportsTextSecurity =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('-webkit-text-security', 'disc');

export const RegisterPage: React.FC<RegisterPageProps> = ({
  siteName = '11xbdts',
  siteLogoUrl,
  regBannerUrl,
  initialRefCode = '',
  onRegisterSuccess,
  onAffiliateSubmitted,
  onBackHome,
  onGoLogin,
}) => {
  const { isEn } = useLanguage();
  const [pageMode, setPageMode] = useState<'register' | 'affiliate'>('register');

  // Player registration state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [referralCode, setReferralCode] = useState(() => {
    if (initialRefCode) return initialRefCode.trim().toUpperCase();
    return readReferralCodeFromLocation();
  });

  useEffect(() => {
    if (initialRefCode && initialRefCode.trim()) {
      setReferralCode(initialRefCode.trim().toUpperCase());
    }
  }, [initialRefCode]);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [remoteTaken, setRemoteTaken] = useState(false);
  const [refLookup, setRefLookup] = useState<ReferralCodeLookupResult | null>(null);
  const [checkingRef, setCheckingRef] = useState(false);
  const [formNonce] = useState(() => Math.random().toString(36).slice(2, 8));

  // Affiliate application state
  const [applicantName, setApplicantName] = useState('');
  const [affPhone, setAffPhone] = useState('');
  const [desiredCode, setDesiredCode] = useState('');
  const [contactChannel, setContactChannel] = useState('');
  const [promotionInfo, setPromotionInfo] = useState('');
  const [affError, setAffError] = useState('');
  const [affSubmitting, setAffSubmitting] = useState(false);
  const [desiredCodeLookup, setDesiredCodeLookup] = useState<ReferralCodeLookupResult | null>(
    null
  );
  const [checkingDesiredCode, setCheckingDesiredCode] = useState(false);
  const [savedSubmission, setSavedSubmission] = useState<SavedAffiliateSubmission | null>(() =>
    getLastAffiliateSubmission()
  );
  const [statusCheckCode, setStatusCheckCode] = useState(
    () => getLastAffiliateSubmission()?.desiredCode || ''
  );
  const [statusCheckResult, setStatusCheckResult] = useState<ReferralCodeLookupResult | null>(
    null
  );
  const [checkingAffStatus, setCheckingAffStatus] = useState(false);
  const [showNewAffForm, setShowNewAffForm] = useState(() => !getLastAffiliateSubmission());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const cleanUsername = normalizeRegistrationUsername(username);
  const localTaken = cleanUsername.length > 0 && isUsernameTaken(cleanUsername);
  const usernameTaken = remoteTaken;

  useEffect(() => {
    setRemoteTaken(false);
    if (cleanUsername.length < 3) return;
    let active = true;
    const timer = setTimeout(async () => {
      const status = await checkUsernameAvailabilityInFirestore(cleanUsername);
      if (!active) return;
      if (status === 'TAKEN') {
        setRemoteTaken(true);
      } else if (status === 'ERROR' && localTaken) {
        setRemoteTaken(true);
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [cleanUsername, localTaken]);

  const normalizedRefPreview = referralCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);

  useEffect(() => {
    if (normalizedRefPreview.length < 2) {
      setRefLookup(null);
      setCheckingRef(false);
      return;
    }
    let active = true;
    setCheckingRef(true);
    const timer = setTimeout(async () => {
      const result = await lookupReferralCodeInFirestore(normalizedRefPreview);
      if (active) {
        setRefLookup(result);
        setCheckingRef(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [normalizedRefPreview]);

  const normalizedDesiredCode = desiredCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);

  useEffect(() => {
    if (pageMode !== 'affiliate' || normalizedDesiredCode.length < 2) {
      setDesiredCodeLookup(null);
      setCheckingDesiredCode(false);
      return;
    }
    let active = true;
    setCheckingDesiredCode(true);
    const timer = setTimeout(async () => {
      const result = await lookupReferralCodeInFirestore(normalizedDesiredCode);
      if (active) {
        setDesiredCodeLookup(result);
        setCheckingDesiredCode(false);
      }
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pageMode, normalizedDesiredCode]);

  const handleCheckAffiliateStatus = useCallback(async (rawCode?: string) => {
    const code = (rawCode ?? statusCheckCode)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);
    if (code.length < 2) {
      setStatusCheckResult(null);
      return;
    }
    setCheckingAffStatus(true);
    try {
      const res = await lookupReferralCodeInFirestore(code);
      setStatusCheckResult(res);
    } finally {
      setCheckingAffStatus(false);
    }
  }, [statusCheckCode]);

  useEffect(() => {
    if (pageMode === 'affiliate' && statusCheckCode.trim().length >= 2) {
      handleCheckAffiliateStatus(statusCheckCode);
    }
  }, [pageMode, statusCheckCode, handleCheckAffiliateStatus]);

  const handleCopyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    playClickSound();
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const cleanPhone = phone.trim();

    if (cleanUsername.length < 3) {
      playErrorSound();
      setErrorMsg(
        isEn
          ? 'Please enter a username with at least 3 characters.'
          : 'দয়া করে কমপক্ষে ৩ অক্ষরের একটি Username লিখুন।'
      );
      return;
    }
    if (usernameTaken) {
      playErrorSound();
      setErrorMsg(
        isEn
          ? 'This username is already registered! Please choose another.'
          : 'এই নামটি ইতিমধ্যে রেজিস্ট্রেশন করা আছে! অন্য একটি নাম দিন।'
      );
      return;
    }
    if (password.length < 4) {
      playErrorSound();
      setErrorMsg(
        isEn
          ? 'Password must be at least 4 characters long.'
          : 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।'
      );
      return;
    }
    if (password !== confirmPassword) {
      playErrorSound();
      setErrorMsg(
        isEn
          ? 'Password and Confirm Password do not match!'
          : 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না!'
      );
      return;
    }
    if (cleanPhone.length < 6) {
      playErrorSound();
      setErrorMsg(
        isEn
          ? 'Please enter a valid mobile number.'
          : 'দয়া করে সঠিক মোবাইল নম্বর লিখুন।'
      );
      return;
    }

    setSubmitting(true);
    try {
      const availability = await checkUsernameAvailabilityInFirestore(cleanUsername);
      if (availability === 'TAKEN') {
        setRemoteTaken(true);
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'This username is already registered! Please choose another.'
            : 'এই নামটি ইতিমধ্যে রেজিস্ট্রেশন করা আছে! অন্য একটি নাম দিন।'
        );
        setSubmitting(false);
        return;
      }
      if (availability === 'ERROR') {
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'Could not verify username availability. Please check your connection and try again.'
            : 'ইউজারনেমটি যাচাই করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
        );
        setSubmitting(false);
        return;
      }

      const cleanRef = normalizedRefPreview;
      let verifiedBonus = 0;
      if (cleanRef) {
        const latestRefCheck = await lookupReferralCodeInFirestore(cleanRef);
        if (
          latestRefCheck &&
          latestRefCheck.exists &&
          latestRefCheck.active &&
          latestRefCheck.bonusAmount > 0
        ) {
          verifiedBonus = latestRefCheck.bonusAmount;
        }
      }

      const now = new Date();
      const locale = isEn ? 'en-US' : 'bn-BD';
      const formattedJoin =
        now.toLocaleDateString(locale) +
        ', ' +
        now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

      const newUser: UserProfile = {
        id: 'usr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        name: cleanUsername,
        country: '🇧🇩 বাংলাদেশ',
        phone: cleanPhone,
        balance: verifiedBonus,
        totalEarnings: 0,
        totalBetsCount: 0,
        winsCount: 0,
        lossCount: 0,
        vipLevel: 1,
        freeSpinAvailable: true,
        avatarSeed: cleanUsername.slice(0, 3).toLowerCase(),
        joinedAt: formattedJoin,
        referralCode: cleanRef || undefined,
      };

      const regResult = await registerPlayerInFirestore(newUser, password, undefined, verifiedBonus);
      registerAccountRecord(newUser, password);
      promptBrowserSaveAccount(cleanUsername, password, cleanUsername);
      playSuccessSound();
      onRegisterSuccess(newUser, password, regResult.bonusTx);
    } catch (err) {
      playErrorSound();
      if (err instanceof Error && err.message === 'USERNAME_TAKEN') {
        setRemoteTaken(true);
        setErrorMsg(
          isEn
            ? 'This username is already registered! Please choose another.'
            : 'এই নামটি ইতিমধ্যে রেজিস্ট্রেশন করা আছে! অন্য একটি নাম দিন।'
        );
        return;
      }
      setErrorMsg(
        isEn
          ? 'Could not create account right now. Please check your connection and try again.'
          : 'এই মুহূর্তে অ্যাকাউন্ট তৈরি করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAffiliateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (affSubmitting) return;
    setAffError('');

    const cleanName = applicantName.trim();
    const cleanPhone = affPhone.trim();
    const cleanCode = normalizedDesiredCode;

    if (cleanName.length < 2) {
      playErrorSound();
      setAffError(
        isEn
          ? 'Please enter your full name (at least 2 characters).'
          : 'দয়া করে আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।'
      );
      return;
    }
    if (cleanPhone.length < 6) {
      playErrorSound();
      setAffError(
        isEn
          ? 'Please enter a valid mobile number (at least 6 digits).'
          : 'দয়া করে সঠিক মোবাইল নম্বর লিখুন (কমপক্ষে ৬ সংখ্যা)।'
      );
      return;
    }
    if (cleanCode.length < 2) {
      playErrorSound();
      setAffError(
        isEn
          ? 'Desired referral code must be at least 2 alphanumeric characters.'
          : 'পছন্দের রেফারেল কোড কমপক্ষে ২ অক্ষরের (ইংরেজি অক্ষর ও সংখ্যা) লিখুন।'
      );
      return;
    }
    if (desiredCodeLookup?.exists) {
      playErrorSound();
      setAffError(
        isEn
          ? `Referral code "${cleanCode}" is already taken. Please choose a different code.`
          : `রেফারেল কোড "${cleanCode}" ইতিমধ্যেই ব্যবহৃত হচ্ছে! অন্য একটি কোড বেছে নিন।`
      );
      return;
    }

    setAffSubmitting(true);
    try {
      const existingCheck = await lookupReferralCodeInFirestore(cleanCode);
      if (existingCheck?.exists) {
        setDesiredCodeLookup(existingCheck);
        playErrorSound();
        setAffError(
          isEn
            ? `Referral code "${cleanCode}" is already taken. Please choose a different code.`
            : `রেফারেল কোড "${cleanCode}" ইতিমধ্যেই ব্যবহৃত হচ্ছে! অন্য একটি কোড বেছে নিন।`
        );
        setAffSubmitting(false);
        return;
      }

      const now = new Date();
      const locale = isEn ? 'en-US' : 'bn-BD';
      const dateStr =
        now.toLocaleDateString(locale) +
        ', ' +
        now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
      const reqId = 'aff_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

      const promotionSummary =
        promotionInfo.trim() ||
        (isEn ? 'Affiliate promotion application' : 'এফিলিয়েট প্রোমোশন আবেদন');

      await submitAffiliateRequestToFirestore({
        id: reqId,
        applicantName: cleanName,
        phone: cleanPhone,
        desiredCode: cleanCode,
        contactChannel: contactChannel.trim() || undefined,
        promotionInfo: promotionSummary,
        date: dateStr,
      });

      onAffiliateSubmitted?.({
        eventId: reqId,
        applicantName: cleanName,
        phone: cleanPhone,
        desiredCode: cleanCode,
        promotionInfo: contactChannel.trim()
          ? `${promotionSummary} (${contactChannel.trim()})`
          : promotionSummary,
      });

      const saved: SavedAffiliateSubmission = {
        id: reqId,
        applicantName: cleanName,
        desiredCode: cleanCode,
        submittedAt: dateStr,
      };
      saveLastAffiliateSubmission(saved);
      setSavedSubmission(saved);
      setStatusCheckCode(cleanCode);
      setStatusCheckResult({
        exists: false,
        active: false,
        code: cleanCode,
        agentName: cleanName,
        bonusAmount: 0,
      });
      setShowNewAffForm(false);
      setApplicantName('');
      setAffPhone('');
      setDesiredCode('');
      setContactChannel('');
      setPromotionInfo('');
      playSuccessSound();
    } catch (err) {
      playErrorSound();
      setAffError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not submit application. Please try again.'
            : 'আবেদন জমা দেওয়া যায়নি, আবার চেষ্টা করুন।'
      );
    } finally {
      setAffSubmitting(false);
    }
  };

  const activeReferralLink =
    statusCheckResult?.exists && statusCheckResult.active
      ? buildShortReferralUrl(statusCheckResult.code)
      : '';
  const activeReferralDisplay =
    statusCheckResult?.exists && statusCheckResult.active
      ? buildShortReferralDisplay(statusCheckResult.code)
      : '';

  return (
    <div className="w-full max-w-2xl mx-auto rounded-2xl overflow-hidden shadow-2xl shadow-black/50 border border-amber-500/25 bg-[#111726]">
      {/* Top Registration Banner */}
      <div className="relative w-full bg-gradient-to-r from-[#090D16] via-[#22101A] to-[#451A03] border-b border-amber-500/30 px-5 py-7 sm:py-9 text-center overflow-hidden">
        {regBannerUrl?.trim() && (
          <>
            <img
              src={regBannerUrl.trim()}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
            />
            <div className="absolute inset-0 bg-[#090D16]/65 pointer-events-none" />
          </>
        )}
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
            {pageMode === 'affiliate'
              ? isEn
                ? 'Apply for an official affiliate referral code & link'
                : 'অফিশিয়াল এফিলিয়েট রেফারেল কোড ও লিংকের জন্য আবেদন করুন'
              : isEn
                ? 'Create a new account to start playing casual games & quizzes'
                : 'নতুন অ্যাকাউন্ট তৈরি করে ক্যাজুয়াল গেমস ও কুইজ খেলা শুরু করুন'}
          </p>
        </div>
      </div>

      {pageMode === 'register' ? (
        /* Registration Form Section */
        <div className="bg-[#0D131F] px-5 sm:px-10 py-6 sm:py-8">
          {/* Outlined Registration Badge */}
          <div className="flex justify-center mb-5">
            <div className="px-6 py-1.5 rounded-lg border-2 border-amber-400/70 bg-[#141C2B] text-amber-300 font-black text-base tracking-wide shadow-sm">
              {isEn ? 'Registration' : 'রেজিস্ট্রেশন'}
            </div>
          </div>

          <form onSubmit={handleSubmit} autoComplete="off" className="max-w-md mx-auto space-y-3.5">
            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-950/90 border border-rose-500/60 text-rose-200 text-xs font-bold text-center">
                {errorMsg}
              </div>
            )}

            {/* 1. Username */}
            <div>
              <input
                type="text"
                name={`hp_reg_user_${formNonce}`}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                placeholder={isEn ? 'Username' : 'ইউজারনেম'}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                aria-invalid={usernameTaken}
                className={`w-full h-11 rounded-md px-3.5 text-sm font-medium focus:outline-none transition-colors ${
                  usernameTaken
                    ? 'bg-rose-50 text-rose-900 placeholder-rose-400 border-2 border-rose-500 ring-2 ring-rose-500/40 focus:ring-rose-500'
                    : 'bg-white text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-amber-400'
                }`}
              />
              {usernameTaken && (
                <p className="mt-1.5 text-xs font-bold text-rose-400">
                  {isEn
                    ? 'This username is already taken! Please choose another name.'
                    : 'এই নামটি ইতিমধ্যে রেজিস্ট্রেশন করা আছে, নামটি এভেইলেবল নয়! অন্য নাম লিখুন।'}
                </p>
              )}
            </div>

            {/* 2. Password */}
            <div className="relative">
              <input
                type={showPassword ? 'text' : supportsTextSecurity ? 'text' : 'password'}
                name={`hp_reg_pass_${formNonce}`}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                placeholder={isEn ? 'Password' : 'পাসওয়ার্ড'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`w-full h-11 bg-white text-slate-900 placeholder-slate-400 rounded-md pl-3.5 pr-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400 ${
                  !showPassword && supportsTextSecurity ? 'password-mask' : ''
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>

            {/* 3. Confirm Password */}
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : supportsTextSecurity ? 'text' : 'password'}
                name={`hp_reg_cpass_${formNonce}`}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                placeholder={isEn ? 'Confirm password' : 'কনফার্ম পাসওয়ার্ড'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={`w-full h-11 bg-white text-slate-900 placeholder-slate-400 rounded-md pl-3.5 pr-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400 ${
                  !showConfirmPassword && supportsTextSecurity ? 'password-mask' : ''
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                aria-label="Toggle confirm password visibility"
              >
                {showConfirmPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>

            {/* 4. Mobile Number (no country code dropdown) */}
            <div>
              <input
                type="tel"
                name="reg_phone_hp"
                autoComplete="off"
                placeholder={
                  isEn
                    ? 'Enter Mobile Number (e.g. 017XXXXXXXX)'
                    : 'মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)'
                }
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-11 bg-white text-slate-900 placeholder-slate-400 rounded-md px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            {/* 5. Referral Code */}
            <div className="space-y-1.5">
              <input
                type="text"
                name="reg_referral_hp"
                autoComplete="off"
                placeholder={isEn ? 'Referral Code (Optional)' : 'রেফারেল কোড (ঐচ্ছিক)'}
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value)}
                className="w-full h-11 bg-white text-slate-900 placeholder-slate-400 rounded-md px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              {normalizedRefPreview.length >= 2 && (
                <div className="text-xs font-bold">
                  {checkingRef ? (
                    <span className="text-slate-400">
                      {isEn ? 'Checking referral code...' : 'রেফারেল কোড যাচাই হচ্ছে...'}
                    </span>
                  ) : refLookup?.exists && refLookup.active && refLookup.bonusAmount > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 tabular-nums">
                      <Gift className="w-3.5 h-3.5 shrink-0" />
                      {isEn
                        ? `Valid code! Get +৳${refLookup.bonusAmount} signup bonus instantly`
                        : `কোড বৈধ! রেজিস্ট্রেশনে সাথে সাথে +৳${refLookup.bonusAmount} সাইনআপ বোনাস পাবেন`}
                    </span>
                  ) : refLookup?.exists && refLookup.active ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      {isEn
                        ? `Verified referral code (${refLookup.code})`
                        : `ভেরিফাইড রেফারেল কোড (${refLookup.code})`}
                    </span>
                  ) : refLookup?.exists && !refLookup.active ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-400/30 text-amber-300">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {isEn
                        ? 'This referral code is currently paused (no bonus applied).'
                        : 'এই রেফারেল কোডটি বর্তমানে বন্ধ রয়েছে (বোনাস প্রযোজ্য হবে না)।'}
                    </span>
                  ) : refLookup && !refLookup.exists ? (
                    <span className="text-[11px] text-slate-400">
                      {isEn
                        ? 'Code not active yet — you can still sign up without bonus.'
                        : 'কোডটি এখনো সক্রিয় হয়নি (বোনাস ছাড়াই রেজিস্ট্রেশন করতে পারবেন)।'}
                    </span>
                  ) : null}
                </div>
              )}
            </div>

            {/* 6. Sign Up Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 mt-1 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black rounded-md text-sm shadow-lg shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer"
            >
              {submitting
                ? isEn
                  ? 'Creating Account...'
                  : 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                : isEn
                  ? 'Sign Up'
                  : 'সাইন আপ'}
            </button>

            {/* 7. Join Affiliate Button directly below Sign Up */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setAffError('');
                setPageMode('affiliate');
              }}
              className="w-full h-11 rounded-md bg-[#161F33] hover:bg-[#1E2942] border border-amber-400/45 text-amber-300 font-black text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-amber-400" />
              <span>{isEn ? 'Join Affiliate' : 'জয়েন এফিলিয়েট'}</span>
            </button>

            {onGoLogin && (
              <div className="pt-2 border-t border-white/10 text-center">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    onGoLogin();
                  }}
                  className="text-xs font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  {isEn
                    ? 'Already have an account? Login'
                    : 'ইতিমধ্যে অ্যাকাউন্ট আছে? লগইন করুন'}
                </button>
              </div>
            )}
          </form>
        </div>
      ) : (
        /* Affiliate / Referral Application Section */
        <div className="bg-[#0D131F] px-5 sm:px-10 py-6 sm:py-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setPageMode('register');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-amber-300 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span>{isEn ? 'Back to Sign Up' : 'রেজিস্ট্রেশনে ফিরুন'}</span>
            </button>

            <div className="px-4 py-1 rounded-lg border-2 border-amber-400/70 bg-[#141C2B] text-amber-300 font-black text-sm tracking-wide shadow-sm inline-flex items-center gap-1.5">
              <Share2 className="w-4 h-4" />
              <span>{isEn ? 'Affiliate Registration' : 'এফিলিয়েট রেজিস্ট্রেশন'}</span>
            </div>
          </div>

          <div className="max-w-md mx-auto space-y-5">
            {/* Status Checker & Pending / Active Result Card */}
            <div className="rounded-xl border border-white/10 bg-[#111726] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                  <LinkIcon className="w-4 h-4 text-amber-400" />
                  <span>
                    {isEn
                      ? 'Referral Code & Link Status Check'
                      : 'রেফারেল কোড ও লিংক স্ট্যাটাস যাচাই'}
                  </span>
                </h3>
                {savedSubmission && !showNewAffForm && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setShowNewAffForm(true);
                    }}
                    className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                  >
                    {isEn ? '+ New Application' : '+ নতুন আবেদন'}
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={statusCheckCode}
                  onChange={(e) =>
                    setStatusCheckCode(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32)
                    )
                  }
                  placeholder={
                    isEn
                      ? 'Enter your applied code (e.g. RAHIM99)'
                      : 'আপনার আবেদনকৃত কোড লিখুন (যেমন: RAHIM99)'
                  }
                  className="flex-1 h-10 rounded-lg bg-[#0A0E17] border border-white/15 px-3 text-xs font-mono font-bold text-amber-200 placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  disabled={checkingAffStatus || statusCheckCode.trim().length < 2}
                  onClick={() => {
                    playClickSound();
                    handleCheckAffiliateStatus();
                  }}
                  className="px-3.5 h-10 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {checkingAffStatus ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>{isEn ? 'Check' : 'যাচাই'}</span>
                </button>
              </div>

              {savedSubmission && (
                <div className="text-[11px] text-slate-400">
                  {isEn ? 'Latest application: ' : 'সর্বশেষ আবেদন: '}
                  <strong className="text-slate-200">{savedSubmission.applicantName}</strong> ·{' '}
                  {isEn ? 'Code: ' : 'কোড: '}
                  <span className="font-mono font-bold text-amber-300">
                    {savedSubmission.desiredCode}
                  </span>{' '}
                  ({savedSubmission.submittedAt})
                </div>
              )}

              {statusCheckCode.trim().length >= 2 && statusCheckResult && (
                statusCheckResult.exists && statusCheckResult.active ? (
                  <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/35 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2 text-emerald-300 font-black text-xs sm:text-sm">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isEn
                          ? 'Approved! Your Affiliate Code & Link are now ACTIVE!'
                          : 'অভিনন্দন! আপনার এফিলিয়েট কোড ও লিংক সক্রিয় হয়েছে!'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-[#0A0E17] border border-emerald-500/25 rounded-lg px-3 py-2">
                      <div className="text-xs">
                        <span className="text-slate-400">
                          {isEn ? 'Active Code: ' : 'সক্রিয় কোড: '}
                        </span>
                        <span className="font-mono font-black text-amber-300">
                          {statusCheckResult.code}
                        </span>
                        {statusCheckResult.bonusAmount > 0 && (
                          <span className="ml-2 text-[11px] font-bold text-emerald-300">
                            {isEn
                              ? `(Signup Bonus: ৳${statusCheckResult.bonusAmount})`
                              : `(সাইনআপ বোনাস: ৳${statusCheckResult.bonusAmount})`}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyText('aff_code', statusCheckResult.code)}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedKey === 'aff_code' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />{' '}
                            {isEn ? 'Copied' : 'কপি হয়েছে'}
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> {isEn ? 'Copy Code' : 'কোড কপি'}
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-1.5 bg-[#0A0E17] border border-emerald-500/25 rounded-lg px-3 py-2">
                      <div className="text-[11px] text-slate-400">
                        {isEn ? 'Your Referral Link:' : 'আপনার রেফারেল লিংক:'}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-emerald-200 truncate">
                          {activeReferralDisplay}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyText('aff_link', activeReferralLink)}
                          className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedKey === 'aff_link' ? (
                            <>
                              <Check className="w-3 h-3" /> {isEn ? 'Copied' : 'কপি হয়েছে'}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> {isEn ? 'Copy Link' : 'লিংক কপি'}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : statusCheckResult.exists && !statusCheckResult.active ? (
                  <div className="rounded-xl bg-amber-500/12 border border-amber-400/30 p-3 flex items-start gap-2 text-xs text-amber-200 font-bold">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {isEn ? (
                        <>
                          Code <strong className="font-mono">{statusCheckResult.code}</strong> is
                          currently paused by admin.
                        </>
                      ) : (
                        <>
                          কোড <strong className="font-mono">{statusCheckResult.code}</strong>{' '}
                          বর্তমানে অ্যাডমিন কর্তৃক সাময়িকভাবে বন্ধ রাখা হয়েছে।
                        </>
                      )}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3 flex items-start gap-2 text-xs text-amber-200">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-black text-amber-300">
                        {isEn
                          ? 'Pending Admin Approval'
                          : 'অ্যাডমিন অনুমোদনের জন্য অপেক্ষমাণ'}
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {isEn
                          ? 'Your referral code and link will become active once approved by the admin. After approval, click "Check" above to copy your link.'
                          : 'অ্যাডমিন প্যানেল থেকে আপনার আবেদনটি এপ্রুভ করলে তবেই রেফারেল কোড ও লিংক সক্রিয় হবে। অনুমোদনের পর উপরের "যাচাই" বাটনে ক্লিক করে আপনার লিংক কপি করতে পারবেন।'}
                      </p>
                    </div>
                  </div>
                )
              )}
            </div>

            {/* Affiliate Application Form */}
            {showNewAffForm ? (
              <form onSubmit={handleAffiliateSubmit} className="space-y-3.5">
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-200 leading-relaxed">
                  {isEn ? (
                    <>
                      <strong>Important:</strong> After submitting this form, your referral code
                      and link will be activated once the admin reviews and{' '}
                      <strong>approves</strong> your application.
                    </>
                  ) : (
                    <>
                      <strong>গুরুত্বপূর্ণ:</strong> ফর্মটি পূরণ করে জমা দেওয়ার পর অ্যাডমিন আপনার
                      তথ্য যাচাই করে অ্যাডমিন প্যানেল থেকে আবেদনটি <strong>এপ্রুভ</strong> করলেই
                      কেবল আপনার রেফারেল কোড ও লিংক সক্রিয় হবে।
                    </>
                  )}
                </div>

                {affError && (
                  <div className="p-3 rounded-lg bg-rose-950/90 border border-rose-500/60 text-rose-200 text-xs font-bold text-center">
                    {affError}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    {isEn ? 'Full Name *' : 'আপনার পূর্ণ নাম *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder={isEn ? 'e.g. Md. Rahim Uddin' : 'যেমন: মো. রহিম উদ্দিন'}
                    className="w-full h-11 bg-white text-slate-900 placeholder-slate-400 rounded-md px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    {isEn ? 'Mobile Number *' : 'মোবাইল নম্বর *'}
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={32}
                    value={affPhone}
                    onChange={(e) => setAffPhone(e.target.value)}
                    placeholder={isEn ? 'e.g. 017XXXXXXXX' : 'যেমন: 017XXXXXXXX'}
                    className="w-full h-11 bg-white text-slate-900 placeholder-slate-400 rounded-md px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    {isEn ? 'Desired Referral Code *' : 'পছন্দের রেফারেল কোড *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={desiredCode}
                    onChange={(e) =>
                      setDesiredCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                      )
                    }
                    placeholder={isEn ? 'e.g. RAHIM99 or VIP2025' : 'যেমন: RAHIM99 বা VIP2025'}
                    className="w-full h-11 bg-white text-slate-900 placeholder-slate-400 rounded-md px-3.5 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  {normalizedDesiredCode.length >= 2 && (
                    <div className="text-[11px] font-bold">
                      {checkingDesiredCode ? (
                        <span className="text-slate-400">
                          {isEn
                            ? 'Checking code availability...'
                            : 'কোড অ্যাভেইলেবিলিটি চেক হচ্ছে...'}
                        </span>
                      ) : desiredCodeLookup?.exists ? (
                        <span className="text-rose-400">
                          {isEn
                            ? 'This code is already taken — please choose another code.'
                            : 'এই কোডটি ইতিমধ্যে সিস্টেমে রয়েছে — অনুগ্রহ করে অন্য কোড লিখুন।'}
                        </span>
                      ) : (
                        <span className="text-emerald-300">
                          {isEn
                            ? `Code (${normalizedDesiredCode}) is available!`
                            : `কোডটি (${normalizedDesiredCode}) আবেদনের জন্য অ্যাভেইলেবল!`}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    {isEn
                      ? 'Telegram / WhatsApp / Contact (Optional)'
                      : 'টেলিগ্রাম / হোয়াটসঅ্যাপ নম্বর বা ইউজারনেম (ঐচ্ছিক)'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={contactChannel}
                    onChange={(e) => setContactChannel(e.target.value)}
                    placeholder={
                      isEn
                        ? 'e.g. @rahim_tg or WhatsApp 017...'
                        : 'যেমন: @rahim_tg বা WhatsApp 017...'
                    }
                    className="w-full h-11 bg-white text-slate-900 placeholder-slate-400 rounded-md px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    {isEn
                      ? 'Promotion Details (Facebook Page, YouTube, Group, etc.)'
                      : 'প্রোমোশন ও প্রয়োজনীয় তথ্য (ফেসবুক পেজ, ইউটিউব, টেলিগ্রাম গ্রুপ ইত্যাদি)'}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={promotionInfo}
                    onChange={(e) => setPromotionInfo(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Tell us how you will promote and invite new players...'
                        : 'আপনি কিভাবে রেফার করবেন বা কোথায় প্রোমোশন চালাবেন সে সম্পর্কে লিখুন...'
                    }
                    className="w-full rounded-md bg-white text-slate-900 placeholder-slate-400 p-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={affSubmitting}
                  className="w-full h-12 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black rounded-md text-sm shadow-lg shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer"
                >
                  {affSubmitting
                    ? isEn
                      ? 'Submitting Application...'
                      : 'আবেদন পাঠানো হচ্ছে...'
                    : isEn
                      ? 'Submit Affiliate Application'
                      : 'রেফারেল ও এফিলিয়েট আবেদন জমা দিন'}
                </button>
              </form>
            ) : (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setShowNewAffForm(true);
                  }}
                  className="px-4 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  {isEn ? 'Submit Another Application' : 'আরেকটি নতুন আবেদন জমা দিন'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
