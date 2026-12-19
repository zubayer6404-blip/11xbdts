import React, { useState } from 'react';
import {
  User,
  Wallet,
  Trophy,
  RefreshCw,
  LogOut,
  CircleDollarSign,
  ArrowDownToLine,
  BookOpen,
  History,
  ArrowDownLeft,
  ArrowUpRight,
  Gift,
  Gamepad2,
} from 'lucide-react';
import { ActiveTab, Transaction, UserProfile } from '../types';
import {
  fetchPlayerProfileFromFirestore,
  fetchTransactionsByIdsFromFirestore,
} from '../services/firestoreSync';
import { playClickSound, playSuccessSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface ProfileViewProps {
  user: UserProfile | null;
  transactions: Transaction[];
  onLogout: () => void;
  onOpenAuth: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  onCloudSyncComplete?: (balance: number, totalEarnings: number) => void;
  onSyncedTransactions?: (txs: Transaction[]) => void;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const toEnDigits = (value: string) =>
  value.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const toBnDigits = (value: string) =>
  value.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] ?? d);

const METHOD_EN_MAP: Record<string, string> = {
  বিকাশ: 'bKash',
  নগদ: 'Nagad',
  রকেট: 'Rocket',
  উপায়: 'Upay',
  ব্যাংক: 'Bank',
};

const formatLocalizedDate = (value: string, isEn: boolean) => {
  if (!isEn) {
    return toBnDigits(value)
      .replace(/\bToday\b/gi, 'আজ')
      .replace(/\bYesterday\b/gi, 'গতকাল');
  }
  return toEnDigits(value)
    .replace(/আজ/g, 'Today')
    .replace(/গতকাল/g, 'Yesterday')
    .replace(/সকাল/g, 'AM')
    .replace(/ভোর/g, 'AM')
    .replace(/দুপুর/g, 'PM')
    .replace(/বিকাল/g, 'PM')
    .replace(/বিকেল/g, 'PM')
    .replace(/সন্ধ্যা/g, 'PM')
    .replace(/রাত/g, 'PM');
};

const formatLocalizedCountry = (value: string, isEn: boolean) => {
  if (!isEn) return value.replace(/\bBangladesh\b/gi, 'বাংলাদেশ');
  return value.replace(/বাংলাদেশ/g, 'Bangladesh');
};

const formatLocalizedMethod = (value: string | undefined, isEn: boolean) => {
  if (!value) return '';
  return isEn ? METHOD_EN_MAP[value] || value : value;
};

