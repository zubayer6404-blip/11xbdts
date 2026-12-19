import React, { useState, useEffect, useRef, useMemo } from 'react';
import { RefreshCw, Trophy, LogOut, Crown, Volume2, VolumeX } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playBounceSound,
  playCoinCollectSound,
  getIsMuted,
  setMuted,
} from '../../utils/audio';
import { pickEnglishGamerOpponents, toEnglishGamerHandle } from '../../utils/players';
import { drawWinOutcomeByRate, getRuntimeEffectiveWinRate } from '../../utils/winRate';
import carromArenaBg from '../../assets/images/carrom_arena_bg_1795241338917.jpg';

interface CarromGameProps {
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

type CoinType = 'white' | 'black' | 'queen' | 'striker';

interface Puck {
  id: number;
  type: CoinType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  pocketed: boolean;
}

type SeatKey = 'USER' | 'OPP' | 'PARTNER' | 'OPP_2';
type TeamKey = 'USER' | 'OPP';
type QueenStatus = 'ON_BOARD' | 'PENDING' | 'COVERED';

const W = 460;
const H = 460;
const RAIL = 30;
const POCKET_R = 20.5;
const COIN_R = 10.2;
const STRIKER_R = 13.8;
const USER_BASE_Y = H - RAIL - 48;
const OPP_BASE_Y = RAIL + 48;
const LEFT_BASE_X = RAIL + 48;
const RIGHT_BASE_X = W - RAIL - 48;
const BASE_LEFT = RAIL + 56;
const BASE_RIGHT = W - RAIL - 56;
const TARGET_MATCH_SCORE = 29;
const CARROM_CYCLE_STORAGE_KEY = 'probashi_carrom_cycle_v1';

function getSeatTeam(seat: SeatKey): TeamKey {
  return seat === 'USER' || seat === 'PARTNER' ? 'USER' : 'OPP';
}

function getSeatBaseline(
  seat: SeatKey,
  playerCount: 2 | 4
): { axis: 'H' | 'V'; coord: number } {
  if (seat === 'USER') return { axis: 'H', coord: USER_BASE_Y };
  if (seat === 'PARTNER') return { axis: 'H', coord: OPP_BASE_Y };
  if (seat === 'OPP_2') return { axis: 'V', coord: RIGHT_BASE_X };
  return playerCount === 4
    ? { axis: 'V', coord: LEFT_BASE_X }
    : { axis: 'H', coord: OPP_BASE_Y };
}

// Default ~25% win rate (1 in 4); honors Admin global or per-user win-rate override when set
function drawCarromFavorability(): boolean {
  const adminRate = getRuntimeEffectiveWinRate();
  if (adminRate !== null) {
    return drawWinOutcomeByRate(adminRate, 'carrom', 0.25);
  }
  try {
    const raw = localStorage.getItem(CARROM_CYCLE_STORAGE_KEY);
    let bag: boolean[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(bag) || bag.length === 0) {
      bag = [true, false, false, false].sort(() => Math.random() - 0.5);
    }
    const next = Boolean(bag.shift());
    localStorage.setItem(CARROM_CYCLE_STORAGE_KEY, JSON.stringify(bag));
    return next;
  } catch {
    return Math.random() < 0.25;
  }
}

const POCKETS = [
  { x: RAIL + 15, y: RAIL + 15 },
  { x: W - RAIL - 15, y: RAIL + 15 },
  { x: RAIL + 15, y: H - RAIL - 15 },
  { x: W - RAIL - 15, y: H - RAIL - 15 },
];

function createStandardCarromRack(strikerY: number): Puck[] {
  const cx = W / 2;
  const cy = H / 2;
  const d1 = COIN_R * 2 + 1.1;
  const pucks: Puck[] = [
    {
      id: 0,
      type: 'striker',
      x: cx,
      y: strikerY,
      vx: 0,
      vy: 0,
      r: STRIKER_R,
      pocketed: false,
    },
    {
      id: 99,
      type: 'queen',
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      r: COIN_R,
      pocketed: false,
    },
  ];

  // Inner ring: 6 coins (3 white, 3 black alternating)
  let nextId = 1;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    pucks.push({
      id: nextId++,
      type: i % 2 === 0 ? 'white' : 'black',
      x: cx + Math.cos(a) * d1,
      y: cy + Math.sin(a) * d1,
      vx: 0,
      vy: 0,
      r: COIN_R,
      pocketed: false,
    });
  }

  // Outer ring: 12 coins (6 white, 6 black) -> Total 9 White, 9 Black, 1 Queen
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 - Math.PI / 2;
    const isCorner = i % 2 === 0;
    const dist = isCorner ? d1 * 2 : d1 * Math.sqrt(3);
    const type: CoinType = isCorner ? (i % 4 === 0 ? 'white' : 'black') : i % 4 === 1 ? 'white' : 'black';
    pucks.push({
      id: nextId++,
      type,
      x: cx + Math.cos(a) * dist,
      y: cy + Math.sin(a) * dist,
      vx: 0,
      vy: 0,
      r: COIN_R,
      pocketed: false,
    });
  }

  return pucks;
}

function isStrikerOverlapping(x: number, y: number, pucks: Puck[]): boolean {
  for (const p of pucks) {
    if (p.pocketed || p.type === 'striker') continue;
    if (Math.hypot(x - p.x, y - p.y) < STRIKER_R + p.r + 1.5) {
      return true;
    }
  }
  return false;
}

function findNearestValidStrikerX(preferredX: number, y: number, pucks: Puck[]): number {
  const clamped = Math.max(BASE_LEFT, Math.min(BASE_RIGHT, preferredX));
  if (!isStrikerOverlapping(clamped, y, pucks)) return clamped;
  for (let offset = 4; offset <= BASE_RIGHT - BASE_LEFT; offset += 4) {
    if (clamped + offset <= BASE_RIGHT && !isStrikerOverlapping(clamped + offset, y, pucks)) {
      return clamped + offset;
    }
    if (clamped - offset >= BASE_LEFT && !isStrikerOverlapping(clamped - offset, y, pucks)) {
      return clamped - offset;
    }
  }
  return clamped;
}

function findNearestValidStrikerPos(
  axis: 'H' | 'V',
  fixedCoord: number,
  preferredSlide: number,
  pucks: Puck[]
): { x: number; y: number } {
  const clamped = Math.max(BASE_LEFT, Math.min(BASE_RIGHT, preferredSlide));
  const check = (s: number) =>
    axis === 'H'
      ? isStrikerOverlapping(s, fixedCoord, pucks)
      : isStrikerOverlapping(fixedCoord, s, pucks);

  let best = clamped;
  if (check(clamped)) {
    for (let offset = 4; offset <= BASE_RIGHT - BASE_LEFT; offset += 4) {
      if (clamped + offset <= BASE_RIGHT && !check(clamped + offset)) {
        best = clamped + offset;
        break;
      }
      if (clamped - offset >= BASE_LEFT && !check(clamped - offset)) {
        best = clamped - offset;
        break;
      }
    }
  }
  return axis === 'H' ? { x: best, y: fixedCoord } : { x: fixedCoord, y: best };
}

