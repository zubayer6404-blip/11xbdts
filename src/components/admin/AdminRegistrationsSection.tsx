import React, { useState } from 'react';
import {
  Users,
  Search,
  Copy,
  Check,
  Trash2,
  Send,
  Eye,
  EyeOff,
  PlusCircle,
  MinusCircle,
  KeyRound,
  RefreshCw,
  X,
  Ban,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import { PaymentMethod } from '../../types';
import { CloudUserRecord } from '../../services/firestoreSync';
import { buildWhatsAppHref } from './adminTypes';

interface AdminRegistrationsSectionProps {
  users: CloudUserRecord[];
  editBalances: Record<string, string>;
  editVips: Record<string, string>;
  editReferrals: Record<string, string>;
  editWinRates: Record<string, string>;
  globalWinRateEnabled: boolean;
  globalWinRatePercent: number;
  onChangeBalanceInput: (uid: string, val: string) => void;
  onChangeVipInput: (uid: string, val: string) => void;
  onChangeReferralInput: (uid: string, val: string) => void;
  onChangeWinRateInput: (uid: string, val: string) => void;
  onSaveBalance: (uid: string, overrideBalance?: number) => void;
  onDirectTransaction: (params: {
    userId: string;
    txType: 'DEPOSIT' | 'WITHDRAW';
    amount: number;
    method?: PaymentMethod;
    accountNumber?: string;
    note?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSaveVip: (uid: string) => void;
  onSaveReferral: (uid: string) => void;
  onSaveWinRate: (uid: string, resetToDefault?: boolean) => void;
  onToggleSuspend: (user: CloudUserRecord, suspended: boolean) => Promise<void> | void;
  onDeleteUser: (user: CloudUserRecord) => Promise<void> | void;
  onResetPassword?: (
    user: CloudUserRecord,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSyncAllLogins?: () => void;
  syncingLogins?: boolean;
}

export const AdminRegistrationsSection: React.FC<AdminRegistrationsSectionProps> = ({
  users,
  editBalances,
  editVips,
  editReferrals,
  editWinRates,
  globalWinRateEnabled,
  globalWinRatePercent,
  onChangeBalanceInput,
  onChangeVipInput,
  onChangeReferralInput,
  onChangeWinRateInput,
  onSaveBalance,
  onDirectTransaction,
  onSaveVip,
  onSaveReferral,
  onSaveWinRate,
  onToggleSuspend,
  onDeleteUser,
  onResetPassword,
  onSyncAllLogins,
  syncingLogins = false,
}) => {
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'ALL' | 'VIP' | 'REFERRED' | 'SUSPENDED'>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [passwordModalUser, setPasswordModalUser] = useState<CloudUserRecord | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordModalError, setPasswordModalError] = useState('');
  const [passwordModalSaving, setPasswordModalSaving] = useState(false);
  const [suspendingUid, setSuspendingUid] = useState<string | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<CloudUserRecord | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [directModal, setDirectModal] = useState<{
    user: CloudUserRecord;
    txType: 'DEPOSIT' | 'WITHDRAW';
  } | null>(null);
  const [modalAmount, setModalAmount] = useState('');
  const [modalMethod, setModalMethod] = useState('');
  const [modalPhone, setModalPhone] = useState('');
  const [modalNote, setModalNote] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalSubmitting, setModalSubmitting] = useState(false);

  const vipCount = users.filter((u) => (u.vipLevel || 1) > 1).length;
  const referredCount = users.filter((u) => Boolean(u.referralCode?.trim())).length;
  const suspendedCount = users.filter((u) => u.suspended === true).length;
  const totalBalance = users.reduce((sum, u) => sum + (u.balance || 0), 0);

  const filtered = users.filter((u) => {
    if (filterTab === 'VIP' && (u.vipLevel || 1) <= 1) return false;
    if (filterTab === 'REFERRED' && !u.referralCode?.trim()) return false;
    if (filterTab === 'SUSPENDED' && !u.suspended) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      (u.referralCode || '').toLowerCase().includes(q)
    );
  });

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1500);
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">
              রেজিস্ট্রেশন তালিকা ({users.length})
            </h2>
            <p className="text-xs text-slate-400">
              সকল ইউজার অ্যাকাউন্ট, ব্যালেন্স কন্ট্রোল, VIP ও রেফারেল যাচাই
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {onSyncAllLogins && (
            <button
              type="button"
              onClick={onSyncAllLogins}
              disabled={syncingLogins}
              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingLogins ? 'animate-spin' : ''}`} />
              <span>{syncingLogins ? 'সিঙ্ক হচ্ছে...' : 'লগইন সিঙ্ক করুন'}</span>
            </button>
          )}
          <span className="px-3 py-1.5 rounded-lg bg-emerald-500/12 border border-emerald-400/25 text-emerald-300 font-black tabular-nums">
            মোট ব্যালেন্স: ৳{totalBalance.toFixed(0)}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-amber-500/12 border border-amber-400/25 text-amber-300 font-bold tabular-nums">
            রেফার্ড: {referredCount}
          </span>
        </div>
      </div>

      {/* Search + Filter Pills */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ইউজারনেম, আইডি, মোবাইল নম্বর বা রেফার কোড খুঁজুন..."
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'ALL', label: `সকল (${users.length})` },
                { id: 'VIP', label: `VIP (${vipCount})` },
                { id: 'REFERRED', label: `রেফার্ড (${referredCount})` },
                { id: 'SUSPENDED', label: `সাসপেন্ডেড (${suspendedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  filterTab === tab.id
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-[#0A0E17] border border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Users Table */}
        {filtered.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">কোনো নিবন্ধিত প্লেয়ার পাওয়া যায়নি।</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-bold text-slate-400 uppercase">
                  <th className="py-3 px-2">রেজিস্ট্রেশন আইডি</th>
                  <th className="py-3 px-2">ইউজারনেম</th>
                  <th className="py-3 px-2">মোবাইল নম্বর</th>
                  <th className="py-3 px-2">পাসওয়ার্ড</th>
                  <th className="py-3 px-2">ব্যালেন্স কন্ট্রোল</th>
                  <th className="py-3 px-2">VIP ও রেফার কোড</th>
                  <th className="py-3 px-2">তারিখ ও সময়</th>
                  <th className="py-3 px-2 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {filtered.map((u) => {
                  const balInput = editBalances[u.uid] ?? String(u.balance);
                  const vipInput = editVips[u.uid] ?? String(u.vipLevel || 1);
                  const wrInput =
                    editWinRates[u.uid] !== undefined
                      ? editWinRates[u.uid]
                      : typeof u.customWinRate === 'number'
                        ? String(u.customWinRate)
                        : '';
                  const refInput = editReferrals[u.uid] ?? (u.referralCode || '');
                  return (
                    <tr
                      key={u.uid}
                      className={
                        u.suspended
                          ? 'bg-rose-500/[0.06] hover:bg-rose-500/[0.1]'
                          : 'hover:bg-white/[0.02]'
                      }
                    >
                      <td className="py-3 px-2 align-top">
                        <button
                          type="button"
                          onClick={() => handleCopy(`uid_${u.uid}`, u.uid)}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                          title="আইডি কপি করুন"
                        >
                          <span>{u.uid.slice(0, 14)}</span>
                          {copiedId === `uid_${u.uid}` ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-500" />
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-black text-white">{u.username}</span>
                          {u.suspended && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/35 text-rose-300 text-[10px] font-black leading-none">
                              সাসপেন্ডেড
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{u.country || '🇧🇩 বাংলাদেশ'}</div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-slate-200">{u.phone || 'নম্বর নেই'}</span>
                          {u.phone && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopy(`ph_${u.uid}`, u.phone)}
                                className="p-1 rounded bg-white/6 hover:bg-white/15 text-slate-300 cursor-pointer"
                                title="নম্বর কপি করুন"
                              >
                                {copiedId === `ph_${u.uid}` ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              <a
                                href={buildWhatsAppHref(u.phone)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300"
                                title="হোয়াটসঅ্যাপ"
                              >
                                <Send className="w-3 h-3" />
                              </a>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        {u.password ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-amber-200 tracking-wider">
                              {revealedPasswords[u.uid] ? u.password : '••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPasswords((prev) => ({
                                  ...prev,
                                  [u.uid]: !prev[u.uid],
                                }))
                              }
                              className="p-1 rounded bg-white/6 hover:bg-white/15 text-slate-300 cursor-pointer"
                              title={revealedPasswords[u.uid] ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                            >
                              {revealedPasswords[u.uid] ? (
                                <EyeOff className="w-3.5 h-3.5 text-amber-300" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(`pw_${u.uid}`, u.password!)}
                              className="p-1 rounded bg-white/6 hover:bg-white/15 text-slate-300 cursor-pointer"
                              title="পাসওয়ার্ড কপি করুন"
                            >
                              {copiedId === `pw_${u.uid}` ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                            {onResetPassword && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPasswordModalUser(u);
                                  setNewPasswordInput(u.password || '');
                                  setShowNewPassword(false);
                                  setPasswordModalError('');
                                }}
                                className="p-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 cursor-pointer"
                                title="পাসওয়ার্ড পরিবর্তন / লগইন ফিক্স করুন"
                              >
                                <KeyRound className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : onResetPassword ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPasswordModalUser(u);
                              setNewPasswordInput('');
                              setShowNewPassword(false);
                              setPasswordModalError('');
                            }}
                            className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>সেট করুন</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3 px-2 align-top">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-black text-emerald-400 tabular-nums mr-1">
                            ৳{u.balance}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onDirectTransaction({
                                userId: u.uid,
                                txType: 'DEPOSIT',
                                amount: 100,
                                note: 'কুইক ডিপোজিট (+৳১০০)',
                              })
                            }
                            className="px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-[10px] cursor-pointer"
                          >
                            +৳100
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDirectTransaction({
                                userId: u.uid,
                                txType: 'DEPOSIT',
                                amount: 500,
                                note: 'কুইক ডিপোজিট (+৳৫০০)',
                              })
                            }
                            className="px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-[10px] cursor-pointer"
                          >
                            +৳500
                          </button>
                        </div>
                        <div className="flex items-center gap-1 mt-1.5">
                          <input
                            type="number"
                            value={balInput}
                            onChange={(e) => onChangeBalanceInput(u.uid, e.target.value)}
                            className="w-20 h-7 rounded bg-[#0A0E17] border border-white/15 px-2 text-xs font-bold text-white tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => onSaveBalance(u.uid)}
                            className="h-7 px-2 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] cursor-pointer"
                          >
                            সেভ
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDirectModal({ user: u, txType: 'DEPOSIT' });
                              setModalAmount('');
                              setModalMethod('');
                              setModalPhone(u.phone || '');
                              setModalNote('');
                              setModalError('');
                            }}
                            className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-300 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PlusCircle className="w-3 h-3" />
                            <span>ডিপোজিট</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDirectModal({ user: u, txType: 'WITHDRAW' });
                              setModalAmount('');
                              setModalMethod('');
                              setModalPhone(u.phone || '');
                              setModalNote('');
                              setModalError('');
                            }}
                            className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-300 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MinusCircle className="w-3 h-3" />
                            <span>উইথড্র</span>
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top space-y-1.5">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-slate-400">VIP:</span>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={vipInput}
                            onChange={(e) => onChangeVipInput(u.uid, e.target.value)}
                            className="w-12 h-6 rounded bg-[#0A0E17] border border-white/15 px-1.5 text-[11px] text-white tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => onSaveVip(u.uid)}
                            className="h-6 px-1.5 rounded bg-white/10 hover:bg-white/20 text-amber-300 text-[10px] font-bold cursor-pointer"
                          >
                            সেভ
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            maxLength={32}
                            value={refInput}
                            onChange={(e) => onChangeReferralInput(u.uid, e.target.value)}
                            placeholder="রেফার কোড"
                            className="w-24 h-6 rounded bg-[#0A0E17] border border-white/15 px-1.5 text-[11px] font-mono text-violet-300"
                          />
                          <button
                            type="button"
                            onClick={() => onSaveReferral(u.uid)}
                            className="h-6 px-1.5 rounded bg-violet-500/20 hover:bg-violet-500/35 text-violet-200 text-[10px] font-bold cursor-pointer"
                          >
                            সেভ
                          </button>
                        </div>
                        <div className="pt-1 border-t border-white/8 space-y-1">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-[10px] text-amber-300 font-bold">জেতার হার%:</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={wrInput}
                              onChange={(e) => onChangeWinRateInput(u.uid, e.target.value)}
                              placeholder={globalWinRateEnabled ? `${globalWinRatePercent}%` : 'ডিফল্ট'}
                              className="w-14 h-6 rounded bg-[#0A0E17] border border-amber-500/30 px-1.5 text-[11px] font-bold text-amber-200 tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => onSaveWinRate(u.uid, false)}
                              className="h-6 px-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black cursor-pointer"
                            >
                              সেভ
                            </button>
                            {typeof u.customWinRate === 'number' && (
                              <button
                                type="button"
                                onClick={() => onSaveWinRate(u.uid, true)}
                                className="h-6 px-1.5 rounded bg-white/10 hover:bg-white/20 text-slate-300 text-[10px] font-bold cursor-pointer"
                                title="ডিফল্ট/গ্লোবালে ফিরিয়ে দিন"
                              >
                                রিসেট
                              </button>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {typeof u.customWinRate === 'number' ? (
                              <span className="text-emerald-300 font-bold">
                                কাস্টম: {u.customWinRate}%
                              </span>
                            ) : globalWinRateEnabled ? (
                              <span className="text-amber-300">
                                গ্লোবাল: {globalWinRatePercent}%
                              </span>
                            ) : (
                              <span>ডিফল্ট হার</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top text-[11px] text-slate-400 whitespace-nowrap">
                        {u.joinedAt || 'আজ'}
                      </td>
                      <td className="py-3 px-2 align-top text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          <button
                            type="button"
                            disabled={suspendingUid === u.uid}
                            onClick={async () => {
                              setSuspendingUid(u.uid);
                              try {
                                await onToggleSuspend(u, !u.suspended);
                              } finally {
                                setSuspendingUid((prev) => (prev === u.uid ? null : prev));
                              }
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                              u.suspended
                                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/35 text-emerald-300'
                                : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35 text-amber-300'
                            }`}
                          >
                            {u.suspended ? (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>
                                  {suspendingUid === u.uid ? 'সচল হচ্ছে...' : 'আনসাসপেন্ড'}
                                </span>
                              </>
                            ) : (
                              <>
                                <Ban className="w-3.5 h-3.5" />
                                <span>
                                  {suspendingUid === u.uid ? 'হচ্ছে...' : 'সাসপেন্ড'}
                                </span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteConfirmUser(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ডিলিট</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Direct Deposit / Withdraw Modal */}
      {directModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#111622] border border-amber-500/35 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                    directModal.txType === 'DEPOSIT'
                      ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
                  }`}
                >
                  {directModal.txType === 'DEPOSIT' ? (
                    <PlusCircle className="w-5 h-5" />
                  ) : (
                    <MinusCircle className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    {directModal.txType === 'DEPOSIT'
                      ? 'সরাসরি ডিপোজিট করুন'
                      : 'সরাসরি উইথড্র করুন'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {directModal.user.username} · বর্তমান ব্যালেন্স: ৳{directModal.user.balance}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDirectModal(null)}
                className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setModalError('');
                const amt = Number(modalAmount);
                if (!Number.isFinite(amt) || amt <= 0) {
                  setModalError('সঠিক পরিমাণ লিখুন।');
                  return;
                }
                setModalSubmitting(true);
                const res = await onDirectTransaction({
                  userId: directModal.user.uid,
                  txType: directModal.txType,
                  amount: amt,
                  method: (modalMethod || undefined) as PaymentMethod | undefined,
                  accountNumber: modalPhone.trim() || undefined,
                  note: modalNote.trim() || undefined,
                });
                setModalSubmitting(false);
                if (res.ok) {
                  setDirectModal(null);
                } else {
                  setModalError(res.error || 'লেনদেন ব্যর্থ হয়েছে।');
                }
              }}
              className="space-y-3"
            >
              <div className="flex flex-wrap gap-1.5">
                {[100, 500, 1000, 2000, 5000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setModalAmount(String(amt))}
                    className="px-2.5 py-1 rounded-lg bg-[#0A0E17] hover:bg-white/10 border border-white/12 text-amber-300 font-bold text-xs tabular-nums cursor-pointer"
                  >
                    ৳{amt}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  টাকার পরিমাণ (৳)
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={modalAmount}
                  onChange={(e) => setModalAmount(e.target.value)}
                  placeholder="যেমন: 500"
                  className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    মাধ্যম (ঐচ্ছিক)
                  </label>
                  <select
                    value={modalMethod}
                    onChange={(e) => setModalMethod(e.target.value)}
                    className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="">ডাইরেক্ট / সাধারণ</option>
                    <option value="বিকাশ">বিকাশ</option>
                    <option value="নগদ">নগদ</option>
                    <option value="রকেট">রকেট</option>
                    <option value="উপায়">উপায়</option>
                    <option value="ব্যাংক">ব্যাংক</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    নম্বর (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={modalPhone}
                    onChange={(e) => setModalPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  নোট / বিবরণ (ঐচ্ছিক — প্রোফাইল হিস্টোরিতে দেখাবে)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={modalNote}
                  onChange={(e) => setModalNote(e.target.value)}
                  placeholder="যেমন: এজেন্ট ক্যাশ ডিপোজিট / সরাসরি উইথড্র"
                  className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              {modalError && (
                <p className="text-xs text-rose-300 font-bold">{modalError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDirectModal(null)}
                  className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-slate-300 font-bold text-xs cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={modalSubmitting}
                  className={`px-4 py-2 rounded-xl font-black text-xs cursor-pointer disabled:opacity-50 ${
                    directModal.txType === 'DEPOSIT'
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                      : 'bg-rose-500 hover:bg-rose-400 text-white'
                  }`}
                >
                  {modalSubmitting
                    ? 'প্রসেস হচ্ছে...'
                    : directModal.txType === 'DEPOSIT'
                      ? 'ডিপোজিট নিশ্চিত করুন'
                      : 'উইথড্র নিশ্চিত করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Reset Player Password Modal */}
      {passwordModalUser && onResetPassword && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[#111622] border border-amber-500/35 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">পাসওয়ার্ড সেট ও লগইন সচল</h3>
                  <p className="text-xs text-slate-400">{passwordModalUser.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalUser(null)}
                className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPasswordModalError('');
                const clean = newPasswordInput.trim();
                if (clean.length < 4) {
                  setPasswordModalError('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
                  return;
                }
                setPasswordModalSaving(true);
                const res = await onResetPassword(passwordModalUser, clean);
                setPasswordModalSaving(false);
                if (res.ok) {
                  setPasswordModalUser(null);
                } else {
                  setPasswordModalError(res.error || 'আপডেট ব্যর্থ হয়েছে।');
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  নতুন পাসওয়ার্ড
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড"
                    className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 pl-3 pr-9 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="p-1 text-slate-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  সেভ করলে এই ইউজারনেম ও মোবাইল নম্বর দিয়ে সব ডোমেইন থেকে সাথে সাথে লগইন করা যাবে।
                </p>
              </div>

              {passwordModalError && (
                <p className="text-xs text-rose-300 font-bold">{passwordModalError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPasswordModalUser(null)}
                  className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-slate-300 font-bold text-xs cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={passwordModalSaving}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-50"
                >
                  {passwordModalSaving ? 'সেভ হচ্ছে...' : 'সেভ ও সচল করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deleteConfirmUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[#111622] border border-rose-500/40 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">ইউজার ডিলিট নিশ্চিত করুন</h3>
                  <p className="text-xs text-slate-400">এই কাজটি বাতিল করা যাবে না</p>
                </div>
              </div>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteConfirmUser(null)}
                className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#0A0E17] border border-white/10 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">ইউজারনেম:</span>
                <span className="font-black text-white">{deleteConfirmUser.username}</span>
              </div>
              {deleteConfirmUser.phone && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">মোবাইল:</span>
                  <span className="font-mono text-slate-200">{deleteConfirmUser.phone}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">বর্তমান ব্যালেন্স:</span>
                <span className="font-black text-emerald-400 tabular-nums">
                  ৳{deleteConfirmUser.balance}
                </span>
              </div>
            </div>

            <p className="text-xs text-rose-200/90 leading-relaxed">
              অ্যাকাউন্টটি ডিলিট করলে ইউজারের প্রোফাইল ও লগইন তথ্য সম্পূর্ণ মুছে যাবে। সাময়িকভাবে বন্ধ রাখতে চাইলে সাসপেন্ড অপশন ব্যবহার করুন।
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteConfirmUser(null)}
                className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-slate-300 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={async () => {
                  setDeletingUser(true);
                  try {
                    await onDeleteUser(deleteConfirmUser);
                    setDeleteConfirmUser(null);
                  } finally {
                    setDeletingUser(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingUser ? 'ডিলিট হচ্ছে...' : 'হ্যাঁ, ডিলিট করুন'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
