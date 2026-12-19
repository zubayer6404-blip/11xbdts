import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { RefreshCw, Shield, Target } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playBounceSound,
  playRefereeWhistleSound,
  playFootballKickSound,
  playGoalpostClangSound,
  playStadiumGoalRoarSound,
  playCrowdGaspSound,
} from '../../utils/audio';

interface PenaltyShootoutGameProps {
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

interface RivalTeam {
  name: string;
  short: string;
  jersey: string;
  trim: string;
  keeperJersey: string;
}

const RIVAL_TEAMS: RivalTeam[] = [
  { name: 'BRAZIL', short: 'BRA', jersey: '#FACC15', trim: '#16A34A', keeperJersey: '#0284C7' },
  { name: 'ARGENTINA', short: 'ARG', jersey: '#38BDF8', trim: '#FFFFFF', keeperJersey: '#F97316' },
  { name: 'FRANCE', short: 'FRA', jersey: '#2563EB', trim: '#DC2626', keeperJersey: '#22C55E' },
  { name: 'SPAIN', short: 'ESP', jersey: '#DC2626', trim: '#FACC15', keeperJersey: '#0EA5E9' },
  { name: 'GERMANY', short: 'GER', jersey: '#F8FAFC', trim: '#0F172A', keeperJersey: '#A855F7' },
  { name: 'PORTUGAL', short: 'POR', jersey: '#B91C1C', trim: '#15803D', keeperJersey: '#F59E0B' },
];

const W = 560;
const H = 350;
const GOAL_L = 104;
const GOAL_R = 456;
const GOAL_T = 74;
const GOAL_B = 204;
const GOAL_W = GOAL_R - GOAL_L;
const GOAL_H = GOAL_B - GOAL_T;
const BALL_START_X = W / 2;
const BALL_START_Y = 304;
const PENALTY_ROUNDS = 5;

type KickOutcome = 'GOAL' | 'SAVE' | 'MISS';
type TurnMode = 'USER_SHOOT' | 'USER_SAVE';

interface HudSnapshot {
  mode: TurnMode;
  round: number;
  isSuddenDeath: boolean;
  userHistory: KickOutcome[];
  oppHistory: KickOutcome[];
  banner: string;
  subBanner: string;
  canAct: boolean;
}

export const PenaltyShootoutGame: React.FC<PenaltyShootoutGameProps> = ({
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const rival = useMemo(
    () => RIVAL_TEAMS[(roundNumber + Math.floor(Math.random() * RIVAL_TEAMS.length)) % RIVAL_TEAMS.length],
    [roundNumber]
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const payout = Math.round(entryFee * multiplier);

  const [hud, setHud] = useState<HudSnapshot>({
    mode: 'USER_SHOOT',
    round: 1,
    isSuddenDeath: false,
    userHistory: [],
    oppHistory: [],
    banner: 'গোলপোস্টে লক্ষ্য করে কিক মারুন!',
    subBanner: 'হোল্ড করে পাওয়ার সেট করুন বা কর্নার বেছে নিন',
    canAct: true,
  });
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);

  // Mutable simulation state inside animation loop
  const simRef = useRef({
    mode: 'USER_SHOOT' as TurnMode,
    stage: 'READY' as 'READY' | 'AIMING' | 'RUNUP' | 'FLIGHT' | 'RESULT_PAUSE' | 'FINISHED',
    stageTimer: 0,
    userHistory: [] as KickOutcome[],
    oppHistory: [] as KickOutcome[],
    // Aiming & Power
    aiming: false,
    aimX: W / 2,
    aimY: GOAL_T + GOAL_H * 0.42,
    power: 0.65,
    powerDir: 1,
    pointerStart: null as { x: number; y: number; time: number } | null,
    // Ball physics
    ball: {
      x: BALL_START_X,
      y: BALL_START_Y,
      sx: BALL_START_X,
      sy: BALL_START_Y,
      tx: W / 2,
      ty: 135,
      prog: 0,
      spin: 0,
      curveDir: 0,
      bounced: false,
      bounceVx: 0,
      bounceVy: 0,
    },
    // Goalkeeper
    keeper: {
      x: W / 2,
      y: GOAL_B - 28,
      tx: W / 2,
      ty: GOAL_B - 28,
      dived: false,
      diveLean: 0,
    },
    // Striker run-up
    striker: {
      x: BALL_START_X - 38,
      y: BALL_START_Y + 28,
      stepPhase: 0,
      kicked: false,
    },
    // Opponent telegraph hint during USER_SAVE
    oppPlan: {
      tx: W / 2,
      ty: 140,
      telegraphAlpha: 0,
      userChosenDive: false,
    },
    // Visual FX
    netRipple: { active: false, x: W / 2, y: 140, strength: 0 },
    crowdExcitement: 0,
    flashText: '',
    flashColor: '#FACC15',
    flashAlpha: 0,
    spark: { active: false, x: 0, y: 0, life: 0 },
  });

  // Check if shootout has an official FIFA winner
  const evaluateMatchResult = useCallback(
    (uHist: KickOutcome[], oHist: KickOutcome[]): 'WIN' | 'LOSS' | null => {
      const uGoals = uHist.filter((o) => o === 'GOAL').length;
      const oGoals = oHist.filter((o) => o === 'GOAL').length;
      const uTaken = uHist.length;
      const oTaken = oHist.length;

      if (uTaken <= PENALTY_ROUNDS && oTaken <= PENALTY_ROUNDS) {
        const uRem = PENALTY_ROUNDS - uTaken;
        const oRem = PENALTY_ROUNDS - oTaken;
        if (uGoals > oGoals + oRem) return 'WIN';
        if (oGoals > uGoals + uRem) return 'LOSS';
        if (uTaken === PENALTY_ROUNDS && oTaken === PENALTY_ROUNDS && uGoals !== oGoals) {
          return uGoals > oGoals ? 'WIN' : 'LOSS';
        }
        return null;
      }

      // Sudden death: resolve after each completed pair
      if (uTaken === oTaken && uGoals !== oGoals) {
        return uGoals > oGoals ? 'WIN' : 'LOSS';
      }
      return null;
    },
    []
  );

  // Fire a user kick toward (tx, ty) with given power (0..1)
  const fireUserShot = useCallback((tx: number, ty: number, power = 0.65) => {
    const s = simRef.current;
    if (s.mode !== 'USER_SHOOT' || (s.stage !== 'READY' && s.stage !== 'AIMING')) return;

    s.aiming = false;
    s.pointerStart = null;

    // Slight realistic overcharge drift above crossbar when power > 0.88
    const overchargeLift = power > 0.88 ? (power - 0.88) * 165 : 0;
    const finalX = Math.max(GOAL_L - 22, Math.min(GOAL_R + 22, tx));
    const finalY = Math.max(GOAL_T - 28, Math.min(GOAL_B - 8, ty - overchargeLift));

    s.ball = {
      x: BALL_START_X,
      y: BALL_START_Y,
      sx: BALL_START_X,
      sy: BALL_START_Y,
      tx: finalX,
      ty: finalY,
      prog: 0,
      spin: 0,
      curveDir: (finalX - BALL_START_X) * 0.14,
      bounced: false,
      bounceVx: 0,
      bounceVy: 0,
    };

    // Smart Rival Goalkeeper AI
    const keeperCorners = [GOAL_L + 42, W / 2, GOAL_R - 42];
    const isHighRound = roundNumber >= 3;
    const readsSpot = isHighRound ? Math.random() < 0.34 : Math.random() < 0.25;
    if (readsSpot) {
      s.keeper.tx = Math.max(GOAL_L + 30, Math.min(GOAL_R - 30, finalX));
      s.keeper.ty = Math.max(GOAL_T + 26, Math.min(GOAL_B - 20, finalY + 6));
    } else {
      s.keeper.tx = keeperCorners[Math.floor(Math.random() * 3)];
      s.keeper.ty = GOAL_T + 38 + Math.random() * 54;
    }
    s.keeper.dived = false;

    s.striker = {
      x: BALL_START_X - 42,
      y: BALL_START_Y + 30,
      stepPhase: 0,
      kicked: false,
    };
    s.stage = 'RUNUP';
    s.stageTimer = 0;

    setHud((prev) => ({
      ...prev,
      canAct: false,
      banner: 'স্ট্রাইকার দৌড়াচ্ছে...',
      subBanner: 'শট নেওয়া হচ্ছে!',
    }));
  }, [roundNumber]);

  // Trigger User Goalkeeper dive during USER_SAVE
  const diveUserKeeper = useCallback((diveX: number, diveY: number) => {
    const s = simRef.current;
    if (s.mode !== 'USER_SAVE') return;
    if (s.stage !== 'RUNUP' && s.stage !== 'FLIGHT') return;
    if (s.oppPlan.userChosenDive) return;

    s.oppPlan.userChosenDive = true;
    s.keeper.tx = Math.max(GOAL_L + 26, Math.min(GOAL_R - 26, diveX));
    s.keeper.ty = Math.max(GOAL_T + 24, Math.min(GOAL_B - 18, diveY));
    s.keeper.dived = true;
    playClickSound();
  }, []);

  // Main 60fps Stadium Simulation & Canvas2D Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Sharp HiDPI canvas setup
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    let rafId = 0;
    let lastTime = performance.now();

    const startOpponentTurn = () => {
      const s = simRef.current;
      s.mode = 'USER_SAVE';
      s.stage = 'RUNUP';
      s.stageTimer = 0;
      s.ball = {
        x: BALL_START_X,
        y: BALL_START_Y,
        sx: BALL_START_X,
        sy: BALL_START_Y,
        tx: W / 2,
        ty: 135,
        prog: 0,
        spin: 0,
        curveDir: 0,
        bounced: false,
        bounceVx: 0,
        bounceVy: 0,
      };
      s.keeper = {
        x: W / 2,
        y: GOAL_B - 28,
        tx: W / 2,
        ty: GOAL_B - 28,
        dived: false,
        diveLean: 0,
      };
      s.striker = {
        x: BALL_START_X - 46,
        y: BALL_START_Y + 34,
        stepPhase: 0,
        kicked: false,
      };

      // Pick rival shot target (6 zones + tiny chance of slight wide miss)
      const zones: Array<[number, number]> = [
        [GOAL_L + 38, GOAL_T + 30],
        [W / 2, GOAL_T + 34],
        [GOAL_R - 38, GOAL_T + 30],
        [GOAL_L + 40, GOAL_B - 30],
        [W / 2, GOAL_B - 32],
        [GOAL_R - 40, GOAL_B - 30],
      ];
      const chosen = zones[Math.floor(Math.random() * zones.length)];
      const slightOffset = (Math.random() - 0.5) * 20;
      s.oppPlan = {
        tx: chosen[0] + slightOffset,
        ty: chosen[1] + (Math.random() - 0.5) * 14,
        telegraphAlpha: 0,
        userChosenDive: false,
      };
      playRefereeWhistleSound();
      setHud((prev) => ({
        ...prev,
        mode: 'USER_SAVE',
        canAct: true,
        banner: `🧤 সেভ মোড! ${rival.name} শট নিচ্ছে`,
        subBanner: 'লাল টার্গেট দেখে গোলপোস্টে ট্যাপ করে ডাইভ দিন!',
      }));
    };

    const startUserTurn = () => {
      const s = simRef.current;
      s.mode = 'USER_SHOOT';
      s.stage = 'READY';
      s.stageTimer = 0;
      s.aiming = false;
      s.power = 0.65;
      s.ball = {
        x: BALL_START_X,
        y: BALL_START_Y,
        sx: BALL_START_X,
        sy: BALL_START_Y,
        tx: W / 2,
        ty: 135,
        prog: 0,
        spin: 0,
        curveDir: 0,
        bounced: false,
        bounceVx: 0,
        bounceVy: 0,
      };
      s.keeper = {
        x: W / 2,
        y: GOAL_B - 28,
        tx: W / 2,
        ty: GOAL_B - 28,
        dived: false,
        diveLean: 0,
      };
      s.striker = {
        x: BALL_START_X - 40,
        y: BALL_START_Y + 28,
        stepPhase: 0,
        kicked: false,
      };
      playRefereeWhistleSound();
      const roundNum = s.userHistory.length + 1;
      setHud((prev) => ({
        ...prev,
        mode: 'USER_SHOOT',
        round: Math.max(1, roundNum),
        isSuddenDeath: roundNum > PENALTY_ROUNDS,
        canAct: true,
        banner: roundNum > PENALTY_ROUNDS ? '🔥 সাডেন ডেথ! শট নিন' : '⚽ আপনার কিক! লক্ষ্য স্থির করুন',
        subBanner: 'গোলপোস্টে চেপে ধরে পাওয়ার সেট করুন বা কর্নার ট্যাপ করুন',
      }));
    };

    const settleKickOutcome = (outcome: KickOutcome, msg: string, color: string) => {
      const s = simRef.current;
      if (s.mode === 'USER_SHOOT') {
        s.userHistory.push(outcome);
      } else {
        s.oppHistory.push(outcome);
      }

      s.flashText = msg;
      s.flashColor = color;
      s.flashAlpha = 1;
      s.stage = 'RESULT_PAUSE';
      s.stageTimer = 0;

      const uRound = Math.max(1, s.userHistory.length);
      const isSD = uRound > PENALTY_ROUNDS || s.oppHistory.length > PENALTY_ROUNDS;

      setHud({
        mode: s.mode,
        round: uRound,
        isSuddenDeath: isSD,
        userHistory: [...s.userHistory],
        oppHistory: [...s.oppHistory],
        canAct: false,
        banner: msg,
        subBanner:
          outcome === 'GOAL'
            ? 'স্টেডিয়াম গ্যালারি উল্লাসে ফেটে পড়েছে!'
            : 'অবিশ্বাস্য মুহূর্ত!',
      });

      const matchVerdict = evaluateMatchResult(s.userHistory, s.oppHistory);
      if (matchVerdict) {
        s.stage = 'FINISHED';
        window.setTimeout(() => {
          if (matchVerdict === 'WIN') {
            playSuccessSound();
            try {
              confetti({ particleCount: 120, spread: 80, origin: { y: 0.62 } });
            } catch {}
            setResult('WIN');
            onWin(payout);
          } else {
            playErrorSound();
            setResult('LOSS');
            onLoss();
          }
        }, 720);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const s = simRef.current;

      // Ambient idle decay
      if (s.netRipple.active) {
        s.netRipple.strength *= 0.92;
        if (s.netRipple.strength < 0.04) s.netRipple.active = false;
      }
      if (s.crowdExcitement > 0) {
        s.crowdExcitement = Math.max(0, s.crowdExcitement - dt * 0.65);
      }
      if (s.flashAlpha > 0) {
        s.flashAlpha = Math.max(0, s.flashAlpha - dt * 0.9);
      }
      if (s.spark.active) {
        s.spark.life -= dt * 3.2;
        if (s.spark.life <= 0) s.spark.active = false;
      }

      // Stage Updates
      if (s.stage === 'AIMING' && s.aiming) {
        s.power += s.powerDir * dt * 1.35;
        if (s.power >= 1) {
          s.power = 1;
          s.powerDir = -1;
        } else if (s.power <= 0.15) {
          s.power = 0.15;
          s.powerDir = 1;
        }
      } else if (s.stage === 'RUNUP') {
        s.stageTimer += dt;
        const runDuration = s.mode === 'USER_SHOOT' ? 0.34 : 0.78;
        const t = Math.min(1, s.stageTimer / runDuration);
        s.striker.x = BALL_START_X - 42 * (1 - t);
        s.striker.y = BALL_START_Y + 30 * (1 - t) + 4;
        s.striker.stepPhase += dt * 16;

        // Show rival target hint briefly before kick in USER_SAVE
        if (s.mode === 'USER_SAVE' && t > 0.48) {
          s.oppPlan.telegraphAlpha = Math.sin(((t - 0.48) / 0.52) * Math.PI);
        }

        if (t >= 1) {
          s.striker.kicked = true;
          s.oppPlan.telegraphAlpha = 0;
          if (s.mode === 'USER_SAVE') {
            s.ball.tx = s.oppPlan.tx;
            s.ball.ty = s.oppPlan.ty;
            s.ball.curveDir = (s.oppPlan.tx - BALL_START_X) * 0.12;
          }
          s.stage = 'FLIGHT';
          s.stageTimer = 0;
          playFootballKickSound();
        }
      } else if (s.stage === 'FLIGHT') {
        const speed = s.mode === 'USER_SHOOT' ? 2.1 + s.power * 0.85 : 2.05;
        if (!s.ball.bounced) {
          s.ball.prog = Math.min(1, s.ball.prog + dt * speed);
          s.ball.spin += dt * 18;

          const p = s.ball.prog;
          const arcLift = Math.sin(p * Math.PI) * 38;
          const curve = Math.sin(p * Math.PI) * s.ball.curveDir;
          s.ball.x = s.ball.sx + (s.ball.tx - s.ball.sx) * p - curve;
          s.ball.y = s.ball.sy + (s.ball.ty - s.ball.sy) * p - arcLift;

          // Keeper dives mid-flight!
          if (s.mode === 'USER_SHOOT' || s.oppPlan.userChosenDive) {
            if (!s.keeper.dived && p > 0.16) {
              s.keeper.dived = true;
            }
            if (s.keeper.dived) {
              s.keeper.x += (s.keeper.tx - s.keeper.x) * Math.min(1, dt * 11);
              s.keeper.y += (s.keeper.ty - s.keeper.y) * Math.min(1, dt * 11);
              s.keeper.diveLean = (s.keeper.x - W / 2) * 0.0085;
            }
          }

          if (s.ball.prog >= 1) {
            const tx = s.ball.tx;
            const ty = s.ball.ty;

            // Check crossbar / post hit!
            const hitLeftPost = Math.abs(tx - GOAL_L) < 7 && ty >= GOAL_T - 5 && ty <= GOAL_B;
            const hitRightPost = Math.abs(tx - GOAL_R) < 7 && ty >= GOAL_T - 5 && ty <= GOAL_B;
            const hitCrossbar = Math.abs(ty - GOAL_T) < 7 && tx >= GOAL_L - 5 && tx <= GOAL_R + 5;
            const outWide = tx < GOAL_L - 4 || tx > GOAL_R + 4 || ty < GOAL_T - 4;

            if (hitLeftPost || hitRightPost || hitCrossbar) {
              s.ball.bounced = true;
              s.ball.bounceVx = hitLeftPost ? -110 : hitRightPost ? 110 : (Math.random() - 0.5) * 90;
              s.ball.bounceVy = -140;
              s.spark = { active: true, x: tx, y: ty, life: 1 };
              playGoalpostClangSound();
              playCrowdGaspSound();
              settleKickOutcome('MISS', '💥 গোলপোস্টে লেগে ফিরে এলো!', '#F59E0B');
            } else if (outWide) {
              playCrowdGaspSound();
              settleKickOutcome('MISS', '💨 বল গোলবারের বাইরে চলে গেছে!', '#F87171');
            } else {
              // Check goalkeeper glove save radius
              const saveDist = Math.hypot(tx - s.keeper.x, ty - s.keeper.y);
              const reachRadius = s.mode === 'USER_SAVE' ? 44 : 38;
              if (saveDist <= reachRadius) {
                s.ball.bounced = true;
                s.ball.bounceVx = (tx - s.keeper.x) * 3.8 + (Math.random() - 0.5) * 60;
                s.ball.bounceVy = 110;
                s.spark = { active: true, x: tx, y: ty, life: 1 };
                s.crowdExcitement = 0.7;
                playBounceSound(1);
                playCrowdGaspSound();
                settleKickOutcome(
                  'SAVE',
                  s.mode === 'USER_SAVE' ? '🧤 অবিশ্বাস্য সেভ করেছেন!' : `🧤 ${rival.short} গোলরক্ষক সেভ করেছে!`,
                  '#38BDF8'
                );
              } else {
                // GOAL!!
                s.netRipple = { active: true, x: tx, y: ty, strength: 1 };
                s.crowdExcitement = 1;
                playStadiumGoalRoarSound();
                settleKickOutcome(
                  'GOAL',
                  s.mode === 'USER_SHOOT' ? '⚽ গoooল!! দুর্দান্ত শট!' : `⚽ ${rival.short} গোল করেছে!`,
                  s.mode === 'USER_SHOOT' ? '#4ADE80' : '#FB7185'
                );
              }
            }
          }
        }
      } else if (s.stage === 'RESULT_PAUSE') {
        s.stageTimer += dt;
        if (s.ball.bounced) {
          s.ball.x += s.ball.bounceVx * dt;
          s.ball.y += s.ball.bounceVy * dt;
          s.ball.bounceVy += 320 * dt;
        }
        // Settle keeper lean
        s.keeper.diveLean *= 0.96;

        if (s.stageTimer >= 1.25) {
          if (s.mode === 'USER_SHOOT') {
            startOpponentTurn();
          } else {
            startUserTurn();
          }
        }
      }

      // ================= RENDER WORLD CUP STADIUM SCENE =================
      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Night Sky & Stadium Floodlights
      const sky = ctx.createLinearGradient(0, 0, 0, 120);
      sky.addColorStop(0, '#020617');
      sky.addColorStop(1, '#0f172a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, GOAL_B);

      // Floodlight Towers & Glow Cones
      const lights = [48, 175, 385, 512];
      lights.forEach((lx) => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(lx - 2, 14, 4, 46);
        const cone = ctx.createRadialGradient(lx, 18, 2, lx, 120, 150);
        cone.addColorStop(0, 'rgba(255, 251, 220, 0.35)');
        cone.addColorStop(0.5, 'rgba(255, 251, 220, 0.08)');
        cone.addColorStop(1, 'rgba(255, 251, 220, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(lx - 10, 18);
        ctx.lineTo(lx - 120, GOAL_B + 40);
        ctx.lineTo(lx + 120, GOAL_B + 40);
        ctx.lineTo(lx + 10, 18);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FEF9C3';
        ctx.fillRect(lx - 12, 10, 24, 9);
      });

      // 2. Multi-Row Animated Stadium Crowd Stands
      ctx.fillStyle = '#090f20';
      ctx.fillRect(0, 56, W, GOAL_B - 56);
      const crowdTime = now * 0.008;
      const crowdColors = ['#EF4444', '#FACC15', '#38BDF8', '#22C55E', '#F8FAFC', '#F97316'];
      for (let row = 0; row < 4; row++) {
        const baseY = 72 + row * 24;
        for (let col = 6; col < W - 4; col += 14) {
          const bounce =
            s.crowdExcitement > 0.05
              ? Math.abs(Math.sin(crowdTime + col * 0.3 + row)) * 6 * s.crowdExcitement
              : Math.sin(now * 0.002 + col + row) * 0.7;
          ctx.fillStyle = crowdColors[(col + row * 3) % crowdColors.length];
          ctx.beginPath();
          ctx.arc(col, baseY - bounce, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // LED Stadium Perimeter Advertising Boards
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, GOAL_B - 20, W, 20);
      const ledBands = [
        { x: 0, w: 140, bg: '#1E3A8A', text: 'WORLD SOCCER' },
        { x: 140, w: 140, bg: '#B45309', text: 'CHAMPIONS CUP' },
        { x: 280, w: 140, bg: '#991B1B', text: 'PENALTY PRO' },
        { x: 420, w: 140, bg: '#065F46', text: 'FAIR PLAY' },
      ];
      ledBands.forEach((b) => {
        ctx.fillStyle = b.bg;
        ctx.fillRect(b.x + 2, GOAL_B - 18, b.w - 4, 16);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.text, b.x + b.w / 2, GOAL_B - 7);
      });

      // 3. Perspective Mowed Emerald Pitch Turf
      const turfGrad = ctx.createLinearGradient(0, GOAL_B, 0, H);
      turfGrad.addColorStop(0, '#166534');
      turfGrad.addColorStop(1, '#15803d');
      ctx.fillStyle = turfGrad;
      ctx.fillRect(0, GOAL_B, W, H - GOAL_B);

      // Alternating mowed perspective bands
      for (let i = 0; i < 6; i++) {
        const y0 = GOAL_B + i * ((H - GOAL_B) / 6);
        const y1 = GOAL_B + (i + 1) * ((H - GOAL_B) / 6);
        if (i % 2 === 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
          ctx.fillRect(0, y0, W, y1 - y0);
        }
      }

      // White Goal Line & 18-Yard Penalty Box + Penalty Spot
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, GOAL_B);
      ctx.lineTo(W, GOAL_B);
      ctx.stroke();

      // 6-yard & 18-yard lines in perspective
      ctx.beginPath();
      ctx.moveTo(GOAL_L - 38, GOAL_B);
      ctx.lineTo(GOAL_L - 62, GOAL_B + 46);
      ctx.lineTo(GOAL_R + 62, GOAL_B + 46);
      ctx.lineTo(GOAL_R + 38, GOAL_B);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(52, GOAL_B);
      ctx.lineTo(12, H - 10);
      ctx.moveTo(W - 52, GOAL_B);
      ctx.lineTo(W - 12, H - 10);
      ctx.stroke();

      // Penalty spot
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(BALL_START_X, BALL_START_Y + 6, 8, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4. 3D Goal Box + Dynamic Rippling Net
      const backL = GOAL_L + 16;
      const backR = GOAL_R - 16;
      const backT = GOAL_T + 12;
      const backB = GOAL_B - 12;

      // Dark net depth shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
      ctx.fillRect(GOAL_L, GOAL_T, GOAL_W, GOAL_H);

      // Net vertical & horizontal mesh with ripple deformation on Goal!
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1;
      const ripple = s.netRipple;
      const cols = 18;
      const rows = 8;

      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const fx = GOAL_L + u * GOAL_W;
        const bx = backL + u * (backR - backL);
        ctx.beginPath();
        for (let j = 0; j <= rows; j++) {
          const v = j / rows;
          const gy = backT + v * (backB - backT);
          let dx = 0;
          let dy = 0;
          if (ripple.active) {
            const d = Math.hypot(bx - ripple.x, gy - ripple.y);
            const influence = Math.max(0, 1 - d / 95) * ripple.strength;
            dx = Math.sin(now * 0.025 + j) * 8 * influence;
            dy = -10 * influence;
          }
          if (j === 0) ctx.moveTo(fx, GOAL_T);
          ctx.lineTo(bx + dx, gy + dy);
        }
        ctx.stroke();
      }
      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        const gy = backT + v * (backB - backT);
        ctx.beginPath();
        for (let i = 0; i <= cols; i++) {
          const u = i / cols;
          const bx = backL + u * (backR - backL);
          let dy = 0;
          if (ripple.active) {
            const d = Math.hypot(bx - ripple.x, gy - ripple.y);
            const influence = Math.max(0, 1 - d / 95) * ripple.strength;
            dy = -9 * influence + Math.sin(now * 0.025 + i) * 4 * influence;
          }
          if (i === 0) ctx.moveTo(GOAL_L, GOAL_T + v * GOAL_H);
          ctx.lineTo(bx, gy + dy);
        }
        ctx.stroke();
      }

      // Goalposts & Crossbar (Bright Crisp 3D Tubular Frame)
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(GOAL_L, GOAL_B);
      ctx.lineTo(GOAL_L, GOAL_T);
      ctx.lineTo(GOAL_R, GOAL_T);
      ctx.lineTo(GOAL_R, GOAL_B);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(GOAL_L, GOAL_B);
      ctx.lineTo(GOAL_L, GOAL_T);
      ctx.lineTo(GOAL_R, GOAL_T);
      ctx.lineTo(GOAL_R, GOAL_B);
      ctx.stroke();

      // 5. Rival Save-Zone Telegraph Hint (During USER_SAVE just before kick!)
      if (s.mode === 'USER_SAVE' && s.oppPlan.telegraphAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = s.oppPlan.telegraphAlpha;
        ctx.strokeStyle = '#F43F5E';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s.oppPlan.tx, s.oppPlan.ty, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
        ctx.fill();
        ctx.restore();
      }

      // 6. User Aim Crosshair & Power Ring (During USER_SHOOT READY/AIMING)
      if (s.mode === 'USER_SHOOT' && (s.stage === 'READY' || s.stage === 'AIMING')) {
        const ax = s.aimX;
        const ay = s.aimY;
        ctx.save();
        // Dotted trajectory guide
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(BALL_START_X, BALL_START_Y);
        ctx.lineTo(ax, ay);
        ctx.stroke();
        ctx.setLineDash([]);

        // Crosshair ring
        const pColor = s.power > 0.88 ? '#EF4444' : s.power >= 0.35 ? '#22C55E' : '#FACC15';
        ctx.strokeStyle = pColor;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(ax, ay, 17, 0, Math.PI * 2);
        ctx.stroke();

        // Power arc around crosshair when holding
        if (s.stage === 'AIMING') {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(ax, ay, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.power);
          ctx.stroke();
        }
        ctx.fillStyle = pColor;
        ctx.beginPath();
        ctx.arc(ax, ay, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Articulated Goalkeeper
      {
        const k = s.keeper;
        const idleBob = !k.dived && s.stage !== 'RESULT_PAUSE' ? Math.sin(now * 0.008) * 3 : 0;
        const kColor = s.mode === 'USER_SHOOT' ? rival.keeperJersey : '#10B981';

        ctx.save();
        ctx.translate(k.x, k.y + idleBob);

        // Shadow on turf
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 26, 18, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(k.diveLean);

        // Legs
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-7, 8);
        ctx.lineTo(-10, 25);
        ctx.moveTo(7, 8);
        ctx.lineTo(10, 25);
        ctx.stroke();

        // Torso Jersey
        ctx.fillStyle = kColor;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-13, -18, 26, 28, 6);
        ctx.fill();
        ctx.stroke();

        // Outstretched Arms + Padded Gloves
        const armSpan = k.dived ? 27 : 20;
        const armY = k.dived ? -15 : -8;
        ctx.strokeStyle = kColor;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(-11, -12);
        ctx.lineTo(-armSpan, armY);
        ctx.moveTo(11, -12);
        ctx.lineTo(armSpan, armY);
        ctx.stroke();

        // Gloves
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(-armSpan, armY, 6.5, 0, Math.PI * 2);
        ctx.arc(armSpan, armY, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Head
        ctx.fillStyle = '#FDBA74';
        ctx.beginPath();
        ctx.arc(0, -26, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(0, -29, 8.5, Math.PI, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // 8. Football (with perspective scaling, shadow & classic pentagon rotation)
      {
        const b = s.ball;
        const scale = s.stage === 'FLIGHT' || s.stage === 'RESULT_PAUSE' ? 1 - b.prog * 0.44 : 1;
        const br = 18 * scale;
        const shadowY = b.y + br + (s.stage === 'FLIGHT' ? Math.sin(b.prog * Math.PI) * 18 : 2);

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(b.x, shadowY, br * 0.95, br * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.spin);

        // Ball sphere gradient
        const bGrad = ctx.createRadialGradient(-br * 0.3, -br * 0.3, br * 0.1, 0, 0, br);
        bGrad.addColorStop(0, '#FFFFFF');
        bGrad.addColorStop(0.75, '#E2E8F0');
        bGrad.addColorStop(1, '#94A3B8');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(0, 0, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Classic Football Patches
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(0, 0, br * 0.34, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 5; i++) {
          const ang = (i * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * br * 0.72, Math.sin(ang) * br * 0.72, br * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 9. Articulated Striker (Run-up & Follow-through)
      if (s.stage === 'READY' || s.stage === 'AIMING' || s.stage === 'RUNUP' || (s.stage === 'FLIGHT' && s.ball.prog < 0.35)) {
        const st = s.striker;
        const jerseyColor = s.mode === 'USER_SHOOT' ? '#DC2626' : rival.jersey;
        const legSwing = s.stage === 'RUNUP' ? Math.sin(st.stepPhase) * 10 : st.kicked ? 14 : 0;

        ctx.save();
        ctx.translate(st.x - 16, st.y + 8);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 20, 14, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Legs
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-5, 2);
        ctx.lineTo(-7 - legSwing * 0.5, 20);
        ctx.moveTo(5, 2);
        ctx.lineTo(8 + legSwing, 18);
        ctx.stroke();

        // Jersey
        ctx.fillStyle = jerseyColor;
        ctx.beginPath();
        ctx.roundRect(-10, -18, 20, 22, 5);
        ctx.fill();

        // Head
        ctx.fillStyle = '#FDBA74';
        ctx.beginPath();
        ctx.arc(0, -25, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 10. Impact Sparks (Post / Save)
      if (s.spark.active) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.spark.life);
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(s.spark.x + Math.cos(a) * 6, s.spark.y + Math.sin(a) * 6);
          ctx.lineTo(s.spark.x + Math.cos(a) * 20, s.spark.y + Math.sin(a) * 20);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 11. Broadcast Goal / Save Banner Overlay on Canvas
      if (s.flashAlpha > 0.05 && s.flashText) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, s.flashAlpha * 1.4);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
        ctx.strokeStyle = s.flashColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(W / 2 - 165, 22, 330, 38, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = s.flashColor;
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.flashText, W / 2, 41);
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(tick);
    };

    playRefereeWhistleSound();
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [evaluateMatchResult, onLoss, onWin, payout, rival]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e);
    const s = simRef.current;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (s.mode === 'USER_SAVE') {
      diveUserKeeper(pt.x, pt.y);
      return;
    }

    if (s.mode === 'USER_SHOOT' && s.stage === 'READY') {
      s.pointerStart = { x: pt.x, y: pt.y, time: performance.now() };
      // If user touches inside/near goal area, start aiming crosshair + power meter
      if (pt.y < GOAL_B + 45) {
        s.stage = 'AIMING';
        s.aiming = true;
        s.aimX = Math.max(GOAL_L - 12, Math.min(GOAL_R + 12, pt.x));
        s.aimY = Math.max(GOAL_T - 12, Math.min(GOAL_B - 6, pt.y));
        s.power = 0.25;
        s.powerDir = 1;
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (s.mode !== 'USER_SHOOT' || s.stage !== 'AIMING' || !s.aiming) return;
    const pt = toCanvasCoords(e);
    s.aimX = Math.max(GOAL_L - 12, Math.min(GOAL_R + 12, pt.x));
    s.aimY = Math.max(GOAL_T - 12, Math.min(GOAL_B - 6, pt.y));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    const end = toCanvasCoords(e);

    if (s.mode === 'USER_SHOOT') {
      if (s.stage === 'AIMING') {
        const finalPower = s.power < 0.28 ? 0.65 : s.power;
        fireUserShot(end.x, end.y, finalPower);
        return;
      }

      if (s.stage === 'READY' && s.pointerStart) {
        const dy = s.pointerStart.y - end.y;
        const dx = end.x - s.pointerStart.x;
        const dist = Math.hypot(dx, dy);
        // Classic Swipe-from-ball shot!
        if (dist >= 28 && dy > 16) {
          const targetX = W / 2 + dx * 1.45;
          const targetY = Math.max(GOAL_T + 14, Math.min(GOAL_B - 16, GOAL_B - dy * 0.85));
          const swipePower = Math.min(0.84, Math.max(0.45, dist / 210));
          fireUserShot(targetX, targetY, swipePower);
        }
        s.pointerStart = null;
      }
    }
  };

  const userGoals = hud.userHistory.filter((o) => o === 'GOAL').length;
  const oppGoals = hud.oppHistory.filter((o) => o === 'GOAL').length;
  const totalSlots = Math.max(PENALTY_ROUNDS, hud.userHistory.length, hud.oppHistory.length);

  return (
    <div className="space-y-2.5 select-none">
      {/* Broadcast World Cup Shootout Scoreboard */}
      <div className="bg-gradient-to-r from-slate-950 via-[#0d1f3c] to-slate-950 border border-amber-400/35 rounded-2xl px-3 py-2 shadow-lg space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          {/* User Team */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-black text-[10px]">YOU</span>
            <div className="flex items-center gap-1">
              {Array.from({ length: totalSlots }).map((_, idx) => {
                const outcome = hud.userHistory[idx];
                return (
                  <span
                    key={`u-${idx}`}
                    className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-black border ${
                      outcome === 'GOAL'
                        ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                        : outcome === 'SAVE' || outcome === 'MISS'
                        ? 'bg-rose-600 border-rose-300 text-white'
                        : 'bg-slate-800 border-slate-600 text-slate-500'
                    }`}
                  >
                    {outcome === 'GOAL' ? '✓' : outcome ? '✕' : ''}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Center Score */}
          <div className="px-2.5 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-black text-sm tabular-nums shrink-0 shadow">
            {userGoals} - {oppGoals}
          </div>

          {/* Rival Team */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1">
              {Array.from({ length: totalSlots }).map((_, idx) => {
                const outcome = hud.oppHistory[idx];
                return (
                  <span
                    key={`o-${idx}`}
                    className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-black border ${
                      outcome === 'GOAL'
                        ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                        : outcome === 'SAVE' || outcome === 'MISS'
                        ? 'bg-rose-600 border-rose-300 text-white'
                        : 'bg-slate-800 border-slate-600 text-slate-500'
                    }`}
                  >
                    {outcome === 'GOAL' ? '✓' : outcome ? '✕' : ''}
                  </span>
                );
              })}
            </div>
            <span
              className="px-2 py-0.5 rounded font-black text-[10px]"
              style={{ backgroundColor: rival.jersey, color: rival.short === 'GER' || rival.short === 'BRA' ? '#0F172A' : '#FFFFFF' }}
            >
              {rival.short}
            </span>
          </div>
        </div>

        {/* Turn Role Pill Strip */}
        <div className="flex items-center justify-between text-[11px] pt-0.5 border-t border-white/10">
          <span className={`font-black flex items-center gap-1 ${hud.mode === 'USER_SHOOT' ? 'text-emerald-300' : 'text-sky-300'}`}>
            {hud.mode === 'USER_SHOOT' ? <Target className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
            <span>{hud.banner}</span>
          </span>
          <span className="text-amber-300 font-bold tabular-nums">
            {hud.isSuddenDeath ? 'SUDDEN DEATH' : `রাউন্ড ${Math.min(PENALTY_ROUNDS, hud.round)}/${PENALTY_ROUNDS}`}
          </span>
        </div>
      </div>

      {/* Main Stadium Canvas */}
      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-700 shadow-2xl bg-slate-950">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="w-full h-auto block touch-none cursor-crosshair"
        />

        {result && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-5 text-center space-y-3 z-20">
            <div className={`text-xl font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN'
                ? `🏆 পেনাল্টি শুটআউট জয়! (+৳${payout})`
                : `🧤 ${rival.name} জিতেছে (${userGoals}-${oppGoals})`}
            </div>
            <p className="text-xs text-slate-300 font-bold">
              {result === 'WIN'
                ? `আপনি ${rival.name}-কে ${userGoals}-${oppGoals} গোলে পরাজিত করেছেন!`
                : 'আবার চেষ্টা করে বিশ্বচ্যাম্পিয়ন হোন!'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onPlayAgain}
                className="px-5 py-2.5 bg-[#36AB33] hover:bg-[#2b8f29] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>আবার খেলুন</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer whitespace-nowrap"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-[11px] font-bold text-amber-200/95">{hud.subBanner}</div>

      {/* 6 Goal Corner Quick-Control Buttons (Shoot OR Keeper Dive!) */}
      {!result && (
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: hud.mode === 'USER_SHOOT' ? '↖ টপ লেফট' : '↖ ডাইভ লেফট', x: GOAL_L + 36, y: GOAL_T + 28 },
            { label: hud.mode === 'USER_SHOOT' ? '⬆ টপ সেন্টার' : '⬆ সেন্টার ব্লক', x: W / 2, y: GOAL_T + 32 },
            { label: hud.mode === 'USER_SHOOT' ? '↗ টপ রাইট' : '↗ ডাইভ রাইট', x: GOAL_R - 36, y: GOAL_T + 28 },
            { label: hud.mode === 'USER_SHOOT' ? '↙ লো লেফট' : '↙ লো লেফট', x: GOAL_L + 38, y: GOAL_B - 28 },
            { label: hud.mode === 'USER_SHOOT' ? '⬇ লো সেন্টার' : '⬇ লো সেন্টার', x: W / 2, y: GOAL_B - 28 },
            { label: hud.mode === 'USER_SHOOT' ? '↘ লো রাইট' : '↘ লো রাইট', x: GOAL_R - 38, y: GOAL_B - 28 },
          ].map((zone) => (
            <button
              key={zone.label}
              type="button"
              disabled={!hud.canAct}
              onClick={() => {
                if (hud.mode === 'USER_SHOOT') {
                  fireUserShot(zone.x, zone.y, 0.66);
                } else {
                  diveUserKeeper(zone.x, zone.y);
                }
              }}
              className={`py-2 px-1.5 rounded-xl font-bold text-[11px] border transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                hud.mode === 'USER_SHOOT'
                  ? 'bg-emerald-950/75 hover:bg-emerald-900 border-emerald-500/35 text-emerald-100'
                  : 'bg-sky-950/75 hover:bg-sky-900 border-sky-400/40 text-sky-100'
              }`}
            >
              {zone.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
