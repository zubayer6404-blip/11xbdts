import React, { useState } from 'react';
import { Flame, ArrowRight, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playJumpSound,
  playCashoutSound,
  playCrashSound,
} from '../../utils/audio';

interface RoadCrashGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

const STEP_MULTIPLIERS = [1.25, 1.55, 1.95, 2.5, 3.3, 4.5, 6.4, 9.2, 14.5, 25.0];

export const RoadCrashGame: React.FC<RoadCrashGameProps> = ({
  gameId,
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const isCricket = gameId === 'cricket_road';
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [status, setStatus] = useState<'IDLE' | 'ACTIVE' | 'WON' | 'BUSTED'>('IDLE');
  const [stepIdx, setStepIdx] = useState<number>(-1);
  const [hazardAt, setHazardAt] = useState<number>(4);

  const currentMult = stepIdx >= 0 ? STEP_MULTIPLIERS[stepIdx] : 1.0;

  const handleStart = () => {
    if (!onPlaceBet(betAmount, `${gameTitle} বেট (৳${betAmount})`)) return;
    playClickSound();
    // Pick random hazard lane (0..9)
    const r = Math.random();
    const hazard = r < 0.22 ? 0 : r < 0.48 ? 1 + Math.floor(Math.random() * 2) : 3 + Math.floor(Math.random() * 7);
    setHazardAt(hazard);
    setStepIdx(-1);
    setStatus('ACTIVE');
  };

  const handleStepForward = () => {
    if (status !== 'ACTIVE') return;
    const nextStep = stepIdx + 1;
    if (nextStep === hazardAt) {
      setStepIdx(nextStep);
      setStatus('BUSTED');
      playCrashSound();
      onLoss();
      return;
    }

    playJumpSound();
    setStepIdx(nextStep);

    if (nextStep === STEP_MULTIPLIERS.length - 1) {
      const maxWin = Math.round(betAmount * STEP_MULTIPLIERS[nextStep]);
      setStatus('WON');
      playCashoutSound();
      try {
        confetti({ particleCount: 65, spread: 70, origin: { y: 0.7 } });
      } catch {
        // ignore
      }
      onWin(maxWin, `${gameTitle} মেগা জয় (${STEP_MULTIPLIERS[nextStep]}x)`);
    }
  };

  const handleCashout = () => {
    if (status !== 'ACTIVE' || stepIdx < 0) return;
    const mult = STEP_MULTIPLIERS[stepIdx];
    const payout = Math.round(betAmount * mult);
    setStatus('WON');
    playCashoutSound();
    try {
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    } catch {
      // ignore
    }
    onWin(payout, `${gameTitle} ক্যাশআউট (${mult}x)`);
  };

  return (
    <div className="space-y-3">
      {/* Multi-lane Road / Pitch Ladder */}
      <div className="bg-slate-950 border border-white/10 rounded-2xl p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-300">
            {isCricket ? '🏏 পিচ রান মাল্টিপ্লায়ার' : '🐔 নিরাপদ রাস্তা ও মাল্টিপ্লায়ার'}
          </span>
          <span className="font-black text-amber-300 tabular-nums">
            বর্তমান: {currentMult.toFixed(2)}x
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {STEP_MULTIPLIERS.map((mult, idx) => {
            const isPassed = status !== 'IDLE' && idx <= stepIdx && !(status === 'BUSTED' && idx === stepIdx);
            const isCrashedHere = status === 'BUSTED' && idx === stepIdx;
            const isCurrent = status === 'ACTIVE' && idx === stepIdx;

            return (
              <div
                key={idx}
                className={`rounded-xl p-2.5 text-center border transition-all ${
                  isCrashedHere
                    ? 'bg-rose-600/30 border-rose-500 text-rose-200'
                    : isPassed
                    ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                    : 'bg-slate-900 border-white/10 text-slate-300'
                } ${isCurrent ? 'ring-2 ring-amber-400 scale-[1.03]' : ''}`}
              >
                <div className="text-lg leading-none mb-1">
                  {isCrashedHere ? '💥' : isPassed ? (isCricket ? '🏏' : '🐔') : isCricket ? '🟢' : '🛣️'}
                </div>
                <div className="text-[11px] font-black tabular-nums">{mult}x</div>
              </div>
            );
          })}
        </div>

        {status === 'BUSTED' && (
          <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs font-bold text-center flex items-center justify-center gap-1.5">
            <Flame className="w-4 h-4 text-rose-400" />
            <span>{isCricket ? 'বোল্ড আউট হয়ে গেছেন!' : 'আগুনের ফাঁদে পড়েছেন!'} আবার চেষ্টা করুন।</span>
          </div>
        )}

        {status === 'WON' && (
          <div className="p-2.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs font-bold text-center flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-300" />
            <span>সফল ক্যাশআউট! +৳{Math.round(betAmount * currentMult)} ওয়ালেটে যোগ হয়েছে।</span>
          </div>
        )}
      </div>

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={status === 'ACTIVE'}
        minBet={minBet}
      />

      {status === 'ACTIVE' ? (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleStepForward}
            className="py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>পরের ধাপে যান</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={stepIdx < 0}
            onClick={handleCashout}
            className="py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-sm cursor-pointer tabular-nums"
          >
            ক্যাশআউট ৳{stepIdx >= 0 ? Math.round(betAmount * currentMult) : betAmount}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleStart}
          className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black text-base shadow-lg cursor-pointer"
        >
          খেলা শুরু করুন (বেট ৳{betAmount})
        </button>
      )}
    </div>
  );
};
