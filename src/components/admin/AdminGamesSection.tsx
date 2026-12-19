import React, { useState } from 'react';
import {
  Gamepad2,
  Plus,
  RotateCcw,
  ExternalLink,
  Search,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  X,
  Save,
} from 'lucide-react';
import { MiniGame, GameOverrideItem, GameCategory } from '../../types';
import { MINI_GAMES } from '../../data/gamesData';
import { getEffectiveGames } from '../../utils/storage';

interface AdminGamesSectionProps {
  overrides: GameOverrideItem[];
  onSaveOverrides: (next: GameOverrideItem[]) => Promise<void>;
  onVisitHome: () => void;
}

export const AdminGamesSection: React.FC<AdminGamesSectionProps> = ({
  overrides,
  onSaveOverrides,
  onVisitHome,
}) => {
  const [filterCat, setFilterCat] = useState<'ALL' | 'PUBLIC' | 'QUIZ' | 'VIP'>('ALL');
  const [search, setSearch] = useState('');
  const [editingGame, setEditingGame] = useState<{
    id: string;
    isNew: boolean;
    title: string;
    category: Exclude<GameCategory, 'all'>;
    categoryLabel: string;
    image: string;
    badge: string;
    minEntryFee: number;
    multiplier: number;
    description: string;
    isHidden: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const effectiveGames = getEffectiveGames(MINI_GAMES, overrides);
  const publicGames = effectiveGames.filter((g) => !g.isHidden && g.category !== 'quiz');
  const quizGames = effectiveGames.filter((g) => g.category === 'quiz');
  const vipGames = effectiveGames.filter((g) => g.isHidden);

  const visibleList = effectiveGames.filter((g) => {
    if (filterCat === 'PUBLIC' && (g.isHidden || g.category === 'quiz')) return false;
    if (filterCat === 'QUIZ' && g.category !== 'quiz') return false;
    if (filterCat === 'VIP' && !g.isHidden) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      g.title.toLowerCase().includes(q) ||
      g.categoryLabel.toLowerCase().includes(q) ||
      g.id.toLowerCase().includes(q)
    );
  });

  const upsertOverride = async (
    gameId: string,
    patch: Partial<GameOverrideItem>
  ) => {
    const existingIdx = overrides.findIndex((o) => o.id === gameId);
    const next = [...overrides];
    if (existingIdx >= 0) {
      next[existingIdx] = { ...next[existingIdx], ...patch, id: gameId };
    } else {
      next.push({ id: gameId, ...patch });
    }
    await onSaveOverrides(next);
  };

  const handleMove = async (indexInEffective: number, direction: -1 | 1) => {
    const targetIdx = indexInEffective + direction;
    if (targetIdx < 0 || targetIdx >= effectiveGames.length) return;
    const reordered = [...effectiveGames];
    const [moved] = reordered.splice(indexInEffective, 1);
    reordered.splice(targetIdx, 0, moved);

    const deletedOverrides = overrides.filter((o) => o.deleted);
    const existingMap = new Map(overrides.map((o) => [o.id, o]));
    const updated: GameOverrideItem[] = reordered.map((g, idx) => ({
      ...(existingMap.get(g.id) || { id: g.id }),
      id: g.id,
      order: idx,
    }));
    await onSaveOverrides([...updated, ...deletedOverrides]);
  };

  const handleDeleteGame = async (gameId: string) => {
    const isBase = MINI_GAMES.some((b) => b.id === gameId);
    if (isBase) {
      await upsertOverride(gameId, { deleted: true });
    } else {
      await onSaveOverrides(overrides.filter((o) => o.id !== gameId));
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGame || saving) return;
    setSaving(true);
    try {
      const nextPatch: GameOverrideItem = {
        id: editingGame.id,
        title: editingGame.title.trim() || 'গেম',
        category: editingGame.category,
        categoryLabel: editingGame.categoryLabel.trim() || 'গেম',
        image: editingGame.image.trim(),
        badge: editingGame.badge.trim(),
        minEntryFee: Math.max(1, Math.round(Number(editingGame.minEntryFee) || 10)),
        multiplier: Math.max(1, Number(editingGame.multiplier) || 2),
        description: editingGame.description.trim(),
        isHidden: editingGame.isHidden,
        isCustom: editingGame.isNew ? true : undefined,
      };
      await upsertOverride(editingGame.id, nextPatch);
      setEditingGame(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">গেম ম্যানেজমেন্ট (Games)</h2>
            <p className="text-xs text-slate-400">
              হোমপেজের সব গেম এডিট করুন, এন্ট্রি ফি/মাল্টিপ্লায়ার পরিবর্তন করুন, নতুন গেম যোগ করুন অথবা লুকান।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onVisitHome}
            className="px-3 py-2 rounded-xl bg-[#0A0E17] hover:bg-white/10 border border-white/15 text-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
            <span>হোমপেজ দেখুন</span>
          </button>
          <button
            type="button"
            onClick={() => onSaveOverrides([])}
            className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ডিফল্ট রিসেট</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setEditingGame({
                id: 'custom_' + Date.now(),
                isNew: true,
                title: '',
                category: 'arcade',
                categoryLabel: 'আর্কেড গেম',
                image: MINI_GAMES[0]?.image || '',
                badge: 'নতুন',
                minEntryFee: 20,
                multiplier: 2,
                description: 'দক্ষতাভিত্তিক আকর্ষণীয় গেম খেলে পুরস্কার জিতুন!',
                isHidden: false,
              })
            }
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FCD34D] to-[#D97706] hover:brightness-110 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>+ নতুন গেম যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills & Search */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'ALL', label: `সব গেম (${effectiveGames.length})` },
                { id: 'PUBLIC', label: `মেইন গ্রিড (${publicGames.length})` },
                { id: 'QUIZ', label: `কুইজ (${quizGames.length})` },
                { id: 'VIP', label: `VIP স্পেশাল (${vipGames.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterCat(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer whitespace-nowrap ${
                  filterCat === tab.id
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-[#0A0E17] border border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="গেমের নাম দিয়ে খুঁজুন..."
              className="w-full h-9 rounded-xl bg-[#0A0E17] border border-white/15 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* 4-Column Games Card Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {visibleList.map((game) => {
            const effectiveIndex = effectiveGames.findIndex((g) => g.id === game.id);
            return (
              <div
                key={game.id}
                className="bg-[#0A0E17] border border-white/10 rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div className="relative h-32 bg-slate-900">
                  <img
                    src={game.image}
                    alt={game.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-white/15 text-[10px] font-black text-amber-300 tabular-nums">
                    #{effectiveIndex + 1}
                  </span>
                  <span
                    className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-bold ${
                      game.isHidden
                        ? 'bg-violet-950/90 border border-violet-400/40 text-violet-200'
                        : 'bg-black/75 border border-white/15 text-emerald-300'
                    }`}
                  >
                    {game.isHidden ? 'VIP / Hidden' : 'Main Grid'}
                  </span>
                </div>

                <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="font-black text-xs text-white line-clamp-1">{game.title}</div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                      <span>{game.categoryLabel}</span>
                      <span className="font-black text-amber-300 tabular-nums">
                        ৳{game.minEntryFee} · {game.multiplier}x
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-white/10">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMove(effectiveIndex, -1)}
                        className="p-1.5 rounded bg-white/6 hover:bg-white/15 text-slate-300 cursor-pointer"
                        title="উপরে নিন"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(effectiveIndex, 1)}
                        className="p-1.5 rounded bg-white/6 hover:bg-white/15 text-slate-300 cursor-pointer"
                        title="নিচে নিন"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => upsertOverride(game.id, { isHidden: !game.isHidden })}
                        className="p-1.5 rounded bg-white/6 hover:bg-white/15 text-amber-300 cursor-pointer"
                        title={game.isHidden ? 'মেইন গ্রিডে দেখান' : 'VIP জোনে লুকান'}
                      >
                        {game.isHidden ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingGame({
                            id: game.id,
                            isNew: false,
                            title: game.title,
                            category: game.category,
                            categoryLabel: game.categoryLabel,
                            image: game.image,
                            badge: game.badge || '',
                            minEntryFee: game.minEntryFee,
                            multiplier: game.multiplier,
                            description: game.description,
                            isHidden: Boolean(game.isHidden),
                          })
                        }
                        className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 text-sky-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>এডিট</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGame(game.id)}
                        className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>ডিলিট</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add / Edit Modal */}
      {editingGame && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveModal}
            className="w-full max-w-lg bg-[#111622] border border-amber-500/30 rounded-2xl p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-sm font-black text-amber-300">
                {editingGame.isNew ? 'নতুন গেম যোগ করুন' : 'গেমের তথ্য এডিট করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                className="p-1.5 rounded-lg bg-white/8 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-300">গেমের নাম *</label>
                <input
                  type="text"
                  required
                  value={editingGame.title}
                  onChange={(e) => setEditingGame({ ...editingGame, title: e.target.value })}
                  className="w-full h-9 rounded-lg bg-[#0A0E17] border border-white/15 px-3 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-slate-300">ক্যাটাগরি লেবেল</label>
                <input
                  type="text"
                  value={editingGame.categoryLabel}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, categoryLabel: e.target.value })
                  }
                  className="w-full h-9 rounded-lg bg-[#0A0E17] border border-white/15 px-3 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-slate-300">সর্বনিম্ন এন্ট্রি ফি (৳)</label>
                <input
                  type="number"
                  min={1}
                  value={editingGame.minEntryFee}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, minEntryFee: Number(e.target.value) })
                  }
                  className="w-full h-9 rounded-lg bg-[#0A0E17] border border-white/15 px-3 text-white tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-slate-300">মাল্টিপ্লায়ার (x)</label>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  value={editingGame.multiplier}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, multiplier: Number(e.target.value) })
                  }
                  className="w-full h-9 rounded-lg bg-[#0A0E17] border border-white/15 px-3 text-white tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="font-bold text-slate-300">গেম ব্যানার ইমেজ URL</label>
                <input
                  type="text"
                  value={editingGame.image}
                  onChange={(e) => setEditingGame({ ...editingGame, image: e.target.value })}
                  className="w-full h-9 rounded-lg bg-[#0A0E17] border border-white/15 px-3 text-white font-mono"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="font-bold text-slate-300">সংক্ষিপ্ত বিবরণ</label>
                <textarea
                  rows={2}
                  value={editingGame.description}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, description: e.target.value })
                  }
                  className="w-full rounded-lg bg-[#0A0E17] border border-white/15 p-2.5 text-white"
                />
              </div>
              <label className="sm:col-span-2 flex items-center justify-between p-3 rounded-lg bg-[#0A0E17] border border-white/10 cursor-pointer">
                <span className="font-bold text-slate-200">VIP / More Games এ রাখুন (হোম গ্রিডে লুকানো)</span>
                <input
                  type="checkbox"
                  checked={editingGame.isHidden}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, isHidden: e.target.checked })
                  }
                  className="accent-amber-500 w-4 h-4 cursor-pointer"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                className="px-4 py-2 rounded-lg bg-white/8 text-slate-300 font-bold text-xs cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
