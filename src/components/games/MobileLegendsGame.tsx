import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  LogOut,
  RefreshCw,
  Volume2,
  VolumeX,
  Swords,
  Shield,
  Zap,
  Sparkles,
  Flame,
  Heart,
  RotateCcw,
  ShoppingBag,
  Trophy,
  ArrowRight,
  Skull,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playExplosionSound,
  playLaserSound,
  getIsMuted,
  setMuted,
} from '../../utils/audio';
import { pickBangladeshiOpponents } from '../../utils/players';

interface MobileLegendsGameProps {
  gameTitle: string;
  playerName?: string;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

const WORLD_W = 1800;
const WORLD_H = 1080;

interface HeroEntity {
  id: string;
  name: string;
  team: 'BLUE' | 'RED';
  isPlayer: boolean;
  role: 'FIGHTER' | 'MARKSMAN' | 'MAGE' | 'TANK';
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  level: number;
  xp: number;
  dmg: number;
  speed: number;
  range: number;
  atkCd: number;
  s1Cd: number;
  s2Cd: number;
  s3Cd: number;
  respawnTimer: number;
  lane: 'TOP' | 'MID' | 'BOT';
  facing: number;
  turtleBuffTimer: number;
  recallTimer: number;
  stunTimer: number;
  color: string;
}

interface TurretEntity {
  id: string;
  team: 'BLUE' | 'RED';
  lane: 'TOP' | 'MID' | 'BOT' | 'BASE';
  isNexus: boolean;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  cd: number;
  targetId: string | null;
}

interface MinionEntity {
  id: number;
  team: 'BLUE' | 'RED';
  lane: 'TOP' | 'MID' | 'BOT';
  kind: 'MELEE' | 'RANGED';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cd: number;
  wpIdx: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  team: 'BLUE' | 'RED';
  ownerId: string;
  dmg: number;
  radius: number;
  color: string;
  life: number;
  pierce?: boolean;
  stun?: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  big?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  r: number;
  life: number;
}

interface RingWave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
}

const LANE_WAYPOINTS_BLUE: Record<'TOP' | 'MID' | 'BOT', [number, number][]> = {
  TOP: [
    [220, 860],
    [230, 420],
    [250, 170],
    [900, 160],
    [1560, 180],
  ],
  MID: [
    [240, 860],
    [560, 680],
    [900, 540],
    [1240, 400],
    [1560, 210],
  ],
  BOT: [
    [240, 880],
    [900, 910],
    [1540, 900],
    [1570, 540],
    [1570, 220],
  ],
};

function buildLevelState(
  lvl: 1 | 2,
  playerName: string,
  opponents: { name: string }[]
) {
  const isHard = lvl === 2;

  const turrets: TurretEntity[] = [
    // Blue Base & Outer/Inner Turrets
    { id: 'B_NEXUS', team: 'BLUE', lane: 'BASE', isNexus: true, x: 180, y: 900, r: 42, hp: isHard ? 2200 : 2500, maxHp: isHard ? 2200 : 2500, cd: 0, targetId: null },
    { id: 'B_MID_1', team: 'BLUE', lane: 'MID', isNexus: false, x: 640, y: 650, r: 26, hp: 1100, maxHp: 1100, cd: 0, targetId: null },
    { id: 'B_TOP_1', team: 'BLUE', lane: 'TOP', isNexus: false, x: 250, y: 420, r: 24, hp: 950, maxHp: 950, cd: 0, targetId: null },
    { id: 'B_BOT_1', team: 'BLUE', lane: 'BOT', isNexus: false, x: 780, y: 905, r: 24, hp: 950, maxHp: 950, cd: 0, targetId: null },
    // Red Base & Turrets
    { id: 'R_NEXUS', team: 'RED', lane: 'BASE', isNexus: true, x: 1620, y: 180, r: 42, hp: isHard ? 2600 : 1650, maxHp: isHard ? 2600 : 1650, cd: 0, targetId: null },
    { id: 'R_MID_1', team: 'RED', lane: 'MID', isNexus: false, x: 1160, y: 420, r: 26, hp: isHard ? 1350 : 820, maxHp: isHard ? 1350 : 820, cd: 0, targetId: null },
    ...(isHard
      ? [
          { id: 'R_MID_2', team: 'RED' as const, lane: 'MID' as const, isNexus: false, x: 1410, y: 295, r: 28, hp: 1500, maxHp: 1500, cd: 0, targetId: null },
          { id: 'R_TOP_1', team: 'RED' as const, lane: 'TOP' as const, isNexus: false, x: 1020, y: 170, r: 24, hp: 1200, maxHp: 1200, cd: 0, targetId: null },
          { id: 'R_BOT_1', team: 'RED' as const, lane: 'BOT' as const, isNexus: false, x: 1555, y: 610, r: 24, hp: 1200, maxHp: 1200, cd: 0, targetId: null },
        ]
      : [
          { id: 'R_TOP_1', team: 'RED' as const, lane: 'TOP' as const, isNexus: false, x: 960, y: 170, r: 24, hp: 750, maxHp: 750, cd: 0, targetId: null },
          { id: 'R_BOT_1', team: 'RED' as const, lane: 'BOT' as const, isNexus: false, x: 1555, y: 610, r: 24, hp: 750, maxHp: 750, cd: 0, targetId: null },
        ]),
  ];

  const heroes: HeroEntity[] = [
    // Player (Blue Captain)
    {
      id: 'PLAYER',
      name: playerName.split(' ')[0] || 'Hero',
      team: 'BLUE',
      isPlayer: true,
      role: 'FIGHTER',
      x: 280,
      y: 830,
      vx: 0,
      vy: 0,
      hp: 950,
      maxHp: 950,
      mana: 450,
      maxMana: 450,
      level: 1,
      xp: 0,
      dmg: 68,
      speed: 4.1,
      range: 145,
      atkCd: 0,
      s1Cd: 0,
      s2Cd: 0,
      s3Cd: 0,
      respawnTimer: 0,
      lane: 'MID',
      facing: -Math.PI / 5,
      turtleBuffTimer: 0,
      recallTimer: 0,
      stunTimer: 0,
      color: '#38BDF8',
    },
    // Blue Allies (Mid-bot & Top pushers)
    {
      id: 'ALLY_1',
      name: 'Layla',
      team: 'BLUE',
      isPlayer: false,
      role: 'MARKSMAN',
      x: 240,
      y: 740,
      vx: 0,
      vy: 0,
      hp: 760,
      maxHp: 760,
      mana: 300,
      maxMana: 300,
      level: 1,
      xp: 0,
      dmg: 44,
      speed: 3.1,
      range: 175,
      atkCd: 0,
      s1Cd: 0,
      s2Cd: 0,
      s3Cd: 0,
      respawnTimer: 0,
      lane: 'TOP',
      facing: -Math.PI / 2,
      turtleBuffTimer: 0,
      recallTimer: 0,
      stunTimer: 0,
      color: '#F472B6',
    },
    {
      id: 'ALLY_2',
      name: 'Tigreal',
      team: 'BLUE',
      isPlayer: false,
      role: 'TANK',
      x: 340,
      y: 880,
      vx: 0,
      vy: 0,
      hp: 1080,
      maxHp: 1080,
      mana: 300,
      maxMana: 300,
      level: 1,
      xp: 0,
      dmg: 38,
      speed: 2.9,
      range: 90,
      atkCd: 0,
      s1Cd: 0,
      s2Cd: 0,
      s3Cd: 0,
      respawnTimer: 0,
      lane: 'BOT',
      facing: 0,
      turtleBuffTimer: 0,
      recallTimer: 0,
      stunTimer: 0,
      color: '#60A5FA',
    },
    // Enemy Heroes
    {
      id: 'ENEMY_1',
      name: opponents[0]?.name.split(' ')[0] || 'Alucard',
      team: 'RED',
      isPlayer: false,
      role: 'FIGHTER',
      x: 1480,
      y: 260,
      vx: 0,
      vy: 0,
      hp: isHard ? 1120 : 760,
      maxHp: isHard ? 1120 : 760,
      mana: 400,
      maxMana: 400,
      level: 1,
      xp: 0,
      dmg: isHard ? 66 : 40,
      speed: isHard ? 3.55 : 2.95,
      range: 130,
      atkCd: 0,
      s1Cd: 0,
      s2Cd: 0,
      s3Cd: 0,
      respawnTimer: 0,
      lane: 'MID',
      facing: Math.PI * 0.8,
      turtleBuffTimer: 0,
      recallTimer: 0,
      stunTimer: 0,
      color: '#EF4444',
    },
    {
      id: 'ENEMY_2',
      name: opponents[1]?.name.split(' ')[0] || 'Eudora',
      team: 'RED',
      isPlayer: false,
      role: 'MAGE',
      x: 1380,
      y: 190,
      vx: 0,
      vy: 0,
      hp: isHard ? 960 : 680,
      maxHp: isHard ? 960 : 680,
      mana: 400,
      maxMana: 400,
      level: 1,
      xp: 0,
      dmg: isHard ? 62 : 38,
      speed: isHard ? 3.35 : 2.85,
      range: 185,
      atkCd: 0,
      s1Cd: 0,
      s2Cd: 0,
      s3Cd: 0,
      respawnTimer: 0,
      lane: 'TOP',
      facing: Math.PI,
      turtleBuffTimer: 0,
      recallTimer: 0,
      stunTimer: 0,
      color: '#A855F7',
    },
    ...(isHard
      ? [
          {
            id: 'ENEMY_3',
            name: opponents[2]?.name.split(' ')[0] || 'Zilong',
            team: 'RED' as const,
            isPlayer: false,
            role: 'MARKSMAN' as const,
            x: 1550,
            y: 350,
            vx: 0,
            vy: 0,
            hp: 1020,
            maxHp: 1020,
            mana: 400,
            maxMana: 400,
            level: 1,
            xp: 0,
            dmg: 60,
            speed: 3.45,
            range: 165,
            atkCd: 0,
            s1Cd: 0,
            s2Cd: 0,
            s3Cd: 0,
            respawnTimer: 0,
            lane: 'BOT' as const,
            facing: Math.PI / 2,
            turtleBuffTimer: 0,
            recallTimer: 0,
            stunTimer: 0,
            color: '#F97316',
          },
        ]
      : []),
  ];

  return {
    heroes,
    turrets,
    minions: [] as MinionEntity[],
    projectiles: [] as Projectile[],
    particles: [] as Particle[],
    ringWaves: [] as RingWave[],
    floatingTexts: [] as FloatingText[],
    turtle: {
      x: 720,
      y: 410,
      hp: isHard ? 1400 : 1050,
      maxHp: isHard ? 1400 : 1050,
      respawnTimer: 0,
      cd: 0,
    },
    gold: 450,
    itemTier: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    blueTeamKills: 0,
    redTeamKills: 0,
    regenCd: 0,
    retribCd: 0,
    recallCd: 0,
    tick: 0,
    nextMinionId: 1,
    finished: false,
    camX: 280,
    camY: 830,
  };
}

