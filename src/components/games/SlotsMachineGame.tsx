import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playReelStopSound,
  playBigWinFanfare,
  playErrorSound,
} from '../../utils/audio';
import { rollAdminOutcomeIfActive } from '../../utils/winRate';

interface SlotsMachineGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

const SYMBOLS_777 = ['7️⃣', '💎', '🔔', '🍒', '🍋'];
const SYMBOLS_CARDS = ['🂡', '👑', '💎', '♠️', '♥️'];

export const SlotsMachineGame: React.FC<SlotsMachineGameProps> = ({
  gameId,
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const isAce = gameId === 'super_ace';
  const pool = isAce ? SYMBOLS_CARDS : SYMBOLS_777;

  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [reels, setReels] = useState<[string, string, string]>([pool[0], pool[1], pool[0]]);
  const [multReel, setMultReel] = useState<string>('2x');
  const [spinning, setSpinning] = useState(false);
  const [resultText, setResultText] = useState('');

  const handleSpin = () => {
    if (spinning) return;
    if (!onPlaceBet(betAmount, `${gameTitle} স্পিন (৳${betAmount})`)) return;

    playClickSound();
    setSpinning(true);
    setResultText('');

    const adminOutcome = rollAdminOutcomeIfActive();
    let r1 = pool[Math.floor(Math.random() * pool.length)];
    let r2 = Math.random() < 0.35 ? r1 : pool[Math.floor(Math.random() * pool.length)];
    let r3 = Math.random() < 0.32 ? r1 : pool[Math.floor(Math.random() * pool.length)];

    if (adminOutcome === true) {
      if (Math.random() < 0.3) {
        r2 = r1;
        r3 = r1;
      } else {
        r2 = r1;
        const others = pool.filter((s) => s !== r1);
        r3 = others[Math.floor(Math.random() * others.length)] || r1;
      }
    } else if (adminOutcome === false) {
      const others = pool.filter((s) => s !== r1);
      r2 = others[Math.floor(Math.random() * others.length)] || r1;
      const others3 = others.filter((s) => s !== r2);
      r3 = others3[Math.floor(Math.random() * others3.length)] || r2;
    }

    const multOptions = ['1x', '2x', '3x', '5x', '10x'];
    const mPick = multOptions[Math.floor(Math.random() * multOptions.length)];

    setTimeout(() => {
      playReelStopSound(0);
      setReels([r1, pool[Math.floor(Math.random() * pool.length)], pool[Math.floor(Math.random() * pool.length)]]);
    }, 350);

    setTimeout(() => {
      playReelStopSound(1);
      setReels([r1, r2, pool[Math.floor(Math.random() * pool.length)]]);
    }, 700);

    setTimeout(() => {
      playReelStopSound(2);
      setReels([r1, r2, r3]);
      setMultReel(mPick);
      setSpinning(false);

      const multNum = parseInt(mPick, 10) || 1;
      if (r1 === r2 && r2 === r3) {
        const baseMult = r1 === pool[0] ? 10 : 4;
        const payout = betAmount * baseMult * multNum;
        setResultText(`মেগা ম্যাচ (${r1}${r2}${r3} × ${mPick})! জয় +৳${payout}`);
        playBigWinFanfare();
        try {
          confetti({ particleCount: 70, spread: 70, origin: { y: 0.7 } });
        } catch {
          // ignore
        }
        onWin(payout, `${gameTitle} জ্যাকপট!`);
      } else if (r1 === r2 || r2 === r3 || r1 === r3) {
        const payout = Math.round(betAmount * 1.5);
        setResultText(`মিনি ম্যাচ! +৳${payout}`);
        playBigWinFanfare();
        onWin(payout, `${gameTitle} ম্যাচ জয়`);
      } else {
        setResultText('এবার ম্যাচ মেলেনি — আরেকটি স্পিন দিন!');
        playErrorSound();
        onLoss();
      }
    }, 1050);
  };

  return (
    <div className="space-y-3">
      {/* Slot Machine Display */}
      <div className="bg-gradient-to-b from-amber-950/60 via-slate-950 to-slate-950 border-2 border-amber-400/40 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-4 gap-2 max-w-md mx-auto">
          {reels.map((sym, idx) => (
            <div
              key={idx}
              className={`h-24 rounded-xl bg-slate-900 border-2 border-amber-300/40 flex items-center justify-center text-4xl shadow-inner ${
                spinning ? 'animate-pulse' : ''
              }`}
            >
              {sym}
            </div>
          ))}
          <div className="h-24 rounded-xl bg-amber-500/20 border-2 border-amber-400 flex flex-col items-center justify-center">
            <span className="text-[10px] font-bold text-amber-200 uppercase">বোনাস</span>
            <span className="text-xl font-black text-amber-300 tabular-nums">{multReel}</span>
          </div>
        </div>

        {resultText && (
          <div className="text-center text-xs font-black text-amber-200 bg-black/40 py-2 px-3 rounded-lg">
            {resultText}
          </div>
        )}
      </div>

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={spinning}
        minBet={minBet}
      />

      <button
        type="button"
        disabled={spinning}
        onClick={handleSpin}
        className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-60 text-slate-950 font-black text-base shadow-lg flex items-center justify-center gap-2 cursor-pointer"
      >
        <Sparkles className="w-5 h-5" />
        <span>{spinning ? 'রিল ঘুরছে...' : `SPIN করুন (৳${betAmount})`}</span>
      </button>
    </div>
  );
};
