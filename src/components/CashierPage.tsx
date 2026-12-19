import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ChevronDown,
  ClipboardPaste,
  Landmark,
  RefreshCw,
} from 'lucide-react';
import { PaymentMethod, Transaction, UserProfile, SiteSettings } from '../types';
import { playClickSound, playSuccessSound, playErrorSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface CashierPageProps {
  mode: 'deposit' | 'withdraw';
  onSwitchMode: (mode: 'deposit' | 'withdraw') => void;
  user: UserProfile | null;
  transactions: Transaction[];
  siteSettings: SiteSettings;
  onDepositSubmit: (
    amount: number,
    method: PaymentMethod,
    senderPhone: string,
    trxId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onWithdrawSubmit: (
    amount: number,
    method: PaymentMethod,
    receiverPhone: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenAuth: () => void;
  onBackHome: () => void;
}

const METHOD_NUMBER_COLORS: Record<PaymentMethod, string> = {
  বিকাশ: '#FF4D97',
  নগদ: '#FF8A3D',
  রকেট: '#C084FC',
  উপায়: '#38BDF8',
  ব্যাংক: '#34D399',
};

const DEFAULT_DEPOSIT_TITLE_BN = 'টাকা জমা দিন (ডিপোজিট)';
const DEFAULT_DEPOSIT_NOTICE_BN =
  'টাকা পাঠানোর আগে পেমেন্ট নাম্বারটি সতর্কতার সাথে যাচাই করুন। পেমেন্ট সম্পন্ন হবার পর, যাচাইকরণের জন্য নিচে আপনার লেনদেনের তথ্য জমা দিন।';
const DEFAULT_WITHDRAW_TITLE_BN = 'টাকা উত্তোলন (উইথড্র)';
const DEFAULT_WITHDRAW_NOTICE_BN =
  'আপনার একাউন্ট থেকে উত্তোলনের জন্য নিচের ফর্মটি সঠিক তথ্য দিয়ে পূরণ করে সাবমিট করুন।';

const normalizeText = (value?: string) => (value || '').replace(/\s+/g, ' ').trim();

const MethodLogo: React.FC<{ method: PaymentMethod }> = ({ method }) => {
  if (method === 'বিকাশ') {
    return (
      <div className="w-11 h-11 rounded-xl bg-[#E2136E] flex items-center justify-center shrink-0 shadow-sm">
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none" aria-hidden="true">
          <path d="M16 5L11.5 14.5L18.5 17.2L16 5Z" fill="#FFFFFF" />
          <path d="M11.5 14.5L7 23L18.5 17.2L11.5 14.5Z" fill="#FDE2EE" />
          <path d="M18.5 17.2L26 11.5L16 5L18.5 17.2Z" fill="#F9B8D4" />
          <path d="M18.5 17.2L21.5 27L11.5 14.5L18.5 17.2Z" fill="#FFFFFF" opacity="0.92" />
        </svg>
      </div>
    );
  }
  if (method === 'নগদ') {
    return (
      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#F7941D] to-[#D9381E] flex items-center justify-center shrink-0 shadow-sm">
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none" aria-hidden="true">
          <circle cx="16" cy="17" r="8.5" stroke="#FFFFFF" strokeWidth="2.4" />
          <path
            d="M12.5 20V13.5L19.5 20V13.5"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M16 5.5C17.2 6.8 17.6 8.2 16 9.3C14.4 8.2 14.8 6.8 16 5.5Z" fill="#FFF3C4" />
        </svg>
      </div>
    );
  }
  if (method === 'রকেট') {
    return (
      <div className="w-11 h-11 rounded-xl bg-[#8C3494] flex items-center justify-center shrink-0 shadow-sm">
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none" aria-hidden="true">
          <path
            d="M16 5C19.8 8.2 21.5 13 21.5 17.5L16 21.5L10.5 17.5C10.5 13 12.2 8.2 16 5Z"
            fill="#FFFFFF"
          />
          <circle cx="16" cy="13.5" r="2.2" fill="#8C3494" />
          <path d="M10.5 17.5L7.5 21.5L12 20L10.5 17.5Z" fill="#E9D5FF" />
          <path d="M21.5 17.5L24.5 21.5L20 20L21.5 17.5Z" fill="#E9D5FF" />
          <path d="M14 22.5L16 27L18 22.5H14Z" fill="#FDE68A" />
        </svg>
      </div>
    );
  }
  if (method === 'উপায়') {
    return (
      <div className="w-11 h-11 rounded-xl bg-[#0077C8] flex items-center justify-center shrink-0 shadow-sm">
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none" aria-hidden="true">
          <path
            d="M10 9V17.2C10 20.6 12.7 23.2 16 23.2C19.3 23.2 22 20.6 22 17.2V9"
            stroke="#FFD200"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="22" cy="9" r="2" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }
  return (
    <div className="w-11 h-11 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0 shadow-sm">
      <Landmark className="w-5 h-5 text-white" />
    </div>
  );
};

export const CashierPage: React.FC<CashierPageProps> = ({
  mode,
  user,
  transactions,
  siteSettings,
  onDepositSubmit,
  onWithdrawSubmit,
  onOpenAuth,
  onBackHome,
}) => {
  const { isEn } = useLanguage();

  const formatAccountType = (type: string) => {
    if (isEn) return type;
    const t = type.toLowerCase();
    if (t === 'personal') return 'পার্সোনাল';
    if (t === 'merchant') return 'মার্চেন্ট';
    return 'এজেন্ট';
  };

  const allMethods: {
    id: PaymentMethod;
    labelEn: string;
    number: string;
    accountType: string;
    enabled: boolean;
  }[] = [
    {
      id: 'বিকাশ',
      labelEn: 'bKash',
      number: siteSettings.bkashNumber,
      accountType: siteSettings.bkashAccountType || 'Agent',
      enabled: siteSettings.bkashEnabled,
    },
    {
      id: 'নগদ',
      labelEn: 'Nagad',
      number: siteSettings.nagadNumber,
      accountType: siteSettings.nagadAccountType || 'Agent',
      enabled: siteSettings.nagadEnabled,
    },
    {
      id: 'রকেট',
      labelEn: 'Rocket',
      number: siteSettings.rocketNumber,
      accountType: siteSettings.rocketAccountType || 'Agent',
      enabled: siteSettings.rocketEnabled,
    },
    {
      id: 'উপায়',
      labelEn: 'Upay',
      number: siteSettings.upayNumber,
      accountType: siteSettings.upayAccountType || 'Agent',
      enabled: siteSettings.upayEnabled,
    },
    {
      id: 'ব্যাংক',
      labelEn: 'Bank',
      number: siteSettings.bankAccountInfo || '',
      accountType: siteSettings.bankAccountType || 'Merchant',
      enabled: Boolean(siteSettings.bankEnabled),
    },
  ];

  const enabledMethods = allMethods.filter((m) => m.enabled);
  const activeMethods = enabledMethods.length > 0 ? enabledMethods : allMethods.slice(0, 4);

  const preferredDefault =
    siteSettings.defaultPaymentMethod &&
    activeMethods.some((m) => m.id === siteSettings.defaultPaymentMethod)
      ? siteSettings.defaultPaymentMethod
      : activeMethods[0].id;

  const [method, setMethod] = useState<PaymentMethod>(preferredDefault);
  const [amount, setAmount] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [trxId, setTrxId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submittingRef = useRef<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!activeMethods.some((m) => m.id === method)) {
      setMethod(preferredDefault);
    }
  }, [siteSettings]);

  const selectedMethodObj = activeMethods.find((m) => m.id === method) || activeMethods[0];
  const selectedMethodLabel = isEn ? selectedMethodObj.labelEn : selectedMethodObj.id;
  const selectedNumberColor = METHOD_NUMBER_COLORS[selectedMethodObj.id];

  const rawDepositTitle = normalizeText(siteSettings.depositTitle);
  const rawWithdrawTitle = normalizeText(siteSettings.withdrawTitle);
  const rawDepositNotice = normalizeText(siteSettings.depositNotice);
  const rawWithdrawNotice = normalizeText(siteSettings.withdrawNotice);

  const resolvedDepositTitle =
    !rawDepositTitle || rawDepositTitle === normalizeText(DEFAULT_DEPOSIT_TITLE_BN)
      ? isEn
        ? 'SUBMIT Deposit Request'
        : DEFAULT_DEPOSIT_TITLE_BN
      : rawDepositTitle;

  const resolvedWithdrawTitle =
    !rawWithdrawTitle || rawWithdrawTitle === normalizeText(DEFAULT_WITHDRAW_TITLE_BN)
      ? isEn
        ? 'SUBMIT Withdrawal Request'
        : DEFAULT_WITHDRAW_TITLE_BN
      : rawWithdrawTitle;

  const isCustomDepositNotice =
    Boolean(rawDepositNotice) &&
    rawDepositNotice.replace(/।+$/, '') !== normalizeText(DEFAULT_DEPOSIT_NOTICE_BN).replace(/।+$/, '');
  const isCustomWithdrawNotice =
    Boolean(rawWithdrawNotice) &&
    rawWithdrawNotice.replace(/।+$/, '') !== normalizeText(DEFAULT_WITHDRAW_NOTICE_BN).replace(/।+$/, '');

  const activeBannerUrl =
    mode === 'deposit'
      ? siteSettings.depositBannerUrl?.trim()
      : siteSettings.withdrawBannerUrl?.trim();
  const activeNoticeText =
    mode === 'deposit'
      ? isCustomDepositNotice
        ? rawDepositNotice
        : ''
      : isCustomWithdrawNotice
        ? rawWithdrawNotice
        : '';

  const isModeDisabled =
    (mode === 'deposit' && !siteSettings.depositsEnabled) ||
    (mode === 'withdraw' && !siteSettings.withdrawalsEnabled);

  const handleCopyNumber = () => {
    if (!selectedMethodObj.number) return;
    navigator.clipboard?.writeText(selectedMethodObj.number);
    playClickSound();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePasteTrxId = async () => {
    try {
      const clip = await navigator.clipboard?.readText();
      if (clip) {
        playClickSound();
        setTrxId(clip.trim().slice(0, 64));
      }
    } catch {
      // Clipboard read may be blocked by browser permissions
    }
  };

  const handleMethodChange = (nextMethod: PaymentMethod) => {
    playClickSound();
    setMethod(nextMethod);
    setCopied(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setFeedback(null);

    if (!user) {
      playErrorSound();
      onOpenAuth();
      return;
    }

    if (isModeDisabled) {
      playErrorSound();
      setFeedback({
        type: 'err',
        text:
          mode === 'deposit'
            ? isEn
              ? 'Deposits are temporarily paused by admin.'
              : 'ডিপোজিট সাময়িকভাবে বন্ধ রয়েছে। কিছুক্ষণ পর চেষ্টা করুন।'
            : isEn
              ? 'Withdrawals are temporarily paused by admin.'
              : 'উইথড্র সাময়িকভাবে বন্ধ রয়েছে। কিছুক্ষণ পর চেষ্টা করুন।',
      });
      return;
    }

    const numAmount = Number(amount);
    if (mode === 'deposit') {
      if (!Number.isFinite(numAmount) || numAmount < siteSettings.minDeposit) {
        playErrorSound();
        setFeedback({
          type: 'err',
          text: isEn
            ? `Minimum deposit is ৳${siteSettings.minDeposit}.`
            : `সর্বনিম্ন ডিপোজিট ৳${siteSettings.minDeposit} টাকা।`,
        });
        return;
      }
      if (numAmount > siteSettings.maxDeposit) {
        playErrorSound();
        setFeedback({
          type: 'err',
          text: isEn
            ? `Maximum deposit per request is ৳${siteSettings.maxDeposit}.`
            : `একবারে সর্বোচ্চ ডিপোজিট ৳${siteSettings.maxDeposit} টাকা।`,
        });
        return;
      }
    } else {
      if (!Number.isFinite(numAmount) || numAmount < siteSettings.minWithdraw) {
        playErrorSound();
        setFeedback({
          type: 'err',
          text: isEn
            ? `Minimum withdrawal is ৳${siteSettings.minWithdraw}.`
            : `সর্বনিম্ন উইথড্র ৳${siteSettings.minWithdraw} টাকা।`,
        });
        return;
      }
    }

    const cleanPhone = phone.trim();
    if (cleanPhone.length < 6) {
      playErrorSound();
      setFeedback({
        type: 'err',
        text: isEn ? 'Please enter a valid mobile number.' : 'সঠিক মোবাইল নম্বর প্রদান করুন।',
      });
      return;
    }

    const cleanTrxId = trxId.trim();
    if (mode === 'deposit') {
      if (cleanTrxId) {
        const duplicateTrx = transactions.some(
          (t) =>
            t.type === 'DEPOSIT' &&
            t.trxId &&
            t.trxId.trim().toLowerCase() === cleanTrxId.toLowerCase()
        );
        if (duplicateTrx) {
          playErrorSound();
          setFeedback({
            type: 'err',
            text: isEn
              ? 'This TrxID has already been submitted.'
              : 'এই ট্রানজেকশন আইডি (TrxID) দিয়ে আগেই রিকোয়েস্ট পাঠানো হয়েছে!',
          });
          return;
        }
      }
    } else if (user.balance < numAmount) {
      playErrorSound();
      setFeedback({
        type: 'err',
        text: isEn
          ? `Your current balance is ৳${user.balance.toFixed(0)} — cannot withdraw more than available balance.`
          : `আপনার বর্তমান ব্যালেন্স ৳${user.balance.toFixed(0)} — এর বেশি উত্তোলন করা যাবে না।`,
      });
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (mode === 'deposit') {
        const res = await onDepositSubmit(numAmount, method, cleanPhone, cleanTrxId);
        if (res.ok) {
          playSuccessSound();
          setFeedback({
            type: 'ok',
            text: isEn
              ? `৳${numAmount} deposit request${cleanTrxId ? ` (TrxID: ${cleanTrxId})` : ''} submitted! Balance will be added after verification.`
              : `৳${numAmount} ডিপোজিট রিকোয়েস্ট${cleanTrxId ? ` (TrxID: ${cleanTrxId})` : ''} পাঠানো হয়েছে! অ্যাডমিন যাচাই করে ব্যালেন্স যুক্ত করবেন।`,
          });
          setAmount('');
          setPhone('');
          setTrxId('');
        } else {
          playErrorSound();
          setFeedback({
            type: 'err',
            text: res.error || (isEn ? 'Deposit request failed.' : 'ডিপোজিট পাঠানো যায়নি।'),
          });
        }
      } else {
        const res = await onWithdrawSubmit(numAmount, method, cleanPhone);
        if (res.ok) {
          playSuccessSound();
          setFeedback({
            type: 'ok',
            text: isEn
              ? `৳${numAmount} withdrawal request submitted successfully!`
              : `৳${numAmount} উইথড্র আবেদন সফলভাবে জমা হয়েছে!`,
          });
          setAmount('');
          setPhone('');
        } else {
          playErrorSound();
          setFeedback({
            type: 'err',
            text: res.error || (isEn ? 'Withdrawal request failed.' : 'উইথড্র আবেদন জমা হয়নি।'),
          });
        }
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Top Server Verification / Username Banner (exact WITH_267ccf58.JPG style in dark site theme) */}
      <div className="bg-emerald-950/60 border border-emerald-400/25 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-[11px] font-semibold text-emerald-300">
              {user
                ? isEn
                  ? 'Account verification completed'
                  : 'সার্ভার ভেরিফিকেশন সম্পন্ন হয়েছে'
                : isEn
                  ? 'Login required to continue'
                  : 'লেনদেন করতে লগইন প্রয়োজন'}
            </div>
            <div className="text-sm font-black text-white truncate mt-0.5">
              {user ? (
                <>
                  <span>{isEn ? 'Username: ' : 'ইউজারনেম: '}</span>
                  <span className="text-amber-300">{user.name}</span>
                  <span className="text-xs font-bold text-slate-300 ml-2 tabular-nums">
                    · ৳{user.balance.toFixed(2)}
                  </span>
                </>
              ) : (
                <span className="text-amber-200">
                  {isEn ? 'Please sign in to your account' : 'অনুগ্রহ করে আপনার একাউন্টে লগইন করুন'}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            playClickSound();
            if (user) {
              onBackHome();
            } else {
              onOpenAuth();
            }
          }}
          className="min-h-[36px] px-3.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
          <span>
            {user
              ? isEn
                ? 'Back to Home'
                : 'পরিবর্তন করুন'
              : isEn
                ? 'Login'
                : 'লগইন করুন'}
          </span>
        </button>
      </div>

      {/* Admin Custom Banner / Notice */}
      {(activeBannerUrl || activeNoticeText) && (
        <div className="bg-[#121826] border border-amber-500/25 rounded-2xl overflow-hidden shadow-md">
          {activeBannerUrl && (
            <img
              src={activeBannerUrl}
              alt={mode === 'deposit' ? 'Deposit banner' : 'Withdraw banner'}
              referrerPolicy="no-referrer"
              className="w-full max-h-44 object-cover border-b border-white/10"
            />
          )}
          {activeNoticeText && (
            <div className="px-4 py-3 text-xs font-bold text-amber-200 bg-amber-500/10">
              {activeNoticeText}
            </div>
          )}
        </div>
      )}

      {isModeDisabled && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {mode === 'deposit'
              ? isEn
                ? 'Deposits are temporarily paused by admin. Please try again later.'
                : 'ডিপোজিট সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'
              : isEn
                ? 'Withdrawals are temporarily paused by admin. Please try again later.'
                : 'উইথড্র সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'}
          </span>
        </div>
      )}

      {/* ==================== DEPOSIT LAYOUT (exact DIPO_2188ebbd.JPG structure) ==================== */}
      {mode === 'deposit' ? (
        <div className="space-y-4">
          {/* Card 1: SUBMIT Deposit Request */}
          <div className="bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-6 shadow-lg space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center shrink-0">
                1
              </span>
              <h1 className="text-base sm:text-lg font-black text-white">
                {resolvedDepositTitle}
              </h1>
            </div>

            {/* Inner Payment Info Box */}
            <div className="bg-[#0A0E17] border border-white/10 rounded-xl p-4 sm:p-5 space-y-4">
              {/* Payment Method Select */}
              <div className="space-y-1.5">
                <label
                  htmlFor="deposit-top-method"
                  className="text-xs font-semibold text-slate-300"
                >
                  {isEn ? 'Payment Method' : 'পেমেন্ট মেথড'}
                </label>
                <div className="relative">
                  <select
                    id="deposit-top-method"
                    value={method}
                    onChange={(e) => handleMethodChange(e.target.value as PaymentMethod)}
                    className="w-full h-11 rounded-xl bg-[#121826] border border-white/15 pl-3.5 pr-10 text-sm font-bold text-white appearance-none focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    {activeMethods.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#121826] text-white">
                        {isEn ? m.labelEn : m.id}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Account Type */}
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-slate-400">
                  {isEn ? 'Account Type' : 'একাউন্ট টাইপ'}
                </div>
                <div className="text-sm font-black text-white">
                  {formatAccountType(selectedMethodObj.accountType)}
                </div>
              </div>

              {/* Payment Number + Method Icon + COPY button */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-400">
                  {isEn ? 'Payment Number' : 'পেমেন্ট নম্বর'}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <MethodLogo method={selectedMethodObj.id} />
                  <div
                    className="font-mono font-black text-xl sm:text-2xl tracking-wide tabular-nums break-all"
                    style={{ color: selectedNumberColor }}
                  >
                    {selectedMethodObj.number || (isEn ? 'Not set' : 'নম্বর সেট করা হয়নি')}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyNumber}
                    disabled={!selectedMethodObj.number}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#1F2937] hover:bg-[#374151] border border-white/15 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 uppercase tracking-wide"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{isEn ? 'COPIED' : 'কপি হয়েছে'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-amber-300" />
                        <span>{isEn ? 'COPY' : 'কপি'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Important Yellow/Amber Notice Box */}
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 px-4 py-3 text-xs text-amber-100 leading-relaxed space-y-1">
              <p>
                <span className="font-black text-amber-300">
                  {isEn ? 'Important: ' : 'গুরুত্বপূর্ণ: '}
                </span>
                {isEn
                  ? 'Carefully verify the payment number before sending money. After completing your payment, submit your transaction details below for verification.'
                  : 'টাকা পাঠানোর আগে পেমেন্ট নাম্বারটি সতর্কতার সাথে যাচাই করুন। পেমেন্ট সম্পন্ন হবার পর, যাচাইকরণের জন্য নিচে আপনার লেনদেনের তথ্য জমা দিন।'}
              </p>
              <p className="font-semibold text-amber-200/90 tabular-nums">
                {isEn
                  ? `Minimum Deposit: ৳${siteSettings.minDeposit} · Maximum: ৳${siteSettings.maxDeposit}`
                  : `সর্বনিম্ন ডিপোজিট: ৳${siteSettings.minDeposit} · সর্বোচ্চ: ৳${siteSettings.maxDeposit}`}
              </p>
            </div>
          </div>

          {/* Card 2: Submit Transaction */}
          <form
            onSubmit={handleSubmit}
            className="bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-6 shadow-lg space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center shrink-0">
                2
              </span>
              <h2 className="text-base sm:text-lg font-black text-white">
                {isEn ? 'Submit Transaction' : 'ট্রানজেকশন জমা দিন'}
              </h2>
            </div>

            {/* Gaming Username */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="deposit-username"
                  className="text-xs font-semibold text-slate-300"
                >
                  {isEn ? 'Gaming Username *' : 'গেমিং ইউজারনেম *'}
                </label>
                {user && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Verified' : 'ভেরিফায়েড'}</span>
                  </span>
                )}
              </div>
              <input
                id="deposit-username"
                type="text"
                readOnly
                value={user?.name || ''}
                onClick={() => {
                  if (!user) onOpenAuth();
                }}
                placeholder={isEn ? 'Login to auto-fill username' : 'ইউজারনেম পেতে লগইন করুন'}
                className={`w-full h-11 rounded-xl bg-[#0A0E17] border px-3.5 text-sm font-bold focus:outline-none ${
                  user
                    ? 'border-emerald-400/45 text-white cursor-default'
                    : 'border-white/15 text-slate-400 cursor-pointer'
                }`}
              />
            </div>

            {/* Payment Method * */}
            <div className="space-y-1.5">
              <label
                htmlFor="deposit-form-method"
                className="text-xs font-semibold text-slate-300"
              >
                {isEn ? 'Payment Method *' : 'পেমেন্ট মেথড *'}
              </label>
              <div className="relative">
                <select
                  id="deposit-form-method"
                  value={method}
                  onChange={(e) => handleMethodChange(e.target.value as PaymentMethod)}
                  className="w-full h-11 rounded-xl bg-[#0A0E17] border border-white/15 pl-3.5 pr-10 text-sm font-bold text-white appearance-none focus:outline-none focus:border-amber-400 cursor-pointer"
                >
                  {activeMethods.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[#121826] text-white">
                      {isEn ? m.labelEn : m.id}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Deposit Amount * */}
            <div className="space-y-1.5">
              <label htmlFor="deposit-amount" className="text-xs font-semibold text-slate-300">
                {isEn ? 'Deposit Amount *' : 'ডিপোজিট অ্যামাউন্ট *'}
              </label>
              <input
                id="deposit-amount"
                type="number"
                inputMode="decimal"
                min={siteSettings.minDeposit}
                max={siteSettings.maxDeposit}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={isEn ? 'e.g. 1000' : 'যেমন: ১০০০'}
                className="w-full h-11 rounded-xl bg-[#0A0E17] border border-white/15 px-3.5 text-sm font-bold text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Sender Number * */}
            <div className="space-y-1.5">
              <label htmlFor="deposit-sender" className="text-xs font-semibold text-slate-300">
                {isEn ? 'Sender Number *' : 'প্রেরক নম্বর (Sender Number) *'}
              </label>
              <input
                id="deposit-sender"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={
                  isEn
                    ? 'Number you sent money from'
                    : `যে ${selectedMethodLabel} নম্বর থেকে টাকা পাঠিয়েছেন`
                }
                className="w-full h-11 rounded-xl bg-[#0A0E17] border border-white/15 px-3.5 text-sm font-bold text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Transaction ID (TrxID) - Optional */}
            <div className="space-y-1.5">
              <label htmlFor="deposit-trxid" className="text-xs font-semibold text-slate-300">
                {isEn
                  ? 'Transaction ID (TrxID) (Optional)'
                  : 'ট্রানজেকশন আইডি (TrxID) (ঐচ্ছিক)'}
              </label>
              <div className="flex gap-2">
                <input
                  id="deposit-trxid"
                  type="text"
                  maxLength={64}
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder={isEn ? 'e.g. BHG7X92KLP' : 'যেমন: BHG7X92KLP'}
                  className="flex-1 min-w-0 h-11 rounded-xl bg-[#0A0E17] border border-white/15 px-3.5 text-sm font-mono font-bold text-amber-200 placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handlePasteTrxId}
                  className="min-h-[44px] px-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                  title={isEn ? 'Paste TrxID' : 'TrxID পেস্ট করুন'}
                >
                  <ClipboardPaste className="w-4 h-4 text-amber-300" />
                  <span className="hidden sm:inline">{isEn ? 'Paste' : 'পেস্ট'}</span>
                </button>
              </div>
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                }`}
              >
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isModeDisabled || isSubmitting}
              className="w-full min-h-[48px] bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-105 disabled:opacity-50 text-slate-950 font-black rounded-xl text-sm tracking-wide uppercase shadow-lg shadow-amber-500/20 cursor-pointer transition-all"
            >
              {isSubmitting
                ? isEn
                  ? 'SUBMITTING...'
                  : 'অপেক্ষা করুন...'
                : !user
                  ? isEn
                    ? 'LOGIN TO SUBMIT DEPOSIT'
                    : 'লগইন করে ডিপোজিট করুন'
                  : isEn
                    ? 'SUBMIT DEPOSIT REQUEST'
                    : 'ডিপোজিট রিকোয়েস্ট জমা দিন'}
            </button>
          </form>
        </div>
      ) : (
        /* ==================== WITHDRAW LAYOUT (exact WITH_267ccf58.JPG structure) ==================== */
        <form
          onSubmit={handleSubmit}
          className="bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-6 shadow-lg space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center shrink-0">
              1
            </span>
            <h1 className="text-base sm:text-lg font-black text-white">
              {resolvedWithdrawTitle}
            </h1>
          </div>

          {/* Instruction Banner (emerald tint matching screenshot) */}
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-4 py-3 text-xs text-emerald-100 leading-relaxed">
            <span className="font-black text-emerald-300">
              {isEn ? 'Instructions: ' : 'নির্দেশনা: '}
            </span>
            {isEn
              ? 'Please fill out the form below accurately to submit a withdrawal request from your account.'
              : 'আপনার একাউন্ট থেকে উত্তোলনের জন্য নিচের ফর্মটি সঠিক তথ্য দিয়ে পূরণ করে সাবমিট করুন।'}
          </div>

          {/* 2x2 Grid Form Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Top-left: Gaming Username * */}
            <div className="space-y-1.5">
              <label htmlFor="withdraw-username" className="text-xs font-semibold text-slate-300">
                {isEn ? 'Gaming Username *' : 'গেমিং ইউজারনেম *'}
              </label>
              <input
                id="withdraw-username"
                type="text"
                readOnly
                value={user?.name || ''}
                onClick={() => {
                  if (!user) onOpenAuth();
                }}
                placeholder={isEn ? 'Login to auto-fill username' : 'ইউজারনেম পেতে লগইন করুন'}
                className={`w-full h-11 rounded-xl bg-[#0A0E17] border px-3.5 text-sm font-bold focus:outline-none ${
                  user
                    ? 'border-white/15 text-white cursor-default'
                    : 'border-white/15 text-slate-400 cursor-pointer'
                }`}
              />
            </div>

            {/* Top-right: Withdrawal Amount * */}
            <div className="space-y-1.5">
              <label htmlFor="withdraw-amount" className="text-xs font-semibold text-slate-300">
                {isEn ? 'Withdrawal Amount *' : 'উত্তোলনের পরিমাণ *'}
              </label>
              <input
                id="withdraw-amount"
                type="number"
                inputMode="decimal"
                min={siteSettings.minWithdraw}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={isEn ? 'e.g. 1000' : 'যেমন: ১০০০'}
                className="w-full h-11 rounded-xl bg-[#0A0E17] border border-white/15 px-3.5 text-sm font-bold text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
              <div className="text-[11px] text-slate-400 tabular-nums">
                {isEn
                  ? `Min ৳${siteSettings.minWithdraw}${user ? ` · Balance ৳${user.balance.toFixed(0)}` : ''}`
                  : `সর্বনিম্ন ৳${siteSettings.minWithdraw}${user ? ` · ব্যালেন্স ৳${user.balance.toFixed(0)}` : ''}`}
              </div>
            </div>

            {/* Bottom-left: Receive Method * */}
            <div className="space-y-1.5">
              <label htmlFor="withdraw-method" className="text-xs font-semibold text-slate-300">
                {isEn ? 'Receive Method *' : 'পেমেন্ট মাধ্যম *'}
              </label>
              <div className="relative">
                <select
                  id="withdraw-method"
                  value={method}
                  onChange={(e) => handleMethodChange(e.target.value as PaymentMethod)}
                  className="w-full h-11 rounded-xl bg-[#0A0E17] border border-white/15 pl-3.5 pr-10 text-sm font-bold text-white appearance-none focus:outline-none focus:border-amber-400 cursor-pointer"
                >
                  {activeMethods.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[#121826] text-white">
                      {isEn ? m.labelEn : m.id}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Bottom-right: Receiving Number * */}
            <div className="space-y-1.5">
              <label htmlFor="withdraw-phone" className="text-xs font-semibold text-slate-300">
                {isEn ? 'Receiving Number *' : 'রিসিভিং নম্বর *'}
              </label>
              <input
                id="withdraw-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={isEn ? 'Where should we send money?' : 'যে নম্বরে টাকা নিতে চান'}
                className="w-full h-11 rounded-xl bg-[#0A0E17] border border-white/15 px-3.5 text-sm font-bold text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* Important Notice Box */}
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 px-4 py-3 text-xs text-amber-100 leading-relaxed">
            <span className="font-black text-amber-300">
              {isEn ? 'Important: ' : 'গুরুত্বপূর্ণ: '}
            </span>
            {isEn
              ? 'Withdrawals are processed manually. Please make sure your receiving number is accurate.'
              : 'উত্তোলন (Withdrawal) ম্যানুয়ালি প্রসেস করা হয়। দয়া করে নিশ্চিত করুন যে আপনার রিসিভিং নাম্বারটি সঠিক আছে।'}
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isModeDisabled || isSubmitting}
            className="w-full min-h-[48px] bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-105 disabled:opacity-50 text-slate-950 font-black rounded-xl text-sm tracking-wide uppercase shadow-lg shadow-amber-500/20 cursor-pointer transition-all"
          >
            {isSubmitting
              ? isEn
                ? 'SUBMITTING...'
                : 'অপেক্ষা করুন...'
              : !user
                ? isEn
                  ? 'LOGIN TO SUBMIT WITHDRAWAL'
                  : 'লগইন করে উইথড্র করুন'
                : isEn
                  ? 'SUBMIT WITHDRAWAL REQUEST'
                  : 'উইথড্র আবেদন জমা দিন'}
          </button>
        </form>
      )}
    </div>
  );
};
