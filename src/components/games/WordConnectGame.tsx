import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, HelpCircle, Timer, Lightbulb, Shuffle, RotateCcw } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playMatchPopSound,
  playSuccessSound,
  playErrorSound,
} from '../../utils/audio';

interface WordConnectGameProps {
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

interface PuzzleItem {
  clue: string;
  word: string;
  parts: string[];
}

const EASY_PUZZLES: PuzzleItem[] = [
  { clue: 'পৃথিবীর একমাত্র প্রাকৃতিক উপগ্রহ ও রাতের আলোর উৎস', word: 'চাঁদ', parts: ['চাঁ', 'দ'] },
  { clue: 'বাংলাদেশের প্রধান ও দীর্ঘতম সেতু যে নদীর ওপর নির্মিত', word: 'পদ্মা', parts: ['প', 'দ্মা'] },
  { clue: 'উদ্ভিদ যে প্রক্রিয়ায় সূর্যালোকের সাহায্যে খাদ্য তৈরি করে, তার মূল উৎস', word: 'সূর্য', parts: ['সূ', 'র্য'] },
  { clue: 'বিশ্বের বৃহত্তম ম্যানগ্রোভ বনভূমি যা বাংলাদেশের দক্ষিণে অবস্থিত', word: 'সুন্দরবন', parts: ['সুন', 'দর', 'বন'] },
  { clue: 'পৃথিবীর সবচেয়ে দ্রুতগামী স্থলচর প্রাণী', word: 'চিতাবাঘ', parts: ['চি', 'তা', 'বাঘ'] },
  { clue: 'বাংলাদেশের রাজধানী ও মেট্রোরেলের শহর', word: 'ঢাকা', parts: ['ঢা', 'কা'] },
  { clue: 'শ্বাসপ্রশ্বাসের জন্য মানবদেহের সবচেয়ে জরুরি গ্যাস', word: 'অক্সিজেন', parts: ['অ', 'ক্সি', 'জে', 'ন'] },
];

const HARD_PUZZLES: PuzzleItem[] = [
  { clue: 'বিশ্বের সর্বোচ্চ পর্বতমালা ও এভারেস্ট শৃঙ্গের অবস্থান', word: 'হিমালয়', parts: ['হি', 'মা', 'ল', 'য়'] },
  { clue: 'তথ্যপ্রযুক্তি যুগের সবচেয়ে গুরুত্বপূর্ণ যন্ত্র যা ডেটা প্রসেস করে', word: 'কম্পিউটার', parts: ['কম', 'পিউ', 'টা', 'র'] },
  { clue: 'যে বিশাল শূন্যস্থানে গ্রহ, নক্ষত্র ও গ্যালাক্সি ভাসমান থাকে', word: 'মহাকাশ', parts: ['ম', 'হা', 'কা', 'শ'] },
  { clue: 'বিশ্বকাপ ক্রীড়ার সবচেয়ে বড় বিশ্ব আসর যেখানে ৫ রিং প্রতীক', word: 'অলিম্পিক', parts: ['অ', 'লিম', 'পিক'] },
  { clue: 'সৌরজগতের বৃহত্তম গ্রহ (আয়তনে পৃথিবীর ১,৩০০ গুণ)', word: 'বৃহস্পতি', parts: ['বৃ', 'হ', 'স্প', 'তি'] },
  { clue: 'রয়েল বেঙ্গল বাঘের জন্য বিশ্বখ্যাত প্রাণী', word: 'টাইগার', parts: ['টা', 'ই', 'গা', 'র'] },
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const WordConnectGame: React.FC<WordConnectGameProps> = ({
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isHard = roundNumber >= 3;
  const stageCount = 3;

  const stages = useMemo(() => {
    const pool = isHard ? HARD_PUZZLES : EASY_PUZZLES;
    return shuffleArray(pool).slice(0, stageCount);
  }, [roundNumber, isHard]);

  const [stageIdx, setStageIdx] = useState(0);
  const currentPuzzle = stages[stageIdx];

  const [tileOrder, setTileOrder] = useState<{ id: number; text: string }[]>(() =>
    shuffleArray(stages[0].parts.map((text, id) => ({ id, text })))
  );
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [hintsLeft, setHintsLeft] = useState(2);
  const [timeLeft, setTimeLeft] = useState(isHard ? 45 : 75);
  const [isFinished, setIsFinished] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [shakeWrong, setShakeWrong] = useState(false);
  const [message, setMessage] = useState('');

  const payout = Math.round(entryFee * multiplier);

  useEffect(() => {
    const p = stages[stageIdx];
    setTileOrder(shuffleArray(p.parts.map((text, id) => ({ id, text }))));
    setSelectedIds([]);
  }, [stageIdx, stages]);

  useEffect(() => {
    if (isFinished) return;
    const t = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setIsFinished(true);
          setIsSuccess(false);
          playErrorSound();
          setMessage(`⏱️ সময় শেষ! সঠিক উত্তর ছিল: "${currentPuzzle.word}"`);
          onLoss();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isFinished, currentPuzzle.word, onLoss]);

  const formedParts = selectedIds.map((id) => tileOrder.find((t) => t.id === id)?.text || '');

  const handlePickTile = (tileId: number) => {
    if (isFinished || selectedIds.includes(tileId)) return;
    playClickSound();
    const nextIds = [...selectedIds, tileId];
    setSelectedIds(nextIds);

    const nextWord = nextIds.map((id) => tileOrder.find((t) => t.id === id)?.text || '').join('');
    if (nextIds.length === currentPuzzle.parts.length) {
      if (nextWord === currentPuzzle.word) {
        if (stageIdx + 1 >= stageCount) {
          setIsFinished(true);
          setIsSuccess(true);
          playSuccessSound();
          try {
            confetti({ particleCount: 75, spread: 70, origin: { y: 0.6 } });
          } catch {}
          setMessage(`🎉 অসাধারণ! ৩টি ধাঁধাই সঠিকভাবে সমাধান হয়েছে (+৳${payout})`);
          onWin(payout);
        } else {
          playMatchPopSound(stageIdx + 1);
          setMessage(`✅ দারুণ! "${currentPuzzle.word}" সঠিক! পরের শব্দ...`);
          setTimeout(() => {
            setMessage('');
            setStageIdx((s) => s + 1);
          }, 650);
        }
      } else {
        playErrorSound();
        setShakeWrong(true);
        setMessage('❌ অক্ষরক্রম ঠিক হয়নি — আবার চেষ্টা করুন');
        setTimeout(() => {
          setShakeWrong(false);
          setSelectedIds([]);
        }, 500);
      }
    }
  };

  const handleHint = () => {
    if (isFinished || hintsLeft <= 0) return;
    const nextSlotIdx = selectedIds.length;
    if (nextSlotIdx >= currentPuzzle.parts.length) return;
    const expectedText = currentPuzzle.parts[nextSlotIdx];
    const matchTile = tileOrder.find(
      (t) => t.text === expectedText && !selectedIds.includes(t.id)
    );
    if (matchTile) {
      setHintsLeft((h) => h - 1);
      handlePickTile(matchTile.id);
    }
  };

  const handleShuffle = () => {
    if (isFinished) return;
    playClickSound();
    setTileOrder((prev) => shuffleArray(prev));
  };

  const handleClear = () => {
    if (isFinished) return;
    playClickSound();
    setSelectedIds([]);
  };

  return (
    <div className="space-y-3.5 select-none">
      <div className="bg-slate-800/90 border border-white/10 rounded-xl p-3 flex items-center justify-between text-xs text-white">
        <div className="flex items-center gap-2 font-bold">
          <HelpCircle className="w-4 h-4 text-emerald-400" />
          <span>সাধারণ জ্ঞান শব্দ {stageIdx + 1} / {stageCount}</span>
          <div className="flex gap-1 ml-1">
            {stages.map((_, i) => (
              <span
                key={i}
                className={`w-2.5 h-2.5 rounded-full ${
                  i < stageIdx
                    ? 'bg-emerald-400'
                    : i === stageIdx
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
        <div className={`font-mono font-black flex items-center gap-1 ${timeLeft <= 10 ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}`}>
          <Timer className="w-3.5 h-3.5" />
          {timeLeft}s
        </div>
      </div>

      <div className="bg-gradient-to-b from-slate-800 to-slate-900 border border-white/10 rounded-2xl p-4 sm:p-5 text-center space-y-4">
        <div className="text-xs text-amber-300 font-bold">💡 সংকেত:</div>
        <p className="text-sm sm:text-base font-bold text-white leading-relaxed">
          "{currentPuzzle.clue}"
        </p>

        <div className={`flex items-center justify-center gap-2 pt-1 ${shakeWrong ? 'animate-bounce' : ''}`}>
          {currentPuzzle.parts.map((_, idx) => {
            const val = formedParts[idx];
            return (
              <div
                key={idx}
                className={`min-w-[48px] h-12 px-3 rounded-xl border-2 flex items-center justify-center font-black text-lg transition-all ${
                  val
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-lg shadow-emerald-950/50'
                    : 'bg-slate-950/60 border-dashed border-slate-600 text-slate-600'
                }`}
              >
                {val || '?'}
              </div>
            );
          })}
        </div>
      </div>

      {message && (
        <div
          className={`p-3 rounded-xl text-center text-xs font-bold border ${
            isSuccess || message.startsWith('✅')
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/70 border-rose-500/40 text-rose-300'
          }`}
        >
          {message}
        </div>
      )}

      {!isFinished && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {tileOrder.map((tile) => {
              const used = selectedIds.includes(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={used}
                  onClick={() => handlePickTile(tile.id)}
                  className={`min-w-[56px] h-14 px-4 rounded-2xl font-black text-xl transition-all cursor-pointer ${
                    used
                      ? 'bg-slate-800/40 text-slate-600 border border-white/5 scale-90 cursor-not-allowed'
                      : 'bg-gradient-to-b from-emerald-500 to-[#2b8f29] hover:from-emerald-400 hover:to-[#36AB33] text-white border border-emerald-300/30 shadow-lg shadow-emerald-950/60 active:scale-90'
                  }`}
                >
                  {tile.text}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2 max-w-[320px] mx-auto pt-1">
            <button
              type="button"
              onClick={handleShuffle}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>অদলবদল</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>মুছুন</span>
            </button>
            <button
              type="button"
              onClick={handleHint}
              disabled={hintsLeft <= 0}
              className="py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>হিন্ট ({hintsLeft})</span>
            </button>
          </div>
        </div>
      )}

      {isFinished && (
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 py-3 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-bold rounded-xl text-sm transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>আবার খেলুন</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-sm transition-all cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      )}
    </div>
  );
};
