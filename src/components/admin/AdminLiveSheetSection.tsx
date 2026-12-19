import React, { useState } from 'react';
import { FileSpreadsheet, Download, Search } from 'lucide-react';
import { Transaction } from '../../types';
import { CloudUserRecord } from '../../services/firestoreSync';
import { exportRowsToCsv } from './adminTypes';

interface AdminLiveSheetSectionProps {
  allTxs: Transaction[];
  users: CloudUserRecord[];
}

export const AdminLiveSheetSection: React.FC<AdminLiveSheetSectionProps> = ({
  allTxs,
  users,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'DEPOSIT' | 'WITHDRAW' | 'BONUS' | 'GAME'>('ALL');

  const userMap = new Map<string, CloudUserRecord>();
  for (const u of users) userMap.set(u.uid, u);

  const totalApprovedDeposit = allTxs
    .filter((t) => t.type === 'DEPOSIT' && t.status === 'COMPLETED')
    .reduce((s, t) => s + t.amount, 0);
  const totalPaidWithdraw = allTxs
    .filter((t) => t.type === 'WITHDRAW' && t.status === 'COMPLETED')
    .reduce((s, t) => s + t.amount, 0);
  const totalBonusPaid = allTxs
    .filter((t) => t.type === 'BONUS' && t.status === 'COMPLETED')
    .reduce((s, t) => s + t.amount, 0);
  const netCash = totalApprovedDeposit - totalPaidWithdraw;

  const filtered = allTxs.filter((t) => {
    if (typeFilter === 'DEPOSIT' && t.type !== 'DEPOSIT') return false;
    if (typeFilter === 'WITHDRAW' && t.type !== 'WITHDRAW') return false;
    if (typeFilter === 'BONUS' && t.type !== 'BONUS') return false;
    if (
      typeFilter === 'GAME' &&
      !['GAME_ENTRY', 'GAME_WIN', 'GAME_LOSS', 'BET_WON', 'BET_CASHOUT', 'QUIZ_WIN'].includes(t.type)
    ) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const usr = userMap.get(t.userId);
    return (
      t.id.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      (usr?.username || '').toLowerCase().includes(q) ||
      (t.trxId || '').toLowerCase().includes(q)
    );
  });

  const handleDownload = () => {
    const headers = [
      'Transaction ID',
      'Username',
      'User ID',
      'Type',
      'Title',
      'Method',
      'Phone',
      'TrxID',
      'Amount (BDT)',
      'Status',
      'Date',
    ];
    const rows = filtered.map((t) => {
      const usr = userMap.get(t.userId);
      return [
        t.id,
        usr?.username || 'Player',
        t.userId,
        t.type,
        t.title,
        t.method || '-',
        t.senderPhone || t.receiverPhone || '-',
        t.trxId || '-',
        t.amount,
        t.status,
        t.date,
      ];
    });
    exportRowsToCsv(`11xbdts_live_sheet_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-400 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">হিসাব শিট (Live Sheet)</h2>
            <p className="text-xs text-slate-400">
              সকল ডিপোজিট, উইথড্র, রেফারেল বোনাস ও গেম লেনদেনের রিয়েল-টাইম অডিট শিট
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>CSV / Excel ডাউনলোড</span>
        </button>
      </div>

      {/* Totals Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4">
          <div className="text-xs text-slate-400 font-bold">মোট অনুমোদিত ডিপোজিট</div>
          <div className="text-lg font-black text-emerald-400 tabular-nums mt-1">
            ৳{totalApprovedDeposit.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4">
          <div className="text-xs text-slate-400 font-bold">মোট পরিশোধিত উইথড্র</div>
          <div className="text-lg font-black text-rose-400 tabular-nums mt-1">
            ৳{totalPaidWithdraw.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4">
          <div className="text-xs text-slate-400 font-bold">মোট রেফারেল/বোনাস</div>
          <div className="text-lg font-black text-violet-300 tabular-nums mt-1">
            ৳{totalBonusPaid.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#111622] border border-white/10 rounded-2xl p-4">
          <div className="text-xs text-slate-400 font-bold">নেট ক্যাশ ফ্লো</div>
          <div
            className={`text-lg font-black tabular-nums mt-1 ${
              netCash >= 0 ? 'text-amber-300' : 'text-rose-400'
            }`}
          >
            ৳{netCash.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Filter + Table */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ইউজারনেম, লেনদেন আইডি বা বিবরণ খুঁজুন..."
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'ALL', label: 'সকল' },
                { id: 'DEPOSIT', label: 'ডিপোজিট' },
                { id: 'WITHDRAW', label: 'উইথড্র' },
                { id: 'BONUS', label: 'বোনাস' },
                { id: 'GAME', label: 'গেম' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer whitespace-nowrap ${
                  typeFilter === t.id
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-[#0A0E17] border border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-white/10 text-[11px] font-bold text-slate-400 uppercase">
                <th className="py-2.5 px-2">আইডি</th>
                <th className="py-2.5 px-2">ইউজার</th>
                <th className="py-2.5 px-2">ধরণ</th>
                <th className="py-2.5 px-2">বিবরণ</th>
                <th className="py-2.5 px-2">পরিমাণ</th>
                <th className="py-2.5 px-2">স্ট্যাটাস</th>
                <th className="py-2.5 px-2">তারিখ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-xs">
              {filtered.slice(0, 120).map((t) => {
                const usr = userMap.get(t.userId);
                return (
                  <tr key={t.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-2 font-mono text-[11px] text-amber-300">{t.id.slice(0, 14)}</td>
                    <td className="py-2.5 px-2 font-bold text-white">{usr?.username || t.userId.slice(0, 10)}</td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-slate-300">{t.type}</td>
                    <td className="py-2.5 px-2 text-slate-300 max-w-[260px] truncate">{t.title}</td>
                    <td className="py-2.5 px-2 font-black text-amber-300 tabular-nums">৳{t.amount}</td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          t.status === 'COMPLETED'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : t.status === 'REJECTED'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-[11px] text-slate-400 whitespace-nowrap">{t.date}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
