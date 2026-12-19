import React, { useState } from 'react';
import { Bomb, Diamond, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playMineGemSound,
  playExplosionSound,
  playCashoutSound,
} from '../../utils/audio';

interface MinesBetGameProps {
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

export const MinesBetGame: React.FC<MinesBetGameProps> = ({
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [minesCount, setMinesCount] = useState(3);
  const [status, setStatus] = useState<'IDLE' | 'ACTIVE' | 'WON' | 'BUSTED'>('IDLE');
  const [revealed, setRevealed] = useState<boolean[]>(Array(25).fill(false));
  const [mineMap, setMineMap] = useState<boolean[]>(Array(25).fill(false));
  const [gemsFound, setGemsFound] = useState(0);

  const calcMultiplier = (found: number, mines: number) => {
    if (found === 0) return 1.0;
    let prob = 1;
    for (let i = 0; i < found; i++) {
      prob *= (25 - mines - i) / (25 - i);
    }
    return Number(Math.min(24.0, (0.96 / prob)).toFixed(2));
  };

  const currentMult = calcMultiplier(gemsFound, minesCount);

  const handleStart = () => {
    if (!onPlaceBet(betAmount, `মাইনস বেট (৳${betAmount})`)) return;
    playClickSound();
    const map = Array(25).fill(false);
    let placed = 0;
    while (placed < minesCount) {
      const idx = Math.floor(Math.random() * 25);
      if (!map[idx]) {
        map[idx] = true;
        placed += 1;
      }
    }
    setMineMap(map);
    setRevealed(Array(25).fill(false));
    setGemsFound(0);
    setStatus('ACTIVE');
  };

  const handleTileClick = (idx: number) => {
    if (status !== 'ACTIVE' || revealed[idx]) return;
    const nextRevealed = [...revealed];
    nextRevealed[idx] = true;

    if (mineMap[idx]) {
      setRevealed(Array(25).fill(true));
      setStatus('BUSTED');
      playExplosionSound();
      onLoss();
      return;
    }

    const nextGems = gemsFound + 1;
    setRevealed(nextRevealed);
    setGemsFound(nextGems);
    playMineGemSound(nextGems);

    if (nextGems === 25 - minesCount) {
      const payout = Math.round(betAmount * calcMultiplier(nextGems, minesCount));
      setStatus('WON');
      setRevealed(Array(25).fill(true));
      playCashoutSound();
      onWin(payout, `মাইনস অল ক্লিয়ার! (${calcMultiplier(nextGems, minesCount)}x)`);
    }
  };

  const handleCashout = () => {
    if (status !== 'ACTIVE' || gemsFound === 0) return;
    const payout = Math.round(betAmount * currentMult);
    setStatus('WON');
    setRevealed(Array(25).fill(true));
    playCashoutSound();
    try {
      confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
    } catch {
      // ignore
    }
    onWin(payout, `মাইনস ক্যাশআউট (${currentMult}x)`);
  };

  return (
    <div className="space-y-3">
      {/* Top Info + Mines Count Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-white/10 rounded-xl p-2.5 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400 font-bold">বোমা:</span>
          {[1, 3, 5, 8].map((count) => (
            <button
              key={count}
              type="button"
              disabled={status === 'ACTIVE'}
              onClick={() => {
                playClickSound();
                setMinesCount(count);
              }}
              className={`px-2 py-1 rounded-md font-black cursor-pointer disabled:opacity-50 ${
                minesCount === count
                  ? 'bg-rose-500 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {count}
            </button>
          ))}
        </div>

        <div className="font-black text-emerald-300 tabular-nums">
          মাল্টিপ্লায়ার: {currentMult.toFixed(2)}x
        </div>
      </div>

      {/* 5x5 Diamond/Bomb Grid */}
      <div className="grid grid-cols-5 gap-2 max-w-xs mx-auto bg-slate-950 p-3 rounded-2xl border border-white/10">
        {Array.from({ length: 25 }, (_, idx) => {
          const isRevealed = revealed[idx];
          const isMine = mineMap[idx];
          return (
            <button
              key={idx}
              type="button"
              disabled={status !== 'ACTIVE' || isRevealed}
              onClick={() => handleTileClick(idx)}
              className={`aspect-square rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                !isRevealed
                  ? 'bg-slate-800 hover:bg-slate-700 border border-white/15 active:scale-95'
                  : isMine
                  ? 'bg-rose-600/30 border border-rose-500 text-rose-400'
                  : 'bg-emerald-600/25 border border-emerald-400 text-cyan-300'
              }`}
            >
              {isRevealed ? (
                isMine ? (
                  <Bomb className="w-5 h-5" />
                ) : (
                  <Diamond className="w-5 h-5 fill-current" />
                )
              ) : (
                <span className="w-2 h-2 rounded-full bg-slate-600" />
              )}
            </button>
          );
        })}
      </div>

      {status === 'WON' && (
        <div className="p-2.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs font-bold text-center flex items-center justify-center gap-1.5">
          <Trophy className="w-4 h-4 text-amber-300" />
          <span>ক্যাশআউট সফল! +৳{Math.round(betAmount * currentMult)}</span>
        </div>
      )}

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={status === 'ACTIVE'}
        minBet={minBet}
      />

      {status === 'ACTIVE' ? (
        <button
          type="button"
          disabled={gemsFound === 0}
          onClick={handleCashout}
          className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-base cursor-pointer tabular-nums"
        >
          ক্যাশআউট করুন · ৳{Math.round(betAmount * currentMult)} ({currentMult.toFixed(2)}x)
        </button>
      ) : (
        <button
          type="button"
          onClick={handleStart}
          className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black text-base shadow-lg cursor-pointer"
        >
          বেট শুরু করুন (৳{betAmount})
        </button>
      )}
    </div>
  );
};
