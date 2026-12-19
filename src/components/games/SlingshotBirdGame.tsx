import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playExplosionSound,
  playBounceSound,
} from '../../utils/audio';

interface SlingshotBirdGameProps {
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

type BirdKind = 'RED' | 'CHUCK' | 'BOMB';

interface Block {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  material: 'WOOD' | 'ICE' | 'STONE';
  vy: number;
}

interface Pig {
  id: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  vy: number;
}

const W = 540;
const H = 320;
const GROUND_Y = 280;
const SLING_X = 96;
const SLING_Y = 212;

export const SlingshotBirdGame: React.FC<SlingshotBirdGameProps> = ({
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const createFortress = () => {
    const blocks: Block[] = [
      { id: 1, x: 325, y: GROUND_Y - 64, w: 16, h: 64, hp: isHard ? 95 : 55, maxHp: isHard ? 95 : 55, material: isHard ? 'STONE' : 'WOOD', vy: 0 },
      { id: 2, x: 395, y: GROUND_Y - 64, w: 16, h: 64, hp: isHard ? 95 : 55, maxHp: isHard ? 95 : 55, material: isHard ? 'STONE' : 'WOOD', vy: 0 },
      { id: 3, x: 318, y: GROUND_Y - 78, w: 100, h: 14, hp: 50, maxHp: 50, material: 'WOOD', vy: 0 },
      { id: 4, x: 335, y: GROUND_Y - 128, w: 14, h: 50, hp: 40, maxHp: 40, material: 'ICE', vy: 0 },
      { id: 5, x: 385, y: GROUND_Y - 128, w: 14, h: 50, hp: 40, maxHp: 40, material: 'ICE', vy: 0 },
      { id: 6, x: 328, y: GROUND_Y - 142, w: 78, h: 14, hp: 45, maxHp: 45, material: 'WOOD', vy: 0 },
    ];
    if (isHard) {
      blocks.push(
        { id: 7, x: 445, y: GROUND_Y - 64, w: 16, h: 64, hp: 85, maxHp: 85, material: 'STONE', vy: 0 },
        { id: 8, x: 420, y: GROUND_Y - 78, w: 60, h: 14, hp: 55, maxHp: 55, material: 'WOOD', vy: 0 }
      );
    }

    const pigs: Pig[] = [
      { id: 1, x: 368, y: GROUND_Y - 18, r: 17, hp: isHard ? 45 : 28, vy: 0 },
      { id: 2, x: 368, y: GROUND_Y - 95, r: 15, hp: isHard ? 40 : 25, vy: 0 },
    ];
    if (isHard) pigs.push({ id: 3, x: 465, y: GROUND_Y - 17, r: 16, hp: 45, vy: 0 });
    return { blocks, pigs };
  };

  const init = createFortress();
  const initialQueue: BirdKind[] = ['RED', 'CHUCK', 'BOMB', 'RED'];

  const stateRef = useRef({
    blocks: init.blocks,
    pigs: init.pigs,
    queue: initialQueue,
    bird: { x: SLING_X, y: SLING_Y, vx: 0, vy: 0, kind: initialQueue[0], flying: false, abilityUsed: false, waitTicks: 0 },
    dragging: false,
    particles: [] as { x: number; y: number; vx: number; vy: number; color: string; r: number; life: number }[],
    trail: [] as { x: number; y: number }[],
    finished: false,
  });

  const [hud, setHud] = useState({ queue: initialQueue, pigsLeft: init.pigs.length });
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const payout = Math.round(entryFee * multiplier);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const spawnDebris = (x: number, y: number, color: string, count = 10) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 1 + Math.random() * 4;
        stateRef.current.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, color, r: 4, life: 1 });
      }
    };

    const loop = () => {
      const st = stateRef.current;

      if (!st.finished) {
        if (st.bird.flying) {
          st.bird.x += st.bird.vx;
          st.bird.y += st.bird.vy;
          st.bird.vy += 0.32;
          if (st.bird.waitTicks % 3 === 0) st.trail.push({ x: st.bird.x, y: st.bird.y });

          if (st.bird.y + 14 >= GROUND_Y) {
            st.bird.y = GROUND_Y - 14;
            st.bird.vy = -st.bird.vy * 0.45;
            st.bird.vx *= 0.78;
            playBounceSound(0.3);
          }

          const speed = Math.hypot(st.bird.vx, st.bird.vy);

          for (const b of st.blocks) {
            if (b.hp <= 0) continue;
            if (
              st.bird.x + 14 > b.x &&
              st.bird.x - 14 < b.x + b.w &&
              st.bird.y + 14 > b.y &&
              st.bird.y - 14 < b.y + b.h
            ) {
              const dmg = Math.max(20, speed * (st.bird.kind === 'CHUCK' && b.material === 'WOOD' ? 7 : 5.4));
              b.hp -= dmg;
              st.bird.vx *= 0.58;
              st.bird.vy *= 0.65;
              playBounceSound(0.7);
              spawnDebris(b.x + b.w / 2, b.y + b.h / 2, b.material === 'ICE' ? '#7DD3FC' : '#B45309');
            }
          }

          for (const p of st.pigs) {
            if (p.hp <= 0) continue;
            if (Math.hypot(st.bird.x - p.x, st.bird.y - p.y) < p.r + 14) {
              p.hp -= Math.max(28, speed * 7);
              playSuccessSound();
              spawnDebris(p.x, p.y, '#4ADE80');
            }
          }

          st.bird.waitTicks += 1;
          if (st.bird.x > W + 30 || st.bird.x < -30 || (speed < 0.7 && st.bird.waitTicks > 40) || st.bird.waitTicks > 200) {
            const alivePigs = st.pigs.filter((p) => p.hp > 0).length;
            setHud({ queue: [...st.queue], pigsLeft: alivePigs });

            if (alivePigs === 0) {
              st.finished = true;
              playSuccessSound();
              try {
                confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
              } catch {}
              setResult('WIN');
              onWin(payout);
            } else if (st.queue.length === 0) {
              st.finished = true;
              playErrorSound();
              setResult('LOSS');
              onLoss();
            } else {
              const nextKind = st.queue[0];
              st.bird = { x: SLING_X, y: SLING_Y, vx: 0, vy: 0, kind: nextKind, flying: false, abilityUsed: false, waitTicks: 0 };
              st.trail = [];
            }
          }
        }

        st.blocks = st.blocks.filter((b) => b.hp > 0);
        for (const b of st.blocks) {
          let supported = b.y + b.h >= GROUND_Y;
          if (!supported) {
            for (const other of st.blocks) {
              if (other.id === b.id) continue;
              if (Math.abs(b.y + b.h - other.y) <= 6 && b.x + b.w > other.x + 2 && b.x < other.x + other.w - 2) {
                supported = true;
                break;
              }
            }
          }
          if (!supported) {
            b.vy += 0.35;
            b.y = Math.min(GROUND_Y - b.h, b.y + b.vy);
          } else {
            if (b.vy > 3) {
              for (const p of st.pigs) {
                if (p.hp > 0 && p.x > b.x && p.x < b.x + b.w && Math.abs(b.y + b.h - p.y) < 30) {
                  p.hp -= b.vy * 6;
                  playSuccessSound();
                  spawnDebris(p.x, p.y, '#4ADE80');
                }
              }
            }
            b.vy = 0;
          }
        }

        st.pigs = st.pigs.filter((p) => p.hp > 0);
        for (const p of st.pigs) {
          if (p.y + p.r < GROUND_Y) {
            let onBlock = false;
            for (const b of st.blocks) {
              if (p.x > b.x && p.x < b.x + b.w && Math.abs(p.y + p.r - b.y) <= 5) {
                onBlock = true;
                break;
              }
            }
            if (!onBlock) {
              p.vy += 0.35;
              p.y = Math.min(GROUND_Y - p.r, p.y + p.vy);
              if (p.y + p.r >= GROUND_Y && p.vy > 4.5) {
                p.hp -= p.vy * 5;
                spawnDebris(p.x, p.y, '#4ADE80');
              }
            } else {
              p.vy = 0;
            }
          }
        }
        st.pigs = st.pigs.filter((p) => p.hp > 0);

        if (st.pigs.length === 0 && !st.finished) {
          st.finished = true;
          setHud({ queue: [...st.queue], pigsLeft: 0 });
          playSuccessSound();
          try {
            confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
          } catch {}
          setResult('WIN');
          onWin(payout);
        }

        for (const pt of st.particles) {
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vy += 0.2;
          pt.life -= 0.03;
        }
        st.particles = st.particles.filter((p) => p.life > 0);
      }

      const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, '#0284C7');
      sky.addColorStop(1, '#BAE6FD');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#86EFAC';
      ctx.beginPath();
      ctx.arc(160, GROUND_Y + 30, 120, Math.PI, 0);
      ctx.arc(410, GROUND_Y + 40, 145, Math.PI, 0);
      ctx.fill();

      ctx.fillStyle = '#22C55E';
      ctx.fillRect(0, GROUND_Y, W, 10);
      ctx.fillStyle = '#78350F';
      ctx.fillRect(0, GROUND_Y + 10, W, H - GROUND_Y);

      // Waiting birds behind slingshot
      st.queue.slice(1).forEach((bk, idx) => {
        const bx = 56 - idx * 24;
        const by = GROUND_Y - 10;
        ctx.fillStyle = bk === 'BOMB' ? '#1E293B' : bk === 'CHUCK' ? '#FACC15' : '#DC2626';
        ctx.beginPath();
        ctx.arc(bx, by, 10, 0, Math.PI * 2);
        ctx.fill();
      });

      // Slingshot
      ctx.strokeStyle = '#5C2E14';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(SLING_X, GROUND_Y);
      ctx.lineTo(SLING_X, SLING_Y + 18);
      ctx.lineTo(SLING_X - 10, SLING_Y - 4);
      ctx.moveTo(SLING_X, SLING_Y + 18);
      ctx.lineTo(SLING_X + 10, SLING_Y - 2);
      ctx.stroke();

      for (const tr of st.trail) {
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (st.dragging && !st.bird.flying) {
        const vx = (SLING_X - st.bird.x) * 0.24;
        const vy = (SLING_Y - st.bird.y) * 0.24;
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (let t = 2; t <= 26; t += 3) {
          const px = st.bird.x + vx * t;
          const py = st.bird.y + vy * t + 0.5 * 0.32 * t * t;
          if (py > GROUND_Y) break;
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(SLING_X - 10, SLING_Y - 2);
        ctx.lineTo(st.bird.x, st.bird.y);
        ctx.lineTo(SLING_X + 10, SLING_Y - 2);
        ctx.stroke();
      }

      for (const b of st.blocks) {
        ctx.fillStyle = b.material === 'STONE' ? '#64748B' : b.material === 'ICE' ? '#7DD3FC' : '#D97706';
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = b.material === 'STONE' ? '#334155' : b.material === 'ICE' ? '#0284C7' : '#78350F';
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        // Crack lines when damaged
        if (b.hp < b.maxHp * 0.6) {
          ctx.strokeStyle = 'rgba(0,0,0,0.5)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(b.x + 2, b.y + 4);
          ctx.lineTo(b.x + b.w - 3, b.y + b.h / 2);
          ctx.stroke();
        }
      }

      for (const p of st.pigs) {
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#15803D';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#86EFAC';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 2, 6, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(p.x - 5, p.y - 4, 2.2, 0, Math.PI * 2);
        ctx.arc(p.x + 5, p.y - 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Active Bird (Red, Yellow Chuck Triangle, or Black Bomb)
      const bk = st.bird.kind;
      ctx.fillStyle = bk === 'BOMB' ? '#1E293B' : bk === 'CHUCK' ? '#FACC15' : '#DC2626';
      ctx.beginPath();
      if (bk === 'CHUCK') {
        ctx.moveTo(st.bird.x, st.bird.y - 16);
        ctx.lineTo(st.bird.x + 15, st.bird.y + 12);
        ctx.lineTo(st.bird.x - 15, st.bird.y + 12);
        ctx.closePath();
      } else {
        ctx.arc(st.bird.x, st.bird.y, bk === 'BOMB' ? 16 : 14, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.strokeStyle = bk === 'BOMB' ? '#F97316' : '#7F1D1D';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(st.bird.x + 5, st.bird.y - 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(st.bird.x + 6, st.bird.y - 3, 1.5, 0, Math.PI * 2);
      ctx.fill();

      for (const pt of st.particles) {
        ctx.globalAlpha = pt.life;
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x, pt.y, pt.r, pt.r);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [payout, onLoss, onWin]);

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (st.finished) return;
    if (st.bird.flying) {
      if (!st.bird.abilityUsed) {
        st.bird.abilityUsed = true;
        if (st.bird.kind === 'BOMB') {
          playExplosionSound();
          for (const b of st.blocks) {
            if (Math.hypot(b.x + b.w / 2 - st.bird.x, b.y + b.h / 2 - st.bird.y) < 105) b.hp -= 140;
          }
          for (const p of st.pigs) {
            if (Math.hypot(p.x - st.bird.x, p.y - st.bird.y) < 105) p.hp -= 120;
          }
          for (let i = 0; i < 24; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 2 + Math.random() * 5;
            st.particles.push({ x: st.bird.x, y: st.bird.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: '#F97316', r: 6, life: 1 });
          }
        } else {
          st.bird.vx *= st.bird.kind === 'CHUCK' ? 1.85 : 1.35;
          st.bird.vy += 1.2;
          playClickSound();
        }
      }
      return;
    }
    const pt = toCanvas(e);
    if (Math.hypot(pt.x - st.bird.x, pt.y - st.bird.y) < 60) {
      e.currentTarget.setPointerCapture(e.pointerId);
      st.dragging = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    const pt = toCanvas(e);
    const dx = pt.x - SLING_X;
    const dy = pt.y - SLING_Y;
    const dist = Math.min(72, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    st.bird.x = SLING_X + Math.cos(angle) * dist;
    st.bird.y = Math.min(GROUND_Y - 16, SLING_Y + Math.sin(angle) * dist);
  };

  const handlePointerUp = () => {
    const st = stateRef.current;
    if (!st.dragging) return;
    st.dragging = false;
    const dx = SLING_X - st.bird.x;
    const dy = SLING_Y - st.bird.y;
    if (Math.hypot(dx, dy) > 12) {
      st.bird.vx = dx * 0.245;
      st.bird.vy = dy * 0.245;
      st.bird.flying = true;
      st.queue.shift();
      setHud((h) => ({ ...h, queue: [...st.queue] }));
      playClickSound();
    } else {
      st.bird.x = SLING_X;
      st.bird.y = SLING_Y;
    }
  };

  return (
    <div className="space-y-2.5 select-none">
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3.5 py-2 text-xs">
        <div className="font-black text-amber-300">
          পাখি বাকি: {hud.queue.map((q) => (q === 'BOMB' ? '💣' : q === 'CHUCK' ? '🐤' : '🐦')).join(' ')}
        </div>
        <div className="font-black text-emerald-400">টার্গেট বাকি: {hud.pigsLeft} টি</div>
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
          className="w-full h-auto block touch-none cursor-grab active:cursor-grabbing"
        />

        {result && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-5 text-center space-y-3">
            <div className={`text-lg font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN' ? `দুর্গ ধ্বংস! +৳${payout}` : 'পাখি শেষ হয়েছে — দুর্গ ভাঙেনি!'}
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
        পাখিকে পেছনে টেনে ছাড়ুন! আকাশে উড়ার সময় ট্যাপ করলে চাক স্পিড-বুস্ট বা বম্ব বিস্ফোরণ ঘটবে
      </div>
    </div>
  );
};
