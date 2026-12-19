import React, { useState, useEffect, useRef, useMemo } from 'react';
import { RefreshCw, Crosshair, Flame, Shield, Bomb, Swords, Zap } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  playErrorSound,
  playExplosionSound,
  playLaserSound,
} from '../../utils/audio';
import { pickBangladeshiOpponents } from '../../utils/players';

interface ActionArenaGameProps {
  gameId: string;
  gameTitle: string;
  playerName?: string;
  playerCount?: 2 | 4;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

const W = 540;
const H = 340;

// ------------------------------------------------------------
// MINI MILITIA JETPACK COMBAT ENGINE
// ------------------------------------------------------------
export const ActionArenaGame: React.FC<ActionArenaGameProps> = (props) => {

  const {
    gameId,
    gameTitle,
    playerName = 'আপনি',
    playerCount = 4,
    entryFee,
    multiplier,
    roundNumber,
    onWin,
    onLoss,
    onPlayAgain,
    onClose,
  } = props;

  const isHard = roundNumber >= 3;
  const isMoba = gameId === 'mobile_legends';
  const isJetpack = gameId === 'mini_militia';
  const opponents = useMemo(() => pickBangladeshiOpponents(3), [roundNumber]);
  const activeOpponents = isMoba || playerCount === 2 ? [opponents[0]] : opponents;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const stickRef = useRef<{ active: boolean; dx: number; dy: number }>({ active: false, dx: 0, dy: 0 });
  const aimPosRef = useRef<{ x: number; y: number }>({ x: 420, y: 170 });

  const [hud, setHud] = useState({
    hp: 100,
    fuel: 100,
    enemyBaseHp: 100,
    enemiesAlive: activeOpponents.length,
    skillCd: 0,
    ultCd: 0,
  });
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const payout = Math.round(entryFee * multiplier);

  const stateRef = useRef({
    player: { x: 65, y: isJetpack ? 240 : 170, vx: 0, vy: 0, hp: 100, maxHp: 100, fuel: 100, cd: 0, skillCd: 0, ultCd: 0, facing: 1 },
    // MOBA entities
    allyMinions: [] as { x: number; y: number; hp: number; cd: number }[],
    enemyMinions: [] as { x: number; y: number; hp: number; cd: number }[],
    turret: { x: 375, y: 170, hp: isHard ? 260 : 180, maxHp: isHard ? 260 : 180, cd: 0 },
    nexus: { x: 485, y: 170, hp: isHard ? 320 : 220, maxHp: isHard ? 320 : 220 },
    // Enemies
    enemies: activeOpponents.map((opp, idx) => ({
      id: idx,
      name: opp.name,
      x: isMoba ? 340 : 350 + idx * 50,
      y: isMoba ? 170 : isJetpack ? 110 + idx * 65 : 70 + idx * 80,
      vx: 0,
      vy: 0,
      hp: isMoba ? (isHard ? 140 : 100) : isHard ? 90 : 65,
      maxHp: isMoba ? (isHard ? 140 : 100) : isHard ? 90 : 65,
      cd: 30 + idx * 18,
      respawn: 0,
      color: ['#EF4444', '#F59E0B', '#A855F7'][idx],
    })),
    platforms: [
      { x: 0, y: H - 24, w: W, h: 24 },
      { x: 110, y: 230, w: 110, h: 12 },
      { x: 320, y: 230, w: 110, h: 12 },
      { x: 205, y: 150, w: 130, h: 12 },
      { x: 70, y: 95, w: 95, h: 12 },
      { x: 375, y: 95, w: 95, h: 12 },
    ],
    bullets: [] as { x: number; y: number; vx: number; vy: number; fromPlayer: boolean; color: string; dmg: number; isGrenade?: boolean; life?: number }[],
    particles: [] as { x: number; y: number; vx: number; vy: number; color: string; r: number; life: number }[],
    tick: 0,
    finished: false,
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => keysRef.current.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const fireShot = (tx?: number, ty?: number) => {
    const st = stateRef.current;
    if (st.finished || st.player.cd > 0) return;

    let targetX = tx ?? aimPosRef.current.x;
    let targetY = ty ?? aimPosRef.current.y;

    if (tx === undefined) {
      // Auto-aim nearest valid hostile
      const targets: { x: number; y: number }[] = st.enemies.filter((e) => e.hp > 0);
      if (isMoba) {
        targets.push(...st.enemyMinions.filter((m) => m.hp > 0));
        if (st.turret.hp > 0) targets.push(st.turret);
        else if (st.nexus.hp > 0) targets.push(st.nexus);
      }
      if (targets.length > 0) {
        let nearest = targets[0];
        let best = Infinity;
        for (const t of targets) {
          const d = Math.hypot(t.x - st.player.x, t.y - st.player.y);
          if (d < best) {
            best = d;
            nearest = t;
          }
        }
        targetX = nearest.x;
        targetY = nearest.y;
      }
    }

    const angle = Math.atan2(targetY - st.player.y, targetX - st.player.x);
    st.player.facing = Math.cos(angle) >= 0 ? 1 : -1;
    st.bullets.push({
      x: st.player.x + Math.cos(angle) * 16,
      y: st.player.y + Math.sin(angle) * 16,
      vx: Math.cos(angle) * 8.2,
      vy: Math.sin(angle) * 8.2,
      fromPlayer: true,
      color: isMoba ? '#38BDF8' : '#FACC15',
      dmg: 22,
    });
    st.player.cd = 11;
    playLaserSound();
  };

  const triggerSkill = () => {
    const st = stateRef.current;
    if (st.finished || st.player.skillCd > 0) return;
    st.player.skillCd = 110;
    if (isMoba) {
      // Dash Forward + Shockwave!
      st.player.x = Math.min(W - 30, st.player.x + st.player.facing * 55);
      playLaserSound();
      for (let i = -2; i <= 2; i++) {
        const a = (st.player.facing > 0 ? 0 : Math.PI) + i * 0.22;
        st.bullets.push({ x: st.player.x, y: st.player.y, vx: Math.cos(a) * 7.5, vy: Math.sin(a) * 7.5, fromPlayer: true, color: '#38BDF8', dmg: 30 });
      }
    } else {
      // Mini Militia Frag Grenade!
      playClickSound();
      st.bullets.push({
        x: st.player.x,
        y: st.player.y - 6,
        vx: st.player.facing * 5.2,
        vy: -4.8,
        fromPlayer: true,
        color: '#22C55E',
        dmg: 58,
        isGrenade: true,
        life: 48,
      });
    }
  };

  const triggerUltimate = () => {
    const st = stateRef.current;
    if (st.finished || st.player.ultCd > 0) return;
    st.player.ultCd = 200;
    playSuccessSound();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      st.bullets.push({
        x: st.player.x,
        y: st.player.y,
        vx: Math.cos(a) * 7,
        vy: Math.sin(a) * 7,
        fromPlayer: true,
        color: '#34D399',
        dmg: 32,
      });
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const spawnBurst = (x: number, y: number, color: string, count = 8) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 1 + Math.random() * 3;
        stateRef.current.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, r: 3, life: 1 });
      }
    };

