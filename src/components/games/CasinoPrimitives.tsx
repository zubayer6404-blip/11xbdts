import React from 'react';
import { playChipPlaceSound } from '../../utils/audio';

export const CHIP_VALUES = [10, 20, 50, 100, 500];

interface ChipSelectorProps {
  selectedBet: number;
  onSelectBet: (val: number) => void;
  balance: number;
  disabled?: boolean;
  minBet?: number;
}

export const ChipSelector: React.FC<ChipSelectorProps> = ({
  selectedBet,
  onSelectBet,
  balance,
  disabled = false,
  minBet = 10,
}) => {
  const [customText, setCustomText] = React.useState<string>(() => String(selectedBet));

  React.useEffect(() => {
    setCustomText(String(selectedBet));
  }, [selectedBet]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-white/10 rounded-xl p-2.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[11px] font-bold text-slate-400 mr-1">বেট:</span>
        {CHIP_VALUES.filter((v) => v >= minBet).map((val) => {
          const isSelected = selectedBet === val;
          return (
            <button
              key={val}
              type="button"
              disabled={disabled}
              onClick={() => {
                playChipPlaceSound();
                onSelectBet(val);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-black tabular-nums transition-all cursor-pointer disabled:opacity-50 ${
                isSelected
                  ? 'bg-amber-400 text-slate-950 shadow-sm scale-105'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10'
              }`}
            >
              ৳{val}
            </button>
          );
        })}
        <label className="inline-flex items-center gap-1 bg-slate-900 border border-white/15 rounded-lg px-2 py-0.5 focus-within:border-amber-400">
          <span className="text-[11px] font-black text-amber-300">৳</span>
          <input
            type="number"
            min={minBet}
            step={1}
            disabled={disabled}
            value={customText}
            onChange={(e) => {
              const valStr = e.target.value;
              setCustomText(valStr);
              const raw = Math.floor(Number(valStr));
              if (Number.isFinite(raw) && raw >= minBet) {
                onSelectBet(raw);
              }
            }}
            onBlur={() => {
              const raw = Math.floor(Number(customText));
              const clamped = Number.isFinite(raw) && raw >= minBet ? raw : minBet;
              onSelectBet(clamped);
              setCustomText(String(clamped));
            }}
            aria-label="কাস্টম বেট"
            placeholder={`${minBet}+`}
            className="w-16 bg-transparent text-xs font-black text-white tabular-nums focus:outline-none disabled:opacity-50"
          />
        </label>
      </div>
      <div className="text-xs font-bold text-emerald-300 tabular-nums">
        ব্যালেন্স: ৳{balance.toFixed(0)}
      </div>
    </div>
  );
};

export interface CardData {
  rank: string;
  suit: '♠' | '♥' | '♦' | '♣';
  value: number;
}

const RANKS: { rank: string; value: number }[] = [
  { rank: 'A', value: 1 },
  { rank: '2', value: 2 },
  { rank: '3', value: 3 },
  { rank: '4', value: 4 },
  { rank: '5', value: 5 },
  { rank: '6', value: 6 },
  { rank: '7', value: 7 },
  { rank: '8', value: 8 },
  { rank: '9', value: 9 },
  { rank: '10', value: 10 },
  { rank: 'J', value: 11 },
  { rank: 'Q', value: 12 },
  { rank: 'K', value: 13 },
];
const SUITS: ('♠' | '♥' | '♦' | '♣')[] = ['♠', '♥', '♦', '♣'];

export function drawRandomCard(): CardData {
  const r = RANKS[Math.floor(Math.random() * RANKS.length)];
  const suit = SUITS[Math.floor(Math.random() * SUITS.length)];
  return { rank: r.rank, suit, value: r.value };
}

export const PlayingCardView: React.FC<{
  card?: CardData | null;
  hidden?: boolean;
  size?: 'sm' | 'md';
}> = ({ card, hidden = false, size = 'md' }) => {
  const dims = size === 'sm' ? 'w-12 h-16 text-xs' : 'w-16 h-24 sm:w-20 sm:h-28 text-sm sm:text-base';

  if (hidden || !card) {
    return (
      <div
        className={`${dims} rounded-xl bg-gradient-to-br from-indigo-700 via-blue-800 to-slate-900 border-2 border-amber-300/60 shadow-lg flex items-center justify-center`}
      >
        <div className="w-4/5 h-4/5 rounded-lg border border-amber-300/30 bg-[radial-gradient(#fbbf24_1px,transparent_1px)] [background-size:6px_6px] opacity-60" />
      </div>
    );
  }

  const isRed = card.suit === '♥' || card.suit === '♦';

  return (
    <div
      className={`${dims} rounded-xl bg-white border border-slate-300 shadow-lg p-1.5 flex flex-col justify-between select-none ${
        isRed ? 'text-rose-600' : 'text-slate-900'
      }`}
    >
      <div className="font-black leading-none flex flex-col items-start">
        <span>{card.rank}</span>
        <span className="text-[0.8em]">{card.suit}</span>
      </div>
      <div className="text-center text-xl sm:text-2xl leading-none">{card.suit}</div>
      <div className="font-black leading-none flex flex-col items-end rotate-180">
        <span>{card.rank}</span>
        <span className="text-[0.8em]">{card.suit}</span>
      </div>
    </div>
  );
};
