import React, { useState, useEffect, useMemo } from 'react';
import {
  Share2,
  Plus,
  Search,
  Copy,
  Check,
  Power,
  Trash2,
  Gift,
  Users,
  Link as LinkIcon,
  Save,
  UserCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  MessageCircle,
  X,
  Wallet,
  Calendar,
} from 'lucide-react';
import { ReferralCodeItem, AffiliateRequestItem } from '../../types';
import { CloudUserRecord } from '../../services/firestoreSync';
import {
  buildShortReferralDisplay,
  buildShortReferralUrl,
  getShortReferralHost,
} from '../../utils/referralUrl';

interface AdminReferralsSectionProps {
  referralCodes: ReferralCodeItem[];
  affiliateRequests: AffiliateRequestItem[];
  users: CloudUserRecord[];
  onCreateReferralCode: (code: string, agentName: string, bonusAmount: number) => Promise<void>;
  onUpdateReferralCode: (item: ReferralCodeItem) => Promise<void>;
  onDeleteReferralCode: (code: string) => Promise<void>;
  onApproveAffiliateRequest: (
    req: AffiliateRequestItem,
    finalCode: string,
    bonusAmount: number
  ) => Promise<void>;
  onRejectAffiliateRequest: (reqId: string) => Promise<void>;
  onDeleteAffiliateRequest: (reqId: string) => Promise<void>;
}

