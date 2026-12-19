import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playDiceRollSound,
  playCashoutSound,
  playErrorSound,
} from '../../utils/audio';
import { rollAdminOutcomeIfActive } from '../../utils/winRate';

interface DiceBetGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

const DIE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export const DiceBetGame: React.FC<DiceBetGameProps> = ({
  gameId,
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const isSevenUp = gameId === 'seven_up_down';
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [choice, setChoice] = useState<string>(isSevenUp ? 'DOWN' : '6');
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<[number, number]>([4, 3]);
  const [statusMsg, setStatusMsg] = useState('');

  const handleRoll = () => {
    if (rolling) return;
    if (!onPlaceBet(betAmount, `${gameTitle} (${choice})`)) return;

    playClickSound();
    playDiceRollSound();
    setRolling(true);
    setStatusMsg('');

    setTimeout(() => {
      const adminOutcome = rollAdminOutcomeIfActive();
      let d1 = 1 + Math.floor(Math.random() * 6);
      let d2 = 1 + Math.floor(Math.random() * 6);
      if (adminOutcome !== null) {
        const pairs: [number, number][] = [];
        for (let a = 1; a <= 6; a++) {
          for (let b = 1; b <= 6; b++) {
            const isMatch = isSevenUp
              ? (a + b < 7 ? 'DOWN' : a + b === 7 ? 'SEVEN' : 'UP') === choice
              : a === Number(choice);
            if (isMatch === adminOutcome) pairs.push([a, b]);
          }
        }
        if (pairs.length > 0) {
          const picked = pairs[Math.floor(Math.random() * pairs.length)];
          d1 = picked[0];
          d2 = picked[1];
        }
      }
      setDice([d1, d2]);
      setRolling(false);

      if (isSevenUp) {
        const sum = d1 + d2;
        const outcome = sum < 7 ? 'DOWN' : sum === 7 ? 'SEVEN' : 'UP';
        if (choice === outcome) {
          const mult = outcome === 'SEVEN' ? 4 : 2;
          const payout = betAmount * mult;
          setStatusMsg(`যোগফল ${sum}! আপনি জিতেছেন +৳${payout}`);
          playCashoutSound();
          try {
            confetti({ particleCount: 45, spread: 60, origin: { y: 0.7 } });
          } catch {
            // ignore
          }
          onWin(payout, `${gameTitle} জয় (যোগফল ${sum})`);
        } else {
          setStatusMsg(`যোগফল হয়েছে ${sum} — আবার চেষ্টা করুন।`);
          playErrorSound();
          onLoss();
        }
      } else {
        const target = Number(choice);
        if (d1 === target) {
          const payout = betAmount * 5;
          setStatusMsg(`ছক্কায় উঠেছে ${d1}! +৳${payout}`);
          playCashoutSound();
          try {
            confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
          } catch {
            // ignore
          }
          onWin(payout, `${gameTitle} জয় (#${d1})`);
        } else {
          setStatusMsg(`ছক্কায় উঠেছে ${d1} — পরের বার চেষ্টা করুন।`);
          playErrorSound();
          onLoss();
        }
      }
    }, 650);
  };

  return (
    <div className="space-y-3">
      {/* Dice Display */}
      <div className="bg-slate-950 border border-white/10 rounded-2xl p-6 flex flex-col items-center gap-3">
        <div className={`flex items-center gap-4 text-6xl ${rolling ? 'animate-bounce' : ''}`}>
          <span className="bg-white text-slate-950 rounded-2xl w-20 h-20 flex items-center justify-center shadow-lg">
            {DIE_FACES[dice[0] - 1]}
          </span>
          {isSevenUp && (
            <span className="bg-white text-slate-950 rounded-2xl w-20 h-20 flex items-center justify-center shadow-lg">
              {DIE_FACES[dice[1] - 1]}
            </span>
          )}
        </div>

        {statusMsg && <div className="text-xs font-black text-amber-300">{statusMsg}</div>}
      </div>

      {/* Choice Grid */}
      {isSevenUp ? (
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'DOWN', label: '2–6 (2x)' },
            { id: 'SEVEN', label: 'LUCKY 7 (4x)' },
            { id: 'UP', label: '8–12 (2x)' },
          ].map((o) => (
            <button
              key={o.id}
              type="button"
              disabled={rolling}
              onClick={() => {
                playClickSound();
                setChoice(o.id);
              }}
              className={`py-2.5 rounded-xl font-black text-xs cursor-pointer ${
                choice === o.id
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-200 border border-white/10'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-6 gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button
              key={n}
              type="button"
              disabled={rolling}
              onClick={() => {
                playClickSound();
                setChoice(String(n));
              }}
              className={`py-2.5 rounded-xl font-black text-sm cursor-pointer ${
                choice === String(n)
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-200 border border-white/10'
              }`}
            >
              {n} (5x)
            </button>
          ))}
        </div>
      )}

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={rolling}
        minBet={minBet}
      />

      <button
        type="button"
        disabled={rolling}
        onClick={handleRoll}
        className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] disabled:opacity-60 text-white font-black text-base shadow-lg cursor-pointer"
      >
        {rolling ? 'ছক্কা ঘুরছে...' : `ছক্কা চালুন (বেট ৳${betAmount})`}
      </button>
    </div>
  );
};