export const MobileLegendsGame: React.FC<MobileLegendsGameProps> = ({
  gameTitle,
  playerName = 'Hero',
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const totalPayout = Math.round(entryFee * multiplier);
  const halfPayout = Math.round(totalPayout / 2);
  const remainingPayout = totalPayout - halfPayout;

  const [currentLevel, setCurrentLevel] = useState<1 | 2>(1);
  const [phase, setPhase] = useState<'PLAYING' | 'LEVEL_1_WIN' | 'FINAL_VICTORY' | 'DEFEAT'>('PLAYING');
  const [muted, setMutedState] = useState<boolean>(() => getIsMuted());

  const opponents = useMemo(() => pickBangladeshiOpponents(3), [roundNumber]);
  const stateRef = useRef(buildLevelState(1, playerName, opponents));
  const stage1PaidRef = useRef(false);
  const stage2PaidRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const stickRef = useRef<{ active: boolean; dx: number; dy: number }>({ active: false, dx: 0, dy: 0 });
  const [stickThumb, setStickThumb] = useState({ x: 0, y: 0 });

  const [hud, setHud] = useState({
    hp: 950,
    maxHp: 950,
    mana: 450,
    maxMana: 450,
    level: 1,
    gold: 450,
    itemTier: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    blueScore: 0,
    redScore: 0,
    timeSec: 0,
    s1Cd: 0,
    s2Cd: 0,
    s3Cd: 0,
    regenCd: 0,
    retribCd: 0,
    recallCd: 0,
    respawn: 0,
    redNexusPct: 100,
    blueNexusPct: 100,
    turtleAlive: true,
    turtleBuff: false,
  });

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) playClickSound();
  };

  // Start Level 2 (Hard)
  const startLevel2 = () => {
    playClickSound();
    stateRef.current = buildLevelState(2, playerName, opponents);
    setCurrentLevel(2);
    setPhase('PLAYING');
  };

  // Upgrade weapon/armor via Quick Gold Shop (top-right like real MLBB)
  const handleQuickBuy = () => {
    const st = stateRef.current;
    if (st.finished || st.gold < 350) {
      playErrorSound();
      return;
    }
    const player = st.heroes[0];
    st.gold -= 350;
    st.itemTier += 1;
    player.dmg += 18;
    player.maxHp += 180;
    player.hp = Math.min(player.maxHp, player.hp + 180);
    st.floatingTexts.push({
      x: player.x,
      y: player.y - 36,
      vy: -0.9,
      text: `+18 ATK · +180 HP`,
      color: '#FDE047',
      life: 55,
      big: true,
    });
    st.ringWaves.push({ x: player.x, y: player.y, r: 10, maxR: 65, color: '#FACC15', life: 1 });
    playSuccessSound();
  };

  // Combat Actions
  const findNearestTarget = (x: number, y: number, maxRange: number, team: 'BLUE' | 'RED') => {
    const st = stateRef.current;
    const enemyTeam = team === 'BLUE' ? 'RED' : 'BLUE';
    let bestObj: { kind: 'HERO' | 'TURRET' | 'MINION' | 'TURTLE'; ref: any; x: number; y: number; dist: number } | null = null;

    for (const h of st.heroes) {
      if (h.team === enemyTeam && h.hp > 0 && h.respawnTimer <= 0) {
        const d = Math.hypot(h.x - x, h.y - y);
        if (d <= maxRange && (!bestObj || d < bestObj.dist)) {
          bestObj = { kind: 'HERO', ref: h, x: h.x, y: h.y, dist: d };
        }
      }
    }
    if (!bestObj) {
      for (const m of st.minions) {
        if (m.team === enemyTeam && m.hp > 0) {
          const d = Math.hypot(m.x - x, m.y - y);
          if (d <= maxRange && (!bestObj || d < bestObj.dist)) {
            bestObj = { kind: 'MINION', ref: m, x: m.x, y: m.y, dist: d };
          }
        }
      }
    }
    if (!bestObj && st.turtle.hp > 0) {
      const d = Math.hypot(st.turtle.x - x, st.turtle.y - y);
      if (d <= maxRange) {
        bestObj = { kind: 'TURTLE', ref: st.turtle, x: st.turtle.x, y: st.turtle.y, dist: d };
      }
    }
    if (!bestObj) {
      for (const t of st.turrets) {
        if (t.team === enemyTeam && t.hp > 0) {
          const d = Math.hypot(t.x - x, t.y - y);
          if (d <= maxRange + t.r && (!bestObj || d < bestObj.dist)) {
            bestObj = { kind: 'TURRET', ref: t, x: t.x, y: t.y, dist: d };
          }
        }
      }
    }
    return bestObj;
  };

  const castBasicAttack = () => {
    const st = stateRef.current;
    const p = st.heroes[0];
    if (st.finished || p.hp <= 0 || p.respawnTimer > 0 || p.atkCd > 0) return;

    const tgt = findNearestTarget(p.x, p.y, p.range + 90, 'BLUE');
    const ang = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : p.facing;
    p.facing = ang;
    p.atkCd = 16;
    p.recallTimer = 0;

    const dmgBoost = p.turtleBuffTimer > 0 ? 1.3 : 1;
    st.projectiles.push({
      x: p.x + Math.cos(ang) * 20,
      y: p.y + Math.sin(ang) * 20,
      vx: Math.cos(ang) * 11,
      vy: Math.sin(ang) * 11,
      team: 'BLUE',
      ownerId: 'PLAYER',
      dmg: Math.round(p.dmg * dmgBoost),
      radius: 7,
      color: '#38BDF8',
      life: 24,
    });
    playLaserSound();
  };

  const castSkill1 = () => {
    // Skill 1: Phantom Dash Slash
    const st = stateRef.current;
    const p = st.heroes[0];
    if (st.finished || p.hp <= 0 || p.respawnTimer > 0 || p.s1Cd > 0 || p.mana < 35) return;
    p.mana -= 35;
    p.s1Cd = 190; // ~3.2s
    p.recallTimer = 0;

    const tgt = findNearestTarget(p.x, p.y, 260, 'BLUE');
    const ang = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : p.facing;
    p.facing = ang;
    p.x = Math.max(55, Math.min(WORLD_W - 55, p.x + Math.cos(ang) * 115));
    p.y = Math.max(55, Math.min(WORLD_H - 55, p.y + Math.sin(ang) * 115));

    st.ringWaves.push({ x: p.x, y: p.y, r: 12, maxR: 85, color: '#38BDF8', life: 1 });
    for (let i = -1; i <= 1; i++) {
      const a = ang + i * 0.25;
      st.projectiles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * 10,
        vy: Math.sin(a) * 10,
        team: 'BLUE',
        ownerId: 'PLAYER',
        dmg: Math.round(p.dmg * 1.45),
        radius: 9,
        color: '#60A5FA',
        life: 24,
        pierce: true,
      });
    }
    playLaserSound();
  };

  const castSkill2 = () => {
    // Skill 2: Crescent Blade Vortex (360 AoE + short stun)
    const st = stateRef.current;
    const p = st.heroes[0];
    if (st.finished || p.hp <= 0 || p.respawnTimer > 0 || p.s2Cd > 0 || p.mana < 55) return;
    p.mana -= 55;
    p.s2Cd = 300; // ~5s
    p.recallTimer = 0;

    st.ringWaves.push({ x: p.x, y: p.y, r: 16, maxR: 155, color: '#FACC15', life: 1 });
    const aoeDmg = Math.round(p.dmg * 1.8 + 40);

    for (const e of st.heroes) {
      if (e.team === 'RED' && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 155) {
        e.hp -= aoeDmg;
        e.stunTimer = 45;
        st.floatingTexts.push({ x: e.x, y: e.y - 25, vy: -1, text: `-${aoeDmg} STUN!`, color: '#FDE047', life: 40 });
      }
    }
    for (const m of st.minions) {
      if (m.team === 'RED' && m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) <= 155) m.hp -= aoeDmg;
    }
    if (st.turtle.hp > 0 && Math.hypot(st.turtle.x - p.x, st.turtle.y - p.y) <= 165) st.turtle.hp -= aoeDmg;
    for (const t of st.turrets) {
      if (t.team === 'RED' && t.hp > 0 && Math.hypot(t.x - p.x, t.y - p.y) <= 155 + t.r) t.hp -= Math.round(aoeDmg * 0.6);
    }
    playExplosionSound();
  };

  const castUltimate = () => {
    // Skill 3 Ultimate: Sky Sword Judgment
    const st = stateRef.current;
    const p = st.heroes[0];
    if (st.finished || p.hp <= 0 || p.respawnTimer > 0 || p.s3Cd > 0 || p.mana < 90) return;
    p.mana -= 90;
    p.s3Cd = 620; // ~10s
    p.recallTimer = 0;

    const tgt = findNearestTarget(p.x, p.y, 290, 'BLUE');
    const bx = tgt ? tgt.x : p.x + Math.cos(p.facing) * 140;
    const by = tgt ? tgt.y : p.y + Math.sin(p.facing) * 140;

    st.ringWaves.push({ x: bx, y: by, r: 20, maxR: 185, color: '#F59E0B', life: 1 });
    st.ringWaves.push({ x: bx, y: by, r: 10, maxR: 130, color: '#38BDF8', life: 1 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      st.particles.push({ x: bx, y: by, vx: Math.cos(a) * 5.2, vy: Math.sin(a) * 5.2, color: '#FACC15', r: 5, life: 1 });
    }

    const ultDmg = Math.round(p.dmg * 2.8 + 110);
    for (const e of st.heroes) {
      if (e.team === 'RED' && e.hp > 0 && Math.hypot(e.x - bx, e.y - by) <= 175) {
        e.hp -= ultDmg;
        e.stunTimer = 60;
        st.floatingTexts.push({ x: e.x, y: e.y - 32, vy: -1.1, text: `-${ultDmg} ULT!`, color: '#F97316', life: 50, big: true });
      }
    }
    for (const m of st.minions) {
      if (m.team === 'RED' && m.hp > 0 && Math.hypot(m.x - bx, m.y - by) <= 175) m.hp -= ultDmg;
    }
    if (st.turtle.hp > 0 && Math.hypot(st.turtle.x - bx, st.turtle.y - by) <= 180) st.turtle.hp -= ultDmg;
    for (const t of st.turrets) {
      if (t.team === 'RED' && t.hp > 0 && Math.hypot(t.x - bx, t.y - by) <= 175 + t.r) t.hp -= Math.round(ultDmg * 0.75);
    }
    playSuccessSound();
  };

  const castRegen = () => {
    const st = stateRef.current;
    const p = st.heroes[0];
    if (st.finished || p.hp <= 0 || st.regenCd > 0) return;
    st.regenCd = 480;
    const healAmt = Math.round(p.maxHp * 0.34);
    p.hp = Math.min(p.maxHp, p.hp + healAmt);
    p.mana = Math.min(p.maxMana, p.mana + 180);
    st.ringWaves.push({ x: p.x, y: p.y, r: 10, maxR: 60, color: '#22C55E', life: 1 });
    st.floatingTexts.push({ x: p.x, y: p.y - 30, vy: -0.8, text: `+${healAmt} HP`, color: '#4ADE80', life: 45 });
    playSuccessSound();
  };

  const castRetribution = () => {
    const st = stateRef.current;
    const p = st.heroes[0];
    if (st.finished || p.hp <= 0 || st.retribCd > 0) return;
    const tgt = findNearestTarget(p.x, p.y, 260, 'BLUE');
    if (!tgt) {
      playErrorSound();
      return;
    }
    st.retribCd = 540;
    const smiteDmg = tgt.kind === 'HERO' ? 165 : 420;
    tgt.ref.hp -= smiteDmg;
    st.ringWaves.push({ x: tgt.x, y: tgt.y, r: 10, maxR: 80, color: '#38BDF8', life: 1 });
    st.floatingTexts.push({ x: tgt.x, y: tgt.y - 26, vy: -1, text: `-${smiteDmg} SMITE!`, color: '#38BDF8', life: 45, big: true });
    playExplosionSound();
  };

  const castRecall = () => {
    const st = stateRef.current;
    const p = st.heroes[0];
    if (st.finished || p.hp <= 0 || st.recallCd > 0) return;
    st.recallCd = 360;
    p.recallTimer = 90; // 1.5s channel back to Fountain Base
    playClickSound();
  };

  // Keyboard shortcuts
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      keysRef.current.add(key);
      if (key === ' ') {
        e.preventDefault();
        castBasicAttack();
      } else if (key === 'q' || key === '1') castSkill1();
      else if (key === 'w' || key === '2') castSkill2();
      else if (key === 'e' || key === '3') castUltimate();
      else if (key === 'r') castRetribution();
      else if (key === 'h') castRegen();
      else if (key === 'b') castRecall();
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // ResizeObserver so main canvas scales sharply on any viewport
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(240, Math.floor(rect.height * dpr));
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // Main MOBA Simulation & Rendering Loop
  useEffect(() => {
    let rafId = 0;

    const awardPlayerXpGold = (xp: number, gold: number, x: number, y: number, label?: string) => {
      const st = stateRef.current;
      const p = st.heroes[0];
      st.gold += gold;
      p.xp += xp;
      while (p.xp >= p.level * 120 && p.level < 15) {
        p.xp -= p.level * 120;
        p.level += 1;
        p.maxHp += 120;
        p.hp = Math.min(p.maxHp, p.hp + 120);
        p.dmg += 10;
        st.ringWaves.push({ x: p.x, y: p.y, r: 10, maxR: 75, color: '#FACC15', life: 1 });
        st.floatingTexts.push({ x: p.x, y: p.y - 40, vy: -0.9, text: `LEVEL UP! Lv.${p.level}`, color: '#FDE047', life: 60, big: true });
      }
      if (label || gold > 0) {
        st.floatingTexts.push({ x, y: y - 18, vy: -0.8, text: label || `+${gold}G`, color: '#FACC15', life: 42 });
      }
    };

    const tickLoop = () => {
      const st = stateRef.current;
      const isHard = currentLevel === 2;
      const p = st.heroes[0];

      if (!st.finished && phase === 'PLAYING') {
        st.tick += 1;

        // Global cooldowns & buffs
        if (st.regenCd > 0) st.regenCd--;
        if (st.retribCd > 0) st.retribCd--;
        if (st.recallCd > 0) st.recallCd--;

        // Fountain Base Regeneration for all heroes
        for (const h of st.heroes) {
          if (h.respawnTimer > 0) {
            h.respawnTimer -= 1;
            if (h.respawnTimer <= 0) {
              h.hp = h.maxHp;
              h.mana = h.maxMana;
              h.x = h.team === 'BLUE' ? 180 : 1620;
              h.y = h.team === 'BLUE' ? 900 : 180;
              h.stunTimer = 0;
            }
            continue;
          }

          if (h.atkCd > 0) h.atkCd--;
          if (h.s1Cd > 0) h.s1Cd--;
          if (h.s2Cd > 0) h.s2Cd--;
          if (h.s3Cd > 0) h.s3Cd--;
          if (h.stunTimer > 0) h.stunTimer--;
          if (h.turtleBuffTimer > 0) h.turtleBuffTimer--;
          h.mana = Math.min(h.maxMana, h.mana + 0.35);

          const baseX = h.team === 'BLUE' ? 160 : 1640;
          const baseY = h.team === 'BLUE' ? 920 : 160;
          if (Math.hypot(h.x - baseX, h.y - baseY) < 125) {
            h.hp = Math.min(h.maxHp, h.hp + 4.5);
            h.mana = Math.min(h.maxMana, h.mana + 5.0);
          }

          // Check hero death
          if (h.hp <= 0) {
            h.hp = 0;
            h.respawnTimer = h.isPlayer ? 210 : isHard ? 240 : 320;
            if (h.team === 'RED') {
              st.blueTeamKills += 1;
              if (Math.hypot(h.x - p.x, h.y - p.y) < 420) {
                st.kills += 1;
                awardPlayerXpGold(135, 220, h.x, h.y, 'HERO SLAIN! +220G');
                playSuccessSound();
              }
            } else {
              st.redTeamKills += 1;
              if (h.isPlayer) {
                st.deaths += 1;
                playErrorSound();
              }
            }
            for (let i = 0; i < 12; i++) {
              const a = Math.random() * Math.PI * 2;
              st.particles.push({ x: h.x, y: h.y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, color: h.team === 'RED' ? '#EF4444' : '#38BDF8', r: 4, life: 1 });
            }
          }
        }

        // Player Movement & Recall
        if (p.hp > 0 && p.respawnTimer <= 0 && p.stunTimer <= 0) {
          const k = keysRef.current;
          let mx = stickRef.current.dx;
          let my = stickRef.current.dy;
          if (k.has('a') || k.has('arrowleft')) mx -= 1;
          if (k.has('d') || k.has('arrowright')) mx += 1;
          if (k.has('w') || k.has('arrowup')) my -= 1;
          if (k.has('s') || k.has('arrowdown')) my += 1;

          const mag = Math.hypot(mx, my);
          if (mag > 0.08) {
            const nx = mx / Math.max(1, mag);
            const ny = my / Math.max(1, mag);
            p.x = Math.max(55, Math.min(WORLD_W - 55, p.x + nx * p.speed));
            p.y = Math.max(55, Math.min(WORLD_H - 55, p.y + ny * p.speed));
            p.facing = Math.atan2(ny, nx);
            p.recallTimer = 0;
          } else if (p.recallTimer > 0) {
            p.recallTimer -= 1;
            if (p.recallTimer === 0) {
              p.x = 175;
              p.y = 905;
              p.hp = Math.min(p.maxHp, p.hp + 260);
              p.mana = p.maxMana;
              st.ringWaves.push({ x: p.x, y: p.y, r: 10, maxR: 75, color: '#38BDF8', life: 1 });
              playSuccessSound();
            }
          }
        }

        // Spawn Minion Waves across 3 lanes every ~7.5s
        if (st.tick === 35 || st.tick % 450 === 0) {
          for (const lane of ['TOP', 'MID', 'BOT'] as const) {
            for (let i = 0; i < 2; i++) {
              st.minions.push({
                id: st.nextMinionId++,
                team: 'BLUE',
                lane,
                kind: i === 0 ? 'MELEE' : 'RANGED',
                x: 220 + i * 24,
                y: 860 - i * 18,
                hp: 180,
                maxHp: 180,
                cd: 0,
                wpIdx: 1,
              });
              st.minions.push({
                id: st.nextMinionId++,
                team: 'RED',
                lane,
                kind: i === 0 ? 'MELEE' : 'RANGED',
                x: 1560 - i * 24,
                y: 200 + i * 18,
                hp: isHard ? 215 : 165,
                maxHp: isHard ? 215 : 165,
                cd: 0,
                wpIdx: LANE_WAYPOINTS_BLUE[lane].length - 2,
              });
            }
          }
        }

        // Minion AI
        for (const m of st.minions) {
          if (m.hp <= 0) continue;
          if (m.cd > 0) m.cd--;

          const enemyTeam = m.team === 'BLUE' ? 'RED' : 'BLUE';
          const range = m.kind === 'RANGED' ? 125 : 42;
          let target: { x: number; y: number; hp: number } | null = null;

          // Priority: enemy minions -> enemy turrets -> enemy heroes
          for (const em of st.minions) {
            if (em.team === enemyTeam && em.hp > 0 && Math.hypot(em.x - m.x, em.y - m.y) < 160) {
              target = em;
              break;
            }
          }
          if (!target) {
            for (const t of st.turrets) {
              if (t.team === enemyTeam && t.hp > 0 && Math.hypot(t.x - m.x, t.y - m.y) < 170) {
                target = t;
                break;
              }
            }
          }
          if (!target) {
            for (const h of st.heroes) {
              if (h.team === enemyTeam && h.hp > 0 && h.respawnTimer <= 0 && Math.hypot(h.x - m.x, h.y - m.y) < 135) {
                target = h;
                break;
              }
            }
          }

          if (target) {
            const d = Math.hypot(target.x - m.x, target.y - m.y);
            if (d > range) {
              const a = Math.atan2(target.y - m.y, target.x - m.x);
              m.x += Math.cos(a) * 1.95;
              m.y += Math.sin(a) * 1.95;
            } else if (m.cd <= 0) {
              m.cd = 42;
              const prevHp = target.hp;
              target.hp -= 16;
              if (prevHp > 0 && target.hp <= 0 && (target as any).team === 'RED' && Math.hypot(m.x - p.x, m.y - p.y) < 350) {
                awardPlayerXpGold(25, 25, target.x, target.y);
              }
              if (m.kind === 'RANGED') {
                const a = Math.atan2(target.y - m.y, target.x - m.x);
                st.projectiles.push({
                  x: m.x,
                  y: m.y,
                  vx: Math.cos(a) * 7,
                  vy: Math.sin(a) * 7,
                  team: m.team,
                  ownerId: 'MINION',
                  dmg: 8,
                  radius: 3.5,
                  color: m.team === 'BLUE' ? '#7DD3FC' : '#FDA4AF',
                  life: 16,
                });
              }
            }
          } else {
            const wps = LANE_WAYPOINTS_BLUE[m.lane];
            const wp = wps[Math.max(0, Math.min(wps.length - 1, m.wpIdx))];
            const d = Math.hypot(wp[0] - m.x, wp[1] - m.y);
            if (d < 28) {
              if (m.team === 'BLUE' && m.wpIdx < wps.length - 1) m.wpIdx++;
              if (m.team === 'RED' && m.wpIdx > 0) m.wpIdx--;
            } else {
              const a = Math.atan2(wp[1] - m.y, wp[0] - m.x);
              m.x += Math.cos(a) * 1.85;
              m.y += Math.sin(a) * 1.85;
            }
          }
        }
        st.minions = st.minions.filter((m) => m.hp > 0);

        // AI Heroes Logic (Allies + Enemies)
        for (const h of st.heroes) {
          if (h.isPlayer || h.hp <= 0 || h.respawnTimer > 0 || h.stunTimer > 0) continue;

          // Retreat to base if low HP
          if (h.hp < h.maxHp * 0.28) {
            const bx = h.team === 'BLUE' ? 180 : 1620;
            const by = h.team === 'BLUE' ? 900 : 180;
            const a = Math.atan2(by - h.y, bx - h.x);
            h.x += Math.cos(a) * h.speed;
            h.y += Math.sin(a) * h.speed;
            h.facing = a;
            continue;
          }

          const enemyTeam = h.team === 'BLUE' ? 'RED' : 'BLUE';
          let tgt: { x: number; y: number; dist: number; isHero: boolean; obj: any } | null = null;

          // Check nearby enemy heroes
          for (const eh of st.heroes) {
            if (eh.team === enemyTeam && eh.hp > 0 && eh.respawnTimer <= 0) {
              const d = Math.hypot(eh.x - h.x, eh.y - h.y);
              if (d < (isHard && h.team === 'RED' ? 310 : 250) && (!tgt || d < tgt.dist)) {
                tgt = { x: eh.x, y: eh.y, dist: d, isHero: true, obj: eh };
              }
            }
          }
          // Else nearby enemy minions
          if (!tgt) {
            for (const em of st.minions) {
              if (em.team === enemyTeam && em.hp > 0) {
                const d = Math.hypot(em.x - h.x, em.y - h.y);
                if (d < 240 && (!tgt || d < tgt.dist)) {
                  tgt = { x: em.x, y: em.y, dist: d, isHero: false, obj: em };
                }
              }
            }
          }
          // Else enemy turrets within lane push
          if (!tgt) {
            for (const t of st.turrets) {
              if (t.team === enemyTeam && t.hp > 0) {
                const d = Math.hypot(t.x - h.x, t.y - h.y);
                if (d < 260 && (!tgt || d < tgt.dist)) {
                  tgt = { x: t.x, y: t.y, dist: d, isHero: false, obj: t };
                }
              }
            }
          }

          if (tgt) {
            const a = Math.atan2(tgt.y - h.y, tgt.x - h.x);
            h.facing = a;
            if (tgt.dist > h.range * 0.88) {
              h.x += Math.cos(a) * h.speed;
              h.y += Math.sin(a) * h.speed;
            } else if (h.atkCd <= 0) {
              h.atkCd = isHard && h.team === 'RED' ? 34 : 46;
              st.projectiles.push({
                x: h.x + Math.cos(a) * 16,
                y: h.y + Math.sin(a) * 16,
                vx: Math.cos(a) * 8.5,
                vy: Math.sin(a) * 8.5,
                team: h.team,
                ownerId: h.id,
                dmg: h.dmg,
                radius: 6,
                color: h.team === 'BLUE' ? '#60A5FA' : '#FB7185',
                life: 24,
              });
            }
          } else {
            // Advance along assigned lane toward enemy nexus
            const wps = LANE_WAYPOINTS_BLUE[h.lane];
            const goalWp = h.team === 'BLUE' ? wps[wps.length - 1] : wps[0];
            // Pick midpoint along lane that hasn't passed yet
            let targetPoint = goalWp;
            if (h.team === 'BLUE') {
              for (const wp of wps) {
                if (wp[0] > h.x + 40 || wp[1] < h.y - 40) {
                  targetPoint = wp;
                  break;
                }
              }
            } else {
              for (let i = wps.length - 1; i >= 0; i--) {
                const wp = wps[i];
                if (wp[0] < h.x - 40 || wp[1] > h.y + 40) {
                  targetPoint = wp;
                  break;
                }
              }
            }
            const a = Math.atan2(targetPoint[1] - h.y, targetPoint[0] - h.x);
            h.facing = a;
            h.x += Math.cos(a) * h.speed * 0.85;
            h.y += Math.sin(a) * h.speed * 0.85;
          }
        }

        // Giant Crystal Turtle Boss Logic
        if (st.turtle.hp <= 0) {
          if (st.turtle.respawnTimer <= 0) {
            st.turtle.respawnTimer = 950;
            // Buff blue team
            for (const h of st.heroes) {
              if (h.team === 'BLUE' && h.hp > 0) {
                h.turtleBuffTimer = 700;
                h.hp = Math.min(h.maxHp, h.hp + 250);
              }
            }
            awardPlayerXpGold(200, 280, st.turtle.x, st.turtle.y, 'TURTLE SLAIN! +280G +BUFF');
            st.ringWaves.push({ x: st.turtle.x, y: st.turtle.y, r: 20, maxR: 150, color: '#38BDF8', life: 1 });
            playSuccessSound();
          } else if (--st.turtle.respawnTimer <= 0) {
            st.turtle.hp = st.turtle.maxHp;
          }
        } else {
          if (st.turtle.cd > 0) st.turtle.cd--;
          if (st.turtle.hp < st.turtle.maxHp && st.turtle.cd <= 0) {
            const nearHero = st.heroes.find((h) => h.hp > 0 && Math.hypot(h.x - st.turtle.x, h.y - st.turtle.y) < 130);
            if (nearHero) {
              nearHero.hp -= isHard ? 26 : 16;
              st.turtle.cd = 45;
              st.ringWaves.push({ x: st.turtle.x, y: st.turtle.y, r: 20, maxR: 110, color: '#38BDF8', life: 1 });
            }
          }
        }

        // Turret Laser Defense (targets minions first, then heroes!)
        for (const t of st.turrets) {
          if (t.hp <= 0) continue;
          if (t.cd > 0) t.cd--;
          const enemyTeam = t.team === 'BLUE' ? 'RED' : 'BLUE';
          const range = 215;

          const minionT = st.minions.find((m) => m.team === enemyTeam && m.hp > 0 && Math.hypot(m.x - t.x, m.y - t.y) <= range);
          const heroT = !minionT
            ? st.heroes.find((h) => h.team === enemyTeam && h.hp > 0 && h.respawnTimer <= 0 && Math.hypot(h.x - t.x, h.y - t.y) <= range)
            : null;
          const activeTarget = minionT || heroT;
          t.targetId = activeTarget ? (heroT ? heroT.id : `M_${minionT!.id}`) : null;

          if (activeTarget && t.cd <= 0) {
            t.cd = t.team === 'RED' && isHard ? 44 : 56;
            const a = Math.atan2(activeTarget.y - t.y, activeTarget.x - t.x);
            st.projectiles.push({
              x: t.x,
              y: t.y - 12,
              vx: Math.cos(a) * 9.5,
              vy: Math.sin(a) * 9.5,
              team: t.team,
              ownerId: t.id,
              dmg: t.team === 'RED' && isHard ? 88 : 58,
              radius: 7,
              color: t.team === 'BLUE' ? '#38BDF8' : '#FB7185',
              life: 32,
            });
          }
        }

        // Projectile Collisions
        const nextProjectiles: Projectile[] = [];
        for (const pr of st.projectiles) {
          pr.x += pr.vx;
          pr.y += pr.vy;
          pr.life -= 1;
          if (pr.life <= 0) continue;

          const enemyTeam = pr.team === 'BLUE' ? 'RED' : 'BLUE';
          let hit = false;

          for (const h of st.heroes) {
            if (h.team === enemyTeam && h.hp > 0 && h.respawnTimer <= 0 && Math.hypot(h.x - pr.x, h.y - pr.y) < 22) {
              h.hp -= pr.dmg;
              if (pr.stun) h.stunTimer = Math.max(h.stunTimer, pr.stun);
              st.floatingTexts.push({ x: h.x, y: h.y - 22, vy: -0.9, text: `-${pr.dmg}`, color: pr.team === 'BLUE' ? '#38BDF8' : '#EF4444', life: 28 });
              hit = !pr.pierce;
              break;
            }
          }
          if (!hit) {
            for (const m of st.minions) {
              if (m.team === enemyTeam && m.hp > 0 && Math.hypot(m.x - pr.x, m.y - pr.y) < 16) {
                const prev = m.hp;
                m.hp -= pr.dmg;
                if (prev > 0 && m.hp <= 0 && pr.ownerId === 'PLAYER') {
                  awardPlayerXpGold(40, 48, m.x, m.y);
                }
                hit = !pr.pierce;
                break;
              }
            }
          }
          if (!hit && pr.team === 'BLUE' && st.turtle.hp > 0 && Math.hypot(st.turtle.x - pr.x, st.turtle.y - pr.y) < 42) {
            st.turtle.hp -= pr.dmg;
            st.floatingTexts.push({ x: st.turtle.x, y: st.turtle.y - 34, vy: -0.8, text: `-${pr.dmg}`, color: '#7DD3FC', life: 26 });
            hit = !pr.pierce;
          }
          if (!hit) {
            for (const t of st.turrets) {
              if (t.team === enemyTeam && t.hp > 0 && Math.hypot(t.x - pr.x, t.y - pr.y) < t.r + 6) {
                const prev = t.hp;
                t.hp -= pr.dmg;
                if (prev > 0 && t.hp <= 0 && !t.isNexus && pr.team === 'BLUE') {
                  awardPlayerXpGold(140, 300, t.x, t.y, 'TURRET DESTROYED! +300G');
                  playExplosionSound();
                }
                hit = !pr.pierce;
                break;
              }
            }
          }

          if (!hit) nextProjectiles.push(pr);
        }
        st.projectiles = nextProjectiles;

        for (const pt of st.particles) {
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.life -= 0.04;
        }
        st.particles = st.particles.filter((pt) => pt.life > 0);
        for (const rw of st.ringWaves) {
          rw.r += (rw.maxR - rw.r) * 0.16;
          rw.life -= 0.05;
        }
        st.ringWaves = st.ringWaves.filter((rw) => rw.life > 0);
        for (const ft of st.floatingTexts) {
          ft.y += ft.vy;
          ft.life -= 1;
        }
        st.floatingTexts = st.floatingTexts.filter((ft) => ft.life > 0);

        // Smooth camera tracking
        st.camX += (p.x - st.camX) * 0.12;
        st.camY += (p.y - st.camY) * 0.12;

        // Check Level Victory / Defeat
        const redNexus = st.turrets.find((t) => t.id === 'R_NEXUS')!;
        const blueNexus = st.turrets.find((t) => t.id === 'B_NEXUS')!;

        if (redNexus.hp <= 0) {
          st.finished = true;
          playSuccessSound();
          try {
            confetti({ particleCount: 120, spread: 85, origin: { y: 0.62 } });
          } catch {}
          if (currentLevel === 1) {
            if (!stage1PaidRef.current) {
              stage1PaidRef.current = true;
              onWin(halfPayout);
            }
            setPhase('LEVEL_1_WIN');
          } else {
            if (!stage2PaidRef.current) {
              stage2PaidRef.current = true;
              onWin(remainingPayout);
            }
            setPhase('FINAL_VICTORY');
          }
        } else if (blueNexus.hp <= 0) {
          st.finished = true;
          playErrorSound();
          onLoss();
          setPhase('DEFEAT');
        }

        if (st.tick % 4 === 0) {
          setHud({
            hp: Math.max(0, Math.round(p.hp)),
            maxHp: p.maxHp,
            mana: Math.round(p.mana),
            maxMana: p.maxMana,
            level: p.level,
            gold: st.gold,
            itemTier: st.itemTier,
            kills: st.kills,
            deaths: st.deaths,
            assists: st.assists,
            blueScore: st.blueTeamKills,
            redScore: st.redTeamKills,
            timeSec: Math.floor(st.tick / 60),
            s1Cd: Math.ceil(p.s1Cd / 60),
            s2Cd: Math.ceil(p.s2Cd / 60),
            s3Cd: Math.ceil(p.s3Cd / 60),
            regenCd: Math.ceil(st.regenCd / 60),
            retribCd: Math.ceil(st.retribCd / 60),
            recallCd: Math.ceil(st.recallCd / 60),
            respawn: Math.ceil(p.respawnTimer / 60),
            redNexusPct: Math.max(0, Math.round((redNexus.hp / redNexus.maxHp) * 100)),
            blueNexusPct: Math.max(0, Math.round((blueNexus.hp / blueNexus.maxHp) * 100)),
            turtleAlive: st.turtle.hp > 0,
            turtleBuff: p.turtleBuffTimer > 0,
          });
        }
      }

      // ================= RENDER LAND OF DAWN CANVAS =================
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const cw = canvas.width;
          const ch = canvas.height;
          ctx.clearRect(0, 0, cw, ch);

          // Adaptive zoom so arena looks expansive & crisp on mobile or desktop
          const zoom = Math.max(0.75, Math.min(1.25, cw / 920));
          const viewW = cw / zoom;
          const viewH = ch / zoom;
          const camLeft = Math.max(0, Math.min(WORLD_W - viewW, st.camX - viewW / 2));
          const camTop = Math.max(0, Math.min(WORLD_H - viewH, st.camY - viewH / 2));

          ctx.save();
          ctx.scale(zoom, zoom);
          ctx.translate(-camLeft, -camTop);

          // Deep lush Land of Dawn emerald grass base
          ctx.fillStyle = '#1c3d2d';
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);

          // Jungle darker moss groves
          ctx.fillStyle = '#143023';
          ctx.beginPath();
          ctx.ellipse(540, 390, 220, 150, 0, 0, Math.PI * 2);
          ctx.ellipse(1260, 690, 220, 150, 0, 0, Math.PI * 2);
          ctx.fill();

          // Diagonal Shimmering Cyan River (exact visual motif of Image #7)
          ctx.save();
          ctx.strokeStyle = '#135e78';
          ctx.lineWidth = 105;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(150, 110);
          ctx.lineTo(1650, 970);
          ctx.stroke();

          ctx.strokeStyle = '#228eb0';
          ctx.lineWidth = 68;
          ctx.beginPath();
          ctx.moveTo(150, 110);
          ctx.lineTo(1650, 970);
          ctx.stroke();
          ctx.restore();

          // Stone Lanes (Top, Mid, Bot) matching Image #4 & #7
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const lane of ['TOP', 'MID', 'BOT'] as const) {
            const pts = LANE_WAYPOINTS_BLUE[lane];
            ctx.strokeStyle = '#5c6654';
            ctx.lineWidth = 92;
            ctx.beginPath();
            pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
            ctx.stroke();

            ctx.strokeStyle = '#78846d';
            ctx.lineWidth = 62;
            ctx.beginPath();
            pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
            ctx.stroke();
          }

          // Turtle Stone Sanctuary Ring (Center-Left River Pit like Image #7!)
          ctx.fillStyle = '#5f685a';
          ctx.beginPath();
          ctx.arc(st.turtle.x, st.turtle.y, 118, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#d4af37';
          ctx.lineWidth = 5;
          ctx.stroke();

          ctx.fillStyle = '#233b39';
          ctx.beginPath();
          ctx.arc(st.turtle.x, st.turtle.y, 82, 0, Math.PI * 2);
          ctx.fill();

          // Sakura Pink Cherry Blossom Trees (like Image #7!)
          const sakuraSpots = [
            [830, 325],
            [610, 495],
            [975, 620],
            [450, 620],
            [1340, 460],
          ];
          for (const [tx, ty] of sakuraSpots) {
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.beginPath();
            ctx.ellipse(tx + 5, ty + 14, 24, 12, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#f472b6';
            ctx.beginPath();
            ctx.arc(tx, ty, 24, 0, Math.PI * 2);
            ctx.arc(tx - 14, ty + 6, 16, 0, Math.PI * 2);
            ctx.arc(tx + 14, ty + 5, 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fbcfe8';
            ctx.beginPath();
            ctx.arc(tx - 5, ty - 6, 10, 0, Math.PI * 2);
            ctx.fill();
          }

          // Fountain Sanctuary Rings (Blue & Red Bases)
          ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
          ctx.beginPath();
          ctx.arc(180, 900, 120, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
          ctx.beginPath();
          ctx.arc(1620, 180, 120, 0, Math.PI * 2);
          ctx.fill();

          // Giant Crystal-Shell Turtle Boss (like Image #7!)
          if (st.turtle.hp > 0) {
            const tx = st.turtle.x;
            const ty = st.turtle.y;
            ctx.fillStyle = 'rgba(0,0,0,0.4)';
            ctx.beginPath();
            ctx.ellipse(tx, ty + 20, 38, 18, 0, 0, Math.PI * 2);
            ctx.fill();

            // Golden armored shell + Glowing blue crystals on back
            ctx.fillStyle = '#b45309';
            ctx.beginPath();
            ctx.ellipse(tx, ty, 34, 26, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(tx - 10, ty - 2);
            ctx.lineTo(tx, ty - 24);
            ctx.lineTo(tx + 12, ty - 4);
            ctx.lineTo(tx, ty + 8);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#e0f2fe';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Turtle HP Bar
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(tx - 34, ty - 38, 68, 7);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(tx - 34, ty - 38, 68 * (st.turtle.hp / st.turtle.maxHp), 7);
          }

          // Turrets & Nexus Crystals
          for (const t of st.turrets) {
            if (t.hp <= 0) {
              ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
              ctx.beginPath();
              ctx.arc(t.x, t.y, t.r * 0.85, 0, Math.PI * 2);
              ctx.fill();
              continue;
            }

            // Danger aggro ring when player is near enemy turret
            if (t.team === 'RED' && Math.hypot(p.x - t.x, p.y - t.y) < 280) {
              ctx.strokeStyle = t.targetId === 'PLAYER' ? 'rgba(239, 68, 68, 0.85)' : 'rgba(250, 204, 21, 0.35)';
              ctx.lineWidth = t.targetId === 'PLAYER' ? 2.8 : 1.5;
              ctx.setLineDash([8, 6]);
              ctx.beginPath();
              ctx.arc(t.x, t.y, 215, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }

            // Golden stone turret pedestal & glowing core crystal
            ctx.fillStyle = t.team === 'BLUE' ? '#1e3a8a' : '#7f1d1d';
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = t.isNexus ? 4.5 : 3;
            ctx.stroke();

            // Inner glowing crystal
            ctx.fillStyle = t.team === 'BLUE' ? '#38bdf8' : '#fb7185';
            ctx.beginPath();
            ctx.arc(t.x, t.y - 4, t.r * 0.52, 0, Math.PI * 2);
            ctx.fill();

            // HP Bar
            const bw = t.isNexus ? 66 : 44;
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(t.x - bw / 2, t.y - t.r - 14, bw, 6);
            ctx.fillStyle = t.team === 'BLUE' ? '#22c55e' : '#ef4444';
            ctx.fillRect(t.x - bw / 2, t.y - t.r - 14, bw * Math.max(0, t.hp / t.maxHp), 6);
          }

          // Minions
          for (const m of st.minions) {
            ctx.fillStyle = m.team === 'BLUE' ? '#38bdf8' : '#fb7185';
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.kind === 'MELEE' ? 9 : 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.stroke();

            ctx.fillStyle = '#0f172a';
            ctx.fillRect(m.x - 10, m.y - 15, 20, 3.5);
            ctx.fillStyle = m.team === 'BLUE' ? '#4ade80' : '#f43f5e';
            ctx.fillRect(m.x - 10, m.y - 15, 20 * (m.hp / m.maxHp), 3.5);
          }

          // Ring Waves
          for (const rw of st.ringWaves) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, rw.life);
            ctx.strokeStyle = rw.color;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(rw.x, rw.y, rw.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Heroes
          for (const h of st.heroes) {
            if (h.hp <= 0 || h.respawnTimer > 0) continue;

            // Ground aura ring
            ctx.strokeStyle = h.isPlayer ? '#38bdf8' : h.team === 'BLUE' ? 'rgba(56,189,248,0.55)' : 'rgba(239,68,68,0.65)';
            ctx.lineWidth = h.isPlayer ? 3 : 2;
            ctx.beginPath();
            ctx.ellipse(h.x, h.y + 8, 22, 11, 0, 0, Math.PI * 2);
            ctx.stroke();

            // Turtle Buff Golden Ring
            if (h.turtleBuffTimer > 0) {
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(h.x, h.y + 8, 27, 14, 0, 0, Math.PI * 2);
              ctx.stroke();
            }

            // Hero Armored Body & Blade
            ctx.fillStyle = h.color;
            ctx.beginPath();
            ctx.arc(h.x, h.y, 17, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5;
            ctx.stroke();

            // Sword direction indicator
            ctx.strokeStyle = h.team === 'BLUE' ? '#e0f2fe' : '#fecdd3';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(h.x + Math.cos(h.facing) * 12, h.y + Math.sin(h.facing) * 12);
            ctx.lineTo(h.x + Math.cos(h.facing) * 28, h.y + Math.sin(h.facing) * 28);
            ctx.stroke();

            // Recall swirling magic ring
            if (h.recallTimer > 0) {
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(h.x, h.y, 26, 0, (1 - h.recallTimer / 90) * Math.PI * 2);
              ctx.stroke();
            }

            // Overhead Level Badge + Segmented HP/Mana Bar + Name (like Image #7!)
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(h.x - 24, h.y - 31, 48, 9);
            ctx.fillStyle = h.team === 'BLUE' ? '#22c55e' : '#ef4444';
            ctx.fillRect(h.x - 23, h.y - 30, 46 * Math.max(0, h.hp / h.maxHp), 5);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(h.x - 23, h.y - 24, 46 * Math.max(0, h.mana / h.maxMana), 2);

            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            ctx.arc(h.x - 29, h.y - 27, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 8px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${h.level}`, h.x - 29, h.y - 24);

            ctx.fillStyle = h.isPlayer ? '#fef08a' : '#ffffff';
            ctx.font = 'bold 10px sans-serif';
            ctx.fillText(h.name, h.x, h.y - 35);
          }

          // Projectiles & Particles
          for (const pr of st.projectiles) {
            ctx.fillStyle = pr.color;
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
            ctx.fill();
          }

          for (const pt of st.particles) {
            ctx.globalAlpha = Math.max(0, pt.life);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          for (const ft of st.floatingTexts) {
            ctx.globalAlpha = Math.min(1, ft.life / 18);
            ctx.fillStyle = ft.color;
            ctx.font = ft.big ? '900 14px sans-serif' : 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(ft.text, ft.x, ft.y);
          }
          ctx.globalAlpha = 1;

          ctx.restore();
        }
      }

      // ================= RENDER TOP-LEFT MINIMAP (EXACT MLBB STYLE) =================
      const mini = minimapRef.current;
      if (mini) {
        const mctx = mini.getContext('2d');
        if (mctx) {
          const mw = mini.width;
          const mh = mini.height;
          mctx.fillStyle = '#0f221d';
          mctx.fillRect(0, 0, mw, mh);

          // River & Lanes
          mctx.strokeStyle = '#1e6e8c';
          mctx.lineWidth = 5;
          mctx.beginPath();
          mctx.moveTo(8, 8);
          mctx.lineTo(mw - 8, mh - 8);
          mctx.stroke();

          mctx.strokeStyle = '#52525b';
          mctx.lineWidth = 4;
          for (const lane of ['TOP', 'MID', 'BOT'] as const) {
            const pts = LANE_WAYPOINTS_BLUE[lane];
            mctx.beginPath();
            pts.forEach(([x, y], idx) => {
              const mx = (x / WORLD_W) * mw;
              const my = (y / WORLD_H) * mh;
              if (idx === 0) mctx.moveTo(mx, my);
              else mctx.lineTo(mx, my);
            });
            mctx.stroke();
          }

          // Turtle Dot
          if (st.turtle.hp > 0) {
            mctx.fillStyle = '#38bdf8';
            mctx.beginPath();
            mctx.arc((st.turtle.x / WORLD_W) * mw, (st.turtle.y / WORLD_H) * mh, 3.5, 0, Math.PI * 2);
            mctx.fill();
          }

          // Turrets
          for (const t of st.turrets) {
            if (t.hp <= 0) continue;
            mctx.fillStyle = t.team === 'BLUE' ? '#3b82f6' : '#ef4444';
            mctx.fillRect((t.x / WORLD_W) * mw - 2.5, (t.y / WORLD_H) * mh - 2.5, t.isNexus ? 6 : 4.5, t.isNexus ? 6 : 4.5);
          }

          // Heroes
          for (const h of st.heroes) {
            if (h.hp <= 0 || h.respawnTimer > 0) continue;
            mctx.fillStyle = h.isPlayer ? '#facc15' : h.team === 'BLUE' ? '#60a5fa' : '#f43f5e';
            mctx.beginPath();
            mctx.arc((h.x / WORLD_W) * mw, (h.y / WORLD_H) * mh, h.isPlayer ? 4 : 2.8, 0, Math.PI * 2);
            mctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(tickLoop);
    };

    rafId = requestAnimationFrame(tickLoop);
    return () => cancelAnimationFrame(rafId);
  }, [currentLevel, phase, halfPayout, remainingPayout, onWin, onLoss]);

  // Virtual Analog Stick Touch/Drag
  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stickRef.current.active && e.type !== 'pointerdown') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const max = rect.width * 0.42;
    if (dist < 2) {
      stickRef.current.dx = 0;
      stickRef.current.dy = 0;
      setStickThumb({ x: 0, y: 0 });
    } else {
      const clamped = Math.min(1, dist / max);
      const nx = (dx / dist) * clamped;
      const ny = (dy / dist) * clamped;
      stickRef.current.dx = nx;
      stickRef.current.dy = ny;
      setStickThumb({ x: nx * 24, y: ny * 24 });
    }
  };

  const resetStick = () => {
    stickRef.current = { active: false, dx: 0, dy: 0 };
    setStickThumb({ x: 0, y: 0 });
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div ref={containerRef} className="relative w-full h-full bg-[#091322] overflow-hidden select-none text-white">
      {/* Fullscreen Land of Dawn Battlefield Canvas */}
      <canvas ref={canvasRef} className="block w-full h-full touch-none" />

      {/* TOP-LEFT: Authentic Diamond Minimap + Exit/Audio Controls (Image #7 layout) */}
      <div className="absolute top-2 left-2 z-20 flex items-start gap-2">
        <div className="rounded-lg border-2 border-amber-300/75 bg-[#0b1628]/95 overflow-hidden shadow-xl">
          <canvas ref={minimapRef} width={116} height={82} className="block" />
        </div>
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="লবিতে ফিরুন"
            className="p-1.5 bg-slate-900/85 hover:bg-slate-800 border border-amber-200/40 rounded-lg text-slate-100 cursor-pointer shadow"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label="শব্দ"
            className="p-1.5 bg-slate-900/85 hover:bg-slate-800 border border-amber-200/40 rounded-lg text-slate-100 cursor-pointer shadow"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
        </div>
      </div>

      {/* TOP-CENTER: MLBB Blue vs Red Scoreboard & Match Timer + Level */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 pointer-events-none">
        <div className="flex items-center bg-[#0f172a]/90 border border-amber-300/60 rounded-xl px-3 py-1 shadow-xl gap-3 text-xs font-black">
          <span className="text-sky-400 tabular-nums">{hud.blueScore}</span>
          <span className="text-slate-200 tabular-nums border-x border-white/15 px-2">{formatClock(hud.timeSec)}</span>
          <span className="text-rose-400 tabular-nums">{hud.redScore}</span>
        </div>
        <div className="flex items-center gap-2 bg-[#0f172a]/85 border border-white/15 rounded-lg px-2.5 py-0.5 text-[10px] font-bold">
          <span className={currentLevel === 1 ? 'text-emerald-300' : 'text-amber-300'}>
            লেভেল {currentLevel}/২ ({currentLevel === 1 ? 'সহজ' : 'কঠিন'})
          </span>
          <span className="text-white/30">|</span>
          <span className="text-rose-300 tabular-nums">শত্রু বেস {hud.redNexusPct}%</span>
          <span className="text-white/30">|</span>
          <span className="text-emerald-300 tabular-nums">
            পুরস্কার: ৳{currentLevel === 1 ? halfPayout : totalPayout}
          </span>
        </div>
      </div>

      {/* TOP-RIGHT: K/D/A + Gold + Quick Buy Gear Button (Image #7 exact top-right HUD) */}
      <div className="absolute top-2 right-2 z-20 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-2.5 bg-[#0f172a]/90 border border-amber-300/50 rounded-xl px-2.5 py-1 text-[11px] font-black shadow-xl">
          <span className="flex items-center gap-1 text-slate-100 tabular-nums">
            <Swords className="w-3.5 h-3.5 text-sky-400" /> {hud.kills}/{hud.deaths}/{hud.assists}
          </span>
          <span className="text-amber-300 tabular-nums">$ {hud.gold}</span>
        </div>
        <button
          type="button"
          onClick={handleQuickBuy}
          disabled={hud.gold < 350}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-black shadow-lg cursor-pointer transition-transform ${
            hud.gold >= 350
              ? 'bg-gradient-to-r from-amber-500 to-yellow-500 border-white text-slate-950 active:scale-95'
              : 'bg-slate-900/75 border-white/15 text-slate-400 cursor-not-allowed'
          }`}
        >
          <ShoppingBag className="w-3 h-3" />
          <span>পাওয়ার +১৮ (৩৫০G) · Lv.{hud.itemTier}</span>
        </button>
      </div>

      {/* Respawn Banner */}
      {hud.respawn > 0 && phase === 'PLAYING' && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 bg-rose-950/90 border border-rose-400 px-4 py-1.5 rounded-xl flex items-center gap-2 text-xs font-black text-rose-200 shadow-lg">
          <Skull className="w-4 h-4 text-rose-400" />
          <span>পুনর্জন্ম হচ্ছে: {hud.respawn}s</span>
        </div>
      )}

      {/* BOTTOM-LEFT: Virtual Analog Movement Joystick (exact translucent blue circle from Image #7) */}
      <div className="absolute bottom-3 left-3 sm:bottom-5 sm:left-5 z-20">
        <div
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            stickRef.current.active = true;
            handleStickMove(e);
          }}
          onPointerMove={handleStickMove}
          onPointerUp={resetStick}
          onPointerCancel={resetStick}
          className="w-26 h-26 sm:w-28 sm:h-28 rounded-full bg-[#1e3a8a]/35 border-2 border-sky-300/45 flex items-center justify-center relative touch-none cursor-grab active:cursor-grabbing shadow-[0_0_24px_rgba(56,189,248,0.22)]"
        >
          <div
            className="w-11 h-11 rounded-full bg-gradient-to-b from-sky-300 to-blue-600 border-2 border-white shadow-lg pointer-events-none"
            style={{ transform: `translate(${stickThumb.x}px, ${stickThumb.y}px)` }}
          />
        </div>
      </div>

      {/* BOTTOM-CENTER: 3 Classic MLBB Battle Spells (Recall, Regen, Retribution) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={castRecall}
          disabled={hud.recallCd > 0}
          className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-sky-500 to-blue-800 border-2 border-sky-200 flex flex-col items-center justify-center shadow-lg cursor-pointer disabled:opacity-45 active:scale-90"
          title="রিকল (বেসে ফিরে হিল করুন) [B]"
        >
          <RotateCcw className="w-4 h-4 text-white" />
          <span className="text-[8px] font-black leading-none">রিকল</span>
          {hud.recallCd > 0 && (
            <span className="absolute inset-0 rounded-full bg-slate-950/75 flex items-center justify-center text-xs font-black tabular-nums">
              {hud.recallCd}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={castRegen}
          disabled={hud.regenCd > 0}
          className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-emerald-400 to-green-700 border-2 border-emerald-100 flex flex-col items-center justify-center shadow-lg cursor-pointer disabled:opacity-45 active:scale-90"
          title="রিজেন হিল [H]"
        >
          <Heart className="w-4 h-4 text-white" />
          <span className="text-[8px] font-black leading-none">হিল</span>
          {hud.regenCd > 0 && (
            <span className="absolute inset-0 rounded-full bg-slate-950/75 flex items-center justify-center text-xs font-black tabular-nums">
              {hud.regenCd}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={castRetribution}
          disabled={hud.retribCd > 0}
          className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-rose-500 to-red-800 border-2 border-amber-200 flex flex-col items-center justify-center shadow-lg cursor-pointer disabled:opacity-45 active:scale-90"
          title="রেট্রিবিউশন স্মাইট (টার্টল/শত্রু ব্লাস্ট) [R]"
        >
          <Flame className="w-4 h-4 text-white" />
          <span className="text-[8px] font-black leading-none">স্মাইট</span>
          {hud.retribCd > 0 && (
            <span className="absolute inset-0 rounded-full bg-slate-950/75 flex items-center justify-center text-xs font-black tabular-nums">
              {hud.retribCd}
            </span>
          )}
        </button>
      </div>

      {/* BOTTOM-RIGHT: Authentic MLBB Arc Skill Cluster (3 Skills + Giant Attack Button) */}
      <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5 z-20 w-40 h-40 sm:w-44 sm:h-44 pointer-events-none">
        {/* Skill 1 (Bottom-Left of Arc) */}
        <button
          type="button"
          onClick={castSkill1}
          disabled={hud.s1Cd > 0}
          className="pointer-events-auto absolute bottom-1 left-2 w-12 h-12 rounded-full bg-gradient-to-b from-sky-500 to-indigo-800 border-2 border-amber-300 flex flex-col items-center justify-center shadow-lg cursor-pointer disabled:opacity-50 active:scale-90"
          title="ড্যাশ স্ল্যাশ [1/Q]"
        >
          <Zap className="w-5 h-5 text-sky-100" />
          <span className="text-[8px] font-black">ড্যাশ</span>
          {hud.s1Cd > 0 && (
            <span className="absolute inset-0 rounded-full bg-slate-950/80 flex items-center justify-center text-xs font-black tabular-nums">
              {hud.s1Cd}
            </span>
          )}
        </button>

        {/* Skill 2 (Diagonal Mid of Arc) */}
        <button
          type="button"
          onClick={castSkill2}
          disabled={hud.s2Cd > 0}
          className="pointer-events-auto absolute top-7 left-7 w-12 h-12 rounded-full bg-gradient-to-b from-blue-500 to-indigo-900 border-2 border-amber-300 flex flex-col items-center justify-center shadow-lg cursor-pointer disabled:opacity-50 active:scale-90"
          title="স্টান ভর্টেক্স [2/W]"
        >
          <Shield className="w-5 h-5 text-amber-200" />
          <span className="text-[8px] font-black">স্টান</span>
          {hud.s2Cd > 0 && (
            <span className="absolute inset-0 rounded-full bg-slate-950/80 flex items-center justify-center text-xs font-black tabular-nums">
              {hud.s2Cd}
            </span>
          )}
        </button>

        {/* Skill 3 / Ultimate (Top-Right of Arc) */}
        <button
          type="button"
          onClick={castUltimate}
          disabled={hud.s3Cd > 0}
          className="pointer-events-auto absolute top-1 right-2 w-13 h-13 rounded-full bg-gradient-to-b from-amber-400 via-orange-500 to-rose-700 border-2 border-yellow-200 flex flex-col items-center justify-center shadow-xl cursor-pointer disabled:opacity-50 active:scale-90"
          title="আল্টিমেট স্কাই-সোর্ড [3/E]"
        >
          <Sparkles className="w-5 h-5 text-white" />
          <span className="text-[8px] font-black">আল্টি</span>
          {hud.s3Cd > 0 && (
            <span className="absolute inset-0 rounded-full bg-slate-950/80 flex items-center justify-center text-xs font-black tabular-nums">
              {hud.s3Cd}
            </span>
          )}
        </button>

        {/* Primary Giant Basic Attack Button (Corner) */}
        <button
          type="button"
          onClick={castBasicAttack}
          className="pointer-events-auto absolute bottom-1 right-1 w-18 h-18 rounded-full bg-gradient-to-b from-sky-400 via-blue-600 to-indigo-900 border-3 border-amber-200 flex flex-col items-center justify-center shadow-[0_0_20px_rgba(56,189,248,0.6)] cursor-pointer active:scale-90"
          title="বেসিক অ্যাটাক [Space]"
        >
          <Swords className="w-7 h-7 text-white" />
          <span className="text-[9px] font-black tracking-tight">হামলা</span>
        </button>
      </div>

      {/* LEVEL 1 VICTORY MODAL -> Half Payout Earned! Advance to Level 2 (Hard) for Full Payout */}
      {phase === 'LEVEL_1_WIN' && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-5">
          <div className="bg-gradient-to-b from-[#132957] to-[#0a1326] border-2 border-amber-300 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-sky-500/20 border-2 border-amber-300 flex items-center justify-center">
              <Trophy className="w-9 h-9 text-amber-300" />
            </div>
            <div className="text-2xl font-black text-amber-300">VICTORY · লেভেল ১ জয়!</div>
            <div className="bg-slate-900/75 border border-emerald-400/40 rounded-2xl p-3 space-y-1">
              <div className="text-xs font-bold text-slate-300">মোট পুরস্কারের অর্ধেক জয় হয়েছে:</div>
              <div className="text-2xl font-black text-emerald-400 tabular-nums">+৳{halfPayout}</div>
              <div className="text-[11px] text-amber-200">
                সম্পূর্ণ ৳{totalPayout} জিততে হলে পরপর <strong>লেভেল ২ (কঠিন)</strong> জয় করুন!
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={startLevel2}
                className="w-full py-3 bg-[#36AB33] hover:bg-[#2c942a] text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <span>লেভেল ২ (কঠিন) শুরু করুন (+৳{remainingPayout})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                অর্ধেক টাকা (৳{halfPayout}) নিয়ে লবিতে ফিরুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINAL VICTORY (Both Levels Consecutively Won!) or DEFEAT */}
      {(phase === 'FINAL_VICTORY' || phase === 'DEFEAT') && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-5">
          <div className="bg-gradient-to-b from-[#132957] to-[#0a1326] border-2 border-amber-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-white/10 border-2 border-amber-300 flex items-center justify-center">
              {phase === 'FINAL_VICTORY' ? (
                <Trophy className="w-9 h-9 text-amber-300" />
              ) : (
                <Skull className="w-9 h-9 text-rose-400" />
              )}
            </div>
            <div className={`text-2xl font-black ${phase === 'FINAL_VICTORY' ? 'text-amber-300' : 'text-rose-400'}`}>
              {phase === 'FINAL_VICTORY' ? 'LEGENDARY VICTORY!' : 'DEFEAT! পরাজিত'}
            </div>
            <p className="text-sm font-bold text-slate-200 leading-relaxed">
              {phase === 'FINAL_VICTORY'
                ? `অসাধারণ! পরপর ২টি লেভেল জয় করে সম্পূর্ণ +৳${totalPayout} জিতেছেন! (${gameTitle})`
                : currentLevel === 2
                  ? `লেভেল ২ (কঠিন)-এ আপনার বেস ক্রিস্টাল ধ্বংস হয়েছে! তবে লেভেল ১ থেকে পাওয়া ৳${halfPayout} আপনার ওয়ালেটে সুরক্ষিত রয়েছে।`
                  : 'শত্রুরা আপনার বেস ক্রিস্টাল ধ্বংস করেছে। আবার চেষ্টা করুন!'}
            </p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={onPlayAgain}
                className="px-5 py-3 bg-[#36AB33] hover:bg-[#2c942a] text-white font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>নতুন ম্যাচ</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                লবিতে ফিরুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
