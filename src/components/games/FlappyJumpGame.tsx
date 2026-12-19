import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, Zap, Award } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playJumpSound,
  playCoinCollectSound,
  playSuccessSound,
  playErrorSound,
} from '../../utils/audio';

interface FlappyJumpGameProps {
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

const W = 480;
const H = 320;

interface PipeItem {
  x: number;
  gapY: number;
  passed: boolean;
  hasCoin: boolean;
  coinCollected: boolean;
}

interface FeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  life: number;
}

export const FlappyJumpGame: React.FC<FlappyJumpGameProps> = ({
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const targetScore = isHard ? 9 : 6;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    birdY: H / 2 - 10,
    birdVy: 0,
    pipes: [] as PipeItem[],
    particles: [] as FeatherParticle[],
    popups: [] as FloatingPopup[],
    score: 0,
    coins: 0,
    started: false,
    finished: false,
    tick: 0,
    shake: 0,
  });

  const [score, setScore] = useState(0);
  const [coins, setCoins] = useState(0);
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const payout = Math.round(entryFee * multiplier);

  const spawnFeathers = (x: number, y: number, count: number, color = '#FEF08A') => {
    const st = stateRef.current;
    for (let i = 0; i < count; i++) {
      st.particles.push({
        x,
        y,
        vx: -1.5 - Math.random() * 2.5,
        vy: (Math.random() - 0.5) * 3,
        life: 1,
        color,
      });
    }
  };

  const flap = () => {
    const st = stateRef.current;
    if (st.finished) return;
    if (!st.started) {
      st.started = true;
      st.pipes = [
        { x: W + 30, gapY: 105 + Math.random() * 90, passed: false, hasCoin: true, coinCollected: false },
        { x: W + 245, gapY: 95 + Math.random() * 110, passed: false, hasCoin: true, coinCollected: false },
      ];
    }
    st.birdVy = -5.4;
    spawnFeathers(100, st.birdY + 4, 4, '#FDE047');
    playJumpSound();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        flap();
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
    const pipeGap = isHard ? 92 : 114;
    const pipeSpeed = isHard ? 3.2 : 2.5;
    const birdX = 112;

    const triggerLoss = () => {
      const st = stateRef.current;
      if (st.finished) return;
      st.finished = true;
      st.shake = 14;
      spawnFeathers(birdX, st.birdY, 16, '#FACC15');
      playErrorSound();
      setResult('LOSS');
      onLoss();
    };

    const loop = () => {
      const st = stateRef.current;
      st.tick += 1;
      if (st.shake > 0) st.shake *= 0.85;

      if (st.started && !st.finished) {
        st.birdVy += 0.28;
        st.birdY += st.birdVy;

        if (st.birdY < 14 || st.birdY > H - 30) {
          triggerLoss();
        }

        for (const p of st.pipes) {
          p.x -= pipeSpeed;

          // Coin collection check
          if (p.hasCoin && !p.coinCollected) {
            const coinX = p.x + 25;
            const coinY = p.gapY;
            const dx = birdX - coinX;
            const dy = st.birdY - coinY;
            if (Math.hypot(dx, dy) < 24) {
              p.coinCollected = true;
              st.coins += 1;
              setCoins(st.coins);
              playCoinCollectSound();
              st.popups.push({ x: coinX, y: coinY - 10, text: '+1🪙', life: 1 });
              spawnFeathers(coinX, coinY, 8, '#FBBF24');
            }
          }

          // Pipe collision check (forgiving hitbox matching mobile standard)
          if (birdX + 11 > p.x + 2 && birdX - 11 < p.x + 48) {
            if (st.birdY - 11 < p.gapY - pipeGap / 2 || st.birdY + 11 > p.gapY + pipeGap / 2) {
              triggerLoss();
              break;
            }
          }

          if (!p.passed && p.x + 50 < birdX) {
            p.passed = true;
            st.score += 1;
            setScore(st.score);
            playSuccessSound();
            st.popups.push({ x: birdX + 10, y: st.birdY - 22, text: '+1', life: 1 });
            if (st.score >= targetScore) {
              st.finished = true;
              try {
                confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
              } catch {}
              setResult('WIN');
              onWin(payout);
              break;
            }
          }
        }

        if (st.pipes[0] && st.pipes[0].x < -64) {
          st.pipes.shift();
          const lastX = st.pipes[st.pipes.length - 1]?.x || W;
          st.pipes.push({
            x: Math.max(W + 25, lastX + 215),
            gapY: 82 + Math.random() * 145,
            passed: false,
            hasCoin: Math.random() < 0.78,
            coinCollected: false,
          });
        }
      }

      // Update particles & popups
      st.particles = st.particles.filter((pt) => {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.08;
        pt.life -= 0.04;
        return pt.life > 0;
      });
      st.popups = st.popups.filter((pp) => {
        pp.y -= 1.1;
        pp.life -= 0.03;
        return pp.life > 0;
      });

      ctx.save();
      if (st.shake > 0.5) {
        ctx.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake);
      }

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, isHard ? '#1E1B4B' : '#0284C7');
      sky.addColorStop(0.65, isHard ? '#4338CA' : '#38BDF8');
      sky.addColorStop(1, isHard ? '#818CF8' : '#BAE6FD');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Parallax Clouds
      ctx.fillStyle = isHard ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.68)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 150 - (st.started ? st.tick * 0.45 : st.tick * 0.25)) % (W + 120) + (W + 120)) % (W + 120) - 60;
        const cy = 44 + (i % 2) * 32;
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.arc(cx + 18, cy - 6, 24, 0, Math.PI * 2);
        ctx.arc(cx + 38, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant Parallax City Skyline
      ctx.fillStyle = isHard ? 'rgba(15,23,42,0.45)' : 'rgba(14,116,144,0.22)';
      const cityOffset = (st.started ? st.tick * 0.8 : 0) % 80;
      for (let bx = -cityOffset; bx < W + 80; bx += 40) {
        const bh = 42 + ((Math.abs(Math.round(bx + cityOffset)) * 17) % 44);
        ctx.fillRect(bx, H - 22 - bh, 34, bh);
      }

      // Glossy 3D-style Pipes + Coins
      for (const p of st.pipes) {
        const topH = p.gapY - pipeGap / 2;
        const botY = p.gapY + pipeGap / 2;

        const drawPipeBody = (x: number, y: number, w: number, h: number) => {
          const g = ctx.createLinearGradient(x, 0, x + w, 0);
          g.addColorStop(0, '#166534');
          g.addColorStop(0.28, '#4ADE80');
          g.addColorStop(0.65, '#22C55E');
          g.addColorStop(1, '#14532D');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, w, h);
          ctx.strokeStyle = '#052E16';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);
        };

        drawPipeBody(p.x, -2, 50, topH + 2);
        drawPipeBody(p.x, botY, 50, H - 20 - botY);

        // Pipe Caps
        drawPipeBody(p.x - 4, topH - 18, 58, 18);
        drawPipeBody(p.x - 4, botY, 58, 18);

        // Spinning Coin inside gap
        if (p.hasCoin && !p.coinCollected) {
          const spinScale = Math.max(0.25, Math.abs(Math.cos(st.tick * 0.1)));
          ctx.save();
          ctx.translate(p.x + 25, p.gapY);
          ctx.scale(spinScale, 1);
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#CA8A04';
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(-2, -2, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Scrolling Ground Grass Track
      ctx.fillStyle = '#78350F';
      ctx.fillRect(0, H - 20, W, 20);
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(0, H - 24, W, 7);
      const stripeOffset = (st.started ? st.tick * pipeSpeed : 0) % 24;
      ctx.fillStyle = '#15803D';
      for (let gx = -stripeOffset; gx < W + 24; gx += 24) {
        ctx.fillRect(gx, H - 24, 12, 7);
      }

      // Feather Particles
      for (const pt of st.particles) {
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Detailed Animated Bird with Flapping Wing
      const hoverY = st.started ? st.birdY : H / 2 - 10 + Math.sin(st.tick * 0.12) * 6;
      const wingAngle = st.started ? Math.sin(st.tick * 0.45) * 0.65 : Math.sin(st.tick * 0.25) * 0.45;

      ctx.save();
      ctx.translate(birdX, hoverY);
      ctx.rotate(st.started ? Math.max(-0.55, Math.min(0.65, st.birdVy * 0.085)) : 0);

      // Bird body
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#713F12';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Belly highlight
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.ellipse(1, 5, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eye
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(7, -4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(8.5, -4, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Beak
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(13, -1);
      ctx.lineTo(24, 3);
      ctx.lineTo(13, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Flapping Wing
      ctx.save();
      ctx.translate(-3, 1);
      ctx.rotate(wingAngle);
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      // Floating score popups
      for (const pp of st.popups) {
        ctx.globalAlpha = Math.max(0, pp.life);
        ctx.fillStyle = '#FDE047';
        ctx.font = '900 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      if (!st.started) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
        ctx.beginPath();
        ctx.roundRect(W / 2 - 135, H / 2 - 24, 270, 48, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('স্ক্রিনে ট্যাপ করে ওড়া শুরু করুন!', W / 2, H / 2 + 5);
      }

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isHard, targetScore, payout, onLoss, onWin]);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white">
        <div className="flex items-center gap-3">
          <span className="font-black text-emerald-400 tabular-nums">
            পাইপ: {score} / {targetScore}
          </span>
          <span className="font-black text-amber-400 tabular-nums">🪙 {coins}</span>
        </div>
        <div className="font-bold text-slate-300">{isHard ? 'রাতের টার্বো গতি 🔥' : 'স্বাভাবিক লেভেল'}</div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-2 border-white/15 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={flap}
          className="w-full h-auto block touch-none cursor-pointer"
        />

        {result && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center space-y-3">
            <Award className={`w-9 h-9 ${result === 'WIN' ? 'text-amber-400' : 'text-rose-400'}`} />
            <div className={`text-lg font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN'
                ? `অসাধারণ ওড়া! +৳${payout}`
                : `ধাক্কা লেগেছে! (${score} / ${targetScore} পাইপ)`}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onPlayAgain}
                className="px-5 py-2.5 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>নতুন রাউন্ড</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        )}
      </div>

      {!result && (
        <button
          type="button"
          onPointerDown={flap}
          className="w-full py-3.5 bg-gradient-to-r from-[#36AB33] to-emerald-600 hover:from-[#2b8f29] hover:to-emerald-700 text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-lg shadow-emerald-950/50"
        >
          <Zap className="w-4 h-4" />
          <span>ট্যাপ করে ডানা ঝাপটান</span>
        </button>
      )}
    </div>
  );
};
