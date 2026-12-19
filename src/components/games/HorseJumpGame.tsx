import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, ChevronUp } from 'lucide-react';
import confetti from 'canvas-confetti';
import { playSuccessSound, playErrorSound, playJumpSound, playCoinCollectSound } from '../../utils/audio';

interface HorseJumpGameProps {
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

const W = 500;
const H = 290;
const GROUND_Y = 240;

export const HorseJumpGame: React.FC<HorseJumpGameProps> = ({
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const targetClears = isHard ? 10 : 7;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState({ cleared: 0, coins: 0 });
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const payout = Math.round(entryFee * multiplier);

  const stateRef = useRef({
    horseY: GROUND_Y,
    horseVy: 0,
    jumpsUsed: 0,
    obstacles: [] as { x: number; w: number; h: number; icon: string; isAir?: boolean; passed?: boolean }[],
    coins: [] as { x: number; y: number; collected?: boolean }[],
    dust: [] as { x: number; y: number; vx: number; vy: number; life: number }[],
    cleared: 0,
    coinCount: 0,
    spawnTimer: 35,
    speed: isHard ? 4.8 : 3.8,
    tick: 0,
    finished: false,
  });

  const doJump = () => {
    const st = stateRef.current;
    if (st.finished || st.jumpsUsed >= 2) return;
    st.horseVy = st.jumpsUsed === 0 ? -10.8 : -9.2;
    st.jumpsUsed += 1;
    playJumpSound();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        doJump();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const loop = () => {
      const st = stateRef.current;
      st.tick += 1;

      if (!st.finished) {
        st.horseVy += 0.48;
        st.horseY += st.horseVy;
        if (st.horseY >= GROUND_Y) {
          st.horseY = GROUND_Y;
          st.horseVy = 0;
          st.jumpsUsed = 0;
          if (st.tick % 4 === 0) {
            st.dust.push({ x: 85, y: GROUND_Y - 2, vx: -1.8, vy: -0.6, life: 1 });
          }
        }

        st.spawnTimer -= 1;
        if (st.spawnTimer <= 0) {
          st.spawnTimer = isHard ? 55 + Math.random() * 25 : 70 + Math.random() * 30;
          const isAir = Math.random() < 0.25;
          st.obstacles.push({
            x: W + 30,
            w: 28,
            h: isAir ? 26 : 36,
            icon: isAir ? '🦅' : Math.random() < 0.5 ? '🌵' : '🛢️',
            isAir,
          });
          st.coins.push({ x: W + 35, y: isAir ? GROUND_Y - 25 : GROUND_Y - 75 });
        }

        const hx = 95;
        const hy = st.horseY - 20;

        for (const o of st.obstacles) {
          o.x -= st.speed;
          const oy = o.isAir ? GROUND_Y - 78 : GROUND_Y - o.h / 2;
          if (Math.abs(o.x - hx) < 20 && Math.abs(oy - hy) < 20) {
            st.finished = true;
            playErrorSound();
            setResult('LOSS');
            onLoss();
            break;
          }
          if (!o.passed && o.x < hx - 25) {
            o.passed = true;
            st.cleared += 1;
            setHud({ cleared: st.cleared, coins: st.coinCount });
            if (st.cleared >= targetClears) {
              st.finished = true;
              playSuccessSound();
              try {
                confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
              } catch {}
              setResult('WIN');
              onWin(payout);
              break;
            }
          }
        }
        st.obstacles = st.obstacles.filter((o) => o.x > -40);

        for (const c of st.coins) {
          c.x -= st.speed;
          if (!c.collected && Math.hypot(c.x - hx, c.y - hy) < 28) {
            c.collected = true;
            st.coinCount += 1;
            playCoinCollectSound();
            setHud({ cleared: st.cleared, coins: st.coinCount });
          }
        }
        st.coins = st.coins.filter((c) => c.x > -30 && !c.collected);

        st.dust.forEach((d) => {
          d.x += d.vx;
          d.y += d.vy;
          d.life -= 0.05;
        });
        st.dust = st.dust.filter((d) => d.life > 0);
      }

      // Render Arabian Desert Sunset
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, '#7c2d12');
      sky.addColorStop(0.6, '#ea580c');
      sky.addColorStop(1, '#fde047');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, GROUND_Y);

      // Rolling Dunes Parallax
      ctx.fillStyle = '#b45309';
      const offset = (st.tick * 1.2) % W;
      ctx.beginPath();
      ctx.arc(180 - offset * 0.4, GROUND_Y + 30, 140, Math.PI, 0);
      ctx.arc(460 - offset * 0.4, GROUND_Y + 30, 150, Math.PI, 0);
      ctx.fill();

      ctx.fillStyle = '#92400e';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, GROUND_Y, W, 4);

      for (const c of st.coins) {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(c.x, c.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      for (const o of st.obstacles) {
        const oy = o.isAir ? GROUND_Y - 78 : GROUND_Y - 18;
        ctx.font = '32px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(o.icon, o.x, oy);
      }

      for (const d of st.dust) {
        ctx.globalAlpha = d.life * 0.6;
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Galloping Arabian Horse (flipped to face right!)
      ctx.save();
      ctx.translate(95, st.horseY - 22);
      ctx.scale(-1, 1);
      ctx.rotate(st.horseVy * 0.025);
      ctx.font = '42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🐎', 0, 0);
      ctx.restore();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isHard, targetClears, payout, onLoss, onWin]);

  return (
    <div className="space-y-2.5 select-none">
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3.5 py-2 text-xs">
        <div className="font-black text-emerald-400 tabular-nums">বাধা পার: {hud.cleared} / {targetClears}</div>
        <div className="font-black text-amber-300 tabular-nums">🪙 কয়েন: {hud.coins}</div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-2 border-amber-700/70 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={doJump}
          className="w-full h-auto block touch-none cursor-pointer"
        />

        {result && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-5 text-center space-y-3">
            <div className={`text-lg font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN' ? `🐎 বিজয়ী! +৳${payout}` : `বাধার সাথে ধাক্কা লেগেছে! (${hud.cleared}/${targetClears})`}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onPlayAgain} className="px-5 py-2.5 bg-[#36AB33] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>নতুন দৌড়</span>
              </button>
              <button type="button" onClick={onClose} className="px-4 py-2.5 bg-slate-800 text-slate-200 font-bold rounded-xl text-xs cursor-pointer">
                বন্ধ করুন
              </button>
            </div>
          </div>
        )}
      </div>

      {!result && (
        <button
          type="button"
          onPointerDown={doJump}
          className="w-full py-3.5 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-lg"
        >
          <ChevronUp className="w-5 h-5 stroke-[3]" />
          <span>লাফ / ডাবল-জাম্প (TAP)</span>
        </button>
      )}
    </div>
  );
};