    const loop = () => {
      const st = stateRef.current;
      const p = st.player;

      if (!st.finished) {
        st.tick += 1;
        if (p.cd > 0) p.cd -= 1;
        if (p.skillCd > 0) p.skillCd -= 1;
        if (p.ultCd > 0) p.ultCd -= 1;

        const k = keysRef.current;
        let mx = stickRef.current.dx;
        let my = stickRef.current.dy;
        if (k.has('a') || k.has('arrowleft')) mx -= 1;
        if (k.has('d') || k.has('arrowright')) mx += 1;
        if (k.has('w') || k.has('arrowup')) my -= 1;
        if (k.has('s') || k.has('arrowdown')) my += 1;

        if (mx !== 0) p.facing = mx > 0 ? 1 : -1;

        if (isJetpack) {
          p.x = Math.max(18, Math.min(W - 18, p.x + mx * 3.4));
          if (my < -0.25 && p.fuel > 0) {
            p.vy = Math.max(-4.2, p.vy - 0.55);
            p.fuel = Math.max(0, p.fuel - 0.9);
            if (st.tick % 2 === 0) {
              st.particles.push({ x: p.x - p.facing * 8, y: p.y + 8, vx: -p.facing * 0.6, vy: 2, color: '#F97316', r: 3.5, life: 0.7 });
            }
          } else {
            p.vy = Math.min(4.8, p.vy + 0.24);
          }
          const prevY = p.y;
          p.y += p.vy;

          // Platform collisions
          let grounded = false;
          for (const pl of st.platforms) {
            if (p.vy >= 0 && p.x > pl.x && p.x < pl.x + pl.w && prevY + 14 <= pl.y + 4 && p.y + 14 >= pl.y) {
              p.y = pl.y - 14;
              p.vy = 0;
              grounded = true;
            }
          }
          if (grounded) p.fuel = Math.min(100, p.fuel + 1.4);
          if (p.y < 20) { p.y = 20; p.vy = 0; }
        } else {
          // MOBA smooth lane movement
          p.x = Math.max(22, Math.min(W - 22, p.x + mx * 3.1));
          p.y = Math.max(55, Math.min(H - 55, p.y + my * 3.1));
        }

        // MOBA Wave & Turret logic
        if (isMoba) {
          if (st.tick % 160 === 20) {
            st.allyMinions.push({ x: 35, y: 155, hp: 45, cd: 0 }, { x: 35, y: 185, hp: 45, cd: 0 });
            st.enemyMinions.push({ x: 465, y: 155, hp: 45, cd: 0 }, { x: 465, y: 185, hp: 45, cd: 0 });
          }

          for (const am of st.allyMinions) {
            if (am.hp <= 0) continue;
            const enemyT = st.enemyMinions.find((em) => em.hp > 0 && Math.abs(em.x - am.x) < 42) || (st.turret.hp > 0 && Math.abs(st.turret.x - am.x) < 48 ? st.turret : null) || (st.turret.hp <= 0 && Math.abs(st.nexus.x - am.x) < 48 ? st.nexus : null);
            if (enemyT) {
              if (am.cd <= 0) {
                enemyT.hp -= 10;
                am.cd = 32;
              } else am.cd -= 1;
            } else {
              am.x += 1.05;
            }
          }

          for (const em of st.enemyMinions) {
            if (em.hp <= 0) continue;
            const allyT = st.allyMinions.find((am) => am.hp > 0 && Math.abs(am.x - em.x) < 42);
            if (allyT) {
              if (em.cd <= 0) {
                allyT.hp -= 10;
                em.cd = 32;
              } else em.cd -= 1;
            } else if (Math.hypot(em.x - p.x, em.y - p.y) < 50) {
              if (em.cd <= 0) {
                p.hp -= 5;
                em.cd = 42;
              } else em.cd -= 1;
            } else {
              em.x -= 1.05;
            }
          }

          st.allyMinions = st.allyMinions.filter((m) => m.hp > 0);
          st.enemyMinions = st.enemyMinions.filter((m) => m.hp > 0);

          // Enemy Turret fires
          if (st.turret.hp > 0) {
            if (st.turret.cd > 0) st.turret.cd -= 1;
            else {
              const minionTarget = st.allyMinions[0];
              const target = minionTarget && Math.hypot(minionTarget.x - st.turret.x, minionTarget.y - st.turret.y) < 120
                ? minionTarget
                : Math.hypot(p.x - st.turret.x, p.y - st.turret.y) < 120
                ? p
                : null;
              if (target) {
                const a = Math.atan2(target.y - st.turret.y, target.x - st.turret.x);
                st.bullets.push({ x: st.turret.x, y: st.turret.y, vx: Math.cos(a) * 5.2, vy: Math.sin(a) * 5.2, fromPlayer: false, color: '#F97316', dmg: isHard ? 14 : 10 });
                st.turret.cd = 52;
              }
            }
          }
        }

        // Enemies AI
        for (const e of st.enemies) {
          if (e.hp <= 0) {
            if (isMoba) {
              if (e.respawn <= 0) e.respawn = 180;
              else if (--e.respawn <= 0) {
                e.hp = e.maxHp;
                e.x = 460;
                e.y = 170;
              }
            }
            continue;
          }
          const distToP = Math.hypot(p.x - e.x, p.y - e.y);
          const angle = Math.atan2(p.y - e.y, p.x - e.x);

          if (isJetpack) {
            e.x += Math.cos(angle) * (isHard ? 1.25 : 0.9);
            e.y += Math.sin(st.tick * 0.04 + e.id * 2) * 1.4;
            e.y = Math.max(40, Math.min(H - 42, e.y));
          } else if (distToP > 115) {
            e.x += Math.cos(angle) * (isHard ? 1.45 : 1.0);
            e.y += Math.sin(angle) * (isHard ? 1.45 : 1.0);
          } else {
            e.x += Math.cos(angle + Math.PI / 2) * Math.sin(st.tick * 0.04 + e.id) * 1.3;
            e.y += Math.sin(angle + Math.PI / 2) * Math.sin(st.tick * 0.04 + e.id) * 1.3;
          }
          e.x = Math.max(22, Math.min(W - 22, e.x));
          e.y = Math.max(40, Math.min(H - 40, e.y));

          e.cd -= 1;
          if (e.cd <= 0 && distToP < 310) {
            e.cd = isHard ? 45 : 68;
            const shotAngle = angle + (Math.random() - 0.5) * (isHard ? 0.1 : 0.25);
            st.bullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(shotAngle) * (isHard ? 5.5 : 4.2),
              vy: Math.sin(shotAngle) * (isHard ? 5.5 : 4.2),
              fromPlayer: false,
              color: '#FB7185',
              dmg: isHard ? 13 : 9,
            });
          }
        }

