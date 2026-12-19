import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { RefreshCw, Crown, LogOut, Volume2, VolumeX, ShieldAlert, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playDiceRollSound,
  playLudoStepSound,
  playLudoUnlockSound,
  playLudoCaptureSound,
  playLudoBonusSound,
  playLudoHomeSound,
  getIsMuted,
  setMuted,
} from '../../utils/audio';
import { pickEnglishGamerOpponents, toEnglishGamerHandle } from '../../utils/players';
import { getRuntimeEffectiveWinRate } from '../../utils/winRate';

interface BoardRaceGameProps {
  gameId?: string;
  gameTitle: string;
  playerName?: string;
  playerCount?: 2 | 4;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

// Standard 52-cell clockwise outer Ludo track (rows 0..14, cols 0..14)
const OUTER_TRACK: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0],
  [6, 0],
];

// Player 0 = Red (bottom-left), 1 = Green (top-left), 2 = Yellow (top-right), 3 = Blue (bottom-right)
const START_TRACK_INDEX = [39, 0, 13, 26];

// Authentic Ludo King 8 Safe Squares (4 colored start squares + 4 grey star squares)
const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

// 5-cell colored Home Stretch lanes leading into Center Home (step 51..55 -> finish at step 56)
const HOME_LANES: [number, number][][] = [
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
];

// Clean resting coordinates inside each player's colored triangle in Center Home Crown
const HOME_FINISH_SLOTS: [number, number][][] = [
  [[8.48, 6.82], [8.48, 7.5], [8.48, 8.18], [8.06, 7.5]], // Red (bottom triangle)
  [[6.82, 6.45], [7.5, 6.45], [8.18, 6.45], [7.5, 6.94]], // Green (left triangle)
  [[6.45, 6.82], [6.45, 7.5], [6.45, 8.18], [6.94, 7.5]], // Yellow (top triangle)
  [[6.82, 8.48], [7.5, 8.48], [8.18, 8.48], [7.5, 8.06]], // Blue (right triangle)
];

// 4 Yard token pads in each corner box
const YARD_COORDS: [number, number][][] = [
  [[10.65, 1.65], [10.65, 3.35], [12.35, 1.65], [12.35, 3.35]], // Red (BL)
  [[1.65, 1.65], [1.65, 3.35], [3.35, 1.65], [3.35, 3.35]],     // Green (TL)
  [[1.65, 10.65], [1.65, 12.35], [3.35, 10.65], [3.35, 12.35]], // Yellow (TR)
  [[10.65, 10.65], [10.65, 12.35], [12.35, 10.65], [12.35, 12.35]], // Blue (BR)
];

const PLAYER_THEMES = [
  { fill: '#E11D48', dark: '#9F1239', light: '#FFE4E6', ring: '#FB7185', glow: '#FDA4AF', label: 'Red' },
  { fill: '#16A34A', dark: '#14532D', light: '#DCFCE7', ring: '#4ADE80', glow: '#86EFAC', label: 'Green' },
  { fill: '#EAB308', dark: '#A16207', light: '#FEF9C3', ring: '#FDE047', glow: '#FEF08A', label: 'Yellow' },
  { fill: '#2563EB', dark: '#1E3A8A', light: '#DBEAFE', ring: '#60A5FA', glow: '#93C5FD', label: 'Blue' },
];

const TOKENS_TO_WIN = 4;
const FINISH_STEP = 56;
const BN_DIGITS = ['১', '২', '৩', '৪'];

// 100% Fair Ludo King uniform 1-6 dice roll
function rollFairDice(): number {
  return 1 + Math.floor(Math.random() * 6);
}

const getGlobalTrackIndex = (playerIdx: number, step: number): number | null => {
  if (step < 0 || step > 50) return null;
  return (START_TRACK_INDEX[playerIdx] + step) % 52;
};

const getTokenBoardPos = (playerIdx: number, tokenIdx: number, step: number): [number, number] => {
  if (step === -1) return YARD_COORDS[playerIdx][tokenIdx];
  if (step <= 50) {
    const gIdx = (START_TRACK_INDEX[playerIdx] + step) % 52;
    return OUTER_TRACK[gIdx];
  }
  if (step >= FINISH_STEP) {
    return HOME_FINISH_SLOTS[playerIdx][tokenIdx];
  }
  const laneStep = Math.min(4, step - 51);
  return HOME_LANES[playerIdx][laneStep];
};

function getHumanRollDelayMs(): number {
  const hesitation = Math.random() < 0.18 ? 420 + Math.random() * 520 : 0;
  return 400 + Math.random() * 480 + hesitation;
}

function getHumanDecisionDelayMs(movableCount: number): number {
  if (movableCount <= 1) return 260 + Math.random() * 220;
  const hesitation = Math.random() < 0.2 ? 480 + Math.random() * 620 : 0;
  return 460 + Math.random() * 480 + hesitation;
}

