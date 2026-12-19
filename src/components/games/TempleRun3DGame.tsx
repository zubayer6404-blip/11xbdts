import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  RefreshCw,
  LogOut,
  Shield,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Magnet,
  Volume2,
  VolumeX,
  Pause,
  Play,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  getIsMuted,
  setMuted,
} from '../../utils/audio';
import {
  playTempleOpeningTheme,
  playTempleCoin,
  playTempleTurn,
  playTempleJump,
  playTempleSlide,
  playTemplePowerUp,
  playTempleCrash,
  startTempleLoop,
  stopTempleLoop,
} from '../../utils/templeAudio';

interface TempleRun3DGameProps {
  gameId: string;
  gameTitle: string;
  entryFee: number;
  multiplier: number;
  roundNumber: number;
  onWin: (payout: number) => void;
  onLoss: () => void;
  onPlayAgain: () => void;
  onClose: () => void;
}

type ExplorerId = 'guy' | 'scarlett';
type TempleEntityKind =
  | 'COIN'
  | 'MAGNET'
  | 'LOW_ROOT'
  | 'HIGH_BRANCH'
  | 'GAP'
  | 'FIRE_TOTEM'
  | 'PILLAR_GATE'
  | 'CORNER_LEFT'
  | 'CORNER_RIGHT'
  | 'CORNER_T';

interface TempleEntity {
  id: number;
  kind: TempleEntityKind;
  lane: number; // 0, 1, 2 for coins/totems; 1 centered for roots/gates/gaps/corners
  z: number;
  length: number;
  resolved?: boolean;
  milestoneLabel?: string;
  mesh: THREE.Group;
}

interface EnvChunk {
  group: THREE.Group;
  stoneBridge: THREE.Group;
  woodBridge: THREE.Group;
}

const TARGET_DIST = 1300;
const LANE_WIDTH = 1.05;
const BRIDGE_WIDTH = 3.55;

const _skyColor = new THREE.Color('#1a3a38');
const _fogColor = new THREE.Color('#234c49');

// -----------------------------------------------------------------------------
// Procedural Temple Run Textures (Ancient Stone, Rope Wood, Emerald Water, Diamond Coins)
// -----------------------------------------------------------------------------

function makeTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

function createStoneFlagTexture(): THREE.CanvasTexture {
  return makeTex(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = '#4a3d28';
      ctx.fillRect(0, 0, 512, 512);

      // Flagstone grid tiles with warm tan-ochre stones & mossy edges (matches unnamed__8 & 13)
      const rows = 8;
      const rowH = 512 / rows;
      for (let r = 0; r < rows; r++) {
        const cols = r % 2 === 0 ? 4 : 5;
        const colW = 512 / cols;
        for (let c = 0; c < cols; c++) {
          const x = c * colW + 4;
          const y = r * rowH + 4;
          const shade = ((r * 7 + c * 13) % 5) * 6;
          ctx.fillStyle = `rgb(${152 + shade}, ${126 + shade}, ${76 + Math.floor(shade / 2)})`;
          ctx.fillRect(x, y, colW - 8, rowH - 8);
          ctx.fillStyle = 'rgba(255,245,210,0.12)';
          ctx.fillRect(x, y, colW - 8, 5);
          ctx.fillStyle = 'rgba(25,20,10,0.3)';
          ctx.fillRect(x, y + rowH - 13, colW - 8, 5);
        }
      }

      // Moss patches along stone side seams
      ctx.fillStyle = 'rgba(63, 98, 18, 0.52)';
      for (let y = 0; y < 512; y += 36) {
        ctx.fillRect(0, y, 28, 22);
        ctx.fillRect(484, y + 12, 28, 24);
      }
    },
    1,
    4
  );
}

function createWoodBridgeTexture(): THREE.CanvasTexture {
  return makeTex(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = '#29170a';
      ctx.fillRect(0, 0, 512, 512);
      // Weathered brown planks with gaps (matches unnamed__10 & unnamed__16)
      for (let y = 0; y < 512; y += 32) {
        const v = (y % 96) / 3;
        ctx.fillStyle = `rgb(${102 + (v % 22)}, ${64 + (v % 14)}, ${31 + (v % 10)})`;
        ctx.fillRect(10, y + 3, 492, 25);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(10, y + 14, 492, 2);
        // Moss speckles on planks
        if ((y / 32) % 3 === 0) {
          ctx.fillStyle = 'rgba(77, 124, 15, 0.48)';
          ctx.fillRect(18 + (y % 60), y + 4, 48, 14);
        }
      }
    },
    1,
    4
  );
}

function createSwampWaterTexture(): THREE.CanvasTexture {
  return makeTex(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = '#06332e';
      ctx.fillRect(0, 0, 512, 512);
      // Caustic emerald-teal ripples (exact visual signature of unnamed__8..18)
      for (let i = 0; i < 95; i++) {
        const cx = ((i * 97) % 512);
        const cy = ((i * 173) % 512);
        const r = 18 + (i % 4) * 14;
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
        grad.addColorStop(0, 'rgba(45, 212, 191, 0.36)');
        grad.addColorStop(0.6, 'rgba(16, 185, 129, 0.16)');
        grad.addColorStop(1, 'rgba(6, 51, 46, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    6,
    18
  );
}

function createBarkMossTexture(): THREE.CanvasTexture {
  return makeTex(256, 256, (ctx) => {
    ctx.fillStyle = '#4a3219';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 14) {
      ctx.fillStyle = x % 28 === 0 ? '#362310' : '#5e4020';
      ctx.fillRect(x, 0, 8, 256);
    }
    ctx.fillStyle = 'rgba(77, 124, 15, 0.55)';
    ctx.fillRect(0, 90, 256, 48);
    ctx.fillRect(0, 185, 256, 36);
  });
}

function createDiamondCoinTexture(): THREE.CanvasTexture {
  return makeTex(128, 128, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.5, '#facc15');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // Classic Temple Run Coin Inner Red-Orange Square Frame (matches unnamed__16..18)
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 14;
    ctx.strokeRect(24, 24, 80, 80);

    ctx.fillStyle = '#fde047';
    ctx.fillRect(42, 42, 44, 44);
  });
}

function createTikiReliefTexture(): THREE.CanvasTexture {
  return makeTex(128, 256, (ctx) => {
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, 128, 256);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 108, 236);
    // Tribal Tiki Eyes & Fang Mouth (matches black/white pillar carvings in unnamed__14 & 15)
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(24, 48, 30, 22);
    ctx.fillRect(74, 48, 30, 22);
    ctx.fillRect(24, 150, 80, 34);
    ctx.fillStyle = '#1f2937';
    for (let x = 34; x < 100; x += 16) {
      ctx.fillRect(x, 150, 5, 34);
    }
  });
}

function createMilestoneSignTexture(label: string): THREE.CanvasTexture {
  return makeTex(256, 80, (ctx) => {
    ctx.fillStyle = '#5c4022';
    ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 72);
    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 42);
  });
}

// -----------------------------------------------------------------------------
// Composite 3D Explorer Character + Demon Monkey Pack
// -----------------------------------------------------------------------------

interface ExplorerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  ponytail: THREE.Mesh;
  wingsAura: THREE.Group;
}

