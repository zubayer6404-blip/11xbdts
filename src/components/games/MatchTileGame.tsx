import React, { useState, useRef, useEffect, useCallback } from 'react';
import { LogOut, RefreshCw, Star, Hammer, Hand, Shuffle, Wand2, Volume2, VolumeX, ArrowRight, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playMatchPopSound,
  playExplosionSound,
  getIsMuted,
  setMuted,
} from '../../utils/audio';

interface MatchTileGameProps {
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

const SIZE = 8;

type CandySpecial = 'NONE' | 'STRIPED_H' | 'STRIPED_V' | 'WRAPPED' | 'BOMB' | 'SODA';
type BoosterType = 'HAMMER' | 'FREE_SWAP' | 'BRUSH' | null;

interface Cell {
  active: boolean;
  color: number; // -1 = empty/blocker, 0..5 = candy color, 99 = color bomb
  special: CandySpecial;
  jelly: number; // 0 = none, 1 = golden jelly, 2 = double golden jelly
  ice: number; // 0 = none, 1 = light X-frosting, 2 = heavy double X-frosting
  locked: boolean; // licorice X-cage over candy
}

interface LevelConfig {
  levelNum: 1 | 2;
  nameBn: string;
  difficultyLabel: string;
  colorCount: number;
  moves: number;
  targetScore: number;
  buildTemplate: () => { mask: number[][]; jelly: number[][]; ice: number[][]; locks: [number, number][] };
}

const LEVEL_CONFIGS: [LevelConfig, LevelConfig] = [
  {
    levelNum: 1,
    nameBn: 'লেভেল ১',
    difficultyLabel: 'সহজ',
    colorCount: 5,
    moves: 22,
    targetScore: 850,
    buildTemplate: () => {
      // Sculpted butterfly/arcade stage inspired by Play Store screenshot #1
      const mask = [
        [0, 1, 1, 1, 1, 1, 1, 0],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [0, 1, 1, 1, 1, 1, 1, 0],
      ];
      // Glowing golden path across the middle & wings (12 jelly cells)
      const jelly = [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
      ];
      // 6 single-layer criss-cross frosting blocks
      const ice = [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0, 1, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 1, 1, 0, 1, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
      ];
      return { mask, jelly, ice, locks: [] };
    },
  },
  {
    levelNum: 2,
    nameBn: 'লেভেল ২',
    difficultyLabel: 'কঠিন',
    colorCount: 6,
    moves: 22,
    targetScore: 1550,
    buildTemplate: () => {
      // Sculpted Heart / Funnel board inspired directly by Play Store screenshot #2
      const mask = [
        [0, 1, 1, 0, 0, 1, 1, 0],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [0, 1, 1, 1, 1, 1, 1, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
      ];
      // Golden heart spine (14 cells, center 4 have double jelly)
      const jelly = [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 1, 2, 2, 1, 0, 0],
        [0, 0, 1, 2, 2, 1, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
      ];
      // Strategic 1-hit and 2-hit frosting blockers along sides
      const ice = [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 2, 0, 0, 0, 0, 2, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 0, 2, 0, 0, 2, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
      ];
      // Licorice locks guarding the funnel
      const locks: [number, number][] = [
        [4, 2],
        [4, 5],
        [6, 2],
        [6, 5],
      ];
      return { mask, jelly, ice, locks };
    },
  },
];

// Authentic King-style glossy candy SVGs
const CandySprite: React.FC<{ cell: Cell; isSoda: boolean }> = ({ cell }) => {
  const { color, special } = cell;
  if (color < 0) return null;

  if (special === 'BOMB') {
    return (
      <svg viewBox="0 0 44 44" className="w-[84%] h-[84%] drop-shadow-[0_4px_5px_rgba(0,0,0,0.55)]">
        <defs>
          <radialGradient id="chocoGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#78350F" />
            <stop offset="55%" stopColor="#451A03" />
            <stop offset="100%" stopColor="#1C0901" />
          </radialGradient>
        </defs>
        <circle cx="22" cy="22" r="16" fill="url(#chocoGrad)" stroke="#FDE68A" strokeWidth="1.5" />
        <ellipse cx="16" cy="14" rx="5" ry="2.5" transform="rotate(-25 16 14)" fill="rgba(255,255,255,0.28)" />
        <circle cx="14" cy="16" r="2.8" fill="#EF4444" />
        <circle cx="28" cy="14" r="2.8" fill="#38BDF8" />
        <circle cx="22" cy="22" r="3.2" fill="#4ADE80" />
        <circle cx="14" cy="28" r="2.8" fill="#FACC15" />
        <circle cx="28" cy="28" r="2.8" fill="#F472B6" />
        <circle cx="22" cy="11" r="2" fill="#A855F7" />
        <circle cx="31" cy="22" r="2.2" fill="#FB923C" />
      </svg>
    );
  }

  let candyArt: React.ReactNode;
  switch (color) {
    case 0: // Red Jelly Bean
      candyArt = (
        <svg viewBox="0 0 44 44" className="w-[82%] h-[82%] drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]">
          <defs>
            <linearGradient id="redBean" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF6B81" />
              <stop offset="50%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
          </defs>
          <path
            d="M12 16 C12 9, 24 7, 30 13 C36 19, 34 31, 26 35 C18 39, 10 33, 12 26 C14 21, 12 20, 12 16 Z"
            fill="url(#redBean)"
            stroke="#FECDD3"
            strokeWidth="1.5"
          />
          <ellipse cx="19" cy="14" rx="5" ry="2.3" transform="rotate(-20 19 14)" fill="rgba(255,255,255,0.72)" />
          <circle cx="27" cy="27" r="2" fill="rgba(255,255,255,0.3)" />
        </svg>
      );
      break;
    case 1: // Orange Lozenge Oval
      candyArt = (
        <svg viewBox="0 0 44 44" className="w-[82%] h-[82%] drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]">
          <defs>
            <linearGradient id="orangeOval" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="48%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#9A3412" />
            </linearGradient>
          </defs>
          <ellipse cx="22" cy="22" rx="16" ry="12" transform="rotate(-22 22 22)" fill="url(#orangeOval)" stroke="#FFEDD5" strokeWidth="1.5" />
          <ellipse cx="18" cy="16" rx="7" ry="2.6" transform="rotate(-22 18 16)" fill="rgba(255,255,255,0.68)" />
        </svg>
      );
      break;
    case 2: // Yellow Lemon Drop
      candyArt = (
        <svg viewBox="0 0 44 44" className="w-[82%] h-[82%] drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]">
          <defs>
            <radialGradient id="lemonDrop" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="45%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#A16207" />
            </radialGradient>
          </defs>
          <path
            d="M22 6 C29 12, 36 20, 35 28 C34 34, 29 38, 22 38 C15 38, 10 34, 9 28 C8 20, 15 12, 22 6 Z"
            fill="url(#lemonDrop)"
            stroke="#FEF08A"
            strokeWidth="1.5"
          />
          <ellipse cx="17" cy="18" rx="4" ry="2.2" transform="rotate(-35 17 18)" fill="rgba(255,255,255,0.78)" />
        </svg>
      );
      break;
    case 3: // Green Apple Pillow Square
      candyArt = (
        <svg viewBox="0 0 44 44" className="w-[80%] h-[80%] drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]">
          <defs>
            <linearGradient id="greenPillow" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#86EFAC" />
              <stop offset="50%" stopColor="#16A34A" />
              <stop offset="100%" stopColor="#14532D" />
            </linearGradient>
          </defs>
          <rect x="7" y="7" width="30" height="30" rx="9" fill="url(#greenPillow)" stroke="#DCFCE7" strokeWidth="1.5" />
          <rect x="11" y="10" width="14" height="5" rx="2.5" fill="rgba(255,255,255,0.65)" />
        </svg>
      );
      break;
    case 4: // Blue Lollipop Swirl Sphere
      candyArt = (
        <svg viewBox="0 0 44 44" className="w-[82%] h-[82%] drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]">
          <defs>
            <radialGradient id="blueLolli" cx="35%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#BAE6FD" />
              <stop offset="48%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#0C4A6E" />
            </radialGradient>
          </defs>
          <circle cx="22" cy="22" r="15.5" fill="url(#blueLolli)" stroke="#E0F2FE" strokeWidth="1.5" />
          <path d="M22 13 A9 9 0 1 1 13 22" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="15" cy="14" rx="4" ry="2" transform="rotate(-30 15 14)" fill="rgba(255,255,255,0.8)" />
        </svg>
      );
      break;
    default: // Purple Grape Cluster / Gem
      candyArt = (
        <svg viewBox="0 0 44 44" className="w-[82%] h-[82%] drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]">
          <defs>
            <linearGradient id="purpleGem" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E9D5FF" />
              <stop offset="45%" stopColor="#9333EA" />
              <stop offset="100%" stopColor="#4C1D95" />
            </linearGradient>
          </defs>
          <polygon points="22,5 37,15 31,37 13,37 7,15" fill="url(#purpleGem)" stroke="#F3E8FF" strokeWidth="1.5" />
          <polygon points="22,9 31,16 22,22 13,16" fill="rgba(255,255,255,0.35)" />
        </svg>
      );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center pointer-events-none">
      {candyArt}
      {special === 'STRIPED_H' && (
        <div className="absolute inset-x-1.5 flex flex-col gap-1 pointer-events-none">
          <span className="h-1 bg-white/90 rounded-full shadow-[0_0_6px_rgba(255,255,255,0.9)]" />
          <span className="h-1 bg-white/90 rounded-full shadow-[0_0_6px_rgba(255,255,255,0.9)]" />
        </div>
      )}
      {special === 'STRIPED_V' && (
        <div className="absolute inset-y-1.5 flex gap-1 pointer-events-none">
          <span className="w-1 bg-white/90 rounded-full shadow-[0_0_6px_rgba(255,255,255,0.9)]" />
          <span className="w-1 bg-white/90 rounded-full shadow-[0_0_6px_rgba(255,255,255,0.9)]" />
        </div>
      )}
      {special === 'WRAPPED' && (
        <div className="absolute inset-1 rounded-xl border-2 border-dashed border-white/95 bg-white/15 shadow-[0_0_8px_rgba(255,255,255,0.85)] pointer-events-none" />
      )}
      {special === 'SODA' && (
        <span className="absolute bottom-0.5 right-0.5 text-[10px] leading-none drop-shadow">🍾</span>
      )}
    </div>
  );
};

interface MatchGroup {
  cells: [number, number][];
  dir: 'H' | 'V';
  color: number;
}

function analyzeMatches(board: Cell[][]): {
  matched: Set<string>;
  groups: MatchGroup[];
  wrappedSpots: Map<string, number>;
} {
  const matched = new Set<string>();
  const groups: MatchGroup[] = [];
  const hCells = new Map<string, number>();
  const wrappedSpots = new Map<string, number>();

  for (let r = 0; r < SIZE; r++) {
    let run = 1;
    for (let c = 1; c <= SIZE; c++) {
      const prev = board[r][c - 1];
      const curr = c < SIZE ? board[r][c] : null;
      if (
        curr &&
        curr.active &&
        curr.ice === 0 &&
        prev.active &&
        prev.ice === 0 &&
        curr.color >= 0 &&
        curr.color < 90 &&
        curr.color === prev.color
      ) {
        run++;
      } else {
        if (run >= 3 && prev.active && prev.ice === 0 && prev.color >= 0 && prev.color < 90) {
          const cells: [number, number][] = [];
          for (let k = c - run; k < c; k++) {
            const key = `${r},${k}`;
            matched.add(key);
            hCells.set(key, prev.color);
            cells.push([r, k]);
          }
          groups.push({ cells, dir: 'H', color: prev.color });
        }
        run = 1;
      }
    }
  }

  for (let c = 0; c < SIZE; c++) {
    let run = 1;
    for (let r = 1; r <= SIZE; r++) {
      const prev = board[r - 1][c];
      const curr = r < SIZE ? board[r][c] : null;
      if (
        curr &&
        curr.active &&
        curr.ice === 0 &&
        prev.active &&
        prev.ice === 0 &&
        curr.color >= 0 &&
        curr.color < 90 &&
        curr.color === prev.color
      ) {
        run++;
      } else {
        if (run >= 3 && prev.active && prev.ice === 0 && prev.color >= 0 && prev.color < 90) {
          const cells: [number, number][] = [];
          for (let k = r - run; k < r; k++) {
            const key = `${k},${c}`;
            matched.add(key);
            if (hCells.get(key) === prev.color) {
              wrappedSpots.set(key, prev.color);
            }
            cells.push([k, c]);
          }
          groups.push({ cells, dir: 'V', color: prev.color });
        }
        run = 1;
      }
    }
  }

  return { matched, groups, wrappedSpots };
}

function canSwapTiles(a: Cell, b: Cell): boolean {
  if (!a.active || !b.active) return false;
  if (a.ice > 0 || b.ice > 0) return false;
  if (a.locked || b.locked) return false;
  if (a.color < 0 || b.color < 0) return false;
  return true;
}

function findHintSwap(board: Cell[][]): [string, string] | null {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= SIZE || nc >= SIZE) continue;
        const a = board[r][c];
        const b = board[nr][nc];
        if (!canSwapTiles(a, b)) continue;
        if (a.special === 'BOMB' || b.special === 'BOMB') {
          return [`${r},${c}`, `${nr},${nc}`];
        }
        const copy = board.map((row) => row.map((t) => ({ ...t })));
        copy[r][c] = { ...b };
        copy[nr][nc] = { ...a };
        if (analyzeMatches(copy).matched.size > 0) {
          return [`${r},${c}`, `${nr},${nc}`];
        }
      }
    }
  }
  return null;
}

