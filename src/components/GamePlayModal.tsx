import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { ArrowLeft, Volume2, VolumeX, Play, AlertCircle, Wallet, Trophy, Users, Loader2 } from 'lucide-react';
import { MiniGame, UserProfile } from '../types';
import { GameLaunchSplash } from './GameLaunchSplash';
import { getIsMuted, playClickSound, playErrorSound, setMuted } from '../utils/audio';
import { useLanguage, getLocalizedGame } from '../i18n/LanguageContext';

const AviatorCrashGame = lazy(() => import('./games/AviatorCrashGame').then((m) => ({ default: m.AviatorCrashGame })));
const RoadCrashGame = lazy(() => import('./games/RoadCrashGame').then((m) => ({ default: m.RoadCrashGame })));
const MinesBetGame = lazy(() => import('./games/MinesBetGame').then((m) => ({ default: m.MinesBetGame })));
const PlinkoBetGame = lazy(() => import('./games/PlinkoBetGame').then((m) => ({ default: m.PlinkoBetGame })));
const WheelShowGame = lazy(() => import('./games/WheelShowGame').then((m) => ({ default: m.WheelShowGame })));
const DragonTigerGame = lazy(() => import('./games/DragonTigerGame').then((m) => ({ default: m.DragonTigerGame })));
const RouletteGame = lazy(() => import('./games/RouletteGame').then((m) => ({ default: m.RouletteGame })));
const DiceBetGame = lazy(() => import('./games/DiceBetGame').then((m) => ({ default: m.DiceBetGame })));
const ColorPredictionGame = lazy(() => import('./games/ColorPredictionGame').then((m) => ({ default: m.ColorPredictionGame })));
const SlotsMachineGame = lazy(() => import('./games/SlotsMachineGame').then((m) => ({ default: m.SlotsMachineGame })));
const TableCardBetGame = lazy(() => import('./games/TableCardBetGame').then((m) => ({ default: m.TableCardBetGame })));
const SportsBettingGame = lazy(() => import('./games/SportsBettingGame').then((m) => ({ default: m.SportsBettingGame })));
const PenaltyShootoutGame = lazy(() => import('./games/PenaltyShootoutGame').then((m) => ({ default: m.PenaltyShootoutGame })));
const FlappyJumpGame = lazy(() => import('./games/FlappyJumpGame').then((m) => ({ default: m.FlappyJumpGame })));
const TicTacToeGame = lazy(() => import('./games/TicTacToeGame').then((m) => ({ default: m.TicTacToeGame })));
const ArcheryGame = lazy(() => import('./games/ArcheryGame').then((m) => ({ default: m.ArcheryGame })));
const HorseJumpGame = lazy(() => import('./games/HorseJumpGame').then((m) => ({ default: m.HorseJumpGame })));
const WordConnectGame = lazy(() => import('./games/WordConnectGame').then((m) => ({ default: m.WordConnectGame })));
const ActionArenaGame = lazy(() => import('./games/ActionArenaGame').then((m) => ({ default: m.ActionArenaGame })));
const MobileLegendsGame = lazy(() => import('./games/MobileLegendsGame').then((m) => ({ default: m.MobileLegendsGame })));
const TempleRun3DGame = lazy(() => import('./games/TempleRun3DGame').then((m) => ({ default: m.TempleRun3DGame })));
const SubwayRunner3DGame = lazy(() => import('./games/SubwayRunner3DGame').then((m) => ({ default: m.SubwayRunner3DGame })));
const MatchTileGame = lazy(() => import('./games/MatchTileGame').then((m) => ({ default: m.MatchTileGame })));
const FruitSliceGame = lazy(() => import('./games/FruitSliceGame').then((m) => ({ default: m.FruitSliceGame })));
const BubbleShooterGame = lazy(() => import('./games/BubbleShooterGame').then((m) => ({ default: m.BubbleShooterGame })));
const SlingshotBirdGame = lazy(() => import('./games/SlingshotBirdGame').then((m) => ({ default: m.SlingshotBirdGame })));
const PoolStrikeGame = lazy(() => import('./games/PoolStrikeGame').then((m) => ({ default: m.PoolStrikeGame })));
const CarromGame = lazy(() => import('./games/CarromGame').then((m) => ({ default: m.CarromGame })));
const BoardRaceGame = lazy(() => import('./games/BoardRaceGame').then((m) => ({ default: m.BoardRaceGame })));
const SudokuChallengeGame = lazy(() => import('./games/SudokuChallengeGame').then((m) => ({ default: m.SudokuChallengeGame })));
const ChessChallengeGame = lazy(() => import('./games/ChessChallengeGame').then((m) => ({ default: m.ChessChallengeGame })));
const QuizGame = lazy(() => import('./QuizGame').then((m) => ({ default: m.QuizGame })));

