import React, { useState, useEffect, useRef, useMemo } from 'react';
import { RefreshCw, Trophy, LogOut, Crosshair } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playBounceSound,
  playCoinCollectSound,
} from '../../utils/audio';
import { pickBangladeshiOpponents } from '../../utils/players';
import { getRuntimeEffectiveWinRate } from '../../utils/winRate';

interface PoolStrikeGameProps {
  gameId: string;
  gameTitle: string;
  playerName?: string;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  points: number;
  isCue?: boolean;
  isStriped?: boolean;
  label?: string;
  pocketed: boolean;
}

export const PoolStrikeGame: React.FC<PoolStrikeGameProps> = ({
  gameId,
  gameTitle,
  playerName = 'আপনি',
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isCarrom = gameId === 'carrom_pool';
  const isHard = roundNumber >= 3;
  const opponent = useMemo(() => pickBangladeshiOpponents(1)[0], [roundNumber]);

  const W = isCarrom ? 440 : 560;
  const H = isCarrom ? 440 : 320;
  const RAIL = isCarrom ? 28 : 24;
  const POCKET_R = isCarrom ? 21 : 19;

  const pockets = useMemo(
    () =>
      isCarrom
        ? [
            { x: RAIL + 15, y: RAIL + 15 },
            { x: W - RAIL - 15, y: RAIL + 15 },
            { x: RAIL + 15, y: H - RAIL - 15 },
            { x: W - RAIL - 15, y: H - RAIL - 15 },
          ]
        : [
            { x: RAIL + 11, y: RAIL + 11 },
            { x: W / 2, y: RAIL + 6 },
            { x: W - RAIL - 11, y: RAIL + 11 },
            { x: RAIL + 11, y: H - RAIL - 11 },
            { x: W / 2, y: H - RAIL - 6 },
            { x: W - RAIL - 11, y: H - RAIL - 11 },
          ],
    [isCarrom, W, H, RAIL]
  );

  const createInitialBalls = (): Ball[] => {
    if (isCarrom) {
      const cx = W / 2;
      const cy = H / 2;
      const pucks: Ball[] = [
        { id: 0, x: cx, y: H - RAIL - 46, vx: 0, vy: 0, r: 13.5, color: '#FACC15', points: 0, isCue: true, pocketed: false },
        { id: 99, x: cx, y: cy, vx: 0, vy: 0, r: 11, color: '#DC2626', points: 3, label: 'Q', pocketed: false },
      ];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        pucks.push({
          id: i + 1,
          x: cx + Math.cos(a) * 24,
          y: cy + Math.sin(a) * 24,
          vx: 0,
          vy: 0,
          r: 10.5,
          color: i % 2 === 0 ? '#FEF3C7' : '#1E293B',
          points: 1,
          pocketed: false,
        });
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        pucks.push({
          id: i + 10,
          x: cx + Math.cos(a) * 44,
          y: cy + Math.sin(a) * 44,
          vx: 0,
          vy: 0,
          r: 10.5,
          color: i % 2 === 0 ? '#1E293B' : '#FEF3C7',
          points: 1,
          pocketed: false,
        });
      }
      return pucks;
    } else {
      const cue: Ball = { id: 0, x: 145, y: H / 2, vx: 0, vy: 0, r: 10.5, color: '#FFFFFF', points: 0, isCue: true, pocketed: false };
      const colors = ['#EAB308', '#2563EB', '#DC2626', '#7C3AED', '#F97316', '#16A34A', '#991B1B', '#0F172A', '#EAB308', '#3B82F6', '#DC2626', '#7C3AED', '#F97316', '#16A34A', '#991B1B'];
      const rack: Ball[] = [cue];
      let id = 1;
      const startX = 378;
      const startY = H / 2;
      for (let col = 0; col < 4; col++) {
        for (let row = 0; row <= col; row++) {
          const x = startX + col * 19.5;
          const y = startY - (col * 21) / 2 + row * 21;
          const isEight = col === 2 && row === 1;
          rack.push({
            id,
            x,
            y,
            vx: 0,
            vy: 0,
            r: 10,
            color: isEight ? '#0F172A' : colors[(id - 1) % colors.length],
            points: isEight ? 3 : 1,
            isStriped: !isEight && id >= 9,
            label: isEight ? '8' : `${id}`,
            pocketed: false,
          });
          id++;
        }
      }
      return rack;
    }
  };

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<Ball[]>(createInitialBalls());
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragCurrRef = useRef<{ x: number; y: number } | null>(null);
  const aimAngleRef = useRef<number>(0);

  const [turn, setTurn] = useState<'USER' | 'OPP'>('USER');
  const [isMoving, setIsMoving] = useState<boolean>(false);
  const [userScore, setUserScore] = useState<number>(0);
  const [oppScore, setOppScore] = useState<number>(0);
  const [turnsLeft, setTurnsLeft] = useState<number>(7);
  const [sliderX, setSliderX] = useState<number>(W / 2);
  const [powerGauge, setPowerGauge] = useState<number>(0);
  const [gameOver, setGameOver] = useState<'WIN' | 'LOSS' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>(
    isCarrom
      ? 'স্লাইডারে স্ট্রাইকার বসিয়ে টেনে ধরে শট ছাড়ুন!'
      : 'বোর্ডে আঙুল/মাউস ঘুরিয়ে নিশানা ঠিক করে নিচের পাওয়ার টানুন!'
  );

  const payout = Math.round(entryFee * multiplier);
  const powerGaugeRef = useRef<number>(0);
  powerGaugeRef.current = powerGauge;

  useEffect(() => {
    let rafId = 0;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    let wasMoving = false;
    let scoredThisShot = 0;
    let cueScratched = false;

    const rayCastFirstHit = (cx: number, cy: number, ang: number, cueR: number, balls: Ball[]) => {
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let bestT = 260;
      let hitBall: Ball | null = null;

      // Wall bounds
      if (dx > 0) bestT = Math.min(bestT, (W - RAIL - cueR - cx) / dx);
      if (dx < 0) bestT = Math.min(bestT, (RAIL + cueR - cx) / dx);
      if (dy > 0) bestT = Math.min(bestT, (H - RAIL - cueR - cy) / dy);
      if (dy < 0) bestT = Math.min(bestT, (RAIL + cueR - cy) / dy);

      for (const b of balls) {
        if (b.isCue || b.pocketed) continue;
        const fx = cx - b.x;
        const fy = cy - b.y;
        const sumR = cueR + b.r;
        const proj = -(fx * dx + fy * dy);
        if (proj <= 0) continue;
        const closestSq = fx * fx + fy * fy - proj * proj;
        if (closestSq > sumR * sumR) continue;
        const thc = Math.sqrt(sumR * sumR - closestSq);
        const t = proj - thc;
        if (t > 0 && t < bestT) {
          bestT = t;
          hitBall = b;
        }
      }
      return { x: cx + dx * bestT, y: cy + dy * bestT, hitBall };
    };

    const stepPhysics = () => {
      const balls = ballsRef.current;
      let movingNow = false;

      for (const b of balls) {
        if (b.pocketed) continue;
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.978;
        b.vy *= 0.978;
        if (Math.hypot(b.vx, b.vy) < 0.08) {
          b.vx = 0;
          b.vy = 0;
        } else {
          movingNow = true;
        }

        if (b.x - b.r < RAIL) { b.x = RAIL + b.r; b.vx = Math.abs(b.vx) * 0.86; playBounceSound(0.4); }
        if (b.x + b.r > W - RAIL) { b.x = W - RAIL - b.r; b.vx = -Math.abs(b.vx) * 0.86; playBounceSound(0.4); }
        if (b.y - b.r < RAIL) { b.y = RAIL + b.r; b.vy = Math.abs(b.vy) * 0.86; playBounceSound(0.4); }
        if (b.y + b.r > H - RAIL) { b.y = H - RAIL - b.r; b.vy = -Math.abs(b.vy) * 0.86; playBounceSound(0.4); }

        for (const p of pockets) {
          if (Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R - 2) {
            b.pocketed = true;
            b.vx = 0;
            b.vy = 0;
            if (b.isCue) {
              cueScratched = true;
              playErrorSound();
            } else {
              scoredThisShot += b.points;
              playCoinCollectSound();
            }
            break;
          }
        }
      }

      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i];
          const b = balls[j];
          if (a.pocketed || b.pocketed) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = a.r + b.r;
          if (dist > 0 && dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) / 2;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const dvx = a.vx - b.vx;
            const dvy = a.vy - b.vy;
            const dot = dvx * nx + dvy * ny;
            if (dot > 0) {
              if (dot > 0.6) playBounceSound(Math.min(1, dot / 10));
              const impulse = dot * 0.94;
              a.vx -= impulse * nx;
              a.vy -= impulse * ny;
              b.vx += impulse * nx;
              b.vy += impulse * ny;
            }
          }
        }
      }

      if (wasMoving && !movingNow) {
        setIsMoving(false);
        const cue = balls.find((b) => b.isCue);
        if (cue) {
          cue.pocketed = false;
          if (isCarrom) {
            cue.x = sliderX;
            cue.y = H - RAIL - 46;
          } else if (cueScratched) {
            cue.x = 145;
            cue.y = H / 2;
          }
        }
        onShotSettledRef.current(scoredThisShot, cueScratched);
        scoredThisShot = 0;
        cueScratched = false;
      }
      wasMoving = movingNow;

      ctx.clearRect(0, 0, W, H);

      if (isCarrom) {
        const wood = ctx.createLinearGradient(0, 0, W, H);
        wood.addColorStop(0, '#5C2208');
        wood.addColorStop(0.5, '#3E1605');
        wood.addColorStop(1, '#5C2208');
        ctx.fillStyle = wood;
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = '#FDF4DC';
        ctx.fillRect(RAIL, RAIL, W - RAIL * 2, H - RAIL * 2);

        ctx.strokeStyle = '#B91C1C';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#92400E';
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 14, 0, Math.PI * 2);
        ctx.fill();

        const margin = RAIL + 46;
        const drawBase = (x1: number, y1: number, x2: number, y2: number) => {
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          [
            [x1, y1],
            [x2, y2],
          ].forEach(([rx, ry]) => {
            ctx.fillStyle = '#DC2626';
            ctx.beginPath();
            ctx.arc(rx, ry, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#78350F';
            ctx.stroke();
          });
        };
        drawBase(RAIL + 56, H - margin, W - RAIL - 56, H - margin);
        drawBase(RAIL + 56, margin, W - RAIL - 56, margin);
      } else {
        ctx.fillStyle = '#451A03';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 2, W - 4, H - 4);

        ctx.fillStyle = '#FEF3C7';
        for (let i = 1; i <= 5; i++) {
          const dx = RAIL + (i * (W - RAIL * 2)) / 6;
          ctx.beginPath();
          ctx.arc(dx, RAIL / 2, 2.5, 0, Math.PI * 2);
          ctx.arc(dx, H - RAIL / 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        const felt = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, W * 0.65);
        felt.addColorStop(0, '#16A34A');
        felt.addColorStop(1, '#14532D');
        ctx.fillStyle = felt;
        ctx.fillRect(RAIL, RAIL, W - RAIL * 2, H - RAIL * 2);
        ctx.strokeStyle = '#052E16';
        ctx.lineWidth = 3;
        ctx.strokeRect(RAIL, RAIL, W - RAIL * 2, H - RAIL * 2);

        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(145, RAIL);
        ctx.lineTo(145, H - RAIL);
        ctx.stroke();
      }

      for (const p of pockets) {
        ctx.fillStyle = '#09090B';
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Authentic Pro Ghost-Ball + Deflection Vector Aim Guide!
      const cue = balls.find((b) => b.isCue && !b.pocketed);
      if (cue && !movingNow && turn === 'USER' && !gameOver) {
        let angle = aimAngleRef.current;
        let pullDist = powerGaugeRef.current * 1.1;

        if (dragStartRef.current && dragCurrRef.current) {
          const dx = isCarrom
            ? dragStartRef.current.x - dragCurrRef.current.x
            : dragCurrRef.current.x - cue.x;
          const dy = isCarrom
            ? dragStartRef.current.y - dragCurrRef.current.y
            : dragCurrRef.current.y - cue.y;
          const d = Math.hypot(dx, dy);
          if (d > 6) {
            angle = Math.atan2(dy, dx);
            aimAngleRef.current = angle;
            if (isCarrom) pullDist = Math.min(115, d);
          }
        }

        const ray = rayCastFirstHit(cue.x, cue.y, angle, cue.r, balls);

        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = isCarrom ? 'rgba(220,38,38,0.85)' : 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cue.x, cue.y);
        ctx.lineTo(ray.x, ray.y);
        ctx.stroke();
        ctx.restore();

        // Ghost Impact Circle + Deflection Path on Object Ball
        ctx.strokeStyle = isCarrom ? 'rgba(220,38,38,0.65)' : 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ray.x, ray.y, cue.r, 0, Math.PI * 2);
        ctx.stroke();

        if (ray.hitBall) {
          const impactA = Math.atan2(ray.hitBall.y - ray.y, ray.hitBall.x - ray.x);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(ray.hitBall.x, ray.hitBall.y);
          ctx.lineTo(ray.hitBall.x + Math.cos(impactA) * 75, ray.hitBall.y + Math.sin(impactA) * 75);
          ctx.stroke();
        }

        if (isCarrom && pullDist > 8) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cue.x, cue.y, 18 + pullDist * 0.45, 0, Math.PI * 2);
          ctx.stroke();
        } else if (!isCarrom) {
          const pullback = 16 + pullDist * 0.55;
          ctx.save();
          ctx.translate(cue.x, cue.y);
          ctx.rotate(angle);
          ctx.strokeStyle = '#FDE68A';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-pullback, 0);
          ctx.lineTo(-pullback - 85, 0);
          ctx.stroke();
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.moveTo(-pullback - 85, 0);
          ctx.lineTo(-pullback - 145, 0);
          ctx.stroke();
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(-pullback - 2, -2.5, 4, 5);
          ctx.restore();
        }
      }

      // Draw Balls with Stripes & Gloss
      for (const b of balls) {
        if (b.pocketed) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.arc(b.x + 2, b.y + 3, b.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = b.isStriped ? '#F8FAFC' : b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();

        if (b.isStriped) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x - b.r, b.y - b.r * 0.52, b.r * 2, b.r * 1.04);
          ctx.restore();
        }

        ctx.strokeStyle = b.isCue ? '#64748B' : 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.28, 0, Math.PI * 2);
        ctx.fill();

        if (b.label) {
          if (!isCarrom) {
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(b.x, b.y, 4.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0F172A';
          } else {
            ctx.fillStyle = '#FFFFFF';
          }
          ctx.font = 'bold 7.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.label, b.x, b.y + 0.5);
        }
      }

      rafId = requestAnimationFrame(stepPhysics);
    };

    rafId = requestAnimationFrame(stepPhysics);
    return () => cancelAnimationFrame(rafId);
  }, [isCarrom, W, H, RAIL, POCKET_R, pockets, sliderX, turn, gameOver]);

  const onShotSettledRef = useRef<(scored: number, scratched: boolean) => void>(() => {});
  onShotSettledRef.current = (scored: number, scratched: boolean) => {
    const remainingTargets = ballsRef.current.filter((b) => !b.isCue && !b.pocketed).length;
    const nextUser = turn === 'USER' ? userScore + scored : userScore;
    const nextOpp = turn === 'OPP' ? oppScore + scored : oppScore;

    if (turn === 'USER') setUserScore(nextUser);
    else setOppScore(nextOpp);

    const nextTurnsLeft = turn === 'OPP' ? turnsLeft - 1 : turnsLeft;
    if (turn === 'OPP') setTurnsLeft(nextTurnsLeft);

    if (remainingTargets === 0 || nextTurnsLeft <= 0) {
      const won = nextUser >= nextOpp;
      setGameOver(won ? 'WIN' : 'LOSS');
      if (won) {
        playSuccessSound();
        try {
          confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
        } catch {}
        onWin(payout);
      } else {
        playErrorSound();
        onLoss();
      }
      return;
    }

    if (turn === 'USER') {
      if (scored > 0 && !scratched) {
        setStatusMsg(`🔥 দুর্দান্ত পট (+${scored})! আবার আপনার চাল!`);
      } else {
        setTurn('OPP');
        setStatusMsg(`${opponent.name} শট নিচ্ছে...`);
      }
    } else {
      if (scored > 0 && !scratched) {
        setStatusMsg(`${opponent.name} পট করেছে (+${scored})! আবার তার চাল`);
      } else {
        setTurn('USER');
        setStatusMsg(isCarrom ? 'আপনার পালা! স্ট্রাইকার টেনে শট মারুন' : 'আপনার পালা! বোর্ডে নিশানা করে শট নিন');
      }
    }
  };

  useEffect(() => {
    if (turn !== 'OPP' || isMoving || gameOver) return;

    const thinkMs = 700 + Math.random() * 1150 + (Math.random() < 0.18 ? 450 : 0);
    const adminRate = getRuntimeEffectiveWinRate();
    const timer = window.setTimeout(() => {
      const cue = ballsRef.current.find((b) => b.isCue);
      const targets = ballsRef.current.filter((b) => !b.isCue && !b.pocketed);
      if (!cue || targets.length === 0) return;

      if (isCarrom) {
        cue.x = RAIL + 65 + Math.random() * (W - RAIL * 2 - 130);
        cue.y = RAIL + 46;
      }

      const target = targets[Math.floor(Math.random() * targets.length)];
      const baseJitter =
        adminRate !== null
          ? 0.04 + (adminRate / 100) * 0.36
          : isHard
            ? 0.09
            : 0.24;
      const aimJitter = (Math.random() - 0.5) * baseJitter;
      const angle = Math.atan2(target.y - cue.y, target.x - cue.x) + aimJitter;
      const power =
        adminRate !== null
          ? 14.2 - (adminRate / 100) * 4.2
          : isHard
            ? 14.0
            : 10.5;
      cue.vx = Math.cos(angle) * power;
      cue.vy = Math.sin(angle) * power;
      playClickSound();
      setIsMoving(true);
      setStatusMsg(`${opponent.name} শট নিয়েছে!`);
    }, thinkMs);

    return () => window.clearTimeout(timer);
  }, [turn, isMoving, gameOver, oppScore, isCarrom, isHard, W, RAIL, opponent.name]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const firePoolShotWithPower = (pct: number) => {
    if (turn !== 'USER' || isMoving || gameOver || pct < 8) return;
    const cue = ballsRef.current.find((b) => b.isCue);
    if (!cue) return;
    const power = (pct / 100) * 16.5;
    cue.vx = Math.cos(aimAngleRef.current) * power;
    cue.vy = Math.sin(aimAngleRef.current) * power;
    playClickSound();
    setPowerGauge(0);
    setIsMoving(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (turn !== 'USER' || isMoving || gameOver) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    dragStartRef.current = pt;
    dragCurrRef.current = pt;
    if (!isCarrom) {
      const cue = ballsRef.current.find((b) => b.isCue);
      if (cue) aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const pt = getCanvasPoint(e);
    dragCurrRef.current = pt;
    if (!isCarrom) {
      const cue = ballsRef.current.find((b) => b.isCue);
      if (cue) aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
    }
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current || !dragCurrRef.current) return;
    if (isCarrom) {
      const dx = dragStartRef.current.x - dragCurrRef.current.x;
      const dy = dragStartRef.current.y - dragCurrRef.current.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) {
        const cue = ballsRef.current.find((b) => b.isCue);
        if (cue) {
          const power = Math.min(16.5, dist * 0.16);
          const angle = Math.atan2(dy, dx);
          cue.vx = Math.cos(angle) * power;
          cue.vy = Math.sin(angle) * power;
          playClickSound();
          setIsMoving(true);
        }
      }
    }
    dragStartRef.current = null;
    dragCurrRef.current = null;
  };

  return (
    <div className="w-full h-full bg-gradient-to-b from-[#0b1220] via-[#111c33] to-[#070b14] text-white flex flex-col justify-between p-2.5 sm:p-4 select-none overflow-hidden">
      <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>লবি</span>
        </button>

        <div className="flex-1 flex items-center justify-center gap-2 sm:gap-4 bg-slate-900/90 border border-amber-400/40 rounded-2xl px-3 py-1.5 shadow-lg">
          <div className={`flex items-center gap-2 min-w-0 ${turn === 'USER' ? 'text-emerald-400' : 'text-slate-300'}`}>
            <div className="w-7 h-7 rounded-lg bg-[#36AB33] flex items-center justify-center font-black text-xs text-white shrink-0">
              {playerName.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-black truncate">{playerName}</div>
              <div className="text-xs font-black tabular-nums">{userScore} পয়েন্ট</div>
            </div>
          </div>

          <div className="text-center px-2 border-x border-white/10 shrink-0">
            <div className="text-[10px] font-black text-amber-400">৳{payout}</div>
            <div className="text-[9px] text-slate-400 font-bold">রাউন্ড {turnsLeft}</div>
          </div>

          <div className={`flex items-center gap-2 min-w-0 ${turn === 'OPP' ? 'text-amber-400' : 'text-slate-300'}`}>
            <div className="min-w-0 text-right">
              <div className="text-[11px] font-black truncate">{opponent.name}</div>
              <div className="text-xs font-black tabular-nums">{oppScore} পয়েন্ট</div>
            </div>
            <div className="w-7 h-7 rounded-lg bg-amber-600 flex items-center justify-center font-black text-xs text-white shrink-0">
              {opponent.name.slice(0, 1)}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-xl w-full mx-auto text-center text-[11px] sm:text-xs font-bold text-amber-200 bg-white/5 border border-white/10 rounded-full py-1 px-4 mt-1.5">
        {gameTitle} · {statusMsg}
      </div>

      <div className="flex-1 flex flex-col items-center justify-center gap-3 min-h-0 py-2">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full ${
            isCarrom ? 'max-w-[min(86vw,440px)] sm:max-w-[min(60vh,440px)]' : 'max-w-[min(94vw,660px)] sm:max-w-[min(90vh,660px)]'
          } h-auto rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.75)] border-2 border-amber-800/70 touch-none cursor-crosshair`}
        />
      </div>

      <div className="max-w-md w-full mx-auto bg-slate-900/90 border border-white/15 rounded-2xl p-3 shadow-xl">
        {isCarrom ? (
          <div className="flex items-center gap-3">
            <span className="text-xs font-black text-amber-300 whitespace-nowrap">স্ট্রাইকার স্লাইডার:</span>
            <input
              type="range"
              min={RAIL + 56}
              max={W - RAIL - 56}
              disabled={turn !== 'USER' || isMoving || !!gameOver}
              value={sliderX}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSliderX(v);
                const cue = ballsRef.current.find((b) => b.isCue);
                if (cue) {
                  cue.x = v;
                  cue.y = H - RAIL - 46;
                }
              }}
              className="w-full accent-amber-400 cursor-pointer h-3"
            />
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-black text-emerald-400 whitespace-nowrap">
              <Crosshair className="w-4 h-4" />
              <span>পাওয়ার টেনে ছাড়ুন:</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              disabled={turn !== 'USER' || isMoving || !!gameOver}
              value={powerGauge}
              onChange={(e) => setPowerGauge(Number(e.target.value))}
              onPointerUp={() => firePoolShotWithPower(powerGauge)}
              onMouseUp={() => firePoolShotWithPower(powerGauge)}
              onTouchEnd={() => firePoolShotWithPower(powerGauge)}
              className="flex-1 accent-[#36AB33] cursor-pointer h-3"
            />
            <button
              type="button"
              disabled={turn !== 'USER' || isMoving || !!gameOver}
              onClick={() => firePoolShotWithPower(Math.max(45, powerGauge || 75))}
              className="px-4 py-2 bg-[#36AB33] hover:bg-[#2b8f29] disabled:opacity-40 text-white font-black rounded-xl text-xs cursor-pointer active:scale-95 shrink-0"
            >
              শট!
            </button>
          </div>
        )}
      </div>

      {gameOver && (
        <div className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-5">
          <div className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <Trophy className={`w-12 h-12 mx-auto ${gameOver === 'WIN' ? 'text-amber-400 animate-bounce' : 'text-slate-400'}`} />
            <div className={`text-2xl font-black ${gameOver === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {gameOver === 'WIN'
                ? `দারুণ জয়! (+৳${payout})`
                : `${opponent.name} জিতেছে (${oppScore}-${userScore})`}
            </div>
            <p className="text-xs font-bold text-slate-300">
              স্কোর: {playerName} ({userScore}) vs {opponent.name} ({oppScore})
            </p>
            <div className="flex gap-2 justify-center">
              <button type="button" onClick={onPlayAgain} className="px-5 py-3 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer">
                <RefreshCw className="w-4 h-4" />
                <span>নতুন ম্যাচ</span>
              </button>
              <button type="button" onClick={onClose} className="px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer">
                লবিতে ফিরুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
