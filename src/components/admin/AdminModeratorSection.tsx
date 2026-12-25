import React, { useEffect, useMemo, useState } from 'react';
import {
  UserCog,
  Power,
  Copy,
  Check,
  Plus,
  Minus,
  KeyRound,
  Eye,
  EyeOff,
  LogOut,
  RefreshCw,
  ShieldAlert,
  History,
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  XCircle,
  Loader2,
} from 'lucide-react';
import { ModeratorConfig, ModeratorLogEntry, Transaction } from '../../types';
import { CloudUserRecord } from '../../services/firestoreSync';
import {
  adminAdjustModeratorBalance,
  adminRotateModeratorSession,
  adminSaveModeratorCredentials,
  adminSubscribeModeratorConfig,
  adminSubscribeModeratorLogs,
  adminSyncPendingToModeratorQueue,
  adminToggleModeratorEnabled,
} from '../../services/moderatorSync';
import { playClickSound, playErrorSound, playSuccessSound } from '../../utils/audio';

interface AdminModeratorSectionProps {
  allTxs: Transaction[];
  users: CloudUserRecord[];
  onStatusMsg: (msg: string) => void;
}

type LogFilter = 'ALL' | 'DEPOSIT' | 'WITHDRAW' | 'ADMIN';

const QUICK_AMOUNTS = [1000, 5000, 10000, 25000];

