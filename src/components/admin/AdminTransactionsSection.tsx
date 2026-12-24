import React, { useState } from 'react';
import {
  ArrowDownToLine,
  CircleDollarSign,
  Search,
  Copy,
  Check,
  X,
  Send,
  PlusCircle,
  MinusCircle,
  Trash2,
} from 'lucide-react';
import { Transaction, SiteSettings, PaymentMethod } from '../../types';
import { CloudUserRecord } from '../../services/firestoreSync';
import { TxFilter, buildWhatsAppHref, buildTelegramHref } from './adminTypes';

export interface DirectTxPayload {
  userId: string;
  txType: 'DEPOSIT' | 'WITHDRAW';
  amount: number;
  method?: PaymentMethod;
  accountNumber?: string;
  note?: string;
}

interface AdminTransactionsSectionProps {
  mode: 'deposit' | 'withdraw';
  txs: Transaction[];
  users: CloudUserRecord[];
  siteSettings: SiteSettings;
  processingTxId: string | null;
  onApproveTx: (tx: Transaction) => void;
  onRejectTx: (tx: Transaction) => void;
  onChangeTxStatus: (tx: Transaction, nextStatus: 'PENDING' | 'COMPLETED' | 'REJECTED') => void;
  onDeleteTx: (tx: Transaction) => void;
  onDirectTransaction: (payload: DirectTxPayload) => Promise<{ ok: boolean; error?: string }>;
}

