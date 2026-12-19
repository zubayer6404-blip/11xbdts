import React, { useState, useMemo, useEffect } from 'react';
import { Chess, Square } from 'chess.js';
import { RefreshCw, Timer, Crown } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playBounceSound,
  playSuccessSound,
  playErrorSound,
} from '../../utils/audio';
import { pickBangladeshiOpponents } from '../../utils/players';
import { getRuntimeEffectiveWinRate } from '../../utils/winRate';

interface ChessChallengeGameProps {
  playerName?: string;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

const PIECE_UNICODE: Record<string, string> = {
  wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
};

const PIECE_VALUES: Record<string, number> = {
  p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000,
};

const STARTING_COUNTS: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = {
  p: 8, n: 2, b: 2, r: 2, q: 1,
};

function evaluateBoard(game: Chess): number {
  if (game.isCheckmate()) return game.turn() === 'w' ? -99999 : 99999;
  if (game.isDraw()) return 0;
  let total = 0;
  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const centerBonus = (r >= 2 && r <= 5 && c >= 2 && c <= 5) ? 14 : 0;
      const val = (PIECE_VALUES[sq.type] || 0) + centerBonus;
      total += sq.color === 'b' ? val : -val;
    }
  }
  return total;
}

function pickBestBlackMove(game: Chess, depth: number, slipChance = 0): string | null {
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return null;

  const scored: { san: string; score: number }[] = [];

  for (const m of moves) {
    game.move(m);
    let score: number;
    if (depth <= 1) {
      score = evaluateBoard(game) + (m.captured ? 30 : 0) + (game.inCheck() ? 25 : 0);
    } else {
      const replies = game.moves({ verbose: true });
      if (replies.length === 0) {
        score = evaluateBoard(game);
      } else {
        let worstReply = Infinity;
        for (const r of replies.slice(0, 20)) {
          game.move(r);
          const s = evaluateBoard(game);
          game.undo();
          if (s < worstReply) worstReply = s;
        }
        score = worstReply;
      }
    }
    game.undo();
    scored.push({ san: m.san, score });
  }

  scored.sort((a, b) => b.score - a.score);
  const topScore = scored[0].score;
  if (scored.length > 1 && Math.random() < slipChance) {
    const windowSize = Math.min(scored.length, Math.max(2, Math.floor(scored.length * 0.35)));
    const pickIdx = 1 + Math.floor(Math.random() * (windowSize - 1));
    return scored[pickIdx]?.san || scored[0].san;
  }

  const bestMoves = scored.filter((item) => item.score === topScore).map((item) => item.san);
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] || moves[0].san;
}