function formatBdt(amount: number): string {
  return `৳${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function getLogMeta(action: ModeratorLogEntry['action']): { label: string; cls: string } {
  switch (action) {
    case 'APPROVE_DEPOSIT':
      return { label: 'ডিপোজিট অনুমোদন', cls: 'bg-emerald-500/20 text-emerald-300' };
    case 'REJECT_DEPOSIT':
      return { label: 'ডিপোজিট বাতিল', cls: 'bg-rose-500/20 text-rose-300' };
    case 'APPROVE_WITHDRAW':
      return { label: 'উইথড্র পরিশোধ', cls: 'bg-sky-500/20 text-sky-300' };
    case 'REJECT_WITHDRAW':
      return { label: 'উইথড্র বাতিল', cls: 'bg-rose-500/20 text-rose-300' };
    case 'ADMIN_CREDIT':
      return { label: 'ব্যালেন্স যোগ', cls: 'bg-amber-500/20 text-amber-300' };
    case 'ADMIN_DEBIT':
      return { label: 'ব্যালেন্স বিয়োগ', cls: 'bg-orange-500/20 text-orange-300' };
    case 'ADMIN_TOGGLE':
      return { label: 'স্ট্যাটাস পরিবর্তন', cls: 'bg-indigo-500/20 text-indigo-300' };
    case 'ADMIN_CREDS_UPDATE':
      return { label: 'লগইন/সেশন আপডেট', cls: 'bg-purple-500/20 text-purple-300' };
    default:
      return { label: action, cls: 'bg-white/10 text-slate-300' };
  }
}

export const AdminModeratorSection: React.FC<AdminModeratorSectionProps> = ({
  allTxs,
  users,
  onStatusMsg,
}) => {
  const [config, setConfig] = useState<ModeratorConfig | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [logs, setLogs] = useState<ModeratorLogEntry[]>([]);
  const [logFilter, setLogFilter] = useState<LogFilter>('ALL');

  // Credentials form
  const [credUser, setCredUser] = useState('');
  const [credPass, setCredPass] = useState('');
  const [initBalance, setInitBalance] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);

  // Balance adjustment form
  const [adjMode, setAdjMode] = useState<'ADD' | 'SUBTRACT'>('ADD');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjNote, setAdjNote] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  // Misc actions
  const [toggling, setToggling] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const moderatorUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/moderator';
    return `${window.location.origin}/moderator`;
  }, []);

  useEffect(() => {
    const unsubCfg = adminSubscribeModeratorConfig(
      (cfg) => {
        setConfig(cfg);
        setConfigLoaded(true);
        if (cfg) {
          setCredUser((prev) => prev || cfg.username);
        }
      },
      (err) => {
        setConfigLoaded(true);
        onStatusMsg(`মডারেটর তথ্য লোড ব্যর্থ: ${err.message}`);
      }
    );
    const unsubLogs = adminSubscribeModeratorLogs(
      (entries) => setLogs(entries),
      () => {
        // ignore quietly on initial rules sync
      }
    );
    return () => {
      unsubCfg();
      unsubLogs();
    };
  }, [onStatusMsg]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'ALL') return logs;
    if (logFilter === 'DEPOSIT') {
      return logs.filter((l) => l.action === 'APPROVE_DEPOSIT' || l.action === 'REJECT_DEPOSIT');
    }
    if (logFilter === 'WITHDRAW') {
      return logs.filter((l) => l.action === 'APPROVE_WITHDRAW' || l.action === 'REJECT_WITHDRAW');
    }
    return logs.filter((l) => l.actor === 'ADMIN');
  }, [logs, logFilter]);

  const currentBalance = config?.balance ?? 0;
  const parsedAdj = Math.max(0, Math.round((Number(adjAmount) || 0) * 100) / 100);
  const previewNextBalance =
    adjMode === 'ADD'
      ? Math.min(100000000, Math.round((currentBalance + parsedAdj) * 100) / 100)
      : Math.max(0, Math.round((currentBalance - parsedAdj) * 100) / 100);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(moderatorUrl);
      setCopiedUrl(true);
      playSuccessSound();
      onStatusMsg('মডারেটর প্যানেল লিংক কপি হয়েছে।');
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      onStatusMsg(`লিংক: ${moderatorUrl}`);
    }
  };

  const handleSaveCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCreds) return;
    setSavingCreds(true);
    try {
      const updated = await adminSaveModeratorCredentials({
        username: credUser,
        password: credPass,
        initialBalance: config ? undefined : Number(initBalance) || 0,
      });
      setConfig(updated);
      setCredPass('');
      setInitBalance('');
      playSuccessSound();
      onStatusMsg(
        config
          ? 'মডারেটর ইউজারনেম ও পাসওয়ার্ড আপডেট হয়েছে। পূর্বের সেশন বাতিল করা হয়েছে।'
          : 'নতুন মডারেটর প্যানেল অ্যাকাউন্ট তৈরি হয়েছে!'
      );
    } catch (err) {
      playErrorSound();
      onStatusMsg(err instanceof Error ? err.message : 'মডারেটর তথ্য সেভ ব্যর্থ হয়েছে।');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleToggleEnabled = async () => {
    if (!config || toggling) return;
    setToggling(true);
    try {
      const next = !config.enabled;
      await adminToggleModeratorEnabled(next);
      playSuccessSound();
      onStatusMsg(
        next ? 'মডারেটর প্যানেল সচল করা হয়েছে।' : 'মডারেটর প্যানেল বন্ধ করা হয়েছে।'
      );
    } catch (err) {
      playErrorSound();
      onStatusMsg(err instanceof Error ? err.message : 'স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।');
    } finally {
      setToggling(false);
    }
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config || adjusting || parsedAdj <= 0) return;
    setAdjusting(true);
    try {
      const res = await adminAdjustModeratorBalance({
        mode: adjMode,
        amount: parsedAdj,
        note: adjNote.trim() || undefined,
      });
      setAdjAmount('');
      setAdjNote('');
      playSuccessSound();
      onStatusMsg(
        `মডারেটর ব্যালেন্স আপডেট: ${formatBdt(res.prevBalance)} → ${formatBdt(res.nextBalance)}`
      );
    } catch (err) {
      playErrorSound();
      onStatusMsg(err instanceof Error ? err.message : 'ব্যালেন্স পরিবর্তন ব্যর্থ হয়েছে।');
    } finally {
      setAdjusting(false);
    }
  };

  const handleRotateSession = async () => {
    if (!config || rotating) return;
    setRotating(true);
    try {
      await adminRotateModeratorSession();
      setConfirmRotate(false);
      playSuccessSound();
      onStatusMsg('চলমান মডারেটর সেশন বাতিল (ফোর্স লগআউট) করা হয়েছে।');
    } catch (err) {
      playErrorSound();
      onStatusMsg(err instanceof Error ? err.message : 'সেশন বাতিল করতে সমস্যা হয়েছে।');
    } finally {
      setRotating(false);
    }
  };

  const handleSyncPendingQueue = async () => {
    if (syncingQueue) return;
    setSyncingQueue(true);
    try {
      const nameMap = new Map<string, string>();
      users.forEach((u) => nameMap.set(u.uid, u.username));
      const count = await adminSyncPendingToModeratorQueue(allTxs, nameMap);
      playSuccessSound();
      onStatusMsg(
        count > 0
          ? `${count}টি পুরোনো পেন্ডিং ডিপোজিট/উইথড্র মডারেটর কিউতে যুক্ত হয়েছে।`
          : 'সব পেন্ডিং ডিপোজিট ও উইথড্র ইতিমধ্যেই মডারেটর কিউতে আছে।'
      );
    } catch (err) {
      playErrorSound();
      onStatusMsg(err instanceof Error ? err.message : 'কিউ সিঙ্ক ব্যর্থ হয়েছে।');
    } finally {
      setSyncingQueue(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Control Bar */}
      <div className="bg-[#111622] border border-emerald-500/25 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <UserCog className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-black text-white">মডারেটর প্যানেল নিয়ন্ত্রণ</h2>
                {configLoaded && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black ${
                      !config
                        ? 'bg-slate-700 text-slate-300'
                        : config.enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                    }`}
                  >
                    {!config ? 'তৈরি হয়নি' : config.enabled ? 'সচল' : 'বন্ধ'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                মেইল ভেরিফাই ছাড়াই মডারেটর শুধুমাত্র ডিপোজিট ও উইথড্র সম্পন্ন করতে পারবে এবং তার প্যানেল ব্যালেন্সের বাইরে কোনো লেনদেন করতে পারবে না।
              </p>
            </div>
          </div>

          {config && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={toggling}
                onClick={handleToggleEnabled}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                  config.enabled
                    ? 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{config.enabled ? 'প্যানেল বন্ধ করুন' : 'প্যানেল সচল করুন'}</span>
              </button>

              <button
                type="button"
                disabled={rotating}
                onClick={() => {
                  playClickSound();
                  setConfirmRotate(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ফোর্স লগআউট</span>
              </button>
            </div>
          )}
        </div>

        {/* Shareable Moderator URL & Queue Backfill */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 border-t border-white/8">
          <div className="flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 min-w-0">
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-500">মডারেটর লগইন লিংক</div>
              <div className="text-xs font-mono text-emerald-300 truncate">{moderatorUrl}</div>
            </div>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'কপি হয়েছে' : 'কপি'}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={syncingQueue}
            onClick={handleSyncPendingQueue}
            className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
            <span>পুরোনো পেন্ডিং সিঙ্ক</span>
          </button>
        </div>

        {confirmRotate && (
          <div className="rounded-xl bg-rose-500/12 border border-rose-400/35 p-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-rose-100">
              মডারেটরের বর্তমান সেশন বাতিল করবেন? তাকে পুনরায় লগইন করতে হবে।
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmRotate(false)}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={rotating}
                onClick={handleRotateSession}
                className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-xs font-black text-white cursor-pointer"
              >
                {rotating ? 'বাতিল হচ্ছে...' : 'হ্যাঁ, লগআউট করুন'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#111622] border border-amber-500/25 rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <Wallet className="w-3.5 h-3.5 text-amber-400" />
            <span>মডারেটর বর্তমান ব্যালেন্স</span>
          </div>
          <div className="text-xl font-black tabular-nums text-amber-300">
            {formatBdt(currentBalance)}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-400" />
            <span>অনুমোদিত ডিপোজিট</span>
          </div>
          <div className="text-xl font-black tabular-nums text-emerald-300">
            {formatBdt(config?.totalApprovedDeposits ?? 0)}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <ArrowUpFromLine className="w-3.5 h-3.5 text-sky-400" />
            <span>পরিশোধিত উইথড্র</span>
          </div>
          <div className="text-xl font-black tabular-nums text-sky-300">
            {formatBdt(config?.totalApprovedWithdrawals ?? 0)}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <XCircle className="w-3.5 h-3.5 text-rose-400" />
            <span>বাতিল সংখ্যা</span>
          </div>
          <div className="text-xl font-black tabular-nums text-rose-300">
            {config?.totalRejected ?? 0}
          </div>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Balance Add / Subtract */}
        <form
          onSubmit={handleAdjustBalance}
          className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-black text-white">মডারেটর ব্যালেন্স যোগ / বিয়োগ</h3>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAdjMode('ADD')}
              className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                adjMode === 'ADD'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#0A0E17] border border-white/10 text-slate-300'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>ব্যালেন্স যোগ</span>
            </button>
            <button
              type="button"
              onClick={() => setAdjMode('SUBTRACT')}
              className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                adjMode === 'SUBTRACT'
                  ? 'bg-rose-500 text-white'
                  : 'bg-[#0A0E17] border border-white/10 text-slate-300'
              }`}
            >
              <Minus className="w-4 h-4" />
              <span>ব্যালেন্স বিয়োগ</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setAdjAmount(String(amt))}
                className="px-2.5 py-1 rounded-lg bg-white/6 hover:bg-amber-500/20 text-slate-200 hover:text-amber-300 text-xs font-bold tabular-nums cursor-pointer"
              >
                {formatBdt(amt)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">টাকার পরিমাণ (BDT)</label>
              <input
                type="number"
                min="1"
                step="any"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                placeholder="যেমন: 5000"
                disabled={!config}
                className="w-full px-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/10 focus:border-amber-400/60 focus:outline-none text-sm text-white tabular-nums disabled:opacity-50"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">মন্তব্য (ঐচ্ছিক)</label>
              <input
                type="text"
                maxLength={120}
                value={adjNote}
                onChange={(e) => setAdjNote(e.target.value)}
                placeholder="যেমন: আজকের ফান্ড"
                disabled={!config}
                className="w-full px-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/10 focus:border-amber-400/60 focus:outline-none text-sm text-white disabled:opacity-50"
              />
            </div>
          </div>

          {config && parsedAdj > 0 && (
            <div className="rounded-xl bg-[#0A0E17] border border-white/10 px-3 py-2 flex items-center justify-between text-xs">
              <span className="text-slate-400">পরিবর্তনের পর ব্যালেন্স</span>
              <span className="font-black tabular-nums text-amber-300">
                {formatBdt(currentBalance)} → {formatBdt(previewNextBalance)}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={!config || adjusting || parsedAdj <= 0}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-45 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {adjusting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>আপডেট হচ্ছে...</span>
              </>
            ) : (
              <span>
                {adjMode === 'ADD' ? 'ব্যালেন্স যোগ করুন' : 'ব্যালেন্স বিয়োগ করুন'}
              </span>
            )}
          </button>
          {!config && (
            <p className="text-[11px] text-amber-300/90 font-bold">
              ব্যালেন্স যোগ করার আগে ডান পাশ থেকে মডারেটর অ্যাকাউন্ট তৈরি করুন।
            </p>
          )}
        </form>

        {/* Credentials Setup */}
        <form
          onSubmit={handleSaveCreds}
          className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-black text-white">
              {config ? 'মডারেটর লগইন তথ্য পরিবর্তন' : 'মডারেটর অ্যাকাউন্ট তৈরি করুন'}
            </h3>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">ইউজারনেম</label>
              <input
                type="text"
                value={credUser}
                onChange={(e) => setCredUser(e.target.value)}
                placeholder="যেমন: moderator1"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/10 focus:border-emerald-400/60 focus:outline-none text-sm text-white"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                {config ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)'}
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={credPass}
                  onChange={(e) => setCredPass(e.target.value)}
                  placeholder="শক্তিশালী পাসওয়ার্ড দিন"
                  className="w-full pl-3 pr-10 py-2.5 rounded-xl bg-[#0A0E17] border border-white/10 focus:border-emerald-400/60 focus:outline-none text-sm text-white"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!config && (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">প্রাথমিক ব্যালেন্স (BDT)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={initBalance}
                  onChange={(e) => setInitBalance(e.target.value)}
                  placeholder="যেমন: 10000"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/10 focus:border-emerald-400/60 focus:outline-none text-sm text-white tabular-nums"
                />
              </div>
            )}
          </div>

          <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>
              মডারেটর প্যানেলে মেইল ভেরিফাই লাগে না — তাই শক্তিশালী পাসওয়ার্ড দিন ও শুধুমাত্র বিশ্বস্ত মডারেটরকে দিন। পাসওয়ার্ড বদলালে পূর্বের সেশন সাথে সাথে বন্ধ হয়ে যাবে।
            </span>
          </div>

          <button
            type="submit"
            disabled={savingCreds}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {savingCreds ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>সেভ হচ্ছে...</span>
              </>
            ) : (
              <span>{config ? 'ইউজারনেম ও পাসওয়ার্ড আপডেট করুন' : 'মডারেটর তৈরি করুন'}</span>
            )}
          </button>
        </form>
      </div>

      {/* Immutable Audit Log */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-black text-white">মডারেটর অ্যাক্টিভিটি লগ</h3>
            <span className="px-2 py-0.5 rounded bg-white/8 text-slate-300 text-[10px] font-bold tabular-nums">
              {filteredLogs.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['ALL', 'সব'],
                ['DEPOSIT', 'ডিপোজিট'],
                ['WITHDRAW', 'উইথড্র'],
                ['ADMIN', 'ব্যালেন্স/সেটিংস'],
              ] as [LogFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLogFilter(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  logFilter === key
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/6 text-slate-300 hover:bg-white/12'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            এই ফিল্টারে এখনো কোনো অ্যাক্টিভিটি রেকর্ড নেই।
          </div>
        ) : (
          <div className="divide-y divide-white/8 max-h-[460px] overflow-y-auto">
            {filteredLogs.map((log) => {
              const meta = getLogMeta(log.action);
              return (
                <div
                  key={log.id}
                  className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/[0.02]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">
                        {log.actor === 'MODERATOR' ? `মডারেটর (${log.modUsername})` : 'অ্যাডমিন'}
                      </span>
                      <span className="text-[10px] text-slate-500">{log.date}</span>
                    </div>
                    <div className="text-xs text-slate-200 font-medium break-words">
                      {log.username ? (
                        <>
                          খেলোয়াড়: <span className="font-bold text-white">{log.username}</span>
                          {log.method ? ` • ${log.method}` : ''}
                          {log.phoneOrTrx ? ` • ${log.phoneOrTrx}` : ''}
                        </>
                      ) : (
                        log.note || 'সিস্টেম আপডেট'
                      )}
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0">
                    {log.amount > 0 && (
                      <div className="text-sm font-black tabular-nums text-amber-300">
                        {formatBdt(log.amount)}
                      </div>
                    )}
                    <div className="text-[11px] tabular-nums text-slate-400">
                      {formatBdt(log.modBalanceBefore)} → {formatBdt(log.modBalanceAfter)}
                    </div>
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
