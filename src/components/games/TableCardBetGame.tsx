import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { CardData, ChipSelector, PlayingCardView, drawRandomCard } from './CasinoPrimitives';
import {
  playClickSound,
  playCardFlipSound,
  playCashoutSound,
  playErrorSound,
} from '../../utils/audio';

interface TableCardBetGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

const bjValue = (cards: CardData[]) => {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') {
      aces += 1;
      total += 11;
    } else if (c.value >= 10) {
      total += 10;
    } else {
      total += c.value;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
};

export const TableCardBetGame: React.FC<TableCardBetGameProps> = ({
  gameId,
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const isBlackjack = gameId === 'blackjack_live';
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [phase, setPhase] = useState<'IDLE' | 'PLAYING' | 'DONE'>('IDLE');
  const [playerCards, setPlayerCards] = useState<CardData[]>([]);
  const [dealerCards, setDealerCards] = useState<CardData[]>([]);
  const [outcomeMsg, setOutcomeMsg] = useState('');

  const handleDeal = () => {
    if (phase === 'PLAYING') return;
    if (!onPlaceBet(betAmount, `${gameTitle} ডিল (৳${betAmount})`)) return;

    playClickSound();
    playCardFlipSound();

    if (isBlackjack) {
      const p = [drawRandomCard(), drawRandomCard()];
      const d = [drawRandomCard(), drawRandomCard()];
      setPlayerCards(p);
      setDealerCards(d);
      setOutcomeMsg('');
      setPhase('PLAYING');
    } else {
      // 3-card showdown (Teen Patti / Rummy / Call Break / 29 Card)
      const p = [drawRandomCard(), drawRandomCard(), drawRandomCard()];
      const d = [drawRandomCard(), drawRandomCard(), drawRandomCard()];
      setPlayerCards(p);
      setDealerCards(d);
      setPhase('DONE');

      const scoreHand = (hand: CardData[]) => {
        const sorted = [...hand].sort((a, b) => b.value - a.value);
        const isTrail = sorted[0].rank === sorted[1].rank && sorted[1].rank === sorted[2].rank;
        const isFlush = sorted[0].suit === sorted[1].suit && sorted[1].suit === sorted[2].suit;
        return (isTrail ? 500 : isFlush ? 200 : 0) + sorted[0].value * 10 + sorted[1].value;
      };

      const pScore = scoreHand(p);
      const dScore = scoreHand(d);

      if (pScore >= dScore) {
        const payout = Math.round(betAmount * 2);
        setOutcomeMsg(`আপনার হ্যান্ড শক্তিশালী! জয় +৳${payout}`);
        playCashoutSound();
        try {
          confetti({ particleCount: 45, spread: 60, origin: { y: 0.7 } });
        } catch {
          // ignore
        }
        onWin(payout, `${gameTitle} জয়`);
      } else {
        setOutcomeMsg('ডিলারের হ্যান্ড বড় হয়েছে — আবার খেলুন!');
        playErrorSound();
        onLoss();
      }
    }
  };

  const handleHit = () => {
    if (!isBlackjack || phase !== 'PLAYING') return;
    playCardFlipSound();
    const next = [...playerCards, drawRandomCard()];
    setPlayerCards(next);
    if (bjValue(next) > 21) {
      setPhase('DONE');
      setOutcomeMsg('২১ পার হয়ে বাস্ট (Bust) হয়ে গেছেন!');
      playErrorSound();
      onLoss();
    }
  };

  const handleStand = () => {
    if (!isBlackjack || phase !== 'PLAYING') return;
    playCardFlipSound();
    const dNext = [...dealerCards];
    while (bjValue(dNext) < 17) {
      dNext.push(drawRandomCard());
    }
    setDealerCards(dNext);
    setPhase('DONE');

    const pv = bjValue(playerCards);
    const dv = bjValue(dNext);

    if (dv > 21 || pv > dv) {
      const mult = pv === 21 ? 2.5 : 2;
      const payout = Math.round(betAmount * mult);
      setOutcomeMsg(`অভিনন্দন! আপনার স্কোর ${pv} বনাম ডিলার ${dv} — জয় +৳${payout}`);
      playCashoutSound();
      try {
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
      } catch {
        // ignore
      }
      onWin(payout, `${gameTitle} জয়`);
    } else if (pv === dv) {
      setOutcomeMsg(`ড্র (Push) — আপনার বেট ফেরত ৳${betAmount}`);
      onWin(betAmount, `${gameTitle} ড্র রিফান্ড`);
    } else {
      setOutcomeMsg(`ডিলার জিতেছে (${dv} বনাম ${pv})`);
      playErrorSound();
      onLoss();
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-gradient-to-b from-emerald-950 to-slate-950 border border-emerald-500/30 rounded-2xl p-4 space-y-4">
        {/* Dealer Cards */}
        <div className="text-center space-y-2">
          <div className="text-xs font-bold text-slate-300">
            ডিলার কার্ড {isBlackjack && phase === 'DONE' ? `(${bjValue(dealerCards)})` : ''}
          </div>
          <div className="flex items-center justify-center gap-2">
            {dealerCards.length === 0 ? (
              <>
                <PlayingCardView hidden size="sm" />
                <PlayingCardView hidden size="sm" />
              </>
            ) : (
              dealerCards.map((c, idx) => (
                <PlayingCardView
                  key={idx}
                  card={c}
                  hidden={isBlackjack && phase === 'PLAYING' && idx === 1}
                  size="sm"
                />
              ))
            )}
          </div>
        </div>

        {/* Player Cards */}
        <div className="text-center space-y-2 pt-2 border-t border-white/10">
          <div className="text-xs font-bold text-amber-300">
            আপনার কার্ড {isBlackjack && playerCards.length > 0 ? `(${bjValue(playerCards)})` : ''}
          </div>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {playerCards.length === 0 ? (
              <>
                <PlayingCardView hidden size="sm" />
                <PlayingCardView hidden size="sm" />
              </>
            ) : (
              playerCards.map((c, idx) => <PlayingCardView key={idx} card={c} size="sm" />)
            )}
          </div>
        </div>

        {outcomeMsg && (
          <div className="text-center text-xs font-black text-amber-200 bg-black/40 py-2 px-3 rounded-lg">
            {outcomeMsg}
          </div>
        )}
      </div>

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={phase === 'PLAYING'}
        minBet={minBet}
      />

      {isBlackjack && phase === 'PLAYING' ? (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleHit}
            className="py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm cursor-pointer"
          >
            HIT (নতুন কার্ড)
          </button>
          <button
            type="button"
            onClick={handleStand}
            className="py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black text-sm cursor-pointer"
          >
            STAND (থামুন)
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleDeal}
          className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] text-white font-black text-base shadow-lg cursor-pointer"
        >
          কার্ড ডিল করুন (বেট ৳{betAmount})
        </button>
      )}
    </div>
  );
};
