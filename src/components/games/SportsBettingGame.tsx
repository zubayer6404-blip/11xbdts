import React, { useState } from 'react';
import { Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playCashoutSound,
  playErrorSound,
} from '../../utils/audio';

interface SportsBettingGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

const MATCHES = [
  {
    id: 'm1',
    league: '🏏 T20 আন্তর্জাতিক লাইভ',
    teamA: 'বাংলাদেশ',
    teamB: 'ভারত',
    oddsA: 1.95,
    oddsB: 1.85,
  },
  {
    id: 'm2',
    league: '⚽ প্রিমিয়ার লিগ',
    teamA: 'আর্সেনাল',
    teamB: 'লিভারপুল',
    oddsA: 2.15,
    oddsB: 2.05,
  },
  {
    id: 'm3',
    league: '🏏 BPL স্পেশাল',
    teamA: 'কুমিল্লা ভিক্টোরিয়ান্স',
    teamB: 'রংপুর রাইডার্স',
    oddsA: 1.8,
    oddsB: 2.1,
  },
];

export const SportsBettingGame: React.FC<SportsBettingGameProps> = ({
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const [selectedMatchIdx, setSelectedMatchIdx] = useState(0);
  const [selectedTeam, setSelectedTeam] = useState<'A' | 'B'>('A');
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [simulating, setSimulating] = useState(false);
  const [resultText, setResultText] = useState('');

  const match = MATCHES[selectedMatchIdx];
  const odds = selectedTeam === 'A' ? match.oddsA : match.oddsB;
  const teamLabel = selectedTeam === 'A' ? match.teamA : match.teamB;

  const handlePlaceSportsBet = () => {
    if (simulating) return;
    if (!onPlaceBet(betAmount, `${gameTitle}: ${teamLabel} (${odds}x)`)) return;

    playClickSound();
    setSimulating(true);
    setResultText('ম্যাচ রেজাল্ট সেটেল হচ্ছে...');

    setTimeout(() => {
      const winner: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
      setSimulating(false);

      if (winner === selectedTeam) {
        const payout = Math.round(betAmount * odds);
        setResultText(`${teamLabel} জয়ী হয়েছে! আপনার উইন +৳${payout}`);
        playCashoutSound();
        try {
          confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
        } catch {
          // ignore
        }
        onWin(payout, `স্পোর্টস বেট জয় (${teamLabel})`);
      } else {
        const opp = winner === 'A' ? match.teamA : match.teamB;
        setResultText(`${opp} ম্যাচ জিতেছে — পরের ম্যাচে চেষ্টা করুন।`);
        playErrorSound();
        onLoss();
      }
    }, 1100);
  };

  return (
    <div className="space-y-3">
      {/* Match Selector */}
      <div className="space-y-2">
        {MATCHES.map((m, idx) => (
          <div
            key={m.id}
            onClick={() => {
              if (simulating) return;
              playClickSound();
              setSelectedMatchIdx(idx);
            }}
            className={`p-3 rounded-xl border transition-all cursor-pointer ${
              selectedMatchIdx === idx
                ? 'bg-slate-900 border-amber-400'
                : 'bg-slate-950/70 border-white/10'
            }`}
          >
            <div className="text-[11px] font-bold text-emerald-400 mb-1.5">{m.league}</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={simulating}
                onClick={(e) => {
                  e.stopPropagation();
                  playClickSound();
                  setSelectedMatchIdx(idx);
                  setSelectedTeam('A');
                }}
                className={`p-2 rounded-lg text-xs font-black flex items-center justify-between cursor-pointer ${
                  selectedMatchIdx === idx && selectedTeam === 'A'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-white'
                }`}
              >
                <span className="truncate">{m.teamA}</span>
                <span className="tabular-nums ml-1">{m.oddsA}x</span>
              </button>

              <button
                type="button"
                disabled={simulating}
                onClick={(e) => {
                  e.stopPropagation();
                  playClickSound();
                  setSelectedMatchIdx(idx);
                  setSelectedTeam('B');
                }}
                className={`p-2 rounded-lg text-xs font-black flex items-center justify-between cursor-pointer ${
                  selectedMatchIdx === idx && selectedTeam === 'B'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-white'
                }`}
              >
                <span className="truncate">{m.teamB}</span>
                <span className="tabular-nums ml-1">{m.oddsB}x</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {resultText && (
        <div className="p-2.5 rounded-xl bg-slate-950 border border-white/10 text-amber-300 text-xs font-black text-center flex items-center justify-center gap-1.5">
          <Trophy className="w-4 h-4" />
          <span>{resultText}</span>
        </div>
      )}

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={simulating}
        minBet={minBet}
      />

      <button
        type="button"
        disabled={simulating}
        onClick={handlePlaceSportsBet}
        className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] disabled:opacity-60 text-white font-black text-base shadow-lg cursor-pointer tabular-nums"
      >
        {simulating
          ? 'ম্যাচ চলছে...'
          : `${teamLabel} জিতবে · সম্ভাব্য জয় ৳${Math.round(betAmount * odds)}`}
      </button>
    </div>
  );
};