export const ChessChallengeGame: React.FC<ChessChallengeGameProps> = ({
  playerName = 'আপনি',
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const opponent = useMemo(() => pickBangladeshiOpponents(1)[0], [roundNumber]);

  const [chess] = useState<Chess>(() => new Chess());
  const [fen, setFen] = useState<string>(() => chess.fen());
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(isHard ? 120 : 180);
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('সাদা গুটি নিয়ে খেলুন — যেকোনো একটি গুটিতে ট্যাপ করুন');

  const payout = Math.round(entryFee * multiplier);

  // Material calculation from current board
  const materialInfo = useMemo(() => {
    const countsW: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    const countsB: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    let wScore = 0;
    let bScore = 0;
    for (const row of chess.board()) {
      for (const cell of row) {
        if (!cell || cell.type === 'k') continue;
        if (cell.color === 'w') {
          countsW[cell.type] += 1;
          wScore += PIECE_VALUES[cell.type] / 100;
        } else {
          countsB[cell.type] += 1;
          bScore += PIECE_VALUES[cell.type] / 100;
        }
      }
    }
    const capturedByWhite: string[] = [];
    const capturedByBlack: string[] = [];
    (['q', 'r', 'b', 'n', 'p'] as const).forEach((t) => {
      for (let i = 0; i < Math.max(0, STARTING_COUNTS[t] - countsB[t]); i++) {
        capturedByWhite.push(PIECE_UNICODE[`b${t}`]);
      }
      for (let i = 0; i < Math.max(0, STARTING_COUNTS[t] - countsW[t]); i++) {
        capturedByBlack.push(PIECE_UNICODE[`w${t}`]);
      }
    });
    return {
      capturedByWhite,
      capturedByBlack,
      whiteLead: Math.round(wScore - bScore),
    };
  }, [chess, fen]);

  // Chess clock
  useEffect(() => {
    if (result) return;
    if (timeLeft <= 0) {
      setResult('LOSS');
      playErrorSound();
      onLoss();
      return;
    }
    const timer = window.setInterval(() => {
      if (chess.turn() === 'w') {
        setTimeLeft((t) => t - 1);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [result, timeLeft, chess, onLoss]);

  // Opponent turn with natural human thinking delay
  useEffect(() => {
    if (result || chess.turn() !== 'b') return;

    const thinkMs = 750 + Math.random() * 1450 + (Math.random() < 0.2 ? 600 : 0);
    const adminRate = getRuntimeEffectiveWinRate();
    const depth = adminRate !== null ? (adminRate >= 55 ? 1 : 2) : isHard ? 2 : 1;
    const slipChance =
      adminRate !== null
        ? Math.min(0.85, Math.max(0.02, adminRate / 100))
        : isHard
          ? 0.08
          : 0.16;

    const timer = window.setTimeout(() => {
      const san = pickBestBlackMove(chess, depth, slipChance);
      if (san) {
        const mv = chess.move(san);
        if (mv) {
          setLastMove({ from: mv.from, to: mv.to });
          playBounceSound(mv.captured ? 1 : 0.4);
        }
        setFen(chess.fen());
      }

      if (chess.isCheckmate()) {
        setResult('LOSS');
        playErrorSound();
        setStatusMsg(`${opponent.name} কিস্তিমাত (Checkmate) করেছে!`);
        onLoss();
      } else if (chess.isDraw()) {
        setResult('WIN');
        playSuccessSound();
        onWin(entryFee);
      } else if (chess.inCheck()) {
        setStatusMsg('⚠️ সাবধান! আপনার রাজা চেক (Check) অবস্থায় আছে!');
      } else {
        setStatusMsg('আপনার চাল! সাদা গুটি এগিয়ে নিন');
      }
    }, thinkMs);

    return () => window.clearTimeout(timer);
  }, [fen, result, chess, isHard, opponent.name, entryFee, onLoss, onWin]);

  const executeWhiteMove = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => {
    const move = chess.move({ from, to, promotion });
    if (!move) return;
    playBounceSound(move.captured ? 1 : 0.45);
    setSelectedSquare(null);
    setLegalTargets([]);
    setPromotionPending(null);
    setLastMove({ from: move.from, to: move.to });
    setFen(chess.fen());

    if (chess.isCheckmate()) {
      setResult('WIN');
      playSuccessSound();
      try {
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.65 } });
      } catch {}
      setStatusMsg(`চমৎকার! কিস্তিমাত করে জয়ী (+৳${payout})`);
      onWin(payout);
      return;
    }
    if (chess.isDraw()) {
      setResult('WIN');
      playSuccessSound();
      onWin(entryFee);
      return;
    }
    setStatusMsg(`${opponent.name} চাল ভাবছে...`);
  };

  const handleSquareClick = (sq: Square) => {
    if (result || chess.turn() !== 'w' || promotionPending) return;

    if (selectedSquare && legalTargets.includes(sq)) {
      const piece = chess.get(selectedSquare);
      const targetRank = sq[1];
      if (piece?.type === 'p' && targetRank === '8') {
        playClickSound();
        setPromotionPending({ from: selectedSquare, to: sq });
        return;
      }
      executeWhiteMove(selectedSquare, sq);
      return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === 'w') {
      playClickSound();
      setSelectedSquare(sq);
      const moves = chess.moves({ square: sq, verbose: true });
      setLegalTargets(moves.map((m) => m.to));
    } else {
      setSelectedSquare(null);
      setLegalTargets([]);
    }
  };

  const board = chess.board();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  return (
    <div className="space-y-2.5 select-none">
      {/* Top Player Bar (Black AI + Captured White Pieces) */}
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3 py-2 text-xs text-white">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-900 border border-white/15 flex items-center justify-center text-base">
            ♚
          </div>
          <div className="min-w-0">
            <div className="font-bold text-slate-200 truncate">{opponent.name}</div>
            <div className="text-[11px] text-amber-300/90 tracking-tight min-h-[16px]">
              {materialInfo.capturedByBlack.join('')}
              {materialInfo.whiteLead < 0 && (
                <span className="ml-1 font-bold text-rose-400">+{Math.abs(materialInfo.whiteLead)}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 font-black tabular-nums bg-slate-900 px-2.5 py-1 rounded-lg border border-white/10">
          <Timer className={`w-4 h-4 ${timeLeft <= 20 ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}`} />
          <span>{Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}</span>
        </div>
      </div>

      {/* Status Banner */}
      <div className="text-center text-xs font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 rounded-lg py-1.5 px-3">
        {statusMsg}
      </div>

      {/* Real 8x8 Interactive Chessboard */}
      <div className="relative w-full max-w-[420px] mx-auto aspect-square rounded-xl overflow-hidden border-4 border-amber-900/90 shadow-2xl grid grid-cols-8">
        {board.map((row, rIdx) =>
          row.map((sqObj, cIdx) => {
            const rank = 8 - rIdx;
            const sq = `${files[cIdx]}${rank}` as Square;
            const isLight = (rIdx + cIdx) % 2 === 0;
            const isSelected = selectedSquare === sq;
            const isLegal = legalTargets.includes(sq);
            const isLast = lastMove?.from === sq || lastMove?.to === sq;
            const isKingInCheck = sqObj?.type === 'k' && sqObj.color === chess.turn() && chess.inCheck();

            return (
              <button
                key={sq}
                type="button"
                onClick={() => handleSquareClick(sq)}
                className={`relative aspect-square flex items-center justify-center text-2xl sm:text-3xl transition-colors cursor-pointer ${
                  isKingInCheck
                    ? 'bg-rose-500'
                    : isSelected
                    ? 'bg-amber-300'
                    : isLast
                    ? isLight
                      ? 'bg-[#f6f669]'
                      : 'bg-[#baca2b]'
                    : isLight
                    ? 'bg-[#eeeed2]'
                    : 'bg-[#769656]'
                }`}
              >
                {cIdx === 0 && (
                  <span
                    className={`absolute top-0.5 left-0.5 text-[9px] font-bold leading-none ${
                      isLight ? 'text-[#769656]' : 'text-[#eeeed2]'
                    }`}
                  >
                    {rank}
                  </span>
                )}
                {rIdx === 7 && (
                  <span
                    className={`absolute bottom-0.5 right-0.5 text-[9px] font-bold leading-none ${
                      isLight ? 'text-[#769656]' : 'text-[#eeeed2]'
                    }`}
                  >
                    {files[cIdx]}
                  </span>
                )}

                {isLegal && !sqObj && (
                  <span className="w-3 h-3 rounded-full bg-black/25 pointer-events-none" />
                )}
                {isLegal && sqObj && (
                  <span className="absolute inset-0.5 rounded-full border-[3px] border-black/30 pointer-events-none" />
                )}
                {sqObj && (
                  <span
                    className={`leading-none ${
                      sqObj.color === 'w'
                        ? 'text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]'
                        : 'text-slate-900'
                    }`}
                  >
                    {PIECE_UNICODE[`${sqObj.color}${sqObj.type}`]}
                  </span>
                )}
              </button>
            );
          })
        )}

        {/* Pawn Promotion Picker Overlay */}
        {promotionPending && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center p-4 z-10">
            <div className="bg-slate-900 border border-white/15 rounded-2xl p-4 text-center space-y-3 shadow-2xl">
              <div className="text-xs font-bold text-amber-300">সৈন্য পদোন্নতি — কোন গুটি নেবেন?</div>
              <div className="flex gap-2.5 justify-center">
                {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => executeWhiteMove(promotionPending.from, promotionPending.to, promo)}
                    className="w-12 h-12 rounded-xl bg-slate-800 hover:bg-emerald-600 text-white text-3xl flex items-center justify-center border border-white/15 cursor-pointer"
                  >
                    {PIECE_UNICODE[`w${promo}`]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Player Bar (White User + Captured Black Pieces) */}
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3 py-2 text-xs text-white">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-white text-slate-900 flex items-center justify-center text-base font-bold">
            ♔
          </div>
          <div className="min-w-0">
            <div className="font-black text-white truncate">{playerName} (আপনি)</div>
            <div className="text-[11px] text-emerald-300 tracking-tight min-h-[16px]">
              {materialInfo.capturedByWhite.join('')}
              {materialInfo.whiteLead > 0 && (
                <span className="ml-1 font-bold text-emerald-400">+{materialInfo.whiteLead}</span>
              )}
            </div>
          </div>
        </div>
        <span className="text-[11px] font-bold text-slate-300">
          {isHard ? 'চ্যালেঞ্জ ম্যাচ' : 'ক্লাসিক ম্যাচ'}
        </span>
      </div>

      {result && (
        <div className="bg-slate-900 border border-white/15 text-white rounded-2xl p-4 text-center space-y-3">
          <Crown className={`w-8 h-8 mx-auto ${result === 'WIN' ? 'text-amber-400' : 'text-slate-400'}`} />
          <div className={`text-base font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
            {result === 'WIN' ? `বিজয়ী! +৳${payout}` : `${opponent.name} বিজয়ী হয়েছে`}
          </div>
          <div className="flex gap-2 justify-center">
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
  );
};
