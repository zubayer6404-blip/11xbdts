import React, { useState, useRef } from 'react';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playBounceSound,
  playCashoutSound,
  playErrorSound,
} from '../../utils/audio';

interface PlinkoBetGameProps {
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

const BUCKETS_BY_RISK: Record<'LOW' | 'MEDIUM' | 'HIGH', number[]> = {
  LOW: [5.6, 2.1, 1.1, 1.0, 0.7, 1.0, 1.1, 2.1, 5.6],
  MEDIUM: [13.0, 3.0, 1.3, 0.7, 0.4, 0.7, 1.3, 3.0, 13.0],
  HIGH: [100.0, 12.0, 2.0, 0.4, 0.2, 0.4, 2.0, 12.0, 100.0],
};

export const PlinkoBetGame: React.FC<PlinkoBetGameProps> = ({
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [risk, setRisk] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [dropping, setDropping] = useState(false);
  const [lastResult, setLastResult] = useState<{ mult: number; payout: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const buckets = BUCKETS_BY_RISK[risk];

  const renderBoard = (ballPos?: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);

    const rows = 8;
    const startY = 26;
    const rowSpacing = 22;

    for (let r = 0; r < rows; r++) {
      const pinsInRow = r + 3;
      const spacing = 36;
      const startX = w / 2 - ((pinsInRow - 1) * spacing) / 2;
      for (let c = 0; c < pinsInRow; c++) {
        ctx.beginPath();
        ctx.arc(startX + c * spacing, startY + r * rowSpacing, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
      }
    }

    if (ballPos) {
      ctx.beginPath();
      ctx.arc(ballPos.x, ballPos.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  };

  React.useEffect(() => {
    renderBoard();
  }, [risk]);

  const handleDropBall = () => {
    if (dropping) return;
    if (!onPlaceBet(betAmount, `প্লিংকো বেট (৳${betAmount})`)) return;

    playClickSound();
    setDropping(true);
    setLastResult(null);

    // Simulate 8 bounces left/right
    const pathSteps: number[] = [];
    let rightCount = 0;
    for (let i = 0; i < 8; i++) {
      // Slightly weight toward center for realistic Gaussian bell curve
      const goRight = Math.random() < 0.5;
      if (goRight) rightCount += 1;
      pathSteps.push(goRight ? 1 : -1);
    }

    let step = 0;
    let x = 220;
    let y = 14;

    const interval = setInterval(() => {
      if (step >= pathSteps.length) {
        clearInterval(interval);
        const mult = buckets[rightCount] ?? 1.0;
        const payout = Math.round(betAmount * mult);
        setLastResult({ mult, payout });
        setDropping(false);
        if (payout >= betAmount) {
          playCashoutSound();
          onWin(payout, `প্লিংকো জয় (${mult}x)`);
        } else {
          if (payout > 0) {
            onWin(payout, `প্লিংকো রিটার্ন (${mult}x)`);
          } else {
            onLoss();
          }
          playErrorSound();
        }
        return;
      }

      x += pathSteps[step] * 18;
      y = 26 + step * 22 + 10;
      renderBoard({ x, y });
      playBounceSound(0.7);
      step += 1;
    }, 110);
  };

  return (
    <div className="space-y-3">
      {/* Risk Mode */}
      <div className="flex items-center justify-between gap-2 bg-slate-950/70 border border-white/10 rounded-xl p-2.5 text-xs">
        <span className="font-bold text-slate-400">রিস্ক লেভেল:</span>
        <div className="flex items-center gap-1.5">
          {(['LOW', 'MEDIUM', 'HIGH'] as const).map((r) => (
            <button
              key={r}
              type="button"
              disabled={dropping}
              onClick={() => {
                playClickSound();
                setRisk(r);
              }}
              className={`px-3 py-1 rounded-lg font-black cursor-pointer disabled:opacity-50 ${
                risk === r ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {r === 'LOW' ? 'Low' : r === 'MEDIUM' ? 'Medium' : 'High'}
            </button>
          ))}
        </div>
      </div>

      {/* Pyramid Board */}
      <div className="bg-slate-950 border border-white/10 rounded-2xl p-2 space-y-2">
        <canvas ref={canvasRef} width={440} height={210} className="w-full h-48 block rounded-xl" />

        {/* 9 Multiplier Buckets */}
        <div className="grid grid-cols-9 gap-1">
          {buckets.map((m, idx) => (
            <div
              key={idx}
              className={`py-1.5 rounded-md text-center text-[10px] sm:text-[11px] font-black tabular-nums ${
                m >= 10
                  ? 'bg-rose-600 text-white'
                  : m >= 2
                  ? 'bg-amber-500 text-slate-950'
                  : m >= 1
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {m}x
            </div>
          ))}
        </div>
      </div>

      {lastResult && (
        <div
          className={`p-2.5 rounded-xl text-xs font-bold text-center border ${
            lastResult.payout >= betAmount
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
              : 'bg-slate-900 border-white/10 text-slate-300'
          }`}
        >
          মাল্টিপ্লায়ার {lastResult.mult}x · অর্জিত: ৳{lastResult.payout}
        </div>
      )}

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={dropping}
        minBet={minBet}
      />

      <button
        type="button"
        disabled={dropping}
        onClick={handleDropBall}
        className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] disabled:opacity-60 text-white font-black text-base shadow-lg cursor-pointer"
      >
        {dropping ? 'বল পড়ছে...' : `বল ছাড়ুন (বেট ৳${betAmount})`}
      </button>
    </div>
  );
};
