import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChipSelector } from './CasinoPrimitives';
import {
  playClickSound,
  playWheelTickSound,
  playBigWinFanfare,
  playErrorSound,
} from '../../utils/audio';

interface WheelShowGameProps {
  gameId: string;
  gameTitle: string;
  balance: number;
  minBet: number;
  onPlaceBet: (amount: number, label: string) => boolean;
  onWin: (payout: number, label: string) => void;
  onLoss: () => void;
}

const SEGMENTS = [
  { label: '1x', mult: 2, color: '#0ea5e9' },
  { label: '2x', mult: 3, color: '#eab308' },
  { label: '1x', mult: 2, color: '#0ea5e9' },
  { label: '5x', mult: 6, color: '#ec4899' },
  { label: '1x', mult: 2, color: '#0ea5e9' },
  { label: '10x', mult: 11, color: '#8b5cf6' },
  { label: '2x', mult: 3, color: '#eab308' },
  { label: 'BONUS', mult: 25, color: '#ef4444' },
];

const BET_CHOICES = [
  { key: '1x', label: '1x (2x পেআউট)' },
  { key: '2x', label: '2x (3x পেআউট)' },
  { key: '5x', label: '5x (6x পেআউট)' },
  { key: '10x', label: '10x (11x পেআউট)' },
  { key: 'BONUS', label: 'BONUS (25x)' },
];

export const WheelShowGame: React.FC<WheelShowGameProps> = ({
  gameId,
  gameTitle,
  balance,
  minBet,
  onPlaceBet,
  onWin,
  onLoss,
}) => {
  const isFunky = gameId === 'funky_time';
  const [betAmount, setBetAmount] = useState(Math.max(minBet, 20));
  const [selectedChoice, setSelectedChoice] = useState('1x');
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winnerLabel, setWinnerLabel] = useState<string | null>(null);

  const handleSpin = () => {
    if (spinning) return;
    if (!onPlaceBet(betAmount, `${gameTitle} (${selectedChoice})`)) return;

    playClickSound();
    setSpinning(true);
    setWinnerLabel(null);

    const targetIdx = Math.floor(Math.random() * SEGMENTS.length);
    const segAngle = 360 / SEGMENTS.length;
    const targetDeg = 360 * 5 + (360 - targetIdx * segAngle - segAngle / 2);
    setRotation((prev) => prev - (prev % 360) + targetDeg);

    let ticks = 0;
    const tickTimer = setInterval(() => {
      playWheelTickSound();
      ticks += 1;
      if (ticks >= 14) clearInterval(tickTimer);
    }, 170);

    setTimeout(() => {
      clearInterval(tickTimer);
      const seg = SEGMENTS[targetIdx];
      setWinnerLabel(seg.label);
      setSpinning(false);

      if (seg.label === selectedChoice) {
        const payout = betAmount * seg.mult;
        playBigWinFanfare();
        try {
          confetti({ particleCount: 60, spread: 70, origin: { y: 0.7 } });
        } catch {
          // ignore
        }
        onWin(payout, `${gameTitle} জয় (${seg.label})`);
      } else {
        playErrorSound();
        onLoss();
      }
    }, 2600);
  };

  return (
    <div className="space-y-3">
      {/* Wheel Stage */}
      <div className="bg-slate-950 border border-white/10 rounded-2xl p-4 flex flex-col items-center">
        <div className="relative w-52 h-52 sm:w-60 sm:h-60">
          {/* Pointer */}
          <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow" />

          {/* Spinning Conic Wheel */}
          <div
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? 'transform 2.5s cubic-bezier(0.12, 0.85, 0.18, 1)' : 'none',
              background: `conic-gradient(${SEGMENTS.map(
                (s, i) => `${s.color} ${i * 45}deg ${(i + 1) * 45}deg`
              ).join(', ')})`,
            }}
            className="w-full h-full rounded-full border-4 border-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.25)] relative"
          >
            {SEGMENTS.map((s, i) => (
              <div
                key={i}
                style={{
                  transform: `rotate(${i * 45 + 22.5}deg)`,
                }}
                className="absolute inset-0 flex justify-center pt-4 pointer-events-none"
              >
                <span className="text-[11px] font-black text-white drop-shadow">{s.label}</span>
              </div>
            ))}
            <div className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-slate-950 border-2 border-amber-300 flex items-center justify-center text-[10px] font-black text-amber-300 text-center">
              {isFunky ? 'FUNKY' : 'CRAZY'}
            </div>
          </div>
        </div>

        {winnerLabel && (
          <div className="mt-3 text-xs font-black px-3 py-1 rounded-lg bg-white/10 text-amber-300">
            ফলাফল: {winnerLabel} {winnerLabel === selectedChoice ? '— অভিনন্দন, আপনি জিতেছেন!' : '— মিস হয়েছে'}
          </div>
        )}
      </div>

      {/* Segment Choices */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
        {BET_CHOICES.map((c) => (
          <button
            key={c.key}
            type="button"
            disabled={spinning}
            onClick={() => {
              playClickSound();
              setSelectedChoice(c.key);
            }}
            className={`py-2 px-2 rounded-xl text-[11px] font-black cursor-pointer transition-all disabled:opacity-50 ${
              selectedChoice === c.key
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'bg-slate-800 text-slate-200 border border-white/10'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <ChipSelector
        selectedBet={betAmount}
        onSelectBet={setBetAmount}
        balance={balance}
        disabled={spinning}
        minBet={minBet}
      />

      <button
        type="button"
        disabled={spinning}
        onClick={handleSpin}
        className="w-full py-3.5 rounded-xl bg-[#36AB33] hover:bg-[#2b8f29] disabled:opacity-60 text-white font-black text-base shadow-lg flex items-center justify-center gap-2 cursor-pointer"
      >
        <Sparkles className="w-5 h-5" />
        <span>{spinning ? 'চাকা ঘুরছে...' : `হুইল স্পিন করুন (৳${betAmount})`}</span>
      </button>
    </div>
  );
};