const GameChunkLoader: React.FC<{ isEn: boolean }> = ({ isEn }) => (
  <div className="min-h-[260px] h-full flex flex-col items-center justify-center gap-3 text-slate-300">
    <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
    <span className="text-xs font-bold text-slate-400">
      {isEn ? 'Loading game...' : 'গেম লোড হচ্ছে...'}
    </span>
  </div>
);

interface GamePlayModalProps {
  game: MiniGame | null;
  onClose: () => void;
  user: UserProfile | null;
  roundsPlayed: number;
  onStartRound: () => void;
  onOpenDeposit: () => void;
  onUpdateBalance: (
    delta: number,
    reason: string,
    type: 'GAME_WIN' | 'GAME_LOSS' | 'GAME_ENTRY' | 'BET_WON' | 'BET_CASHOUT' | 'QUIZ_WIN' | 'QUIZ_LOSS'
  ) => void;
  onOpenAuth: () => void;
}

const LIVE_BETTING_GAME_IDS = new Set([
  'aviator_crash',
  'aviatrix_crash',
  'chicken_road',
  'cricket_road',
  'mines_bet',
  'plinko_bet',
  'crazy_time',
  'funky_time',
  'dragon_tiger',
  'andar_bahar',
  'european_roulette',
  'seven_up_down',
  'lucky_dice',
  'ludo_quick',
  'color_game',
  'card_matka',
  'crazy_777',
  'super_ace',
  'money_coming',
  'super_bingo',
  'teen_patti',
  'blackjack_live',
  'rummy_casino',
  'call_break',
  'card_29',
  'live_sports',
  'virtual_sports',
]);

const FULLSCREEN_SKILL_GAME_IDS = new Set([
  'ludo_king',
  'ludo_star',
  'carrom_pool',
  'eight_ball_pool',
  'candy_crush_saga',
  'candy_crush_soda',
  'mobile_legends',
  'subway_surfers',
  'temple_run',
]);

const MULTIPLAYER_COUNT_GAME_IDS = new Set([
  'ludo_king',
  'ludo_star',
  'carrom_pool',
  'mini_militia',
  'free_fire_arena',
  'pubg_mobile_arena',
]);