function buildExplorerRig(charId: ExplorerId): ExplorerRig {
  const isScarlett = charId === 'scarlett';
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#f1c29b', roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: isScarlett ? '#f8fafc' : '#e7dcc8',
    roughness: 0.65,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isScarlett ? '#3f6212' : '#4a3b2c',
    roughness: 0.72,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.5 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: isScarlett ? '#d97706' : '#9a4d1a',
    roughness: 0.52,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#29170a', roughness: 0.55 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), shirtMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Explorer Crossbody Satchel / Harness
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.28), leatherMat);
  strap.position.set(0, 1.08, 0);
  strap.rotation.z = 0.62;
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.14), leatherMat);
  pouch.position.set(-0.24, 0.84, 0.06);
  bodyGroup.add(strap, pouch);

  // Head + Hair + Scarlett Ponytail
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 14), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.position.set(0, 1.57, 0.02);
  hairCap.rotation.x = 0.25;

  const ponytail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 8), hairMat);
  ponytail.position.set(0, 1.5, 0.22);
  ponytail.rotation.x = 0.85;
  ponytail.visible = isScarlett;
  bodyGroup.add(head, hairCap, ponytail);

  // Articulated Arms
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.28, 1.32, 0);
    const upperMat = isScarlett ? skinMat : shirtMat;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.26, 8), upperMat);
    upper.position.y = -0.13;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.24, 8), skinMat);
    fore.position.y = -0.12;
    elbow.add(fore);
    return { shoulder, elbow };
  };
  const leftA = makeArm(-1);
  const rightA = makeArm(1);
  bodyGroup.add(leftA.shoulder, rightA.shoulder);

  // Articulated Legs
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, 0.78, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.36, 8), pantsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.36, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.07, 0.32, 8), pantsMat);
    shin.position.y = -0.16;
    knee.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.28), bootMat);
    boot.position.set(0, -0.35, -0.04);
    boot.castShadow = true;
    knee.add(boot);
    return { hip, knee };
  };
  const leftL = makeLeg(-1);
  const rightL = makeLeg(1);
  bodyGroup.add(leftL.hip, rightL.hip);

  // Angelic Golden Shield / Resurrection Wings Aura
  const wingsAura = new THREE.Group();
  const wingMat = new THREE.MeshBasicMaterial({
    color: '#fde047',
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
  });
  const wingGeo = new THREE.PlaneGeometry(0.75, 0.45);
  const wingL = new THREE.Mesh(wingGeo, wingMat);
  wingL.position.set(-0.55, 1.15, 0.18);
  wingL.rotation.y = 0.45;
  wingL.rotation.z = 0.28;
  const wingR = new THREE.Mesh(wingGeo, wingMat);
  wingR.position.set(0.55, 1.15, 0.18);
  wingR.rotation.y = -0.45;
  wingR.rotation.z = -0.28;
  wingsAura.add(wingL, wingR);
  wingsAura.visible = false;
  root.add(wingsAura);

  return {
    root,
    bodyGroup,
    leftShoulder: leftA.shoulder,
    leftElbow: leftA.elbow,
    rightShoulder: rightA.shoulder,
    rightElbow: rightA.elbow,
    leftHip: leftL.hip,
    leftKnee: leftL.knee,
    rightHip: rightL.hip,
    rightKnee: rightL.knee,
    ponytail,
    wingsAura,
  };
}

interface DemonMonkey {
  root: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
}

