import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playSuccessSound,
  playErrorSound,
  playSliceSound,
  playMatchPopSound,
  playExplosionSound,
} from '../../utils/audio';

interface FruitSliceGameProps {
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

interface FlyingItem {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  icon: string;
  color: string;
  isBomb: boolean;
  isStar?: boolean;
  sliced: boolean;
  angle: number;
  vAngle: number;
}

interface SplitHalf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  icon: string;
  rot: number;
  vRot: number;
  alpha: number;
}

interface SplashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  r: number;
  life: number;
}

interface WallStain {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

const FRUITS = [
  { icon: '🍉', color: '#EF4444' },
  { icon: '🍊', color: '#F97316' },
  { icon: '🍎', color: '#DC2626' },
  { icon: '🍍', color: '#EAB308' },
  { icon: '🥭', color: '#F59E0B' },
  { icon: '🥝', color: '#22C55E' },
];

const W = 480;
const H = 360;

function segmentHitsCircle(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, r: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(cx - x1, cy - y1) <= r;
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(cx - px, cy - py) <= r;
}

export const FruitSliceGame: React.FC<FruitSliceGameProps> = ({
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const targetScore = isHard ? 22 : 14;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerTrailRef = useRef<{ x: number; y: number; life: number }[]>([]);
  const lastPtrRef = useRef<{ x: number; y: number } | null>(null);
  const isSwipingRef = useRef(false);
  const swipeComboRef = useRef<{ count: number; lastX: number; lastY: number }>({ count: 0, lastX: 0, lastY: 0 });

  const stateRef = useRef({
    items: [] as FlyingItem[],
    halves: [] as SplitHalf[],
    particles: [] as SplashParticle[],
    stains: [] as WallStain[],
    popups: [] as { x: number; y: number; text: string; color: string; life: number }[],
    score: 0,
    lives: 3,
    flashAlpha: 0,
    nextId: 1,
    spawnTimer: 16,
    finished: false,
  });

  const [hud, setHud] = useState({ score: 0, lives: 3 });
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const payout = Math.round(entryFee * multiplier);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const loop = () => {
      const st = stateRef.current;

      if (!st.finished) {
        st.spawnTimer -= 1;
        if (st.spawnTimer <= 0) {
          st.spawnTimer = isHard ? 30 + Math.random() * 18 : 42 + Math.random() * 22;
          const waveCount = isHard ? 2 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);
          for (let i = 0; i < waveCount; i++) {
            const roll = Math.random();
            const isBomb = roll < (isHard ? 0.25 : 0.16);
            const isStar = !isBomb && roll > 0.9;
            const f = FRUITS[Math.floor(Math.random() * FRUITS.length)];
            const x = 58 + Math.random() * (W - 116);
            st.items.push({
              id: st.nextId++,
              x,
              y: H + 26,
              vx: (W / 2 - x) * 0.015 + (Math.random() - 0.5) * 2.2,
              vy: -(9.8 + Math.random() * 2.8),
              r: 27,
              icon: isBomb ? '💣' : isStar ? '🍌' : f.icon,
              color: isBomb ? '#0F172A' : isStar ? '#FDE047' : f.color,
              isBomb,
              isStar,
              sliced: false,
              angle: 0,
              vAngle: (Math.random() - 0.5) * 0.14,
            });
          }
        }

        for (const item of st.items) {
          item.x += item.vx;
          item.y += item.vy;
          item.vy += 0.23;
          item.angle += item.vAngle;

          if (!item.sliced && !item.isBomb && item.vy > 0 && item.y > H + 42) {
            item.sliced = true;
            st.lives -= 1;
            setHud({ score: st.score, lives: st.lives });
            playErrorSound();
            if (st.lives <= 0) {
              st.finished = true;
              setResult('LOSS');
              onLoss();
              break;
            }
          }
        }
        st.items = st.items.filter((i) => i.y < H + 65 && !i.sliced);

        for (const h of st.halves) {
          h.x += h.vx;
          h.y += h.vy;
          h.vy += 0.32;
          h.rot += h.vRot;
          h.alpha -= 0.018;
        }
        st.halves = st.halves.filter((h) => h.alpha > 0);

        for (const p of st.particles) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.14;
          p.life -= 0.03;
        }
        st.particles = st.particles.filter((p) => p.life > 0);

        for (const s of st.stains) s.alpha -= 0.004;
        st.stains = st.stains.filter((s) => s.alpha > 0);

        for (const pop of st.popups) {
          pop.y -= 1.2;
          pop.life -= 0.025;
        }
        st.popups = st.popups.filter((pop) => pop.life > 0);
        if (st.flashAlpha > 0) st.flashAlpha -= 0.06;
      }

      // Dojo Wood Backdrop
      const wood = ctx.createLinearGradient(0, 0, 0, H);
      wood.addColorStop(0, '#5C2E14');
      wood.addColorStop(0.5, '#7C3E1D');
      wood.addColorStop(1, '#4A220D');
      ctx.fillStyle = wood;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2;
      for (let y = 40; y < H; y += 52) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      for (const s of st.stains) {
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (const p of st.particles) {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (const h of st.halves) {
        ctx.save();
        ctx.globalAlpha = h.alpha;
        ctx.translate(h.x, h.y);
        ctx.rotate(h.rot);
        ctx.font = '26px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h.icon, 0, 0);
        ctx.restore();
      }

      for (const item of st.items) {
        ctx.save();
        ctx.translate(item.x, item.y);
        ctx.rotate(item.angle);
        if (item.isStar) {
          ctx.fillStyle = 'rgba(253,224,71,0.35)';
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.font = '40px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.icon, 0, 0);
        ctx.restore();
      }

      // Glowing Katana Blade Trail
      pointerTrailRef.current.forEach((pt) => (pt.life -= 0.09));
      pointerTrailRef.current = pointerTrailRef.current.filter((pt) => pt.life > 0);

      if (pointerTrailRef.current.length > 1) {
        for (let i = 1; i < pointerTrailRef.current.length; i++) {
          const p0 = pointerTrailRef.current[i - 1];
          const p1 = pointerTrailRef.current[i];
          ctx.strokeStyle = `rgba(56, 189, 248, ${p1.life * 0.55})`;
          ctx.lineWidth = 10 * p1.life;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 255, 255, ${p1.life})`;
          ctx.lineWidth = 4.5 * p1.life;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      for (const pop of st.popups) {
        ctx.globalAlpha = Math.min(1, pop.life);
        ctx.fillStyle = pop.color;
        ctx.font = '900 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;

      if (st.flashAlpha > 0) {
        ctx.fillStyle = `rgba(255,255,255,${st.flashAlpha})`;
        ctx.fillRect(0, 0, W, H);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isHard, targetScore, payout, onLoss, onWin]);

  const processSwipeSegment = (x: number, y: number) => {
    const st = stateRef.current;
    if (st.finished) return;

    const prev = lastPtrRef.current || { x, y };
    lastPtrRef.current = { x, y };
    pointerTrailRef.current.push({ x, y, life: 1 });

    for (const item of st.items) {
      if (item.sliced) continue;
      if (segmentHitsCircle(prev.x, prev.y, x, y, item.x, item.y, item.r + 12)) {
        item.sliced = true;
        if (item.isBomb) {
          st.flashAlpha = 0.9;
          st.finished = true;
          playExplosionSound();
          setResult('LOSS');
          onLoss();
          return;
        }

        playSliceSound();
        swipeComboRef.current.count += 1;
        swipeComboRef.current.lastX = item.x;
        swipeComboRef.current.lastY = item.y;

        const pts = item.isStar ? 3 : 1;
        st.score += pts;
        setHud({ score: st.score, lives: st.lives });

        st.stains.push({ x: item.x, y: item.y, r: 22, color: item.color, alpha: 0.42 });
        st.halves.push(
          { x: item.x - 8, y: item.y, vx: item.vx - 2.6, vy: item.vy - 1.2, icon: item.icon, rot: 0, vRot: -0.09, alpha: 1 },
          { x: item.x + 8, y: item.y, vx: item.vx + 2.6, vy: item.vy - 1.2, icon: item.icon, rot: 0, vRot: 0.09, alpha: 1 }
        );
        for (let k = 0; k < 12; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 1.5 + Math.random() * 3.8;
          st.particles.push({ x: item.x, y: item.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: item.color, r: 2.5 + Math.random() * 3, life: 1 });
        }

        if (item.isStar) {
          st.popups.push({ x: item.x, y: item.y - 20, text: '⭐ +3 গোল্ডেন!', color: '#FDE047', life: 1.3 });
        }

        if (st.score >= targetScore) {
          st.finished = true;
          playSuccessSound();
          try {
            confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
          } catch {}
          setResult('WIN');
          onWin(payout);
        }
      }
    }
  };

  const endSwipe = () => {
    isSwipingRef.current = false;
    lastPtrRef.current = null;
    const st = stateRef.current;
    if (swipeComboRef.current.count >= 3 && !st.finished) {
      const bonus = swipeComboRef.current.count - 1;
      st.score += bonus;
      setHud({ score: st.score, lives: st.lives });
      playMatchPopSound(swipeComboRef.current.count);
      st.popups.push({
        x: swipeComboRef.current.lastX,
        y: swipeComboRef.current.lastY - 25,
        text: `⚡ ${swipeComboRef.current.count}x কম্বো! +${bonus}`,
        color: '#38BDF8',
        life: 1.5,
      });
      if (st.score >= targetScore) {
        st.finished = true;
        playSuccessSound();
        setResult('WIN');
        onWin(payout);
      }
    }
    swipeComboRef.current.count = 0;
  };

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  return (
    <div className="space-y-2.5 select-none">
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3.5 py-2 text-xs">
        <div className="font-black text-emerald-400 tabular-nums">কাটা ফল: {hud.score} / {targetScore}</div>
        <div className="font-black text-rose-400">জীবন: {'❤️'.repeat(Math.max(0, hud.lives))}</div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-2 border-amber-700/70 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            isSwipingRef.current = true;
            swipeComboRef.current.count = 0;
            const pt = toCanvasCoords(e);
            lastPtrRef.current = pt;
            processSwipeSegment(pt.x, pt.y);
          }}
          onPointerMove={(e) => {
            if (!isSwipingRef.current) return;
            const pt = toCanvasCoords(e);
            processSwipeSegment(pt.x, pt.y);
          }}
          onPointerUp={endSwipe}
          onPointerCancel={endSwipe}
          className="w-full h-auto block touch-none cursor-crosshair"
        />

        {result && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-5 text-center space-y-3">
            <div className={`text-lg font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN' ? `দারুণ নিনজা! +৳${payout}` : `গেম ওভার! (${hud.score} / ${targetScore})`}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onPlayAgain} className="px-5 py-2.5 bg-[#36AB33] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>নতুন রাউন্ড</span>
              </button>
              <button type="button" onClick={onClose} className="px-4 py-2.5 bg-slate-800 text-slate-200 font-bold rounded-xl text-xs cursor-pointer">
                বন্ধ করুন
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-[11px] text-slate-300 font-medium">
        এক সোয়াইপে ৩+ ফল কাটলে কম্বো বোনাস! বোমা (💣) সাবধানে এড়িয়ে চলুন
      </div>
    </div>
  );
};