export const GamePlayModal: React.FC<GamePlayModalProps> = ({
  game,
  onClose,
  user,
  roundsPlayed,
  onStartRound,
  onOpenDeposit,
  onUpdateBalance,
  onOpenAuth,
}) => {
  const { lang, isEn } = useLanguage();
  const [selectedFee, setSelectedFee] = useState<number>(20);
  const [customFeeText, setCustomFeeText] = useState<string>('20');
  const [playerCount, setPlayerCount] = useState<2 | 4>(4);
  const [hasPaidEntry, setHasPaidEntry] = useState<boolean>(false);
  const [isMatching, setIsMatching] = useState<boolean>(false);
  const [matchingProgress, setMatchingProgress] = useState<number>(0);
  const [matchedCount, setMatchedCount] = useState<number>(1);
  const [sessionKey, setSessionKey] = useState<number>(1);
  const [balanceWarning, setBalanceWarning] = useState<string>('');
  const [muted, setMutedState] = useState<boolean>(() => getIsMuted());
  const [isLaunching, setIsLaunching] = useState<boolean>(true);
  const matchTimersRef = useRef<number[]>([]);

  const clearMatchTimers = () => {
    matchTimersRef.current.forEach((id) => window.clearTimeout(id));
    matchTimersRef.current = [];
  };

  useEffect(() => {
    clearMatchTimers();
    if (game) {
      const defFee = Math.max(game.minEntryFee, 20);
      setSelectedFee(defFee);
      setCustomFeeText(String(defFee));
      setPlayerCount(game.id === 'carrom_pool' ? 2 : 4);
      setHasPaidEntry(false);
      setIsMatching(false);
      setMatchingProgress(0);
      setMatchedCount(1);
      setBalanceWarning('');
      setSessionKey((k) => k + 1);
      setIsLaunching(true);
    }
    return () => clearMatchTimers();
  }, [game?.id]);

  const handleLaunchComplete = React.useCallback(() => {
    setIsLaunching(false);
  }, []);

  if (!game) return null;

  if (isLaunching) {
    return (
      <GameLaunchSplash
        game={game}
        onComplete={handleLaunchComplete}
        onBack={onClose}
      />
    );
  }

  const localizedGame = getLocalizedGame(game, lang);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) playClickSound();
  };

  // Quiz Dedicated Page
  if (game.category === 'quiz') {
    const quizCategoryMap: Record<string, string> = {
      gk_world_quiz: 'সাধারণ জ্ঞান',
      science_tech_quiz: 'বিজ্ঞান ও প্রযুক্তি',
      bd_general_quiz: 'বাংলাদেশ',
      mega_gk_quiz: 'সব',
    };
    const initialCategory = quizCategoryMap[game.id] || 'সব';

    return (
      <div className="max-w-3xl mx-auto space-y-4 animate-in fade-in">
        <div className="bg-[#121826] border border-amber-500/25 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-white shadow-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 bg-white/8 hover:bg-white/15 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black text-amber-300 truncate">
                {localizedGame.title}
              </h1>
              <div className="text-[11px] text-slate-400 font-bold truncate">
                {localizedGame.categoryLabel}
              </div>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onOpenDeposit}
              className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 cursor-pointer tabular-nums shrink-0"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>৳{user.balance.toFixed(0)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-1.5 bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 font-black text-xs rounded-xl cursor-pointer shrink-0"
            >
              {isEn ? 'LOGIN' : 'লগইন'}
            </button>
          )}
        </div>

        <div className="bg-[#121826] border border-white/10 rounded-2xl p-3 sm:p-5 shadow-xl">
          <Suspense fallback={<GameChunkLoader isEn={isEn} />}>
            <QuizGame
              key={game.id}
              user={user}
              initialCategory={initialCategory}
              quizTitle={localizedGame.title}
              onBack={onClose}
              onUpdateBalance={(delta, reason, type) => onUpdateBalance(delta, reason, type)}
              onOpenAuth={onOpenAuth}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  // Self-contained live betting games (deduct bet directly inside the table via onPlaceBet)
  if (LIVE_BETTING_GAME_IDS.has(game.id)) {
    const currentBal = user?.balance ?? 0;

    const handlePlaceBet = (amount: number, label: string): boolean => {
      setBalanceWarning('');
      if (!user) {
        playErrorSound();
        onOpenAuth();
        return false;
      }
      if (currentBal < amount) {
        playErrorSound();
        setBalanceWarning(
          isEn
            ? `Insufficient balance! Need ৳${amount}, you have ৳${currentBal.toFixed(0)}.`
            : `পর্যাপ্ত ব্যালেন্স নেই! প্রয়োজন ৳${amount}, আপনার আছে ৳${currentBal.toFixed(0)}।`
        );
        return false;
      }
      onUpdateBalance(-amount, label, 'GAME_ENTRY');
      onStartRound();
      return true;
    };

    const handleBetWin = (payout: number, label: string) => {
      onUpdateBalance(payout, label, 'BET_WON');
    };

    const handleBetLoss = () => {
      onUpdateBalance(0, `${localizedGame.title} ${isEn ? 'Loss' : 'লস'}`, 'GAME_LOSS');
    };

    return (
      <div className="max-w-3xl mx-auto space-y-4 animate-in fade-in">
        <div className="bg-[#121826] border border-amber-500/25 rounded-2xl px-3 sm:px-5 py-3 flex items-center justify-between text-white shadow-md">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 bg-white/8 hover:bg-white/15 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-amber-400" />
            <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-xs sm:text-base font-black text-white truncate">{localizedGame.title}</h1>
            <span className="text-[11px] bg-gradient-to-r from-[#B91C1C] to-[#D97706] text-white px-2.5 py-0.5 rounded-full font-black shrink-0">
              {isEn ? `Up to ${game.multiplier}x` : `${game.multiplier}x পর্যন্ত`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label="Toggle Sound"
              className="p-2 bg-white/8 hover:bg-white/15 rounded-xl text-slate-200 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            {user ? (
              <button
                type="button"
                onClick={onOpenDeposit}
                className="px-2.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1 cursor-pointer tabular-nums"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>৳{currentBal.toFixed(0)}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3 py-1.5 bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 font-black text-xs rounded-xl cursor-pointer"
              >
                {isEn ? 'LOGIN' : 'লগইন'}
              </button>
            )}
          </div>
        </div>

        <div className="w-full bg-[#121826] border border-white/12 rounded-3xl p-3 sm:p-5 shadow-2xl text-white space-y-3">
          {!user && (
            <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/30 text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
              <span>
                {isEn
                  ? 'Please login to play with real wallet balance.'
                  : 'খেলতে ও পুরস্কার জিততে আপনার অ্যাকাউন্টে লগইন করুন।'}
              </span>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3 py-1.5 bg-amber-400 text-slate-950 rounded-lg font-black shrink-0 cursor-pointer"
              >
                {isEn ? 'Login Now' : 'লগইন করুন'}
              </button>
            </div>
          )}
            {balanceWarning && (
              <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs font-bold flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{balanceWarning}</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenDeposit}
                  className="px-3 py-1 bg-amber-400 text-slate-950 rounded-lg font-black shrink-0 cursor-pointer"
                >
                  {isEn ? 'Deposit' : 'ডিপোজিট করুন'}
                </button>
              </div>
            )}

            <Suspense fallback={<GameChunkLoader isEn={isEn} />}>
            {(game.id === 'aviator_crash' || game.id === 'aviatrix_crash') && (
              <AviatorCrashGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {(game.id === 'chicken_road' || game.id === 'cricket_road') && (
              <RoadCrashGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {game.id === 'mines_bet' && (
              <MinesBetGame
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {game.id === 'plinko_bet' && (
              <PlinkoBetGame
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {(game.id === 'crazy_time' || game.id === 'funky_time') && (
              <WheelShowGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {(game.id === 'dragon_tiger' || game.id === 'andar_bahar') && (
              <DragonTigerGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {game.id === 'european_roulette' && (
              <RouletteGame
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {(game.id === 'seven_up_down' || game.id === 'lucky_dice' || game.id === 'ludo_quick') && (
              <DiceBetGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {(game.id === 'color_game' || game.id === 'card_matka') && (
              <ColorPredictionGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {(game.id === 'crazy_777' ||
              game.id === 'super_ace' ||
              game.id === 'money_coming' ||
              game.id === 'super_bingo') && (
              <SlotsMachineGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {(game.id === 'teen_patti' ||
              game.id === 'blackjack_live' ||
              game.id === 'rummy_casino' ||
              game.id === 'call_break' ||
              game.id === 'card_29') && (
              <TableCardBetGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}

            {(game.id === 'live_sports' || game.id === 'virtual_sports') && (
              <SportsBettingGame
                gameId={game.id}
                gameTitle={localizedGame.title}
                balance={currentBal}
                minBet={game.minEntryFee}
                onPlaceBet={handlePlaceBet}
                onWin={handleBetWin}
                onLoss={handleBetLoss}
              />
            )}
            </Suspense>
        </div>
      </div>
    );
  }

  // Entry Fee Gate for Skill / Mobile / Board Games
  const feeOptions = [game.minEntryFee, game.minEntryFee * 2, game.minEntryFee * 5, game.minEntryFee * 10];
  const currentBalance = user?.balance ?? 0;
  const supportsPlayerCount = MULTIPLAYER_COUNT_GAME_IDS.has(game.id);
  const parsedCustomFee = Math.floor(Number(customFeeText));
  const isCustomInputValid =
    customFeeText.trim() !== '' &&
    Number.isFinite(parsedCustomFee) &&
    parsedCustomFee >= game.minEntryFee;
  const activeFee = isCustomInputValid ? parsedCustomFee : selectedFee;
  const isCustomAmountOutsidePresets = !feeOptions.includes(activeFee);
  const totalSeatsForMatch = supportsPlayerCount ? playerCount : 2;

  const finalizeAndEnterGame = (feeToCharge: number) => {
    onUpdateBalance(
      -feeToCharge,
      `${localizedGame.title} ${isEn ? 'Entry Fee' : 'এন্ট্রি ফি'}`,
      'GAME_ENTRY'
    );
    onStartRound();
    setSelectedFee(feeToCharge);
    setHasPaidEntry(true);
    setIsMatching(false);
    setSessionKey((k) => k + 1);
  };

  const startSkillMatch = (feeToCharge: number) => {
    setBalanceWarning('');
    if (!user) {
      playErrorSound();
      onOpenAuth();
      return;
    }
    if (!Number.isFinite(feeToCharge) || feeToCharge < game.minEntryFee) {
      playErrorSound();
      setBalanceWarning(
        isEn
          ? `Minimum entry fee for this game is ৳${game.minEntryFee}.`
          : `এই গেমের সর্বনিম্ন এন্ট্রি ফি ৳${game.minEntryFee}।`
      );
      return;
    }
    if (currentBalance < feeToCharge) {
      playErrorSound();
      setBalanceWarning(
        isEn
          ? `Need ৳${feeToCharge} to start match, your balance is ৳${currentBalance.toFixed(0)}.`
          : `ম্যাচ শুরু করতে ৳${feeToCharge} প্রয়োজন, আপনার ব্যালেন্স ৳${currentBalance.toFixed(0)}।`
      );
      return;
    }

    playClickSound();
    clearMatchTimers();

    // Custom entry amounts outside preset tiers take longer with live player matching
    if (!feeOptions.includes(feeToCharge)) {
      setSelectedFee(feeToCharge);
      setIsMatching(true);
      setMatchingProgress(12);
      setMatchedCount(1);

      const totalSteps = totalSeatsForMatch - 1;
      const stepTimings =
        totalSteps === 1 ? [2500] : [1350, 2650, 3850];

      const progressTimers = [
        window.setTimeout(() => setMatchingProgress(34), 700),
        window.setTimeout(() => setMatchingProgress(58), 1800),
        window.setTimeout(() => setMatchingProgress(82), 3100),
        window.setTimeout(() => setMatchingProgress(100), 4200),
      ];
      matchTimersRef.current.push(...progressTimers);

      stepTimings.forEach((ms, idx) => {
        const tid = window.setTimeout(() => {
          setMatchedCount(Math.min(totalSeatsForMatch, 2 + idx));
        }, ms);
        matchTimersRef.current.push(tid);
      });

      const doneTid = window.setTimeout(() => {
        finalizeAndEnterGame(feeToCharge);
      }, 4750);
      matchTimersRef.current.push(doneTid);
      return;
    }

    finalizeAndEnterGame(feeToCharge);
  };

  if (!hasPaidEntry && isMatching) {
    const seatsReady = matchedCount >= totalSeatsForMatch;
    return (
      <div className="max-w-xl mx-auto space-y-4 animate-in fade-in py-4">
        <div className="bg-[#121826] border border-amber-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl text-white text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-300 flex items-center justify-center mx-auto">
            <Loader2 className={`w-8 h-8 ${seatsReady ? '' : 'animate-spin'}`} />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-black text-amber-300">
              {seatsReady
                ? isEn
                  ? 'Players Matched! Starting Game...'
                  : 'প্লেয়ার ম্যাচ সম্পন্ন! গেম শুরু হচ্ছে...'
                : isEn
                  ? 'Matching Players...'
                  : 'প্লেয়ার ম্যাচিং হচ্ছে...'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {isEn
                ? `Searching active opponents for custom ৳${activeFee} entry table`
                : `৳${activeFee} কাস্টম এন্ট্রি ফি টেবিলে সমমানের প্রতিপক্ষ খোঁজা হচ্ছে — অনুগ্রহ করে অপেক্ষা করুন`}
            </p>
          </div>

          <div className="space-y-2 text-left max-w-sm mx-auto">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300 tabular-nums">
              <span>
                {isEn
                  ? `Players Joined: ${matchedCount}/${totalSeatsForMatch}`
                  : `প্লেয়ার যুক্ত হয়েছে: ${matchedCount}/${totalSeatsForMatch} জন`}
              </span>
              <span className="text-amber-300">{matchingProgress}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-900 border border-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] transition-all duration-500"
                style={{ width: `${matchingProgress}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              {Array.from({ length: totalSeatsForMatch }).map((_, idx) => {
                const joined = idx < matchedCount;
                const isSelf = idx === 0;
                return (
                  <div
                    key={idx}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between ${
                      joined
                        ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                        : 'bg-[#0A0E17] border-white/10 text-slate-400'
                    }`}
                  >
                    <span className="truncate">
                      {isSelf
                        ? user?.name || (isEn ? 'You' : 'আপনি')
                        : joined
                          ? isEn
                            ? `Player ${idx + 1}`
                            : `প্লেয়ার ${idx + 1}`
                          : isEn
                            ? 'Searching...'
                            : 'খোঁজা হচ্ছে...'}
                    </span>
                    <span className="text-[10px]">
                      {joined ? (isEn ? 'Ready' : 'প্রস্তুত') : '...'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              clearMatchTimers();
              setIsMatching(false);
              playClickSound();
            }}
            className="px-5 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
          >
            {isEn ? 'Cancel Matching' : 'বাতিল করুন'}
          </button>
        </div>
      </div>
    );
  }

  if (!hasPaidEntry) {
    return (
      <div className="max-w-4xl mx-auto space-y-4 animate-in fade-in">
        {/* Top Game Page Navigation Bar */}
        <div className="bg-[#121826] border border-white/10 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-amber-300 truncate">
                {localizedGame.categoryLabel}
              </div>
              <h1 className="text-base sm:text-lg font-black text-white truncate">
                {localizedGame.title}
              </h1>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onOpenDeposit}
              className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 cursor-pointer tabular-nums shrink-0"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>৳{currentBalance.toFixed(0)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-1.5 bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 font-black text-xs rounded-xl cursor-pointer shrink-0"
            >
              {isEn ? 'LOGIN' : 'লগইন'}
            </button>
          )}
        </div>

        {/* Dedicated Game Detail & Entry Card */}
        <div className="bg-[#121826] border border-amber-500/25 rounded-3xl overflow-hidden shadow-2xl text-white grid grid-cols-1 md:grid-cols-2">
          <div className="relative h-52 md:h-auto min-h-[220px] overflow-hidden bg-slate-950">
            <img
              src={game.image}
              alt={localizedGame.title}
              className="w-full h-full object-cover opacity-85"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#121826] via-[#121826]/30 to-transparent" />
            <div className="absolute top-3 left-3">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#B91C1C] to-[#D97706] text-white text-xs font-black shadow-md">
                <Trophy className="w-3.5 h-3.5" /> {game.multiplier}x {isEn ? 'Win' : 'জয়'}
              </span>
            </div>
            <div className="absolute bottom-3 left-4 right-4">
              <div className="text-[11px] font-bold text-amber-300">{localizedGame.categoryLabel}</div>
              <h2 className="text-xl sm:text-2xl font-black text-white">{localizedGame.title}</h2>
            </div>
          </div>

          <div className="p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {localizedGame.description}
              </p>

              {/* Entry Fee Presets + Custom Input */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-300">
                    {isEn ? 'Select Entry Fee:' : 'এন্ট্রি ফি নির্বাচন করুন:'}
                  </span>
                  <span className="font-black text-amber-300 tabular-nums">
                    {isEn ? 'Win' : 'জয়'}: {game.multiplier}x (৳{Math.round(activeFee * game.multiplier)})
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {feeOptions.map((fee) => (
                    <button
                      key={fee}
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setSelectedFee(fee);
                        setCustomFeeText(String(fee));
                      }}
                      className={`py-2.5 rounded-xl text-xs font-black tabular-nums cursor-pointer transition-all ${
                        activeFee === fee && isCustomInputValid
                          ? 'bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 shadow-sm'
                          : 'bg-[#0A0E17] text-slate-300 border border-white/10 hover:border-amber-400/40'
                      }`}
                    >
                      ৳{fee}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 block">
                    {isEn
                      ? `Or enter custom amount (Min ৳${game.minEntryFee}):`
                      : `অথবা ইচ্ছেমতো টাকার অংক বসান (সর্বনিম্ন ৳${game.minEntryFee}):`}
                  </label>
                  <div className="flex items-center h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 focus-within:border-amber-400">
                    <span className="text-sm font-black text-amber-300 mr-1.5">৳</span>
                    <input
                      type="number"
                      min={game.minEntryFee}
                      step={1}
                      value={customFeeText}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setCustomFeeText(raw);
                        const parsed = Math.floor(Number(raw));
                        if (Number.isFinite(parsed) && parsed >= game.minEntryFee) {
                          setSelectedFee(parsed);
                        }
                      }}
                      placeholder={`${game.minEntryFee}+`}
                      className="w-full bg-transparent text-sm font-black text-white tabular-nums placeholder-slate-500 focus:outline-none"
                    />
                  </div>
                  {!isCustomInputValid && customFeeText.trim() !== '' && (
                    <p className="text-[11px] text-rose-400 font-bold">
                      {isEn
                        ? `Minimum entry fee is ৳${game.minEntryFee}.`
                        : `সর্বনিম্ন এন্ট্রি ফি ৳${game.minEntryFee} হতে হবে।`}
                    </p>
                  )}
                  {isCustomInputValid && isCustomAmountOutsidePresets && (
                    <p className="text-[11px] text-amber-300/90 font-bold">
                      {isEn
                        ? `Custom stake (৳${activeFee}) — player matching will take a little longer.`
                        : `কাস্টম অ্যামাউন্ট (৳${activeFee}) — প্লেয়ার ম্যাচিং হতে কিছুটা বেশি সময় নেবে।`}
                    </p>
                  )}
                </div>
              </div>

              {/* 2-Player / 4-Player Option for Multiplayer Board & Arena Games */}
              {supportsPlayerCount && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-amber-400" />
                      <span>{isEn ? 'Select Players:' : 'খেলোয়াড় সংখ্যা নির্বাচন করুন:'}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 font-bold">
                      {playerCount === 2
                        ? isEn
                          ? '1 vs 1'
                          : '১ বনাম ১'
                        : game.id === 'carrom_pool'
                          ? isEn
                            ? '2 vs 2 Team'
                            : '২ বনাম ২ টিম'
                          : isEn
                            ? '4 Players'
                            : '৪ জন প্লেয়ার'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setPlayerCount(2);
                      }}
                      className={`py-2.5 rounded-xl text-xs font-black cursor-pointer transition-all ${
                        playerCount === 2
                          ? 'bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 shadow-sm'
                          : 'bg-[#0A0E17] text-slate-300 border border-white/10 hover:border-amber-400/40'
                      }`}
                    >
                      {isEn ? '2 Players (1v1)' : '২ জন (1v1)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setPlayerCount(4);
                      }}
                      className={`py-2.5 rounded-xl text-xs font-black cursor-pointer transition-all ${
                        playerCount === 4
                          ? 'bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 shadow-sm'
                          : 'bg-[#0A0E17] text-slate-300 border border-white/10 hover:border-amber-400/40'
                      }`}
                    >
                      {game.id === 'carrom_pool'
                        ? isEn
                          ? '4 Players (2v2)'
                          : '৪ জন (২v২)'
                        : isEn
                          ? '4 Players'
                          : '৪ জন'}
                    </button>
                  </div>
                </div>
              )}

              {balanceWarning && (
                <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs font-bold space-y-2">
                  <div>{balanceWarning}</div>
                  <button
                    type="button"
                    onClick={onOpenDeposit}
                    className="w-full py-2 bg-amber-400 text-slate-950 font-black rounded-lg cursor-pointer"
                  >
                    {isEn ? 'Go to Deposit Page' : 'ডিপোজিট পেজে যান'}
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!isCustomInputValid}
              onClick={() => startSkillMatch(activeFee)}
              className="w-full py-3.5 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-50 text-slate-950 font-black text-sm rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {!user
                  ? isEn
                    ? `Login to Play (Entry ৳${activeFee})`
                    : `লগইন করে খেলুন (এন্ট্রি ৳${activeFee})`
                  : isCustomAmountOutsidePresets
                    ? isEn
                      ? `Match & Play (৳${activeFee} Entry · Prize ৳${Math.round(activeFee * game.multiplier)})`
                      : `ম্যাচিং শুরু করুন (৳${activeFee} · পুরস্কার ৳${Math.round(activeFee * game.multiplier)})`
                    : isEn
                      ? `Play (৳${activeFee} Entry · Prize ৳${Math.round(activeFee * game.multiplier)})`
                      : `খেলুন (৳${activeFee} এন্ট্রি · পুরস্কার ৳${Math.round(activeFee * game.multiplier)})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const playerName = user?.name || (isEn ? 'You' : 'আপনি');
  const activeRoundNumber = Math.max(1, roundsPlayed);

  const handleSkillWin = (payout: number) => {
    onUpdateBalance(payout, `${localizedGame.title} ${isEn ? 'Win' : 'জয়'} (+৳${payout})`, 'GAME_WIN');
  };

  const handleSkillLoss = () => {
    onUpdateBalance(0, `${localizedGame.title} ${isEn ? 'Loss' : 'পরাজয়'}`, 'GAME_LOSS');
  };

  const handlePlayAgain = () => {
    setHasPaidEntry(false);
  };

  if (FULLSCREEN_SKILL_GAME_IDS.has(game.id)) {
    const isLudoGame = game.id === 'ludo_king' || game.id === 'ludo_star';
    return (
      <div
        key={`${game.id}-${sessionKey}`}
        className={`max-w-4xl mx-auto rounded-2xl overflow-hidden border border-amber-500/30 bg-slate-950 shadow-2xl animate-in fade-in ${
          isLudoGame
            ? 'h-[calc(100dvh-110px)] sm:h-[calc(100dvh-140px)] min-h-[450px]'
            : 'h-[calc(100dvh-165px)] min-h-[540px]'
        }`}
      >
        <Suspense fallback={<GameChunkLoader isEn={isEn} />}>
        {(game.id === 'ludo_king' || game.id === 'ludo_star') && (
          <BoardRaceGame
            gameId={game.id}
            gameTitle={localizedGame.title}
            playerName={playerName}
            playerCount={playerCount}
            entryFee={selectedFee}
            multiplier={game.multiplier}
            roundNumber={activeRoundNumber}
            onWin={handleSkillWin}
            onLoss={handleSkillLoss}
            onPlayAgain={handlePlayAgain}
            onClose={onClose}
          />
        )}

        {game.id === 'carrom_pool' && (
          <CarromGame
            gameTitle={localizedGame.title}
            playerName={playerName}
            playerCount={playerCount}
            entryFee={selectedFee}
            multiplier={game.multiplier}
            roundNumber={activeRoundNumber}
            onWin={handleSkillWin}
            onLoss={handleSkillLoss}
            onPlayAgain={handlePlayAgain}
            onClose={onClose}
          />
        )}

        {game.id === 'eight_ball_pool' && (
          <PoolStrikeGame
            gameId={game.id}
            gameTitle={localizedGame.title}
            playerName={playerName}
            entryFee={selectedFee}
            multiplier={game.multiplier}
            roundNumber={activeRoundNumber}
            onWin={handleSkillWin}
            onLoss={handleSkillLoss}
            onPlayAgain={handlePlayAgain}
            onClose={onClose}
          />
        )}

        {(game.id === 'candy_crush_saga' || game.id === 'candy_crush_soda') && (
          <MatchTileGame
            gameId={game.id}
            gameTitle={localizedGame.title}
            entryFee={selectedFee}
            multiplier={game.multiplier}
            roundNumber={activeRoundNumber}
            onWin={handleSkillWin}
            onLoss={handleSkillLoss}
            onPlayAgain={handlePlayAgain}
            onClose={onClose}
          />
        )}

        {game.id === 'subway_surfers' && (
          <SubwayRunner3DGame
            gameId={game.id}
            gameTitle={localizedGame.title}
            entryFee={selectedFee}
            multiplier={game.multiplier}
            roundNumber={activeRoundNumber}
            onWin={handleSkillWin}
            onLoss={handleSkillLoss}
            onPlayAgain={handlePlayAgain}
            onClose={onClose}
          />
        )}

        {game.id === 'mobile_legends' && (
          <MobileLegendsGame
            gameTitle={localizedGame.title}
            playerName={playerName}
            entryFee={selectedFee}
            multiplier={game.multiplier}
            roundNumber={activeRoundNumber}
            onWin={handleSkillWin}
            onLoss={handleSkillLoss}
            onPlayAgain={handlePlayAgain}
            onClose={onClose}
          />
        )}

        {game.id === 'temple_run' && (
          <TempleRun3DGame
            gameId={game.id}
            gameTitle={localizedGame.title}
            entryFee={selectedFee}
            multiplier={game.multiplier}
            roundNumber={activeRoundNumber}
            onWin={handleSkillWin}
            onLoss={handleSkillLoss}
            onPlayAgain={handlePlayAgain}
            onClose={onClose}
          />
        )}
        </Suspense>
      </div>
    );
  }

  return (
    <div key={`${game.id}-${sessionKey}`} className="max-w-3xl mx-auto space-y-4 animate-in fade-in">
      <div className="bg-[#121826] border border-amber-500/25 rounded-2xl px-3 sm:px-5 py-3 flex items-center justify-between text-white shadow-md">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-2 bg-white/8 hover:bg-white/15 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-amber-400" />
          <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs sm:text-base font-black text-white truncate">{localizedGame.title}</h3>
          <span className="text-[11px] bg-gradient-to-r from-[#B91C1C] to-[#D97706] text-white px-2.5 py-0.5 rounded-full font-black shrink-0 inline-flex items-center gap-1">
            <Trophy className="w-3 h-3" /> ৳{Math.round(selectedFee * game.multiplier)}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          aria-label="Toggle Sound"
          className="p-2 bg-white/8 hover:bg-white/15 rounded-xl text-slate-200 cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
        </button>
      </div>

      <div className="w-full bg-[#121826] border border-white/12 rounded-3xl p-3 sm:p-5 shadow-2xl text-white">
          <Suspense fallback={<GameChunkLoader isEn={isEn} />}>
          {game.id === 'pro_archery' && (
            <ArcheryGame
              playerName={playerName}
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'desert_horse_race' && (
            <HorseJumpGame
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'gk_word_puzzle' && (
            <WordConnectGame
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'penalty_shootout' && (
            <PenaltyShootoutGame
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'flappy_bird' && (
            <FlappyJumpGame
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'tic_tac_toe' && (
            <TicTacToeGame
              playerName={playerName}
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onDraw={() =>
                onUpdateBalance(
                  selectedFee,
                  `${localizedGame.title} ${isEn ? 'Draw Refund' : 'ড্র রিফান্ড'}`,
                  'GAME_WIN'
                )
              }
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {(game.id === 'mini_militia' || game.id === 'free_fire_arena' || game.id === 'pubg_mobile_arena') && (
            <ActionArenaGame
              gameId={game.id}
              gameTitle={localizedGame.title}
              playerName={playerName}
              playerCount={playerCount}
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'bubble_shooter' && (
            <BubbleShooterGame
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'fruit_ninja' && (
            <FruitSliceGame
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'angry_birds' && (
            <SlingshotBirdGame
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'sudoku' && (
            <SudokuChallengeGame
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          {game.id === 'chess' && (
            <ChessChallengeGame
              playerName={playerName}
              entryFee={selectedFee}
              multiplier={game.multiplier}
              roundNumber={activeRoundNumber}
              onWin={handleSkillWin}
              onLoss={handleSkillLoss}
              onPlayAgain={handlePlayAgain}
              onClose={onClose}
            />
          )}
          </Suspense>
      </div>
    </div>
  );
};