function buildDemonMonkeyPack(): { group: THREE.Group; monkeys: DemonMonkey[] } {
  const group = new THREE.Group();
  const monkeys: DemonMonkey[] = [];
  const furMat = new THREE.MeshStandardMaterial({ color: '#171916', roughness: 0.92 });
  const skullMat = new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.5 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  const offsets = [
    { x: 0, z: 0, s: 1.08 },
    { x: -0.92, z: 0.55, s: 0.95 },
    { x: 0.92, z: 0.55, s: 0.95 },
  ];

  for (const off of offsets) {
    const m = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), furMat);
    torso.scale.set(1.1, 0.9, 1.25);
    torso.position.y = 0.72;
    torso.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.38), skullMat);
    head.position.set(0, 1.02, -0.34);

    [-0.1, 0.1].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
      eye.position.set(ex, 1.05, -0.53);
      m.add(eye);
    });

    const armGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.75, 6);
    const armL = new THREE.Mesh(armGeo, furMat);
    armL.position.set(-0.44, 0.65, -0.25);
    armL.rotation.x = 0.65;
    const armR = new THREE.Mesh(armGeo, furMat);
    armR.position.set(0.44, 0.65, -0.25);
    armR.rotation.x = 0.65;

    m.add(torso, head, armL, armR);
    m.scale.setScalar(off.s);
    m.position.set(off.x, 0, off.z);
    group.add(m);
    monkeys.push({ root: m, armL, armR });
  }

  return { group, monkeys };
}

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export const TempleRun3DGame: React.FC<TempleRun3DGameProps> = ({
  gameId,
  gameTitle,
  entryFee,
  multiplier,
  roundNumber,
  onWin,
  onLoss,
  onPlayAgain,
  onClose,
}) => {
  const isSequel = gameId.includes('_2');
  const mountRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const payout = Math.round(entryFee * multiplier);

  const [character, setCharacter] = useState<ExplorerId>(() =>
    isSequel ? 'scarlett' : 'guy'
  );
  const [paused, setPaused] = useState<boolean>(false);
  const pausedRef = useRef<boolean>(false);

  const gameStateRef = useRef({
    lane: 1,
    visualLane: 1,
    jumpY: 0,
    jumpVel: 0,
    slideTimer: 0,
    shieldTimer: 0,
    magnetTimer: 0,
    wingsCount: 2,
    shakeTimer: 0,
    monkeyChaseTimer: 3.6, // Opening demon-monkey chase right out of temple arch
    turnPromptDir: null as null | 'LEFT' | 'RIGHT' | 'BOTH',
    cornerAnimYaw: 0, // Smooth 90° camera/world sweep on corner turn
    dist: 0,
    coins: 0,
    coinCombo: 0,
    lastCoinAt: 0,
    meterPct: 0,
    speed: 13.0,
    spawnCooldown: 0.7,
    nextCornerDist: 165,
    nextMilestone: 250,
    nextId: 1,
    finished: false,
    elapsed: 0,
    activeCharacter: (isSequel ? 'scarlett' : 'guy') as ExplorerId,
  });

  const [hud, setHud] = useState({
    dist: 0,
    score: 0,
    coins: 0,
    meterPct: 0,
    wingsCount: 2,
    shieldActive: false,
    magnetActive: false,
    turnHint: null as null | 'LEFT' | 'RIGHT' | 'BOTH',
  });
  const [banner, setBanner] = useState<string | null>(
    'অভিশপ্ত মূর্তি চুরি হয়েছে! ডেমন বানর থেকে পালান!'
  );
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const [muted, setMutedState] = useState<boolean>(() => getIsMuted());

  const swapCharRef = useRef<((c: ExplorerId) => void) | null>(null);
  const handleTurnAttemptRef = useRef<((dir: -1 | 1) => boolean) | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setBanner(null), 2600);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) stopTempleLoop();
    else if (!gameStateRef.current.finished) startTempleLoop();
  }, [paused]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) {
      playClickSound();
      if (!pausedRef.current && !gameStateRef.current.finished) startTempleLoop();
    } else {
      stopTempleLoop();
    }
  };

  const moveOrTurn = useCallback((dir: -1 | 1) => {
    const st = gameStateRef.current;
    if (st.finished || pausedRef.current) return;
    if (handleTurnAttemptRef.current?.(dir)) return;
    const next = Math.max(0, Math.min(2, st.lane + dir));
    if (next !== st.lane) {
      st.lane = next;
      playTempleTurn();
    }
  }, []);

  const doJump = useCallback(() => {
    const st = gameStateRef.current;
    if (st.finished || pausedRef.current) return;
    if (st.jumpY <= 0.1) {
      st.jumpVel = 12.6;
      st.slideTimer = 0;
      playTempleJump();
    }
  }, []);

  const doSlide = useCallback(() => {
    const st = gameStateRef.current;
    if (st.finished || pausedRef.current) return;
    st.slideTimer = 0.65;
    if (st.jumpY > 0.1) st.jumpVel = Math.min(st.jumpVel, -15);
    playTempleSlide();
  }, []);

  const activateWings = useCallback(() => {
    const st = gameStateRef.current;
    if (st.finished || pausedRef.current || st.wingsCount <= 0 || st.shieldTimer > 0) return;
    st.wingsCount -= 1;
    st.shieldTimer = 8.0;
    playTemplePowerUp();
    setHud((h) => ({ ...h, wingsCount: st.wingsCount, shieldActive: true }));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (!gameStateRef.current.finished) setPaused((p) => !p);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moveOrTurn(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moveOrTurn(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        doJump();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        doSlide();
      } else if (e.key === ' ') {
        e.preventDefault();
        activateWings();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moveOrTurn, doJump, doSlide, activateWings]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // Opening Theme Gong + Demon Monkey Roar + Taiko Chase Loop
    playTempleOpeningTheme();
    startTempleLoop();

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = mount.clientWidth || 450;
    const height = mount.clientHeight || 720;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = _skyColor.clone();
    scene.fog = new THREE.Fog(_fogColor.clone(), 24, 92);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 130);
    camera.position.set(0, 4.15, 6.2);
    camera.lookAt(0, 1.35, -18);

    // Misty Jungle Lighting
    const hemi = new THREE.HemisphereLight('#99f6e4', '#1f2937', 0.95);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight('#fef3c7', 1.5);
    sunLight.position.set(9, 18, 12);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 55;
      sunLight.shadow.camera.left = -12;
      sunLight.shadow.camera.right = 12;
      sunLight.shadow.camera.top = 15;
      sunLight.shadow.camera.bottom = -15;
      sunLight.shadow.bias = -0.0006;
    }
    scene.add(sunLight);

    // World Pivot Group (rotates smoothly ±90° on corner turns!)
    const worldPivot = new THREE.Group();
    scene.add(worldPivot);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const stoneTex = createStoneFlagTexture();
    const woodTex = createWoodBridgeTexture();
    const waterTex = createSwampWaterTexture();
    const barkTex = createBarkMossTexture();
    const diamondCoinTex = createDiamondCoinTexture();
    const tikiTex = createTikiReliefTexture();

    const disposableTextures: THREE.Texture[] = [
      stoneTex,
      woodTex,
      waterTex,
      barkTex,
      diamondCoinTex,
      tikiTex,
    ];
    disposableTextures.forEach((t) => {
      t.anisotropy = maxAniso;
    });

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    // Expansive Emerald-Teal Swirling Swamp Water Plane
    const waterGeo = new THREE.PlaneGeometry(160, 170);
    const waterMat = new THREE.MeshStandardMaterial({
      map: waterTex,
      roughness: 0.25,
      metalness: 0.2,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(0, -1.65, -52);
    scene.add(waterMesh);
    disposableGeos.push(waterGeo);
    disposableMats.push(waterMat);

    // Shared Bridge / Scenery Materials
    const stoneFloorMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.88 });
    const stoneWallMat = new THREE.MeshStandardMaterial({ color: '#9c8353', roughness: 0.85 });
    const woodFloorMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.9 });
    const skullMat = new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.55 });
    const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92 });
    const cliffMat = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.9 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.75 });
    const tikiMat = new THREE.MeshStandardMaterial({ map: tikiTex, roughness: 0.65 });
    const fireMat = new THREE.MeshBasicMaterial({ color: '#f97316' });
    const coinRimMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      emissive: '#b45309',
      emissiveIntensity: 0.35,
      metalness: 0.8,
      roughness: 0.2,
    });
    const coinFaceMat = new THREE.MeshStandardMaterial({
      map: diamondCoinTex,
      emissive: '#ca8a04',
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.22,
    });

    disposableMats.push(
      stoneFloorMat,
      stoneWallMat,
      woodFloorMat,
      ropeMat,
      skullMat,
      barkMat,
      cliffMat,
      foliageMat,
      tikiMat,
      fireMat,
      coinRimMat,
      coinFaceMat
    );

    // -------------------------------------------------------------------------
    // 10 Scrolling Temple Bridge & Swamp Tree Chunks (inside worldPivot)
    // -------------------------------------------------------------------------
    const chunks: EnvChunk[] = [];
    const segLen = 14;
    const stoneDeckGeo = new THREE.BoxGeometry(BRIDGE_WIDTH, 0.55, segLen);
    const parapetGeo = new THREE.BoxGeometry(0.45, 0.52, segLen);
    const crenGeo = new THREE.BoxGeometry(0.52, 0.38, 1.3);
    const postGeo = new THREE.BoxGeometry(0.48, 0.88, 0.48);
    const skullGeo = new THREE.SphereGeometry(0.22, 8, 8);
    const trunkGeo = new THREE.CylinderGeometry(1.1, 2.3, 18, 9);
    const canopyGeo = new THREE.DodecahedronGeometry(3.5, 0);
    disposableGeos.push(stoneDeckGeo, parapetGeo, crenGeo, postGeo, skullGeo, trunkGeo, canopyGeo);

    for (let i = 0; i < 10; i++) {
      const group = new THREE.Group();
      const stoneBridge = new THREE.Group();
      const woodBridge = new THREE.Group();

      // Ancient Stone Bridge + Carved Parapets
      const sDeck = new THREE.Mesh(stoneDeckGeo, stoneFloorMat);
      sDeck.position.y = -0.28;
      sDeck.receiveShadow = true;
      const wallL = new THREE.Mesh(parapetGeo, stoneWallMat);
      wallL.position.set(-BRIDGE_WIDTH / 2 - 0.15, 0.22, 0);
      const wallR = new THREE.Mesh(parapetGeo, stoneWallMat);
      wallR.position.set(BRIDGE_WIDTH / 2 + 0.15, 0.22, 0);
      stoneBridge.add(sDeck, wallL, wallR);

      for (let z = -5; z <= 5; z += 3.5) {
        if ((i + Math.round(z)) % 3 !== 0) {
          const cL = new THREE.Mesh(crenGeo, stoneWallMat);
          cL.position.set(-BRIDGE_WIDTH / 2 - 0.15, 0.58, z);
          const cR = new THREE.Mesh(crenGeo, stoneWallMat);
          cR.position.set(BRIDGE_WIDTH / 2 + 0.15, 0.58, z);
          stoneBridge.add(cL, cR);
        }
      }

      // Rickety Wood Bridge + Rope-Wrapped Skull Posts (matches unnamed__10, 16, 17)
      const wDeck = new THREE.Mesh(stoneDeckGeo, woodFloorMat);
      wDeck.position.y = -0.28;
      wDeck.receiveShadow = true;
      woodBridge.add(wDeck);
      for (let z = -5; z <= 5; z += 5) {
        [-1, 1].forEach((side) => {
          const post = new THREE.Mesh(postGeo, ropeMat);
          post.position.set(side * (BRIDGE_WIDTH / 2 + 0.12), 0.36, z);
          woodBridge.add(post);
          if ((i + side) % 2 === 0) {
            const skull = new THREE.Mesh(skullGeo, skullMat);
            skull.position.set(side * (BRIDGE_WIDTH / 2 + 0.36), 0.48, z);
            woodBridge.add(skull);
          }
        });
      }
      woodBridge.visible = i % 5 === 2;
      stoneBridge.visible = !woodBridge.visible;

      // Giant Swamp Jungle Trees & Cliffs in misty water left/right
      if (i % 2 === 0) {
        const side = i % 4 === 0 ? -1 : 1;
        const tree = new THREE.Mesh(trunkGeo, barkMat);
        tree.position.set(side * (8.5 + (i % 3) * 2.5), 6.2, 0);
        const foliage = new THREE.Mesh(canopyGeo, foliageMat);
        foliage.scale.set(1.5, 0.9, 1.5);
        foliage.position.set(side * (8.2 + (i % 3) * 2.2), 13.5, 0);
        group.add(tree, foliage);
      } else {
        const cliff = new THREE.Mesh(canopyGeo, cliffMat);
        cliff.scale.set(1.6, 2.0, 1.8);
        cliff.position.set(i % 4 === 1 ? -11 : 11, 1.2, 0);
        group.add(cliff);
      }

      group.add(stoneBridge, woodBridge);
      group.position.z = 8 - i * segLen;
      worldPivot.add(group);
      chunks.push({ group, stoneBridge, woodBridge });
    }

    // -------------------------------------------------------------------------
    // Opening Ancient Temple Arch Mouth behind Runner (z = +5 -> recedes naturally!)
    // -------------------------------------------------------------------------
    const openingTempleGroup = new THREE.Group();
    const archPillarL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.2, 3.2), stoneWallMat);
    archPillarL.position.set(-2.6, 3.4, 5.2);
    const archPillarR = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.2, 3.2), stoneWallMat);
    archPillarR.position.set(2.6, 3.4, 5.2);
    const archCrown = new THREE.Mesh(new THREE.BoxGeometry(7.8, 2.6, 3.4), stoneWallMat);
    archCrown.position.set(0, 7.6, 5.2);
    const banyanRoot = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.8, 12, 8), barkMat);
    banyanRoot.position.set(-4.6, 5.2, 4.8);
    banyanRoot.rotation.z = -0.18;
    openingTempleGroup.add(archPillarL, archPillarR, archCrown, banyanRoot);
    worldPivot.add(openingTempleGroup);

    // -------------------------------------------------------------------------
    // Explorer Character + Demon Monkeys + Contact Shadow
    // -------------------------------------------------------------------------
    let runner = buildExplorerRig(gameStateRef.current.activeCharacter);
    scene.add(runner.root);

    swapCharRef.current = (nextChar: ExplorerId) => {
      if (gameStateRef.current.activeCharacter === nextChar) return;
      gameStateRef.current.activeCharacter = nextChar;
      scene.remove(runner.root);
      runner = buildExplorerRig(nextChar);
      scene.add(runner.root);
    };

    const monkeyPack = buildDemonMonkeyPack();
    monkeyPack.group.position.set(0, 0, 2.8);
    scene.add(monkeyPack.group);

    const shadowGeo = new THREE.CircleGeometry(0.45, 16);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    scene.add(contactShadow);
    disposableGeos.push(shadowGeo);
    disposableMats.push(shadowMat);

    // -------------------------------------------------------------------------
    // Obstacle & Collectible Builders
    // -------------------------------------------------------------------------
    const coinBoxGeo = new THREE.BoxGeometry(0.56, 0.56, 0.12);
    const rootCylinderGeo = new THREE.CylinderGeometry(0.48, 0.62, 4.6, 8);
    const pillarGeo = new THREE.BoxGeometry(1.15, 6.4, 1.3);
    const lintelGeo = new THREE.BoxGeometry(5.6, 1.3, 1.3);
    const signPlaneGeo = new THREE.PlaneGeometry(2.6, 0.8);
    const totemGeo = new THREE.CylinderGeometry(0.32, 0.42, 1.35, 8);
    const magnetTorGeo = new THREE.TorusGeometry(0.36, 0.11, 8, 16, Math.PI);
    const magnetRedMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#b91c1c', emissiveIntensity: 0.4 });
    disposableGeos.push(coinBoxGeo, rootCylinderGeo, pillarGeo, lintelGeo, signPlaneGeo, totemGeo, magnetTorGeo);
    disposableMats.push(magnetRedMat);

    const entities: TempleEntity[] = [];

    const spawnDiamondCoinLine = (lane: number, startZ: number, count: number, y = 0.72, stepZ = 1.95) => {
      const st = gameStateRef.current;
      for (let i = 0; i < count; i++) {
        const g = new THREE.Group();
        const mesh = new THREE.Mesh(coinBoxGeo, [
          coinRimMat,
          coinRimMat,
          coinRimMat,
          coinRimMat,
          coinFaceMat,
          coinFaceMat,
        ]);
        mesh.rotation.z = Math.PI / 4; // Iconic rotated Diamond coin!
        g.add(mesh);
        const zPos = startZ - i * stepZ;
        g.position.set((lane - 1) * LANE_WIDTH, y, zPos);
        worldPivot.add(g);
        entities.push({ id: st.nextId++, kind: 'COIN', lane, z: zPos, length: 0.6, mesh: g });
      }
    };

    const spawnMagnet = (lane: number, zPos: number) => {
      const st = gameStateRef.current;
      const g = new THREE.Group();
      const arc = new THREE.Mesh(magnetTorGeo, magnetRedMat);
      g.add(arc);
      g.position.set((lane - 1) * LANE_WIDTH, 0.9, zPos);
      worldPivot.add(g);
      entities.push({ id: st.nextId++, kind: 'MAGNET', lane, z: zPos, length: 0.8, mesh: g });
    };

    const spawnTempleEntity = (
      kind: Exclude<TempleEntityKind, 'COIN' | 'MAGNET'>,
      lane: number,
      zPos: number,
      milestone?: string
    ) => {
      const st = gameStateRef.current;
      const g = new THREE.Group();
      let length = 1.2;

      if (kind === 'LOW_ROOT') {
        const log = new THREE.Mesh(rootCylinderGeo, barkMat);
        log.rotation.z = Math.PI / 2;
        log.position.y = 0.48;
        log.castShadow = true;
        g.add(log);
        g.position.set(0, 0, zPos);
      } else if (kind === 'HIGH_BRANCH') {
        const sideL = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 3.2, 7), barkMat);
        sideL.position.set(-2.2, 1.5, 0);
        const arch = new THREE.Mesh(rootCylinderGeo, barkMat);
        arch.rotation.z = Math.PI / 2;
        arch.position.set(0, 1.95, 0);
        arch.castShadow = true;
        const sideR = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 3.2, 7), barkMat);
        sideR.position.set(2.2, 1.5, 0);
        g.add(sideL, arch, sideR);
        g.position.set(0, 0, zPos);
      } else if (kind === 'GAP') {
        // Dark emerald water pit visually overlaid cleanly over bridge plane
        const pit = new THREE.Mesh(new THREE.PlaneGeometry(BRIDGE_WIDTH + 0.9, 3.5), waterMat);
        pit.rotation.x = -Math.PI / 2;
        pit.position.y = 0.03;
        g.add(pit);
        g.position.set(0, 0, zPos);
        length = 3.2;
      } else if (kind === 'FIRE_TOTEM') {
        const base = new THREE.Mesh(totemGeo, stoneWallMat);
        base.position.y = 0.68;
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 8), fireMat);
        flame.position.y = 1.65;
        g.add(base, flame);
        g.position.set((lane - 1) * LANE_WIDTH, 0, zPos);
      } else if (kind === 'PILLAR_GATE') {
        // Iconic Carved Stone Temple Pillars Gate + 250m/500m Plaque (matches unnamed__14 & 15)
        const pL = new THREE.Mesh(pillarGeo, stoneWallMat);
        pL.position.set(-2.15, 3.0, 0);
        const pR = new THREE.Mesh(pillarGeo, stoneWallMat);
        pR.position.set(2.15, 3.0, 0);
        const reliefL = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.85), tikiMat);
        reliefL.position.set(-1.56, 2.7, 0.02);
        reliefL.rotation.y = Math.PI / 2;
        const reliefR = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.85), tikiMat);
        reliefR.position.set(1.56, 2.7, 0.02);
        reliefR.rotation.y = -Math.PI / 2;
        const lintel = new THREE.Mesh(lintelGeo, stoneWallMat);
        lintel.position.set(0, 6.2, 0);
        g.add(pL, pR, reliefL, reliefR, lintel);

        if (milestone) {
          const mTex = createMilestoneSignTexture(milestone);
          disposableTextures.push(mTex);
          const mMat = new THREE.MeshBasicMaterial({ map: mTex });
          disposableMats.push(mMat);
          const sign = new THREE.Mesh(signPlaneGeo, mMat);
          sign.position.set(0, 5.15, 0.72);
          g.add(sign);
        }
        g.position.set(0, 0, zPos);
      } else {
        // CORNER_LEFT, CORNER_RIGHT, CORNER_T (matches unnamed__14 & unnamed__16)
        const sideDeckGeo = new THREE.BoxGeometry(16, 0.56, BRIDGE_WIDTH);
        const sideWallGeo = new THREE.BoxGeometry(16, 0.55, 0.45);
        disposableGeos.push(sideDeckGeo, sideWallGeo);

        const endWall = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_WIDTH + 0.9, 1.35, 0.65), stoneWallMat);
        endWall.position.set(0, 0.55, -BRIDGE_WIDTH / 2 - 0.35);
        g.add(endWall);

        if (kind === 'CORNER_LEFT' || kind === 'CORNER_T') {
          const armL = new THREE.Mesh(sideDeckGeo, stoneFloorMat);
          armL.position.set(-8 - BRIDGE_WIDTH / 2 + 0.4, -0.26, 0);
          const wL = new THREE.Mesh(sideWallGeo, stoneWallMat);
          wL.position.set(-8 - BRIDGE_WIDTH / 2, 0.25, -BRIDGE_WIDTH / 2 - 0.15);
          g.add(armL, wL);
        }
        if (kind === 'CORNER_RIGHT' || kind === 'CORNER_T') {
          const armR = new THREE.Mesh(sideDeckGeo, stoneFloorMat);
          armR.position.set(8 + BRIDGE_WIDTH / 2 - 0.4, -0.26, 0);
          const wR = new THREE.Mesh(sideWallGeo, stoneWallMat);
          wR.position.set(8 + BRIDGE_WIDTH / 2, 0.25, -BRIDGE_WIDTH / 2 - 0.15);
          g.add(armR, wR);
        }
        g.position.set(0, 0, zPos);
        length = BRIDGE_WIDTH;
      }

      worldPivot.add(g);
      entities.push({
        id: st.nextId++,
        kind,
        lane,
        z: zPos,
        length,
        milestoneLabel: milestone,
        mesh: g,
      });
    };

    // Handle 90° Corner Turn Logic when player swipes Left/Right near a junction
    handleTurnAttemptRef.current = (dir: -1 | 1): boolean => {
      const st = gameStateRef.current;
      const corner = entities.find(
        (e) =>
          !e.resolved &&
          (e.kind === 'CORNER_LEFT' || e.kind === 'CORNER_RIGHT' || e.kind === 'CORNER_T') &&
          e.z >= -9.5 &&
          e.z <= 2.2
      );
      if (!corner) return false;

      const validLeft = corner.kind === 'CORNER_LEFT' || corner.kind === 'CORNER_T';
      const validRight = corner.kind === 'CORNER_RIGHT' || corner.kind === 'CORNER_T';
      if ((dir === -1 && validLeft) || (dir === 1 && validRight)) {
        corner.resolved = true;
        corner.mesh.visible = false;
        st.cornerAnimYaw = dir * (Math.PI / 2); // Smooth 90° camera whip!
        st.turnPromptDir = null;
        st.lane = 1;
        playTempleTurn();
        // Clear any obstacles queued tightly right past the corner so turn is clean
        for (const ent of entities) {
          if (ent !== corner && ent.z < corner.z + 3 && ent.z > corner.z - 16) {
            ent.resolved = true;
            ent.mesh.visible = false;
          }
        }
        spawnDiamondCoinLine(1, -24, 6);
        return true;
      }
      return false;
    };

    // Wave Spawner
    const spawnWave = () => {
      const st = gameStateRef.current;
      const baseZ = -86;

      // Trigger scenic 90° Corner roughly every ~165m!
      if (st.dist >= st.nextCornerDist && st.dist < TARGET_DIST - 80) {
        st.nextCornerDist += 150 + Math.random() * 55;
        const cornerRoll = Math.random();
        const kind: TempleEntityKind =
          cornerRoll < 0.36 ? 'CORNER_LEFT' : cornerRoll < 0.72 ? 'CORNER_RIGHT' : 'CORNER_T';
        spawnTempleEntity(kind, 1, baseZ);
        spawnDiamondCoinLine(1, baseZ + 12, 4);
        st.spawnCooldown = 1.65;
        return;
      }

      // Distance Milestone Stone Pillar Gates (250m, 500m, 750m, 1000m)
      if (st.dist >= st.nextMilestone - 75 && st.nextMilestone <= 1000) {
        spawnTempleEntity('PILLAR_GATE', 1, baseZ, `${st.nextMilestone}m`);
        st.nextMilestone += 250;
      }

      const lane = Math.floor(Math.random() * 3);
      const roll = Math.random();

      if (roll < 0.25) {
        spawnDiamondCoinLine(lane, baseZ, 6);
        if (Math.random() < 0.14 && st.magnetTimer <= 0) spawnMagnet((lane + 1) % 3, baseZ - 4);
      } else if (roll < 0.48) {
        spawnTempleEntity('LOW_ROOT', 1, baseZ);
        spawnDiamondCoinLine(lane, baseZ - 3, 4);
      } else if (roll < 0.7) {
        spawnTempleEntity('HIGH_BRANCH', 1, baseZ);
        spawnDiamondCoinLine(1, baseZ - 2, 4, 0.45);
      } else if (roll < 0.85) {
        spawnTempleEntity('GAP', 1, baseZ);
      } else {
        spawnTempleEntity('FIRE_TOTEM', lane, baseZ);
        spawnDiamondCoinLine((lane + 1) % 3, baseZ, 4);
      }

      const paceFactor = Math.min(0.45, st.dist / 2600);
      st.spawnCooldown = Math.max(0.72, 1.28 - paceFactor + Math.random() * 0.26);
    };

    const handleHazardHit = (ent: TempleEntity, isFatalWall = false): boolean => {
      const st = gameStateRef.current;
      if (st.shieldTimer > 0 && !isFatalWall) {
        st.shieldTimer = 0;
        st.shakeTimer = 0.35;
        st.monkeyChaseTimer = 2.8;
        ent.resolved = true;
        ent.mesh.visible = false;
        playTempleCrash(false);
        return false;
      }
      st.finished = true;
      st.shakeTimer = 0.45;
      st.monkeyChaseTimer = 2.0;
      stopTempleLoop();
      playTempleCrash(true);
      setResult('LOSS');
      onLoss();
      return true;
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let prevMs = performance.now();
    let frameId = 0;
    let hudAccum = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - prevMs) / 1000));
      prevMs = now;
      const dt = pausedRef.current ? 0 : rawDt;

      const st = gameStateRef.current;

      if (!st.finished && !pausedRef.current) {
        st.elapsed += dt;

        // Progressive speed ramp from 13.0 -> 26.5 m/s
        const targetSpeed = 13.0 + Math.min(1, st.dist / TARGET_DIST) * 13.5;
        const rampIn = Math.min(1, st.elapsed / 1.3);
        st.speed = THREE.MathUtils.damp(st.speed, targetSpeed * (0.72 + 0.28 * rampIn), 2.5, dt);

        st.dist += st.speed * dt;
        stoneTex.offset.y -= st.speed * dt * 0.09;
        woodTex.offset.y -= st.speed * dt * 0.09;
        waterTex.offset.y -= st.speed * dt * 0.05;
        waterTex.offset.x = Math.sin(st.elapsed * 0.4) * 0.08;

        // Opening Temple Arch recedes naturally behind runner
        if (openingTempleGroup.visible) {
          openingTempleGroup.position.z += st.speed * dt;
          if (openingTempleGroup.position.z > 22) openingTempleGroup.visible = false;
        }

        // Scroll bridge chunks
        for (let i = 0; i < chunks.length; i++) {
          const ch = chunks[i];
          ch.group.position.z += st.speed * dt;
          if (ch.group.position.z > 14) {
            ch.group.position.z -= chunks.length * segLen;
            // Alternate stone & wood skull bridges periodically (matches unnamed__10, 16, 17)
            const isWood = Math.floor(st.dist / 95) % 3 === 1;
            ch.woodBridge.visible = isWood;
            ch.stoneBridge.visible = !isWood;
          }
        }

        // Smooth camera whip back to 0 after 90° turn
        if (Math.abs(st.cornerAnimYaw) > 0.002) {
          st.cornerAnimYaw = THREE.MathUtils.damp(st.cornerAnimYaw, 0, 11, dt);
        } else {
          st.cornerAnimYaw = 0;
        }
        worldPivot.rotation.y = st.cornerAnimYaw;

        st.visualLane = THREE.MathUtils.damp(st.visualLane, st.lane, 14, dt);
        if (st.slideTimer > 0) st.slideTimer = Math.max(0, st.slideTimer - dt);
        if (st.shieldTimer > 0) st.shieldTimer = Math.max(0, st.shieldTimer - dt);
        if (st.magnetTimer > 0) st.magnetTimer = Math.max(0, st.magnetTimer - dt);
        if (st.shakeTimer > 0) st.shakeTimer = Math.max(0, st.shakeTimer - dt);
        if (st.monkeyChaseTimer > 0) st.monkeyChaseTimer = Math.max(0, st.monkeyChaseTimer - dt);

        st.spawnCooldown -= dt;
        if (st.spawnCooldown <= 0 && st.dist < TARGET_DIST - 55) {
          spawnWave();
        }

        // Move & check collisions
        let activeTurnHint: null | 'LEFT' | 'RIGHT' | 'BOTH' = null;
        for (const ent of entities) {
          if (ent.resolved) continue;
          ent.z += st.speed * dt;
          ent.mesh.position.z = ent.z;

          if (ent.kind === 'COIN') {
            ent.mesh.rotation.y += dt * 4.5;
            if (st.magnetTimer > 0 && ent.z > -16 && ent.z < 2.0) {
              ent.lane = THREE.MathUtils.damp(ent.lane, st.visualLane, 10, dt);
              ent.mesh.position.x = (ent.lane - 1) * LANE_WIDTH;
              ent.mesh.position.y = THREE.MathUtils.damp(ent.mesh.position.y, st.jumpY + 0.75, 10, dt);
            }
            const dy = Math.abs(ent.mesh.position.y - (st.jumpY + 0.75));
            if (Math.abs(ent.z) < 0.95 && Math.abs(ent.lane - st.visualLane) < 0.75 && dy < 1.35) {
              ent.resolved = true;
              ent.mesh.visible = false;
              st.coins += 1;
              st.meterPct = Math.min(100, st.meterPct + 4);
              if (st.elapsed - st.lastCoinAt < 0.5) st.coinCombo += 1;
              else st.coinCombo = 0;
              st.lastCoinAt = st.elapsed;
              playTempleCoin(st.coinCombo);
            }
          } else if (ent.kind === 'MAGNET') {
            ent.mesh.rotation.y += dt * 3.0;
            if (Math.abs(ent.z) < 1.0 && Math.abs(ent.lane - st.visualLane) < 0.7) {
              ent.resolved = true;
              ent.mesh.visible = false;
              st.magnetTimer = 8.0;
              playTemplePowerUp();
            }
          } else if (ent.kind === 'LOW_ROOT') {
            if (Math.abs(ent.z) < 0.65 && st.jumpY < 0.85) {
              if (handleHazardHit(ent)) break;
            }
          } else if (ent.kind === 'HIGH_BRANCH') {
            if (Math.abs(ent.z) < 0.65 && st.slideTimer <= 0 && st.jumpY < 1.65) {
              if (handleHazardHit(ent)) break;
            }
          } else if (ent.kind === 'GAP') {
            if (Math.abs(ent.z) < 1.05 && st.jumpY < 0.45) {
              if (handleHazardHit(ent)) break;
            }
          } else if (ent.kind === 'FIRE_TOTEM') {
            if (Math.abs(ent.z) < 0.6 && Math.abs(ent.lane - st.visualLane) < 0.48 && st.jumpY < 1.1) {
              if (handleHazardHit(ent)) break;
            }
          } else if (ent.kind === 'CORNER_LEFT' || ent.kind === 'CORNER_RIGHT' || ent.kind === 'CORNER_T') {
            if (ent.z >= -12 && ent.z < 1.4) {
              activeTurnHint =
                ent.kind === 'CORNER_LEFT' ? 'LEFT' : ent.kind === 'CORNER_RIGHT' ? 'RIGHT' : 'BOTH';
            }
            // Missed turn past the end wall -> auto-rescue if Wings active, else crash!
            if (ent.z > 1.5) {
              if (st.shieldTimer > 0 || st.wingsCount > 0) {
                if (st.shieldTimer > 0) st.shieldTimer = 0;
                else st.wingsCount -= 1;
                ent.resolved = true;
                ent.mesh.visible = false;
                st.cornerAnimYaw = (ent.kind === 'CORNER_RIGHT' ? 1 : -1) * (Math.PI / 2);
                playTempleCrash(false);
              } else {
                if (handleHazardHit(ent, true)) break;
              }
            }
          }
        }
        st.turnPromptDir = activeTurnHint;

        // Cleanup past entities
        for (let i = entities.length - 1; i >= 0; i--) {
          const e = entities[i];
          if (e.resolved || e.z > 14 + e.length) {
            worldPivot.remove(e.mesh);
            entities.splice(i, 1);
          }
        }

        // Jump Physics
        if (st.jumpY > 0 || st.jumpVel > 0) {
          st.jumpY += st.jumpVel * dt;
          st.jumpVel -= 34 * dt;
          if (st.jumpY <= 0) {
            st.jumpY = 0;
            st.jumpVel = 0;
          }
        }

        // Runner Pose & Temple Run Animations (Sprint, V-Arm Jump, Baseball Slide)
        const rx = (st.visualLane - 1) * LANE_WIDTH;
        const inAir = st.jumpY > 0.08;
        runner.root.position.set(rx, st.jumpY, 0);
        runner.root.rotation.z = (st.visualLane - st.lane) * 0.25;
        runner.wingsAura.visible = st.shieldTimer > 0;

        contactShadow.position.set(rx, 0.02, 0);
        const sScale = Math.max(0.42, 1 - st.jumpY * 0.18);
        contactShadow.scale.set(sScale, sScale, 1);

        if (st.slideTimer > 0) {
          // Baseball slide under branch
          runner.bodyGroup.position.y = 0.22;
          runner.bodyGroup.rotation.x = 1.05;
          runner.leftHip.rotation.x = -1.2;
          runner.rightHip.rotation.x = -0.95;
          runner.leftKnee.rotation.x = 0.2;
          runner.rightKnee.rotation.x = 0.9;
          runner.leftShoulder.rotation.z = -0.8;
          runner.rightShoulder.rotation.z = 0.8;
        } else if (inAir) {
          // Iconic Temple Run V-arm spread Jump (matches unnamed__9 & unnamed__18!)
          runner.bodyGroup.position.y = 0;
          runner.bodyGroup.rotation.x = 0.05;
          runner.leftShoulder.rotation.z = -2.35;
          runner.rightShoulder.rotation.z = 2.35;
          runner.leftShoulder.rotation.x = 0;
          runner.rightShoulder.rotation.x = 0;
          runner.leftElbow.rotation.x = -0.2;
          runner.rightElbow.rotation.x = -0.2;
          runner.leftHip.rotation.x = -0.55;
          runner.leftKnee.rotation.x = 0.95;
          runner.rightHip.rotation.x = 0.25;
          runner.rightKnee.rotation.x = 0.65;
        } else {
          // Energetic jungle explorer sprint stride
          const cycle = st.elapsed * st.speed * 1.05;
          const s = Math.sin(cycle);
          runner.bodyGroup.position.y = Math.abs(Math.cos(cycle)) * 0.06;
          runner.bodyGroup.rotation.x = 0.16;
          runner.leftShoulder.rotation.z = -0.2;
          runner.rightShoulder.rotation.z = 0.2;
          runner.leftShoulder.rotation.x = -s * 0.88;
          runner.rightShoulder.rotation.x = s * 0.88;
          runner.leftElbow.rotation.x = -0.95;
          runner.rightElbow.rotation.x = -0.95;
          runner.leftHip.rotation.x = s * 0.92;
          runner.rightHip.rotation.x = -s * 0.92;
          runner.leftKnee.rotation.x = Math.max(0.1, -s * 1.15 + 0.35);
          runner.rightKnee.rotation.x = Math.max(0.1, s * 1.15 + 0.35);
        }
        runner.ponytail.rotation.x = 0.8 + Math.sin(st.elapsed * 14) * 0.2;

        // Demon Monkey Pack Chase (right behind during first 3.6s & on stumbles!)
        const targetMz =
          st.monkeyChaseTimer > 0 ? THREE.MathUtils.lerp(2.75, 5.4, 1 - st.monkeyChaseTimer / 3.6) : 13.0;
        monkeyPack.group.position.z = THREE.MathUtils.damp(monkeyPack.group.position.z, targetMz, 3.8, dt);
        monkeyPack.group.position.x = THREE.MathUtils.damp(monkeyPack.group.position.x, rx * 0.78, 5, dt);
        monkeyPack.group.visible = monkeyPack.group.position.z < 11.2;
        if (monkeyPack.group.visible) {
          monkeyPack.monkeys.forEach((m, idx) => {
            const p = Math.sin(st.elapsed * 14 + idx * 1.4);
            m.root.position.y = Math.abs(p) * 0.22;
            m.armL.rotation.x = 0.55 + p * 0.45;
            m.armR.rotation.x = 0.55 - p * 0.45;
          });
        }

        // Camera opening sweep -> tight chase cam
        const introT = Math.min(1, st.elapsed / 1.9);
        const ease = 1 - Math.pow(1 - introT, 3);
        const shakeX = st.shakeTimer > 0 ? (Math.random() - 0.5) * 0.4 : 0;
        const shakeY = st.shakeTimer > 0 ? (Math.random() - 0.5) * 0.3 : 0;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, rx * 0.42, 8, dt) + shakeX;
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 4.1 + st.jumpY * 0.38, 7, dt) + shakeY;
        camera.position.z = THREE.MathUtils.lerp(7.5, 5.9, ease);
        camera.lookAt(rx * 0.16, 1.25 + st.jumpY * 0.2, -18);

        // Win Check
        if (!st.finished && st.dist >= TARGET_DIST) {
          st.dist = TARGET_DIST;
          st.finished = true;
          stopTempleLoop();
          playSuccessSound();
          try {
            confetti({ particleCount: 120, spread: 80, origin: { y: 0.65 } });
          } catch {}
          setResult('WIN');
          onWin(payout);
        }

        hudAccum += dt;
        if (hudAccum >= 0.08 || st.finished) {
          hudAccum = 0;
          setHud({
            dist: Math.min(TARGET_DIST, Math.floor(st.dist)),
            score: Math.floor(st.dist * 18 + st.coins * 25),
            coins: st.coins,
            meterPct: st.meterPct,
            wingsCount: st.wingsCount,
            shieldActive: st.shieldTimer > 0,
            magnetActive: st.magnetTimer > 0,
            turnHint: st.turnPromptDir,
          });
        }
      }

      renderer.render(scene, camera);

      if (!st.finished || st.shakeTimer > 0) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 450;
      const h = mount.clientHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      stopTempleLoop();
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      disposableTextures.forEach((t) => t.dispose());
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
    };
  }, [roundNumber, payout, onLoss, onWin]);

  const handleTouchStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleTouchEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.hypot(dx, dy) < 16) {
      const now = performance.now();
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0;
        activateWings();
      } else {
        lastTapRef.current = now;
        doJump();
      }
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) moveOrTurn(dx > 0 ? 1 : -1);
    else if (dy < 0) doJump();
    else doSlide();
  };

  const progressPct = Math.min(100, (hud.dist / TARGET_DIST) * 100);

  return (
    <div className="w-full h-full bg-[#0d2220] relative overflow-hidden select-none">
      {/* 3D WebGL Temple Viewport */}
      <div
        ref={mountRef}
        onPointerDown={handleTouchStart}
        onPointerUp={handleTouchEnd}
        className="w-full h-full touch-none cursor-pointer"
      />

      {/* Top Jungle Vines Framing Overlay (matches screenshots unnamed__8..18) */}
      <svg
        viewBox="0 0 400 36"
        preserveAspectRatio="none"
        className="absolute top-0 inset-x-0 w-full h-8 pointer-events-none z-10 opacity-85"
        aria-hidden="true"
      >
        <path
          d="M0,0 Q35,28 78,4 Q120,32 175,6 Q220,28 280,5 Q335,34 400,4"
          fill="none"
          stroke="#14532d"
          strokeWidth="4.5"
        />
        <path
          d="M20,0 Q65,24 115,3 Q180,26 245,8 Q310,25 385,2"
          fill="none"
          stroke="#166534"
          strokeWidth="2.5"
        />
      </svg>

      {/* Authentic Temple Run Carved Stone HUD */}
      <div className="absolute top-2.5 inset-x-2.5 max-w-xl mx-auto z-20 pointer-events-none flex items-start justify-between gap-2">
        {/* Top-Left: Vertical Golden Power Meter + Mute */}
        <div className="flex items-start gap-2 pointer-events-auto">
          <div className="bg-stone-900/90 border-2 border-amber-600/80 rounded-xl p-1.5 shadow-xl flex flex-col items-center gap-1">
            <div className="w-5 h-5 rounded-full bg-amber-400 border border-amber-200 flex items-center justify-center text-[10px] font-black text-amber-950">
              ★
            </div>
            <div className="w-2.5 h-14 bg-stone-950 rounded-full overflow-hidden flex flex-col justify-end border border-amber-700/60">
              <div
                className="w-full bg-gradient-to-t from-amber-600 via-yellow-400 to-amber-200 transition-all duration-150"
                style={{ height: `${hud.meterPct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            aria-label="Toggle Sound"
            className="p-2 rounded-xl bg-stone-900/90 border border-amber-500/50 text-amber-300 cursor-pointer shadow-lg"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
        </div>

        {/* Center Compact Progress Strip */}
        <div className="flex-1 max-w-[200px] bg-stone-950/85 border border-amber-500/45 rounded-xl px-2.5 py-1 shadow-md">
          <div className="flex items-center justify-between text-[10px] font-black text-amber-200">
            <span>{hud.dist}m / {TARGET_DIST}m</span>
            <span className="text-emerald-300">৳{payout}</span>
          </div>
          <div className="h-1.5 bg-stone-800 rounded-full overflow-hidden mt-1">
            <div className="h-full bg-gradient-to-r from-amber-500 to-emerald-400" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {/* Top-Right: Carved Stone Score & Diamond Coin Plaque */}
        <div className="bg-stone-900/92 border-2 border-amber-600/85 rounded-xl px-3 py-1.5 shadow-xl text-right">
          <div className="text-base sm:text-lg font-black font-serif tracking-wider text-amber-300 leading-none tabular-nums">
            {String(hud.score).padStart(6, '0')}
          </div>
          <div className="flex items-center justify-end gap-1 mt-1 text-xs font-black text-amber-100 tabular-nums">
            {hud.magnetActive && <Magnet className="w-3 h-3 text-rose-400" />}
            <span>{hud.coins}</span>
            <span className="text-amber-400">◆</span>
          </div>
        </div>
      </div>

      {/* Turn Direction Hint at 90° Corners */}
      {hud.turnHint && !result && !paused && (
        <div className="absolute top-28 inset-x-4 flex justify-center z-20 pointer-events-none">
          <div className="bg-amber-950/92 border-2 border-amber-400 text-amber-200 px-4 py-1.5 rounded-xl text-xs font-black shadow-2xl">
            {hud.turnHint === 'LEFT'
              ? '⬅️ বামে ঘুরুন!'
              : hud.turnHint === 'RIGHT'
                ? '➡️ ডানে ঘুরুন!'
                : '⬅️ / ➡️ যেকোনো দিকে ঘুরুন!'}
          </div>
        </div>
      )}

      {/* Opening Chase Theme Crest & Alert right after paying Entry Fee */}
      {banner && !result && !paused && (
        <div className="absolute top-20 inset-x-4 flex flex-col items-center gap-1.5 z-20 pointer-events-none">
          <div className="px-4 py-1 rounded-xl bg-stone-950/90 border-2 border-amber-500 shadow-2xl text-center">
            <div
              className="text-lg sm:text-xl font-black font-serif tracking-wider text-amber-400 leading-tight"
              style={{ textShadow: '0 2px 0 #451a03' }}
            >
              TEMPLE RUN
            </div>
            <div className="text-[11px] font-black text-emerald-300">
              {banner}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Controls Dock + Golden Idol Pause Button (matches unnamed__8..18 bottom-right) */}
      {!result && !paused && (
        <div className="absolute bottom-4 inset-x-3 max-w-xl mx-auto flex items-center justify-between gap-2 z-20">
          <button
            type="button"
            disabled={hud.wingsCount <= 0 || hud.shieldActive}
            onClick={activateWings}
            className={`px-3 py-2.5 rounded-2xl border-2 font-black text-xs flex items-center gap-1.5 shadow-xl cursor-pointer active:scale-95 ${
              hud.shieldActive
                ? 'bg-amber-500 border-white text-stone-950'
                : 'bg-stone-900/90 border-amber-500/75 text-amber-300 disabled:opacity-40'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>উইংস ×{hud.wingsCount}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => moveOrTurn(-1)}
              className="w-11 h-11 rounded-2xl bg-stone-900/90 border border-amber-500/40 text-amber-100 flex items-center justify-center cursor-pointer active:scale-90"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={doJump}
              className="w-11 h-11 rounded-2xl bg-emerald-700 border border-amber-300/60 text-white flex items-center justify-center cursor-pointer active:scale-90"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={doSlide}
              className="w-11 h-11 rounded-2xl bg-amber-600 border border-amber-200/60 text-white flex items-center justify-center cursor-pointer active:scale-90"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => moveOrTurn(1)}
              className="w-11 h-11 rounded-2xl bg-stone-900/90 border border-amber-500/40 text-amber-100 flex items-center justify-center cursor-pointer active:scale-90"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              playClickSound();
              setPaused(true);
            }}
            aria-label="Pause Game"
            className="w-11 h-11 rounded-xl bg-gradient-to-b from-amber-400 via-amber-500 to-amber-700 border-2 border-amber-200 shadow-lg flex items-center justify-center text-stone-950 cursor-pointer active:scale-95"
          >
            <Pause className="w-5 h-5 fill-stone-950" />
          </button>
        </div>
      )}

      {/* Pause Modal + Guy Dangerous / Scarlett Fox Toggle */}
      {paused && !result && (
        <div className="fixed inset-0 z-40 bg-stone-950/88 flex items-center justify-center p-5">
          <div className="bg-stone-900 border-2 border-amber-500 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl text-amber-50">
            <div className="text-xl font-black text-amber-400">খেলা বিরতি (PAUSED)</div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-stone-300">এক্সপ্লোরার নির্বাচন করুন:</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCharacter('guy');
                    playClickSound();
                    swapCharRef.current?.('guy');
                  }}
                  className={`py-2.5 rounded-xl text-xs font-black border-2 cursor-pointer ${
                    character === 'guy'
                      ? 'bg-amber-500 border-amber-200 text-stone-950'
                      : 'bg-stone-800 border-stone-700 text-stone-300'
                  }`}
                >
                  🤠 Guy Dangerous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCharacter('scarlett');
                    playClickSound();
                    swapCharRef.current?.('scarlett');
                  }}
                  className={`py-2.5 rounded-xl text-xs font-black border-2 cursor-pointer ${
                    character === 'scarlett'
                      ? 'bg-emerald-600 border-emerald-200 text-white'
                      : 'bg-stone-800 border-stone-700 text-stone-300'
                  }`}
                >
                  🎒 Scarlett Fox
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setPaused(false);
                }}
                className="w-full py-3 bg-[#36AB33] hover:brightness-110 text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>খেলা চালিয়ে যান</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopTempleLoop();
                  onClose();
                }}
                className="w-full py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>লবিতে ফিরুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Result Modal */}
      {result && (
        <div className="fixed inset-0 z-50 bg-stone-950/90 flex items-center justify-center p-5">
          <div className="bg-stone-900 border-2 border-amber-500 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl text-amber-50">
            <div className="text-4xl">{result === 'WIN' ? '🗿🏆' : '🐒💥'}</div>
            <div className={`text-2xl font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN' ? `মন্দির থেকে মুক্তি! +৳${payout}` : `ডেমন বানর ধরে ফেলেছে! (${hud.dist}m)`}
            </div>
            <p className="text-sm font-bold text-stone-300">
              স্কোর: {String(hud.score).padStart(6, '0')} · দূরত্ব: {hud.dist}m / {TARGET_DIST}m · কয়েন: {hud.coins}
            </p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={onPlayAgain}
                className="px-5 py-3 bg-[#36AB33] text-white font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>নতুন দৌড়</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 bg-stone-800 text-stone-200 font-bold rounded-xl text-xs cursor-pointer"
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