function computeSafeSlideX(currentX: number, desiredX: number, y: number, pucks: Puck[]): number {
  const clamped = Math.max(BASE_LEFT, Math.min(BASE_RIGHT, desiredX));
  if (!isStrikerOverlapping(clamped, y, pucks)) {
    return clamped;
  }
  const step = clamped > currentX ? -2 : 2;
  const maxSteps = Math.ceil(Math.abs(clamped - currentX) / 2);
  for (let i = 1; i <= maxSteps; i++) {
    const testX = clamped + step * i;
    if (!isStrikerOverlapping(testX, y, pucks)) {
      return Math.max(BASE_LEFT, Math.min(BASE_RIGHT, testX));
    }
  }
  return currentX;
}

function findFreeCenterSpot(pucks: Puck[]): { x: number; y: number } {
  const cx = W / 2;
  const cy = H / 2;
  const active = pucks.filter((p) => !p.pocketed && p.type !== 'striker');
  const clear = (x: number, y: number) => active.every((p) => Math.hypot(x - p.x, y - p.y) >= COIN_R * 2 + 1.2);
  if (clear(cx, cy)) return { x: cx, y: cy };
  for (let rad = COIN_R * 2 + 2; rad <= 120; rad += 6) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      const tx = cx + Math.cos(a) * rad;
      const ty = cy + Math.sin(a) * rad;
      if (clear(tx, ty)) return { x: tx, y: ty };
    }
  }
  return { x: cx, y: cy };
}

function hasLineClearance(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  ignoreIds: Set<number>,
  pucks: Puck[],
  clearanceRadius: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return true;
  const ux = dx / len;
  const uy = dy / len;

  for (const p of pucks) {
    if (p.pocketed || p.type === 'striker' || ignoreIds.has(p.id)) continue;
    const vx = p.x - x1;
    const vy = p.y - y1;
    const proj = vx * ux + vy * uy;
    if (proj <= 0 || proj >= len) continue;
    const perp = Math.abs(vx * uy - vy * ux);
    if (perp < clearanceRadius + p.r - 1.5) return false;
  }
  return true;
}