// 5-point Star path centered at (cx, cy) with outer/inner radius
function buildStarPoints(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

const PIPS_MAP: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// Classic 3D-styled Ludo King Ivory Dice with animated tumbling pip faces
const DiceGraphic: React.FC<{
  value: number | null;
  rolling: boolean;
  active: boolean;
  color: string;
  clickable?: boolean;
}> = ({ value, rolling, active, color, clickable = false }) => {
  const [spinFace, setSpinFace] = useState<number>(6);

  useEffect(() => {
    if (!rolling) return;
    const iv = window.setInterval(() => {
      setSpinFace((prev) => ((prev + Math.floor(Math.random() * 5)) % 6) + 1);
    }, 65);
    return () => window.clearInterval(iv);
  }, [rolling]);

  const shownValue = rolling ? spinFace : value;
  const activePips = shownValue ? PIPS_MAP[shownValue] || [] : [];

  return (
    <div
      className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl p-1 grid grid-cols-3 grid-rows-3 gap-0.5 transition-transform duration-150 shrink-0 ${
        rolling
          ? 'bg-gradient-to-br from-amber-50 via-white to-amber-100 scale-110 rotate-12 shadow-[0_6px_16px_rgba(251,191,36,0.65)]'
          : clickable
          ? 'bg-gradient-to-br from-white via-amber-50 to-amber-100 scale-105 shadow-[0_5px_18px_rgba(250,204,21,0.75)]'
          : 'bg-gradient-to-br from-white to-slate-100 shadow-md'
      }`}
      style={{
        borderWidth: '2.5px',
        borderStyle: 'solid',
        borderColor: clickable ? '#FACC15' : active ? color : '#CBD5E1',
        boxShadow: clickable
          ? '0 4px 0 #CA8A04, 0 0 18px rgba(250,204,21,0.65)'
          : '0 3px 0 rgba(15,23,42,0.35)',
      }}
    >
      {shownValue ? (
        Array.from({ length: 9 }).map((_, idx) => {
          const hasPip = activePips.includes(idx);
          const isSingleRed = shownValue === 1 && idx === 4;
          const isSixRed = shownValue === 6;
          return (
            <div key={idx} className="flex items-center justify-center">
              {hasPip && (
                <span
                  className={`rounded-full shadow-inner ${
                    isSingleRed ? 'w-2.5 h-2.5 sm:w-3 sm:h-3' : 'w-1.5 h-1.5 sm:w-2 sm:h-2'
                  }`}
                  style={{
                    backgroundColor: isSingleRed || isSixRed ? '#DC2626' : '#0F172A',
                  }}
                />
              )}
            </div>
          );
        })
      ) : (
        Array.from({ length: 9 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-center">
            {PIPS_MAP[6].includes(idx) && (
              <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
            )}
          </div>
        ))
      )}
    </div>
  );
};

interface ActiveMovePreview {
  playerIdx: number;
  tokenIdx: number;
  targetStep: number;
}

interface FloatingBanner {
  id: number;
  text: string;
  tone: 'bonus' | 'capture' | 'safe' | 'home' | 'warn';
}

export const BoardRaceGame: React.FC<BoardRaceGameProps> = ({
  gameId = 'ludo_king',
  gameTitle,
  playerName = 'Player_01',
  playerCount = 4,
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isStar = gameId === 'ludo_star';
  const userHandle = useMemo(() => toEnglishGamerHandle(playerName), [playerName]);
  const opponents = useMemo(() => pickEnglishGamerOpponents(3), [roundNumber]);
  const activePlayerIndices = useMemo(
    () => (playerCount === 2 ? [0, 2] : [0, 1, 2, 3]),
    [playerCount]
  );

  const getNextActivePlayer = useCallback(
    (current: number): number => {
      const idx = activePlayerIndices.indexOf(current);
      if (idx === -1) return activePlayerIndices[0];
      return activePlayerIndices[(idx + 1) % activePlayerIndices.length];
    },
    [activePlayerIndices]
  );

  const players = useMemo(
    () => [
      { name: userHandle, isUser: true, ...PLAYER_THEMES[0] },
      { name: opponents[0].name, isUser: false, ...PLAYER_THEMES[1] },
      { name: opponents[1].name, isUser: false, ...PLAYER_THEMES[2] },
      { name: opponents[2].name, isUser: false, ...PLAYER_THEMES[3] },
    ],
    [userHandle, opponents]
  );

  // Classic Ludo King start: all 4 tokens of each player begin in their corner Yard (-1)
  const [tokens, setTokens] = useState<number[][]>([
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
  ]);
  const [turn, setTurn] = useState<number>(0);
  const [dice, setDice] = useState<number | null>(null);
  const [lastDiceByPlayer, setLastDiceByPlayer] = useState<(number | null)[]>([null, null, null, null]);
  const [rollingPlayer, setRollingPlayer] = useState<number | null>(null);
  const [phase, setPhase] = useState<'NEED_ROLL' | 'PICK_TOKEN' | 'ANIMATING' | 'THINKING' | 'FINISHED'>('NEED_ROLL');
  const [activeMove, setActiveMove] = useState<ActiveMovePreview | null>(null);
  const [captureFlash, setCaptureFlash] = useState<[number, number] | null>(null);
  const [trailPos, setTrailPos] = useState<[number, number] | null>(null);
  const [banner, setBanner] = useState<FloatingBanner | null>(null);
  const [statusLog, setStatusLog] = useState<string>('আপনার চাল! ডাইসে ট্যাপ করুন (বের হতে ৬ লাগবে)');
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [winnerIdx, setWinnerIdx] = useState<number | null>(null);
  const [muted, setMutedState] = useState<boolean>(() => getIsMuted());

  const animTimersRef = useRef<number[]>([]);
  const aiTimersRef = useRef<number[]>([]);
  const autoPickTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const tokensRef = useRef<number[][]>(tokens);
  const consecutiveSixesRef = useRef<number>(0);
  const finishedRef = useRef<boolean>(false);

  tokensRef.current = tokens;
  const payout = Math.round(entryFee * multiplier);

  const clearTimerList = (ref: React.MutableRefObject<number[]>) => {
    ref.current.forEach((id) => window.clearTimeout(id));
    ref.current = [];
  };

  const clearAutoPick = () => {
    if (autoPickTimerRef.current !== null) {
      window.clearTimeout(autoPickTimerRef.current);
      autoPickTimerRef.current = null;
    }
  };

  const showBanner = useCallback((text: string, tone: FloatingBanner['tone'], durationMs = 1900) => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    setBanner({ id: Date.now(), text, tone });
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner(null);
      bannerTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      clearTimerList(animTimersRef);
      clearTimerList(aiTimersRef);
      clearAutoPick();
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const pushHistory = (entry: string) => {
    setMoveHistory((prev) => [entry, ...prev].slice(0, 3));
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) playClickSound();
  };

  const getMovableTokens = (playerIdx: number, roll: number, state: number[][]): number[] => {
    const res: number[] = [];
    state[playerIdx].forEach((step, tIdx) => {
      if (step === -1 && roll === 6) res.push(tIdx);
      else if (step >= 0 && step < FINISH_STEP && step + roll <= FINISH_STEP) res.push(tIdx);
    });
    return res;
  };

  const advanceTurn = useCallback(
    (nextPlayer: number) => {
      if (finishedRef.current) return;
      clearAutoPick();
      setTurn(nextPlayer);
      setDice(null);
      consecutiveSixesRef.current = 0;
      setActiveMove(null);
      setTrailPos(null);
      if (nextPlayer === 0) {
        setPhase('NEED_ROLL');
        setStatusLog('আপনার চাল! ডাইসে ট্যাপ করুন');
      } else {
        setPhase('THINKING');
        setStatusLog(`${players[nextPlayer].name}-এর চাল...`);
      }
    },
    [players]
  );

  const executeTokenMove = useCallback(
    (playerIdx: number, tokenIdx: number, roll: number, currentTokens: number[][]) => {
      if (finishedRef.current) return;
      clearAutoPick();
      const startStep = currentTokens[playerIdx][tokenIdx];
      const targetStep = startStep === -1 ? 0 : startStep + roll;
      const totalHops = startStep === -1 ? 1 : roll;

      setPhase('ANIMATING');
      setActiveMove({ playerIdx, tokenIdx, targetStep });

      if (startStep === -1) {
        playLudoUnlockSound();
      }

      let hop = 0;
      const working = currentTokens.map((arr) => [...arr]);

      const doNextHop = () => {
        if (finishedRef.current) return;
        hop += 1;
        const newStep = startStep === -1 ? 0 : startStep + hop;
        working[playerIdx][tokenIdx] = newStep;
        const snapshot = working.map((arr) => [...arr]);
        tokensRef.current = snapshot;
        setTokens(snapshot);
        setTrailPos(getTokenBoardPos(playerIdx, tokenIdx, newStep));
        if (startStep !== -1) {
          playLudoStepSound(hop);
        }

        if (hop < totalHops) {
          const tId = window.setTimeout(doNextHop, 95);
          animTimersRef.current.push(tId);
          return;
        }

        // Landing square check: Capture any opponent pawns on non-safe track cells
        let capturedCount = 0;
        let capturedLastName: string | null = null;
        let safeProtectedOpponent = false;
        const landedGlobal = getGlobalTrackIndex(playerIdx, targetStep);

        if (landedGlobal !== null) {
          const isSafeSquare = SAFE_TRACK_INDICES.has(landedGlobal);
          for (const p of activePlayerIndices) {
            if (p === playerIdx) continue;
            for (let t = 0; t < 4; t++) {
              const oppGlobal = getGlobalTrackIndex(p, working[p][t]);
              if (oppGlobal === landedGlobal) {
                if (isSafeSquare) {
                  safeProtectedOpponent = true;
                } else {
                  working[p][t] = -1;
                  capturedCount += 1;
                  capturedLastName = players[p].name;
                }
              }
            }
          }
        }

        const finalSnapshot = working.map((arr) => [...arr]);
        tokensRef.current = finalSnapshot;
        setTokens(finalSnapshot);
        setActiveMove(null);
        setTrailPos(null);

        if (capturedCount > 0) {
          playLudoCaptureSound();
          setCaptureFlash(getTokenBoardPos(playerIdx, tokenIdx, targetStep));
          const flashTid = window.setTimeout(() => setCaptureFlash(null), 850);
          animTimersRef.current.push(flashTid);
        } else if (targetStep === FINISH_STEP) {
          playLudoHomeSound();
        } else if (safeProtectedOpponent && playerIdx === 0) {
          showBanner('🛡️ সেফ জোন (★) — এখানে গুটি কাটা যাবে না', 'safe', 2200);
        }

        const tokenLabel = `#${BN_DIGITS[tokenIdx]}`;
        const moveDesc =
          startStep === -1
            ? `${players[playerIdx].name}: (৬) → গুটি ${tokenLabel} বের হলো`
            : targetStep === FINISH_STEP
            ? `${players[playerIdx].name}: (${roll}) → গুটি ${tokenLabel} হোমে! 🏠`
            : capturedCount > 0
            ? `${players[playerIdx].name}: (${roll}) → ${capturedLastName}-এর গুটি কাটল! 💥`
            : `${players[playerIdx].name}: (${roll}) → গুটি ${tokenLabel} ${roll} ঘর এগোল`;
        pushHistory(moveDesc);

        // Check Win condition (all 4 tokens at FINISH_STEP)
        const finishedCount = finalSnapshot[playerIdx].filter((s) => s === FINISH_STEP).length;
        if (finishedCount >= TOKENS_TO_WIN) {
          finishedRef.current = true;
          setWinnerIdx(playerIdx);
          setPhase('FINISHED');
          if (playerIdx === 0) {
            playSuccessSound();
            try {
              confetti({ particleCount: 130, spread: 85, origin: { y: 0.6 } });
            } catch {}
            setStatusLog(`অভিনন্দন ${players[0].name}! ৪টি গুটিই হোমে পৌঁছেছে (+৳${payout})`);
            onWin(payout);
          } else {
            playErrorSound();
            setStatusLog(`${players[playerIdx].name} সবার আগে ৪টি গুটি হোমে নিয়ে জিতেছে!`);
            onLoss();
          }
          return;
        }

        // Authentic Ludo King Bonus Turn rules: Roll 6 OR Capture opponent OR Token reaches Home!
        const gotBonus = roll === 6 || capturedCount > 0 || targetStep === FINISH_STEP;
        if (gotBonus) {
          const reason =
            capturedCount > 0
              ? `💥 গুটি কাটা হয়েছে (${capturedLastName})! বোনাস চাল!`
              : targetStep === FINISH_STEP
              ? `🏠 গুটি হোমে পৌঁছেছে! বোনাস চাল!`
              : `🎲 ছক্কা (৬) পড়েছে! বোনাস চাল!`;

          setStatusLog(`${players[playerIdx].name}: ${reason}`);
          setDice(null);

          if (capturedCount > 0) {
            showBanner(
              playerIdx === 0 ? '💥 প্রতিপক্ষের গুটি কাটলেন! +১ বোনাস চাল' : `💥 ${players[playerIdx].name} গুটি কেটে বোনাস পেল!`,
              'capture',
              2100
            );
          } else if (targetStep === FINISH_STEP) {
            showBanner(
              playerIdx === 0 ? '🏠 গুটি হোমে! +১ বোনাস চাল' : `🏠 ${players[playerIdx].name}-এর গুটি হোমে!`,
              'home',
              2000
            );
          } else {
            if (playerIdx === 0) playLudoBonusSound();
            showBanner(
              playerIdx === 0 ? '🎲 ছক্কা (৬)! +১ বোনাস চাল — আবার ঘোরান' : `🎲 ${players[playerIdx].name} ৬ পেয়েছে!`,
              'bonus',
              1700
            );
          }

          if (playerIdx === 0) {
            // Immediately allow user to tap Dice with zero dropped taps!
            setPhase('NEED_ROLL');
          } else {
            const pauseTid = window.setTimeout(() => {
              if (!finishedRef.current) setPhase('THINKING');
            }, 340);
            animTimersRef.current.push(pauseTid);
          }
        } else {
          const nextTid = window.setTimeout(() => {
            advanceTurn(getNextActivePlayer(playerIdx));
          }, 220);
          animTimersRef.current.push(nextTid);
        }
      };

      const startTid = window.setTimeout(doNextHop, 80);
      animTimersRef.current.push(startTid);
    },
    [activePlayerIndices, advanceTurn, getNextActivePlayer, onLoss, onWin, payout, players, showBanner]
  );

  // Fair tactical AI turn runner
  useEffect(() => {
    if (phase !== 'THINKING' || turn === 0 || finishedRef.current) return;

    clearTimerList(aiTimersRef);
    const currentTurn = turn;
    const player = players[currentTurn];

    const preRollDelay = getHumanRollDelayMs();
    const spinDuration = 420;

    const tRollStart = window.setTimeout(() => {
      if (finishedRef.current) return;
      setRollingPlayer(currentTurn);
      playDiceRollSound();
      setStatusLog(`${player.name} ডাইস ঘুরাচ্ছে...`);
    }, preRollDelay);

    const tRollStop = window.setTimeout(() => {
      if (finishedRef.current) return;
      const latestTokens = tokensRef.current;
      const roll = rollFairDice();

      setRollingPlayer(null);
      setDice(roll);
      setLastDiceByPlayer((prev) => {
        const next = [...prev];
        next[currentTurn] = roll;
        return next;
      });

      const nextSixCount = roll === 6 ? consecutiveSixesRef.current + 1 : 0;
      consecutiveSixesRef.current = nextSixCount;

      if (roll === 6 && nextSixCount >= 3) {
        setStatusLog(`⚠️ ${player.name} পরপর ৩ বার ৬ পেয়েছে — চাল বাতিল!`);
        pushHistory(`${player.name}: পরপর ৩ ছক্কা (বাতিল)`);
        const tPass = window.setTimeout(() => {
          advanceTurn(getNextActivePlayer(currentTurn));
        }, 760);
        aiTimersRef.current.push(tPass);
        return;
      }

      const movable = getMovableTokens(currentTurn, roll, latestTokens);
      if (movable.length === 0) {
        setStatusLog(`${player.name}: ডাইসে ${roll} উঠেছে (কোনো চাল নেই)`);
        pushHistory(`${player.name}: (${roll}) — চাল নেই`);
        const tPass = window.setTimeout(() => {
          advanceTurn(getNextActivePlayer(currentTurn));
        }, 560);
        aiTimersRef.current.push(tPass);
        return;
      }

      // Smart tactical choice among valid moves (with natural human variation & admin override support)
      const scoredMoves: { token: number; score: number }[] = [];

      for (const tIdx of movable) {
        const curStep = latestTokens[currentTurn][tIdx];
        const nextStep = curStep === -1 ? 0 : curStep + roll;
        let score = nextStep * 1.1;

        if (nextStep === FINISH_STEP) score += 300;
        if (curStep === -1) score += 95;

        // Slight penalty for leaving a safe square unless capturing/finishing
        const curG = getGlobalTrackIndex(currentTurn, curStep);
        if (curG !== null && SAFE_TRACK_INDICES.has(curG)) score -= 14;

        // Check if an opponent is 1-6 steps behind current square (escape danger!)
        if (curG !== null && !SAFE_TRACK_INDICES.has(curG)) {
          for (const p of activePlayerIndices) {
            if (p === currentTurn) continue;
            for (let ot = 0; ot < 4; ot++) {
              const oppG = getGlobalTrackIndex(p, latestTokens[p][ot]);
              if (oppG !== null) {
                const distBehind = (curG - oppG + 52) % 52;
                if (distBehind >= 1 && distBehind <= 6) score += 45;
              }
            }
          }
        }

        const gIdx = getGlobalTrackIndex(currentTurn, nextStep);
        if (gIdx !== null) {
          if (SAFE_TRACK_INDICES.has(gIdx)) score += 65;
          else {
            for (const p of activePlayerIndices) {
              if (p === currentTurn) continue;
              for (let ot = 0; ot < 4; ot++) {
                if (getGlobalTrackIndex(p, latestTokens[p][ot]) === gIdx) {
                  score += 220 + Math.max(0, latestTokens[p][ot]);
                }
              }
            }
          }
        }
        scoredMoves.push({ token: tIdx, score });
      }

      scoredMoves.sort((a, b) => b.score - a.score);
      const adminRate = getRuntimeEffectiveWinRate();
      let bestToken = scoredMoves[0].token;
      if (scoredMoves.length > 1) {
        const casualSlipChance =
          adminRate !== null
            ? Math.min(0.88, Math.max(0.02, (adminRate - 10) / 100))
            : 0.12;
        if (Math.random() < casualSlipChance) {
          bestToken = scoredMoves[Math.min(scoredMoves.length - 1, Math.random() < 0.7 ? 1 : scoredMoves.length - 1)].token;
        }
      }

      const curStep = latestTokens[currentTurn][bestToken];
      const targetStep = curStep === -1 ? 0 : curStep + roll;
      setActiveMove({ playerIdx: currentTurn, tokenIdx: bestToken, targetStep });
      setStatusLog(
        curStep === -1
          ? `${player.name} ৬ পেয়েছে → গুটি #${BN_DIGITS[bestToken]} বের করছে`
          : `${player.name}: (${roll}) → গুটি #${BN_DIGITS[bestToken]} চলছে`
      );

      const decideDelay = getHumanDecisionDelayMs(movable.length);
      const tMove = window.setTimeout(() => {
        executeTokenMove(currentTurn, bestToken, roll, tokensRef.current);
      }, decideDelay);
      aiTimersRef.current.push(tMove);
    }, preRollDelay + spinDuration);

    aiTimersRef.current.push(tRollStart, tRollStop);
    return () => clearTimerList(aiTimersRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, turn]);

  // User Dice Roll handler (supports tap on pod or Spacebar)
  const handleUserRoll = useCallback(() => {
    if (phase !== 'NEED_ROLL' || turn !== 0 || rollingPlayer !== null || finishedRef.current) return;
    clearAutoPick();
    playDiceRollSound();
    setRollingPlayer(0);
    setStatusLog('আপনার ডাইস ঘুরছে...');

    const tid = window.setTimeout(() => {
      if (finishedRef.current) return;
      const roll = rollFairDice();

      setRollingPlayer(null);
      setDice(roll);
      setLastDiceByPlayer((prev) => {
        const next = [...prev];
        next[0] = roll;
        return next;
      });

      const nextSixCount = roll === 6 ? consecutiveSixesRef.current + 1 : 0;
      consecutiveSixesRef.current = nextSixCount;

      if (roll === 6 && nextSixCount >= 3) {
        playErrorSound();
        showBanner('⚠️ পরপর ৩ বার ৬ পড়েছে — এই চাল বাতিল!', 'warn', 1700);
        setStatusLog('⚠️ পরপর ৩ বার ৬ পড়েছে — চাল বাতিল!');
        pushHistory(`${players[0].name}: পরপর ৩ ছক্কা (বাতিল)`);
        const tPass = window.setTimeout(() => {
          advanceTurn(getNextActivePlayer(0));
        }, 900);
        animTimersRef.current.push(tPass);
        return;
      }

      const movable = getMovableTokens(0, roll, tokensRef.current);
      if (movable.length === 0) {
        const allYard = tokensRef.current[0].every((s) => s === -1);
        setStatusLog(
          allYard
            ? `ডাইসে ${roll} উঠেছে — ঘর থেকে বের হতে ৬ লাগবে!`
            : `ডাইসে ${roll} উঠেছে — কোনো বৈধ চাল নেই`
        );
        pushHistory(`${players[0].name}: (${roll}) — চাল নেই`);
        const tPass = window.setTimeout(() => {
          advanceTurn(getNextActivePlayer(0));
        }, 720);
        animTimersRef.current.push(tPass);
        return;
      }

      // Check if all movable tokens sit on the exact same step (e.g. only 1 movable pawn OR all 4 in Yard on 6)
      const distinctSteps = new Set(movable.map((tIdx) => tokensRef.current[0][tIdx]));
      setPhase('PICK_TOKEN');

      if (movable.length === 1 || distinctSteps.size === 1) {
        setStatusLog(
          roll === 6
            ? `ডাইসে ৬! গুটি #${BN_DIGITS[movable[0]]} বের হচ্ছে...`
            : `ডাইসে ${roll}! গুটি #${BN_DIGITS[movable[0]]} এগোচ্ছে...`
        );
        clearAutoPick();
        autoPickTimerRef.current = window.setTimeout(() => {
          autoPickTimerRef.current = null;
          if (!finishedRef.current) {
            executeTokenMove(0, movable[0], roll, tokensRef.current);
          }
        }, 280);
      } else {
        setStatusLog(
          roll === 6
            ? 'ডাইসে ৬ উঠেছে! কোন লাল গুটিটি চালাবেন ট্যাপ করুন'
            : `ডাইসে ${roll} উঠেছে! পছন্দের লাল গুটিতে ট্যাপ করুন`
        );
      }
    }, 420);

    animTimersRef.current.push(tid);
  }, [phase, turn, rollingPlayer, players, advanceTurn, getNextActivePlayer, executeTokenMove, showBanner]);

  // Allow Spacebar roll on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && phase === 'NEED_ROLL' && turn === 0 && rollingPlayer === null) {
        e.preventDefault();
        handleUserRoll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, turn, rollingPlayer, handleUserRoll]);

  const movableUserTokens =
    phase === 'PICK_TOKEN' && turn === 0 && dice !== null ? getMovableTokens(0, dice, tokens) : [];

  const renderedTokens = useMemo(() => {
    const posMap = new Map<string, Array<{ p: number; t: number; row: number; col: number; finished: boolean }>>();
    for (const p of activePlayerIndices) {
      for (let t = 0; t < 4; t++) {
        const step = tokens[p][t];
        const [r, c] = getTokenBoardPos(p, t, step);
        const key = `${r.toFixed(2)},${c.toFixed(2)}`;
        if (!posMap.has(key)) posMap.set(key, []);
        posMap.get(key)!.push({ p, t, row: r, col: c, finished: step >= FINISH_STEP });
      }
    }
    const items: Array<{
      p: number;
      t: number;
      cx: number;
      cy: number;
      scale: number;
      isMovable: boolean;
      isMovingNow: boolean;
      stackTotal: number;
    }> = [];
    posMap.forEach((group) => {
      // Draw non-movable tokens first and movable user tokens on top so they are easy to tap
      const sorted = [...group].sort((a, b) => {
        const aMov = a.p === 0 && movableUserTokens.includes(a.t) ? 1 : 0;
        const bMov = b.p === 0 && movableUserTokens.includes(b.t) ? 1 : 0;
        return aMov - bMov;
      });
      sorted.forEach((item, idx) => {
        const count = sorted.length;
        let dx = 0;
        let dy = 0;
        if (count > 1 && !item.finished) {
          const angle = (idx / count) * Math.PI * 2 - Math.PI / 4;
          const spread = count >= 3 ? 0.25 : 0.21;
          dx = Math.cos(angle) * spread;
          dy = Math.sin(angle) * spread;
        }
        items.push({
          p: item.p,
          t: item.t,
          cx: (item.col + 0.5 + dx) * 30,
          cy: (item.row + 0.5 + dy) * 30,
          scale: item.finished ? 0.62 : count > 1 ? 0.74 : 1,
          isMovable: item.p === 0 && movableUserTokens.includes(item.t),
          isMovingNow: activeMove?.playerIdx === item.p && activeMove?.tokenIdx === item.t,
          stackTotal: count,
        });
      });
    });
    return items;
  }, [tokens, movableUserTokens, activeMove, activePlayerIndices]);

  const handleUserPickToken = (tokenIdx: number) => {
    if (phase !== 'PICK_TOKEN' || turn !== 0 || dice === null) return;
    if (!movableUserTokens.includes(tokenIdx)) return;
    clearAutoPick();
    playClickSound();
    executeTokenMove(0, tokenIdx, dice, tokensRef.current);
  };

  // Player Pod WITH live animated 3D Dice right beside the Player's Avatar & Name
  const PlayerPod = ({ pIdx }: { pIdx: number }) => {
    const p = players[pIdx];
    const isActive = turn === pIdx && phase !== 'FINISHED';
    const isPodRolling = rollingPlayer === pIdx;
    const podDiceVal = isActive && dice !== null ? dice : lastDiceByPlayer[pIdx];
    const homeCount = tokens[pIdx].filter((s) => s === FINISH_STEP).length;
    const canUserRollHere = pIdx === 0 && phase === 'NEED_ROLL' && turn === 0 && rollingPlayer === null;

    const WrapperTag = canUserRollHere ? 'button' : 'div';

    return (
      <WrapperTag
        {...(canUserRollHere ? { type: 'button' as const, onClick: handleUserRoll } : {})}
        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-2xl border-2 text-left transition-all ${
          canUserRollHere
            ? 'bg-gradient-to-r from-amber-500/30 via-emerald-500/20 to-[#0d1e42] border-amber-300 shadow-[0_0_20px_rgba(250,204,21,0.5)] cursor-pointer active:scale-[0.98]'
            : isActive
            ? 'bg-gradient-to-r from-amber-500/20 via-[#17356e] to-[#0d1e42] border-amber-400/90 shadow-[0_0_14px_rgba(251,191,36,0.3)]'
            : 'bg-[#0b1938]/90 border-white/15 opacity-85'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {/* Ludo King Player Avatar Frame */}
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shadow-md border-2 border-white/40 shrink-0 relative"
            style={{ background: `linear-gradient(145deg, ${p.ring}, ${p.fill})` }}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
              <circle cx="12" cy="8.5" r="3.6" fill="#FFFFFF" />
              <path d="M5.5 20c0-3.4 2.9-5.8 6.5-5.8s6.5 2.4 6.5 5.8" fill="#FFFFFF" />
            </svg>
            {p.isUser && (
              <span className="absolute -bottom-1 -right-1 bg-amber-400 text-slate-950 text-[7px] font-black px-1 rounded leading-tight shadow">
                YOU
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[11px] sm:text-xs font-black text-white truncate font-sans">
              {p.name}
            </div>
            <div className="text-[10px] sm:text-[11px] font-bold flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
              <span className="text-amber-200 tabular-nums">🏠 {homeCount}/{TOKENS_TO_WIN}</span>
              {canUserRollHere ? (
                <span className="text-amber-300 font-black">ডাইস ঘোরান!</span>
              ) : isActive ? (
                <span className="text-sky-200">
                  {isPodRolling ? 'ঘুরাচ্ছে...' : dice !== null ? `চাল: ${dice}` : 'খেলছে...'}
                </span>
              ) : (
                <span className="text-slate-400 text-[10px]">অপেক্ষায়</span>
              )}
            </div>
          </div>
        </div>

        {/* 3D Animated Dice */}
        <div className="flex items-center gap-1.5 shrink-0">
          {podDiceVal !== null && isActive && !isPodRolling && (
            <span
              className="px-1.5 py-0.5 rounded-md text-xs font-black text-white shadow tabular-nums"
              style={{ backgroundColor: p.fill }}
            >
              {podDiceVal}
            </span>
          )}
          <DiceGraphic
            value={podDiceVal}
            rolling={isPodRolling}
            active={isActive}
            clickable={canUserRollHere}
            color={p.fill}
          />
        </div>
      </WrapperTag>
    );
  };

  return (
    <div
      className={`w-full h-full text-white flex flex-col p-2 sm:p-3 select-none overflow-hidden ${
        isStar
          ? 'bg-gradient-to-b from-[#064e3b] via-[#032c22] to-[#020817]'
          : 'bg-gradient-to-b from-[#1a3e80] via-[#0e2350] to-[#061028]'
      }`}
    >
      {/* Top Match Bar — always pinned cleanly at top, never overlapped */}
      <div className="relative z-30 flex items-center justify-between gap-2 max-w-xl w-full mx-auto shrink-0 pb-1.5">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 bg-black/45 hover:bg-black/65 border border-white/25 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>লবি</span>
        </button>

        <div className="flex items-center gap-1.5 bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950 px-3 py-1 rounded-xl font-black text-xs shadow-lg border border-amber-200 whitespace-nowrap shrink-0 tabular-nums">
          <Crown className="w-3.5 h-3.5 shrink-0" />
          <span>{isStar ? 'LUDO STAR' : 'LUDO KING'} · ৳{payout}</span>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          aria-label="Toggle Sound"
          className="p-1.5 bg-black/45 hover:bg-black/65 border border-white/25 rounded-xl text-amber-300 cursor-pointer shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
        </button>
      </div>

      {/* Board + Player Pods (Fits cleanly inside viewport without touching Top Bar) */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-evenly gap-1.5 max-w-xl w-full mx-auto overflow-y-auto py-0.5">
        {playerCount === 2 ? (
          <div className="w-full max-w-xs mx-auto shrink-0">
            <PlayerPod pIdx={2} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2 w-full shrink-0">
            <PlayerPod pIdx={1} />
            <PlayerPod pIdx={2} />
          </div>
        )}

        {/* Royal Gold & Wood Bevel Board Frame */}
        <div className="relative w-full max-w-[min(86vw,44dvh,390px)] sm:max-w-[min(48dvh,410px)] aspect-square shrink-0 rounded-2xl p-1.5 sm:p-2 bg-gradient-to-br from-amber-400 via-amber-600 to-amber-900 border-2 border-amber-300/80 shadow-[0_14px_38px_rgba(0,0,0,0.7)]">
          {/* Floating Non-blocking Bonus / Capture / Safe Zone Banner */}
          {banner && (
            <div
              key={banner.id}
              className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-xl text-xs font-black shadow-2xl border whitespace-nowrap flex items-center gap-1.5 animate-in fade-in zoom-in-95 duration-150 ${
                banner.tone === 'capture'
                  ? 'bg-rose-600/95 border-rose-200 text-white'
                  : banner.tone === 'safe'
                  ? 'bg-slate-900/95 border-sky-300 text-sky-200'
                  : banner.tone === 'warn'
                  ? 'bg-red-900/95 border-red-300 text-red-100'
                  : 'bg-gradient-to-r from-amber-400 to-yellow-300 border-white text-slate-950'
              }`}
            >
              {banner.tone === 'safe' ? (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          <div className="w-full h-full bg-white rounded-xl overflow-hidden shadow-inner border border-amber-950/30">
            <svg viewBox="0 0 450 450" className="w-full h-full block touch-none">
              <defs>
                {/* 3D Pawn Gloss Gradients */}
                {PLAYER_THEMES.map((theme, idx) => (
                  <radialGradient key={`pawn-grad-${idx}`} id={`pawnGrad${idx}`} cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor={theme.glow} />
                    <stop offset="45%" stopColor={theme.fill} />
                    <stop offset="100%" stopColor={theme.dark} />
                  </radialGradient>
                ))}
                <linearGradient id="crownGold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="50%" stopColor="#FACC15" />
                  <stop offset="100%" stopColor="#CA8A04" />
                </linearGradient>
              </defs>

              <rect x="0" y="0" width="450" height="450" fill="#FFFFFF" />

              {/* 15x15 Track & Home Lanes */}
              {Array.from({ length: 15 }).map((_, r) =>
                Array.from({ length: 15 }).map((__, c) => {
                  if ((r < 6 && c < 6) || (r < 6 && c > 8) || (r > 8 && c < 6) || (r > 8 && c > 8)) return null;
                  if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return null;

                  let cellFill = '#FFFFFF';
                  let isStartStar = false;
                  let isNeutralStar = false;
                  let arrowDir: 'up' | 'down' | 'left' | 'right' | null = null;
                  let arrowColor = '#FFFFFF';

                  // 4 Colored Start Squares (also Safe Zones) with directional start arrow
                  if (r === 13 && c === 6) {
                    cellFill = '#E11D48';
                    isStartStar = true;
                  } else if (r === 6 && c === 1) {
                    cellFill = '#16A34A';
                    isStartStar = true;
                  } else if (r === 1 && c === 8) {
                    cellFill = '#EAB308';
                    isStartStar = true;
                  } else if (r === 8 && c === 13) {
                    cellFill = '#2563EB';
                    isStartStar = true;
                  }
                  // 4 Home-Lane Stretches
                  else if (c === 7 && r >= 9 && r <= 13) cellFill = '#E11D48';
                  else if (r === 7 && c >= 1 && c <= 5) cellFill = '#16A34A';
                  else if (c === 7 && r >= 1 && r <= 5) cellFill = '#EAB308';
                  else if (r === 7 && c >= 9 && c <= 13) cellFill = '#2563EB';
                  // 4 Neutral Safe Star Squares
                  else if (
                    (r === 2 && c === 6) ||
                    (r === 6 && c === 12) ||
                    (r === 12 && c === 8) ||
                    (r === 8 && c === 2)
                  ) {
                    cellFill = '#E2E8F0';
                    isNeutralStar = true;
                  }
                  // 4 Home-Entry Turn Arrows (Ludo King signature arrows pointing into home stretch)
                  else if (r === 14 && c === 7) {
                    arrowDir = 'up';
                    arrowColor = '#E11D48';
                  } else if (r === 7 && c === 0) {
                    arrowDir = 'right';
                    arrowColor = '#16A34A';
                  } else if (r === 0 && c === 7) {
                    arrowDir = 'down';
                    arrowColor = '#EAB308';
                  } else if (r === 7 && c === 14) {
                    arrowDir = 'left';
                    arrowColor = '#2563EB';
                  }

                  const cx = c * 30 + 15;
                  const cy = r * 30 + 15;
                  const isHomeLane =
                    (c === 7 && r >= 9 && r <= 13) ||
                    (r === 7 && c >= 1 && c <= 5) ||
                    (c === 7 && r >= 1 && r <= 5) ||
                    (r === 7 && c >= 9 && c <= 13);

                  return (
                    <g key={`${r}-${c}`}>
                      <rect
                        x={c * 30}
                        y={r * 30}
                        width="30"
                        height="30"
                        fill={cellFill}
                        stroke={isHomeLane ? 'rgba(255,255,255,0.6)' : '#94A3B8'}
                        strokeWidth="1"
                      />
                      {(isStartStar || isNeutralStar) && (
                        <polygon
                          points={buildStarPoints(cx, cy, 10.5, 4.5)}
                          fill={isStartStar ? 'rgba(255,255,255,0.92)' : '#64748B'}
                          stroke={isStartStar ? 'rgba(15,23,42,0.22)' : '#334155'}
                          strokeWidth="0.9"
                        />
                      )}
                      {arrowDir && (
                        <path
                          d={
                            arrowDir === 'up'
                              ? `M ${cx} ${cy - 8} L ${cx + 6.5} ${cy} L ${cx + 2.5} ${cy} L ${cx + 2.5} ${cy + 8} L ${cx - 2.5} ${cy + 8} L ${cx - 2.5} ${cy} L ${cx - 6.5} ${cy} Z`
                              : arrowDir === 'down'
                              ? `M ${cx} ${cy + 8} L ${cx + 6.5} ${cy} L ${cx + 2.5} ${cy} L ${cx + 2.5} ${cy - 8} L ${cx - 2.5} ${cy - 8} L ${cx - 2.5} ${cy} L ${cx - 6.5} ${cy} Z`
                              : arrowDir === 'right'
                              ? `M ${cx + 8} ${cy} L ${cx} ${cy - 6.5} L ${cx} ${cy - 2.5} L ${cx - 8} ${cy - 2.5} L ${cx - 8} ${cy + 2.5} L ${cx} ${cy + 2.5} L ${cx} ${cy + 6.5} Z`
                              : `M ${cx - 8} ${cy} L ${cx} ${cy - 6.5} L ${cx} ${cy - 2.5} L ${cx + 8} ${cy - 2.5} L ${cx + 8} ${cy + 2.5} L ${cx} ${cy + 2.5} L ${cx} ${cy + 6.5} Z`
                          }
                          fill={arrowColor}
                        />
                      )}
                    </g>
                  );
                })
              )}

              {/* 4 Corner Home Yards (Ludo King Glossy Framed Arenas) */}
              {[
                { x: 0, y: 0, fill: '#16A34A', stroke: '#14532D' },       // Green TL
                { x: 270, y: 0, fill: '#EAB308', stroke: '#854D0E' },     // Yellow TR
                { x: 0, y: 270, fill: '#E11D48', stroke: '#881337' },     // Red BL
                { x: 270, y: 270, fill: '#2563EB', stroke: '#1E3A8A' },   // Blue BR
              ].map((yard, idx) => (
                <g key={`yard-${idx}`}>
                  <rect
                    x={yard.x}
                    y={yard.y}
                    width="180"
                    height="180"
                    fill={yard.fill}
                    stroke={yard.stroke}
                    strokeWidth="2.5"
                  />
                  <rect
                    x={yard.x + 24}
                    y={yard.y + 24}
                    width="132"
                    height="132"
                    rx="18"
                    fill="#FFFFFF"
                    stroke={yard.stroke}
                    strokeWidth="2"
                  />
                </g>
              ))}

              {/* Recessed Circular Token Pads inside each Yard */}
              {YARD_COORDS.map((coords, pIdx) =>
                coords.map(([r, c], tIdx) => (
                  <g key={`pad-${pIdx}-${tIdx}`}>
                    <circle
                      cx={(c + 0.5) * 30}
                      cy={(r + 0.5) * 30}
                      r="17"
                      fill={PLAYER_THEMES[pIdx].fill}
                      stroke={PLAYER_THEMES[pIdx].dark}
                      strokeWidth="2"
                    />
                    <circle
                      cx={(c + 0.5) * 30}
                      cy={(r + 0.5) * 30}
                      r="12"
                      fill={PLAYER_THEMES[pIdx].light}
                    />
                  </g>
                ))
              )}

              {/* Center Home Crown Triangles + Golden Ludo King Crown */}
              <polygon points="180,180 225,225 180,270" fill="#16A34A" stroke="#1E293B" strokeWidth="1.5" />
              <polygon points="180,180 270,180 225,225" fill="#EAB308" stroke="#1E293B" strokeWidth="1.5" />
              <polygon points="270,180 270,270 225,225" fill="#2563EB" stroke="#1E293B" strokeWidth="1.5" />
              <polygon points="180,270 270,270 225,225" fill="#E11D48" stroke="#1E293B" strokeWidth="1.5" />
              {/* Center Crown Medallion */}
              <circle cx="225" cy="225" r="15" fill="#0F172A" stroke="#FACC15" strokeWidth="2" />
              <path
                d="M216 229l2-9 4.2 3.5L225 218l2.8 5.5L232 220l2 9h-18z"
                fill="url(#crownGold)"
                stroke="#78350F"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />

              {/* Hopping Step Trail Glow */}
              {trailPos && (
                <rect
                  x={trailPos[1] * 30 + 2}
                  y={trailPos[0] * 30 + 2}
                  width="26"
                  height="26"
                  rx="6"
                  fill="rgba(250, 204, 21, 0.4)"
                  stroke="#F59E0B"
                  strokeWidth="2.2"
                />
              )}

              {/* Capture Burst Effect */}
              {captureFlash && (
                <g transform={`translate(${(captureFlash[1] + 0.5) * 30}, ${(captureFlash[0] + 0.5) * 30})`}>
                  <circle r="24" fill="rgba(225, 29, 72, 0.35)" className="animate-ping" />
                  <circle r="14" fill="rgba(250, 204, 21, 0.85)" />
                  <path
                    d="M-8,-8 L8,8 M8,-8 L-8,8"
                    stroke="#FFFFFF"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                </g>
              )}

              {/* All Active 3D Ludo King Pawn/Pin Tokens */}
              {renderedTokens.map(({ p, t, cx, cy, scale, isMovable, isMovingNow }) => (
                <g
                  key={`token-${p}-${t}`}
                  transform={`translate(${cx}, ${cy}) scale(${scale})`}
                  onClick={() => {
                    if (isMovable) handleUserPickToken(t);
                  }}
                  className={isMovable ? 'cursor-pointer' : ''}
                >
                  {/* Generous invisible tap area for movable tokens */}
                  {isMovable && <circle r="22" fill="transparent" />}

                  {/* Ludo King Golden Pulsing Halo under movable or moving pawn */}
                  {(isMovable || isMovingNow) && (
                    <>
                      <circle
                        r="18"
                        fill="none"
                        stroke={isMovingNow ? '#38BDF8' : '#FACC15'}
                        strokeWidth="3"
                        className="animate-ping"
                      />
                      <circle
                        r="14.5"
                        fill="rgba(250, 204, 21, 0.25)"
                        stroke={isMovingNow ? '#0284C7' : '#F59E0B'}
                        strokeWidth="2.2"
                      />
                    </>
                  )}

                  {/* Ground Drop Shadow */}
                  <ellipse cx="0" cy="7" rx="10" ry="5" fill="rgba(15,23,42,0.42)" />

                  {/* Ludo King 3D Teardrop/Pin Pawn Silhouette (lifted slightly when movable) */}
                  <g transform={isMovable ? 'translate(0, -3.5)' : undefined}>
                    {/* Outer Base Ring */}
                    <circle
                      cx="0"
                      cy="2"
                      r="10.5"
                      fill="#FFFFFF"
                      stroke={PLAYER_THEMES[p].dark}
                      strokeWidth="1.6"
                    />
                    {/* Pin Body */}
                    <path
                      d="M -8.5 1.5 C -8.5 -5, -5.5 -12.5, 0 -13.5 C 5.5 -12.5, 8.5 -5, 8.5 1.5 C 8.5 6.5, 4.8 9, 0 9 C -4.8 9, -8.5 6.5, -8.5 1.5 Z"
                      fill={`url(#pawnGrad${p})`}
                      stroke="#FFFFFF"
                      strokeWidth="1.7"
                    />
                    {/* Inner Glossy Top Dome */}
                    <circle
                      cx="0"
                      cy="-4.5"
                      r="4.8"
                      fill={PLAYER_THEMES[p].fill}
                      stroke="#FFFFFF"
                      strokeWidth="1.3"
                    />
                    {/* Specular Highlight */}
                    <circle cx="-1.6" cy="-6.2" r="1.4" fill="rgba(255,255,255,0.85)" />
                    {/* Crisp Bengali Token Number */}
                    <text
                      y="5.2"
                      textAnchor="middle"
                      fontSize="7.5"
                      fontWeight="900"
                      fill="#FFFFFF"
                      style={{ pointerEvents: 'none' }}
                    >
                      {BN_DIGITS[t]}
                    </text>
                  </g>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Bottom Player Pods */}
        {playerCount === 2 ? (
          <div className="w-full max-w-xs mx-auto shrink-0">
            <PlayerPod pIdx={0} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2 w-full shrink-0">
            <PlayerPod pIdx={0} />
            <PlayerPod pIdx={3} />
          </div>
        )}
      </div>

      {/* Match Result Overlay */}
      {phase === 'FINISHED' && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-5">
          <div className="bg-gradient-to-b from-[#1e3a8a] to-[#0f172a] border-2 border-amber-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <Crown className={`w-12 h-12 mx-auto ${winnerIdx === 0 ? 'text-amber-400 animate-bounce' : 'text-slate-400'}`} />
            <div className={`text-2xl font-black ${winnerIdx === 0 ? 'text-amber-300' : 'text-rose-400'}`}>
              {winnerIdx === 0 ? `${isStar ? 'LUDO STAR' : 'LUDO KING'} জয়!` : `${players[winnerIdx ?? 1].name} জয়ী!`}
            </div>
            <p className="text-sm font-bold text-slate-200">{statusLog}</p>
            <div className="flex gap-2 justify-center pt-1">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onPlayAgain();
                }}
                className="px-5 py-3 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                <span>নতুন ম্যাচ</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer whitespace-nowrap"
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
