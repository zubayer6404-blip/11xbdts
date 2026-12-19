import React from 'react';
import {
  Users,
  CircleDollarSign,
  ArrowDownToLine,
  Share2,
  TrendingUp,
  FileSpreadsheet,
  Download,
  RefreshCw,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { Transaction } from '../../types';
import { CloudUserRecord } from '../../services/firestoreSync';
import { AdminSection } from './adminTypes';

interface AdminDashboardSectionProps {
  siteName: string;
  users: CloudUserRecord[];
  depositTxs: Transaction[];
  withdrawTxs: Transaction[];
  allTxs: Transaction[];
  activeReferralsCount: number;
  onNavigateSection: (sec: AdminSection) => void;
  onSyncLocal: () => void;
  onDownloadCsv: () => void;
}

export const AdminDashboardSection: React.FC<AdminDashboardSectionProps> = ({
  siteName,
  users,
  depositTxs,
  withdrawTxs,
  allTxs,
  activeReferralsCount,
  onNavigateSection,
  onSyncLocal,
  onDownloadCsv,
}) => {
  const pendingDeposits = depositTxs.filter((t) => t.status === 'PENDING').length;
  const pendingWithdraws = withdrawTxs.filter((t) => t.status === 'PENDING').length;
  const completedCount = allTxs.filter((t) => t.status === 'COMPLETED').length;

  const recentUsers = users.slice(0, 5);
  const recentDeposits = depositTxs.slice(0, 5);
  const recentWithdraws = withdrawTxs.slice(0, 5);

  const kpiCards: {
    label: string;
    value: string;
    section: AdminSection;
    icon: React.FC<{ className?: string }>;
    iconTone: string;
    valueTone: string;
  }[] = [
    {
      label: 'অপেক্ষমান ডিপোজিট',
      value: `${pendingDeposits} টি`,
      section: 'deposits',
      icon: ArrowDownToLine,
      iconTone: 'bg-amber-500/15 text-amber-400 border-amber-400/25',
      valueTone: pendingDeposits > 0 ? 'text-amber-300' : 'text-white',
    },
    {
      label: 'অপেক্ষমান উইথড্র',
      value: `${pendingWithdraws} টি`,
      section: 'withdrawals',
      icon: CircleDollarSign,
      iconTone: 'bg-sky-500/15 text-sky-400 border-sky-400/25',
      valueTone: pendingWithdraws > 0 ? 'text-sky-300' : 'text-white',
    },
    {
      label: 'সক্রিয় রেফারেল কোড',
      value: `${activeReferralsCount} টি`,
      section: 'referrals',
      icon: Share2,
      iconTone: 'bg-violet-500/15 text-violet-400 border-violet-400/25',
      valueTone: 'text-white',
    },
    {
      label: 'মোট নিবন্ধিত ইউজার',
      value: `${users.length} জন`,
      section: 'registrations',
      icon: Users,
      iconTone: 'bg-amber-500/15 text-amber-300 border-amber-400/25',
      valueTone: 'text-white',
    },
    {
      label: 'সম্পন্ন লেনদেন',
      value: `${completedCount} টি`,
      section: 'live-sheet',
      icon: TrendingUp,
      iconTone: 'bg-emerald-500/15 text-emerald-400 border-emerald-400/25',
      valueTone: 'text-emerald-300',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-[#121826] via-[#151B2B] to-[#231912] border border-amber-500/25 rounded-2xl p-5 sm:p-6 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>লাইভ সিস্টেম অ্যাক্টিভ</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            স্বাগতম, <span className="text-amber-300">{siteName}</span> অ্যাডমিন ড্যাশবোর্ডে!
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            এখানে আপনি সকল নতুন রেজিস্ট্রেশন, রেফারেল বোনাস, ডিপোজিট, উইথড্র ও গেম তালিকা এক নজরে নিয়ন্ত্রণ করতে পারবেন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateSection('registrations')}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FCD34D] to-[#D97706] hover:brightness-110 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            <span>রেজিস্ট্রেশন তালিকা</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('referrals')}
            className="px-3.5 py-2 rounded-xl bg-[#0A0E17] hover:bg-white/10 border border-white/15 text-slate-100 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5 text-amber-400" />
            <span>রেফারেল কোড</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('settings')}
            className="px-3.5 py-2 rounded-xl bg-[#0A0E17] hover:bg-white/10 border border-white/15 text-slate-100 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>পেমেন্ট সেটিংস</span>
          </button>
        </div>
      </div>

      {/* Live Sync & Sheet Export Strip */}
      <div className="bg-[#111622] border border-emerald-500/20 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-400 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-black text-white">হিসাব শিট ও ক্লাউড ডাটাবেস</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[10px] font-bold">
                লাইভ সংযুক্ত
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">
              ১ ক্লিকে সম্পূর্ণ হিসাব শিট CSV/Excel হিসেবে ডাউনলোড করুন অথবা লোকাল ডাটা সিঙ্ক করুন।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSyncLocal}
            className="px-3 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-amber-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>ক্লাউড সিঙ্ক</span>
          </button>
          <button
            type="button"
            onClick={onDownloadCsv}
            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV হিসাব ডাউনলোড</span>
          </button>
        </div>
      </div>

      {/* 5-Column KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigateSection(card.section)}
              className="text-left bg-[#111622] hover:bg-[#151B2A] border border-white/10 hover:border-amber-400/35 rounded-2xl p-4 transition-all cursor-pointer space-y-2.5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-400 truncate">{card.label}</span>
                <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${card.iconTone}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className={`text-xl font-black tabular-nums ${card.valueTone}`}>{card.value}</div>
              <div className="text-[11px] font-bold text-slate-400 inline-flex items-center gap-1">
                <span>বিস্তারিত দেখুন</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </button>
          );
        })}
      </div>

      {/* 3-Column Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent Registrations */}
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-3 shadow-md">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
            <div>
              <h3 className="text-sm font-black text-white">সাম্প্রতিক রেজিস্ট্রেশন</h3>
              <p className="text-[11px] text-slate-400">সর্বশেষ ৫ জন নতুন ইউজার</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('registrations')}
              className="text-xs font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>সবগুলো</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          {recentUsers.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">কোনো রেজিস্ট্রেশন পাওয়া যায়নি।</p>
          ) : (
            <div className="space-y-2">
              {recentUsers.map((u) => (
                <div
                  key={u.uid}
                  className="p-3 rounded-xl bg-[#0A0E17] border border-white/8 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-white truncate">{u.username}</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10px] font-bold">
                        {u.uid.slice(0, 10)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                      মোবাইল: {u.phone || 'N/A'}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/25 font-bold text-[10px]">
                      ৳{u.balance}
                    </span>
                    <div className="text-[10px] text-violet-300 font-mono">
                      রেফার: {u.referralCode || '-'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Deposits */}
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-3 shadow-md">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
            <div>
              <h3 className="text-sm font-black text-white">সাম্প্রতিক ডিপোজিট</h3>
              <p className="text-[11px] text-slate-400">সর্বশেষ ৫টি ডিপোজিট আবেদন</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('deposits')}
              className="text-xs font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>সবগুলো</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          {recentDeposits.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">কোনো ডিপোজিট আবেদন নেই।</p>
          ) : (
            <div className="space-y-2">
              {recentDeposits.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-[#0A0E17] border border-white/8 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-white truncate">{tx.userId.slice(0, 14)}</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10px]">
                        {tx.id.slice(0, 10)}
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-300 font-black tabular-nums mt-0.5">
                      পরিমাণ: ৳{tx.amount}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        tx.status === 'COMPLETED'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                          : tx.status === 'REJECTED'
                            ? 'bg-rose-500/15 text-rose-300 border border-rose-400/25'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-400/25'
                      }`}
                    >
                      {tx.status === 'COMPLETED'
                        ? 'অনুমোদিত'
                        : tx.status === 'REJECTED'
                          ? 'বাতিল'
                          : 'অপেক্ষমান'}
                    </span>
                    <div className="text-[10px] text-slate-400">{tx.method || '-'}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Withdrawals */}
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-3 shadow-md">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
            <div>
              <h3 className="text-sm font-black text-white">সাম্প্রতিক উইথড্র</h3>
              <p className="text-[11px] text-slate-400">সর্বশেষ ৫টি উত্তোলনের আবেদন</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('withdrawals')}
              className="text-xs font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>সবগুলো</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          {recentWithdraws.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">কোনো উইথড্র আবেদন নেই।</p>
          ) : (
            <div className="space-y-2">
              {recentWithdraws.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-[#0A0E17] border border-white/8 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-white truncate">{tx.userId.slice(0, 14)}</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10px]">
                        {tx.id.slice(0, 10)}
                      </span>
                    </div>
                    <div className="text-[11px] text-rose-300 font-black tabular-nums mt-0.5">
                      পরিমাণ: ৳{tx.amount}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        tx.status === 'COMPLETED'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                          : tx.status === 'REJECTED'
                            ? 'bg-rose-500/15 text-rose-300 border border-rose-400/25'
                            : 'bg-sky-500/15 text-sky-300 border border-sky-400/25'
                      }`}
                    >
                      {tx.status === 'COMPLETED'
                        ? 'পরিশোধিত'
                        : tx.status === 'REJECTED'
                          ? 'বাতিল'
                          : 'চলমান'}
                    </span>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {tx.method || '-'}: {tx.receiverPhone || '-'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
