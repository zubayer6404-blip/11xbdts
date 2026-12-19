import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Timer, Eraser, Pencil, Lightbulb, Undo2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playMatchPopSound,
  playSuccessSound,
  playErrorSound,
} from '../../utils/audio';

interface SudokuChallengeGameProps {
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

const BASE_SOLUTION = [
  [5, 3, 4, 6, 7, 8, 9, 1, 2],
  [6, 7, 2, 1, 9, 5, 3, 4, 8],
  [1, 9, 8, 3, 4, 2, 5, 6, 7],
  [8, 5, 9, 7, 6, 1, 4, 2, 3],
  [4, 2, 6, 8, 5, 3, 7, 9, 1],
  [7, 1, 3, 9, 2, 4, 8, 5, 6],
  [9, 6, 1, 5, 3, 7, 2, 8, 4],
  [2, 8, 7, 4, 1, 9, 6, 3, 5],
  [3, 4, 5, 2, 8, 6, 1, 7, 9],
];

function generatePuzzle(isHard: boolean) {
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5);
  const solution = BASE_SOLUTION.map((row) => row.map((v) => digits[v - 1]));

  const cluesToKeep = isHard ? 32 : 48;
  const allCells = Array.from({ length: 81 }, (_, i) => i).sort(() => Math.random() - 0.5);
  const keepSet = new Set(allCells.slice(0, cluesToKeep));

  const grid = solution.map((row, r) =>
    row.map((val, c) => (keepSet.has(r * 9 + c) ? val : 0))
  );
  const fixed = solution.map((row, r) => row.map((_, c) => keepSet.has(r * 9 + c)));
  return { grid, fixed, solution };
}

