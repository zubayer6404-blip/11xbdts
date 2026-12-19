import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { CardData, ChipSelector, PlayingCardView, drawRandomCard } from './CasinoPrimitives';
import {
  playClickSound,
  playCardFlipSound,
  playCashoutSound,
  playErrorSound,
} from '../../utils/audio';
import { rollAdminOutcomeIfActive } from '../../utils/winRate';

interface DragonTigerGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

export const DragonTigerGame: React.FC<DragonTigerGameProps> = ({
  gameId,
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const isAndarBahar = gameId === 'andar_bahar';
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [choice, setChoice] = useState<string>(isAndarBahar ? 'ANDAR' : 'DRAGON');
  const [dealing, setDealing] = useState(false);

  // Dragon Tiger cards
  const [dragonCard, setDragonCard] = useState<CardData | null>(null);
  const [tigerCard, setTigerCard] = useState<CardData | null>(null);

  // Andar Bahar cards
  const [jokerCard, setJokerCard] = useState<CardData | null>(null);
  const [andarCard, setAndarCard] = useState<CardData | null>(null);
  const [baharCard, setBaharCard] = useState<CardData | null>(null);

  const [outcomeText, setOutcomeText] = useState<string>('');

  const handleDeal = () => {
    if (dealing) return;
    if (!onPlaceBet(betAmount, `${gameTitle} (${choice})`)) return;

    playClickSound();
    setDealing(true);
    setOutcomeText('');

    if (isAndarBahar) {
      const joker = drawRandomCard();
      setJokerCard(joker);
      setAndarCard(null);
      setBaharCard(null);
      playCardFlipSound();

      setTimeout(() => {
        const adminOutcome = rollAdminOutcomeIfActive();
        let winnerSide: 'ANDAR' | 'BAHAR';
        if (adminOutcome === true && (choice === 'ANDAR' || choice === 'BAHAR')) {
          winnerSide = choice;
        } else if (adminOutcome === false && (choice === 'ANDAR' || choice === 'BAHAR')) {
          winnerSide = choice === 'ANDAR' ? 'BAHAR' : 'ANDAR';
        } else {
          winnerSide = Math.random() < 0.5 ? 'ANDAR' : 'BAHAR';
        }
        const matchCard: CardData = { ...joker, suit: winnerSide === 'ANDAR' ? '♠' : '♥' };
        const otherCard: CardData = drawRandomCard();
        if (otherCard.rank === joker.rank) {
          otherCard.rank = joker.rank === 'A' ? 'K' : 'A';
          otherCard.value = otherCard.rank === 'A' ? 1 : 13;
        }
        setAndarCard(winnerSide === 'ANDAR' ? matchCard : otherCard);
        setBaharCard(winnerSide === 'BAHAR' ? matchCard : otherCard);
        playCardFlipSound();
        setDealing(false);

        if (choice === winnerSide) {
          const payout = betAmount * 2;
          setOutcomeText(`${winnerSide} জিতেছে! +৳${payout}`);
          playCashoutSound();
          try {
            confetti({ particleCount: 45, spread: 60, origin: { y: 0.7 } });
          } catch {
            // ignore
          }
          onWin(payout, `${gameTitle} জয় (${winnerSide})`);
        } else {
          setOutcomeText(`${winnerSide} জিতেছে — আবার চেষ্টা করুন।`);
          playErrorSound();
          onLoss();
        }
      }, 650);
    } else {
      setDragonCard(null);
      setTigerCard(null);

      setTimeout(() => {
        const adminOutcome = rollAdminOutcomeIfActive();
        let d = drawRandomCard();
        let t = drawRandomCard();
        if (adminOutcome !== null) {
          const wantWinner =
            adminOutcome === true
              ? choice
              : choice === 'DRAGON'
                ? 'TIGER'
                : 'DRAGON';
          if (wantWinner === 'TIE') {
            t = { ...d, suit: d.suit === '♠' ? '♥' : '♠' };
          } else if (wantWinner === 'DRAGON' && d.value <= t.value) {
            if (d.value === t.value) {
              if (d.value < 13) d = { ...d, value: d.value + 1 };
              else t = { ...t, value: t.value - 1 };
            } else {
              const tmp = d;
              d = t;
              t = tmp;
            }
          } else if (wantWinner === 'TIGER' && t.value <= d.value) {
            if (d.value === t.value) {
              if (t.value < 13) t = { ...t, value: t.value + 1 };
              else d = { ...d, value: d.value - 1 };
            } else {
              const tmp = d;
              d = t;
              t = tmp;
            }
          }
        }
        setDragonCard(d);
        setTigerCard(t);
        playCardFlipSound();
        setDealing(false);

        const winner = d.value > t.value ? 'DRAGON' : t.value > d.value ? 'TIGER' : 'TIE';
        if (choice === winner) {
          const mult = winner === 'TIE' ? 8 : 2;
          const payout = betAmount * mult;
          setOutcomeText(`${winner} জিতেছে! +৳${payout}`);
          playCashoutSound();
          try {
            confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
          } catch {
            // ignore
          }
          onWin(payout, `${gameTitle} জয় (${winner})`);
        } else {
          setOutcomeText(`${winner} জিতেছে — পরের রাউন্ড খেলুন।`);
          playErrorSound();
          onLoss();
        }
      }, 600);
    }
  };

  return (
    <div className="space-y-3">
      {/* Felt Card Table */}
      <div className="bg-gradient-to-b from-emerald-950 to-slate-950 border border-emerald-500/30 rounded-2xl p-4 sm:p-5">
        {isAndarBahar ? (
          <div className="flex flex-col items-center gap-4">
            <div className="text-center">
              <div className="text-[11px] font-bold text-amber-300 mb-1.5">জোকার কার্ড</div>
              <PlayingCardView card={jokerCard} hidden={!jokerCard} size="sm" />
            </div>

            <div className="grid grid-cols-2 gap-6 w-full max-w-sm">
              <div className="flex flex-col items-center">
                <div className="text-xs font-black text-sky-300 mb-2">ANDAR</div>
                <PlayingCardView card={andarCard} hidden={!andarCard} />
              </div>
              <div className="flex flex-col items-center">
                <div className="text-xs font-black text-rose-300 mb-2">BAHAR</div>
                <PlayingCardView card={baharCard} hidden={!baharCard} />
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-6 max-w-sm mx-auto">
            <div className="flex flex-col items-center">
              <div className="text-xs font-black text-rose-300 mb-2">🐉 DRAGON</div>
              <PlayingCardView card={dragonCard} hidden={!dragonCard} />
            </div>
            <div className="flex flex-col items-center">
              <div className="text-xs font-black text-amber-300 mb-2">🐯 TIGER</div>
              <PlayingCardView card={tigerCard} hidden={!tigerCard} />
            </div>
          </div>
        )}

        {outcomeText && (
          <div className="mt-4 text-center text-xs font-black text-amber-200 bg-black/35 py-1.5 px-3 rounded-lg">
            {outcomeText}
          </div>
        )}
      </div>

      {/* Betting Side Selector */}
      <div className={`grid ${isAndarBahar ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
        {isAndarBahar
          ? [
              { id: 'ANDAR', label: 'ANDAR (2x)' },
              { id: 'BAHAR', label: 'BAHAR (2x)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={dealing}
                onClick={() => {
                  playClickSound();
                  setChoice(opt.id);
                }}
                className={`py-2.5 rounded-xl font-black text-xs cursor-pointer ${
                  choice === opt.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-200 border border-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))
          : [
              { id: 'DRAGON', label: '🐉 DRAGON (2x)' },
              { id: 'TIE', label: '🤝 TIE (8x)' },
              { id: 'TIGER', label: '🐯 TIGER (2x)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={dealing}
                onClick={() => {
                  playClickSound();
                  setChoice(opt.id);
                }}
                className={`py-2.5 rounded-xl font-black text-xs cursor-pointer ${
                  choice === opt.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-200 border border-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
      </div>

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={dealing}
        minBet={minBet}
      />

      <button
        type="button"
        disabled={dealing}
        onClick={handleDeal}
        className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] disabled:opacity-60 text-white font-black text-base shadow-lg cursor-pointer"
      >
        {dealing ? 'কার্ড ডিল হচ্ছে...' : `কার্ড ডিল করুন (বেট ৳${betAmount})`}
      </button>
    </div>
  );
};