function buildLevelBoard(cfg: LevelConfig, isSoda: boolean): Cell[][] {
  const { mask, jelly, ice, locks } = cfg.buildTemplate();
  const lockSet = new Set(locks.map(([r, c]) => `${r},${c}`));

  const b: Cell[][] = Array.from({ length: SIZE }, (_, r) =>
    Array.from({ length: SIZE }, (_, c) => {
      const active = mask[r][c] === 1;
      const iceVal = active ? ice[r][c] : 0;
      const jellyVal = active ? jelly[r][c] : 0;
      const locked = active && iceVal === 0 && lockSet.has(`${r},${c}`);
      return {
        active,
        color: active && iceVal === 0 ? Math.floor(Math.random() * cfg.colorCount) : -1,
        special: active && iceVal === 0 && isSoda && Math.random() < 0.06 ? 'SODA' : 'NONE',
        jelly: jellyVal,
        ice: iceVal,
        locked,
      };
    })
  );

  // Strip initial 3-in-a-row matches
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (!b[r][c].active || b[r][c].ice > 0) continue;
      let guard = 0;
      while (
        guard < 20 &&
        ((c >= 2 &&
          b[r][c - 1].active &&
          b[r][c - 1].ice === 0 &&
          b[r][c - 2].active &&
          b[r][c - 2].ice === 0 &&
          b[r][c].color === b[r][c - 1].color &&
          b[r][c].color === b[r][c - 2].color) ||
          (r >= 2 &&
            b[r - 1][c].active &&
            b[r - 1][c].ice === 0 &&
            b[r - 2][c].active &&
            b[r - 2][c].ice === 0 &&
            b[r][c].color === b[r - 1][c].color &&
            b[r][c].color === b[r - 2][c].color))
      ) {
        b[r][c].color = Math.floor(Math.random() * cfg.colorCount);
        guard++;
      }
    }
  }

  // Ensure at least one valid move exists initially
  if (!findHintSwap(b)) {
    for (let r = 2; r < 5; r++) {
      for (let c = 2; c < 5; c++) {
        if (b[r][c].active && b[r][c].ice === 0) b[r][c].color = Math.floor(Math.random() * cfg.colorCount);
      }
    }
  }

  return b;
}