export const SudokuChallengeGame: React.FC<SudokuChallengeGameProps> = ({
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const puzzle = useMemo(() => generatePuzzle(isHard), [roundNumber, isHard]);

  const [grid, setGrid] = useState<number[][]>(() => puzzle.grid.map((r) => [...r]));
  const [history, setHistory] = useState<number[][][]>([]);
  const [notes, setNotes] = useState<Record<string, number[]>>({});
  const [noteMode, setNoteMode] = useState<boolean>(false);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [mistakes, setMistakes] = useState<number>(0);
  const [hintsLeft, setHintsLeft] = useState<number>(2);
  const [timeLeft, setTimeLeft] = useState<number>(isHard ? 150 : 210);
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);

  const payout = Math.round(entryFee * multiplier);

  // Remaining count per digit 1..9
  const digitCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const val = grid[r][c];
        if (val > 0 && val === puzzle.solution[r][c]) {
          counts[val] += 1;
        }
      }
    }
    return counts;
  }, [grid, puzzle.solution]);

  useEffect(() => {
    if (result) return;
    if (timeLeft <= 0) {
      setResult('LOSS');
      playErrorSound();
      onLoss();
      return;
    }
    const timer = window.setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearInterval(timer);
  }, [result, timeLeft, onLoss]);

  const checkWin = (nextGrid: number[][]) => {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (nextGrid[r][c] !== puzzle.solution[r][c]) return false;
      }
    }
    return true;
  };

  const clearRelatedNotes = (row: number, col: number, num: number) => {
    setNotes((prev) => {
      const updated = { ...prev };
      for (let i = 0; i < 9; i++) {
        const rKey = `${row}-${i}`;
        if (updated[rKey]) updated[rKey] = updated[rKey].filter((n) => n !== num);
        const cKey = `${i}-${col}`;
        if (updated[cKey]) updated[cKey] = updated[cKey].filter((n) => n !== num);
      }
      const br = Math.floor(row / 3) * 3;
      const bc = Math.floor(col / 3) * 3;
      for (let rr = br; rr < br + 3; rr++) {
        for (let cc = bc; cc < bc + 3; cc++) {
          const bKey = `${rr}-${cc}`;
          if (updated[bKey]) updated[bKey] = updated[bKey].filter((n) => n !== num);
        }
      }
      delete updated[`${row}-${col}`];
      return updated;
    });
  };

  const handleNumberInput = (num: number) => {
    if (result || !selected) return;
    const [r, c] = selected;
    if (puzzle.fixed[r][c]) return;

    if (noteMode) {
      playClickSound();
      const key = `${r}-${c}`;
      setNotes((prev) => {
        const cur = prev[key] || [];
        return {
          ...prev,
          [key]: cur.includes(num) ? cur.filter((x) => x !== num) : [...cur, num],
        };
      });
      return;
    }

    setHistory((h) => [...h.slice(-15), grid.map((row) => [...row])]);
    const nextGrid = grid.map((row) => [...row]);
    nextGrid[r][c] = num;
    setGrid(nextGrid);

    if (num !== puzzle.solution[r][c]) {
      playErrorSound();
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      if (nextMistakes >= 3) {
        setResult('LOSS');
        onLoss();
      }
    } else {
      playMatchPopSound(1);
      clearRelatedNotes(r, c, num);
      if (checkWin(nextGrid)) {
        setResult('WIN');
        playSuccessSound();
        try {
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.65 } });
        } catch {}
        onWin(payout);
      }
    }
  };

  const handleUndo = () => {
    if (result || history.length === 0) return;
    playClickSound();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGrid(prev);
  };

  const handleErase = () => {
    if (result || !selected) return;
    const [r, c] = selected;
    if (puzzle.fixed[r][c]) return;
    playClickSound();
    setHistory((h) => [...h.slice(-15), grid.map((row) => [...row])]);
    const nextGrid = grid.map((row) => [...row]);
    nextGrid[r][c] = 0;
    setGrid(nextGrid);
  };

  const handleHint = () => {
    if (result || hintsLeft <= 0 || !selected) return;
    const [r, c] = selected;
    if (puzzle.fixed[r][c] || grid[r][c] === puzzle.solution[r][c]) return;
    playSuccessSound();
    const nextGrid = grid.map((row) => [...row]);
    const val = puzzle.solution[r][c];
    nextGrid[r][c] = val;
    setGrid(nextGrid);
    clearRelatedNotes(r, c, val);
    setHintsLeft((h) => h - 1);
    if (checkWin(nextGrid)) {
      setResult('WIN');
      onWin(payout);
    }
  };

  const selectedVal = selected ? grid[selected[0]][selected[1]] : 0;

  return (
    <div className="space-y-3 select-none">
      {/* Dark Play Store HUD */}
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3 py-2 text-xs text-white">
        <div className="font-bold text-rose-400">ভুল: {mistakes} / ৩</div>
        <div className="font-bold text-slate-300">{isHard ? 'মাস্টার ৯×৯ 🔥' : 'ক্লাসিক ৯×৯'}</div>
        <div className="flex items-center gap-1 font-black tabular-nums">
          <Timer className={`w-4 h-4 ${timeLeft <= 20 ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}`} />
          <span>{Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}</span>
        </div>
      </div>

      {/* 9x9 Crisp Play Store Sudoku Grid */}
      <div className="w-full max-w-[380px] mx-auto aspect-square grid grid-cols-9 border-2 border-emerald-500/50 bg-white rounded-xl overflow-hidden shadow-2xl">
        {grid.map((row, r) =>
          row.map((val, c) => {
            const isFixed = puzzle.fixed[r][c];
            const isSelected = selected?.[0] === r && selected?.[1] === c;
            const isRelated =
              selected &&
              (selected[0] === r ||
                selected[1] === c ||
                (Math.floor(selected[0] / 3) === Math.floor(r / 3) &&
                  Math.floor(selected[1] / 3) === Math.floor(c / 3)));
            const isSameNum = selectedVal > 0 && val === selectedVal;
            const isWrong = val > 0 && val !== puzzle.solution[r][c];
            const cellNotes = notes[`${r}-${c}`] || [];

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelected([r, c]);
                }}
                className={`relative flex items-center justify-center text-sm sm:text-base font-bold cursor-pointer border-slate-200 ${
                  c % 3 === 2 && c < 8 ? 'border-r-2 border-r-slate-800' : 'border-r'
                } ${
                  r % 3 === 2 && r < 8 ? 'border-b-2 border-b-slate-800' : 'border-b'
                } ${
                  isWrong
                    ? 'bg-rose-100'
                    : isSelected
                    ? 'bg-emerald-300/70'
                    : isSameNum
                    ? 'bg-emerald-200/55'
                    : isRelated
                    ? 'bg-slate-100'
                    : 'bg-white'
                }`}
              >
                {val > 0 ? (
                  <span
                    className={
                      isWrong
                        ? 'text-rose-600 font-black'
                        : isFixed
                        ? 'text-slate-900 font-black'
                        : 'text-[#1e7a1c] font-extrabold'
                    }
                  >
                    {val}
                  </span>
                ) : cellNotes.length > 0 ? (
                  <span className="text-[8px] leading-tight text-slate-500 grid grid-cols-3 w-full h-full p-0.5">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                      <span key={n} className="flex items-center justify-center">
                        {cellNotes.includes(n) ? n : ''}
                      </span>
                    ))}
                  </span>
                ) : null}
              </button>
            );
          })
        )}
      </div>

      {/* Tools + Smart Number Pad with remaining counts */}
      {!result ? (
        <div className="max-w-[380px] mx-auto space-y-2">
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 border border-white/10 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>আনডু</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setNoteMode((n) => !n);
              }}
              className={`py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                noteMode
                  ? 'bg-[#36AB33] text-white border-emerald-400'
                  : 'bg-slate-800 text-slate-200 border-white/10'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>নোট</span>
            </button>
            <button
              type="button"
              onClick={handleErase}
              className="py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 border border-white/10 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>মুছুন</span>
            </button>
            <button
              type="button"
              onClick={handleHint}
              disabled={hintsLeft <= 0}
              className="py-2 rounded-xl text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>হিন্ট ({hintsLeft})</span>
            </button>
          </div>

          <div className="grid grid-cols-9 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
              const remaining = 9 - (digitCounts[n] || 0);
              const done = remaining <= 0;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={done}
                  onClick={() => handleNumberInput(n)}
                  className={`py-2 rounded-xl flex flex-col items-center justify-center border shadow-xs cursor-pointer active:scale-95 transition-all ${
                    done
                      ? 'bg-slate-800/40 border-white/5 text-slate-600 opacity-40 cursor-not-allowed'
                      : 'bg-slate-800 hover:bg-emerald-600 border-white/15 text-white'
                  }`}
                >
                  <span className="font-black text-base leading-none">{n}</span>
                  <span className="text-[9px] text-slate-400 leading-none mt-0.5">{remaining}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border border-white/15 text-white rounded-2xl p-4 text-center space-y-3">
          <div className={`text-base font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
            {result === 'WIN' ? `দারুণ! ৯×৯ সুডোকু সম্পন্ন (+৳${payout})` : '৩টি ভুল বা সময় শেষ হয়েছে!'}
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