        // Bullets & Grenades
        const nextBullets: typeof st.bullets = [];
        for (const b of st.bullets) {
          if (b.isGrenade) {
            b.x += b.vx;
            b.y += b.vy;
            b.vy += 0.24;
            b.life = (b.life ?? 30) - 1;
            if (b.y > H - 28) { b.y = H - 28; b.vy = -b.vy * 0.5; b.vx *= 0.7; }
            if ((b.life ?? 0) <= 0) {
              playExplosionSound();
              spawnBurst(b.x, b.y, '#F97316', 18);
              for (const e of st.enemies) {
                if (e.hp > 0 && Math.hypot(e.x - b.x, e.y - b.y) < 75) e.hp -= b.dmg;
              }
              continue;
            }
            nextBullets.push(b);
            continue;
          }

          b.x += b.vx;
          b.y += b.vy;
          if (b.x < 0 || b.x > W || b.y < 0 || b.y > H) continue;

          if (b.fromPlayer) {
            let hit = false;
            for (const e of st.enemies) {
              if (e.hp > 0 && Math.hypot(b.x - e.x, b.y - e.y) < 16) {
                e.hp -= b.dmg;
                hit = true;
                spawnBurst(b.x, b.y, '#FACC15', 5);
                if (e.hp <= 0) playExplosionSound();
                break;
              }
            }
            if (!hit && isMoba) {
              for (const em of st.enemyMinions) {
                if (em.hp > 0 && Math.hypot(b.x - em.x, b.y - em.y) < 12) {
                  em.hp -= b.dmg;
                  hit = true;
                  break;
                }
              }
              if (!hit && st.turret.hp > 0 && Math.hypot(b.x - st.turret.x, b.y - st.turret.y) < 22) {
                st.turret.hp -= b.dmg;
                hit = true;
                spawnBurst(b.x, b.y, '#38BDF8', 6);
                if (st.turret.hp <= 0) playExplosionSound();
              } else if (!hit && st.turret.hp <= 0 && st.nexus.hp > 0 && Math.hypot(b.x - st.nexus.x, b.y - st.nexus.y) < 26) {
                st.nexus.hp -= b.dmg;
                hit = true;
                spawnBurst(b.x, b.y, '#38BDF8', 7);
              }
            }
            if (!hit) nextBullets.push(b);
          } else {
            let hitAlly = false;
            if (isMoba) {
              for (const am of st.allyMinions) {
                if (am.hp > 0 && Math.hypot(b.x - am.x, b.y - am.y) < 11) {
                  am.hp -= b.dmg;
                  hitAlly = true;
                  break;
                }
              }
            }
            if (!hitAlly && Math.hypot(b.x - p.x, b.y - p.y) < 15) {
              p.hp -= b.dmg;
              spawnBurst(p.x, p.y, '#EF4444', 5);
              playErrorSound();
            } else if (!hitAlly) {
              nextBullets.push(b);
            }
          }
        }
        st.bullets = nextBullets;

