import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, LogOut, Shield, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Magnet } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playCoinCollectSound,
  playJumpSound,
  playExplosionSound,
} from '../../utils/audio';

interface RunnerArcadeGameProps {
  gameId: string;
  gameTitle: string;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

interface WorldObj {
  id: number;
  lane: number;
  z: number;
  kind: 'COIN' | 'TRAIN' | 'HURDLE_LOW' | 'GATE_HIGH' | 'MAGNET';
  color?: string;
  moving?: boolean;
  collected?: boolean;
}

const TRAIN_COLORS = ['#DC2626', '#2563EB', '#059669', '#D97706'];

export const RunnerArcadeGame: React.FC<RunnerArcadeGameProps> = ({
  gameId,
  gameTitle,
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isTemple = gameId.includes('temple');
  const isSequel = gameId.includes('_2');
  const isHard = roundNumber >= 3;
  const targetDist = isHard ? 820 : 520;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const stateRef = useRef({
    lane: 1,
    visualLane: 1,
    jumpY: 0,
    jumpVel: 0,
    slideTimer: 0,
    hoverboardTimer: 0,
    magnetTimer: 0,
    hoverboards: 2,
    shakeTimer: 0,
    dist: 0,
    coins: 0,
    speed: isHard ? 0.0155 : 0.0118,
    objects: [] as WorldObj[],
    popups: [] as { x: number; y: number; text: string; life: number }[],
    dust: [] as { x: number; y: number; vx: number; vy: number; life: number }[],
    nextId: 1,
    spawnCooldown: 0.25,
    finished: false,
    tick: 0,
  });

  const [hud, setHud] = useState({
    dist: 0,
    coins: 0,
    hoverboards: 2,
    boardActive: false,
    magnetActive: false,
  });
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const payout = Math.round(entryFee * multiplier);

  const moveLane = (dir: -1 | 1) => {
    const st = stateRef.current;
    if (st.finished) return;
    const next = Math.max(0, Math.min(2, st.lane + dir));
    if (next !== st.lane) {
      st.lane = next;
      playClickSound();
    }
  };

  const doJump = () => {
    const st = stateRef.current;
    if (st.finished) return;
    if (st.jumpY <= 1) {
      st.jumpVel = 16.8;
      st.slideTimer = 0;
      playJumpSound();
    }
  };

  const doSlide = () => {
    const st = stateRef.current;
    if (st.finished) return;
    st.slideTimer = 38;
    if (st.jumpY > 0) st.jumpVel = -13;
    playClickSound();
  };

  const activateHoverboard = () => {
    const st = stateRef.current;
    if (st.finished || st.hoverboards <= 0 || st.hoverboardTimer > 0) return;
    st.hoverboards -= 1;
    st.hoverboardTimer = 360;
    playSuccessSound();
    setHud((h) => ({ ...h, hoverboards: st.hoverboards, boardActive: true }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moveLane(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moveLane(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        doJump();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        doSlide();
      } else if (e.key === ' ') {
        e.preventDefault();
        activateHoverboard();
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

    const W = canvas.width;
    const H = canvas.height;
    const horizonY = H * 0.23;
    const groundY = H * 0.90;
    let rafId = 0;

    const project = (laneFloat: number, z: number) => {
      const t = 1 - z;
      const persp = Math.pow(Math.max(0, t), 1.55);
      const y = horizonY + (groundY - horizonY) * persp;
      const trackHalfW = 48 + persp * (W * 0.44);
      const laneOffset = (laneFloat - 1) * (trackHalfW * 0.62);
      return { x: W / 2 + laneOffset, y, scale: 0.22 + persp * 1.15, trackHalfW };
    };

    const handleCrash = (st: typeof stateRef.current, obj: WorldObj) => {
      if (st.hoverboardTimer > 0) {
        st.hoverboardTimer = 0;
        st.shakeTimer = 14;
        obj.collected = true;
        playExplosionSound();
        return false;
      }
      st.finished = true;
      st.shakeTimer = 18;
      playErrorSound();
      setResult('LOSS');
      onLoss();
      return true;
    };

    const loop = () => {
      const st = stateRef.current;
      if (!st.finished) {
        st.tick += 1;
        st.visualLane += (st.lane - st.visualLane) * 0.28;

        if (st.jumpY > 0 || st.jumpVel !== 0) {
          st.jumpY += st.jumpVel;
          st.jumpVel -= 0.92;
          if (st.jumpY <= 0) {
            st.jumpY = 0;
            st.jumpVel = 0;
          }
        }
        if (st.slideTimer > 0) st.slideTimer -= 1;
        if (st.hoverboardTimer > 0) st.hoverboardTimer -= 1;
        if (st.magnetTimer > 0) st.magnetTimer -= 1;
        if (st.shakeTimer > 0) st.shakeTimer -= 1;

        st.dist += st.speed * 138;
        st.speed = Math.min(isHard ? 0.022 : 0.0175, st.speed + 0.0000045);

        if (st.jumpY <= 2 && st.tick % 3 === 0) {
          const pp = project(st.visualLane, 0.05);
          st.dust.push({ x: pp.x + (Math.random() - 0.5) * 14, y: pp.y, vx: (Math.random() - 0.5) * 1.2, vy: -0.8, life: 1 });
        }

        st.spawnCooldown -= st.speed * 1.35;
        if (st.spawnCooldown <= 0) {
          st.spawnCooldown = isHard ? 0.27 + Math.random() * 0.16 : 0.36 + Math.random() * 0.18;
          const lane = Math.floor(Math.random() * 3);
          const roll = Math.random();
          if (roll < 0.08 && st.magnetTimer <= 0) {
            st.objects.push({ id: st.nextId++, lane, z: 1.0, kind: 'MAGNET' });
          } else if (roll < 0.36) {
            for (let k = 0; k < 4; k++) {
              st.objects.push({ id: st.nextId++, lane, z: 1.0 + k * 0.06, kind: 'COIN' });
            }
          } else if (roll < 0.64) {
            st.objects.push({
              id: st.nextId++,
              lane,
              z: 1.0,
              kind: 'TRAIN',
              moving: Math.random() < 0.45,
              color: TRAIN_COLORS[st.nextId % TRAIN_COLORS.length],
            });
            const safeLane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
            for (let k = 0; k < 3; k++) {
              st.objects.push({ id: st.nextId++, lane: safeLane, z: 1.0 + k * 0.06, kind: 'COIN' });
            }
          } else if (roll < 0.83) {
            st.objects.push({ id: st.nextId++, lane, z: 1.0, kind: 'HURDLE_LOW' });
          } else {
            st.objects.push({ id: st.nextId++, lane, z: 1.0, kind: 'GATE_HIGH' });
          }
        }

        for (const obj of st.objects) {
          obj.z -= obj.moving ? st.speed * 1.35 : st.speed;

          // Magnet pulls coins from any lane!
          if (st.magnetTimer > 0 && obj.kind === 'COIN' && !obj.collected && obj.z < 0.25 && obj.z > -0.02) {
            obj.lane += (st.visualLane - obj.lane) * 0.3;
          }

          if (!obj.collected && obj.z <= 0.11 && obj.z >= -0.02 && Math.abs(obj.lane - st.visualLane) < 0.45) {
            if (obj.kind === 'COIN') {
              obj.collected = true;
              st.coins += 1;
              playCoinCollectSound();
              const pp = project(obj.lane, 0.08);
              st.popups.push({ x: pp.x, y: pp.y - 60, text: '+1🪙', life: 1 });
            } else if (obj.kind === 'MAGNET') {
              obj.collected = true;
              st.magnetTimer = 420;
              playSuccessSound();
              const pp = project(obj.lane, 0.08);
              st.popups.push({ x: pp.x, y: pp.y - 70, text: '🧲 MAGNET!', life: 1.2 });
            } else if (obj.kind === 'HURDLE_LOW') {
              if (st.jumpY < 42 && handleCrash(st, obj)) break;
            } else if (obj.kind === 'GATE_HIGH') {
              if (st.slideTimer <= 0 && handleCrash(st, obj)) break;
            } else if (obj.kind === 'TRAIN') {
              if (handleCrash(st, obj)) break;
            }
          }
        }

        st.objects = st.objects.filter((o) => o.z > -0.14 && !o.collected);
        st.popups.forEach((p) => {
          p.y -= 1.4;
          p.life -= 0.035;
        });
        st.popups = st.popups.filter((p) => p.life > 0);
        st.dust.forEach((d) => {
          d.x += d.vx;
          d.y += d.vy;
          d.life -= 0.06;
        });
        st.dust = st.dust.filter((d) => d.life > 0);

        if (!st.finished && st.dist >= targetDist) {
          st.finished = true;
          playSuccessSound();
          try {
            confetti({ particleCount: 110, spread: 80, origin: { y: 0.65 } });
          } catch {}
          setResult('WIN');
          onWin(payout);
        }

        if (st.tick % 4 === 0) {
          setHud({
            dist: Math.floor(st.dist),
            coins: st.coins,
            hoverboards: st.hoverboards,
            boardActive: st.hoverboardTimer > 0,
            magnetActive: st.magnetTimer > 0,
          });
        }
      }

      ctx.save();
      if (st.shakeTimer > 0) {
        ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
      }

      // Sky & Theme Horizon
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
      if (isTemple && isSequel) {
        sky.addColorStop(0, '#042f2e');
        sky.addColorStop(1, '#10b981');
      } else if (isTemple) {
        sky.addColorStop(0, '#052e16');
        sky.addColorStop(1, '#ca8a04');
      } else if (isSequel) {
        sky.addColorStop(0, '#0f172a');
        sky.addColorStop(1, '#6d28d9');
      } else {
        sky.addColorStop(0, '#0284c7');
        sky.addColorStop(1, '#bae6fd');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, horizonY + 30);

      // Skyline
      ctx.fillStyle = isTemple ? '#14532d' : isSequel ? '#1e1b4b' : '#1e293b';
      for (let i = 0; i < 8; i++) {
        const bw = 46 + (i % 3) * 16;
        const bh = 38 + ((i * 23) % 60);
        ctx.fillRect(i * 58, horizonY - bh + 8, bw, bh);
      }

      // Ground & Corridor
      ctx.fillStyle = isTemple ? (isSequel ? '#064e3b' : '#365314') : isSequel ? '#1e1b4b' : '#334155';
      ctx.fillRect(0, horizonY, W, H - horizonY);

      const topW = 48;
      const botW = W * 0.46;
      ctx.fillStyle = isTemple ? '#78350F' : isSequel ? '#312e81' : '#475569';
      ctx.beginPath();
      ctx.moveTo(W / 2 - topW, horizonY);
      ctx.lineTo(W / 2 + topW, horizonY);
      ctx.lineTo(W / 2 + botW, groundY + 90);
      ctx.lineTo(W / 2 - botW, groundY + 90);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = isTemple ? (isSequel ? '#34D399' : '#D97706') : isSequel ? '#C084FC' : '#E2E8F0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(W / 2 - topW, horizonY);
      ctx.lineTo(W / 2 - botW, groundY + 90);
      ctx.moveTo(W / 2 + topW, horizonY);
      ctx.lineTo(W / 2 + botW, groundY + 90);
      ctx.stroke();

      ctx.strokeStyle = isTemple ? '#92400E' : '#94A3B8';
      ctx.lineWidth = 2;
      [-0.33, 0.33].forEach((f) => {
        ctx.beginPath();
        ctx.moveTo(W / 2 + topW * f, horizonY);
        ctx.lineTo(W / 2 + botW * f, groundY + 90);
        ctx.stroke();
      });

      const phaseOffset = (st.dist * 0.04) % 0.12;
      for (let z = 0.04 + phaseOffset; z < 1.0; z += 0.12) {
        const p = project(1, z);
        ctx.strokeStyle = isTemple ? 'rgba(254,243,199,0.22)' : 'rgba(226,232,240,0.3)';
        ctx.lineWidth = Math.max(1.5, 4 * p.scale);
        ctx.beginPath();
        ctx.moveTo(W / 2 - p.trackHalfW * 0.94, p.y);
        ctx.lineTo(W / 2 + p.trackHalfW * 0.94, p.y);
        ctx.stroke();
      }

      // World Objects
      const sorted = [...st.objects].sort((a, b) => b.z - a.z);
      for (const obj of sorted) {
        if (obj.z > 1.02) continue;
        const p = project(obj.lane, obj.z);
        const s = p.scale;

        if (obj.kind === 'COIN') {
          const spin = Math.abs(Math.cos(st.tick * 0.14 + obj.id));
          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#B45309';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y - 22 * s, Math.max(3, 15 * s * spin), 15 * s, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (obj.kind === 'MAGNET') {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(p.x, p.y - 28 * s, 18 * s, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `bold ${Math.max(11, Math.floor(18 * s))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('🧲', p.x, p.y - 22 * s);
        } else if (obj.kind === 'TRAIN') {
          const w = 72 * s;
          const h = 112 * s;
          ctx.fillStyle = isTemple ? '#57534E' : obj.color || '#DC2626';
          ctx.fillRect(p.x - w / 2, p.y - h, w, h);
          ctx.fillStyle = isTemple ? '#F59E0B' : '#FEF08A';
          ctx.fillRect(p.x - w * 0.36, p.y - h * 0.82, w * 0.72, h * 0.24);
          if (obj.moving) {
            ctx.fillStyle = '#FEF08A';
            ctx.beginPath();
            ctx.arc(p.x - w * 0.25, p.y - h * 0.22, 7 * s, 0, Math.PI * 2);
            ctx.arc(p.x + w * 0.25, p.y - h * 0.22, 7 * s, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(p.x - w / 2, p.y - h, w, h);
        } else if (obj.kind === 'HURDLE_LOW') {
          const w = 76 * s;
          const h = 34 * s;
          ctx.fillStyle = isTemple ? '#78350F' : '#F97316';
          ctx.fillRect(p.x - w / 2, p.y - h, w, h);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(p.x - w / 2, p.y - h * 0.68, w, h * 0.26);
        } else if (obj.kind === 'GATE_HIGH') {
          const w = 80 * s;
          ctx.fillStyle = '#991B1B';
          ctx.fillRect(p.x - w / 2, p.y - 98 * s, 10 * s, 98 * s);
          ctx.fillRect(p.x + w / 2 - 10 * s, p.y - 98 * s, 10 * s, 98 * s);
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(p.x - w / 2, p.y - 98 * s, w, 38 * s);
          ctx.fillStyle = '#FEF08A';
          ctx.font = `bold ${Math.max(9, Math.floor(12 * s))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('নিচু হোন', p.x, p.y - 74 * s);
        }
      }

      // Dust particles
      for (const d of st.dust) {
        ctx.globalAlpha = d.life * 0.6;
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Runner Character
      const playerProj = project(st.visualLane, 0.05);
      const px = playerProj.x;
      const py = playerProj.y - st.jumpY;
      const isSliding = st.slideTimer > 0;
      const tilt = (st.lane - st.visualLane) * 0.25;

      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(px, playerProj.y, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(tilt);

      if (st.hoverboardTimer > 0) {
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-24, -10, 48, 12, 6);
        ctx.fill();
        ctx.stroke();
      }

      if (isSliding) {
        ctx.fillStyle = '#36AB33';
        ctx.beginPath();
        ctx.arc(0, -20, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        const legSwing = st.hoverboardTimer > 0 ? 0 : Math.sin(st.tick * 0.35) * 11;
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-7, -28);
        ctx.lineTo(-9, -6 + legSwing);
        ctx.moveTo(7, -28);
        ctx.lineTo(9, -6 - legSwing);
        ctx.stroke();

        ctx.fillStyle = isTemple ? '#F59E0B' : '#36AB33';
        ctx.beginPath();
        ctx.roundRect(-16, -62, 32, 34, 9);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(0, -74, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(-13, -85, 26, 8);
      }
      ctx.restore();

      // Floating Coin Popups
      for (const pop of st.popups) {
        ctx.globalAlpha = Math.min(1, pop.life);
        ctx.fillStyle = '#FDE047';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isTemple, isSequel, isHard, targetDist, payout, onLoss, onWin]);

  const handleTouchStart = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleTouchEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.hypot(dx, dy) < 16) {
      doJump();
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
    else if (dy < 0) doJump();
    else doSlide();
  };

  return (
    <div className="w-full h-full bg-slate-950 relative flex items-center justify-center select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        width={450}
        height={760}
        onPointerDown={handleTouchStart}
        onPointerUp={handleTouchEnd}
        className="h-full w-auto max-w-full aspect-[450/760] block touch-none cursor-pointer shadow-2xl"
      />

      <div className="absolute top-3 inset-x-3 max-w-md mx-auto flex items-start justify-between z-20 pointer-events-none">
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto px-3 py-1.5 bg-slate-900/85 hover:bg-slate-800 text-white border border-white/25 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer shadow-lg"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>লবি</span>
        </button>

        <div className="flex flex-col items-end gap-1.5">
          <div className="bg-slate-900/90 border-2 border-amber-400/70 rounded-2xl px-3.5 py-1.5 text-white shadow-lg flex items-center gap-2.5">
            {hud.magnetActive && <Magnet className="w-4 h-4 text-rose-400 animate-pulse" />}
            <span className="text-amber-300 font-black text-sm tabular-nums">🪙 {hud.coins}</span>
            <span className="text-emerald-400 font-black text-sm tabular-nums">
              {String(hud.dist).padStart(4, '0')}m / {targetDist}m
            </span>
          </div>
          <div className="text-[10px] font-black bg-[#36AB33] text-white px-2.5 py-0.5 rounded-full shadow">
            {gameTitle} · ৳{payout}
          </div>
        </div>
      </div>

      {!result && (
        <div className="absolute bottom-4 inset-x-3 max-w-md mx-auto flex items-center justify-between gap-2 z-20">
          <button
            type="button"
            disabled={hud.hoverboards <= 0 || hud.boardActive}
            onClick={activateHoverboard}
            className={`px-3.5 py-2.5 rounded-2xl border-2 font-black text-xs flex items-center gap-1.5 shadow-xl cursor-pointer active:scale-95 ${
              hud.boardActive
                ? 'bg-sky-500 border-white text-white animate-pulse'
                : 'bg-slate-900/85 border-sky-400/70 text-sky-300 disabled:opacity-40'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>বোর্ড ×{hud.hoverboards}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => moveLane(-1)} className="w-11 h-11 rounded-2xl bg-slate-900/80 border border-white/25 text-white flex items-center justify-center cursor-pointer active:scale-90">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button type="button" onClick={doJump} className="w-11 h-11 rounded-2xl bg-[#36AB33]/90 border border-white/40 text-white flex items-center justify-center cursor-pointer active:scale-90">
              <ArrowUp className="w-5 h-5" />
            </button>
            <button type="button" onClick={doSlide} className="w-11 h-11 rounded-2xl bg-amber-500/90 border border-white/40 text-white flex items-center justify-center cursor-pointer active:scale-90">
              <ArrowDown className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => moveLane(1)} className="w-11 h-11 rounded-2xl bg-slate-900/80 border border-white/25 text-white flex items-center justify-center cursor-pointer active:scale-90">
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-5">
          <div className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl text-white">
            <div className="text-4xl">{result === 'WIN' ? '🛹🏆' : '🚂💥'}</div>
            <div className={`text-2xl font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN' ? `মিশন সম্পূর্ণ! +৳${payout}` : 'ধাক্কা লেগেছে!'}
            </div>
            <p className="text-sm font-bold text-slate-300">
              দূরত্ব: {hud.dist}m / {targetDist}m · কয়েন: {hud.coins}
            </p>
            <div className="flex gap-2 justify-center">
              <button type="button" onClick={onPlayAgain} className="px-5 py-3 bg-[#36AB33] text-white font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer">
                <RefreshCw className="w-4 h-4" />
                <span>নতুন দৌড়</span>
              </button>
              <button type="button" onClick={onClose} className="px-5 py-3 bg-slate-800 text-slate-200 font-bold rounded-xl text-xs cursor-pointer">
                লবিতে ফিরুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
