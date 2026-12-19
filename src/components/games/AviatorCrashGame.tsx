import React, { useState, useEffect, useRef } from 'react';
import { Plane, Flame, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playCashoutSound,
  playCrashSound,
} from '../../utils/audio';
import { getRuntimeEffectiveWinRate } from '../../utils/winRate';

interface AviatorCrashGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

export const AviatorCrashGame: React.FC<AviatorCrashGameProps> = ({
  gameId,
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const isAviatrix = gameId === 'aviatrix_crash';
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [phase, setPhase] = useState<'IDLE' | 'FLYING' | 'CASHED' | 'CRASHED'>('IDLE');
  const [multiplier, setMultiplier] = useState(1.0);
  const [crashPoint, setCrashPoint] = useState(2.5);
  const [history, setHistory] = useState<number[]>([2.45, 1.32, 5.8, 1.88, 12.4, 1.15, 3.6]);
  const [lastWin, setLastWin] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const phaseRef = useRef(phase);
  const crashPointRef = useRef(crashPoint);

  phaseRef.current = phase;
  crashPointRef.current = crashPoint;

  const drawCanvas = (mult: number, crashed: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark radar grid
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, isAviatrix ? '#1a1033' : '#0f172a');
    grad.addColorStop(1, '#070b14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 40; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 30; y < h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const progress = Math.min(1, (mult - 1) / 6);
    const px = 28 + progress * (w - 90);
    const py = h - 26 - Math.pow(progress, 0.85) * (h - 70);

    // Trajectory fill
    ctx.beginPath();
    ctx.moveTo(28, h - 26);
    ctx.quadraticCurveTo(28 + (px - 28) * 0.55, h - 26, px, py);
    ctx.lineTo(px, h - 26);
    ctx.closePath();
    ctx.fillStyle = crashed
      ? 'rgba(244, 63, 94, 0.22)'
      : isAviatrix
      ? 'rgba(245, 158, 11, 0.24)'
      : 'rgba(225, 29, 72, 0.25)';
    ctx.fill();

    // Curve line
    ctx.beginPath();
    ctx.moveTo(28, h - 26);
    ctx.quadraticCurveTo(28 + (px - 28) * 0.55, h - 26, px, py);
    ctx.strokeStyle = crashed ? '#fb7185' : isAviatrix ? '#f59e0b' : '#f43f5e';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Plane graphic
    if (!crashed) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.28);
      ctx.fillStyle = isAviatrix ? '#fbbf24' : '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-18, 4);
      ctx.lineTo(18, 0);
      ctx.lineTo(-10, -10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, -1, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  useEffect(() => {
    drawCanvas(1.0, false);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const generateCrashMultiplier = () => {
    const adminRate = getRuntimeEffectiveWinRate();
    const r = Math.random();
    if (adminRate !== null) {
      if (adminRate <= 0) return 1.02 + Math.random() * 0.08;
      if (adminRate >= 100) return 4.0 + Math.random() * 18;
      const winRatio = adminRate / 100;
      const earlyCrashCutoff = Math.max(0.05, 0.85 - winRatio * 0.78);
      if (r < earlyCrashCutoff) return 1.03 + Math.random() * 0.32;
      if (r < earlyCrashCutoff + (1 - earlyCrashCutoff) * 0.65) return 1.6 + Math.random() * 2.8;
      return 4.4 + Math.random() * 15;
    }
    if (r < 0.14) return 1.05 + Math.random() * 0.25;
    if (r < 0.65) return 1.3 + Math.random() * 1.9;
    if (r < 0.9) return 3.2 + Math.random() * 6.5;
    return 10 + Math.random() * 35;
  };

  const handleStartFlight = () => {
    if (phase === 'FLYING') return;
    if (!onPlaceBet(betAmount, `${gameTitle} বেট (৳${betAmount})`)) return;

    playClickSound();
    const targetCrash = Number(generateCrashMultiplier().toFixed(2));
    setCrashPoint(targetCrash);
    crashPointRef.current = targetCrash;
    setMultiplier(1.0);
    setLastWin(0);
    setPhase('FLYING');
    phaseRef.current = 'FLYING';
    startTimeRef.current = performance.now();

    const step = (now: number) => {
      if (phaseRef.current !== 'FLYING') return;
      const elapsedSec = (now - startTimeRef.current) / 1000;
      const nextMult = Number(Math.pow(Math.E, elapsedSec * 0.22).toFixed(2));

      if (nextMult >= crashPointRef.current) {
        const finalCrash = crashPointRef.current;
        setMultiplier(finalCrash);
        setPhase('CRASHED');
        phaseRef.current = 'CRASHED';
        setHistory((prev) => [finalCrash, ...prev.slice(0, 8)]);
        drawCanvas(finalCrash, true);
        playCrashSound();
        onLoss();
        return;
      }

      setMultiplier(nextMult);
      drawCanvas(nextMult, false);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  const handleCashout = () => {
    if (phaseRef.current !== 'FLYING') return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const lockedMult = multiplier;
    const payout = Math.round(betAmount * lockedMult);
    setPhase('CASHED');
    phaseRef.current = 'CASHED';
    setLastWin(payout);
    setHistory((prev) => [lockedMult, ...prev.slice(0, 8)]);
    playCashoutSound();
    try {
      confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
    } catch {
      // ignore
    }
    onWin(payout, `${gameTitle} ক্যাশআউট (${lockedMult.toFixed(2)}x)`);
  };

  return (
    <div className="space-y-3">
      {/* Recent Multipliers Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {history.map((val, idx) => (
          <span
            key={idx}
            className={`px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums shrink-0 ${
              val >= 10
                ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                : val >= 2
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
            }`}
          >
            {val.toFixed(2)}x
          </span>
        ))}
      </div>

      {/* Flight Radar Canvas */}
      <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-slate-950">
        <canvas ref={canvasRef} width={540} height={230} className="w-full h-48 sm:h-56 block" />

        {/* Live Center Multiplier HUD */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <div
            className={`text-4xl sm:text-5xl font-black tabular-nums tracking-tight drop-shadow-lg ${
              phase === 'CRASHED'
                ? 'text-rose-400'
                : phase === 'CASHED'
                ? 'text-emerald-400'
                : 'text-white'
            }`}
          >
            {multiplier.toFixed(2)}x
          </div>

          {phase === 'CRASHED' && (
            <div className="mt-1 px-3 py-1 rounded-lg bg-rose-600/90 text-white text-xs font-black flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              <span>বিমান ক্র্যাশ করেছে (FLEW AWAY!)</span>
            </div>
          )}

          {phase === 'CASHED' && (
            <div className="mt-1 px-3 py-1 rounded-lg bg-emerald-600/95 text-white text-xs font-black flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5" />
              <span>ক্যাশআউট সফল! +৳{lastWin}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bet Selector */}
      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={phase === 'FLYING'}
        minBet={minBet}
      />

      {/* Primary Bet / Cashout Action */}
      {phase === 'FLYING' ? (
        <button
          type="button"
          onClick={handleCashout}
          className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base shadow-lg active:scale-[0.99] transition-all cursor-pointer tabular-nums"
        >
          ক্যাশআউট করুন · ৳{Math.round(betAmount * multiplier)} ({multiplier.toFixed(2)}x)
        </button>
      ) : (
        <button
          type="button"
          onClick={handleStartFlight}
          className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black text-base shadow-lg active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plane className="w-5 h-5" />
          <span>বেট ধরুন ও উড়ান শুরু করুন (৳{betAmount})</span>
        </button>
      )}
    </div>
  );
};