export const AdminReferralsSection: React.FC<AdminReferralsSectionProps> = ({
  referralCodes,
  affiliateRequests,
  users,
  onCreateReferralCode,
  onUpdateReferralCode,
  onDeleteReferralCode,
  onApproveAffiliateRequest,
  onRejectAffiliateRequest,
  onDeleteAffiliateRequest,
}) => {
  const [newCode, setNewCode] = useState('');
  const [newAgentName, setNewAgentName] = useState('');
  const [newBonusAmount, setNewBonusAmount] = useState('50');
  const [savingNew, setSavingNew] = useState(false);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');
  const [editBonuses, setEditBonuses] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Affiliate approval queue state
  const [affFilter, setAffFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [affDraftCodes, setAffDraftCodes] = useState<Record<string, string>>({});
  const [affDraftBonuses, setAffDraftBonuses] = useState<Record<string, string>>({});
  const [processingAffId, setProcessingAffId] = useState<string | null>(null);

  // Selected referral code users modal state
  const [selectedCodeItem, setSelectedCodeItem] = useState<ReferralCodeItem | null>(null);
  const [modalSearch, setModalSearch] = useState('');

  useEffect(() => {
    if (!selectedCodeItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedCodeItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCodeItem]);

  const pendingAffCount = affiliateRequests.filter((r) => r.status === 'PENDING').length;
  const approvedAffCount = affiliateRequests.filter((r) => r.status === 'APPROVED').length;
  const rejectedAffCount = affiliateRequests.filter((r) => r.status === 'REJECTED').length;

  const filteredAffRequests = affiliateRequests.filter((r) => {
    if (affFilter !== 'ALL' && r.status !== affFilter) return false;
    return true;
  });

  const activeCount = referralCodes.filter((c) => c.active).length;
  const pausedCount = referralCodes.length - activeCount;

  const usageUsersMap = useMemo(() => {
    const map = new Map<string, CloudUserRecord[]>();
    for (const u of users) {
      const code = (u.referralCode || '').trim().toUpperCase();
      if (!code) continue;
      const list = map.get(code);
      if (list) {
        list.push(u);
      } else {
        map.set(code, [u]);
      }
    }
    return map;
  }, [users]);

  const selectedCodeUsers = useMemo(() => {
    if (!selectedCodeItem) return [];
    return usageUsersMap.get(selectedCodeItem.code.trim().toUpperCase()) || [];
  }, [selectedCodeItem, usageUsersMap]);

  const filteredSelectedUsers = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    if (!q) return selectedCodeUsers;
    return selectedCodeUsers.filter(
      (u) =>
        (u.username || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.country || '').toLowerCase().includes(q)
    );
  }, [selectedCodeUsers, modalSearch]);

  const selectedTotalBalance = useMemo(
    () =>
      selectedCodeUsers.reduce(
        (sum, u) => sum + (Number.isFinite(Number(u.balance)) ? Number(u.balance) : 0),
        0
      ),
    [selectedCodeUsers]
  );

  const shortHost = getShortReferralHost();

  const handleCopyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingNew || !newCode.trim()) return;
    setSavingNew(true);
    try {
      await onCreateReferralCode(
        newCode,
        newAgentName,
        Math.max(0, Math.min(5000, Math.round(Number(newBonusAmount) || 0)))
      );
      setNewCode('');
      setNewAgentName('');
      setNewBonusAmount('50');
    } finally {
      setSavingNew(false);
    }
  };

  const handleApproveAff = async (req: AffiliateRequestItem) => {
    if (processingAffId) return;
    const codeDraft = (affDraftCodes[req.id] ?? req.desiredCode)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    const bonusDraft = Math.max(
      0,
      Math.min(5000, Math.round(Number(affDraftBonuses[req.id] ?? '50') || 0))
    );
    setProcessingAffId(req.id);
    try {
      await onApproveAffiliateRequest(req, codeDraft, bonusDraft);
    } finally {
      setProcessingAffId(null);
    }
  };

  const handleRejectAff = async (reqId: string) => {
    if (processingAffId) return;
    setProcessingAffId(reqId);
    try {
      await onRejectAffiliateRequest(reqId);
    } finally {
      setProcessingAffId(null);
    }
  };

  const filteredCodes = referralCodes.filter((item) => {
    if (filterStatus === 'ACTIVE' && !item.active) return false;
    if (filterStatus === 'PAUSED' && item.active) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.code.toLowerCase().includes(q) ||
      item.agentName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0">
            <Share2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">
              এফিলিয়েট আবেদন ও রেফারেল কোড ({referralCodes.length})
            </h2>
            <p className="text-xs text-slate-400">
              নতুন এফিলিয়েট আবেদন এপ্রুভ করলেই কেবল আবেদনকারীর কোড ও লিংক সক্রিয় হবে। সক্রিয় কোডে ইউজার সাইনআপ করলে বোনাস অটো যুক্ত হবে।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 font-bold tabular-nums">
            অপেক্ষমাণ আবেদন: {pendingAffCount}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-emerald-500/12 border border-emerald-400/25 text-emerald-300 font-bold tabular-nums">
            সক্রিয় কোড: {activeCount}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-rose-500/12 border border-rose-400/25 text-rose-300 font-bold tabular-nums">
            বন্ধ: {pausedCount}
          </span>
        </div>
      </div>

      {/* Affiliate Applications Queue */}
      <div className="bg-[#111622] border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h3 className="text-sm font-black text-white">
                এফিলিয়েট / রেফারেল আবেদন তালিকা ({affiliateRequests.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                আবেদন যাচাই করে কোড ও সাইনআপ বোনাস নির্ধারণ করে &quot;এপ্রুভ ও সক্রিয় করুন&quot; চাপুন।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'ALL', label: `সকল (${affiliateRequests.length})` },
                { id: 'PENDING', label: `অপেক্ষমাণ (${pendingAffCount})` },
                { id: 'APPROVED', label: `অনুমোদিত (${approvedAffCount})` },
                { id: 'REJECTED', label: `বাতিল (${rejectedAffCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setAffFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer whitespace-nowrap ${
                  affFilter === t.id
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-[#0A0E17] border border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {filteredAffRequests.length === 0 ? (
          <div className="rounded-xl bg-[#0A0E17] border border-white/8 py-6 text-center text-xs text-slate-400">
            এই ক্যাটাগরিতে এখনো কোনো এফিলিয়েট আবেদন নেই।
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAffRequests.map((req) => {
              const codeDraft = affDraftCodes[req.id] ?? req.desiredCode;
              const bonusDraft =
                affDraftBonuses[req.id] ??
                String(typeof req.bonusAmount === 'number' ? req.bonusAmount : 50);
              const approvedCode = req.assignedCode || req.desiredCode;
              const approvedShareUrl = buildShortReferralUrl(approvedCode);
              const isBusy = processingAffId === req.id;

              return (
                <div
                  key={req.id}
                  className="rounded-xl bg-[#0A0E17] border border-white/12 p-3.5 sm:p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-white">{req.applicantName}</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black ${
                            req.status === 'PENDING'
                              ? 'bg-amber-500/15 border border-amber-400/35 text-amber-300'
                              : req.status === 'APPROVED'
                                ? 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-300'
                                : 'bg-rose-500/15 border border-rose-400/35 text-rose-300'
                          }`}
                        >
                          {req.status === 'PENDING' ? (
                            <>
                              <Clock className="w-3 h-3" /> অপেক্ষমাণ
                            </>
                          ) : req.status === 'APPROVED' ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> অনুমোদিত ও সক্রিয়
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" /> বাতিল
                            </>
                          )}
                        </span>
                        <span className="text-[11px] text-slate-500">{req.date}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{req.phone}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(`aff_phone_${req.id}`, req.phone)}
                            className="p-1 rounded bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer"
                            title="নম্বর কপি"
                          >
                            {copiedKey === `aff_phone_${req.id}` ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </span>
                        {req.contactChannel && (
                          <span className="inline-flex items-center gap-1 text-sky-300">
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>{req.contactChannel}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteAffiliateRequest(req.id)}
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 cursor-pointer"
                      title="আবেদন ডিলিট"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {req.promotionInfo && (
                    <div className="text-xs text-slate-300 bg-white/[0.03] border border-white/8 rounded-lg px-3 py-2">
                      <span className="text-slate-400 font-bold">তথ্য: </span>
                      {req.promotionInfo}
                    </div>
                  )}

                  {req.status === 'APPROVED' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/8 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 rounded bg-amber-500/15 border border-amber-400/30 font-mono font-black text-amber-300">
                          {approvedCode}
                        </span>
                        <span className="px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-400/30 font-bold text-emerald-300 tabular-nums">
                          বোনাস: ৳{req.bonusAmount ?? 0}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(`aff_approved_link_${req.id}`, approvedShareUrl)
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedKey === `aff_approved_link_${req.id}` ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> লিংক কপি হয়েছে
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> রেফারেল লিংক কপি
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-white/8">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400">
                          রেফারেল কোড
                        </label>
                        <input
                          type="text"
                          maxLength={32}
                          value={codeDraft}
                          onChange={(e) =>
                            setAffDraftCodes((prev) => ({
                              ...prev,
                              [req.id]: e.target.value
                                .toUpperCase()
                                .replace(/[^A-Z0-9_-]/g, ''),
                            }))
                          }
                          className="w-36 h-9 rounded-lg bg-[#111622] border border-amber-500/30 px-2.5 text-xs font-mono font-black text-amber-200 focus:outline-none focus:border-amber-400"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-emerald-300">
                          সাইনআপ বোনাস (৳)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={5000}
                          value={bonusDraft}
                          onChange={(e) =>
                            setAffDraftBonuses((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          className="w-24 h-9 rounded-lg bg-[#111622] border border-emerald-500/30 px-2.5 text-xs font-black text-emerald-300 tabular-nums focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          disabled={isBusy || !codeDraft.trim()}
                          onClick={() => handleApproveAff(req)}
                          className="h-9 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isBusy ? 'প্রসেস হচ্ছে...' : 'এপ্রুভ ও সক্রিয় করুন'}</span>
                        </button>

                        {req.status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRejectAff(req.id)}
                            className="h-9 px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 font-bold text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>বাতিল</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Short Referral URL Format Preview */}
      <div className="bg-[#111622] border border-violet-500/25 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <LinkIcon className="w-4 h-4 text-violet-400 shrink-0" />
          <div className="min-w-0">
            <div className="font-black text-violet-200">
              এজেন্ট রেফারেল লিংক ফরম্যাট: <span className="font-mono text-white">{shortHost}/code</span>
            </div>
            <div className="text-[11px] text-slate-400">
              যেকোনো কোডের লিংক কপি করে শেয়ার করলে রেজিস্ট্রেশন পেজে কোডটি অটো বসে যাবে।
            </div>
          </div>
        </div>
      </div>

      {/* Create New Referral Code + Signup Bonus Form */}
      <form
        onSubmit={handleCreate}
        className="bg-[#111622] border border-amber-500/25 rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
          <Plus className="w-4 h-4" />
          <span>নতুন রেফারেল কোড যোগ করুন (ম্যানুয়াল ও বোনাস সহ)</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">রেফারেল কোড *</label>
            <input
              type="text"
              required
              maxLength={32}
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
              placeholder="যেমন: VIP100 বা ROHAN99"
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-sm font-mono font-bold text-amber-200 placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">এজেন্টের নাম / নোট (ঐচ্ছিক)</label>
            <input
              type="text"
              maxLength={64}
              value={newAgentName}
              onChange={(e) => setNewAgentName(e.target.value)}
              placeholder="যেমন: Rahim Agent"
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-emerald-300 flex items-center gap-1">
              <Gift className="w-3.5 h-3.5" />
              <span>রেজিস্ট্রেশন বোনাস (৳)</span>
            </label>
            <input
              type="number"
              min={0}
              max={5000}
              value={newBonusAmount}
              onChange={(e) => setNewBonusAmount(e.target.value)}
              placeholder="যেমন: 50 বা 100"
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-emerald-500/35 px-3 text-sm font-black text-emerald-300 tabular-nums placeholder-slate-500 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <button
            type="submit"
            disabled={savingNew || !newCode.trim()}
            className="h-10 px-5 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-50 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-md shadow-amber-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>{savingNew ? 'সেভ হচ্ছে...' : '+ সেভ করুন'}</span>
          </button>
        </div>
      </form>

      {/* Search + Code Table */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="রেফারেল কোড বা এজেন্টের নাম দিয়ে খুঁজুন..."
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                { id: 'ALL', label: `সকল (${referralCodes.length})` },
                { id: 'ACTIVE', label: `সক্রিয় (${activeCount})` },
                { id: 'PAUSED', label: `বন্ধ (${pausedCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterStatus(t.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer whitespace-nowrap ${
                  filterStatus === t.id
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-[#0A0E17] border border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {filteredCodes.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            এখনো কোনো রেফারেল কোড যোগ করা হয়নি। উপরের ফর্ম থেকে নতুন কোড ও বোনাস যোগ করুন।
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-bold text-slate-400 uppercase">
                  <th className="py-3 px-2">রেফারেল কোড</th>
                  <th className="py-3 px-2">এজেন্ট ও রেফারেল লিংক</th>
                  <th className="py-3 px-2">সাইনআপ বোনাস (৳)</th>
                  <th className="py-3 px-2">ব্যবহার হয়েছে</th>
                  <th className="py-3 px-2">তৈরির তারিখ</th>
                  <th className="py-3 px-2">স্ট্যাটাস</th>
                  <th className="py-3 px-2 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {filteredCodes.map((item) => {
                  const shareUrl = buildShortReferralUrl(item.code);
                  const shareDisplay = buildShortReferralDisplay(item.code);
                  const usedCount = (usageUsersMap.get(item.code.trim().toUpperCase()) || []).length;
                  const bonusDraft = editBonuses[item.code] ?? String(item.bonusAmount);
                  return (
                    <tr key={item.code} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-2 align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 font-mono font-black text-amber-300">
                            {item.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(`code_${item.code}`, item.code)}
                            className="p-1.5 rounded bg-white/6 hover:bg-white/15 text-slate-300 cursor-pointer"
                            title="কোড কপি"
                          >
                            {copiedKey === `code_${item.code}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{item.agentName || 'এজেন্ট'}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(`link_${item.code}`, shareUrl)}
                            className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/25 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedKey === `link_${item.code}` ? (
                              <>
                                <Check className="w-3 h-3" /> কপি হয়েছে
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> লিংক কপি করুন
                              </>
                            )}
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono truncate max-w-[260px] mt-1">
                          {shareDisplay}
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <div className="flex items-center gap-1">
                          <span className="text-emerald-300 font-black">৳</span>
                          <input
                            type="number"
                            min={0}
                            max={5000}
                            value={bonusDraft}
                            onChange={(e) =>
                              setEditBonuses((prev) => ({ ...prev, [item.code]: e.target.value }))
                            }
                            className="w-20 h-8 rounded-lg bg-[#0A0E17] border border-emerald-500/30 px-2 text-xs font-black text-emerald-300 tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateReferralCode({
                                ...item,
                                bonusAmount: Math.max(
                                  0,
                                  Math.min(5000, Math.round(Number(bonusDraft) || 0))
                                ),
                              })
                            }
                            className="h-8 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/30 text-emerald-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            title="বোনাস আপডেট করুন"
                          >
                            <Save className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <button
                          type="button"
                          onClick={() => {
                            setModalSearch('');
                            setSelectedCodeItem(item);
                          }}
                          title="এই কোড ব্যবহার করা ইউজারদের তালিকা দেখুন"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-500/15 hover:bg-violet-500/30 border border-violet-400/30 hover:border-violet-300/60 text-violet-200 hover:text-white font-bold tabular-nums transition-all cursor-pointer active:scale-95"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>{usedCount} জন</span>
                        </button>
                      </td>
                      <td className="py-3 px-2 align-top text-[11px] text-slate-400 whitespace-nowrap">
                        {item.createdAtLabel || 'আজ'}
                      </td>
                      <td className="py-3 px-2 align-top">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-bold ${
                            item.active
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                              : 'bg-rose-500/15 text-rose-300 border border-rose-400/25'
                          }`}
                        >
                          {item.active ? 'সক্রিয়' : 'বন্ধ'}
                        </span>
                      </td>
                      <td className="py-3 px-2 align-top text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onUpdateReferralCode({ ...item, active: !item.active })}
                            className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                              item.active
                                ? 'bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300'
                                : 'bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                            <span>{item.active ? 'বন্ধ করুন' : 'চালু করুন'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteReferralCode(item.code)}
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 cursor-pointer"
                            title="ডিলিট"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {/* Referral Code Users List Modal */}
      {selectedCodeItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={`রেফারেল কোড ${selectedCodeItem.code} ব্যবহারকারী তালিকা`}
          onClick={() => setSelectedCodeItem(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#111622] border border-violet-400/35 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-white/10 flex items-start justify-between gap-3 bg-[#0D121D]">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 font-mono font-black text-amber-300 text-xs sm:text-sm">
                    {selectedCodeItem.code}
                  </span>
                  <span className="text-sm sm:text-base font-black text-white truncate">
                    ব্যবহারকারী ইউজার তালিকা
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-300">
                  <span>
                    এজেন্ট:{' '}
                    <span className="font-bold text-white">
                      {selectedCodeItem.agentName || 'এজেন্ট'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-500/15 border border-violet-400/25 text-violet-200 font-bold tabular-nums">
                    <Users className="w-3 h-3" />
                    মোট {selectedCodeUsers.length} জন
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/12 border border-emerald-400/25 text-emerald-300 font-bold tabular-nums">
                    <Wallet className="w-3 h-3" />
                    মোট ব্যালেন্স ৳
                    {selectedTotalBalance.toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCodeItem(null)}
                className="p-2 rounded-xl bg-white/6 hover:bg-white/14 text-slate-300 hover:text-white cursor-pointer shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input (when users exist) */}
            {selectedCodeUsers.length > 0 && (
              <div className="px-4 py-3 border-b border-white/8 bg-[#111622]">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    placeholder="ইউজারনেম বা মোবাইল নম্বর দিয়ে খুঁজুন..."
                    className="w-full h-9 rounded-xl bg-[#0A0E17] border border-white/12 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-400"
                  />
                </div>
              </div>
            )}

            {/* User List Body */}
            <div className="p-3 sm:p-4 overflow-y-auto space-y-2.5 flex-1">
              {selectedCodeUsers.length === 0 ? (
                <div className="rounded-xl bg-[#0A0E17] border border-white/8 py-10 px-4 text-center space-y-2">
                  <Users className="w-9 h-9 text-slate-600 mx-auto" />
                  <div className="text-sm font-black text-slate-200">
                    এখনো কেউ এই রেফারেল কোড ব্যবহার করেনি
                  </div>
                  <div className="text-xs text-slate-500">
                    এই কোড দিয়ে নতুন ইউজার রেজিস্ট্রেশন করলে তাদের নাম, নম্বর ও ব্যালেন্স এখানে দেখা যাবে।
                  </div>
                </div>
              ) : filteredSelectedUsers.length === 0 ? (
                <div className="rounded-xl bg-[#0A0E17] border border-white/8 py-8 text-center text-xs text-slate-400">
                  "{modalSearch}" অনুযায়ী কোনো ইউজার পাওয়া যায়নি।
                </div>
              ) : (
                filteredSelectedUsers.map((u, idx) => (
                  <div
                    key={u.uid}
                    className="rounded-xl bg-[#0A0E17] border border-white/10 hover:border-violet-400/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-violet-500/15 border border-violet-400/25 text-violet-300 text-[11px] font-black tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-white truncate">
                            {u.username || 'Player'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/25 text-amber-300 text-[10px] font-black">
                            VIP {u.vipLevel || 1}
                          </span>
                          {u.suspended && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/30 text-rose-300 text-[10px] font-black">
                              সাসপেন্ড
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                          {u.phone && (
                            <span className="inline-flex items-center gap-1 font-mono text-slate-300">
                              <Phone className="w-3 h-3 text-emerald-400" />
                              <span>{u.phone}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(`modal_ph_${u.uid}`, u.phone)}
                                className="p-0.5 rounded bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer"
                                title="নম্বর কপি করুন"
                              >
                                {copiedKey === `modal_ph_${u.uid}` ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </span>
                          )}
                          {u.joinedAt && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-500" />
                              <span>{u.joinedAt}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="sm:text-right pl-8 sm:pl-0 shrink-0">
                      <div className="text-[10px] font-bold text-slate-500 leading-none">
                        ব্যালেন্স
                      </div>
                      <div className="text-sm font-black tabular-nums text-emerald-300 mt-0.5">
                        ৳
                        {Number(u.balance || 0).toLocaleString('en-US', {
                          maximumFractionDigits: 2,
                        })}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-3 border-t border-white/10 bg-[#0D121D] flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedCodeItem(null)}
                className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
