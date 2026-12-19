import React, { useState, useMemo } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playBounceSound,
  playSuccessSound,
  playErrorSound,
} from '../../utils/audio';
import { pickBangladeshiOpponents } from '../../utils/players';
import { getRuntimeEffectiveWinRate } from '../../utils/winRate';

interface TicTacToeGameProps {
  playerName?: string;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onDraw: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

type Cell = 'X' | 'O' | null;

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const checkBoardResult = (b: Cell[]): { result: 'X' | 'O' | 'DRAW' | null; line: number[] | null } => {
  for (const line of LINES) {
    const [x, y, z] = line;
    if (b[x] && b[x] === b[y] && b[x] === b[z]) {
      return { result: b[x], line };
    }
  }
  if (b.every((cell) => cell !== null)) return { result: 'DRAW', line: null };
  return { result: null, line: null };
};

const getBestMove = (board: Cell[]): number => {
  const minimax = (b: Cell[], isMax: boolean): number => {
    const { result } = checkBoardResult(b);
    if (result === 'O') return 10;
    if (result === 'X') return -10;
    if (result === 'DRAW') return 0;

    if (isMax) {
      let best = -Infinity;
      for (let i = 0; i < 9; i++) {
        if (!b[i]) {
          b[i] = 'O';
          best = Math.max(best, minimax(b, false));
          b[i] = null;
        }
      }
      return best;
    } else {
      let best = Infinity;
      for (let i = 0; i < 9; i++) {
        if (!b[i]) {
          b[i] = 'X';
          best = Math.min(best, minimax(b, true));
          b[i] = null;
        }
      }
      return best;
    }
  };

  let bestScore = -Infinity;
  let bestIdx = -1;
  for (let i = 0; i < 9; i++) {
    if (!board[i]) {
      board[i] = 'O';
      const score = minimax(board, false);
      board[i] = null;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
  }
  return bestIdx;
};

export const TicTacToeGame: React.FC<TicTacToeGameProps> = ({
  playerName = 'আপনি',
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onDraw,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const opponent = useMemo(() => pickBangladeshiOpponents(1)[0], [roundNumber]);

  const [subRound, setSubRound] = useState(1);
  const [scores, setScores] = useState({ player: 0, opponent: 0 });
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [isPlayerTurn, setIsPlayerTurn] = useState(true);
  const [winLine, setWinLine] = useState<number[] | null>(null);
  const [subBanner, setSubBanner] = useState<string | null>(null);
  const [finalOutcome, setFinalOutcome] = useState<'X' | 'O' | 'DRAW' | null>(null);

  const payout = Math.round(entryFee * multiplier);

  const triggerAiMove = (currentBoard: Cell[], nextSubRound: number, curScores: { player: number; opponent: number }) => {
    const humanDelay = 520 + Math.random() * 880 + (Math.random() < 0.2 ? 420 : 0);
    setTimeout(() => {
      const emptyIndices = currentBoard
        .map((val, i) => (val === null ? i : null))
        .filter((v): v is number => v !== null);

      if (emptyIndices.length > 0) {
        const adminRate = getRuntimeEffectiveWinRate();
        const best = getBestMove([...currentBoard]);
        const optimalChance =
          adminRate !== null
            ? Math.min(0.98, Math.max(0.05, 1 - adminRate / 100))
            : isHard
              ? 0.92
              : 0.5;
        const pick =
          Math.random() < optimalChance && best !== -1
            ? best
            : emptyIndices[Math.floor(Math.random() * emptyIndices.length)];

        currentBoard[pick] = 'O';
        setBoard([...currentBoard]);
        playBounceSound(0.6);

        const check = checkBoardResult(currentBoard);
        if (check.result) {
          handleSubRoundEnd(check.result, check.line, nextSubRound, curScores);
        } else {
          setIsPlayerTurn(true);
        }
      }
    }, humanDelay);
  };

  const handleSubRoundEnd = (
    res: 'X' | 'O' | 'DRAW',
    line: number[] | null,
    currentSub: number,
    curScores: { player: number; opponent: number }
  ) => {
    setWinLine(line);
    const updatedScores = {
      player: curScores.player + (res === 'X' ? 1 : 0),
      opponent: curScores.opponent + (res === 'O' ? 1 : 0),
    };
    setScores(updatedScores);

    if (res === 'X') playSuccessSound();
    else if (res === 'O') playErrorSound();
    else playClickSound();

    // Check if Best-of-3 series has ended (first to 2 wins or finished 3 sub-rounds)
    const seriesEnded =
      updatedScores.player >= 2 || updatedScores.opponent >= 2 || currentSub >= 3;

    if (seriesEnded) {
      let overall: 'X' | 'O' | 'DRAW' = 'DRAW';
      if (updatedScores.player > updatedScores.opponent) overall = 'X';
      else if (updatedScores.opponent > updatedScores.player) overall = 'O';

      setTimeout(() => {
        setFinalOutcome(overall);
        if (overall === 'X') {
          playSuccessSound();
          try {
            confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
          } catch {}
          onWin(payout);
        } else if (overall === 'O') {
          playErrorSound();
          onLoss();
        } else {
          onDraw();
        }
      }, 650);
    } else {
      setSubBanner(
        res === 'X'
          ? 'সেট ১ পয়েন্ট পেলেন! পরের সেট শুরু হচ্ছে...'
          : res === 'O'
          ? `${opponent.name} এই সেট জিতেছেন! পরের সেট শুরু...`
          : 'সেট ড্র! পরের সেট শুরু হচ্ছে...'
      );
      setTimeout(() => {
        const nextSub = currentSub + 1;
        const freshBoard: Cell[] = Array(9).fill(null);
        setSubRound(nextSub);
        setBoard(freshBoard);
        setWinLine(null);
        setSubBanner(null);
        const playerStarts = nextSub % 2 === 1;
        setIsPlayerTurn(playerStarts);
        if (!playerStarts) {
          triggerAiMove(freshBoard, nextSub, updatedScores);
        }
      }, 1050);
    }
  };

  const handleCellClick = (idx: number) => {
    if (board[idx] || !isPlayerTurn || finalOutcome || subBanner) return;

    playBounceSound(0.5);
    const newBoard = [...board];
    newBoard[idx] = 'X';
    setBoard(newBoard);

    const check = checkBoardResult(newBoard);
    if (check.result) {
      handleSubRoundEnd(check.result, check.line, subRound, scores);
      return;
    }

    setIsPlayerTurn(false);
    triggerAiMove(newBoard, subRound, scores);
  };

  return (
    <div className="space-y-3.5 select-none">
      {/* Neon Match Header */}
      <div className="bg-slate-800/90 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between text-xs text-white">
        <span className="font-bold text-emerald-400">বেস্ট অব ৩ সিরিজ · সেট {subRound}/৩</span>
        <span className="font-mono font-black text-amber-300">
          {scores.player} - {scores.opponent}
        </span>
      </div>

      {/* 3x3 Neon Play Store Board */}
      <div className="max-w-[320px] sm:max-w-[340px] mx-auto bg-slate-900 border border-white/15 rounded-2xl p-4 shadow-2xl">
        <div className="flex items-center justify-between text-xs pb-3 border-b border-white/10 mb-3 font-bold">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <span className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center font-black">
              ✕
            </span>
            <span className="truncate max-w-[90px]">{playerName}</span>
          </div>
          <span className="text-slate-500 font-black">VS</span>
          <div className="flex items-center gap-1.5 text-rose-400">
            <span className="truncate max-w-[100px]">{opponent.name}</span>
            <span className="w-6 h-6 rounded-lg bg-rose-500/20 border border-rose-400/40 flex items-center justify-center font-black">
              ○
            </span>
          </div>
        </div>

        {/* 9 cells */}
        <div className="grid grid-cols-3 gap-2.5">
          {board.map((cell, idx) => {
            const isWinCell = winLine?.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={cell !== null || !isPlayerTurn || finalOutcome !== null || subBanner !== null}
                onClick={() => handleCellClick(idx)}
                className={`aspect-square rounded-xl flex items-center justify-center text-4xl font-black transition-all cursor-pointer active:scale-95 ${
                  isWinCell
                    ? cell === 'X'
                      ? 'bg-emerald-500 text-white border-2 border-emerald-200 shadow-lg shadow-emerald-500/50 scale-105'
                      : 'bg-rose-500 text-white border-2 border-rose-200 shadow-lg shadow-rose-500/50 scale-105'
                    : cell === 'X'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-400/40'
                    : cell === 'O'
                    ? 'bg-rose-500/15 text-rose-400 border border-rose-400/40'
                    : 'bg-slate-800 hover:bg-slate-700/80 border border-white/10'
                }`}
              >
                {cell === 'X' && '✕'}
                {cell === 'O' && '○'}
              </button>
            );
          })}
        </div>

        {!finalOutcome && (
          <p className="text-[11px] text-center text-slate-300 font-bold mt-3">
            {subBanner
              ? subBanner
              : isPlayerTurn
              ? 'আপনার চাল (✕)'
              : `${opponent.name} (${opponent.city}) চাল দিচ্ছেন...`}
          </p>
        )}
      </div>

      {/* Outcome Banner */}
      {finalOutcome && (
        <div className="p-4 rounded-2xl text-center space-y-2.5 border bg-slate-900 border-white/15 max-w-sm mx-auto text-white shadow-2xl">
          <Trophy
            className={`w-8 h-8 mx-auto ${
              finalOutcome === 'X'
                ? 'text-amber-400'
                : finalOutcome === 'O'
                ? 'text-rose-400'
                : 'text-slate-300'
            }`}
          />
          {finalOutcome === 'X' && (
            <>
              <div className="text-lg font-black text-emerald-400">🎉 অভিনন্দন! সিরিজ জিতেছেন!</div>
              <div className="text-xs font-bold text-slate-300">
                ফাইনাল স্কোর {scores.player}-{scores.opponent} · +৳{payout}!
              </div>
            </>
          )}
          {finalOutcome === 'O' && (
            <>
              <div className="text-lg font-black text-rose-400">{opponent.name} সিরিজ জয়ী হয়েছেন!</div>
              <div className="text-xs text-slate-300">
                ফাইনাল স্কোর {scores.player}-{scores.opponent} · পরের রাউন্ডে আবার লড়ুন।
              </div>
            </>
          )}
          {finalOutcome === 'DRAW' && (
            <>
              <div className="text-lg font-black text-amber-300">সিরিজ সমতায় (ড্র) শেষ!</div>
              <div className="text-xs font-bold text-emerald-400">
                দুই দলের স্কোর সমান! আরেকটি ম্যাচ খেলুন।
              </div>
            </>
          )}

          <div className="pt-1 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={onPlayAgain}
              className="px-4 py-2.5 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>নতুন সিরিজ</span>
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
  );
};