const formatTxTitle = (rawTitle: string, txType: Transaction['type'], isEn: boolean) => {
  const title = (rawTitle || '')
    .replace(/অ্যাডমিন সরাসরি ডিপোজিট/g, 'ডিপোজিট')
    .replace(/অ্যাডমিন সরাসরি উইথড্র/g, 'উইথড্র')
    .trim();

  if (!title) {
    if (txType === 'DEPOSIT') return isEn ? 'Deposit' : 'ডিপোজিট';
    if (txType === 'WITHDRAW') return isEn ? 'Withdraw' : 'উইথড্র';
    if (txType === 'BONUS') return isEn ? 'Bonus' : 'বোনাস';
    return isEn ? 'Transaction' : 'লেনদেন';
  }

  if (!isEn) {
    return title
      .replace(/\bDeposit Request\b/gi, 'ডিপোজিট রিকোয়েস্ট')
      .replace(/\bWithdraw Request\b/gi, 'উইথড্র আবেদন')
      .replace(/\bDeposit\b/gi, 'ডিপোজিট')
      .replace(/\bWithdraw\b/gi, 'উইথড্র')
      .replace(/\bbKash\b/gi, 'বিকাশ')
      .replace(/\bNagad\b/gi, 'নগদ')
      .replace(/\bRocket\b/gi, 'রকেট')
      .replace(/\bUpay\b/gi, 'উপায়')
      .replace(/\bBank\b/gi, 'ব্যাংক');
  }

  return toEnDigits(title)
    .replace(/বিকাশ/g, 'bKash')
    .replace(/নগদ/g, 'Nagad')
    .replace(/রকেট/g, 'Rocket')
    .replace(/উপায়/g, 'Upay')
    .replace(/ব্যাংক/g, 'Bank')
    .replace(/ডিপোজিট রিকোয়েস্ট/g, 'Deposit Request')
    .replace(/উইথড্র আবেদন/g, 'Withdraw Request')
    .replace(/রেফারেল সাইনআপ বোনাস/g, 'Referral Signup Bonus')
    .replace(/সাইনআপ বোনাস/g, 'Signup Bonus')
    .replace(/ওয়েলকাম বোনাস/g, 'Welcome Bonus')
    .replace(/ফ্রি স্পিন বোনাস/g, 'Free Spin Bonus')
    .replace(/লুডু কিং/g, 'Ludo King')
    .replace(/ক্যারাম পুল/g, 'Carrom Pool')
    .replace(/ক্যান্ডি ক্রাশ/g, 'Candy Crush')
    .replace(/সাবওয়ে সার্ফার্স/g, 'Subway Surfers')
    .replace(/টেম্পল রান/g, 'Temple Run')
    .replace(/দাবা মাস্টার/g, 'Chess Master')
    .replace(/এভিয়েটর/g, 'Aviator')
    .replace(/চিকেন রোড/g, 'Chicken Road')
    .replace(/মাইনস ডায়মন্ড/g, 'Mines Diamond')
    .replace(/ক্রেজি টাইম/g, 'Crazy Time')
    .replace(/সুপার এইস/g, 'Super Ace')
    .replace(/ডিপোজিট/g, 'Deposit')
    .replace(/উইথড্র/g, 'Withdraw')
    .replace(/উত্তোলন/g, 'Withdraw')
    .replace(/বোনাস/g, 'Bonus')
    .replace(/কুইজ/g, 'Quiz')
    .replace(/ক্যাশআউট/g, 'Cashout')
    .replace(/এন্ট্রি ফি/g, 'Entry Fee')
    .replace(/জয়/g, 'Win')
    .replace(/পরাজয়/g, 'Loss')
    .replace(/বেট/g, 'Bet')
    .replace(/গেম/g, 'Game');
};

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  transactions,
  onLogout,
  onOpenAuth,
  setActiveTab,
  onCloudSyncComplete,
  onSyncedTransactions,
}) => {
  const { isEn } = useLanguage();
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [txFilter, setTxFilter] = useState<'ALL' | 'DEPOSIT' | 'WITHDRAW' | 'OTHER'>('ALL');

  if (!user) {
    return (
      <div className="max-w-md mx-auto bg-[#121826] border border-amber-500/25 rounded-2xl p-6 text-center space-y-4 shadow-lg">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-400 flex items-center justify-center mx-auto">
          <User className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-black text-white">
          {isEn ? 'Login to View Profile' : 'প্রোফাইল দেখতে লগইন করুন'}
        </h2>
        <p className="text-xs text-slate-400">
          {isEn
            ? 'Sign in to view your wallet balance, transactions, and gaming stats.'
            : 'আপনার ওয়ালেট ব্যালেন্স, লেনদেন এবং গেমিং পরিসংখ্যান দেখতে অ্যাকাউন্টে প্রবেশ করুন।'}
        </p>
        <button
          type="button"
          onClick={() => {
            playClickSound();
            onOpenAuth();
          }}
          className="w-full py-3.5 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black rounded-xl text-sm cursor-pointer shadow-md"
        >
          {isEn ? 'Login / Register' : 'লগইন / রেজিস্টার করুন'}
        </button>
      </div>
    );
  }

  const handleManualSync = async () => {
    setSyncing(true);
    setSyncMessage('');
    try {
      const latest = await fetchPlayerProfileFromFirestore(user.id);
      if (latest && latest.exists) {
        if (onCloudSyncComplete) {
          onCloudSyncComplete(latest.balance, latest.totalEarnings);
        }
        const txIdsToPull = [
          ...(latest.recentTxIds || []),
          ...(latest.lastTxId ? [latest.lastTxId] : []),
        ];
        if (txIdsToPull.length > 0 && onSyncedTransactions) {
          const pulled = await fetchTransactionsByIdsFromFirestore(txIdsToPull);
          if (pulled.length > 0) {
            onSyncedTransactions(pulled);
          }
        }
        playSuccessSound();
        setSyncMessage(
          isEn
            ? `Balance & history synced: ৳${latest.balance.toFixed(2)}`
            : `ব্যালেন্স ও লেনদেন হিস্টোরি সিঙ্ক হয়েছে: ৳${latest.balance.toFixed(2)}`
        );
      } else {
        setSyncMessage(isEn ? 'Cloud record is up to date.' : 'ক্লাউড রেকর্ড আপডেট রয়েছে।');
      }
    } finally {
      setSyncing(false);
    }
  };

  const userTransactions = transactions.filter((t) => t.userId === user.id);
  const depositCount = userTransactions.filter((t) => t.type === 'DEPOSIT').length;
  const withdrawCount = userTransactions.filter((t) => t.type === 'WITHDRAW').length;
  const otherCount = userTransactions.length - depositCount - withdrawCount;

  const filteredTransactions = userTransactions.filter((t) => {
    if (txFilter === 'DEPOSIT') return t.type === 'DEPOSIT';
    if (txFilter === 'WITHDRAW') return t.type === 'WITHDRAW';
    if (txFilter === 'OTHER') return t.type !== 'DEPOSIT' && t.type !== 'WITHDRAW';
    return true;
  });

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Player Header Card */}
      <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FCD34D] to-[#D97706] text-slate-950 font-black text-xl flex items-center justify-center shadow-md shadow-amber-500/20">
            {user.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-white">{user.name}</h1>
            <div className="text-xs text-slate-400">
              {formatLocalizedCountry(user.country, isEn)} · {user.phone}
            </div>
            <div className="text-[11px] text-amber-300 font-bold mt-0.5">
              {isEn
                ? `VIP Level ${user.vipLevel} · Joined: ${formatLocalizedDate(user.joinedAt, true)}`
                : `ভিআইপি লেভেল ${user.vipLevel} · যোগদান: ${user.joinedAt}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleManualSync}
            className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{isEn ? 'Sync' : 'সিঙ্ক'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClickSound();
              onLogout();
            }}
            className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isEn ? 'Logout' : 'লগআউট'}</span>
          </button>
        </div>
      </div>

      {syncMessage && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold">
          {syncMessage}
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#121826] border border-white/10 rounded-2xl p-4 shadow-md">
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5 text-amber-400" /> {isEn ? 'Current Balance' : 'বর্তমান ব্যালেন্স'}
          </div>
          <div className="text-xl font-black text-amber-300 tabular-nums mt-1">
            ৳{user.balance.toFixed(2)}
          </div>
        </div>

        <div className="bg-[#121826] border border-white/10 rounded-2xl p-4 shadow-md">
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400" /> {isEn ? 'Total Earnings' : 'সর্বমোট আয়'}
          </div>
          <div className="text-xl font-black text-emerald-400 tabular-nums mt-1">
            ৳{user.totalEarnings.toFixed(0)}
          </div>
        </div>

        <div className="bg-[#121826] border border-white/10 rounded-2xl p-4 shadow-md">
          <div className="text-xs text-slate-400">{isEn ? 'Total Games' : 'মোট খেলা'}</div>
          <div className="text-xl font-black text-white tabular-nums mt-1">
            {user.totalBetsCount} {isEn ? '' : 'টি'}
          </div>
        </div>

        <div className="bg-[#121826] border border-white/10 rounded-2xl p-4 shadow-md">
          <div className="text-xs text-slate-400">{isEn ? 'Wins / Losses' : 'জয় / পরাজয়'}</div>
          <div className="text-xl font-black text-white tabular-nums mt-1">
            {user.winsCount} / {user.lossCount}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setActiveTab('deposit');
          }}
          className="p-4 bg-[#121826] border border-white/10 hover:border-amber-400/50 rounded-2xl text-left flex items-center gap-3 shadow-md cursor-pointer transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center">
            <CircleDollarSign className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-black text-white">{isEn ? 'Deposit Funds' : 'ডিপোজিট করুন'}</div>
            <div className="text-xs text-slate-400">
              {isEn ? 'bKash, Nagad, Rocket & Upay' : 'বিকাশ, নগদ, রকেট ও উপায়'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            playClickSound();
            setActiveTab('withdraw');
          }}
          className="p-4 bg-[#121826] border border-white/10 hover:border-amber-400/50 rounded-2xl text-left flex items-center gap-3 shadow-md cursor-pointer transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center">
            <ArrowDownToLine className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-black text-white">{isEn ? 'Withdraw' : 'টাকা উত্তোলন'}</div>
            <div className="text-xs text-slate-400">
              {isEn ? 'Fast cash out request' : 'দ্রুত ক্যাশ আউট আবেদন'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            playClickSound();
            setActiveTab('quiz');
          }}
          className="p-4 bg-[#121826] border border-white/10 hover:border-amber-400/50 rounded-2xl text-left flex items-center gap-3 shadow-md cursor-pointer transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-black text-white">{isEn ? 'Play Quiz' : 'কুইজ খেলুন'}</div>
            <div className="text-xs text-slate-400">
              {isEn ? '+৳10 per right answer' : 'প্রতি সঠিক উত্তরে +৳১০'}
            </div>
          </div>
        </button>
      </div>

      {/* Transaction History Section */}
      <div className="bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                {isEn
                  ? `Transaction History (${userTransactions.length})`
                  : `লেনদেনের ইতিহাস (${userTransactions.length})`}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isEn
                  ? 'All deposits, withdrawals, bonuses, and game records'
                  : 'সকল ডিপোজিট, উইথড্র, বোনাস ও গেম লেনদেনের ইতিহাস'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                {
                  id: 'ALL',
                  label: isEn
                    ? `All (${userTransactions.length})`
                    : `সকল (${userTransactions.length})`,
                },
                {
                  id: 'DEPOSIT',
                  label: isEn ? `Deposits (${depositCount})` : `ডিপোজিট (${depositCount})`,
                },
                {
                  id: 'WITHDRAW',
                  label: isEn ? `Withdrawals (${withdrawCount})` : `উইথড্র (${withdrawCount})`,
                },
                {
                  id: 'OTHER',
                  label: isEn ? `Bonus & Games (${otherCount})` : `বোনাস ও গেম (${otherCount})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setTxFilter(tab.id);
                }}
                className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                  txFilter === tab.id
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-[#0A0E17] border border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="py-8 text-center rounded-xl bg-[#0A0E17]/70 border border-white/8 text-xs text-slate-400">
            {isEn
              ? 'No transactions found in this category yet.'
              : 'এই বিভাগে এখনো কোনো লেনদেনের রেকর্ড নেই।'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTransactions.map((tx) => {
              const isDeposit = tx.type === 'DEPOSIT';
              const isWithdraw = tx.type === 'WITHDRAW';
              const isBonus = tx.type === 'BONUS';
              const isCredit =
                tx.type === 'DEPOSIT' ||
                tx.type === 'GAME_WIN' ||
                tx.type === 'BET_WON' ||
                tx.type === 'BET_CASHOUT' ||
                tx.type === 'QUIZ_WIN' ||
                tx.type === 'BONUS';

              const statusLabel =
                tx.status === 'COMPLETED'
                  ? isEn
                    ? 'Completed'
                    : isDeposit
                      ? 'অনুমোদিত'
                      : isWithdraw
                        ? 'পরিশোধিত'
                        : 'সম্পন্ন'
                  : tx.status === 'REJECTED'
                    ? isEn
                      ? 'Rejected'
                      : 'বাতিল'
                    : isEn
                      ? 'Pending'
                      : 'অপেক্ষমাণ';

              const statusStyle =
                tx.status === 'COMPLETED'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                  : tx.status === 'REJECTED'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-400/30';

              return (
                <div
                  key={tx.id}
                  className="p-3.5 rounded-xl bg-[#0A0E17] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 mt-0.5 ${
                        isDeposit
                          ? 'bg-emerald-500/15 border-emerald-400/25 text-emerald-400'
                          : isWithdraw
                            ? 'bg-rose-500/15 border-rose-400/25 text-rose-400'
                            : isBonus
                              ? 'bg-amber-500/15 border-amber-400/25 text-amber-300'
                              : isCredit
                                ? 'bg-emerald-500/10 border-emerald-400/20 text-emerald-300'
                                : 'bg-white/8 border-white/15 text-slate-300'
                      }`}
                    >
                      {isDeposit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : isWithdraw ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : isBonus ? (
                        <Gift className="w-4 h-4" />
                      ) : (
                        <Gamepad2 className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="text-xs sm:text-sm font-black text-white break-words">
                        {formatTxTitle(tx.title, tx.type, isEn)}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400">
                        <span>{formatLocalizedDate(tx.date, isEn)}</span>
                        {tx.method && (
                          <span className="px-1.5 py-0.5 rounded bg-white/8 text-slate-200 font-bold">
                            {formatLocalizedMethod(tx.method, isEn)}
                          </span>
                        )}
                        {(tx.senderPhone || tx.receiverPhone) && (
                          <span className="font-mono text-slate-300">
                            {tx.senderPhone || tx.receiverPhone}
                          </span>
                        )}
                        {tx.trxId && (
                          <span className="font-mono text-amber-300">TrxID: {tx.trxId}</span>
                        )}
                        {tx.note && !tx.title.includes(tx.note) && (
                          <span className="text-slate-300">
                            {isEn ? 'Note: ' : 'নোট: '}
                            {tx.note}
                          </span>
                        )}
                        <span className="font-mono text-[10px] text-slate-500">
                          ID: {tx.id.slice(0, 14)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center sm:flex-col sm:items-end gap-2 sm:gap-1 shrink-0">
                    <div
                      className={`text-sm sm:text-base font-black tabular-nums ${
                        tx.status === 'REJECTED' && isWithdraw
                          ? 'text-amber-300'
                          : isCredit
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {isCredit ? '+' : '-'}৳{tx.amount.toLocaleString()}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusStyle}`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
