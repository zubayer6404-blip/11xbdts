import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  BookOpen,
  CheckCircle,
  XCircle,
  Timer,
  Award,
  AlertCircle,
  Play,
  ArrowLeft,
  Trophy,
  RotateCcw,
  Loader2,
  Flag,
  Radio,
  WifiOff,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserProfile, QuizQuestion } from '../types';
import { INITIAL_QUIZ_QUESTIONS } from '../data/quizData';
import { generateProceduralQuizBatch } from '../data/quizGenerator';
import { playClickSound, playSuccessSound, playErrorSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface QuizGameProps {
  user: UserProfile | null;
  onUpdateBalance: (delta: number, reason: string, type: 'QUIZ_WIN' | 'QUIZ_LOSS') => void;
  onOpenAuth: () => void;
  onBack?: () => void;
  initialCategory?: string;
  quizTitle?: string;
}

const CATEGORY_EN: Record<string, string> = {
  'সব': 'All',
  'সাধারণ জ্ঞান': 'General Knowledge',
  'বিজ্ঞান ও প্রযুক্তি': 'Science & Tech',
  'বাংলাদেশ': 'Bangladesh',
  'খেলাধুলা': 'Sports',
};

const QUESTION_TIME_LIMIT = 10;
const SESSION_QUESTION_LIMIT = 10;
const AUTO_ADVANCE_DELAY_MS = 1400;
const LIVE_BATCH_SIZE = 6;
const PREFETCH_THRESHOLD = 3;
const MAX_TRACKED_HISTORY = 2500;
const API_EXCLUDE_LIMIT = 120;
const QUIZ_SEEN_TEXTS_KEY = '11xbdts_quiz_seen_texts_v2';
const QUIZ_DEVICE_ID_KEY = '11xbdts_quiz_device_id_v1';

function generateRandomHex(byteCount: number): string {
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const bytes = new Uint8Array(byteCount);
      window.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback below
  }
  let out = '';
  for (let i = 0; i < byteCount * 2; i++) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out;
}

function getOrCreateQuizDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(QUIZ_DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,48}$/.test(existing)) {
      return existing;
    }
    const created = `dev-${generateRandomHex(10)}`;
    window.localStorage.setItem(QUIZ_DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `dev-${generateRandomHex(10)}`;
  }
}

function getRandomInt(max: number): number {
  if (max <= 1) return 0;
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const limit = Math.floor(0x100000000 / max) * max;
      const buf = new Uint32Array(1);
      let value = 0;
      do {
        window.crypto.getRandomValues(buf);
        value = buf[0];
      } while (value >= limit);
      return value % max;
    }
  } catch {
    // fallback below
  }
  return Math.floor(Math.random() * max);
}

function shuffleArray<T>(items: T[]): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = getRandomInt(i + 1);
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

function shuffleQuestionOptions(question: QuizQuestion): QuizQuestion {
  const optionCount = question.options.length;
  const indices = shuffleArray(Array.from({ length: optionCount }, (_, i) => i));
  const shuffledOptions = indices.map((i) => question.options[i]);
  const shuffledOptionsEn =
    question.optionsEn && question.optionsEn.length === optionCount
      ? indices.map((i) => question.optionsEn![i])
      : question.optionsEn;
  const newCorrectIndex = indices.indexOf(question.correctAnswerIndex);

  return {
    ...question,
    options: shuffledOptions,
    optionsEn: shuffledOptionsEn,
    correctAnswerIndex: newCorrectIndex >= 0 ? newCorrectIndex : question.correctAnswerIndex,
  };
}

