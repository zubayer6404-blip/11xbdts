import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RefreshCw, ArrowLeftRight, Flame, Sparkles, Star } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playMatchPopSound,
  playBounceSound,
  playExplosionSound,
  playCoinCollectSound,
} from '../../utils/audio';

interface BubbleShooterGameProps {
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

interface BubblePalette {
  base: string;
  hi: string;
  lo: string;
  rim: string;
}

const BUBBLE_PALETTES: BubblePalette[] = [
  { base: '#EF4444', hi: '#FCA5A5', lo: '#991B1B', rim: '#FEE2E2' }, // Ruby Red
  { base: '#3B82F6', hi: '#93C5FD', lo: '#1E3A8A', rim: '#DBEAFE' }, // Cobalt Blue
  { base: '#22C55E', hi: '#86EFAC', lo: '#14532D', rim: '#DCFCE7' }, // Emerald Green
  { base: '#FACC15', hi: '#FEF08A', lo: '#A16207', rim: '#FEF9C3' }, // Sunburst Yellow
  { base: '#A855F7', hi: '#D8B4FE', lo: '#581C87', rim: '#F3E8FF' }, // Royal Purple
  { base: '#06B6D4', hi: '#67E8F9', lo: '#155E75', rim: '#CFFAFE' }, // Cyan Gem
];

const SPECIAL_FIREBALL = 99;
const SPECIAL_RAINBOW = 98;

const W = 420;
const H = 515;
const WALL_L = 10;
const WALL_R = 410;
const CEIL_Y = 12;
const R = 20;
const ROW_H = R * Math.sqrt(3); // ~34.64
const COLS = 10;
const ROWS = 12;
const DANGER_Y = 398;
const SHOOTER_X = W / 2;
const SHOOTER_Y = H - 38;
const POT_VALUES = [50, 100, 250, 100, 50];

interface FallingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  rot: number;
  vRot: number;
  scored: boolean;
}

interface PopParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  alpha: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
}

