import React, { useState, useEffect, useRef, useMemo } from 'react';
import { RefreshCw, Wind } from 'lucide-react';
import confetti from 'canvas-confetti';
import { playClickSound, playSuccessSound, playErrorSound, playBounceSound } from '../../utils/audio';
import { pickBangladeshiOpponents } from '../../utils/players';

interface ArcheryGameProps {
  playerName?: string;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

const W = 480;
const H = 340;
const CX = W / 2;
const CY = H / 2 - 8;

export const ArcheryGame: React.FC<ArcheryGameProps> = ({
  playerName = 'আপনি',
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const opponent = useMemo(() => pickBangladeshiOpponents(1)[0], [roundNumber]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [hud, setHud] = useState({
    arrowsLeft: 5,
    userScore: 0,
    oppScore: 0,
    windX: Number(((Math.random() - 0.5) * (isHard ? 4.5 : 2.6)).toFixed(1)),
    lastPts: null as number | null,
  });
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const payout = Math.round(entryFee * multiplier);

  const stateRef = useRef({
    aimX: CX,
    aimY: CY,
    drawing: false,
    drawStart: { x: CX, y: CY },
    arrowsLeft: 5,
    userScore: 0,
    oppScore: 0,
    windX: hud.windX,
    stuckArrows: [] as { x: number; y: number }[],
    flyingArrow: null as { x: number; y: number; tx: number; ty: number; prog: number } | null,
    finished: false,
    tick: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const loop = () => {
      const st = stateRef.current;
      st.tick += 1;

      if (st.flyingArrow) {
        st.flyingArrow.prog += 0.085;
        if (st.flyingArrow.prog >= 1) {
          const hitX = st.flyingArrow.tx;
          const hitY = st.flyingArrow.ty;
          st.stuckArrows.push({ x: hitX, y: hitY });
          st.flyingArrow = null;
          playBounceSound(0.9);

          const dist = Math.hypot(hitX - CX, hitY - CY);
          const pts =
            dist <= 16 ? 10 : dist <= 32 ? 9 : dist <= 48 ? 8 : dist <= 68 ? 7 : dist <= 88 ? 6 : dist <= 108 ? 4 : 0;

          const oppArrowPts = isHard ? 6 + Math.floor(Math.random() * 5) : 5 + Math.floor(Math.random() * 5);
          st.userScore += pts;
          st.oppScore += oppArrowPts;
          st.arrowsLeft -= 1;

          // Next wind shift
          const nextWind = Number(((Math.random() - 0.5) * (isHard ? 4.6 : 2.8)).toFixed(1));
          st.windX = nextWind;

          setHud({
            arrowsLeft: st.arrowsLeft,
            userScore: st.userScore,
            oppScore: st.oppScore,
            windX: nextWind,
            lastPts: pts,
          });

          if (pts >= 9) playSuccessSound();

          if (st.arrowsLeft <= 0) {
            st.finished = true;
            if (st.userScore >= st.oppScore) {
              playSuccessSound();
              try {
                confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
              } catch {}
              setResult('WIN');
              onWin(payout);
            } else {
              playErrorSound();
              setResult('LOSS');
              onLoss();
            }
          }
        }
      }

      // Render Archery Meadow Range
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0c4a6e');
      sky.addColorStop(0.65, '#38bdf8');
      sky.addColorStop(0.66, '#15803d');
      sky.addColorStop(1, '#14532d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Wooden Target Stand Legs
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(CX - 55, CY + 85);
      ctx.lineTo(CX - 85, H);
      ctx.moveTo(CX + 55, CY + 85);
      ctx.lineTo(CX + 85, H);
      ctx.stroke();

      // Target Concentric Rings
      const rings = [
        { r: 108, col: '#F8FAFC' },
        { r: 88, col: '#0F172A' },
        { r: 68, col: '#2563EB' },
        { r: 48, col: '#DC2626' },
        { r: 28, col: '#FACC15' },
        { r: 13, col: '#F59E0B' },
      ];
      for (const ring of rings) {
        ctx.fillStyle = ring.col;
        ctx.beginPath();
        ctx.arc(CX, CY, ring.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('10', CX, CY);

      // Stuck Arrows
      for (const arr of st.stuckArrows) {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(arr.x, arr.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(arr.x, arr.y);
        ctx.lineTo(arr.x + 12, arr.y - 18);
        ctx.stroke();
      }

      // Flying Arrow Animation
      if (st.flyingArrow) {
        const p = st.flyingArrow.prog;
        const x = st.flyingArrow.x + (st.flyingArrow.tx - st.flyingArrow.x) * p;
        const arc = Math.sin(p * Math.PI) * -45;
        const y = st.flyingArrow.y + (st.flyingArrow.ty - st.flyingArrow.y) * p + arc;
        const s = 1 - p * 0.55;
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 4 * s;
        ctx.beginPath();
        ctx.moveTo(x, y + 26 * s);
        ctx.lineTo(x, y);
        ctx.stroke();
      }

      // Aim Sway Sight when Drawing Bow
      if (!st.flyingArrow && !st.finished) {
        const swayX = Math.sin(st.tick * 0.07) * (st.drawing ? (isHard ? 10 : 6) : 3);
        const swayY = Math.cos(st.tick * 0.09) * (st.drawing ? (isHard ? 9 : 5) : 3);
        const sx = st.aimX + swayX;
        const sy = st.aimY + swayY;

        ctx.strokeStyle = st.drawing ? '#22C55E' : 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, st.drawing ? 18 : 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isHard, payout, onLoss, onWin]);

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (st.finished || st.flyingArrow) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvas(e);
    st.drawing = true;
    st.drawStart = pt;
    st.aimX = Math.max(80, Math.min(W - 80, pt.x));
    st.aimY = Math.max(40, Math.min(H - 40, pt.y));
    playClickSound();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (!st.drawing) return;
    const pt = toCanvas(e);
    st.aimX = Math.max(80, Math.min(W - 80, pt.x));
    st.aimY = Math.max(40, Math.min(H - 40, pt.y));
  };

  const handlePointerUp = () => {
    const st = stateRef.current;
    if (!st.drawing) return;
    st.drawing = false;
    const swayX = Math.sin(st.tick * 0.07) * (isHard ? 10 : 6);
    const swayY = Math.cos(st.tick * 0.09) * (isHard ? 9 : 5);
    const finalX = st.aimX + swayX + st.windX * 6;
    const finalY = st.aimY + swayY + 4;
    st.flyingArrow = { x: CX, y: H + 10, tx: finalX, ty: finalY, prog: 0 };
    playClickSound();
  };

  return (
    <div className="space-y-2.5 select-none">
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3.5 py-2 text-xs">
        <div className="font-black text-emerald-400 tabular-nums">
          {playerName.split(' ')[0]}: {hud.userScore}
        </div>
        <div className="flex items-center gap-1.5 font-bold text-sky-300 bg-white/10 px-2.5 py-0.5 rounded-full">
          <Wind className="w-3.5 h-3.5" />
          <span>বাতাস {hud.windX >= 0 ? '▶' : '◀'} {Math.abs(hud.windX)}</span>
        </div>
        <div className="font-black text-amber-300 tabular-nums">
          {opponent.name.split(' ')[0]}: {hud.oppScore} · 🏹×{hud.arrowsLeft}
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-700 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-auto block touch-none cursor-crosshair"
        />

        {hud.lastPts !== null && !result && (
          <div className="absolute top-3 left-3 bg-slate-950/85 border border-amber-400/50 text-amber-300 px-3 py-1 rounded-xl text-xs font-black">
            শেষ শট: +{hud.lastPts} পয়েন্ট
          </div>
        )}

        {result && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-5 text-center space-y-3">
            <div className={`text-lg font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN'
                ? `🎯 দারুণ নিশানা! (${hud.userScore}-${hud.oppScore}) +৳${payout}`
                : `${opponent.name} জিতেছে (${hud.oppScore}-${hud.userScore})`}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onPlayAgain} className="px-5 py-2.5 bg-[#36AB33] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>নতুন ম্যাচ</span>
              </button>
              <button type="button" onClick={onClose} className="px-4 py-2.5 bg-slate-800 text-slate-200 font-bold rounded-xl text-xs cursor-pointer">
                বন্ধ করুন
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-[11px] text-slate-300 font-medium">
        বোর্ডে আঙুল/মাউস চেপে ধরে বাতাসের দিক বুঝে নিশানা ঠিক করে ছেড়ে দিন!
      </div>
    </div>
  );
};