        for (const pt of st.particles) {
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.life -= 0.04;
        }
        st.particles = st.particles.filter((pt) => pt.life > 0);

        const aliveCount = st.enemies.filter((e) => e.hp > 0).length;
        const winCondition = isMoba ? st.nexus.hp <= 0 : aliveCount === 0;

        if (st.tick % 4 === 0) {
          setHud({
            hp: Math.max(0, Math.round(p.hp)),
            fuel: Math.round(p.fuel),
            enemyBaseHp: Math.max(0, Math.round((st.nexus.hp / st.nexus.maxHp) * 100)),
            enemiesAlive: aliveCount,
            skillCd: p.skillCd,
            ultCd: p.ultCd,
          });
        }

        if (winCondition) {
          st.finished = true;
          playSuccessSound();
          try {
            confetti({ particleCount: 95, spread: 75, origin: { y: 0.65 } });
          } catch {}
          setResult('WIN');
          onWin(payout);
        } else if (p.hp <= 0) {
          st.finished = true;
          playErrorSound();
          setResult('LOSS');
          onLoss();
        }
      }

      // Render Arena
      if (isMoba) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 72, W, H - 144);
        // River & Stone Lane Path
        ctx.fillStyle = '#0369a1';
        ctx.fillRect(W / 2 - 22, 0, 44, H);
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 140, W, 60);

        // Ally Base
        ctx.fillStyle = '#2563EB';
        ctx.beginPath();
        ctx.arc(24, 170, 22, 0, Math.PI * 2);
        ctx.fill();

        // Enemy Turret & Nexus
        if (st.turret.hp > 0) {
          ctx.strokeStyle = 'rgba(239,68,68,0.22)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(st.turret.x, st.turret.y, 115, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#B91C1C';
          ctx.beginPath();
          ctx.arc(st.turret.x, st.turret.y, 19, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('🗼', st.turret.x, st.turret.y + 4);
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(st.turret.x - 18, st.turret.y - 26, 36, 4);
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(st.turret.x - 18, st.turret.y - 26, 36 * (st.turret.hp / st.turret.maxHp), 4);
        }

        // Enemy Nexus Crystal
        ctx.fillStyle = st.turret.hp > 0 ? '#7C3AED' : '#DC2626';
        ctx.beginPath();
        ctx.arc(st.nexus.x, st.nexus.y, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('💎', st.nexus.x, st.nexus.y + 5);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(st.nexus.x - 22, st.nexus.y - 32, 44, 5);
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(st.nexus.x - 22, st.nexus.y - 32, 44 * Math.max(0, st.nexus.hp / st.nexus.maxHp), 5);

        // Minions
        for (const am of st.allyMinions) {
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(am.x, am.y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        for (const em of st.enemyMinions) {
          ctx.fillStyle = '#FB7185';
          ctx.beginPath();
          ctx.arc(em.x, em.y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Mini Militia Jetpack Steel Warehouse
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0f172a');
        sky.addColorStop(1, '#1e293b');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        for (const pl of st.platforms) {
          ctx.fillStyle = '#475569';
          ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(pl.x, pl.y, pl.w, 3);
        }
      }

      // Enemies
      for (const e of st.enemies) {
        if (e.hp <= 0) continue;
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(e.name.split(' ')[0], e.x, e.y - 22);

        ctx.fillStyle = '#0F172A';
        ctx.fillRect(e.x - 16, e.y - 19, 32, 4);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(e.x - 16, e.y - 19, 32 * (e.hp / e.maxHp), 4);
      }

      // Player
      ctx.fillStyle = '#36AB33';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#DCFCE7';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(playerName.split(' ')[0], p.x, p.y - 23);

      for (const b of st.bullets) {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.isGrenade ? 6.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const pt of st.particles) {
        ctx.globalAlpha = pt.life;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isHard, isMoba, isJetpack, playerName, payout, onLoss, onWin]);

  // Smooth Virtual Thumbstick Pad
  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stickRef.current.active && e.type !== 'pointerdown') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const max = rect.width / 2;
    if (dist === 0) {
      stickRef.current.dx = 0;
      stickRef.current.dy = 0;
    } else {
      const clamped = Math.min(1, dist / max);
      stickRef.current.dx = (dx / dist) * clamped;
      stickRef.current.dy = (dy / dist) * clamped;
    }
  };

  return (
    <div className="space-y-2.5 select-none">
      {/* Arena HUD */}
      <div className="flex items-center justify-between bg-slate-800/90 border border-white/10 rounded-xl px-3.5 py-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 font-black text-emerald-400">
            <Shield className="w-3.5 h-3.5" /> HP: {hud.hp}%
          </span>
          {isJetpack && <span className="font-bold text-amber-300">🚀 ফুয়েল: {hud.fuel}%</span>}
        </div>
        <div className="font-bold text-slate-300 hidden sm:block">{gameTitle}</div>
        <div className="font-black text-rose-400 tabular-nums">
          {isMoba ? `💎 বেস HP: ${hud.enemyBaseHp}%` : `প্রতিপক্ষ বাকি: ${hud.enemiesAlive}`}
        </div>
      </div>

      {/* Live Canvas */}
      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-700 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * W;
            const y = ((e.clientY - rect.top) / rect.height) * H;
            aimPosRef.current = { x, y };
            fireShot(x, y);
          }}
          className="w-full h-auto block touch-none cursor-crosshair"
        />

        {result && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-5 text-center space-y-3">
            <div className={`text-xl font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN' ? `VICTORY! +৳${payout}` : 'DEFEAT! পরাজিত হয়েছেন'}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onPlayAgain} className="px-5 py-2.5 bg-[#36AB33] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>নতুন ম্যাচ</span>
              </button>
              <button type="button" onClick={onClose} className="px-4 py-2.5 bg-slate-800 text-slate-200 font-bold rounded-xl text-xs cursor-pointer">
                বন্ধ করুন
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Analog Thumbstick + Circular MOBA/Combat Skills */}
      {!result && (
        <div className="flex items-center justify-between gap-3 bg-slate-800/80 border border-white/10 rounded-2xl p-3">
          {/* Analog Stick */}
          <div
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              stickRef.current.active = true;
              handleStickMove(e);
            }}
            onPointerMove={handleStickMove}
            onPointerUp={() => (stickRef.current = { active: false, dx: 0, dy: 0 })}
            onPointerCancel={() => (stickRef.current = { active: false, dx: 0, dy: 0 })}
            className="w-24 h-24 rounded-full bg-slate-900/90 border-2 border-white/20 flex items-center justify-center relative touch-none cursor-grab active:cursor-grabbing shadow-inner"
          >
            <div className="w-10 h-10 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 border-2 border-white shadow-lg flex items-center justify-center text-xs font-black text-white">
              {isJetpack ? '🚀' : '🕹️'}
            </div>
            <span className="absolute -bottom-1 text-[9px] font-bold text-slate-400 bg-slate-900 px-1.5 rounded">মুভ</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              disabled={hud.skillCd > 0}
              onClick={triggerSkill}
              className="w-14 h-14 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-40 border-2 border-white/50 text-white font-black text-[10px] flex flex-col items-center justify-center shadow-lg cursor-pointer active:scale-90"
            >
              {isMoba ? <Zap className="w-5 h-5" /> : <Bomb className="w-5 h-5" />}
              <span>{isMoba ? 'ড্যাশ' : 'বোম'}</span>
            </button>

            <button
              type="button"
              disabled={hud.ultCd > 0}
              onClick={triggerUltimate}
              className="w-14 h-14 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-40 border-2 border-white/50 text-white font-black text-[10px] flex flex-col items-center justify-center shadow-lg cursor-pointer active:scale-90"
            >
              <Flame className="w-5 h-5" />
              <span>আল্টি</span>
            </button>

            <button
              type="button"
              onClick={() => fireShot()}
              className="w-18 h-18 rounded-full bg-[#36AB33] hover:bg-emerald-500 border-2 border-white text-white font-black text-xs flex flex-col items-center justify-center shadow-xl cursor-pointer active:scale-90"
            >
              {isMoba ? <Swords className="w-6 h-6" /> : <Crosshair className="w-6 h-6" />}
              <span>অ্যাটাক</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