export const BubbleShooterGame: React.FC<BubbleShooterGameProps> = ({
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const targetScore = isHard ? 950 : 650;
  const initialMoves = isHard ? 24 : 28;
  const colorCount = isHard ? 6 : 5;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const payout = Math.round(entryFee * multiplier);

  const [hud, setHud] = useState({
    score: 0,
    movesLeft: initialMoves,
    fouls: 5,
    streakCharge: 0,
    stars: 0,
  });
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);

  const simRef = useRef({
    grid: [] as (number | null)[][],
    parityShift: 0,
    aimAngle: -Math.PI / 2,
    curColor: 0,
    nextColor: 1,
    projectile: null as { x: number; y: number; vx: number; vy: number; color: number } | null,
    falling: [] as FallingBubble[],
    particles: [] as PopParticle[],
    rings: [] as { x: number; y: number; r: number; color: string; alpha: number }[],
    floatTexts: [] as FloatingText[],
    potFlash: [0, 0, 0, 0, 0],
    score: 0,
    movesLeft: initialMoves,
    fouls: 5,
    streakCharge: 0, // fills 0..5 -> awards Fireball/Rainbow
    comboCount: 0,
    finished: false,
    ceilingDropAnim: 0,
  });

  const isRowShifted = (r: number, parityShift: number) => (r + parityShift) % 2 === 1;
  const getColsForRow = (r: number, parityShift: number) => (isRowShifted(r, parityShift) ? COLS - 1 : COLS);

  const getCellCenter = (r: number, c: number, parityShift: number) => {
    const shifted = isRowShifted(r, parityShift);
    return {
      x: WALL_L + R + c * (R * 2) + (shifted ? R : 0),
      y: CEIL_Y + R + r * ROW_H,
    };
  };

  const getRemainingColors = (grid: (number | null)[][], parityShift: number): number[] => {
    const present = new Set<number>();
    for (let r = 0; r < ROWS; r++) {
      const maxC = getColsForRow(r, parityShift);
      for (let c = 0; c < maxC; c++) {
        const val = grid[r]?.[c];
        if (val !== null && val !== undefined && val < BUBBLE_PALETTES.length) {
          present.add(val);
        }
      }
    }
    return present.size > 0 ? Array.from(present) : [0, 1, 2];
  };

  const pickBoardColor = (grid: (number | null)[][], parityShift: number): number => {
    const avail = getRemainingColors(grid, parityShift);
    return avail[Math.floor(Math.random() * avail.length)];
  };

  // Initialize Classic Clustered Bubble Board
  useEffect(() => {
    const g: (number | null)[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    const initRows = isHard ? 6 : 5;
    for (let r = 0; r < initRows; r++) {
      const maxC = getColsForRow(r, 0);
      for (let c = 0; c < maxC; c++) {
        // Organic clusters like Blackout Lab levels (repeat neighbor color 45% of time)
        if (c > 0 && Math.random() < 0.45 && g[r][c - 1] !== null) {
          g[r][c] = g[r][c - 1];
        } else if (r > 0 && Math.random() < 0.35 && g[r - 1][c] !== null) {
          g[r][c] = g[r - 1][c];
        } else {
          g[r][c] = Math.floor(Math.random() * colorCount);
        }
      }
    }
    const s = simRef.current;
    s.grid = g;
    s.parityShift = 0;
    s.curColor = pickBoardColor(g, 0);
    s.nextColor = pickBoardColor(g, 0);
    s.movesLeft = initialMoves;
    s.fouls = 5;
    s.score = 0;
    s.streakCharge = 0;
    s.comboCount = 0;
    s.finished = false;
  }, [colorCount, initialMoves, isHard]);

  const swapBubbles = useCallback(() => {
    const s = simRef.current;
    if (s.projectile || s.finished) return;
    const tmp = s.curColor;
    s.curColor = s.nextColor;
    s.nextColor = tmp;
    playClickSound();
  }, []);

  const triggerFireballBooster = () => {
    const s = simRef.current;
    if (s.projectile || s.finished || s.streakCharge < 5) return;
    s.streakCharge = 0;
    s.curColor = SPECIAL_FIREBALL;
    setHud((prev) => ({ ...prev, streakCharge: 0 }));
    playExplosionSound();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    let rafId = 0;

    const getNeighbors = (r: number, c: number, parityShift: number): [number, number][] => {
      const shifted = isRowShifted(r, parityShift);
      const dirs = shifted
        ? [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]]
        : [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]];
      const out: [number, number][] = [];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < getColsForRow(nr, parityShift)) {
          out.push([nr, nc]);
        }
      }
      return out;
    };

    const findConnectedSame = (
      grid: (number | null)[][],
      sr: number,
      sc: number,
      col: number,
      parityShift: number
    ) => {
      const visited = new Set<string>();
      const queue: [number, number][] = [[sr, sc]];
      const cluster: [number, number][] = [];
      while (queue.length > 0) {
        const [r, c] = queue.shift()!;
        const key = `${r},${c}`;
        if (visited.has(key)) continue;
        visited.add(key);
        if (grid[r]?.[c] !== col) continue;
        cluster.push([r, c]);
        for (const [nr, nc] of getNeighbors(r, c, parityShift)) {
          if (!visited.has(`${nr},${nc}`)) queue.push([nr, nc]);
        }
      }
      return cluster;
    };

    const dropFloating = (grid: (number | null)[][], parityShift: number) => {
      const s = simRef.current;
      const anchored = new Set<string>();
      const queue: [number, number][] = [];
      for (let c = 0; c < getColsForRow(0, parityShift); c++) {
        if (grid[0][c] !== null) queue.push([0, c]);
      }
      while (queue.length > 0) {
        const [r, c] = queue.shift()!;
        const key = `${r},${c}`;
        if (anchored.has(key)) continue;
        anchored.add(key);
        for (const [nr, nc] of getNeighbors(r, c, parityShift)) {
          if (grid[nr]?.[nc] !== null && !anchored.has(`${nr},${nc}`)) {
            queue.push([nr, nc]);
          }
        }
      }

      let dropped = 0;
      for (let r = 0; r < ROWS; r++) {
        const maxC = getColsForRow(r, parityShift);
        for (let c = 0; c < maxC; c++) {
          const colIdx = grid[r][c];
          if (colIdx !== null && colIdx !== undefined && !anchored.has(`${r},${c}`)) {
            const pt = getCellCenter(r, c, parityShift);
            s.falling.push({
              x: pt.x,
              y: pt.y,
              vx: (Math.random() - 0.5) * 3.2,
              vy: -1.5 - Math.random() * 1.5,
              color: colIdx,
              rot: 0,
              vRot: (Math.random() - 0.5) * 0.14,
              scored: false,
            });
            grid[r][c] = null;
            dropped++;
          }
        }
      }
      return dropped;
    };

    const spawnPopFX = (x: number, y: number, colorHex: string) => {
      const s = simRef.current;
      s.rings.push({ x, y, r: R * 0.7, color: colorHex, alpha: 1 });
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
        const spd = 2.2 + Math.random() * 2.5;
        s.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 3 + Math.random() * 2.5,
          color: colorHex,
          alpha: 1,
        });
      }
    };

    const pushCeilingRowDown = () => {
      const s = simRef.current;
      s.parityShift = (s.parityShift + 1) % 2;
      const newTopLen = getColsForRow(0, s.parityShift);
      const newRow: (number | null)[] = Array(COLS).fill(null);
      const avail = getRemainingColors(s.grid, (s.parityShift + 1) % 2);
      for (let c = 0; c < newTopLen; c++) {
        newRow[c] = avail[Math.floor(Math.random() * avail.length)];
      }
      s.grid.pop();
      s.grid.unshift(newRow);
      s.ceilingDropAnim = 1;
      playBounceSound(0.75);
      s.floatTexts.push({
        x: W / 2,
        y: 90,
        text: '⬇ নতুন সারি নিচে নামল!',
        color: '#FCA5A5',
        alpha: 1,
      });
    };

    const hasDangerLineBreach = () => {
      const s = simRef.current;
      for (let r = 0; r < ROWS; r++) {
        const maxC = getColsForRow(r, s.parityShift);
        for (let c = 0; c < maxC; c++) {
          if (s.grid[r][c] !== null) {
            const pt = getCellCenter(r, c, s.parityShift);
            if (pt.y + R >= DANGER_Y) return true;
          }
        }
      }
      return false;
    };

    const isBoardCleared = () => {
      const s = simRef.current;
      for (let r = 0; r < ROWS; r++) {
        const maxC = getColsForRow(r, s.parityShift);
        for (let c = 0; c < maxC; c++) {
          if (s.grid[r][c] !== null) return false;
        }
      }
      return true;
    };

    // Trace exact raycast path with wall bounces up to first bubble or ceiling!
    const traceAimRay = (startX: number, startY: number, angle: number) => {
      const s = simRef.current;
      const pts: { x: number; y: number }[] = [{ x: startX, y: startY }];
      let rx = startX;
      let ry = startY;
      let dx = Math.cos(angle) * 6;
      let dy = Math.sin(angle) * 6;

      for (let step = 0; step < 150; step++) {
        rx += dx;
        ry += dy;
        if (rx - R < WALL_L) {
          rx = WALL_L + R;
          dx = Math.abs(dx);
          pts.push({ x: rx, y: ry });
        } else if (rx + R > WALL_R) {
          rx = WALL_R - R;
          dx = -Math.abs(dx);
          pts.push({ x: rx, y: ry });
        }
        if (ry - R <= CEIL_Y) {
          pts.push({ x: rx, y: CEIL_Y + R });
          break;
        }
        let hitBubble = false;
        for (let r = 0; r < ROWS && !hitBubble; r++) {
          const maxC = getColsForRow(r, s.parityShift);
          for (let c = 0; c < maxC; c++) {
            if (s.grid[r]?.[c] === null) continue;
            const ctr = getCellCenter(r, c, s.parityShift);
            if (Math.hypot(rx - ctr.x, ry - ctr.y) <= R * 1.88) {
              hitBubble = true;
              break;
            }
          }
        }
        if (hitBubble) {
          pts.push({ x: rx, y: ry });
          break;
        }
        if (step % 3 === 0) pts.push({ x: rx, y: ry });
      }
      return pts;
    };

    const snapBubble = (px: number, py: number, color: number) => {
      const s = simRef.current;

      // Find nearest valid empty snap cell (on row 0 or touching an occupied neighbor)
      let bestR = 0;
      let bestC = 0;
      let bestD = Infinity;
      for (let r = 0; r < ROWS; r++) {
        const maxC = getColsForRow(r, s.parityShift);
        for (let c = 0; c < maxC; c++) {
          if (s.grid[r][c] !== null) continue;
          const touchesOccupied =
            r === 0 || getNeighbors(r, c, s.parityShift).some(([nr, nc]) => s.grid[nr]?.[nc] !== null);
          if (!touchesOccupied) continue;
          const pt = getCellCenter(r, c, s.parityShift);
          const d = Math.hypot(px - pt.x, py - pt.y);
          if (d < bestD) {
            bestD = d;
            bestR = r;
            bestC = c;
          }
        }
      }

      let didPop = false;
      const snapPt = getCellCenter(bestR, bestC, s.parityShift);

      if (color === SPECIAL_FIREBALL) {
        playExplosionSound();
        let popped = 0;
        for (let r = 0; r < ROWS; r++) {
          const maxC = getColsForRow(r, s.parityShift);
          for (let c = 0; c < maxC; c++) {
            const val = s.grid[r][c];
            if (val !== null) {
              const pt = getCellCenter(r, c, s.parityShift);
              if (Math.hypot(pt.x - snapPt.x, pt.y - snapPt.y) <= R * 3.2) {
                spawnPopFX(pt.x, pt.y, '#F97316');
                s.grid[r][c] = null;
                popped++;
              }
            }
          }
        }
        const dropped = dropFloating(s.grid, s.parityShift);
        const pts = popped * 25 + dropped * 40;
        s.score += pts;
        s.comboCount += 1;
        didPop = true;
        s.floatTexts.push({ x: snapPt.x, y: snapPt.y, text: `🔥 +${pts}`, color: '#FDBA74', alpha: 1 });
      } else if (color === SPECIAL_RAINBOW) {
        // Matches the largest adjacent color cluster!
        const neighborColors = new Set<number>();
        for (const [nr, nc] of getNeighbors(bestR, bestC, s.parityShift)) {
          const nv = s.grid[nr]?.[nc];
          if (nv !== null && nv !== undefined && nv < BUBBLE_PALETTES.length) {
            neighborColors.add(nv);
          }
        }
        let bestCluster: [number, number][] = [];
        let bestCol = 0;
        for (const nc of neighborColors) {
          s.grid[bestR][bestC] = nc;
          const cl = findConnectedSame(s.grid, bestR, bestC, nc, s.parityShift);
          if (cl.length > bestCluster.length) {
            bestCluster = cl;
            bestCol = nc;
          }
        }
        if (bestCluster.length >= 2) {
          bestCluster.forEach(([r, c]) => {
            const pt = getCellCenter(r, c, s.parityShift);
            spawnPopFX(pt.x, pt.y, BUBBLE_PALETTES[bestCol].base);
            s.grid[r][c] = null;
          });
          const dropped = dropFloating(s.grid, s.parityShift);
          s.comboCount += 1;
          const pts = (bestCluster.length * 20 + dropped * 35) * (s.comboCount >= 3 ? 2 : 1);
          s.score += pts;
          didPop = true;
          playMatchPopSound(Math.min(6, bestCluster.length));
          s.floatTexts.push({ x: snapPt.x, y: snapPt.y, text: `🌈 +${pts}`, color: '#FDE047', alpha: 1 });
        } else {
          s.grid[bestR][bestC] = bestCol;
          playClickSound();
        }
      } else {
        s.grid[bestR][bestC] = color;
        const cluster = findConnectedSame(s.grid, bestR, bestC, color, s.parityShift);
        if (cluster.length >= 3) {
          cluster.forEach(([r, c]) => {
            const pt = getCellCenter(r, c, s.parityShift);
            spawnPopFX(pt.x, pt.y, BUBBLE_PALETTES[color].base);
            s.grid[r][c] = null;
          });
          const dropped = dropFloating(s.grid, s.parityShift);
          s.comboCount += 1;
          s.streakCharge = Math.min(5, s.streakCharge + 1);
          const comboMult = s.comboCount >= 4 ? 2 : s.comboCount >= 2 ? 1.5 : 1;
          const pts = Math.round((cluster.length * 15 + dropped * 30) * comboMult);
          s.score += pts;
          didPop = true;
          playMatchPopSound(Math.min(6, cluster.length + s.comboCount - 2));
          s.floatTexts.push({
            x: snapPt.x,
            y: snapPt.y,
            text: s.comboCount >= 2 ? `COMBO x${s.comboCount}! +${pts}` : `+${pts}`,
            color: '#FDE047',
            alpha: 1,
          });
        } else {
          s.comboCount = 0;
          s.fouls -= 1;
          playClickSound();
          if (s.fouls <= 0) {
            s.fouls = 5;
            pushCeilingRowDown();
          }
        }
      }

      // Ensure held/next colors always match remaining bubbles (unless special booster!)
      if (s.curColor < BUBBLE_PALETTES.length) {
        const avail = getRemainingColors(s.grid, s.parityShift);
        if (!avail.includes(s.curColor)) s.curColor = pickBoardColor(s.grid, s.parityShift);
      }
      if (s.nextColor < BUBBLE_PALETTES.length) {
        const avail = getRemainingColors(s.grid, s.parityShift);
        if (!avail.includes(s.nextColor)) s.nextColor = pickBoardColor(s.grid, s.parityShift);
      }

      // Every 7th shot awards Rainbow Wild if not already special
      s.projectile = null;
      s.movesLeft = Math.max(0, s.movesLeft - 1);

      const cleared = isBoardCleared();
      if (cleared) {
        s.score += s.movesLeft * 25 + 200;
      }

      const stars =
        s.score >= targetScore * 1.45 ? 3 : s.score >= targetScore ? 2 : s.score >= targetScore * 0.6 ? 1 : 0;

      setHud({
        score: s.score,
        movesLeft: s.movesLeft,
        fouls: s.fouls,
        streakCharge: s.streakCharge,
        stars,
      });

      if (cleared || s.score >= targetScore) {
        s.finished = true;
        playSuccessSound();
        try {
          confetti({ particleCount: 110, spread: 80, origin: { y: 0.62 } });
        } catch {}
        setResult('WIN');
        onWin(payout);
      } else if (hasDangerLineBreach() || s.movesLeft <= 0) {
        s.finished = true;
        playErrorSound();
        setResult('LOSS');
        onLoss();
      } else if (!didPop && s.fouls === 1) {
        s.floatTexts.push({ x: W / 2, y: SHOOTER_Y - 56, text: '⚠️ আর ১টি মিস হলেই সারি নামবে!', color: '#FBBF24', alpha: 1 });
      }
    };

    const drawGlossyBubble = (
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      r: number,
      colorIdx: number
    ) => {
      c.save();
      if (colorIdx === SPECIAL_FIREBALL) {
        const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
        g.addColorStop(0, '#FEF08A');
        g.addColorStop(0.55, '#F97316');
        g.addColorStop(1, '#9A3412');
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#FDE047';
        c.lineWidth = 2;
        c.stroke();
        c.font = `${Math.floor(r * 1.1)}px sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('🔥', x, y + 1);
      } else if (colorIdx === SPECIAL_RAINBOW) {
        const g = c.createLinearGradient(x - r, y - r, x + r, y + r);
        g.addColorStop(0, '#EF4444');
        g.addColorStop(0.25, '#FACC15');
        g.addColorStop(0.5, '#22C55E');
        g.addColorStop(0.75, '#3B82F6');
        g.addColorStop(1, '#A855F7');
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#FFFFFF';
        c.lineWidth = 2;
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.65)';
        c.beginPath();
        c.arc(x - r * 0.3, y - r * 0.3, r * 0.25, 0, Math.PI * 2);
        c.fill();
      } else {
        const pal = BUBBLE_PALETTES[colorIdx] || BUBBLE_PALETTES[0];
        const g = c.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.08, x, y, r);
        g.addColorStop(0, '#FFFFFF');
        g.addColorStop(0.22, pal.hi);
        g.addColorStop(0.65, pal.base);
        g.addColorStop(1, pal.lo);
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();

        c.strokeStyle = pal.rim;
        c.globalAlpha = 0.55;
        c.lineWidth = 1.4;
        c.stroke();
        c.globalAlpha = 1;

        // Crisp glossy candy crescent highlight
        c.fillStyle = 'rgba(255, 255, 255, 0.72)';
        c.beginPath();
        c.ellipse(x - r * 0.34, y - r * 0.36, r * 0.24, r * 0.13, -Math.PI / 4, 0, Math.PI * 2);
        c.fill();

        // Subtle bottom rim bounce light
        c.fillStyle = 'rgba(255, 255, 255, 0.22)';
        c.beginPath();
        c.arc(x + r * 0.22, y + r * 0.42, r * 0.16, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    const loop = () => {
      const s = simRef.current;

      // Update projectile (substepped twice per frame so fast balls never tunnel through bubbles!)
      if (s.projectile && !s.finished) {
        const substeps = 2;
        for (let step = 0; step < substeps && s.projectile; step++) {
          const p = s.projectile;
          p.x += p.vx / substeps;
          p.y += p.vy / substeps;
          if (p.x - R < WALL_L) {
            p.x = WALL_L + R;
            p.vx = Math.abs(p.vx);
            playBounceSound(0.42);
          }
          if (p.x + R > WALL_R) {
            p.x = WALL_R - R;
            p.vx = -Math.abs(p.vx);
            playBounceSound(0.42);
          }

          let hit = p.y - R <= CEIL_Y;
          if (!hit) {
            for (let r = 0; r < ROWS && !hit; r++) {
              const maxC = getColsForRow(r, s.parityShift);
              for (let c = 0; c < maxC; c++) {
                if (s.grid[r][c] === null) continue;
                const ctr = getCellCenter(r, c, s.parityShift);
                if (Math.hypot(p.x - ctr.x, p.y - ctr.y) <= R * 1.84) {
                  hit = true;
                  break;
                }
              }
            }
          }
          if (hit) snapBubble(p.x, p.y, p.color);
        }
      }

      // Update falling detached bubbles & check Bottom Bonus Pots!
      const potWidth = (WALL_R - WALL_L) / POT_VALUES.length;
      for (const f of s.falling) {
        f.x += f.vx;
        f.y += f.vy;
        f.vy += 0.42;
        f.rot += f.vRot;
        if (f.x - R < WALL_L) {
          f.x = WALL_L + R;
          f.vx = Math.abs(f.vx) * 0.7;
        } else if (f.x + R > WALL_R) {
          f.x = WALL_R - R;
          f.vx = -Math.abs(f.vx) * 0.7;
        }
        if (!f.scored && f.y >= H - 52) {
          f.scored = true;
          const potIdx = Math.min(POT_VALUES.length - 1, Math.max(0, Math.floor((f.x - WALL_L) / potWidth)));
          const bonus = POT_VALUES[potIdx];
          s.score += bonus;
          s.potFlash[potIdx] = 1;
          playCoinCollectSound();
          s.floatTexts.push({ x: f.x, y: H - 58, text: `+${bonus}`, color: '#4ADE80', alpha: 1 });
          const nextStars =
            s.score >= targetScore * 1.45 ? 3 : s.score >= targetScore ? 2 : s.score >= targetScore * 0.6 ? 1 : 0;
          setHud((prev) => ({ ...prev, score: s.score, stars: nextStars }));
          if (!s.finished && s.score >= targetScore) {
            s.finished = true;
            playSuccessSound();
            try {
              confetti({ particleCount: 110, spread: 80, origin: { y: 0.62 } });
            } catch {}
            setResult('WIN');
            onWin(payout);
          }
        }
      }
      s.falling = s.falling.filter((f) => f.y < H + 30);

      for (let i = 0; i < s.potFlash.length; i++) {
        if (s.potFlash[i] > 0) s.potFlash[i] = Math.max(0, s.potFlash[i] - 0.06);
      }

      for (const pt of s.particles) {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.12;
        pt.alpha -= 0.045;
      }
      s.particles = s.particles.filter((p) => p.alpha > 0);

      for (const ring of s.rings) {
        ring.r += 2;
        ring.alpha -= 0.065;
      }
      s.rings = s.rings.filter((r) => r.alpha > 0);

      for (const ft of s.floatTexts) {
        ft.y -= 1.1;
        ft.alpha -= 0.025;
      }
      s.floatTexts = s.floatTexts.filter((f) => f.alpha > 0);

      if (s.ceilingDropAnim > 0) s.ceilingDropAnim = Math.max(0, s.ceilingDropAnim - 0.08);

      // ================= RENDER BLACKOUT BUBBLE SHOOTER BOARD =================
      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep Twilight Sky Backdrop (Blackout Lab signature deep blue-indigo)
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1938');
      bg.addColorStop(0.55, '#132a57');
      bg.addColorStop(1, '#09152e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Side Metallic/Gold Arcade Frame Borders
      const frameGrad = ctx.createLinearGradient(0, 0, W, 0);
      frameGrad.addColorStop(0, '#1e3a8a');
      frameGrad.addColorStop(0.5, '#3b82f6');
      frameGrad.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = '#071127';
      ctx.fillRect(0, 0, WALL_L, H);
      ctx.fillRect(WALL_R, 0, W - WALL_R, H);
      ctx.fillRect(0, 0, W, CEIL_Y);
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(WALL_L, CEIL_Y, WALL_R - WALL_L, H - CEIL_Y);

      // Danger Dashed Line
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.52)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(WALL_L + 4, DANGER_Y);
      ctx.lineTo(WALL_R - 4, DANGER_Y);
      ctx.stroke();
      ctx.restore();

      // Grid Bubbles
      for (let r = 0; r < ROWS; r++) {
        const maxC = getColsForRow(r, s.parityShift);
        for (let c = 0; c < maxC; c++) {
          const colIdx = s.grid[r]?.[c];
          if (colIdx === null || colIdx === undefined) continue;
          const pt = getCellCenter(r, c, s.parityShift);
          drawGlossyBubble(ctx, pt.x, pt.y - s.ceilingDropAnim * 12, R - 1, colIdx);
        }
      }

      // Falling Detached Bubbles
      for (const f of s.falling) {
        drawGlossyBubble(ctx, f.x, f.y, R - 2, f.color);
      }

      // Bottom Bonus Pots (50 | 100 | 250 | 100 | 50)
      POT_VALUES.forEach((val, idx) => {
        const px = WALL_L + idx * potWidth;
        const flash = s.potFlash[idx];
        ctx.fillStyle = flash > 0 ? `rgba(34, 197, 94, ${0.25 + flash * 0.45})` : 'rgba(15, 23, 42, 0.65)';
        ctx.strokeStyle = idx === 2 ? 'rgba(250, 204, 21, 0.7)' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(px + 4, H - 30, potWidth - 8, 24, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = idx === 2 ? '#FDE047' : '#CBD5E1';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(val), px + potWidth / 2, H - 17.5);
      });

      // Pop Rings & Sparks
      for (const ring of s.rings) {
        ctx.save();
        ctx.globalAlpha = ring.alpha;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const pt of s.particles) {
        ctx.save();
        ctx.globalAlpha = pt.alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Raycast Dotted Laser Sight with Wall Reflection + Snap Target Ring
      if (!s.projectile && !s.finished) {
        const rayPts = traceAimRay(SHOOTER_X, SHOOTER_Y, s.aimAngle);
        const sightColor =
          s.curColor === SPECIAL_FIREBALL
            ? '#F97316'
            : s.curColor === SPECIAL_RAINBOW
            ? '#FDE047'
            : BUBBLE_PALETTES[s.curColor]?.hi || '#FFFFFF';

        ctx.save();
        for (let i = 1; i < rayPts.length; i++) {
          ctx.fillStyle = sightColor;
          ctx.globalAlpha = 0.85 - (i / rayPts.length) * 0.35;
          ctx.beginPath();
          ctx.arc(rayPts[i].x, rayPts[i].y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        const tip = rayPts[rayPts.length - 1];
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = sightColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, R - 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Blackout Lab Brass/Chrome Launcher Turret + Arrow
      ctx.save();
      ctx.translate(SHOOTER_X, SHOOTER_Y);
      ctx.rotate(s.aimAngle + Math.PI / 2);
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.lineTo(11, -18);
      ctx.lineTo(5, -18);
      ctx.lineTo(5, 8);
      ctx.lineTo(-5, 8);
      ctx.lineTo(-5, -18);
      ctx.lineTo(-11, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Launcher Base Pedestal + Loaded Bubble + Next Queue Bubble + 5 Foul Pips
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(SHOOTER_X, SHOOTER_Y, R + 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawGlossyBubble(ctx, SHOOTER_X, SHOOTER_Y, R - 1, s.curColor);

      // Next Bubble Tray (Left of Cannon)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(SHOOTER_X - 58, SHOOTER_Y + 4, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawGlossyBubble(ctx, SHOOTER_X - 58, SHOOTER_Y + 4, 13, s.nextColor);

      // 5 Classic Foul / Row-Drop Warning Pips (Right of Cannon)
      for (let i = 0; i < 5; i++) {
        const active = i < s.fouls;
        ctx.fillStyle = active ? '#94A3B8' : 'rgba(244, 63, 94, 0.25)';
        ctx.strokeStyle = active ? '#E2E8F0' : 'rgba(244, 63, 94, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(SHOOTER_X + 46 + i * 13, SHOOTER_Y + 6, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Active Flying Projectile
      if (s.projectile) {
        drawGlossyBubble(ctx, s.projectile.x, s.projectile.y, R - 1, s.projectile.color);
      }

      // Floating Score / Combo Popups
      for (const ft of s.floatTexts) {
        ctx.save();
        ctx.globalAlpha = ft.alpha;
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 3;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetScore, payout, onLoss, onWin]);

  const updateAim = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    let angle = Math.atan2(y - SHOOTER_Y, x - SHOOTER_X);
    if (angle > -0.2) angle = -0.2;
    if (angle < -Math.PI + 0.2) angle = -Math.PI + 0.2;
    simRef.current.aimAngle = angle;
  };

  const shootBubble = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const s = simRef.current;

    // Tapping directly on the Next-Bubble tray swaps bubbles!
    if (Math.hypot(x - (SHOOTER_X - 58), y - (SHOOTER_Y + 4)) <= 22) {
      swapBubbles();
      return;
    }

    updateAim(e);
    if (s.projectile || s.finished || s.movesLeft <= 0) return;
    const speed = 15.5;
    s.projectile = {
      x: SHOOTER_X,
      y: SHOOTER_Y,
      vx: Math.cos(s.aimAngle) * speed,
      vy: Math.sin(s.aimAngle) * speed,
      color: s.curColor,
    };
    const isSeventh = s.movesLeft % 7 === 1;
    s.curColor = s.nextColor;
    s.nextColor = isSeventh ? SPECIAL_RAINBOW : pickBoardColor(s.grid, s.parityShift);
    playClickSound();
  };

  const scorePct = Math.min(100, Math.round((hud.score / targetScore) * 100));

  return (
    <div className="space-y-2 select-none">
      {/* Blackout Lab Arcade Top HUD: Score Progress + Stars + Swap + Moves */}
      <div className="bg-gradient-to-r from-slate-900 via-[#12264f] to-slate-900 border border-sky-400/30 rounded-2xl px-3 py-2 space-y-1.5 shadow-lg">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-black text-emerald-300 tabular-nums">
              {hud.score} / {targetScore}
            </span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3].map((stIdx) => (
                <Star
                  key={stIdx}
                  className={`w-3.5 h-3.5 ${
                    hud.stars >= stIdx ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={triggerFireballBooster}
              disabled={hud.streakCharge < 5 || Boolean(result)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 border transition-all whitespace-nowrap ${
                hud.streakCharge >= 5
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 border-amber-200 cursor-pointer shadow-md'
                  : 'bg-slate-800/80 text-slate-400 border-white/10 opacity-80'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span className="tabular-nums">{hud.streakCharge}/5</span>
            </button>

            <button
              type="button"
              onClick={swapBubbles}
              className="px-2.5 py-1 bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 rounded-lg text-[11px] font-bold text-sky-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-amber-300" />
              <span>বদল</span>
            </button>
          </div>

          <div className="font-black text-amber-300 tabular-nums whitespace-nowrap">
            বল: {hud.movesLeft}
          </div>
        </div>

        {/* Clean Score Progress Bar */}
        <div className="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-400 transition-all duration-200"
            style={{ width: `${scorePct}%` }}
          />
        </div>
      </div>

      {/* Bubble Shooter Arena Canvas */}
      <div className="relative max-w-[420px] mx-auto rounded-2xl overflow-hidden border-2 border-sky-400/40 shadow-2xl bg-[#09152e]">
        <canvas
          ref={canvasRef}
          onPointerMove={updateAim}
          onPointerDown={updateAim}
          onPointerUp={shootBubble}
          className="w-full h-auto block touch-none cursor-crosshair"
        />

        {result && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-5 text-center space-y-3 z-20">
            <div className="flex items-center gap-1">
              {[1, 2, 3].map((stIdx) => (
                <Star
                  key={stIdx}
                  className={`w-7 h-7 ${
                    result === 'WIN' && hud.stars >= stIdx ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                  }`}
                />
              ))}
            </div>
            <div className={`text-xl font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN' ? `🎉 দারুণ জয়! +৳${payout}` : `বল শেষ! স্কোর ${hud.score} / ${targetScore}`}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onPlayAgain}
                className="px-5 py-2.5 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>নতুন রাউন্ড</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer whitespace-nowrap"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-[11px] text-sky-200/90 font-medium flex items-center justify-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
        <span>দেয়ালে বাউন্স করে শট মারুন · ৫ বার কম্বো হলে ফায়ারবল (🔥) বুস্টার পাবেন!</span>
      </div>
    </div>
  );
};