export const AdminTransactionsSection: React.FC<AdminTransactionsSectionProps> = ({
  mode,
  txs,
  users,
  siteSettings,
  processingTxId,
  onApproveTx,
  onRejectTx,
  onChangeTxStatus,
  onDeleteTx,
  onDirectTransaction,
}) => {
  const [filter, setFilter] = useState<TxFilter>('ALL');
  const [search, setSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [directUserId, setDirectUserId] = useState<string>('');
  const [directAmount, setDirectAmount] = useState<string>('');
  const [directMethod, setDirectMethod] = useState<string>('');
  const [directPhone, setDirectPhone] = useState<string>('');
  const [directNote, setDirectNote] = useState<string>('');
  const [directSubmitting, setDirectSubmitting] = useState(false);
  const [directError, setDirectError] = useState<string>('');

  const userMap = new Map<string, CloudUserRecord>();
  for (const u of users) {
    userMap.set(u.uid, u);
  }

  const pendingList = txs.filter((t) => t.status === 'PENDING');
  const completedList = txs.filter((t) => t.status === 'COMPLETED');
  const rejectedList = txs.filter((t) => t.status === 'REJECTED');

  const totalCompletedAmount = completedList.reduce((sum, t) => sum + (t.amount || 0), 0);

  const filtered = txs.filter((t) => {
    if (filter !== 'ALL' && t.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const usr = userMap.get(t.userId);
    return (
      t.id.toLowerCase().includes(q) ||
      t.userId.toLowerCase().includes(q) ||
      (usr?.username || '').toLowerCase().includes(q) ||
      (t.trxId || '').toLowerCase().includes(q) ||
      (t.senderPhone || '').toLowerCase().includes(q) ||
      (t.receiverPhone || '').toLowerCase().includes(q)
    );
  });

  const handleCopy = (key: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  const isDeposit = mode === 'deposit';

  const renderNotifyLinks = (tx: Transaction) => {
    const enabled = isDeposit ? siteSettings.notifyOnDeposit : siteSettings.notifyOnWithdraw;
    if (!enabled) return null;
    const summary = `[${siteSettings.siteName}] ${isDeposit ? 'ডিপোজিট' : 'উইথড্র'} · পরিমাণ: ৳${tx.amount} · মাধ্যম: ${tx.method || '-'} · নম্বর: ${tx.senderPhone || tx.receiverPhone || '-'}${tx.trxId ? ` · TrxID: ${tx.trxId}` : ''} · স্ট্যাটাস: ${tx.status}`;
    return (
      <div className="inline-flex items-center gap-1">
        {siteSettings.notifyWhatsappEnabled && siteSettings.notifyWhatsappNumber.trim() && (
          <a
            href={buildWhatsAppHref(siteSettings.notifyWhatsappNumber, summary)}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/25 text-emerald-300 font-bold text-[10px] inline-flex items-center gap-1"
            title="WhatsApp অ্যালার্ট"
          >
            <Send className="w-3 h-3" /> WA
          </a>
        )}
        {siteSettings.notifyTelegramEnabled && siteSettings.notifyTelegramTarget.trim() && (
          <a
            href={buildTelegramHref(siteSettings.notifyTelegramTarget, summary)}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 text-sky-300 font-bold text-[10px] inline-flex items-center gap-1"
            title="Telegram অ্যালার্ট"
          >
            <Send className="w-3 h-3" /> TG
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isDeposit
                ? 'bg-emerald-500/15 border-emerald-400/25 text-emerald-400'
                : 'bg-rose-500/15 border-rose-400/25 text-rose-400'
            }`}
          >
            {isDeposit ? (
              <ArrowDownToLine className="w-5 h-5" />
            ) : (
              <CircleDollarSign className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="text-base font-black text-white">
              {isDeposit ? `ডিপোজিট তালিকা (${txs.length})` : `উইথড্র তালিকা (${txs.length})`}
            </h2>
            <p className="text-xs text-slate-400">
              {isDeposit
                ? 'গ্রাহকদের ডিপোজিট, পেমেন্ট মেথড, প্রেরকের নম্বর ও TrxID যাচাই'
                : 'গ্রাহকদের টাকা উত্তোলনের আবেদন, গ্রহণের নম্বর ও পরিশোধ অবস্থা'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`px-3 py-1.5 rounded-lg border font-black tabular-nums ${
              isDeposit
                ? 'bg-emerald-500/12 border-emerald-400/25 text-emerald-300'
                : 'bg-rose-500/12 border-rose-400/25 text-rose-300'
            }`}
          >
            {isDeposit ? 'মোট জমা:' : 'মোট পরিশোধিত:'} ৳{totalCompletedAmount.toLocaleString()}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-amber-500/12 border border-amber-400/25 text-amber-300 font-bold tabular-nums">
            অপেক্ষমান: {pendingList.length}
          </span>
        </div>
      </div>

      {/* Temporary Pending Deposit Requests Queue (above Direct Deposit form) */}
      {isDeposit && pendingList.length > 0 && (
        <div className="bg-[#111622] border border-amber-500/40 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg shadow-amber-500/5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />
              <h3 className="text-sm font-black text-amber-300">
                নতুন ডিপোজিট রিকোয়েস্ট ({pendingList.length})
              </h3>
            </div>
            <span className="text-[11px] font-bold text-slate-400">
              সম্পন্ন বা বাতিল করলেই এখান থেকে সরে যাবে
            </span>
          </div>

          <div className="space-y-2.5">
            {pendingList.map((tx) => {
              const usr = userMap.get(tx.userId);
              const isProcessing = processingTxId === tx.id;
              return (
                <div
                  key={tx.id}
                  className="rounded-xl bg-[#0A0E17] border border-amber-500/25 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1 text-xs">
                    <div>
                      <div className="text-[10px] font-bold text-slate-400">ইউজার</div>
                      <div className="font-black text-white truncate">
                        {usr ? (
                          usr.username
                        ) : (
                          <span className="text-amber-300">মুছে ফেলা / অজানা ইউজার</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono truncate">
                        ID: {tx.userId.slice(0, 12)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-slate-400">টাকার পরিমাণ</div>
                      <div className="text-base font-black text-emerald-400 tabular-nums">
                        ৳{tx.amount.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-slate-400 whitespace-nowrap">{tx.date}</div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-slate-400">মাধ্যম ও নম্বর</div>
                      <div className="font-bold text-slate-200">{tx.method || 'বিকাশ'}</div>
                      <div className="inline-flex items-center gap-1 max-w-full">
                        <span className="font-mono font-bold text-white truncate">
                          {tx.senderPhone || 'নম্বর নেই'}
                        </span>
                        {tx.senderPhone && (
                          <button
                            type="button"
                            onClick={() => handleCopy(`qph_${tx.id}`, tx.senderPhone || '')}
                            className="p-0.5 rounded bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0"
                            title="নম্বর কপি"
                          >
                            {copiedKey === `qph_${tx.id}` ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-slate-400">TrxID / বিবরণ</div>
                      {tx.trxId ? (
                        <button
                          type="button"
                          onClick={() => handleCopy(`qtrx_${tx.id}`, tx.trxId || '')}
                          className="mt-0.5 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/25 font-mono text-[11px] font-bold text-amber-200 inline-flex items-center gap-1 cursor-pointer max-w-full"
                        >
                          <span className="truncate">{tx.trxId}</span>
                          {copiedKey === `qtrx_${tx.id}` ? (
                            <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : (
                            <Copy className="w-3 h-3 shrink-0" />
                          )}
                        </button>
                      ) : (
                        <div className="text-slate-400 font-bold mt-0.5">দেওয়া হয়নি</div>
                      )}
                      {tx.note && (
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">{tx.note}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => onApproveTx(tx)}
                      className="flex-1 lg:flex-none px-4 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      <span>{isProcessing ? 'প্রসেস হচ্ছে...' : 'সম্পন্ন করুন'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => onRejectTx(tx)}
                      className="flex-1 lg:flex-none px-4 h-10 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-500/35 text-rose-300 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <X className="w-4 h-4" />
                      <span>বাতিল করুন</span>
                    </button>
                    {confirmDeleteId === `q_${tx.id}` ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteTx(tx);
                          }}
                          className="px-2.5 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] cursor-pointer whitespace-nowrap"
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-[11px] cursor-pointer"
                        >
                          না
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => setConfirmDeleteId(`q_${tx.id}`)}
                        title="রিকোয়েস্টটি ডিলিট করুন"
                        className="h-10 w-10 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/35 text-slate-400 hover:text-rose-300 inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Direct Deposit / Withdraw Without Request Card */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setDirectError('');
          const chosenUid = directUserId || users[0]?.uid || '';
          if (!chosenUid) {
            setDirectError('দয়া করে একজন ইউজার সিলেক্ট করুন।');
            return;
          }
          const amt = Number(directAmount);
          if (!Number.isFinite(amt) || amt <= 0) {
            setDirectError('দয়া করে ০-এর বেশি সঠিক পরিমাণ লিখুন।');
            return;
          }
          setDirectSubmitting(true);
          const res = await onDirectTransaction({
            userId: chosenUid,
            txType: isDeposit ? 'DEPOSIT' : 'WITHDRAW',
            amount: amt,
            method: (directMethod || undefined) as PaymentMethod | undefined,
            accountNumber: directPhone.trim() || undefined,
            note: directNote.trim() || undefined,
          });
          setDirectSubmitting(false);
          if (!res.ok) {
            setDirectError(res.error || 'লেনদেন ব্যর্থ হয়েছে।');
          } else {
            setDirectAmount('');
            setDirectPhone('');
            setDirectNote('');
          }
        }}
        className={`bg-[#111622] border rounded-2xl p-4 sm:p-5 space-y-3.5 ${
          isDeposit ? 'border-emerald-500/25' : 'border-rose-500/25'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                isDeposit
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
              }`}
            >
              {isDeposit ? (
                <PlusCircle className="w-4 h-4" />
              ) : (
                <MinusCircle className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                {isDeposit
                  ? 'সরাসরি ডিপোজিট করুন (রিকোয়েস্ট ছাড়া)'
                  : 'সরাসরি উইথড্র করুন (রিকোয়েস্ট ছাড়া)'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isDeposit
                  ? 'রিকোয়েস্ট না থাকলেও ইউজার সিলেক্ট করে সরাসরি ব্যালেন্স যোগ করুন — ইউজারের প্রোফাইল হিস্টোরিতে যুক্ত হবে'
                  : 'রিকোয়েস্ট না থাকলেও ইউজার সিলেক্ট করে সরাসরি ব্যালেন্স থেকে উইথড্র করুন — ইউজারের প্রোফাইল হিস্টোরিতে যুক্ত হবে'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[100, 500, 1000, 5000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDirectAmount(String(preset))}
                className="px-2.5 py-1 rounded-lg bg-[#0A0E17] hover:bg-white/10 border border-white/12 text-amber-300 font-bold text-[11px] tabular-nums cursor-pointer"
              >
                ৳{preset}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              ইউজার সিলেক্ট করুন
            </label>
            <select
              value={directUserId || users[0]?.uid || ''}
              onChange={(e) => setDirectUserId(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
            >
              {users.length === 0 ? (
                <option value="">কোনো ইউজার নেই</option>
              ) : (
                users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.username} ({u.phone || 'নম্বর নেই'}) — ৳{u.balance}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              টাকার পরিমাণ (৳)
            </label>
            <input
              type="number"
              min={1}
              step="any"
              value={directAmount}
              onChange={(e) => setDirectAmount(e.target.value)}
              placeholder="যেমন: 500"
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              মাধ্যম (ঐচ্ছিক)
            </label>
            <select
              value={directMethod}
              onChange={(e) => setDirectMethod(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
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
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              নম্বর / নোট (ঐচ্ছিক)
            </label>
            <input
              type="text"
              maxLength={100}
              value={directNote}
              onChange={(e) => setDirectNote(e.target.value)}
              placeholder={isDeposit ? 'যেমন: ক্যাশ / বোনাস' : 'যেমন: ক্যাশ পেমেন্ট'}
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              maxLength={32}
              value={directPhone}
              onChange={(e) => setDirectPhone(e.target.value)}
              placeholder={
                isDeposit
                  ? 'প্রেরকের নম্বর (ঐচ্ছিক — চাইলে খালি রাখুন)'
                  : 'গ্রাহকের নম্বর (ঐচ্ছিক — চাইলে খালি রাখুন)'
              }
              className="w-full sm:max-w-xs h-9 rounded-xl bg-[#0A0E17] border border-white/12 px-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            {directError && (
              <p className="text-[11px] text-rose-300 font-bold mt-1.5">{directError}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={directSubmitting || users.length === 0}
            className={`px-4 py-2.5 rounded-xl font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all ${
              isDeposit
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'bg-rose-500 hover:bg-rose-400 text-white'
            }`}
          >
            {isDeposit ? (
              <PlusCircle className="w-4 h-4" />
            ) : (
              <MinusCircle className="w-4 h-4" />
            )}
            <span>
              {directSubmitting
                ? 'প্রসেস হচ্ছে...'
                : isDeposit
                  ? 'সরাসরি ডিপোজিট সম্পন্ন করুন'
                  : 'সরাসরি উইথড্র সম্পন্ন করুন'}
            </span>
          </button>
        </div>
      </form>

      {/* Filter + Table */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isDeposit
                  ? 'ইউজারনেম, আইডি, TrxID বা প্রেরকের নম্বর দিয়ে খুঁজুন...'
                  : 'ইউজারনেম, আইডি বা প্রাপকের নম্বর দিয়ে খুঁজুন...'
              }
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'ALL', label: `সকল (${txs.length})` },
                { id: 'PENDING', label: `অপেক্ষমান (${pendingList.length})` },
                {
                  id: 'COMPLETED',
                  label: `${isDeposit ? 'অনুমোদিত' : 'পরিশোধিত'} (${completedList.length})`,
                },
                { id: 'REJECTED', label: `বাতিল (${rejectedList.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-[#0A0E17] border border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            {isDeposit ? 'কোনো ডিপোজিট আবেদন পাওয়া যায়নি।' : 'কোনো উইথড্র আবেদন পাওয়া যায়নি।'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-bold text-slate-400 uppercase">
                  <th className="py-3 px-2">{isDeposit ? 'ডিপোজিট আইডি' : 'উইথড্র আইডি'}</th>
                  <th className="py-3 px-2">ইউজারনেম</th>
                  <th className="py-3 px-2">পরিমাণ</th>
                  <th className="py-3 px-2">{isDeposit ? 'মেথড ও প্রেরকের নম্বর' : 'মেথড ও গ্রহণের নম্বর'}</th>
                  <th className="py-3 px-2">{isDeposit ? 'ট্রানজেকশন আইডি (TrxID)' : 'নোট'}</th>
                  <th className="py-3 px-2">তারিখ ও সময়</th>
                  <th className="py-3 px-2">স্ট্যাটাস</th>
                  <th className="py-3 px-2 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {filtered.map((tx) => {
                  const usr = userMap.get(tx.userId);
                  const phoneVal = isDeposit ? tx.senderPhone : tx.receiverPhone;
                  return (
                    <tr key={tx.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-2 align-top">
                        <button
                          type="button"
                          onClick={() => handleCopy(`txid_${tx.id}`, tx.id)}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                        >
                          <span>{tx.id.slice(0, 14)}</span>
                          {copiedKey === `txid_${tx.id}` ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-500" />
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <div className="font-black text-white">
                          {usr ? (
                            usr.username
                          ) : (
                            <span className="text-amber-300">মুছে ফেলা / অজানা ইউজার</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          ID: {tx.userId.slice(0, 12)}
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <span
                          className={`font-black text-sm tabular-nums ${
                            isDeposit ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          ৳{tx.amount.toLocaleString()}
                        </span>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-white/8 border border-white/10 text-[11px] font-bold text-slate-200">
                            {tx.method || 'বিকাশ'}
                          </span>
                          <span className="font-mono font-bold text-white">{phoneVal || 'নম্বর নেই'}</span>
                          {phoneVal && (
                            <button
                              type="button"
                              onClick={() => handleCopy(`ph_${tx.id}`, phoneVal)}
                              className="p-1 rounded bg-white/6 hover:bg-white/15 text-slate-300 cursor-pointer"
                              title="নম্বর কপি"
                            >
                              {copiedKey === `ph_${tx.id}` ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        {isDeposit ? (
                          tx.trxId ? (
                            <button
                              type="button"
                              onClick={() => handleCopy(`trx_${tx.id}`, tx.trxId || '')}
                              className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/25 font-mono text-[11px] font-bold text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>{tx.trxId}</span>
                              {copiedKey === `trx_${tx.id}` ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-500">নেই</span>
                          )
                        ) : (
                          <span className="text-slate-400">{tx.note || 'নেই'}</span>
                        )}
                      </td>
                      <td className="py-3 px-2 align-top text-[11px] text-slate-400 whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-3 px-2 align-top">
                        <select
                          aria-label="স্ট্যাটাস পরিবর্তন"
                          disabled={processingTxId === tx.id}
                          value={tx.status}
                          onChange={(e) =>
                            onChangeTxStatus(
                              tx,
                              e.target.value as 'PENDING' | 'COMPLETED' | 'REJECTED'
                            )
                          }
                          className={`px-2 py-1 rounded text-[11px] font-bold border outline-none cursor-pointer disabled:opacity-50 ${
                            tx.status === 'COMPLETED'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25'
                              : tx.status === 'REJECTED'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-400/25'
                                : 'bg-amber-500/15 text-amber-300 border-amber-400/25'
                          }`}
                        >
                          <option value="PENDING" className="bg-[#0A0E17] text-amber-300">
                            অপেক্ষমান
                          </option>
                          <option value="COMPLETED" className="bg-[#0A0E17] text-emerald-300">
                            {isDeposit ? 'অনুমোদিত' : 'পরিশোধিত'}
                          </option>
                          <option value="REJECTED" className="bg-[#0A0E17] text-rose-300">
                            বাতিল
                          </option>
                        </select>
                      </td>
                      <td className="py-3 px-2 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {renderNotifyLinks(tx)}
                          {tx.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                disabled={processingTxId === tx.id}
                                onClick={() => onApproveTx(tx)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{isDeposit ? 'অনুমোদন' : 'সম্পন্ন'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={processingTxId === tx.id}
                                onClick={() => onRejectTx(tx)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-500/30 text-rose-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>{isDeposit ? 'বাতিল' : 'বাতিল ও রিফান্ড'}</span>
                              </button>
                            </>
                          )}
                          {confirmDeleteId === tx.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={processingTxId === tx.id}
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  onDeleteTx(tx);
                                }}
                                className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] cursor-pointer whitespace-nowrap"
                              >
                                নিশ্চিত?
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-[11px] cursor-pointer"
                              >
                                না
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={processingTxId === tx.id}
                              onClick={() => setConfirmDeleteId(tx.id)}
                              className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/35 text-slate-400 hover:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              title="লেনদেনটি স্থায়ীভাবে ডিলিট করুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>ডিলিট</span>
                            </button>
                          )}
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
    </div>
  );
};
