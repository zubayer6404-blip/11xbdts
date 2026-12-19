import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playWheelTickSound,
  playCashoutSound,
  playErrorSound,
} from '../../utils/audio';
import { rollAdminOutcomeIfActive } from '../../utils/winRate';

interface RouletteGameProps {
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

const RED_NUMS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

type BetType =
  | { kind: 'RED' }
  | { kind: 'BLACK' }
  | { kind: 'EVEN' }
  | { kind: 'ODD' }
  | { kind: 'LOW' }
  | { kind: 'HIGH' }
  | { kind: 'NUM'; value: number };

export const RouletteGame: React.FC<RouletteGameProps> = ({
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [bet, setBet] = useState<BetType>({ kind: 'RED' });
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [landedNum, setLandedNum] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const getBetLabel = (b: BetType) => {
    if (b.kind === 'NUM') return `নম্বর ${b.value} (35x)`;
    if (b.kind === 'RED') return 'RED (2x)';
    if (b.kind === 'BLACK') return 'BLACK (2x)';
    if (b.kind === 'EVEN') return 'EVEN (2x)';
    if (b.kind === 'ODD') return 'ODD (2x)';
    if (b.kind === 'LOW') return '1–18 (2x)';
    return '19–36 (2x)';
  };

  const handleSpin = () => {
    if (spinning) return;
    if (!onPlaceBet(betAmount, `রুলেট (${getBetLabel(bet)})`)) return;

    playClickSound();
    setSpinning(true);
    setStatusMsg('');
    setRotation((prev) => prev + 360 * 5 + Math.floor(Math.random() * 360));

    let t = 0;
    const ticker = setInterval(() => {
      playWheelTickSound();
      t += 1;
      if (t >= 12) clearInterval(ticker);
    }, 180);

    setTimeout(() => {
      clearInterval(ticker);
      const matchesBet = (n: number) => {
        const red = RED_NUMS.has(n);
        const black = n > 0 && !red;
        if (bet.kind === 'RED') return red;
        if (bet.kind === 'BLACK') return black;
        if (bet.kind === 'EVEN') return n > 0 && n % 2 === 0;
        if (bet.kind === 'ODD') return n % 2 === 1;
        if (bet.kind === 'LOW') return n >= 1 && n <= 18;
        if (bet.kind === 'HIGH') return n >= 19 && n <= 36;
        if (bet.kind === 'NUM') return n === bet.value;
        return false;
      };
      const allPockets = Array.from({ length: 37 }, (_, i) => i);
      const adminOutcome = rollAdminOutcomeIfActive();
      let result: number;
      if (adminOutcome === true) {
        const winPool = allPockets.filter(matchesBet);
        result = winPool.length > 0 ? winPool[Math.floor(Math.random() * winPool.length)] : Math.floor(Math.random() * 37);
      } else if (adminOutcome === false) {
        const losePool = allPockets.filter((n) => !matchesBet(n));
        result = losePool.length > 0 ? losePool[Math.floor(Math.random() * losePool.length)] : Math.floor(Math.random() * 37);
      } else {
        result = Math.floor(Math.random() * 37);
      }
      setLandedNum(result);
      setSpinning(false);

      const isRed = RED_NUMS.has(result);
      const isBlack = result > 0 && !isRed;
      let won = false;
      let mult = 2;

      if (bet.kind === 'RED' && isRed) won = true;
      if (bet.kind === 'BLACK' && isBlack) won = true;
      if (bet.kind === 'EVEN' && result > 0 && result % 2 === 0) won = true;
      if (bet.kind === 'ODD' && result % 2 === 1) won = true;
      if (bet.kind === 'LOW' && result >= 1 && result <= 18) won = true;
      if (bet.kind === 'HIGH' && result >= 19 && result <= 36) won = true;
      if (bet.kind === 'NUM' && result === bet.value) {
        won = true;
        mult = 36;
      }

      if (won) {
        const payout = betAmount * mult;
        setStatusMsg(`নম্বর ${result}! আপনি জিতেছেন +৳${payout}`);
        playCashoutSound();
        try {
          confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
        } catch {
          // ignore
        }
        onWin(payout, `ইউরোপিয়ান রুলেট জয় (#${result})`);
      } else {
        setStatusMsg(`বল পড়েছে #${result} (${result === 0 ? 'GREEN' : isRed ? 'RED' : 'BLACK'})`);
        playErrorSound();
        onLoss();
      }
    }, 2300);
  };

  return (
    <div className="space-y-3">
      {/* Roulette Wheel Display */}
      <div className="bg-slate-950 border border-white/10 rounded-2xl p-4 flex flex-col items-center gap-3">
        <div
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: spinning ? 'transform 2.2s cubic-bezier(0.14, 0.85, 0.2, 1)' : 'none',
            background:
              'conic-gradient(#16a34a 0deg 10deg, #dc2626 10deg 30deg, #0f172a 30deg 50deg, #dc2626 50deg 70deg, #0f172a 70deg 90deg, #dc2626 90deg 110deg, #0f172a 110deg 130deg, #dc2626 130deg 150deg, #0f172a 150deg 170deg, #dc2626 170deg 190deg, #0f172a 190deg 210deg, #dc2626 210deg 230deg, #0f172a 230deg 250deg, #dc2626 250deg 270deg, #0f172a 270deg 290deg, #dc2626 290deg 310deg, #0f172a 310deg 330deg, #dc2626 330deg 350deg, #0f172a 350deg 360deg)',
          }}
          className="w-40 h-40 rounded-full border-4 border-amber-400 shadow-lg flex items-center justify-center"
        >
          <div className="w-16 h-16 rounded-full bg-slate-950 border-2 border-amber-300 flex items-center justify-center font-black text-xl text-white">
            {landedNum !== null ? landedNum : '00'}
          </div>
        </div>

        {statusMsg && <div className="text-xs font-black text-amber-300">{statusMsg}</div>}
      </div>

      {/* Outside Bets */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {[
          { kind: 'RED' as const, label: 'RED', cls: 'bg-rose-600 text-white' },
          { kind: 'BLACK' as const, label: 'BLACK', cls: 'bg-slate-800 text-white' },
          { kind: 'EVEN' as const, label: 'EVEN', cls: 'bg-slate-800 text-slate-200' },
          { kind: 'ODD' as const, label: 'ODD', cls: 'bg-slate-800 text-slate-200' },
          { kind: 'LOW' as const, label: '1–18', cls: 'bg-slate-800 text-slate-200' },
          { kind: 'HIGH' as const, label: '19–36', cls: 'bg-slate-800 text-slate-200' },
        ].map((item) => {
          const active = bet.kind === item.kind;
          return (
            <button
              key={item.kind}
              type="button"
              disabled={spinning}
              onClick={() => {
                playClickSound();
                setBet({ kind: item.kind });
              }}
              className={`py-2 rounded-xl text-xs font-black cursor-pointer transition-all ${item.cls} ${
                active ? 'ring-2 ring-amber-400 scale-[1.03]' : 'opacity-80'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Popular Single Numbers (35x) */}
      <div className="grid grid-cols-6 gap-1.5">
        {[0, 7, 11, 17, 23, 32].map((num) => {
          const active = bet.kind === 'NUM' && bet.value === num;
          return (
            <button
              key={num}
              type="button"
              disabled={spinning}
              onClick={() => {
                playClickSound();
                setBet({ kind: 'NUM', value: num });
              }}
              className={`py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                active
                  ? 'bg-amber-400 text-slate-950'
                  : num === 0
                  ? 'bg-emerald-700 text-white'
                  : RED_NUMS.has(num)
                  ? 'bg-rose-800/80 text-white'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              #{num}
            </button>
          );
        })}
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
        className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] disabled:opacity-60 text-white font-black text-base shadow-lg cursor-pointer"
      >
        {spinning ? 'চাকা ঘুরছে...' : `স্পিন করুন (${getBetLabel(bet)} · ৳${betAmount})`}
      </button>
    </div>
  );
};