function countObjectives(board: Cell[][]): { jellyLeft: number; iceLeft: number; locksLeft: number } {
  let jellyLeft = 0;
  let iceLeft = 0;
  let locksLeft = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = board[r][c];
      if (!cell.active) continue;
      if (cell.jelly > 0) jellyLeft++;
      if (cell.ice > 0) iceLeft++;
      if (cell.locked) locksLeft++;
    }
  }
  return { jellyLeft, iceLeft, locksLeft };
}

export const MatchTileGame: React.FC<MatchTileGameProps> = ({
  gameId,
  gameTitle,
  entryFee,
  multiplier,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isSoda = gameId.includes('soda');
  const [levelIdx, setLevelIdx] = useState<0 | 1>(0);
  const levelCfg = LEVEL_CONFIGS[levelIdx];

  const [board, setBoard] = useState<Cell[][]>(() => buildLevelBoard(LEVEL_CONFIGS[0], isSoda));
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [poppingCells, setPoppingCells] = useState<Set<string>>(new Set());
  const [hintCells, setHintCells] = useState<Set<string>>(new Set());
  const [score, setScore] = useState<number>(0);
  const [movesLeft, setMovesLeft] = useState<number>(LEVEL_CONFIGS[0].moves);
  const [comboText, setComboText] = useState<string>('');
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [phase, setPhase] = useState<'PLAYING' | 'LEVEL_1_CLEARED' | 'VICTORY' | 'LOSS'>('PLAYING');
  const [muted, setMutedState] = useState<boolean>(() => getIsMuted());

  // Working Play Store style Boosters shared across the 2-level run
  const [activeBooster, setActiveBooster] = useState<BoosterType>(null);
  const [boosterCounts, setBoosterCounts] = useState({
    HAMMER: 1,
    FREE_SWAP: 1,
    BRUSH: 1,
    SHUFFLE: 1,
  });

  const dragStartRef = useRef<{ r: number; c: number; x: number; y: number } | null>(null);
  const payout = Math.round(entryFee * multiplier);
  const { jellyLeft, iceLeft } = countObjectives(board);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) playClickSound();
  };

  const reshuffleUnlocked = useCallback(
    (sourceBoard: Cell[][]): Cell[][] => {
      const next = sourceBoard.map((row) => row.map((cell) => ({ ...cell })));
      const pool: number[] = [];
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const cell = next[r][c];
          if (cell.active && cell.ice === 0 && !cell.locked && cell.color >= 0 && cell.color < 90) {
            pool.push(cell.color);
          }
        }
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      let idx = 0;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const cell = next[r][c];
          if (cell.active && cell.ice === 0 && !cell.locked && cell.color >= 0 && cell.color < 90) {
            cell.color = pool[idx++];
          }
        }
      }
      // Guarantee at least 1 valid swap
      if (!findHintSwap(next)) {
        return buildLevelBoard(levelCfg, isSoda);
      }
      return next;
    },
    [levelCfg, isSoda]
  );

  // Idle hint after 3.4 seconds
  useEffect(() => {
    if (isAnimating || phase !== 'PLAYING') {
      setHintCells(new Set());
      return;
    }
    const timer = window.setTimeout(() => {
      const hint = findHintSwap(board);
      if (hint) {
        setHintCells(new Set(hint));
      } else {
        setBoard((prev) => reshuffleUnlocked(prev));
        setComboText('বোর্ড নতুন করে সাজানো হয়েছে!');
        window.setTimeout(() => setComboText(''), 1200);
      }
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [board, isAnimating, phase, reshuffleUnlocked]);

  const startLevel2 = () => {
    playClickSound();
    const cfg2 = LEVEL_CONFIGS[1];
    setLevelIdx(1);
    setBoard(buildLevelBoard(cfg2, isSoda));
    setScore(0);
    setMovesLeft(cfg2.moves);
    setSelected(null);
    setActiveBooster(null);
    setComboText('লেভেল ২ শুরু — আরও কঠিন!');
    setPhase('PLAYING');
    window.setTimeout(() => setComboText(''), 1400);
  };

  // Expand striped & wrapped chain reactions
  const expandSpecialClears = (b: Cell[][], clearSet: Set<string>) => {
    const queue = Array.from(clearSet);
    const processed = new Set<string>();
    while (queue.length > 0) {
      const key = queue.shift()!;
      if (processed.has(key)) continue;
      processed.add(key);
      const [r, c] = key.split(',').map(Number);
      const cell = b[r]?.[c];
      if (!cell || !cell.active || cell.color < 0) continue;

      if (cell.special === 'STRIPED_H') {
        playExplosionSound();
        for (let cc = 0; cc < SIZE; cc++) {
          if (b[r][cc].active) {
            const k = `${r},${cc}`;
            if (!clearSet.has(k)) {
              clearSet.add(k);
              queue.push(k);
            }
          }
        }
      } else if (cell.special === 'STRIPED_V') {
        playExplosionSound();
        for (let rr = 0; rr < SIZE; rr++) {
          if (b[rr][c].active) {
            const k = `${rr},${c}`;
            if (!clearSet.has(k)) {
              clearSet.add(k);
              queue.push(k);
            }
          }
        }
      } else if (cell.special === 'WRAPPED') {
        playExplosionSound();
        for (let rr = r - 1; rr <= r + 1; rr++) {
          for (let cc = c - 1; cc <= c + 1; cc++) {
            if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && b[rr][cc].active) {
              const k = `${rr},${cc}`;
              if (!clearSet.has(k)) {
                clearSet.add(k);
                queue.push(k);
              }
            }
          }
        }
      }
    }
  };

  const settleCascades = (
    workingBoard: Cell[][],
    currentScore: number,
    nextMoves: number,
    extraSeedClears?: Set<string>,
    extraBonusPts = 0
  ) => {
    setIsAnimating(true);
    const b = workingBoard.map((row) => row.map((t) => ({ ...t })));
    let totalEarned = extraBonusPts;
    let combo = 0;

    const runStep = (forcedClear?: Set<string>) => {
      const analysis = analyzeMatches(b);
      const matched = forcedClear && forcedClear.size > 0 ? forcedClear : analysis.matched;

      if (matched.size === 0) {
        setPoppingCells(new Set());
        const finalScore = currentScore + totalEarned;
        const { jellyLeft: remJelly, iceLeft: remIce } = countObjectives(b);
        setBoard(b);
        setScore(finalScore);
        setIsAnimating(false);
        setComboText('');

        if (remJelly === 0 && remIce === 0 && finalScore >= levelCfg.targetScore) {
          if (levelCfg.levelNum === 1) {
            playSuccessSound();
            setPhase('LEVEL_1_CLEARED');
          } else {
            playSuccessSound();
            setPhase('VICTORY');
            try {
              confetti({ particleCount: 130, spread: 85, origin: { y: 0.62 } });
            } catch {}
            onWin(payout);
          }
        } else if (nextMoves <= 0) {
          setPhase('LOSS');
          playErrorSound();
          onLoss();
        }
        return;
      }

      combo += 1;
      expandSpecialClears(b, matched);

      // Crack adjacent Ice frosting blockers when normal matches touch them!
      const adjacentIceHits = new Set<string>();
      matched.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        for (const [dr, dc] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && b[nr][nc].active && b[nr][nc].ice > 0) {
            adjacentIceHits.add(`${nr},${nc}`);
          }
        }
      });

      // Spawn Special Candies (Color Bomb / Wrapped / Striped)
      const spawnMap = new Map<string, { color: number; special: CandySpecial }>();
      if (!forcedClear) {
        analysis.wrappedSpots.forEach((col, key) => {
          spawnMap.set(key, { color: col, special: 'WRAPPED' });
        });
        for (const g of analysis.groups) {
          if (g.cells.length >= 5) {
            const [sr, sc] = g.cells[2];
            if (!spawnMap.has(`${sr},${sc}`)) {
              spawnMap.set(`${sr},${sc}`, { color: 99, special: 'BOMB' });
            }
          } else if (g.cells.length === 4) {
            const [sr, sc] = g.cells[1];
            const key = `${sr},${sc}`;
            if (!spawnMap.has(key) && b[sr][sc].color >= 0 && b[sr][sc].color < 90) {
              spawnMap.set(key, {
                color: b[sr][sc].color,
                special: g.dir === 'H' ? 'STRIPED_V' : 'STRIPED_H',
              });
            }
          }
        }
      }

      const pts = matched.size * 22 * combo + adjacentIceHits.size * 30 + (spawnMap.size > 0 ? 45 : 0);
      totalEarned += pts;
      playMatchPopSound(combo);

      if (spawnMap.size > 0) setComboText('SUGAR CRUSH! স্পেশাল ক্যান্ডি');
      else if (combo === 2) setComboText('TASTY! 2x কম্বো');
      else if (combo === 3) setComboText('DELICIOUS! 3x কম্বো');
      else if (combo >= 4) setComboText(`DIVINE! ${combo}x মেগা কম্বো`);

      const highlightSet = new Set([...matched, ...adjacentIceHits]);
      setPoppingCells(highlightSet);

      window.setTimeout(() => {
        // Apply ice damage from direct special blasts + adjacent matches
        const icedDamaged = new Set<string>();
        matched.forEach((key) => {
          const [r, c] = key.split(',').map(Number);
          const cell = b[r][c];
          if (!cell.active) return;

          if (cell.ice > 0) {
            cell.ice -= 1;
            icedDamaged.add(key);
            if (cell.ice === 0) cell.color = -1;
            return;
          }

          if (cell.locked) {
            cell.locked = false;
            return; // First hit unlocks licorice cage; candy stays
          }

          if (cell.jelly > 0) {
            cell.jelly = Math.max(0, cell.jelly - 1);
          }

          if (spawnMap.has(key)) {
            const sp = spawnMap.get(key)!;
            cell.color = sp.color;
            cell.special = sp.special;
          } else {
            cell.color = -1;
            cell.special = 'NONE';
          }
        });

        adjacentIceHits.forEach((key) => {
          if (icedDamaged.has(key)) return;
          const [r, c] = key.split(',').map(Number);
          if (b[r][c].ice > 0) {
            b[r][c].ice -= 1;
            if (b[r][c].ice === 0) b[r][c].color = -1;
          }
        });

        // Column-by-column gravity through active, un-iced slots (locked tiles remain anchored or candies drop smoothly into open slots)
        for (let c = 0; c < SIZE; c++) {
          const falling: { color: number; special: CandySpecial }[] = [];
          const targetRows: number[] = [];
          for (let r = SIZE - 1; r >= 0; r--) {
            const cell = b[r][c];
            if (cell.active && cell.ice === 0 && !cell.locked) {
              targetRows.push(r);
              if (cell.color >= 0) {
                falling.push({ color: cell.color, special: cell.special });
              }
            }
          }
          while (falling.length < targetRows.length) {
            falling.push({
              color: Math.floor(Math.random() * levelCfg.colorCount),
              special: isSoda && Math.random() < 0.05 ? 'SODA' : 'NONE',
            });
          }
          for (let i = 0; i < targetRows.length; i++) {
            const rr = targetRows[i];
            b[rr][c].color = falling[i].color;
            b[rr][c].special = falling[i].special;
          }
        }

        setPoppingCells(new Set());
        setBoard(b.map((r) => r.map((t) => ({ ...t }))));
        setScore(currentScore + totalEarned);
        window.setTimeout(() => runStep(), 195);
      }, 155);
    };

    window.setTimeout(() => runStep(extraSeedClears), 95);
  };

  const trySwap = (r1: number, c1: number, r2: number, c2: number) => {
    if (isAnimating || phase !== 'PLAYING' || movesLeft <= 0) return;
    if (r2 < 0 || r2 >= SIZE || c2 < 0 || c2 >= SIZE) return;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    const aOrig = board[r1][c1];
    const bOrig = board[r2][c2];
    if (!canSwapTiles(aOrig, bOrig)) {
      playErrorSound();
      setSelected(null);
      setComboText('লক বা বরফ সরানো যাবে না!');
      window.setTimeout(() => setComboText(''), 900);
      return;
    }

    const swapped = board.map((r) => r.map((t) => ({ ...t })));
    const a = swapped[r1][c1];
    const bTile = swapped[r2][c2];

    // Special + Special Super Combos!
    if (a.special === 'BOMB' || bTile.special === 'BOMB') {
      const targetColor = a.special === 'BOMB' ? bTile.color : a.color;
      const clearSet = new Set<string>([`${r1},${c1}`, `${r2},${c2}`]);
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const cell = swapped[r][c];
          if (cell.active && cell.ice === 0 && (targetColor === 99 || cell.color === targetColor)) {
            clearSet.add(`${r},${c}`);
          }
        }
      }
      playExplosionSound();
      const nextMoves = movesLeft - 1;
      setMovesLeft(nextMoves);
      setSelected(null);
      setActiveBooster(null);
      setComboText('কালার বম্ব ব্লাস্ট!');
      settleCascades(swapped, score, nextMoves, clearSet, 100);
      return;
    }

    if (
      (a.special === 'STRIPED_H' || a.special === 'STRIPED_V' || a.special === 'WRAPPED') &&
      (bTile.special === 'STRIPED_H' || bTile.special === 'STRIPED_V' || bTile.special === 'WRAPPED')
    ) {
      const clearSet = new Set<string>([`${r1},${c1}`, `${r2},${c2}`]);
      if (a.special === 'WRAPPED' && bTile.special === 'WRAPPED') {
        for (let rr = r2 - 2; rr <= r2 + 2; rr++) {
          for (let cc = c2 - 2; cc <= c2 + 2; cc++) {
            if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && swapped[rr][cc].active) clearSet.add(`${rr},${cc}`);
          }
        }
      } else {
        for (let dr = -1; dr <= 1; dr++) {
          const rr = r2 + dr;
          if (rr >= 0 && rr < SIZE) {
            for (let cc = 0; cc < SIZE; cc++) if (swapped[rr][cc].active) clearSet.add(`${rr},${cc}`);
          }
        }
        for (let dc = -1; dc <= 1; dc++) {
          const cc = c2 + dc;
          if (cc >= 0 && cc < SIZE) {
            for (let rr = 0; rr < SIZE; rr++) if (swapped[rr][cc].active) clearSet.add(`${rr},${cc}`);
          }
        }
      }
      playExplosionSound();
      const nextMoves = movesLeft - 1;
      setMovesLeft(nextMoves);
      setSelected(null);
      setActiveBooster(null);
      setComboText('মেগা স্পেশাল কম্বো!');
      settleCascades(swapped, score, nextMoves, clearSet, 120);
      return;
    }

    // Perform swap of candy properties (preserving cell jelly/ice beneath)
    const tmpColor = a.color;
    const tmpSpecial = a.special;
    a.color = bTile.color;
    a.special = bTile.special;
    bTile.color = tmpColor;
    bTile.special = tmpSpecial;

    const { matched } = analyzeMatches(swapped);
    const isFreeSwapActive = activeBooster === 'FREE_SWAP' && boosterCounts.FREE_SWAP > 0;

    if (matched.size === 0 && !isFreeSwapActive) {
      playErrorSound();
      setSelected(null);
      setComboText('৩টি এক রঙ মেলাতে হবে!');
      window.setTimeout(() => setComboText(''), 850);
      return;
    }

    playClickSound();
    setSelected(null);

    if (isFreeSwapActive) {
      setBoosterCounts((prev) => ({ ...prev, FREE_SWAP: prev.FREE_SWAP - 1 }));
      setActiveBooster(null);
      setBoard(swapped);
      if (matched.size > 0) {
        settleCascades(swapped, score, movesLeft);
      } else {
        setComboText('ফ্রি সোয়াইপ সম্পন্ন!');
        window.setTimeout(() => setComboText(''), 900);
      }
      return;
    }

    const nextMoves = movesLeft - 1;
    setMovesLeft(nextMoves);
    setBoard(swapped);
    settleCascades(swapped, score, nextMoves);
  };

  const applyPointBooster = (r: number, c: number): boolean => {
    const cell = board[r][c];
    if (!cell.active) return false;

    if (activeBooster === 'HAMMER' && boosterCounts.HAMMER > 0) {
      playExplosionSound();
      const next = board.map((row) => row.map((t) => ({ ...t })));
      setBoosterCounts((prev) => ({ ...prev, HAMMER: prev.HAMMER - 1 }));
      setActiveBooster(null);
      setSelected(null);
      setComboText('হ্যামার স্ম্যাশ!');
      settleCascades(next, score, movesLeft, new Set([`${r},${c}`]), 60);
      return true;
    }

    if (activeBooster === 'BRUSH' && boosterCounts.BRUSH > 0 && cell.ice === 0 && cell.color >= 0 && cell.color < 90) {
      playSuccessSound();
      const next = board.map((row) => row.map((t) => ({ ...t })));
      next[r][c].special = Math.random() < 0.5 ? 'STRIPED_H' : 'STRIPED_V';
      setBoard(next);
      setBoosterCounts((prev) => ({ ...prev, BRUSH: prev.BRUSH - 1 }));
      setActiveBooster(null);
      setSelected(null);
      setComboText('স্ট্রাইপড ক্যান্ডি তৈরি!');
      window.setTimeout(() => setComboText(''), 1000);
      return true;
    }
    return false;
  };

  const handleTileClick = (r: number, c: number) => {
    if (isAnimating || phase !== 'PLAYING') return;
    if (!board[r][c].active) return;

    if (activeBooster === 'HAMMER' || activeBooster === 'BRUSH') {
      applyPointBooster(r, c);
      return;
    }

    if (board[r][c].ice > 0 || board[r][c].locked) {
      playErrorSound();
      setComboText('পাশে ম্যাচ করে বা হ্যামার দিয়ে ভাঙুন!');
      window.setTimeout(() => setComboText(''), 900);
      return;
    }

    if (!selected) {
      playClickSound();
      setSelected([r, c]);
      return;
    }
    const [sr, sc] = selected;
    if (sr === r && sc === c) {
      setSelected(null);
      return;
    }
    if (Math.abs(sr - r) + Math.abs(sc - c) === 1) {
      trySwap(sr, sc, r, c);
    } else {
      playClickSound();
      setSelected([r, c]);
    }
  };

  const handleShuffleBooster = () => {
    if (isAnimating || phase !== 'PLAYING' || boosterCounts.SHUFFLE <= 0) return;
    playClickSound();
    setBoosterCounts((prev) => ({ ...prev, SHUFFLE: prev.SHUFFLE - 1 }));
    setBoard((prev) => reshuffleUnlocked(prev));
    setActiveBooster(null);
    setComboText('বোর্ড শাফল করা হয়েছে!');
    window.setTimeout(() => setComboText(''), 1000);
  };

  const progressPct = Math.min(100, (score / levelCfg.targetScore) * 100);
  const starsEarned = progressPct >= 100 ? 3 : progressPct >= 66 ? 2 : progressPct >= 33 ? 1 : 0;

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-2.5 sm:p-4 select-none overflow-hidden bg-gradient-to-b from-[#070d26] via-[#101c4a] to-[#060b20] text-white">
      {/* Starry Cosmic Backdrop Glow (matching Play Store screenshot) */}
      <div
        className="pointer-events-none absolute inset-0 opacity-85"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 48%, rgba(250, 204, 21, 0.16) 0%, rgba(56, 189, 248, 0.08) 32%, transparent 65%), radial-gradient(2px 2px at 15% 22%, #fff 60%, transparent), radial-gradient(2px 2px at 82% 18%, #bae6fd 60%, transparent), radial-gradient(1.5px 1.5px at 26% 74%, #fde68a 60%, transparent), radial-gradient(2px 2px at 88% 72%, #fff 60%, transparent), radial-gradient(1.5px 1.5px at 10% 52%, #e0f2fe 60%, transparent), radial-gradient(1.5px 1.5px at 92% 45%, #fde047 60%, transparent)',
        }}
      />

      {/* Top Cosmic HUD Header matching Play Store screenshot */}
      <div className="relative z-20 max-w-lg w-full mx-auto bg-gradient-to-b from-[#173078] to-[#0e1f54] border-2 border-[#4ea4ff]/55 rounded-2xl px-2.5 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.55)] flex items-center justify-between gap-2">
        {/* Left: Exit + Level Badge + Moves Left */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="লবিতে ফিরুন"
            className="p-1.5 bg-[#09153c] hover:bg-[#13296e] border border-sky-300/35 rounded-xl text-sky-100 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>

          <div className="flex flex-col items-center bg-[#09153c] border border-sky-400/50 rounded-xl px-2.5 py-1 min-w-[54px]">
            <span className="text-[9px] font-bold text-sky-200 leading-none">MOVES</span>
            <span className="text-lg font-black text-white leading-tight tabular-nums">{movesLeft}</span>
          </div>
        </div>

        {/* Center: Target Goal Icons (Golden Jelly + Ice Frosting) & Star Meter */}
        <div className="flex-1 min-w-0 flex flex-col items-center gap-1">
          <div className="flex items-center gap-2 text-[11px] font-black">
            <span className="text-amber-300 whitespace-nowrap">
              {levelCfg.nameBn}/২ ({levelCfg.difficultyLabel})
            </span>
            <span className="text-white/40">|</span>
            <span className="text-emerald-300 tabular-nums whitespace-nowrap">৳{payout}</span>
          </div>

          <div className="flex items-center justify-center gap-2.5 text-[11px] font-bold">
            {/* Jelly Goal */}
            <div className="flex items-center gap-1 bg-[#09153c] border border-amber-300/45 rounded-lg px-2 py-0.5">
              <span className="w-3 h-3 rounded-xs bg-gradient-to-br from-yellow-200 to-amber-500 border border-amber-100 inline-block" />
              <span className={`tabular-nums ${jellyLeft === 0 ? 'text-emerald-400' : 'text-amber-200'}`}>
                {jellyLeft === 0 ? '✓' : jellyLeft}
              </span>
            </div>

            {/* Ice Frosting Goal */}
            <div className="flex items-center gap-1 bg-[#09153c] border border-sky-300/45 rounded-lg px-2 py-0.5">
              <span className="w-3 h-3 rounded-xs bg-slate-200 border border-sky-400 text-[8px] font-black text-slate-700 flex items-center justify-center leading-none">
                ✕
              </span>
              <span className={`tabular-nums ${iceLeft === 0 ? 'text-emerald-400' : 'text-sky-100'}`}>
                {iceLeft === 0 ? '✓' : iceLeft}
              </span>
            </div>

            {/* Score & Stars */}
            <div className="flex items-center gap-0.5">
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  className={`w-3.5 h-3.5 ${starsEarned >= s ? 'text-amber-400 fill-amber-400' : 'text-slate-600'}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right: Candy Mascot Avatar + Mute */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label="শব্দ চালু/বন্ধ"
            className="p-1.5 bg-[#09153c] hover:bg-[#13296e] border border-sky-300/35 rounded-xl text-sky-100 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          {/* Stylized Tiffi-inspired Character Portrait */}
          <div className="w-9 h-9 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 p-0.5 shadow-md shrink-0">
            <svg viewBox="0 0 40 40" className="w-full h-full rounded-full bg-sky-200">
              <circle cx="20" cy="21" r="11" fill="#FDE68A" />
              <path d="M9 17 C10 8, 30 8, 31 17 L33 24 L29 20 L11 20 L7 24 Z" fill="#F59E0B" />
              <circle cx="15.5" cy="20" r="1.7" fill="#1E293B" />
              <circle cx="24.5" cy="20" r="1.7" fill="#1E293B" />
              <path d="M16 25 Q20 28 24 25" fill="none" stroke="#E11D48" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M12 31 Q20 27 28 31 L30 40 L10 40 Z" fill="#EC4899" />
            </svg>
          </div>
        </div>
      </div>

      {/* Slim Score Progress Bar */}
      <div className="relative z-10 max-w-md w-full mx-auto flex items-center gap-2 px-1">
        <span className="text-[11px] font-black text-amber-300 tabular-nums shrink-0">
          স্কোর {score}/{levelCfg.targetScore}
        </span>
        <div className="flex-1 h-2 bg-[#09153c] rounded-full overflow-hidden border border-sky-400/35">
          <div
            className="h-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <span className="text-[10px] font-bold text-sky-200 whitespace-nowrap shrink-0">
          {gameTitle}
        </span>
      </div>

      {/* Sculpted Candy Crush Board Centerpiece */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center min-h-0 py-1">
        {comboText && (
          <div className="absolute top-0 z-30 bg-gradient-to-r from-amber-400 via-pink-500 to-purple-600 text-white px-4 py-1 rounded-full font-black text-xs sm:text-sm shadow-xl border-2 border-white">
            {comboText}
          </div>
        )}

        {activeBooster && (
          <div className="mb-1 z-30 bg-sky-500 text-white px-3 py-0.5 rounded-full text-[11px] font-black shadow border border-white">
            {activeBooster === 'HAMMER' && 'হ্যামার সক্রিয়: ভাঙতে যেকোনো ঘরে ট্যাপ করুন'}
            {activeBooster === 'FREE_SWAP' && 'ফ্রি সোয়াইপ সক্রিয়: যেকোনো ২টি পাশাপাশি ক্যান্ডি বদলান'}
            {activeBooster === 'BRUSH' && 'স্ট্রাইপড ব্রাশ সক্রিয়: যেকোনো ক্যান্ডিতে ট্যাপ করুন'}
          </div>
        )}

        <div className="relative w-full max-w-[min(92vw,420px)] sm:max-w-[min(56vh,430px)] aspect-square grid grid-cols-8 gap-1 p-1.5 sm:p-2 rounded-3xl touch-none">
          {board.map((row, r) =>
            row.map((cell, c) => {
              if (!cell.active) {
                return <div key={`${r}-${c}`} className="w-full h-full pointer-events-none" />;
              }

              const key = `${r},${c}`;
              const isSel = selected?.[0] === r && selected?.[1] === c;
              const isPopping = poppingCells.has(key);
              const isHint = hintCells.has(key);

              // Golden Jelly glow tile vs dark indigo cosmic tile
              const tileSurfaceClass =
                cell.jelly >= 2
                  ? 'bg-gradient-to-br from-amber-200 via-yellow-400 to-amber-500 border-amber-100 shadow-[inset_0_0_10px_rgba(255,255,255,0.85),0_0_10px_rgba(250,204,21,0.5)]'
                  : cell.jelly === 1
                    ? 'bg-gradient-to-br from-amber-300/90 via-amber-400/80 to-yellow-600/85 border-amber-200/90 shadow-[inset_0_0_8px_rgba(254,240,138,0.75)]'
                    : 'bg-[#172963]/90 border-[#3d69c9]/65 shadow-[inset_0_2px_4px_rgba(255,255,255,0.1)]';

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onPointerDown={(e) => {
                    dragStartRef.current = { r, c, x: e.clientX, y: e.clientY };
                  }}
                  onPointerUp={(e) => {
                    if (!dragStartRef.current) {
                      handleTileClick(r, c);
                      return;
                    }
                    const dx = e.clientX - dragStartRef.current.x;
                    const dy = e.clientY - dragStartRef.current.y;
                    const sr = dragStartRef.current.r;
                    const sc = dragStartRef.current.c;
                    dragStartRef.current = null;
                    if (!activeBooster || activeBooster === 'FREE_SWAP') {
                      if (Math.hypot(dx, dy) > 13) {
                        if (Math.abs(dx) > Math.abs(dy)) trySwap(sr, sc, sr, sc + (dx > 0 ? 1 : -1));
                        else trySwap(sr, sc, sr + (dy > 0 ? 1 : -1), sc);
                        return;
                      }
                    }
                    handleTileClick(r, c);
                  }}
                  className={`relative rounded-xl border flex items-center justify-center transition-transform duration-150 cursor-pointer ${tileSurfaceClass} ${
                    isSel ? 'ring-3 ring-yellow-200 scale-105 z-20' : ''
                  } ${isHint ? 'ring-2 ring-emerald-300 scale-105' : ''} ${
                    isPopping ? 'scale-120 opacity-25' : 'active:scale-90'
                  }`}
                >
                  {/* Sugar Frosting X-Blocker Tile (just like screenshot #1 & #2) */}
                  {cell.ice > 0 ? (
                    <div
                      className={`w-[88%] h-[88%] rounded-lg border-2 flex items-center justify-center relative ${
                        cell.ice >= 2
                          ? 'bg-gradient-to-br from-amber-100 via-slate-300 to-slate-400 border-amber-300 shadow-inner'
                          : 'bg-gradient-to-br from-sky-100 via-slate-200 to-sky-300 border-white/80 shadow-inner'
                      }`}
                    >
                      <svg viewBox="0 0 32 32" className="w-[75%] h-[75%]">
                        <line x1="6" y1="6" x2="26" y2="26" stroke={cell.ice >= 2 ? '#92400E' : '#475569'} strokeWidth="3.5" strokeLinecap="round" />
                        <line x1="26" y1="6" x2="6" y2="26" stroke={cell.ice >= 2 ? '#92400E' : '#475569'} strokeWidth="3.5" strokeLinecap="round" />
                      </svg>
                    </div>
                  ) : (
                    <>
                      <CandySprite cell={cell} isSoda={isSoda} />
                      {/* Licorice X-Lock Cage Overlay */}
                      {cell.locked && (
                        <svg viewBox="0 0 40 40" className="absolute inset-0 w-full h-full pointer-events-none">
                          <line x1="5" y1="5" x2="35" y2="35" stroke="#1E293B" strokeWidth="3.5" />
                          <line x1="35" y1="5" x2="5" y2="35" stroke="#1E293B" strokeWidth="3.5" />
                          <line x1="5" y1="5" x2="35" y2="35" stroke="#94A3B8" strokeWidth="1.2" />
                          <line x1="35" y1="5" x2="5" y2="35" stroke="#94A3B8" strokeWidth="1.2" />
                        </svg>
                      )}
                    </>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Glossy Circular Boosters Dock matching Play Store screenshot */}
      <div className="relative z-20 max-w-md w-full mx-auto flex items-center justify-center gap-3 pb-0.5">
        <button
          type="button"
          onClick={() => {
            if (boosterCounts.HAMMER <= 0 || isAnimating) return;
            playClickSound();
            setActiveBooster((b) => (b === 'HAMMER' ? null : 'HAMMER'));
          }}
          disabled={boosterCounts.HAMMER <= 0}
          className={`relative w-11 h-11 rounded-full border-2 flex items-center justify-center shadow-lg transition-transform cursor-pointer ${
            activeBooster === 'HAMMER'
              ? 'bg-pink-600 border-yellow-300 scale-110'
              : boosterCounts.HAMMER > 0
                ? 'bg-gradient-to-b from-sky-400 to-blue-700 border-sky-200 active:scale-95'
                : 'bg-slate-800/70 border-slate-600 opacity-45 cursor-not-allowed'
          }`}
          title="ললিপপ হ্যামার (যেকোনো ঘর ভাঙুন)"
        >
          <Hammer className="w-5 h-5 text-white" />
          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border border-white text-[9px] font-black flex items-center justify-center tabular-nums">
            {boosterCounts.HAMMER}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (boosterCounts.FREE_SWAP <= 0 || isAnimating) return;
            playClickSound();
            setActiveBooster((b) => (b === 'FREE_SWAP' ? null : 'FREE_SWAP'));
          }}
          disabled={boosterCounts.FREE_SWAP <= 0}
          className={`relative w-11 h-11 rounded-full border-2 flex items-center justify-center shadow-lg transition-transform cursor-pointer ${
            activeBooster === 'FREE_SWAP'
              ? 'bg-pink-600 border-yellow-300 scale-110'
              : boosterCounts.FREE_SWAP > 0
                ? 'bg-gradient-to-b from-sky-400 to-blue-700 border-sky-200 active:scale-95'
                : 'bg-slate-800/70 border-slate-600 opacity-45 cursor-not-allowed'
          }`}
          title="ফ্রি সোয়াইপ (চাল খরচ ছাড়াই অদলবদল)"
        >
          <Hand className="w-5 h-5 text-white" />
          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border border-white text-[9px] font-black flex items-center justify-center tabular-nums">
            {boosterCounts.FREE_SWAP}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (boosterCounts.BRUSH <= 0 || isAnimating) return;
            playClickSound();
            setActiveBooster((b) => (b === 'BRUSH' ? null : 'BRUSH'));
          }}
          disabled={boosterCounts.BRUSH <= 0}
          className={`relative w-11 h-11 rounded-full border-2 flex items-center justify-center shadow-lg transition-transform cursor-pointer ${
            activeBooster === 'BRUSH'
              ? 'bg-pink-600 border-yellow-300 scale-110'
              : boosterCounts.BRUSH > 0
                ? 'bg-gradient-to-b from-sky-400 to-blue-700 border-sky-200 active:scale-95'
                : 'bg-slate-800/70 border-slate-600 opacity-45 cursor-not-allowed'
          }`}
          title="স্ট্রাইপড ব্রাশ (ক্যান্ডিকে স্ট্রাইপড বানান)"
        >
          <Wand2 className="w-5 h-5 text-white" />
          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border border-white text-[9px] font-black flex items-center justify-center tabular-nums">
            {boosterCounts.BRUSH}
          </span>
        </button>

        <button
          type="button"
          onClick={handleShuffleBooster}
          disabled={boosterCounts.SHUFFLE <= 0}
          className={`relative w-11 h-11 rounded-full border-2 flex items-center justify-center shadow-lg transition-transform cursor-pointer ${
            boosterCounts.SHUFFLE > 0
              ? 'bg-gradient-to-b from-sky-400 to-blue-700 border-sky-200 active:scale-95'
              : 'bg-slate-800/70 border-slate-600 opacity-45 cursor-not-allowed'
          }`}
          title="বোর্ড শাফল করুন"
        >
          <Shuffle className="w-5 h-5 text-white" />
          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border border-white text-[9px] font-black flex items-center justify-center tabular-nums">
            {boosterCounts.SHUFFLE}
          </span>
        </button>
      </div>

      {/* Level 1 Cleared Interstitial -> Must Beat Level 2 (Hard) to Win! */}
      {phase === 'LEVEL_1_CLEARED' && (
        <div className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-5">
          <div className="bg-gradient-to-b from-[#173078] to-[#0a1336] border-2 border-amber-300 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl text-white">
            <div className="w-14 h-14 mx-auto rounded-full bg-amber-400/20 border-2 border-amber-300 flex items-center justify-center">
              <Star className="w-8 h-8 text-amber-300 fill-amber-300" />
            </div>
            <div className="text-xl font-black text-amber-300">লেভেল ১ সম্পন্ন!</div>
            <p className="text-xs sm:text-sm font-medium text-sky-100 leading-relaxed">
              দারুণ খেলেছেন! পুরস্কার জিততে হলে এখনই চূড়ান্ত <strong>লেভেল ২ (কঠিন হার্ট বোর্ড)</strong> একসাথে পার করতে হবে।
            </p>
            <button
              type="button"
              onClick={startLevel2}
              className="w-full py-3 bg-[#36AB33] hover:bg-[#2d932a] text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <span>লেভেল ২ (কঠিন) শুরু করুন</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Final Victory (Both Levels Cleared!) or Loss Modal */}
      {(phase === 'VICTORY' || phase === 'LOSS') && (
        <div className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-5">
          <div className="bg-gradient-to-b from-[#1a2e72] to-[#0a102b] border-2 border-amber-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl text-white">
            <div className="w-14 h-14 mx-auto rounded-full bg-white/10 border border-amber-300/60 flex items-center justify-center">
              <Trophy className={`w-8 h-8 ${phase === 'VICTORY' ? 'text-amber-300' : 'text-rose-400'}`} />
            </div>
            <div className={`text-2xl font-black ${phase === 'VICTORY' ? 'text-amber-300' : 'text-rose-400'}`}>
              {phase === 'VICTORY' ? 'SWEET VICTORY!' : 'চাল শেষ হয়ে গেছে!'}
            </div>
            <p className="text-sm font-bold text-slate-200">
              {phase === 'VICTORY'
                ? `অভিনন্দন! লেভেল ১ ও লেভেল ২ দুটিই পার করে ৳${payout} জিতেছেন!`
                : `${levelCfg.nameBn}-এ (${levelCfg.difficultyLabel}) লক্ষ্য পূরণ হওয়ার আগেই চাল শেষ হয়েছে (জেলি বাকি: ${jellyLeft}, বরফ বাকি: ${iceLeft})। জিততে একসাথে ২টি লেভেলই পার হতে হবে।`}
            </p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={onPlayAgain}
                className="px-5 py-3 bg-[#36AB33] hover:bg-[#2c932a] text-white font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>নতুন রাউন্ড</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                লবিতে ফিরুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
