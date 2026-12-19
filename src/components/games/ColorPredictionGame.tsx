import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playCashoutSound,
  playErrorSound,
} from '../../utils/audio';
import { rollAdminOutcomeIfActive } from '../../utils/winRate';

interface ColorPredictionGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

export const ColorPredictionGame: React.FC<ColorPredictionGameProps> = ({
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [pick, setPick] = useState<string>('GREEN');
  const [drawing, setDrawing] = useState(false);
  const [history, setHistory] = useState<{ num: number; color: 'GREEN' | 'RED' | 'VIOLET' }[]>([
    { num: 3, color: 'GREEN' },
    { num: 2, color: 'RED' },
    { num: 5, color: 'VIOLET' },
    { num: 8, color: 'RED' },
    { num: 1, color: 'GREEN' },
  ]);
  const [statusMsg, setStatusMsg] = useState('');

  const getColorForNum = (n: number): 'GREEN' | 'RED' | 'VIOLET' => {
    if (n === 0 || n === 5) return 'VIOLET';
    return n % 2 === 1 ? 'GREEN' : 'RED';
  };

  const handleDraw = () => {
    if (drawing) return;
    if (!onPlaceBet(betAmount, `${gameTitle} (${pick})`)) return;

    playClickSound();
    setDrawing(true);
    setStatusMsg('');

    setTimeout(() => {
      const allNums = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
      const matchesPick = (n: number) => getColorForNum(n) === pick || String(n) === pick;
      const adminOutcome = rollAdminOutcomeIfActive();
      let drawnNum: number;
      if (adminOutcome === true) {
        const winNums = allNums.filter(matchesPick);
        drawnNum = winNums.length > 0 ? winNums[Math.floor(Math.random() * winNums.length)] : Math.floor(Math.random() * 10);
      } else if (adminOutcome === false) {
        const loseNums = allNums.filter((n) => !matchesPick(n));
        drawnNum = loseNums.length > 0 ? loseNums[Math.floor(Math.random() * loseNums.length)] : Math.floor(Math.random() * 10);
      } else {
        drawnNum = Math.floor(Math.random() * 10);
      }
      const drawnColor = getColorForNum(drawnNum);
      setHistory((prev) => [{ num: drawnNum, color: drawnColor }, ...prev.slice(0, 7)]);
      setDrawing(false);

      let won = false;
      let mult = 2;
      if (pick === drawnColor) {
        won = true;
        mult = drawnColor === 'VIOLET' ? 4.5 : 2;
      } else if (pick === String(drawnNum)) {
        won = true;
        mult = 9;
      }

      if (won) {
        const payout = Math.round(betAmount * mult);
        setStatusMsg(`ড্র নম্বর #${drawnNum} (${drawnColor})! +৳${payout}`);
        playCashoutSound();
        try {
          confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
        } catch {
          // ignore
        }
        onWin(payout, `${gameTitle} জয় (#${drawnNum})`);
      } else {
        setStatusMsg(`ড্র হয়েছে #${drawnNum} (${drawnColor}) — পরের রাউন্ড চেষ্টা করুন।`);
        playErrorSound();
        onLoss();
      }
    }, 750);
  };

  return (
    <div className="space-y-3">
      {/* Recent Draw History */}
      <div className="bg-slate-950 border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="text-xs font-bold text-slate-400">সাম্প্রতিক ফলাফল</div>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {history.map((h, i) => (
            <div
              key={i}
              className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm text-white shrink-0 ${
                h.color === 'GREEN'
                  ? 'bg-emerald-600'
                  : h.color === 'RED'
                  ? 'bg-rose-600'
                  : 'bg-violet-600'
              }`}
            >
              {h.num}
            </div>
          ))}
        </div>

        {statusMsg && <div className="text-xs font-black text-amber-300">{statusMsg}</div>}
      </div>

      {/* Color Choices */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'GREEN', label: 'Green (2x)', cls: 'bg-emerald-600 text-white' },
          { id: 'VIOLET', label: 'Violet (4.5x)', cls: 'bg-violet-600 text-white' },
          { id: 'RED', label: 'Red (2x)', cls: 'bg-rose-600 text-white' },
        ].map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={drawing}
            onClick={() => {
              playClickSound();
              setPick(c.id);
            }}
            className={`py-2.5 rounded-xl font-black text-xs cursor-pointer ${c.cls} ${
              pick === c.id ? 'ring-2 ring-amber-400 scale-[1.03]' : 'opacity-80'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Number Grid 0-9 */}
      <div className="grid grid-cols-5 gap-1.5">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button
            key={n}
            type="button"
            disabled={drawing}
            onClick={() => {
              playClickSound();
              setPick(String(n));
            }}
            className={`py-2 rounded-xl text-xs font-black cursor-pointer ${
              pick === String(n)
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800 text-slate-200 border border-white/10'
            }`}
          >
            #{n} (9x)
          </button>
        ))}
      </div>

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={drawing}
        minBet={minBet}
      />

      <button
        type="button"
        disabled={drawing}
        onClick={handleDraw}
        className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] disabled:opacity-60 text-white font-black text-base shadow-lg cursor-pointer"
      >
        {drawing ? 'ড্র হচ্ছে...' : `বেট কনফার্ম করুন (${pick} · ৳${betAmount})`}
      </button>
    </div>
  );
};