export const CarromGame: React.FC<CarromGameProps> = ({
  gameTitle,
  playerName = 'Player_01',
  playerCount = 2,
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isFavorableMatch = useMemo(() => drawCarromFavorability(), [roundNumber]);
  const userHandle = useMemo(() => toEnglishGamerHandle(playerName), [playerName]);
  const opponents = useMemo(() => pickEnglishGamerOpponents(3), [roundNumber]);
  const payout = Math.round(entryFee * multiplier);

  const seatOrder: SeatKey[] = useMemo(
    () => (playerCount === 4 ? ['USER', 'OPP', 'PARTNER', 'OPP_2'] : ['USER', 'OPP']),
    [playerCount]
  );

  const getSeatName = (seat: SeatKey): string => {
    if (seat === 'USER') return userHandle;
    if (seat === 'OPP') return opponents[0].name;
    if (seat === 'PARTNER') return opponents[1].name;
    return opponents[2].name;
  };

  const getNextSeat = (seat: SeatKey): SeatKey => {
    const idx = seatOrder.indexOf(seat);
    return seatOrder[(idx + 1) % seatOrder.length];
  };

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pucksRef = useRef<Puck[]>(createStandardCarromRack(USER_BASE_Y));

  const [boardNum, setBoardNum] = useState<number>(1);
  const [boardBreaker, setBoardBreaker] = useState<SeatKey>('USER');
  const [turn, setTurn] = useState<SeatKey>('USER');
  const [isMoving, setIsMoving] = useState<boolean>(false);
  const [userScore, setUserScore] = useState<number>(0);
  const [oppScore, setOppScore] = useState<number>(0);
  const [queenStatus, setQueenStatus] = useState<QueenStatus>('ON_BOARD');
  const [queenHolder, setQueenHolder] = useState<SeatKey | null>(null);
  const [remWhite, setRemWhite] = useState<number>(9);
  const [remBlack, setRemBlack] = useState<number>(9);
  const [boardSummary, setBoardSummary] = useState<{
    winner: TeamKey;
    points: number;
    detail: string;
  } | null>(null);
  const [gameOver, setGameOver] = useState<'WIN' | 'LOSS' | null>(null);
  const [muted, setMutedState] = useState<boolean>(() => getIsMuted());
  const [statusMsg, setStatusMsg] = useState<string>(
    playerCount === 4
      ? '২v২ ক্যারাম শুরু! আপনার গুটি সাদা — স্ট্রাইকারে চাপ দিয়ে সরিয়ে শট মারুন'
      : 'আপনার প্রথম হিট! আপনার গুটি সাদা — স্ট্রাইকারে চাপ দিয়ে সরিয়ে টেনে শট মারুন'
  );

  // Pointer gesture state
  const gestureModeRef = useRef<'NONE' | 'SLIDE' | 'AIM'>('NONE');
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const dragCurrentRef = useRef<{ x: number; y: number } | null>(null);
  const userStrikerXRef = useRef<number>(W / 2);
  const oppActionRef = useRef<{
    stage: 'IDLE' | 'SLIDING' | 'AIMING';
    axis: 'H' | 'V';
    fixedCoord: number;
    slideStart: number;
    slideTarget: number;
    slideStartMs: number;
    slideDurationMs: number;
    aimStartMs: number;
    aimDurationMs: number;
    aimPower: number;
  }>({
    stage: 'IDLE',
    axis: 'H',
    fixedCoord: OPP_BASE_Y,
    slideStart: W / 2,
    slideTarget: W / 2,
    slideStartMs: 0,
    slideDurationMs: 600,
    aimStartMs: 0,
    aimDurationMs: 700,
    aimPower: 12,
  });
  const aiTimersRef = useRef<number[]>([]);

  const stateRef = useRef({
    boardNum,
    boardBreaker,
    turn,
    isMoving,
    userScore,
    oppScore,
    queenStatus,
    queenHolder,
    gameOver,
    boardSummary,
  });
  stateRef.current = {
    boardNum,
    boardBreaker,
    turn,
    isMoving,
    userScore,
    oppScore,
    queenStatus,
    queenHolder,
    gameOver,
    boardSummary,
  };

  // Whoever's team breaks on the current board gets WHITE coins
  const breakerTeam: TeamKey = getSeatTeam(boardBreaker);
  const userColor: 'white' | 'black' = breakerTeam === 'USER' ? 'white' : 'black';
  const oppColor: 'white' | 'black' = breakerTeam === 'USER' ? 'black' : 'white';

  const clearAiTimers = () => {
    aiTimersRef.current.forEach((id) => window.clearTimeout(id));
    aiTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearAiTimers();
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) playClickSound();
  };

  const syncRemainingCounts = () => {
    const pucks = pucksRef.current;
    setRemWhite(pucks.filter((p) => p.type === 'white' && !p.pocketed).length);
    setRemBlack(pucks.filter((p) => p.type === 'black' && !p.pocketed).length);
  };

  const returnCoinToCenter = (type: CoinType): boolean => {
    const candidate = pucksRef.current.find((p) => p.type === type && p.pocketed);
    if (!candidate) return false;
    const spot = findFreeCenterSpot(pucksRef.current);
    candidate.pocketed = false;
    candidate.x = spot.x;
    candidate.y = spot.y;
    candidate.vx = 0;
    candidate.vy = 0;
    return true;
  };

  const startNextBoard = (nextBoard: number, nextBreaker: SeatKey) => {
    clearAiTimers();
    const { axis, coord } = getSeatBaseline(nextBreaker, playerCount);
    const startY = axis === 'H' ? coord : W / 2;
    pucksRef.current = createStandardCarromRack(startY);
    const striker = pucksRef.current.find((p) => p.type === 'striker');
    if (striker && axis === 'V') {
      striker.x = coord;
      striker.y = H / 2;
    }
    userStrikerXRef.current = W / 2;
    setBoardNum(nextBoard);
    setBoardBreaker(nextBreaker);
    setTurn(nextBreaker);
    setQueenStatus('ON_BOARD');
    setQueenHolder(null);
    setRemWhite(9);
    setRemBlack(9);
    setBoardSummary(null);
    setIsMoving(false);
    const breakerName = getSeatName(nextBreaker);
    setStatusMsg(
      nextBreaker === 'USER'
        ? `বোর্ড #${nextBoard}: আপনি হিট করবেন (আপনার গুটি সাদা)!`
        : `বোর্ড #${nextBoard}: ${breakerName} হিট করবে (সাদা গুটি)...`
    );
  };

  const settleShotRef = useRef<
    (whites: number, blacks: number, queenPocketed: boolean, strikerFouled: boolean) => void
  >(() => {});

  settleShotRef.current = (whites: number, blacks: number, queenPocketed: boolean, strikerFouled: boolean) => {
    const st = stateRef.current;
    const shooter = st.turn;
    const shooterTeam = getSeatTeam(shooter);
    const stBreakerTeam = getSeatTeam(st.boardBreaker);
    const shooterColor: 'white' | 'black' =
      shooterTeam === stBreakerTeam ? 'white' : 'black';
    const nextSeat = getNextSeat(shooter);
    const shooterName = getSeatName(shooter);
    const nextSeatName = getSeatName(nextSeat);

    const myCoinsHit = shooterColor === 'white' ? whites : blacks;

    let nextQueenStatus: QueenStatus = st.queenStatus;
    let nextQueenHolder: SeatKey | null = st.queenHolder;
    let keepTurn = false;
    let msg = '';

    // 1. Handle Queen Cover & Foul Penalties strictly by Carrom rules
    if (st.queenStatus === 'PENDING' && st.queenHolder === shooter) {
      if (!strikerFouled && myCoinsHit > 0) {
        nextQueenStatus = 'COVERED';
        nextQueenHolder = shooter;
        keepTurn = true;
        msg = `👑 ${shooterName} রেড কভার করেছে! (+৩ বোনাস সুরক্ষিত)`;
      } else {
        returnCoinToCenter('queen');
        nextQueenStatus = 'ON_BOARD';
        nextQueenHolder = null;
        keepTurn = false;
        if (strikerFouled) returnCoinToCenter(shooterColor);
        msg = `⚠️ ${shooterName} রেড কভার করতে পারেনি — রেড মাঝখানে ফিরে গেছে!`;
      }
    } else if (queenPocketed) {
      if (strikerFouled) {
        returnCoinToCenter('queen');
        returnCoinToCenter(shooterColor);
        nextQueenStatus = 'ON_BOARD';
        nextQueenHolder = null;
        keepTurn = false;
        msg = `❌ স্ট্রাইকার ফাউল! রেড ও ১টি গুটি মাঝখানে ফেরত গেছে`;
      } else if (myCoinsHit > 0) {
        nextQueenStatus = 'COVERED';
        nextQueenHolder = shooter;
        keepTurn = true;
        msg = `👑 দারুণ! ${shooterName} রেড পকেট ও কভার একসাথে করেছে!`;
      } else {
        nextQueenStatus = 'PENDING';
        nextQueenHolder = shooter;
        keepTurn = true;
        msg =
          shooter === 'USER'
            ? '👑 রেড পকেটে! এখন কভার দিতে আপনার রঙের একটি গুটি ফেলুন'
            : `👑 ${shooterName} রেড ফেলেছে — কভার শট নিচ্ছে...`;
      }
    } else {
      if (strikerFouled) {
        const returned = returnCoinToCenter(shooterColor);
        keepTurn = false;
        msg = returned
          ? `❌ ${shooterName} স্ট্রাইকার ফাউল! ১টি গুটি ফেরত, চাল বদল`
          : `❌ ${shooterName} স্ট্রাইকার ফাউল! চাল বদল`;
      } else if (myCoinsHit > 0) {
        keepTurn = true;
        msg =
          shooter === 'USER'
            ? `🔥 দুর্দান্ত শট! নিজের গুটি পড়েছে — আবার আপনার চাল`
            : `${shooterName} নিজের গুটি ফেলেছে — আবার তার চাল`;
      } else {
        keepTurn = false;
        msg =
          nextSeat === 'USER'
            ? `আপনার পালা! স্ট্রাইকারে চাপ দিয়ে সরিয়ে টেনে শট মারুন`
            : `${shooterName}-এর শট শেষ — এখন ${nextSeatName}-এর চাল`;
      }
    }

    setQueenStatus(nextQueenStatus);
    setQueenHolder(nextQueenHolder);
    syncRemainingCounts();

    // 2. Check Board Completion (either team cleared all 9 of their own color coins)
    const whiteLeft = pucksRef.current.filter((p) => p.type === 'white' && !p.pocketed).length;
    const blackLeft = pucksRef.current.filter((p) => p.type === 'black' && !p.pocketed).length;
    const userLeft = stBreakerTeam === 'USER' ? whiteLeft : blackLeft;
    const oppLeft = stBreakerTeam === 'USER' ? blackLeft : whiteLeft;

    let boardWinner: TeamKey | null = null;
    let boardPoints = 0;
    let boardDetail = '';

    if (userLeft === 0 || oppLeft === 0) {
      const finisher: TeamKey = userLeft === 0 && oppLeft === 0 ? shooterTeam : userLeft === 0 ? 'USER' : 'OPP';
      const finisherOther: TeamKey = finisher === 'USER' ? 'OPP' : 'USER';
      const otherLeft = finisher === 'USER' ? oppLeft : userLeft;
      const queenHolderTeam = nextQueenHolder ? getSeatTeam(nextQueenHolder) : null;

      if (nextQueenStatus === 'ON_BOARD') {
        boardWinner = finisherOther;
        boardPoints = 3;
        boardDetail = `${shooterName} রেড কভার না করেই শেষ গুটি ফেলায় বিপক্ষ পেল ৩ পয়েন্ট`;
      } else if (nextQueenStatus === 'PENDING') {
        if (nextQueenHolder === shooter) {
          boardWinner = finisher;
          boardPoints = otherLeft + 3;
          boardDetail = `বিপক্ষের ${otherLeft} গুটি + রেড ৩ পয়েন্ট`;
        } else {
          returnCoinToCenter('queen');
          boardWinner = finisherOther;
          boardPoints = 3;
          boardDetail = `রেড কভার না হওয়ায় বিপক্ষ পেল ৩ পয়েন্ট`;
        }
      } else {
        boardWinner = finisher;
        const queenBonus = queenHolderTeam === finisher ? 3 : 0;
        boardPoints = otherLeft + queenBonus;
        boardDetail =
          queenBonus > 0
            ? `বিপক্ষের অবশিষ্ট ${otherLeft} গুটি + রেড কভার ৩ পয়েন্ট`
            : `বিপক্ষের অবশিষ্ট ${otherLeft} গুটি`;
      }
    }

    if (boardWinner) {
      const newUserTotal = boardWinner === 'USER' ? st.userScore + boardPoints : st.userScore;
      const newOppTotal = boardWinner === 'OPP' ? st.oppScore + boardPoints : st.oppScore;
      setUserScore(newUserTotal);
      setOppScore(newOppTotal);
      setStatusMsg(`🏁 বোর্ড #${st.boardNum} সমাপ্ত (+${boardPoints} পয়েন্ট)!`);

      if (newUserTotal >= TARGET_MATCH_SCORE || newOppTotal >= TARGET_MATCH_SCORE) {
        const won = newUserTotal >= TARGET_MATCH_SCORE;
        setGameOver(won ? 'WIN' : 'LOSS');
        if (won) {
          playSuccessSound();
          try {
            confetti({ particleCount: 110, spread: 80, origin: { y: 0.65 } });
          } catch {}
          onWin(payout);
        } else {
          playErrorSound();
          onLoss();
        }
        return;
      }

      if (boardWinner === 'USER') playSuccessSound();
      else playErrorSound();

      setBoardSummary({
        winner: boardWinner,
        points: boardPoints,
        detail: boardDetail,
      });

      const nextBoard = st.boardNum + 1;
      const nextBreaker = getNextSeat(st.boardBreaker);
      const tid = window.setTimeout(() => {
        startNextBoard(nextBoard, nextBreaker);
      }, 2400);
      aiTimersRef.current.push(tid);
      return;
    }

    // 3. Continue current board with next turn
    const nextTurn: SeatKey = keepTurn ? shooter : nextSeat;
    const { axis: nextAxis, coord: nextCoord } = getSeatBaseline(nextTurn, playerCount);
    const striker = pucksRef.current.find((p) => p.type === 'striker');
    if (striker) {
      striker.pocketed = false;
      const preferred = nextTurn === 'USER' ? userStrikerXRef.current : W / 2;
      const validPos = findNearestValidStrikerPos(nextAxis, nextCoord, preferred, pucksRef.current);
      striker.x = validPos.x;
      striker.y = validPos.y;
      striker.vx = 0;
      striker.vy = 0;
      if (nextTurn === 'USER') userStrikerXRef.current = validPos.x;
    }

    setTurn(nextTurn);
    setStatusMsg(msg);
  };

  // Main Canvas Physics & Render Loop
  useEffect(() => {
    let rafId = 0;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    let wasMoving = false;
    let shotWhites = 0;
    let shotBlacks = 0;
    let shotQueen = false;
    let shotFouled = false;

    const rayCastAim = (cx: number, cy: number, ang: number, pucks: Puck[]) => {
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let bestT = 250;
      let hitPuck: Puck | null = null;

      if (dx > 0) bestT = Math.min(bestT, (W - RAIL - STRIKER_R - cx) / dx);
      if (dx < 0) bestT = Math.min(bestT, (RAIL + STRIKER_R - cx) / dx);
      if (dy > 0) bestT = Math.min(bestT, (H - RAIL - STRIKER_R - cy) / dy);
      if (dy < 0) bestT = Math.min(bestT, (RAIL + STRIKER_R - cy) / dy);

      for (const p of pucks) {
        if (p.pocketed || p.type === 'striker') continue;
        const fx = cx - p.x;
        const fy = cy - p.y;
        const sumR = STRIKER_R + p.r;
        const proj = -(fx * dx + fy * dy);
        if (proj <= 0) continue;
        const closestSq = fx * fx + fy * fy - proj * proj;
        if (closestSq > sumR * sumR) continue;
        const thc = Math.sqrt(sumR * sumR - closestSq);
        const t = proj - thc;
        if (t > 0 && t < bestT) {
          bestT = t;
          hitPuck = p;
        }
      }
      return { x: cx + dx * bestT, y: cy + dy * bestT, hitPuck };
    };

    const tick = () => {
      const st = stateRef.current;
      const pucks = pucksRef.current;
      let movingNow = false;

      const now = performance.now();
      const striker = pucks.find((p) => p.type === 'striker');

      // Realistic human-speed sliding animation for AI striker (supports H & V baselines!)
      if (striker && !st.isMoving && st.turn !== 'USER' && oppActionRef.current.stage === 'SLIDING') {
        const oa = oppActionRef.current;
        const elapsed = Math.max(0, now - oa.slideStartMs);
        const t = Math.min(1, elapsed / Math.max(1, oa.slideDurationMs));
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const desiredSlide = oa.slideStart + (oa.slideTarget - oa.slideStart) * eased;
        const safe = findNearestValidStrikerPos(oa.axis, oa.fixedCoord, desiredSlide, pucks);
        striker.x = safe.x;
        striker.y = safe.y;
        if (t >= 1) {
          if (oa.axis === 'H') striker.x = oa.slideTarget;
          else striker.y = oa.slideTarget;
          oa.stage = 'AIMING';
          oa.aimStartMs = now;
        }
      }

      // Run physics & coin collisions ONLY while a shot is actively moving so sliding striker NEVER pushes coins!
      if (st.isMoving) {
        for (let sub = 0; sub < 2; sub++) {
          for (const p of pucks) {
            if (p.pocketed) continue;
            p.x += p.vx * 0.5;
            p.y += p.vy * 0.5;

            if (p.x - p.r < RAIL) {
              p.x = RAIL + p.r;
              p.vx = Math.abs(p.vx) * 0.87;
              if (Math.abs(p.vx) > 0.7) playBounceSound(0.35);
            }
            if (p.x + p.r > W - RAIL) {
              p.x = W - RAIL - p.r;
              p.vx = -Math.abs(p.vx) * 0.87;
              if (Math.abs(p.vx) > 0.7) playBounceSound(0.35);
            }
            if (p.y - p.r < RAIL) {
              p.y = RAIL + p.r;
              p.vy = Math.abs(p.vy) * 0.87;
              if (Math.abs(p.vy) > 0.7) playBounceSound(0.35);
            }
            if (p.y + p.r > H - RAIL) {
              p.y = H - RAIL - p.r;
              p.vy = -Math.abs(p.vy) * 0.87;
              if (Math.abs(p.vy) > 0.7) playBounceSound(0.35);
            }

            for (const pkt of POCKETS) {
              if (Math.hypot(p.x - pkt.x, p.y - pkt.y) < POCKET_R - 1.5) {
                p.pocketed = true;
                p.vx = 0;
                p.vy = 0;
                if (p.type === 'striker') {
                  shotFouled = true;
                  playErrorSound();
                } else if (p.type === 'white') {
                  shotWhites += 1;
                  playCoinCollectSound();
                } else if (p.type === 'black') {
                  shotBlacks += 1;
                  playCoinCollectSound();
                } else if (p.type === 'queen') {
                  shotQueen = true;
                  playCoinCollectSound();
                }
                break;
              }
            }
          }

          // Elastic Puck-to-Puck collisions (only during shot flight)
          for (let i = 0; i < pucks.length; i++) {
            for (let j = i + 1; j < pucks.length; j++) {
              const a = pucks[i];
              const b = pucks[j];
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
                  if (dot > 0.8) playBounceSound(Math.min(0.95, dot / 11));
                  const massA = a.type === 'striker' ? 1.35 : 1.0;
                  const massB = b.type === 'striker' ? 1.35 : 1.0;
                  const restitution = 0.94;
                  const jImpulse = ((1 + restitution) * dot) / (1 / massA + 1 / massB);
                  a.vx -= (jImpulse / massA) * nx;
                  a.vy -= (jImpulse / massA) * ny;
                  b.vx += (jImpulse / massB) * nx;
                  b.vy += (jImpulse / massB) * ny;
                }
              }
            }
          }
        }

        // Surface friction per frame
        for (const p of pucks) {
          if (p.pocketed) continue;
          p.vx *= 0.979;
          p.vy *= 0.979;
          if (Math.hypot(p.vx, p.vy) < 0.085) {
            p.vx = 0;
            p.vy = 0;
          } else {
            movingNow = true;
          }
        }

        if (wasMoving && !movingNow) {
          setIsMoving(false);
          settleShotRef.current(shotWhites, shotBlacks, shotQueen, shotFouled);
          shotWhites = 0;
          shotBlacks = 0;
          shotQueen = false;
          shotFouled = false;
        }
        wasMoving = movingNow;
      } else {
        wasMoving = false;
      }

      // ================== DRAW CARROM BOARD ==================
      ctx.clearRect(0, 0, W, H);

      // Hardwood Outer Frame
      const woodGrad = ctx.createLinearGradient(0, 0, W, H);
      woodGrad.addColorStop(0, '#5C240B');
      woodGrad.addColorStop(0.5, '#3E1605');
      woodGrad.addColorStop(1, '#5C240B');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      // Playing Plywood Surface
      const boardGrad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.65);
      boardGrad.addColorStop(0, '#FEF7E4');
      boardGrad.addColorStop(1, '#F5E4BE');
      ctx.fillStyle = boardGrad;
      ctx.fillRect(RAIL, RAIL, W - RAIL * 2, H - RAIL * 2);

      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2;
      ctx.strokeRect(RAIL, RAIL, W - RAIL * 2, H - RAIL * 2);

      // Center Floral/Target Rings
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 58, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 52, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 11.5, 0, Math.PI * 2);
      ctx.fill();

      // Diagonal Foul Arrows
      const drawArrow = (sx: number, sy: number, ex: number, ey: number) => {
        ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      };
      drawArrow(RAIL + 44, RAIL + 44, RAIL + 115, RAIL + 115);
      drawArrow(W - RAIL - 44, RAIL + 44, W - RAIL - 115, RAIL + 115);
      drawArrow(RAIL + 44, H - RAIL - 44, RAIL + 115, H - RAIL - 115);
      drawArrow(W - RAIL - 44, H - RAIL - 44, W - RAIL - 115, H - RAIL - 115);

      // 4 Baselines (Top, Bottom, Left, Right)
      const drawHBaseline = (y: number, active: boolean) => {
        ctx.strokeStyle = active ? '#15803D' : '#78350F';
        ctx.lineWidth = active ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(BASE_LEFT, y - 9);
        ctx.lineTo(BASE_RIGHT, y - 9);
        ctx.moveTo(BASE_LEFT, y + 9);
        ctx.lineTo(BASE_RIGHT, y + 9);
        ctx.stroke();
        [BASE_LEFT, BASE_RIGHT].forEach((bx) => {
          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.arc(bx, y, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        });
      };

      const drawVBaseline = (x: number, active: boolean) => {
        ctx.strokeStyle = active ? '#15803D' : 'rgba(120, 53, 15, 0.65)';
        ctx.lineWidth = active ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.moveTo(x - 9, BASE_LEFT);
        ctx.lineTo(x - 9, BASE_RIGHT);
        ctx.moveTo(x + 9, BASE_LEFT);
        ctx.lineTo(x + 9, BASE_RIGHT);
        ctx.stroke();
        [BASE_LEFT, BASE_RIGHT].forEach((by) => {
          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.arc(x, by, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#78350F';
          ctx.stroke();
        });
      };

      const activeIdle = !movingNow && !st.gameOver && !st.boardSummary;
      drawHBaseline(USER_BASE_Y, activeIdle && st.turn === 'USER');
      drawHBaseline(
        OPP_BASE_Y,
        activeIdle && (playerCount === 2 ? st.turn === 'OPP' : st.turn === 'PARTNER')
      );
      drawVBaseline(LEFT_BASE_X, activeIdle && playerCount === 4 && st.turn === 'OPP');
      drawVBaseline(RIGHT_BASE_X, activeIdle && playerCount === 4 && st.turn === 'OPP_2');

      // 4 Corner Pockets
      for (const pkt of POCKETS) {
        ctx.fillStyle = '#09090B';
        ctx.beginPath();
        ctx.arc(pkt.x, pkt.y, POCKET_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Draw User Drag Aim Guide (when pulling back to shoot)
      if (
        striker &&
        !striker.pocketed &&
        !movingNow &&
        st.turn === 'USER' &&
        !st.gameOver &&
        !st.boardSummary &&
        gestureModeRef.current === 'AIM' &&
        dragOriginRef.current &&
        dragCurrentRef.current
      ) {
        const dx = dragOriginRef.current.x - dragCurrentRef.current.x;
        const dy = dragOriginRef.current.y - dragCurrentRef.current.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 10) {
          const ang = Math.atan2(dy, dx);
          const pull = Math.min(125, dist);
          const ray = rayCastAim(striker.x, striker.y, ang, pucks);

          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(striker.x, striker.y);
          ctx.lineTo(ray.x, ray.y);
          ctx.stroke();
          ctx.restore();

          ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(ray.x, ray.y, STRIKER_R, 0, Math.PI * 2);
          ctx.stroke();

          if (ray.hitPuck) {
            const impactA = Math.atan2(ray.hitPuck.y - ray.y, ray.hitPuck.x - ray.x);
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(ray.hitPuck.x, ray.hitPuck.y);
            ctx.lineTo(ray.hitPuck.x + Math.cos(impactA) * 70, ray.hitPuck.y + Math.sin(impactA) * 70);
            ctx.stroke();
          }

          // Power Ring around Striker
          const powerPct = Math.min(1, pull / 120);
          ctx.strokeStyle = powerPct > 0.75 ? '#DC2626' : powerPct > 0.4 ? '#F59E0B' : '#16A34A';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(striker.x, striker.y, STRIKER_R + 7 + pull * 0.34, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Subtle Human-like Pull-back Ring when AI Player is Aiming
      if (
        striker &&
        !striker.pocketed &&
        !movingNow &&
        st.turn !== 'USER' &&
        !st.gameOver &&
        !st.boardSummary &&
        oppActionRef.current.stage === 'AIMING'
      ) {
        const oa = oppActionRef.current;
        const aimT = Math.min(1, Math.max(0, (now - oa.aimStartMs) / Math.max(1, oa.aimDurationMs)));
        const easedPull = Math.sin(aimT * Math.PI * 0.5) * Math.min(34, oa.aimPower * 2.0);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(striker.x, striker.y, STRIKER_R + 6 + easedPull, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw all Pucks (Coins + Striker)
      for (const p of pucks) {
        if (p.pocketed) continue;

        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.arc(p.x + 2, p.y + 3, p.r, 0, Math.PI * 2);
        ctx.fill();

        if (p.type === 'white') {
          ctx.fillStyle = '#FFFDF5';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#B45309';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.strokeStyle = '#E5D3B3';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.58, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.type === 'black') {
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.58, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.type === 'queen') {
          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#7F1D1D';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.strokeStyle = '#FCA5A5';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.55, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          // Striker
          const overlapBlocked =
            !movingNow && st.turn === 'USER' && isStrikerOverlapping(p.x, p.y, pucks);

          ctx.fillStyle = overlapBlocked ? '#FCA5A5' : '#FACC15';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = overlapBlocked ? '#DC2626' : '#854D0E';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.56, 0, Math.PI * 2);
          ctx.stroke();

          // Subtle drag handle arrows around user's idle striker (replaces old bottom slider!)
          if (
            !movingNow &&
            st.turn === 'USER' &&
            !st.gameOver &&
            !st.boardSummary &&
            gestureModeRef.current !== 'AIM'
          ) {
            ctx.fillStyle = overlapBlocked ? '#DC2626' : '#15803D';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('◀', p.x - p.r - 9, p.y);
            ctx.fillText('▶', p.x + p.r + 9, p.y);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Human-like AI Turn Runner (works for 2-Player OPP and 4-Player PARTNER / OPP / OPP_2)
  useEffect(() => {
    if (turn === 'USER' || isMoving || gameOver || boardSummary) return;

    clearAiTimers();
    const st = stateRef.current;
    const pucks = pucksRef.current;
    const striker = pucks.find((p) => p.type === 'striker');
    if (!striker) return;

    const activeSeat = st.turn;
    const activeTeam = getSeatTeam(activeSeat);
    const activeName = getSeatName(activeSeat);
    const stBreakerTeam = getSeatTeam(st.boardBreaker);
    const { axis, coord: fixedCoord } = getSeatBaseline(activeSeat, playerCount);

    const myType: 'white' | 'black' = stBreakerTeam === activeTeam ? 'white' : 'black';
    const myCoins = pucks.filter((p) => p.type === myType && !p.pocketed);
    const queenPuck = pucks.find((p) => p.type === 'queen' && !p.pocketed);

    let candidateTargets: Puck[] = [];
    if (st.queenStatus === 'PENDING' && st.queenHolder === activeSeat) {
      candidateTargets = myCoins;
    } else if (myCoins.length === 1 && queenPuck && st.queenStatus === 'ON_BOARD') {
      candidateTargets = [queenPuck];
    } else if (queenPuck && st.queenStatus === 'ON_BOARD' && myCoins.length <= 6 && Math.random() < 0.35) {
      candidateTargets = [queenPuck, ...myCoins];
    } else {
      candidateTargets = myCoins;
    }
    if (candidateTargets.length === 0) return;

    const isInitialBreak =
      myCoins.length === 9 && pucks.filter((p) => !p.pocketed && p.type !== 'striker').length === 19;

    const initPos = findNearestValidStrikerPos(axis, fixedCoord, W / 2, pucks);
    let bestSlide = axis === 'H' ? initPos.x : initPos.y;
    let bestAngle = Math.atan2(H / 2 - initPos.y, W / 2 - initPos.x);
    let bestPower = 14.5;
    let bestScore = -9999;

    if (isInitialBreak) {
      const randPos = findNearestValidStrikerPos(
        axis,
        fixedCoord,
        W / 2 + (Math.random() - 0.5) * 30,
        pucks
      );
      bestSlide = axis === 'H' ? randPos.x : randPos.y;
      bestAngle =
        Math.atan2(H / 2 - randPos.y, W / 2 - randPos.x) + (Math.random() - 0.5) * 0.06;
      bestPower = isFavorableMatch ? 12.5 : 16.0;
    } else {
      const sampleSlides: number[] = [];
      for (let s = BASE_LEFT + 8; s <= BASE_RIGHT - 8; s += 18) {
        const sx = axis === 'H' ? s : fixedCoord;
        const sy = axis === 'H' ? fixedCoord : s;
        if (!isStrikerOverlapping(sx, sy, pucks)) sampleSlides.push(s);
      }
      if (sampleSlides.length === 0) sampleSlides.push(bestSlide);

      for (const target of candidateTargets) {
        for (const pkt of POCKETS) {
          const toPktX = pkt.x - target.x;
          const toPktY = pkt.y - target.y;
          const distPkt = Math.hypot(toPktX, toPktY);
          if (distPkt < 1) continue;
          const ux = toPktX / distPkt;
          const uy = toPktY / distPkt;

          const ghostX = target.x - ux * (STRIKER_R + target.r);
          const ghostY = target.y - uy * (STRIKER_R + target.r);

          const ignore = new Set([target.id]);
          const coinToPktClear = hasLineClearance(
            target.x,
            target.y,
            pkt.x,
            pkt.y,
            ignore,
            pucks,
            COIN_R * 0.9
          );

          for (const slideVal of sampleSlides) {
            const sx = axis === 'H' ? slideVal : fixedCoord;
            const sy = axis === 'H' ? fixedCoord : slideVal;
            const shotDx = ghostX - sx;
            const shotDy = ghostY - sy;
            const shotDist = Math.hypot(shotDx, shotDy);
            if (shotDist < 10) continue;

            const shotUx = shotDx / shotDist;
            const shotUy = shotDy / shotDist;
            const cutDot = shotUx * ux + shotUy * uy;
            if (cutDot < 0.35) continue;

            const strikerPathClear = hasLineClearance(
              sx,
              sy,
              ghostX,
              ghostY,
              ignore,
              pucks,
              STRIKER_R * 0.85
            );
            let score = cutDot * 120 - distPkt * 0.16 - shotDist * 0.08;
            if (coinToPktClear) score += 90;
            if (strikerPathClear) score += 110;
            if (target.type === 'queen') score += 45;

            if (score > bestScore) {
              bestScore = score;
              bestSlide = slideVal;
              bestAngle = Math.atan2(shotDy, shotDx);
              bestPower = Math.min(16.2, Math.max(9.8, 8.8 + (shotDist + distPkt) * 0.017));
            }
          }
        }
      }

      if (bestScore < 0) {
        const t = candidateTargets[0];
        const sx = axis === 'H' ? bestSlide : fixedCoord;
        const sy = axis === 'H' ? fixedCoord : bestSlide;
        bestAngle = Math.atan2(t.y - sy, t.x - sx);
        bestPower = 13.5;
      }
    }

    // Partner shoots accurately; enemy team accuracy scales with favorability + rare human slip
    const isTeammate = activeTeam === 'USER';
    const rareHumanMiss = !isTeammate && Math.random() < (isFavorableMatch ? 0.22 : 0.08);
    const jitter = isTeammate
      ? (Math.random() - 0.5) * 0.055
      : rareHumanMiss
      ? (Math.random() - 0.5) * 0.22
      : isFavorableMatch
      ? (Math.random() - 0.5) * 0.16
      : (Math.random() - 0.5) * 0.045;
    const finalAngle = bestAngle + jitter;

    const hesitation = Math.random() < 0.2 ? 350 + Math.random() * 650 : 0;
    const thinkDelay = 620 + Math.random() * 880 + hesitation;
    const curCoord = axis === 'H' ? striker.x : striker.y;
    const slideDist = Math.abs(bestSlide - curCoord);
    const slideSpeedPxPerMs = 0.11 + Math.random() * 0.05;
    const slideDuration = Math.min(1650, Math.max(460, Math.round(slideDist / slideSpeedPxPerMs)));
    const aimDuration = 580 + Math.random() * 840;

    oppActionRef.current.stage = 'IDLE';

    const tSlide = window.setTimeout(() => {
      const curStriker = pucksRef.current.find((p) => p.type === 'striker');
      const startSlide = curStriker ? (axis === 'H' ? curStriker.x : curStriker.y) : W / 2;
      oppActionRef.current = {
        stage: 'SLIDING',
        axis,
        fixedCoord,
        slideStart: startSlide,
        slideTarget: bestSlide,
        slideStartMs: performance.now(),
        slideDurationMs: slideDuration,
        aimStartMs: 0,
        aimDurationMs: aimDuration,
        aimPower: bestPower,
      };
      setStatusMsg(`${activeName} স্ট্রাইকার সেট করছে...`);
    }, thinkDelay);

    const tAim = window.setTimeout(() => {
      if (oppActionRef.current.stage === 'SLIDING') {
        const curStriker = pucksRef.current.find((p) => p.type === 'striker');
        if (curStriker) {
          curStriker.x = axis === 'H' ? bestSlide : fixedCoord;
          curStriker.y = axis === 'H' ? fixedCoord : bestSlide;
        }
        oppActionRef.current.stage = 'AIMING';
        oppActionRef.current.aimStartMs = performance.now();
      }
      setStatusMsg(`${activeName} নিশানা করছে...`);
    }, thinkDelay + slideDuration);

    const tShoot = window.setTimeout(() => {
      oppActionRef.current.stage = 'IDLE';
      const curStriker = pucksRef.current.find((p) => p.type === 'striker');
      if (!curStriker) return;
      curStriker.x = axis === 'H' ? bestSlide : fixedCoord;
      curStriker.y = axis === 'H' ? fixedCoord : bestSlide;
      curStriker.vx = Math.cos(finalAngle) * bestPower;
      curStriker.vy = Math.sin(finalAngle) * bestPower;
      playClickSound();
      setIsMoving(true);
      setStatusMsg(`${activeName} শট নিয়েছে!`);
    }, thinkDelay + slideDuration + aimDuration);

    aiTimersRef.current.push(tSlide, tAim, tShoot);

    return () => {
      oppActionRef.current.stage = 'IDLE';
      clearAiTimers();
    };
  }, [turn, isMoving, gameOver, boardSummary, boardNum, isFavorableMatch, playerCount]);

  // Pointer Controls: Drag directly ON Striker / Baseline to slide left-right; Pull back or drag board to aim & shoot
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (turn !== 'USER' || isMoving || gameOver || boardSummary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    const striker = pucksRef.current.find((p) => p.type === 'striker');
    if (!striker) return;

    const onStriker = Math.hypot(pt.x - striker.x, pt.y - striker.y) <= STRIKER_R + 18;
    const onBaselineStrip =
      Math.abs(pt.y - USER_BASE_Y) <= 22 && pt.x >= BASE_LEFT - 18 && pt.x <= BASE_RIGHT + 18;

    dragOriginRef.current = pt;
    dragCurrentRef.current = pt;

    if (onStriker) {
      gestureModeRef.current = 'SLIDE';
    } else if (onBaselineStrip) {
      gestureModeRef.current = 'SLIDE';
      const clampedTap = Math.max(BASE_LEFT, Math.min(BASE_RIGHT, pt.x));
      if (!isStrikerOverlapping(clampedTap, USER_BASE_Y, pucksRef.current)) {
        striker.x = clampedTap;
        striker.y = USER_BASE_Y;
        userStrikerXRef.current = clampedTap;
      }
    } else {
      gestureModeRef.current = 'AIM';
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gestureModeRef.current === 'NONE' || !dragOriginRef.current) return;
    const pt = getCanvasPoint(e);
    dragCurrentRef.current = pt;
    const striker = pucksRef.current.find((p) => p.type === 'striker');
    if (!striker) return;

    if (gestureModeRef.current === 'SLIDE') {
      const dyFromBase = pt.y - USER_BASE_Y;
      const dxFromOrigin = Math.abs(pt.x - dragOriginRef.current.x);
      if (dyFromBase > 24 && Math.abs(dyFromBase) > dxFromOrigin * 0.9) {
        gestureModeRef.current = 'AIM';
        dragOriginRef.current = { x: striker.x, y: striker.y };
        return;
      }
      const safeX = computeSafeSlideX(striker.x, pt.x, USER_BASE_Y, pucksRef.current);
      striker.x = safeX;
      striker.y = USER_BASE_Y;
      userStrikerXRef.current = safeX;
    }
  };

  const handlePointerUp = () => {
    if (gestureModeRef.current === 'AIM' && dragOriginRef.current && dragCurrentRef.current) {
      const striker = pucksRef.current.find((p) => p.type === 'striker');
      if (striker) {
        if (isStrikerOverlapping(striker.x, striker.y, pucksRef.current)) {
          setStatusMsg('⚠️ স্ট্রাইকার গুটির উপর! চাপ দিয়ে একটু ফাঁকা জায়গায় সরিয়ে শট দিন');
        } else {
          const dx = dragOriginRef.current.x - dragCurrentRef.current.x;
          const dy = dragOriginRef.current.y - dragCurrentRef.current.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 14) {
            const power = Math.min(17.0, dist * 0.165);
            const ang = Math.atan2(dy, dx);
            striker.vx = Math.cos(ang) * power;
            striker.vy = Math.sin(ang) * power;
            playClickSound();
            setIsMoving(true);
          }
        }
      }
    }
    gestureModeRef.current = 'NONE';
    dragOriginRef.current = null;
    dragCurrentRef.current = null;
  };

  return (
    <div className="relative w-full h-full bg-[#090d16] text-white flex flex-col justify-between p-2 sm:p-3.5 select-none overflow-hidden">
      {/* Gaming Arena Backdrop Image + Subtle Depth Overlay */}
      <img
        src={carromArenaBg}
        alt=""
        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none opacity-85"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/65 via-slate-950/35 to-slate-950/80 pointer-events-none" />

      {/* Top Match Header */}
      <div className="relative z-10 max-w-xl w-full mx-auto flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>লবি</span>
        </button>

        <div className="flex items-center gap-1.5 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 px-3 py-1 rounded-full font-black text-xs shadow-lg border border-amber-200">
          <Crown className="w-3.5 h-3.5" />
          <span>{gameTitle} · ৳{payout}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label="Toggle Sound"
            className="p-1.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl text-amber-300 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
          <span className="px-2 py-1 bg-white/10 border border-white/15 rounded-xl text-[11px] font-bold text-emerald-300">
            🟢 লাইভ
          </span>
        </div>
      </div>

      {/* 29-Point Match Scoreboard + Color Assignment */}
      <div className="relative z-10 max-w-xl w-full mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-slate-900/88 backdrop-blur-sm border border-amber-400/40 rounded-2xl px-3 py-2 mt-1.5 shadow-lg shrink-0">
        <div className={`flex items-center gap-2 min-w-0 ${getSeatTeam(turn) === 'USER' ? 'text-emerald-300' : 'text-slate-300'}`}>
          <div
            className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center font-black text-xs shrink-0 shadow-inner ${
              userColor === 'white'
                ? 'bg-[#FFFDF5] text-slate-900 border-amber-500'
                : 'bg-slate-800 text-white border-slate-400'
            }`}
          >
            {userColor === 'white' ? '⚪' : '⚫'}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-black truncate text-white">
              {playerCount === 4 ? `${userHandle} ও ${opponents[1].name}` : userHandle}
            </div>
            <div className="text-[10px] font-bold flex items-center gap-1.5">
              <span className="text-amber-300 tabular-nums">{userScore}/{TARGET_MATCH_SCORE} পয়েন্ট</span>
              <span className="text-slate-400">· বাকি {userColor === 'white' ? remWhite : remBlack}</span>
            </div>
          </div>
        </div>

        <div className="text-center px-2 border-x border-white/10 shrink-0">
          <div className="text-[10px] font-black text-amber-300">
            বোর্ড #{boardNum} · {playerCount === 4 ? '৪ জন' : '২ জন'}
          </div>
          <div className="text-[9px] text-slate-300 font-bold mt-0.5">
            {queenStatus === 'ON_BOARD'
              ? '🔴 রেড বোর্ডে'
              : queenStatus === 'PENDING'
              ? '👑 কভার বাকি'
              : queenHolder
              ? `👑 ${getSeatName(queenHolder)}`
              : '👑 কভার'}
          </div>
        </div>

        <div className={`flex items-center justify-end gap-2 min-w-0 ${getSeatTeam(turn) === 'OPP' ? 'text-amber-300' : 'text-slate-300'}`}>
          <div className="min-w-0 text-right">
            <div className="text-[11px] sm:text-xs font-black truncate text-white">
              {playerCount === 4 ? `${opponents[0].name} ও ${opponents[2].name}` : opponents[0].name}
            </div>
            <div className="text-[10px] font-bold flex items-center justify-end gap-1.5">
              <span className="text-slate-400">বাকি {oppColor === 'white' ? remWhite : remBlack} ·</span>
              <span className="text-amber-300 tabular-nums">{oppScore}/{TARGET_MATCH_SCORE} পয়েন্ট</span>
            </div>
          </div>
          <div
            className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center font-black text-xs shrink-0 shadow-inner ${
              oppColor === 'white'
                ? 'bg-[#FFFDF5] text-slate-900 border-amber-500'
                : 'bg-slate-800 text-white border-slate-400'
            }`}
          >
            {oppColor === 'white' ? '⚪' : '⚫'}
          </div>
        </div>
      </div>

      {/* Main Carrom Board Canvas (Direct Touch/Press on Striker slides it; Drag/Pull aims & shoots) */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center min-h-0 py-1.5">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full max-w-[min(92vw,450px)] sm:max-w-[min(64vh,450px)] h-auto aspect-square rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.8)] border-2 border-amber-800/80 touch-none cursor-crosshair"
        />

        {boardSummary && !gameOver && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-4">
            <div className="bg-slate-950/92 border-2 border-amber-400 rounded-2xl px-5 py-4 text-center shadow-2xl max-w-xs space-y-1.5">
              <div className="text-sm font-black text-amber-300">
                {boardSummary.winner === 'USER'
                  ? `🔥 বোর্ড #${boardNum} জয়! (+${boardSummary.points} পয়েন্ট)`
                  : `বিপক্ষ দল বোর্ড #${boardNum} জিতেছে (+${boardSummary.points})`}
              </div>
              <div className="text-xs text-slate-200 font-bold">{boardSummary.detail}</div>
              <div className="text-[11px] text-emerald-300 font-bold">
                পরের বোর্ড শুরু হচ্ছে...
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Compact Live Status Bar */}
      <div className="relative z-10 max-w-xl w-full mx-auto bg-slate-950/75 backdrop-blur-sm border border-white/15 rounded-2xl px-3 py-2 text-center shrink-0 space-y-0.5">
        <div className="text-xs font-bold text-amber-200 truncate">{statusMsg}</div>
        <div className="text-[10px] text-slate-400 font-medium">
          নিজ স্ট্রাইকারে চাপ দিয়ে ডানে-বামে সরান, আর বোর্ডে টেনে ধরে শট মারুন · লক্ষ্য ২৯ পয়েন্ট
        </div>
      </div>

      {gameOver && (
        <div className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-5">
          <div className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <Trophy className={`w-12 h-12 mx-auto ${gameOver === 'WIN' ? 'text-amber-400 animate-bounce' : 'text-slate-400'}`} />
            <div className={`text-2xl font-black ${gameOver === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {gameOver === 'WIN'
                ? `২৯ পয়েন্টে জয়! (+৳${payout})`
                : `${playerCount === 4 ? 'বিপক্ষ দল' : opponents[0].name} ২৯ পয়েন্টে জয়ী!`}
            </div>
            <p className="text-xs font-bold text-slate-300">
              চূড়ান্ত স্কোর: {userHandle} ({userScore}) vs {opponents[0].name} ({oppScore})
            </p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={onPlayAgain}
                className="px-5 py-3 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>নতুন ম্যাচ</span>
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
