import React, { useEffect, useState, useMemo } from 'react';
import {
  Shield,
  Lock,
  Eye,
  EyeOff,
  LogOut,
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  AlertTriangle,
  Clock,
  ArrowLeft,
  History,
  UserCheck,
  Loader2,
} from 'lucide-react';
import {
  ModeratorLogEntry,
  ModeratorQueueItem,
  ModeratorSession,
  ModeratorWalletState,
} from '../types';
import {
  loadSavedModeratorSession,
  moderatorLogin,
  moderatorProcessQueueItem,
  saveModeratorSession,
  subscribeModeratorQueue,
  subscribeModeratorWallet,
} from '../services/moderatorSync';
import { playClickSound, playErrorSound, playSuccessSound } from '../utils/audio';

interface ModeratorPanelProps {
  siteName?: string;
  siteLogoUrl?: string;
  onBackHome: () => void;
}

type ModTab = 'deposits' | 'withdrawals' | 'history';

interface ConfirmActionState {
  item: ModeratorQueueItem;
  action: 'APPROVE_DEPOSIT' | 'REJECT_DEPOSIT' | 'APPROVE_WITHDRAW' | 'REJECT_WITHDRAW';
}

function formatBdt(amount: number): string {
  return `৳${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function actionLabelBn(action: ModeratorLogEntry['action']): string {
  switch (action) {
    case 'APPROVE_DEPOSIT':
      return 'ডিপোজিট অনুমোদিত';
    case 'REJECT_DEPOSIT':
      return 'ডিপোজিট বাতিল';
    case 'APPROVE_WITHDRAW':
      return 'উইথড্র পরিশোধিত';
    case 'REJECT_WITHDRAW':
      return 'উইথড্র বাতিল (রিফান্ড)';
    default:
      return action;
  }
}

export const ModeratorPanel: React.FC<ModeratorPanelProps> = ({
  siteName = '11xbdts',
  siteLogoUrl,
  onBackHome,
}) => {
  const [session, setSession] = useState<ModeratorSession | null>(() => loadSavedModeratorSession());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [wallet, setWallet] = useState<ModeratorWalletState | null>(null);
  const [walletLoaded, setWalletLoaded] = useState(false);
  const [queueItems, setQueueItems] = useState<(ModeratorQueueItem & { createdAtMs: number })[]>([]);
  const [queueError, setQueueError] = useState('');
  const [activeTab, setActiveTab] = useState<ModTab>('deposits');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmActionState | null>(null);
  const [sessionHistory, setSessionHistory] = useState<ModeratorLogEntry[]>([]);

  useEffect(() => {
    if (!session) {
      setWallet(null);
      setWalletLoaded(false);
      setQueueItems([]);
      setQueueError('');
      return;
    }

    const unsubWallet = subscribeModeratorWallet(
      session.walletKey,
      (nextWallet) => {
        setWalletLoaded(true);
        if (!nextWallet) {
          saveModeratorSession(null);
          setSession(null);
          setWallet(null);
          setLoginError('আপনার সেশনটি অ্যাডমিন কর্তৃক বাতিল হয়েছে। পুনরায় লগইন করুন।');
          return;
        }
        setWallet(nextWallet);
      },
      (err) => {
        setWalletLoaded(true);
        setStatusMsg({ tone: 'err', text: `ব্যালেন্স লোড ব্যর্থ: ${err.message}` });
      }
    );

    return () => unsubWallet();
  }, [session]);

  useEffect(() => {
    if (!session || !wallet?.enabled) {
      setQueueItems([]);
      setQueueError('');
      return;
    }
    const unsubQueue = subscribeModeratorQueue(
      (items) => {
        setQueueItems(items);
        setQueueError('');
      },
      (err) => {
        setQueueError(
          err.message.includes('permission')
            ? 'প্যানেলটি বন্ধ থাকায় লেনদেনের তালিকা এখন দেখা যাচ্ছে না।'
            : err.message
        );
      }
    );
    return () => unsubQueue();
  }, [session, wallet?.enabled]);

  const depositItems = useMemo(
    () => queueItems.filter((q) => q.type === 'DEPOSIT'),
    [queueItems]
  );
  const withdrawItems = useMemo(
    () => queueItems.filter((q) => q.type === 'WITHDRAW'),
    [queueItems]
  );

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      playClickSound();
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      setStatusMsg({ tone: 'err', text: 'কপি করা যায়নি, অনুগ্রহ করে ম্যানুয়ালি কপি করুন।' });
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginLoading) return;
    setLoginError('');
    setLoginLoading(true);
    try {
      const nextSession = await moderatorLogin(username, password);
      playSuccessSound();
      setSession(nextSession);
      setPassword('');
      setSessionHistory([]);
      setStatusMsg(null);
    } catch (err) {
      playErrorSound();
      setLoginError(err instanceof Error ? err.message : 'লগইন ব্যর্থ হয়েছে।');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    playClickSound();
    saveModeratorSession(null);
    setSession(null);
    setWallet(null);
    setQueueItems([]);
    setConfirmState(null);
    setStatusMsg(null);
  };

  const handleConfirmAction = async () => {
    if (!session || !confirmState || processingId) return;
    const { item, action } = confirmState;
    setProcessingId(item.id);
    setStatusMsg(null);
    try {
      const result = await moderatorProcessQueueItem({ session, item, action });
      setSessionHistory((prev) => [result.logEntry, ...prev].slice(0, 50));
      playSuccessSound();
      setStatusMsg({
        tone: 'ok',
        text: `${actionLabelBn(action)} — বর্তমান প্যানেল ব্যালেন্স: ${formatBdt(result.nextBalance)}`,
      });
      setConfirmState(null);
    } catch (err) {
      playErrorSound();
      setStatusMsg({
        tone: 'err',
        text: err instanceof Error ? err.message : 'লেনদেন সম্পন্ন করতে সমস্যা হয়েছে।',
      });
      setConfirmState(null);
    } finally {
      setProcessingId(null);
    }
  };

  if (!session) {
    return (
      <div className="min-h-[82vh] flex items-center justify-center px-3 py-8">
        <div className="w-full max-w-md bg-[#111622] border border-emerald-500/25 rounded-2xl p-6 sm:p-7 shadow-2xl shadow-black/40 space-y-5">
          <div className="text-center space-y-2.5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center">
              {siteLogoUrl ? (
                <img
                  src={siteLogoUrl}
                  alt={siteName}
                  className="w-9 h-9 object-contain rounded-lg"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Shield className="w-7 h-7 text-emerald-400" />
              )}
            </div>
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-black tracking-widest uppercase">
                MODERATOR PANEL
              </span>
              <h1 className="text-xl font-black text-white mt-2">মডারেটর লগইন</h1>
              <p className="text-xs text-slate-400 mt-1">
                শুধুমাত্র ডিপোজিট ও উইথড্র সম্পন্ন করার জন্য নির্ধারিত প্যানেল। কোনো মেইল ভেরিফাই প্রয়োজন নেই।
              </p>
            </div>
          </div>

          {loginError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3.5 py-2.5 text-xs font-bold text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 block">ইউজারনেম</label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="মডারেটর ইউজারনেম লিখুন"
                className="w-full px-3.5 py-3 rounded-xl bg-[#0A0E17] border border-white/10 focus:border-emerald-400/60 focus:outline-none text-sm text-white placeholder:text-slate-500"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 block">পাসওয়ার্ড</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="পাসওয়ার্ড লিখুন"
                  className="w-full pl-3.5 pr-11 py-3 rounded-xl bg-[#0A0E17] border border-white/10 focus:border-emerald-400/60 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="পাসওয়ার্ড দেখান/লুকান"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-600 hover:brightness-110 disabled:opacity-60 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>যাচাই হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>লগইন করুন</span>
                </>
              )}
            </button>
          </form>

          <button
            type="button"
            onClick={onBackHome}
            className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>মেইন সাইটে ফিরে যান</span>
          </button>
        </div>
      </div>
    );
  }

  const currentBalance = wallet?.balance ?? 0;
  const isEnabled = Boolean(wallet?.enabled);

  const renderQueueCard = (item: ModeratorQueueItem & { createdAtMs: number }) => {
    const isDeposit = item.type === 'DEPOSIT';
    const insufficient = item.amount > currentBalance;
    const isBusy = processingId === item.id;
    const phone = isDeposit ? item.senderPhone : item.receiverPhone;
    const approveAction = isDeposit ? 'APPROVE_DEPOSIT' : 'APPROVE_WITHDRAW';
    const rejectAction = isDeposit ? 'REJECT_DEPOSIT' : 'REJECT_WITHDRAW';

    return (
      <div
        key={item.id}
        className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-3 hover:border-emerald-500/30 transition-colors"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-black text-white truncate">{item.username}</span>
              {item.method && (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[10px] font-black">
                  {item.method}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 text-[10px] font-bold flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {item.date}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 font-mono truncate">ID: {item.id}</div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-lg font-black tabular-nums text-amber-300">
              {formatBdt(item.amount)}
            </div>
            <div className="text-[10px] font-bold text-slate-400">
              {isDeposit ? 'ডিপোজিট' : 'উইথড্র'}
            </div>
          </div>
        </div>

        {(phone || item.trxId) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {phone && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/8">
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-500 font-bold">
                    {isDeposit ? 'প্রেরকের নম্বর' : 'প্রাপকের নম্বর'}
                  </div>
                  <div className="text-xs font-mono font-bold text-white truncate">{phone}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(phone, `ph_${item.id}`)}
                  className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-slate-300 cursor-pointer shrink-0"
                  title="নম্বর কপি করুন"
                >
                  {copiedKey === `ph_${item.id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}
            {item.trxId && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/8">
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-500 font-bold">Transaction ID</div>
                  <div className="text-xs font-mono font-bold text-emerald-300 truncate">
                    {item.trxId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(item.trxId!, `trx_${item.id}`)}
                  className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-slate-300 cursor-pointer shrink-0"
                  title="TrxID কপি করুন"
                >
                  {copiedKey === `trx_${item.id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {insufficient && (
          <div className="rounded-xl bg-rose-500/12 border border-rose-500/30 px-3 py-2 text-[11px] font-bold text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>
              পর্যাপ্ত প্যানেল ব্যালেন্স নেই — প্রয়োজন {formatBdt(item.amount)}, বর্তমান ব্যালেন্স{' '}
              {formatBdt(currentBalance)}।
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={!isEnabled || insufficient || isBusy}
            onClick={() => {
              playClickSound();
              setConfirmState({ item, action: approveAction });
            }}
            className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isDeposit ? 'অনুমোদন করুন' : 'পরিশোধিত করুন'}</span>
          </button>
          <button
            type="button"
            disabled={!isEnabled || isBusy}
            onClick={() => {
              playClickSound();
              setConfirmState({ item, action: rejectAction });
            }}
            className="py-2.5 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 disabled:opacity-40 text-rose-200 font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            <XCircle className="w-4 h-4" />
            <span>{isDeposit ? 'বাতিল করুন' : 'বাতিল ও রিফান্ড'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-5 space-y-5">
      {/* Top Bar */}
      <header className="bg-[#111622] border border-emerald-500/25 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-black text-white truncate">মডারেটর প্যানেল</h1>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-black ${
                  isEnabled
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                }`}
              >
                {walletLoaded ? (isEnabled ? 'সচল' : 'বন্ধ') : 'লোড হচ্ছে'}
              </span>
            </div>
            <div className="text-xs text-slate-400 truncate">
              অ্যাকাউন্ট: <span className="text-slate-200 font-bold">{wallet?.username || session.username}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 ml-auto">
          <div className="px-3.5 py-2 rounded-xl bg-[#0A0E17] border border-amber-400/30 text-right">
            <div className="text-[10px] font-bold text-slate-400 leading-none">প্যানেল ব্যালেন্স</div>
            <div className="text-base font-black tabular-nums text-amber-300 leading-tight mt-0.5">
              {formatBdt(currentBalance)}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-2.5 rounded-xl bg-white/6 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/35 text-slate-200 hover:text-rose-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">লগআউট</span>
          </button>
        </div>
      </header>

      {/* Disabled Notice */}
      {walletLoaded && !isEnabled && (
        <div className="rounded-2xl bg-rose-950/75 border border-rose-500/45 p-4 text-xs sm:text-sm font-bold text-rose-100 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <div>মডারেটর প্যানেলটি বর্তমানে অ্যাডমিন কর্তৃক বন্ধ করা আছে।</div>
            <div className="text-xs text-rose-200/80 font-normal mt-0.5">
              অ্যাডমিন পুনরায় সচল না করা পর্যন্ত কোনো ডিপোজিট বা উইথড্র সম্পন্ন করা যাবে না।
            </div>
          </div>
        </div>
      )}

      {/* Status Message */}
      {statusMsg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center justify-between gap-3 border ${
            statusMsg.tone === 'ok'
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
          }`}
        >
          <span>{statusMsg.text}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#111622] border border-amber-500/25 rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <Wallet className="w-3.5 h-3.5 text-amber-400" />
            <span>বর্তমান ব্যালেন্স</span>
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums text-amber-300">
            {formatBdt(currentBalance)}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-400" />
            <span>মোট অনুমোদিত ডিপোজিট</span>
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums text-emerald-300">
            {formatBdt(wallet?.totalApprovedDeposits ?? 0)}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <ArrowUpFromLine className="w-3.5 h-3.5 text-sky-400" />
            <span>মোট পরিশোধিত উইথড্র</span>
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums text-sky-300">
            {formatBdt(wallet?.totalApprovedWithdrawals ?? 0)}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
            <XCircle className="w-3.5 h-3.5 text-rose-400" />
            <span>মোট বাতিল</span>
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums text-rose-300">
            {wallet?.totalRejected ?? 0}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-2 bg-[#111622] border border-white/10 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setActiveTab('deposits')}
          className={`py-2.5 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'deposits'
              ? 'bg-emerald-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:bg-white/6'
          }`}
        >
          <ArrowDownToLine className="w-4 h-4 shrink-0" />
          <span className="truncate">ডিপোজিট</span>
          {depositItems.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${
                activeTab === 'deposits' ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {depositItems.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('withdrawals')}
          className={`py-2.5 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'withdrawals'
              ? 'bg-sky-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:bg-white/6'
          }`}
        >
          <ArrowUpFromLine className="w-4 h-4 shrink-0" />
          <span className="truncate">উইথড্র</span>
          {withdrawItems.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${
                activeTab === 'withdrawals' ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {withdrawItems.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`py-2.5 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'history'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:bg-white/6'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span className="truncate">সাম্প্রতিক কাজ</span>
        </button>
      </div>

      {/* Queue Error */}
      {queueError && (
        <div className="rounded-xl bg-amber-500/12 border border-amber-400/30 px-4 py-3 text-xs font-bold text-amber-200">
          {queueError}
        </div>
      )}

      {/* Tab Content */}
      {activeTab === 'deposits' && (
        <div className="space-y-3">
          {depositItems.length === 0 ? (
            <div className="bg-[#111622] border border-white/10 rounded-2xl p-10 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-500/60 mx-auto" />
              <div className="text-sm font-black text-slate-200">কোনো পেন্ডিং ডিপোজিট রিকোয়েস্ট নেই</div>
              <div className="text-xs text-slate-500">নতুন ডিপোজিট এলে স্বয়ংক্রিয়ভাবে এখানে চলে আসবে।</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {depositItems.map(renderQueueCard)}
            </div>
          )}
        </div>
      )}

      {activeTab === 'withdrawals' && (
        <div className="space-y-3">
          {withdrawItems.length === 0 ? (
            <div className="bg-[#111622] border border-white/10 rounded-2xl p-10 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-sky-500/60 mx-auto" />
              <div className="text-sm font-black text-slate-200">কোনো পেন্ডিং উইথড্র আবেদন নেই</div>
              <div className="text-xs text-slate-500">নতুন উইথড্র আবেদন এলে স্বয়ংক্রিয়ভাবে এখানে চলে আসবে।</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {withdrawItems.map(renderQueueCard)}
            </div>
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="bg-[#111622] border border-white/10 rounded-2xl overflow-hidden">
          {sessionHistory.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <History className="w-9 h-9 text-slate-600 mx-auto" />
              <div className="text-sm font-black text-slate-200">এই সেশনে এখনো কোনো কাজ হয়নি</div>
              <div className="text-xs text-slate-500">
                আপনি যেসব ডিপোজিট বা উইথড্র সম্পন্ন করবেন তার সবগুলো এখানে ও অ্যাডমিনের কাছে সংরক্ষিত থাকবে।
              </div>
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {sessionHistory.map((log) => (
                <div key={log.id} className="p-3.5 flex items-center justify-between gap-3 flex-wrap">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          log.action.startsWith('APPROVE')
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {actionLabelBn(log.action)}
                      </span>
                      <span className="text-xs font-bold text-white truncate">{log.username}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {log.method ? `${log.method} • ` : ''}
                      {log.phoneOrTrx ? `${log.phoneOrTrx} • ` : ''}
                      {log.date}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black tabular-nums text-amber-300">
                      {formatBdt(log.amount)}
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      {formatBdt(log.modBalanceBefore)} → {formatBdt(log.modBalanceAfter)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#111622] border border-white/15 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="space-y-1">
              <h2 className="text-base font-black text-white">
                {actionLabelBn(confirmState.action).replace('অনুমোদিত', 'অনুমোদন').replace('পরিশোধিত', 'পরিশোধ')} নিশ্চিত করুন
              </h2>
              <p className="text-xs text-slate-400">
                নিচের তথ্য ভালোভাবে যাচাই করে নিশ্চিত করুন।
              </p>
            </div>

            <div className="rounded-xl bg-[#0A0E17] border border-white/10 p-3.5 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">খেলোয়াড়</span>
                <span className="font-bold text-white">{confirmState.item.username}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">পরিমাণ</span>
                <span className="font-black tabular-nums text-amber-300">
                  {formatBdt(confirmState.item.amount)}
                </span>
              </div>
              {confirmState.item.method && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">মাধ্যম</span>
                  <span className="font-bold text-slate-200">{confirmState.item.method}</span>
                </div>
              )}
              {(confirmState.item.senderPhone || confirmState.item.receiverPhone) && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">নম্বর</span>
                  <span className="font-mono font-bold text-slate-200">
                    {confirmState.item.senderPhone || confirmState.item.receiverPhone}
                  </span>
                </div>
              )}
              {confirmState.action.startsWith('APPROVE') && (
                <div className="pt-2 mt-1 border-t border-white/10 flex justify-between gap-2">
                  <span className="text-slate-400">প্যানেল ব্যালেন্স</span>
                  <span className="font-black tabular-nums text-emerald-300">
                    {formatBdt(currentBalance)} →{' '}
                    {formatBdt(Math.max(0, currentBalance - confirmState.item.amount))}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={Boolean(processingId)}
                onClick={() => setConfirmState(null)}
                className="py-2.5 rounded-xl bg-white/8 hover:bg-white/14 text-slate-200 text-xs font-bold cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                disabled={Boolean(processingId)}
                onClick={handleConfirmAction}
                className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                  confirmState.action.startsWith('APPROVE')
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    : 'bg-rose-500 hover:bg-rose-400 text-white'
                }`}
              >
                {processingId ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>প্রসেস হচ্ছে...</span>
                  </>
                ) : (
                  <span>নিশ্চিত করুন</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