function normalizeQuestionText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function loadSeenTexts(category: string): string[] {
  try {
    const raw = window.localStorage.getItem(QUIZ_SEEN_TEXTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = parsed?.[category];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveSeenTexts(category: string, texts: string[]): void {
  try {
    const raw = window.localStorage.getItem(QUIZ_SEEN_TEXTS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const safeMap = parsed && typeof parsed === 'object' ? parsed : {};
    safeMap[category] = texts.slice(-MAX_TRACKED_HISTORY);
    window.localStorage.setItem(QUIZ_SEEN_TEXTS_KEY, JSON.stringify(safeMap));
  } catch {
    // ignore storage errors
  }
}

function buildOfflineBatch(
  pool: QuizQuestion[],
  category: string,
  excludeSet: Set<string>,
  size: number
): QuizQuestion[] {
  const unseenStatic = shuffleArray(
    pool.filter((q) => !excludeSet.has(normalizeQuestionText(q.question)))
  );

  // Interleave fresh procedural questions with unseen static trivia so
  // two devices opening at the exact same moment always see different questions,
  // and once static trivia is exhausted, procedural questions continue forever.
  const targetStaticCount = Math.min(unseenStatic.length, Math.max(1, Math.floor(size / 2)));
  const pickedStatic = unseenStatic.slice(0, targetStaticCount).map(shuffleQuestionOptions);

  const combinedExclude = new Set(excludeSet);
  for (const q of pickedStatic) {
    combinedExclude.add(normalizeQuestionText(q.question));
  }

  const proceduralNeeded = Math.max(0, size - pickedStatic.length);
  const pickedProcedural = generateProceduralQuizBatch(category, proceduralNeeded, combinedExclude);

  const result = [...pickedStatic, ...pickedProcedural];

  // If procedural still fell short for any reason, top up with more unseen static items
  if (result.length < size && unseenStatic.length > targetStaticCount) {
    const extraStatic = unseenStatic
      .slice(targetStaticCount, targetStaticCount + (size - result.length))
      .map(shuffleQuestionOptions);
    result.push(...extraStatic);
  }

  return shuffleArray(result);
}

export const QuizGame: React.FC<QuizGameProps> = ({
  user,
  onUpdateBalance,
  onOpenAuth,
  onBack,
  initialCategory = 'সব',
  quizTitle,
}) => {
  const { isEn } = useLanguage();
  const [hasStarted, setHasStarted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [mode, setMode] = useState<'live' | 'offline'>('live');
  const [questionQueue, setQuestionQueue] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME_LIMIT);
  const [sessionScore, setSessionScore] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [sessionEarnings, setSessionEarnings] = useState(0);
  const [streak, setStreak] = useState(0);
  const [isLoadingBatch, setIsLoadingBatch] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const autoNextTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const prefetchInFlightRef = useRef(false);
  const isMountedRef = useRef(true);
  const modeRef = useRef<'live' | 'offline'>('live');
  const queueRef = useRef<QuizQuestion[]>([]);
  const currentIndexRef = useRef(0);
  const seenHistoryRef = useRef<string[]>([]);
  const seenNormSetRef = useRef<Set<string>>(new Set());
  const deviceIdRef = useRef<string>('');
  const sessionNonceRef = useRef<string>('');

  if (!deviceIdRef.current && typeof window !== 'undefined') {
    deviceIdRef.current = getOrCreateQuizDeviceId();
  }
  if (!sessionNonceRef.current) {
    sessionNonceRef.current = generateRandomHex(8);
  }

  modeRef.current = mode;
  queueRef.current = questionQueue;
  currentIndexRef.current = currentIndex;

  const poolQuestions = useMemo(
    () =>
      initialCategory === 'সব'
        ? INITIAL_QUIZ_QUESTIONS
        : INITIAL_QUIZ_QUESTIONS.filter((q) => q.category === initialCategory),
    [initialCategory]
  );

  const currentQ = questionQueue[currentIndex] || null;

  const clearAutoAdvanceTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  const abortPendingFetch = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    prefetchInFlightRef.current = false;
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearAutoAdvanceTimer();
      abortPendingFetch();
    };
  }, [clearAutoAdvanceTimer, abortPendingFetch]);

  // Reset state cleanly if category prop changes
  useEffect(() => {
    clearAutoAdvanceTimer();
    abortPendingFetch();
    const stored = loadSeenTexts(initialCategory);
    seenHistoryRef.current = stored;
    seenNormSetRef.current = new Set(stored.map(normalizeQuestionText));
    setHasStarted(false);
    setIsFinished(false);
    setMode('live');
    setQuestionQueue([]);
    setCurrentIndex(0);
    setSelectedOption(null);
    setTimedOut(false);
    setIsAnswered(false);
    setIsLoadingBatch(false);
    setLiveError(null);
    setTimeLeft(QUESTION_TIME_LIMIT);
  }, [initialCategory, clearAutoAdvanceTimer, abortPendingFetch]);

  const recordSeenQuestions = useCallback(
    (questions: QuizQuestion[]) => {
      const nextHistory = seenHistoryRef.current.slice();
      for (const q of questions) {
        const norm = normalizeQuestionText(q.question);
        if (!seenNormSetRef.current.has(norm)) {
          seenNormSetRef.current.add(norm);
          nextHistory.push(q.question);
        }
      }
      seenHistoryRef.current = nextHistory.slice(-MAX_TRACKED_HISTORY);
      saveSeenTexts(initialCategory, seenHistoryRef.current);
    },
    [initialCategory]
  );

  const fetchLiveBatch = useCallback(
    async (isInitial: boolean) => {
      if (prefetchInFlightRef.current) return;
      prefetchInFlightRef.current = true;

      if (isInitial) {
        setIsLoadingBatch(true);
      }
      setLiveError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;
      let didTimeout = false;
      const timeoutId = window.setTimeout(() => {
        didTimeout = true;
        controller.abort();
      }, 6000);

      const fallbackToOfflineBank = () => {
        if (!isMountedRef.current) return;
        setMode('offline');
        modeRef.current = 'offline';
        setLiveError(null);
        const chosen = buildOfflineBatch(
          poolQuestions,
          initialCategory,
          seenNormSetRef.current,
          LIVE_BATCH_SIZE
        );
        if (chosen.length > 0) {
          recordSeenQuestions(chosen);
          setQuestionQueue((prev) => {
            const updated = [...prev, ...chosen];
            queueRef.current = updated;
            return updated;
          });
        }
        setIsLoadingBatch(false);
        setTimeLeft(QUESTION_TIME_LIMIT);
      };

      try {
        const response = await fetch('/api/quiz/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            category: initialCategory,
            count: LIVE_BATCH_SIZE,
            deviceId: deviceIdRef.current || getOrCreateQuizDeviceId(),
            sessionNonce: sessionNonceRef.current || generateRandomHex(8),
            excludeQuestions: seenHistoryRef.current.slice(-API_EXCLUDE_LIMIT),
          }),
        });

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json') || response.status === 404 || response.status === 405) {
          fallbackToOfflineBank();
          return;
        }

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof data?.error === 'string' && data.error
              ? data.error
              : isEn
                ? 'Could not load live quiz questions.'
                : 'লাইভ কুইজ প্রশ্ন লোড করা যায়নি।'
          );
        }

        const incoming = Array.isArray(data?.questions)
          ? (data.questions as QuizQuestion[])
          : [];

        if (incoming.length === 0) {
          throw new Error(
            isEn ? 'No fresh questions received. Please retry.' : 'নতুন প্রশ্ন পাওয়া যায়নি। আবার চেষ্টা করুন।'
          );
        }

        const uniqueIncoming = shuffleArray(incoming)
          .filter((q) => !seenNormSetRef.current.has(normalizeQuestionText(q.question)))
          .map(shuffleQuestionOptions);

        const toAppend = uniqueIncoming.slice();
        if (toAppend.length < Math.min(3, LIVE_BATCH_SIZE)) {
          const tempExclude = new Set(seenNormSetRef.current);
          for (const q of toAppend) tempExclude.add(normalizeQuestionText(q.question));
          const filler = generateProceduralQuizBatch(
            initialCategory,
            LIVE_BATCH_SIZE - toAppend.length,
            tempExclude
          );
          toAppend.push(...filler);
        }

        if (!isMountedRef.current || controller.signal.aborted) return;

        recordSeenQuestions(toAppend);
        setQuestionQueue((prev) => {
          const updated = [...prev, ...toAppend];
          queueRef.current = updated;
          return updated;
        });

        // If user was waiting on an exhausted queue, release loading and restart timer cleanly
        setIsLoadingBatch(false);
        setTimeLeft(QUESTION_TIME_LIMIT);
      } catch {
        if (!isMountedRef.current || (controller.signal.aborted && !didTimeout)) return;
        fallbackToOfflineBank();
      } finally {
        window.clearTimeout(timeoutId);
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        prefetchInFlightRef.current = false;
      }
    },
    [initialCategory, isEn, poolQuestions, recordSeenQuestions]
  );

  const ensureQueueHeadroom = useCallback(
    (targetIdx: number) => {
      if (queueRef.current.length >= SESSION_QUESTION_LIMIT) return;
      const remaining = queueRef.current.length - (targetIdx + 1);
      if (modeRef.current === 'live') {
        if (remaining <= PREFETCH_THRESHOLD && !prefetchInFlightRef.current) {
          void fetchLiveBatch(false);
        }
      } else if (remaining <= PREFETCH_THRESHOLD) {
        const moreOffline = buildOfflineBatch(
          poolQuestions,
          initialCategory,
          seenNormSetRef.current,
          LIVE_BATCH_SIZE
        );
        if (moreOffline.length > 0) {
          recordSeenQuestions(moreOffline);
          setQuestionQueue((prev) => {
            const updated = [...prev, ...moreOffline];
            queueRef.current = updated;
            return updated;
          });
        }
      }
    },
    [fetchLiveBatch, initialCategory, poolQuestions, recordSeenQuestions]
  );

  const handleFinishQuiz = useCallback(() => {
    playClickSound();
    clearAutoAdvanceTimer();
    abortPendingFetch();
    setIsLoadingBatch(false);
    setLiveError(null);
    setIsFinished(true);
    try {
      confetti({
        particleCount: 65,
        spread: 75,
        origin: { y: 0.65 },
      });
    } catch {
      // ignore
    }
  }, [clearAutoAdvanceTimer, abortPendingFetch]);

  const scheduleAutoAdvance = useCallback(
    (idxAtAnswer: number) => {
      clearAutoAdvanceTimer();
      const nextIdx = idxAtAnswer + 1;
      if (nextIdx < SESSION_QUESTION_LIMIT) {
        ensureQueueHeadroom(idxAtAnswer);
      }

      autoNextTimerRef.current = window.setTimeout(() => {
        autoNextTimerRef.current = null;
        if (nextIdx >= SESSION_QUESTION_LIMIT) {
          handleFinishQuiz();
          return;
        }
        setCurrentIndex(nextIdx);
        currentIndexRef.current = nextIdx;
        setSelectedOption(null);
        setTimedOut(false);
        setIsAnswered(false);
        setTimeLeft(QUESTION_TIME_LIMIT);

        if (nextIdx >= queueRef.current.length) {
          if (modeRef.current === 'live') {
            setIsLoadingBatch(true);
            if (!prefetchInFlightRef.current) {
              void fetchLiveBatch(true);
            }
          } else {
            const fallbackMore = buildOfflineBatch(
              poolQuestions,
              initialCategory,
              seenNormSetRef.current,
              LIVE_BATCH_SIZE
            );
            if (fallbackMore.length > 0) {
              recordSeenQuestions(fallbackMore);
              setQuestionQueue((prev) => {
                const updated = [...prev, ...fallbackMore];
                queueRef.current = updated;
                return updated;
              });
            }
          }
        } else {
          ensureQueueHeadroom(nextIdx);
        }
      }, AUTO_ADVANCE_DELAY_MS);
    },
    [clearAutoAdvanceTimer, ensureQueueHeadroom, fetchLiveBatch, handleFinishQuiz, initialCategory, poolQuestions, recordSeenQuestions]
  );

  // Reset timer cleanly when user logs in while waiting
  useEffect(() => {
    if (user && !isAnswered && !isFinished && !isLoadingBatch && currentQ) {
      setTimeLeft(QUESTION_TIME_LIMIT);
    }
  }, [user?.id]);

  const handleTimeOut = useCallback(() => {
    if (isAnswered || !user || !hasStarted || isFinished || !currentQ || isLoadingBatch) return;
    setIsAnswered(true);
    setTimedOut(true);
    setAnsweredCount((prev) => prev + 1);
    setWrongCount((prev) => prev + 1);
    playErrorSound();
    setStreak(0);
    setSessionEarnings((prev) => prev - 5);
    onUpdateBalance(-5, isEn ? 'Quiz Time Out (-৳5)' : 'কুইজ সময় শেষ (-৳৫)', 'QUIZ_LOSS');
    scheduleAutoAdvance(currentIndexRef.current);
  }, [isAnswered, user, hasStarted, isFinished, currentQ, isLoadingBatch, onUpdateBalance, isEn, scheduleAutoAdvance]);

  // Countdown runs ONLY when a live question is actively displayed and unanswered
  useEffect(() => {
    if (!user || !hasStarted || isFinished || isAnswered || isLoadingBatch || liveError || !currentQ) {
      return;
    }
    if (timeLeft <= 0) {
      handleTimeOut();
      return;
    }

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [timeLeft, isAnswered, hasStarted, isFinished, isLoadingBatch, liveError, currentQ, user?.id, handleTimeOut]);

  const startLiveSession = () => {
    playClickSound();
    if (!user) {
      onOpenAuth();
      return;
    }
    clearAutoAdvanceTimer();
    abortPendingFetch();

    const stored = loadSeenTexts(initialCategory);
    seenHistoryRef.current = stored;
    seenNormSetRef.current = new Set(stored.map(normalizeQuestionText));
    deviceIdRef.current = getOrCreateQuizDeviceId();
    sessionNonceRef.current = generateRandomHex(8);

    setMode('live');
    modeRef.current = 'live';
    setQuestionQueue([]);
    queueRef.current = [];
    setCurrentIndex(0);
    currentIndexRef.current = 0;
    setSessionScore(0);
    setWrongCount(0);
    setAnsweredCount(0);
    setSessionEarnings(0);
    setStreak(0);
    setSelectedOption(null);
    setTimedOut(false);
    setIsAnswered(false);
    setIsFinished(false);
    setLiveError(null);
    setTimeLeft(QUESTION_TIME_LIMIT);
    setHasStarted(true);
    void fetchLiveBatch(true);
  };

  const handleRetryLive = () => {
    playClickSound();
    setMode('live');
    modeRef.current = 'live';
    setLiveError(null);
    setIsLoadingBatch(true);
    void fetchLiveBatch(true);
  };

  const handleSwitchToOffline = () => {
    playClickSound();
    clearAutoAdvanceTimer();
    abortPendingFetch();
    setMode('offline');
    modeRef.current = 'offline';
    setLiveError(null);

    const chosen = buildOfflineBatch(
      poolQuestions,
      initialCategory,
      seenNormSetRef.current,
      LIVE_BATCH_SIZE
    );
    recordSeenQuestions(chosen);

    setQuestionQueue((prev) => {
      const updated = prev.slice(0, currentIndex).concat(chosen);
      queueRef.current = updated;
      return updated;
    });
    setSelectedOption(null);
    setTimedOut(false);
    setIsAnswered(false);
    setIsLoadingBatch(false);
    setTimeLeft(QUESTION_TIME_LIMIT);
  };

  const handleSelectOption = (idx: number) => {
    if (isAnswered || !hasStarted || isFinished || isLoadingBatch || !currentQ) return;
    if (!user) {
      playErrorSound();
      onOpenAuth();
      return;
    }

    setSelectedOption(idx);
    setTimedOut(false);
    setIsAnswered(true);
    setAnsweredCount((prev) => prev + 1);

    const isCorrect = idx === currentQ.correctAnswerIndex;
    if (isCorrect) {
      playSuccessSound();
      try {
        confetti({
          particleCount: 45,
          spread: 55,
          origin: { y: 0.7 },
        });
      } catch {
        // ignore
      }
      setStreak((prev) => prev + 1);
      setSessionScore((prev) => prev + 1);
      setSessionEarnings((prev) => prev + 10);
      onUpdateBalance(10, isEn ? 'Quiz Correct Answer (+৳10)' : 'কুইজ সঠিক উত্তর (+৳১০)', 'QUIZ_WIN');
    } else {
      playErrorSound();
      setStreak(0);
      setWrongCount((prev) => prev + 1);
      setSessionEarnings((prev) => prev - 5);
      onUpdateBalance(-5, isEn ? 'Quiz Wrong Answer (-৳5)' : 'কুইজ ভুল উত্তর (-৳৫)', 'QUIZ_LOSS');
    }

    scheduleAutoAdvance(currentIndexRef.current);
  };

  const resolvedTitle =
    quizTitle ||
    (isEn ? 'General Knowledge, Science & World Quiz' : 'সাধারণ জ্ঞান, বিজ্ঞান ও বিশ্ব কুইজ');

  const optionBadges = isEn ? ['A', 'B', 'C', 'D'] : ['ক', 'খ', 'গ', 'ঘ'];

  // 1. Intro Screen Before Starting — Timer Does NOT Run Here
  if (!hasStarted) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-[#0D131F] via-[#17121E] to-[#26140A] p-6 sm:p-8 text-center space-y-5 shadow-xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shadow-inner">
            <BookOpen className="w-7 h-7" />
          </div>

          <div className="space-y-2.5 max-w-xl mx-auto">
            <h2 className="text-xl sm:text-2xl font-black text-amber-300 tracking-tight">
              {resolvedTitle}
            </h2>

            <div className="rounded-xl bg-[#0A0E17]/80 border border-white/10 p-4 sm:p-5 space-y-2">
              <p className="text-sm sm:text-base font-black text-white">
                {isEn ? 'Live Unlimited Quiz' : 'লাইভ আনলিমিটেড কুইজ'}
              </p>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {isEn ? (
                  <>
                    Earn <strong className="text-emerald-400">+৳10 bonus</strong> for every right answer and{' '}
                    <strong className="text-rose-400">-৳5</strong> for a wrong answer. Earned money will be added to your wallet instantly!
                  </>
                ) : (
                  <>
                    প্রতি সঠিক উত্তরে <strong className="text-emerald-400">+৳১০ বোনাস</strong> এবং ভুল উত্তরে{' '}
                    <strong className="text-rose-400">-৳৫</strong>। অর্জিত টাকা সাথে সাথে আপনার ওয়ালেটে যুক্ত হবে!
                  </>
                )}
              </p>
              <div className="pt-1 text-[11px] font-bold text-amber-300/90 flex items-center justify-center gap-1.5 flex-wrap">
                <Radio className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {isEn
                    ? '10 questions per session · 10s per question'
                    : 'প্রতি সেশনে ১০টি প্রশ্ন · প্রতিটিতে ১০ সেকেন্ড'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1 max-w-md mx-auto">
            <button
              type="button"
              onClick={startLiveSession}
              className="w-full sm:flex-1 h-12 px-6 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>
                {!user
                  ? isEn
                    ? 'Login & Start Live Quiz'
                    : 'লগইন করে লাইভ কুইজ শুরু করুন'
                  : isEn
                    ? 'Start Live Quiz'
                    : 'লাইভ কুইজ শুরু করুন'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                onBack?.();
              }}
              className="w-full sm:flex-1 h-12 px-6 rounded-xl bg-[#111726] hover:bg-white/10 border border-white/15 text-slate-200 font-bold text-sm transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span>{isEn ? 'Play Later / Back' : 'পরে খেলুন / ফিরে যান'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Final Results Screen When User Finishes
  if (isFinished) {
    const accuracy = answeredCount > 0 ? Math.round((sessionScore / answeredCount) * 100) : 0;

    return (
      <div className="max-w-3xl mx-auto animate-in fade-in duration-300">
        <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#0D131F] via-[#17121E] to-[#26140A] p-6 sm:p-8 text-center space-y-5 shadow-xl">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shadow-lg shadow-amber-500/15">
            <Trophy className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">
              {resolvedTitle}
            </div>
            <h2 className="text-2xl font-black text-white">
              {isEn ? 'Quiz Session Summary' : 'কুইজ সেশনের চূড়ান্ত ফলাফল'}
            </h2>
            <p className="text-xs text-slate-300">
              {isEn
                ? 'Your earned quiz rewards and penalties have been synced with your wallet.'
                : 'আপনার অর্জিত বোনাস ও ফলাফল তাৎক্ষণিকভাবে ওয়ালেটে সমন্বয় করা হয়েছে।'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto">
            <div className="rounded-xl bg-[#0A0E17]/90 border border-white/10 p-3.5">
              <div className="text-[11px] text-slate-400 font-bold">
                {isEn ? 'Answered' : 'মোট উত্তর'}
              </div>
              <div className="text-xl font-black text-white tabular-nums mt-1">
                {answeredCount} / {SESSION_QUESTION_LIMIT} {isEn ? '' : 'টি'}
              </div>
            </div>

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-3.5">
              <div className="text-[11px] text-emerald-300 font-bold">
                {isEn ? 'Correct' : 'সঠিক উত্তর'}
              </div>
              <div className="text-xl font-black text-emerald-400 tabular-nums mt-1">
                {sessionScore} {isEn ? '' : 'টি'}
              </div>
            </div>

            <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5">
              <div className="text-[11px] text-rose-300 font-bold">
                {isEn ? 'Wrong / Timeout' : 'ভুল / সময় শেষ'}
              </div>
              <div className="text-xl font-black text-rose-400 tabular-nums mt-1">
                {wrongCount} {isEn ? '' : 'টি'}
              </div>
            </div>

            <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3.5">
              <div className="text-[11px] text-amber-300 font-bold">
                {isEn ? 'Net Earned' : 'নিট আয়'}
              </div>
              <div
                className={`text-xl font-black tabular-nums mt-1 ${
                  sessionEarnings >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {sessionEarnings >= 0 ? '+' : ''}৳{sessionEarnings}
              </div>
            </div>
          </div>

          <div className="max-w-md mx-auto rounded-xl bg-[#0A0E17]/80 border border-white/10 px-4 py-2.5 flex items-center justify-between text-xs font-bold">
            <span className="text-slate-300">
              {isEn ? 'Accuracy Rate' : 'সঠিকতার হার'}
            </span>
            <span className="text-amber-300 font-black tabular-nums">{accuracy}%</span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1 max-w-md mx-auto">
            <button
              type="button"
              onClick={startLiveSession}
              className="w-full sm:flex-1 h-12 px-6 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isEn ? 'Play Again (Live)' : 'আবার লাইভ খেলুন'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                onBack?.();
              }}
              className="w-full sm:flex-1 h-12 px-6 rounded-xl bg-[#111726] hover:bg-white/10 border border-white/15 text-slate-200 font-bold text-sm transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span>{isEn ? 'Back to Quizzes' : 'ফিরে যান'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const displayCategory = currentQ
    ? isEn
      ? CATEGORY_EN[currentQ.category] || currentQ.category
      : currentQ.category
    : isEn
      ? CATEGORY_EN[initialCategory] || initialCategory
      : initialCategory;
  const displayQuestion = currentQ
    ? isEn && currentQ.questionEn
      ? currentQ.questionEn
      : currentQ.question
    : '';
  const displayOptions = currentQ
    ? isEn && currentQ.optionsEn
      ? currentQ.optionsEn
      : currentQ.options
    : [];
  const displayExplanation = currentQ
    ? isEn && currentQ.explanationEn
      ? currentQ.explanationEn
      : currentQ.explanation
    : '';

  // 3. Active Endless Live Quiz Board
  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="relative rounded-2xl overflow-hidden border border-amber-500/30 bg-gradient-to-r from-[#0D131F] via-[#1B1018] to-[#26140A] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300 mb-1 flex-wrap">
              <BookOpen className="w-4 h-4 text-amber-400" />
              <span>{resolvedTitle}</span>
              <span className="text-white/25">·</span>
              {mode === 'live' ? (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  <span>{isEn ? 'LIVE ∞' : 'লাইভ ∞'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-slate-300 font-bold">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Offline Practice' : 'অফলাইন প্র্যাকটিস'}</span>
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
              {isEn
                ? 'Answer Correctly & Earn Real Cash'
                : 'সঠিক উত্তর দিন এবং নগদ টাকা আয় করুন'}
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-xl">
              {isEn ? (
                <>
                  Earn <strong className="text-emerald-400">+৳10</strong> per right answer,{' '}
                  <strong className="text-rose-400">-৳5</strong> for wrong. 10 questions per session!
                </>
              ) : (
                <>
                  প্রতি সঠিক উত্তরে <strong className="text-emerald-400">+৳১০</strong>, ভুল উত্তরে{' '}
                  <strong className="text-rose-400">-৳৫</strong>। প্রতি সেশনে ১০টি প্রশ্ন!
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="bg-[#0A0E17]/90 border border-white/10 px-3 py-2 rounded-xl text-center">
              <div className="text-[11px] text-slate-400 font-medium">
                {isEn ? 'Correct' : 'সঠিক'}
              </div>
              <div className="text-base font-black text-amber-300 tabular-nums">
                {sessionScore}
              </div>
            </div>
            <div className="bg-[#0A0E17]/90 border border-white/10 px-3 py-2 rounded-xl text-center">
              <div className="text-[11px] text-slate-400 font-medium">
                {isEn ? 'Net Earned' : 'নিট আয়'}
              </div>
              <div
                className={`text-base font-black tabular-nums ${
                  sessionEarnings >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {sessionEarnings >= 0 ? '+' : ''}৳{sessionEarnings}
              </div>
            </div>
            <button
              type="button"
              onClick={handleFinishQuiz}
              className="h-[52px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5 text-amber-400" />
              <span>{isEn ? 'Finish' : 'শেষ করুন'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Quiz Board */}
      <div className="bg-[#0D131F] border border-white/10 rounded-2xl p-4 sm:p-6 relative min-h-[280px] flex flex-col justify-center">
        {liveError && !currentQ ? (
          <div className="text-center space-y-4 py-6 max-w-md mx-auto">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-400 flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-black text-white">
                {isEn ? 'Could not load live questions' : 'লাইভ প্রশ্ন লোড করা যায়নি'}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">{liveError}</p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleRetryLive}
                className="w-full sm:w-auto px-5 h-10 rounded-xl bg-gradient-to-r from-[#FCD34D] to-[#F59E0B] text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isEn ? 'Retry Live' : 'আবার চেষ্টা করুন'}</span>
              </button>
              <button
                type="button"
                onClick={handleSwitchToOffline}
                className="w-full sm:w-auto px-5 h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <WifiOff className="w-3.5 h-3.5 text-amber-300" />
                <span>{isEn ? 'Offline Practice' : 'অফলাইন প্র্যাকটিস'}</span>
              </button>
            </div>
            {answeredCount > 0 && (
              <button
                type="button"
                onClick={handleFinishQuiz}
                className="text-xs font-bold text-amber-300 hover:underline cursor-pointer"
              >
                {isEn ? 'View session results' : 'বর্তমান ফলাফল দেখুন'}
              </button>
            )}
          </div>
        ) : isLoadingBatch || !currentQ ? (
          <div className="text-center space-y-3 py-10">
            <Loader2 className="w-9 h-9 text-amber-400 animate-spin mx-auto" />
            <p className="text-sm font-black text-white">
              {currentIndex === 0
                ? isEn
                  ? 'Preparing fresh live questions...'
                  : 'সম্পূর্ণ নতুন লাইভ প্রশ্ন তৈরি হচ্ছে...'
                : isEn
                  ? 'Loading next live batch...'
                  : 'পরবর্তী লাইভ প্রশ্ন লোড হচ্ছে...'}
            </p>
            <p className="text-xs text-slate-400">
              {isEn
                ? 'Timer is paused until the question appears'
                : 'প্রশ্ন আসা পর্যন্ত টাইমার বন্ধ আছে'}
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                <span className="font-bold text-amber-300">{displayCategory}</span>
                <span>·</span>
                <span className="tabular-nums">
                  {isEn ? 'Question' : 'প্রশ্ন'} {Math.min(currentIndex + 1, SESSION_QUESTION_LIMIT)} / {SESSION_QUESTION_LIMIT}
                </span>
                {streak > 1 && (
                  <>
                    <span>·</span>
                    <span className="text-amber-400 font-bold">
                      🔥 {streak} {isEn ? 'Streak!' : 'স্ট্রিক!'}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Timer
                  className={`w-4 h-4 ${
                    !user
                      ? 'text-slate-400'
                      : timeLeft <= 3
                        ? 'text-rose-400 animate-pulse'
                        : 'text-amber-400'
                  }`}
                />
                <span
                  className={`text-sm font-black tabular-nums ${
                    !user ? 'text-slate-400' : timeLeft <= 3 ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {timeLeft} {isEn ? 'sec' : 'সেকেন্ড'}
                </span>
              </div>
            </div>

            <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden mt-2.5 mb-5">
              <div
                className={`h-full transition-all duration-1000 ${
                  timeLeft <= 3 ? 'bg-rose-500' : 'bg-gradient-to-r from-[#FCD34D] to-[#F59E0B]'
                }`}
                style={{ width: `${(timeLeft / QUESTION_TIME_LIMIT) * 100}%` }}
              />
            </div>

            <div className="mb-5">
              <h2 className="text-base sm:text-lg font-black text-white leading-relaxed">
                {displayQuestion}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-5">
              {displayOptions.map((opt: string, idx: number) => {
                let btnStyle =
                  'bg-[#121826] border-white/10 text-slate-100 hover:border-amber-400/60 hover:bg-[#192236]';

                if (isAnswered) {
                  if (idx === currentQ.correctAnswerIndex) {
                    btnStyle = 'bg-emerald-500/15 border-emerald-400 text-emerald-200 shadow-xs';
                  } else if (idx === selectedOption) {
                    btnStyle = 'bg-rose-500/15 border-rose-400 text-rose-200';
                  } else {
                    btnStyle = 'bg-[#0A0E17] border-white/5 text-slate-500 opacity-70';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleSelectOption(idx)}
                    className={`p-3.5 rounded-xl border text-left text-sm font-semibold transition-all duration-200 flex items-center justify-between gap-3 min-h-[52px] cursor-pointer ${btnStyle}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-white/10 border border-white/15 text-amber-300 text-xs font-bold flex items-center justify-center shrink-0">
                        {optionBadges[idx]}
                      </span>
                      <span>{opt}</span>
                    </div>

                    {isAnswered && idx === currentQ.correctAnswerIndex && (
                      <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                    )}
                    {isAnswered && idx === selectedOption && idx !== currentQ.correctAnswerIndex && (
                      <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {isAnswered ? (
              <div className="p-3.5 rounded-xl bg-[#121826] border border-white/10 space-y-1.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span
                    className={`text-xs font-bold ${
                      selectedOption === currentQ.correctAnswerIndex ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {selectedOption === currentQ.correctAnswerIndex
                      ? isEn
                        ? 'Awesome! Correct Answer (+৳10)'
                        : 'চমৎকার! সঠিক উত্তর (+৳১০)'
                      : timedOut
                        ? isEn
                          ? "Time's Up! (-৳5)"
                          : 'সময় শেষ হয়েছে (-৳৫)'
                        : isEn
                          ? 'Wrong Answer (-৳5)'
                          : 'ভুল উত্তর হয়েছে (-৳৫)'}
                  </span>
                  <span className="text-[11px] font-bold text-amber-300 inline-flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" />
                    <span>
                      {currentIndex + 1 >= SESSION_QUESTION_LIMIT
                        ? isEn
                          ? 'Preparing results...'
                          : 'ফলাফল তৈরি হচ্ছে...'
                        : isEn
                          ? 'Next question loading...'
                          : 'পরবর্তী প্রশ্ন আসছে...'}
                    </span>
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{displayExplanation}</p>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 flex-wrap pt-1 text-xs text-slate-400">
                <div className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                  <span>
                    {isEn
                      ? 'Select an option within 10 seconds'
                      : '১০ সেকেন্ডের মধ্যে উপরে যেকোনো একটি অপশন নির্বাচন করুন'}
                  </span>
                </div>
                {liveError && mode === 'live' && (
                  <button
                    type="button"
                    onClick={handleRetryLive}
                    className="text-rose-300 font-bold hover:underline cursor-pointer"
                  >
                    {isEn ? 'Next batch retry' : 'পরবর্তী প্রশ্ন রিফ্রেশ করুন'}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
