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
  Star,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  playClickSound,
  playSuccessSound,
  getIsMuted,
  setMuted,
} from '../../utils/audio';
import {
  playSubwayOpeningTheme,
  playSubwayCoin,
  playSubwaySwipe,
  playSubwayJump,
  playSubwayRoll,
  playSubwayBoardOn,
  playSubwayBoardBreak,
  playSubwayCrash,
  startSubwayLoop,
  stopSubwayLoop,
} from '../../utils/subwayAudio';

interface SubwayRunner3DGameProps {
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

type CharacterId = 'jake' | 'tricky';
type ObjKind = 'COIN' | 'TRAIN' | 'CARGO' | 'HURDLE_LOW' | 'GATE_HIGH' | 'MAGNET';

interface WorldEntity {
  id: number;
  kind: ObjKind;
  lane: number;
  targetLane: number;
  z: number;
  length: number;
  hasRamp?: boolean;
  moving?: boolean;
  collected?: boolean;
  mesh: THREE.Group;
}

interface SceneryChunk {
  group: THREE.Group;
  stage1Group: THREE.Group;
  stage2Group: THREE.Group;
  stage3Group: THREE.Group;
}

const STAGE_1_END = 350;
const STAGE_2_END = 800;
const STAGE_3_END = 1300;

const LANE_WIDTH = 2.68;
const TRAIN_HEIGHT = 2.48;
const TRAIN_LENGTH = 9.4;
const CARGO_HEIGHT = 2.15;
const RAMP_LENGTH = 3.35;

// Reusable module-level math objects (zero per-frame allocations)
const _colorA = new THREE.Color();
const _skyStage1 = new THREE.Color('#38bdf8'); // Festive Jaipur daylight sky
const _skyStage2 = new THREE.Color('#60a5fa'); // Canyon / Harbor crisp sky
const _skyStage3 = new THREE.Color('#1e1b4b'); // Tokyo Neon night indigo sky
const _fogStage1 = new THREE.Color('#bae6fd');
const _fogStage2 = new THREE.Color('#93c5fd');
const _fogStage3 = new THREE.Color('#312e81');

// -----------------------------------------------------------------------------
// Procedural Canvas Textures (sRGB, crisp graphic details)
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
    tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

function createTrackBedTexture(
  baseHex: string,
  stoneHex: string,
  sleeperHex: string,
  dividerColor: string
): THREE.CanvasTexture {
  return makeTex(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle paved brick/ballast rows
      ctx.fillStyle = stoneHex;
      for (let y = 0; y < 512; y += 32) {
        ctx.fillRect(0, y, 512, 3);
      }
      for (let i = 0; i < 1200; i++) {
        const gx = (i * 73) % 512;
        const gy = (i * 137) % 512;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.16)';
        ctx.fillRect(gx, gy, 4, 3);
      }

      // 3-lane timber/concrete sleepers
      const laneCenters = [100, 256, 412];
      for (let y = 0; y < 512; y += 56) {
        for (const cx of laneCenters) {
          ctx.fillStyle = sleeperHex;
          ctx.fillRect(cx - 58, y + 14, 116, 18);
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.fillRect(cx - 58, y + 30, 116, 4);
        }
      }

      // Subtle lane separation curbing
      ctx.fillStyle = dividerColor;
      ctx.fillRect(175, 0, 6, 512);
      ctx.fillRect(331, 0, 6, 512);
    },
    1,
    14
  );
}

function createStripedBarrierTexture(): THREE.CanvasTexture {
  return makeTex(256, 64, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#ef4444';
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 24, 0);
      ctx.lineTo(x + 48, 64);
      ctx.lineTo(x + 24, 64);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 6);
    ctx.fillRect(0, 58, 256, 6);
  });
}

function createCoinStarTexture(): THREE.CanvasTexture {
  return makeTex(128, 128, (ctx) => {
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.65, '#facc15');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // Inner recessed coin ring
    ctx.beginPath();
    ctx.arc(64, 64, 50, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#b45309';
    ctx.stroke();

    // 5-Point Gold Star Emblem
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 34 : 15;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#fef9c3';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#b45309';
    ctx.stroke();
  });
}

function createGraffitiTexture(): THREE.CanvasTexture {
  return makeTex(128, 128, (ctx) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.ellipse(64, 68, 48, 30, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SUB', 64, 62);
    ctx.fillStyle = '#ea580c';
    ctx.fillText('SURF', 64, 92);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeText('SUB', 64, 62);
  });
}

function createRampTexture(): THREE.CanvasTexture {
  return makeTex(128, 256, (ctx) => {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, 0, 10, 256);
    ctx.fillRect(118, 0, 10, 256);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 10;
    for (let y = 36; y < 240; y += 52) {
      ctx.beginPath();
      ctx.moveTo(26, y + 20);
      ctx.lineTo(64, y);
      ctx.lineTo(102, y + 20);
      ctx.stroke();
    }
  });
}

function createTrainSideTexture(bodyHex: string, stripeHex: string): THREE.CanvasTexture {
  return makeTex(512, 128, (ctx) => {
    ctx.fillStyle = bodyHex;
    ctx.fillRect(0, 0, 512, 128);
    // Top subtle roof shadow + bottom metallic band
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillStyle = stripeHex;
    ctx.fillRect(0, 74, 512, 16);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 110, 512, 18);

    // Doors + Windows alternating
    for (let i = 0; i < 4; i++) {
      const bx = 18 + i * 124;
      // Double door frame
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.fillRect(bx, 22, 34, 86);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(bx + 4, 28, 11, 34);
      ctx.fillRect(bx + 19, 28, 11, 34);

      // Passenger wide windows
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(bx + 46, 24, 64, 38);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(bx + 50, 28, 56, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(bx + 52, 30, 16, 24);
    }
  });
}

function createTrainFrontTexture(bodyHex: string, bumperHex: string): THREE.CanvasTexture {
  return makeTex(128, 128, (ctx) => {
    ctx.fillStyle = bodyHex;
    ctx.fillRect(0, 0, 128, 128);
    // Twin cab windshields
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(14, 18, 44, 38);
    ctx.fillRect(70, 18, 44, 38);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(18, 22, 36, 30);
    ctx.fillRect(74, 22, 36, 30);
    // Center destination board
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(42, 4, 44, 10);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(46, 6, 36, 6);
    // Lower V-bumper stripe
    ctx.fillStyle = bumperHex;
    ctx.fillRect(0, 82, 128, 22);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 104, 128, 24);
  });
}

function createCargoBoxTexture(): THREE.CanvasTexture {
  return makeTex(256, 128, (ctx) => {
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#7c2d12';
    for (let x = 0; x < 256; x += 24) {
      ctx.fillRect(x, 0, 6, 128);
    }
    ctx.fillStyle = '#451a03';
    ctx.fillRect(0, 0, 256, 10);
    ctx.fillRect(0, 114, 256, 14);
  });
}

function createSaloonSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  return makeTex(256, 64, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = fg;
    ctx.font = '900 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
  });
}

function createBuildingFacadeTexture(wallHex: string, windowHex: string, accentHex: string): THREE.CanvasTexture {
  return makeTex(128, 256, (ctx) => {
    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 180, 128, 76);

    // 3 rows of windows
    for (let r = 0; r < 3; r++) {
      const wy = 24 + r * 52;
      for (let c = 0; c < 2; c++) {
        const wx = 18 + c * 56;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(wx - 3, wy - 3, 42, 38);
        ctx.fillStyle = windowHex;
        ctx.fillRect(wx, wy, 36, 32);
      }
    }
    // Ground shop door
    ctx.fillStyle = '#334155';
    ctx.fillRect(42, 198, 44, 58);
  });
}

// -----------------------------------------------------------------------------
// Composite 3D Characters (Jake, Tricky, Inspector Guard + White Bulldog)
// -----------------------------------------------------------------------------

interface HeroRig {
  root: THREE.Group;
  rollPivot: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  pigtailL: THREE.Group;
  pigtailR: THREE.Group;
  hoverboard: THREE.Group;
  jetFlameL: THREE.Mesh;
  jetFlameR: THREE.Mesh;
}

function buildHeroRig(character: CharacterId, graffitiTex: THREE.Texture): HeroRig {
  const isTricky = character === 'tricky';

  const root = new THREE.Group();
  const rollPivot = new THREE.Group();
  rollPivot.position.y = 0.9;
  root.add(rollPivot);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = -0.9;
  rollPivot.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#ffcf9e', roughness: 0.52 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
  const vestMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.65 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: isTricky ? '#3b82f6' : '#1d4ed8', roughness: 0.72 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.42 });
  const greenMat = new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.38 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const hairMat = new THREE.MeshStandardMaterial({ color: isTricky ? '#fde047' : '#451a03', roughness: 0.48 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 });
  const graffitiMat = new THREE.MeshStandardMaterial({ map: graffitiTex, roughness: 0.45 });

  // Torso
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.66, 0.34),
    whiteMat
  );
  torso.position.y = 1.18;
  torso.castShadow = true;
  bodyGroup.add(torso);

  if (!isTricky) {
    // Jake's sleeveless blue denim vest + graffiti back emblem (matches unnamed__1 & unnamed__6)
    const vestL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.38), vestMat);
    vestL.position.set(-0.22, 1.18, 0);
    const vestR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.38), vestMat);
    vestR.position.set(0.22, 1.18, 0);
    const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.08), vestMat);
    vestBack.position.set(0, 1.2, 0.16);
    const graffitiPatch = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), graffitiMat);
    graffitiPatch.position.set(0, 1.2, 0.205);
    const redNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 12), redMat);
    redNeck.position.set(0, 1.52, 0);
    const hoodBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.2), whiteMat);
    hoodBack.position.set(0, 1.48, 0.2);
    bodyGroup.add(vestL, vestR, vestBack, graffitiPatch, redNeck, hoodBack);
  } else {
    // Tricky's white top + red belt / hip band (matches unnamed__1 & unnamed__5)
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.36), redMat);
    belt.position.set(0, 0.89, 0);
    const hipTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.36), jeansMat);
    hipTop.position.set(0, 0.8, 0);
    bodyGroup.add(belt, hipTop);
  }

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.76, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 16), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Subtle eyes & dark brows facing forward (-Z)
  [-0.085, 0.085].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
    eye.position.set(ex, 0.01, -0.22);
    headGroup.add(eye);
  });

  const pigtailL = new THREE.Group();
  const pigtailR = new THREE.Group();

  if (!isTricky) {
    // Jake's Trucker Cap (white front graffiti panel + red crown & brim)
    const capCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.268, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      redMat
    );
    capCrown.position.y = 0.04;
    const capFront = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.16), graffitiMat);
    capFront.position.set(0, 0.14, -0.245);
    capFront.rotation.y = Math.PI;
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.24), redMat);
    capBrim.position.set(0, 0.05, -0.26);
    capBrim.rotation.x = -0.15;
    const hairSideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.16), hairMat);
    hairSideL.position.set(-0.22, 0.0, -0.04);
    const hairSideR = hairSideL.clone();
    hairSideR.position.x = 0.22;
    headGroup.add(capCrown, capFront, capBrim, hairSideL, hairSideR);
  } else {
    // Tricky's Red Beanie + Blonde Fringe + Thick Black Glasses + Twin Pigtails
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.272, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      redMat
    );
    beanie.position.set(0, 0.06, 0.02);
    beanie.rotation.x = 0.2;
    const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.045, 8, 20), redMat);
    beanieCuff.rotation.x = Math.PI / 2 + 0.18;
    beanieCuff.position.set(0, 0.08, 0);

    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.12), hairMat);
    bangs.position.set(0, 0.1, -0.21);

    // Chunky rectangular glasses
    [-0.1, 0.1].forEach((gx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), darkMat);
      frame.position.set(gx, 0.01, -0.245);
      headGroup.add(frame);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.04), darkMat);
    bridge.position.set(0, 0.02, -0.25);

    // Pigtails
    pigtailL.position.set(-0.24, -0.02, 0.05);
    const coneL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 10), hairMat);
    coneL.position.set(-0.1, -0.1, 0.06);
    coneL.rotation.z = -0.85;
    pigtailL.add(coneL);

    pigtailR.position.set(0.24, -0.02, 0.05);
    const coneR = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 10), hairMat);
    coneR.position.set(0.1, -0.1, 0.06);
    coneR.rotation.z = 0.85;
    pigtailR.add(coneR);

    headGroup.add(beanie, beanieCuff, bangs, bridge, pigtailL, pigtailR);
  }

  // Articulated 2-segment Arms (Shoulder -> Elbow -> Hand)
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.36, 1.44, 0);
    const upperMat = isTricky ? skinMat : whiteMat;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.072, 0.28, 10), upperMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.062, 0.26, 10), upperMat);
    fore.position.y = -0.13;
    elbow.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skinMat);
    hand.position.y = -0.27;
    elbow.add(hand);
    return { shoulder, elbow };
  };
  const leftA = makeArm(-1);
  const rightA = makeArm(1);
  bodyGroup.add(leftA.shoulder, rightA.shoulder);

  // Articulated 2-segment Legs (Hip -> Knee -> Chunky Sneaker)
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.16, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.34, 10), jeansMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.34, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.09, 0.3, 10), jeansMat);
    shin.position.y = -0.15;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.35), greenMat);
    shoe.position.set(0, -0.35, -0.05);
    shoe.castShadow = true;
    knee.add(shoe);

    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.12), redMat);
    tongue.position.set(0, -0.27, -0.11);
    knee.add(tongue);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.38), soleMat);
    sole.position.set(0, -0.44, -0.05);
    knee.add(sole);

    return { hip, knee };
  };
  const leftL = makeLeg(-1);
  const rightL = makeLeg(1);
  bodyGroup.add(leftL.hip, rightL.hip);

  // Hoverboard with glowing twin thrusters (matches unnamed__1 & unnamed__5)
  const hoverboard = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.09, 1.75),
    new THREE.MeshStandardMaterial({
      color: isTricky ? '#ef4444' : '#dc2626',
      roughness: 0.25,
      metalness: 0.4,
    })
  );
  const goldRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.055, 1.62),
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#ca8a04',
      emissiveIntensity: 0.35,
      roughness: 0.25,
    })
  );
  const flameMat = new THREE.MeshBasicMaterial({
    color: isTricky ? '#f472b6' : '#38bdf8',
    transparent: true,
    opacity: 0.85,
  });
  const jetFlameL = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 10), flameMat);
  jetFlameL.rotation.x = Math.PI / 2;
  jetFlameL.position.set(-0.18, -0.02, 1.05);
  const jetFlameR = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 10), flameMat);
  jetFlameR.rotation.x = Math.PI / 2;
  jetFlameR.position.set(0.18, -0.02, 1.05);

  hoverboard.add(deck, goldRail, jetFlameL, jetFlameR);
  hoverboard.position.y = 0.14;
  hoverboard.visible = false;
  root.add(hoverboard);

  return {
    root,
    rollPivot,
    bodyGroup,
    headGroup,
    leftShoulder: leftA.shoulder,
    leftElbow: leftA.elbow,
    rightShoulder: rightA.shoulder,
    rightElbow: rightA.elbow,
    leftHip: leftL.hip,
    leftKnee: leftL.knee,
    rightHip: rightL.hip,
    rightKnee: rightL.knee,
    pigtailL,
    pigtailR,
    hoverboard,
    jetFlameL,
    jetFlameR,
  };
}

interface PursuerRig {
  root: THREE.Group;
  guardLeftArm: THREE.Mesh;
  guardRightArm: THREE.Mesh;
  guardLeftLeg: THREE.Mesh;
  guardRightLeg: THREE.Mesh;
  dogGroup: THREE.Group;
}

function buildPursuers(): PursuerRig {
  const root = new THREE.Group();

  // Portly Inspector Guard
  const guard = new THREE.Group();
  guard.position.set(-0.42, 0, 0);
  const uniMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#fdba74', roughness: 0.55 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.8, roughness: 0.25 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 });

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 14), uniMat);
  belly.scale.set(1.0, 1.12, 0.92);
  belly.position.y = 1.15;
  belly.castShadow = true;
  guard.add(belly);

  const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 14), skinMat);
  gHead.position.y = 1.76;
  guard.add(gHead);

  const gCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.16, 14), capMat);
  gCap.position.y = 1.96;
  const gBrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.22), capMat);
  gBrim.position.set(0, 1.9, -0.22);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10), badgeMat);
  badge.position.set(0, 1.97, -0.265);
  badge.rotation.y = Math.PI;
  guard.add(gCap, gBrim, badge);

  const armGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.54, 8);
  const guardLeftArm = new THREE.Mesh(armGeo, uniMat);
  guardLeftArm.position.set(-0.46, 1.24, 0);
  const guardRightArm = new THREE.Mesh(armGeo, uniMat);
  guardRightArm.position.set(0.46, 1.24, 0);

  const legGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.65, 8);
  const guardLeftLeg = new THREE.Mesh(legGeo, capMat);
  guardLeftLeg.position.set(-0.18, 0.42, 0);
  const guardRightLeg = new THREE.Mesh(legGeo, capMat);
  guardRightLeg.position.set(0.18, 0.42, 0);
  guard.add(guardLeftArm, guardRightArm, guardLeftLeg, guardRightLeg);

  // White & Tan Bulldog chasing alongside Inspector (matches unnamed__1)
  const dogGroup = new THREE.Group();
  dogGroup.position.set(0.56, 0.34, 0.2);
  const dogWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
  const dogTan = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.6 });
  const dogCollar = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });

  const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.56), dogWhite);
  dBody.castShadow = true;
  const dPatch = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.22, 0.24), dogTan);
  dPatch.position.set(0, 0.04, 0.1);
  const dHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), dogWhite);
  dHead.position.set(0, 0.16, -0.34);
  const dCollar = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.08, 0.1), dogCollar);
  dCollar.position.set(0, 0.06, -0.24);
  dogGroup.add(dBody, dPatch, dHead, dCollar);

  root.add(guard, dogGroup);
  return { root, guardLeftArm, guardRightArm, guardLeftLeg, guardRightLeg, dogGroup };
}

// -----------------------------------------------------------------------------
// Detailed Train & Cargo Boxcar Builders
// -----------------------------------------------------------------------------

function buildDetailedTrain(
  sideTex: THREE.Texture,
  frontTex: THREE.Texture,
  rampTex: THREE.Texture,
  bodyColor: string,
  hasRamp: boolean,
  isMoving: boolean
): THREE.Group {
  const g = new THREE.Group();

  const chassisMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.72, metalness: 0.4 });
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.38, metalness: 0.22 });
  const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.32, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.3 });
  const ventMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.5 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: isMoving ? '#fde047' : '#a16207',
    emissiveIntensity: isMoving ? 2.0 : 0.45,
    roughness: 0.2,
  });

  // Undercarriage & Bogies
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.36, TRAIN_LENGTH - 0.16), chassisMat);
  chassis.position.y = 0.24;
  g.add(chassis);

  // Main carriage using multi-material BoxGeometry (+X, -X, +Y, -Y, +Z, -Z)
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.16, 1.94, TRAIN_LENGTH), [
    sideMat,
    sideMat,
    roofMat,
    chassisMat,
    frontMat,
    frontMat,
  ]);
  hull.position.y = 1.38;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // Beveled Roof Crown & AC Vent Boxes (matches unnamed__2 & unnamed__5)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.18, TRAIN_LENGTH - 0.2), roofMat);
  roof.position.y = TRAIN_HEIGHT - 0.04;
  roof.receiveShadow = true;
  g.add(roof);

  [-2.6, 0, 2.6].forEach((vz) => {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 1.45), ventMat);
    vent.position.set(0, TRAIN_HEIGHT + 0.09, vz);
    g.add(vent);
  });

  // Glowing Front Headlights & Cyclops top lamp (+Z)
  [-0.68, 0.68].forEach((lx) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 14), lampMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(lx, 0.8, TRAIN_LENGTH / 2 + 0.03);
    g.add(lamp);
  });

  if (hasRamp) {
    const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.42, metalness: 0.2 });
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 4.05), rampMat);
    ramp.rotation.x = Math.atan2(TRAIN_HEIGHT, RAMP_LENGTH);
    ramp.position.set(0, TRAIN_HEIGHT * 0.48, TRAIN_LENGTH / 2 + RAMP_LENGTH * 0.5);
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    g.add(ramp);
  }

  // Color trim stripe bar
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.14, TRAIN_LENGTH + 0.02),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35 })
  );
  trim.position.y = 0.54;
  g.add(trim);

  return g;
}

function buildCargoWagon(cargoTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ map: cargoTex, roughness: 0.72 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.92 });
  const chassisMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.32, TRAIN_LENGTH - 0.2), chassisMat);
  chassis.position.y = 0.22;
  g.add(chassis);

  const tub = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.75, TRAIN_LENGTH), wallMat);
  tub.position.y = 1.24;
  tub.castShadow = true;
  tub.receiveShadow = true;
  g.add(tub);

  const topLoad = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.18, TRAIN_LENGTH - 0.4), gravelMat);
  topLoad.position.y = CARGO_HEIGHT - 0.02;
  topLoad.receiveShadow = true;
  g.add(topLoad);

  return g;
}

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export const SubwayRunner3DGame: React.FC<SubwayRunner3DGameProps> = ({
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
  const mountRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const payout = Math.round(entryFee * multiplier);

  const [character, setCharacter] = useState<CharacterId>(() =>
    gameId.includes('_2') ? 'tricky' : 'jake'
  );
  const [paused, setPaused] = useState<boolean>(false);
  const pausedRef = useRef<boolean>(false);

  const gameStateRef = useRef({
    lane: 1,
    visualLane: 1,
    jumpY: 0,
    jumpVel: 0,
    slideTimer: 0,
    rollSpinTimer: 0,
    landSquashTimer: 0,
    hoverboardTimer: 0,
    magnetTimer: 0,
    hoverboards: 2,
    shakeTimer: 0,
    pursuerAlertTimer: 3.4, // Guard + Dog chase at start & on shield break
    dist: 0,
    coins: 0,
    coinCombo: 0,
    lastCoinAt: 0,
    scoreMult: 2,
    stage: 1 as 1 | 2 | 3,
    speed: 12.8,
    spawnCooldown: 1.35,
    nextId: 1,
    finished: false,
    elapsed: 0,
    onTrainRoof: false,
    activeCharacter: (gameId.includes('_2') ? 'tricky' : 'jake') as CharacterId,
  });

  const [hud, setHud] = useState({
    dist: 0,
    score: 0,
    scoreMult: 2,
    coins: 0,
    stage: 1 as 1 | 2 | 3,
    hoverboards: 2,
    boardActive: false,
    magnetActive: false,
  });
  const [stageBanner, setStageBanner] = useState<string | null>(
    'স্টেজ ১: ফেস্টিভ সিটি · গার্ড থেকে বাঁচুন!'
  );
  const [result, setResult] = useState<'WIN' | 'LOSS' | null>(null);
  const [muted, setMutedState] = useState<boolean>(() => getIsMuted());

  const swapCharacterRef = useRef<((nextChar: CharacterId) => void) | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setStageBanner(null), 2400);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      stopSubwayLoop();
    } else if (!gameStateRef.current.finished) {
      startSubwayLoop();
    }
  }, [paused]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) {
      playClickSound();
      if (!pausedRef.current && !gameStateRef.current.finished) {
        startSubwayLoop();
      }
    } else {
      stopSubwayLoop();
    }
  };

  const moveLane = useCallback((dir: -1 | 1) => {
    const st = gameStateRef.current;
    if (st.finished || pausedRef.current) return;
    const next = Math.max(0, Math.min(2, st.lane + dir));
    if (next !== st.lane) {
      st.lane = next;
      playSubwaySwipe();
    }
  }, []);

  const doJump = useCallback(() => {
    const st = gameStateRef.current;
    if (st.finished || pausedRef.current) return;
    const groundLevel = st.onTrainRoof ? TRAIN_HEIGHT : 0;
    if (st.jumpY <= groundLevel + 0.14) {
      st.jumpVel = 13.0;
      st.slideTimer = 0;
      st.rollSpinTimer = 0;
      playSubwayJump();
    }
  }, []);

  const doSlide = useCallback(() => {
    const st = gameStateRef.current;
    if (st.finished || pausedRef.current) return;
    st.slideTimer = 0.62;
    st.rollSpinTimer = 0.44;
    if (st.jumpY > 0.1) st.jumpVel = Math.min(st.jumpVel, -15.5);
    playSubwayRoll();
  }, []);

  const activateHoverboard = useCallback(() => {
    const st = gameStateRef.current;
    if (st.finished || pausedRef.current || st.hoverboards <= 0 || st.hoverboardTimer > 0) return;
    st.hoverboards -= 1;
    st.hoverboardTimer = 8.0;
    playSubwayBoardOn();
    setHud((h) => ({ ...h, hoverboards: st.hoverboards, boardActive: true }));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (!gameStateRef.current.finished) {
          setPaused((prev) => !prev);
        }
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moveLane(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moveLane(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        doJump();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        doSlide();
      } else if (e.key === ' ') {
        e.preventDefault();
        activateHoverboard();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moveLane, doJump, doSlide, activateHoverboard]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // Play authentic Inspector Whistle + Bulldog Bark + Subway Chase Loop
    playSubwayOpeningTheme();
    startSubwayLoop();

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
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#38bdf8');
    scene.fog = new THREE.Fog('#bae6fd', 32, 114);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 145);
    camera.position.set(0, 4.1, 6.4);
    camera.lookAt(0, 1.4, -20);

    // Bright Daylight / Twilight Studio Lighting
    const hemi = new THREE.HemisphereLight('#e0f2fe', '#7c2d12', 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fffbeb', 1.75);
    keyLight.position.set(11, 20, 10);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 65;
      keyLight.shadow.camera.left = -14;
      keyLight.shadow.camera.right = 14;
      keyLight.shadow.camera.top = 18;
      keyLight.shadow.camera.bottom = -18;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.55);
    rimLight.position.set(-9, 8, -14);
    scene.add(rimLight);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const trackTex1 = createTrackBedTexture('#e78a8a', '#d97777', '#5c2d1c', 'rgba(255,255,255,0.22)');
    const trackTex2 = createTrackBedTexture('#947463', '#7f6253', '#451a03', 'rgba(253,224,71,0.2)');
    const trackTex3 = createTrackBedTexture('#334155', '#1e293b', '#0f172a', 'rgba(56,189,248,0.35)');
    const stripeTex = createStripedBarrierTexture();
    const coinTex = createCoinStarTexture();
    const graffitiTex = createGraffitiTexture();
    const rampTex = createRampTexture();
    const cargoTex = createCargoBoxTexture();
    const saloonTex = createSaloonSignTexture('SALOON', '#d97706', '#fef3c7');
    const tradeTex = createSaloonSignTexture('TRADE', '#14532d', '#fde047');

    const trainTexPairs = [
      {
        body: '#f97316',
        side: createTrainSideTexture('#fb923c', '#7c2d12'),
        front: createTrainFrontTexture('#fed7aa', '#991b1b'),
      },
      {
        body: '#0284c7',
        side: createTrainSideTexture('#f8fafc', '#0284c7'),
        front: createTrainFrontTexture('#e0f2fe', '#0369a1'),
      },
      {
        body: '#0d9488',
        side: createTrainSideTexture('#14b8a6', '#facc15'),
        front: createTrainFrontTexture('#ccfbf1', '#0f766e'),
      },
      {
        body: '#e11d48',
        side: createTrainSideTexture('#f43f5e', '#38bdf8'),
        front: createTrainFrontTexture('#ffe4e6', '#9f1239'),
      },
    ];

    const facadeTexA = createBuildingFacadeTexture('#f59e0b', '#fef3c7', '#b45309');
    const facadeTexB = createBuildingFacadeTexture('#fb7185', '#ffe4e6', '#9f1239');
    const facadeTexC = createBuildingFacadeTexture('#a78bfa', '#ede9fe', '#5b21b6');
    const facadeTexNight = createBuildingFacadeTexture('#1e1b4b', '#38bdf8', '#be185d');

    const disposableTextures: THREE.Texture[] = [
      trackTex1,
      trackTex2,
      trackTex3,
      stripeTex,
      coinTex,
      graffitiTex,
      rampTex,
      cargoTex,
      saloonTex,
      tradeTex,
      facadeTexA,
      facadeTexB,
      facadeTexC,
      facadeTexNight,
      ...trainTexPairs.flatMap((t) => [t.side, t.front]),
    ];
    disposableTextures.forEach((t) => {
      t.anisotropy = maxAniso;
    });

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    // Ground Trackbed + Aprons + 6 Steel Rails
    const trackGeo = new THREE.PlaneGeometry(10.6, 155);
    const trackMat = new THREE.MeshStandardMaterial({ map: trackTex1, roughness: 0.86, metalness: 0.05 });
    const trackPlane = new THREE.Mesh(trackGeo, trackMat);
    trackPlane.rotation.x = -Math.PI / 2;
    trackPlane.position.set(0, 0, -56);
    trackPlane.receiveShadow = true;
    scene.add(trackPlane);
    disposableGeos.push(trackGeo);
    disposableMats.push(trackMat);

    const apronGeo = new THREE.PlaneGeometry(90, 155);
    const apronMat = new THREE.MeshStandardMaterial({ color: '#f4a29e', roughness: 0.65, metalness: 0.05 });
    const apronMesh = new THREE.Mesh(apronGeo, apronMat);
    apronMesh.rotation.x = -Math.PI / 2;
    apronMesh.position.set(0, -0.07, -56);
    scene.add(apronMesh);
    disposableGeos.push(apronGeo);
    disposableMats.push(apronMat);

    const railGeo = new THREE.BoxGeometry(0.11, 0.1, 155);
    const railMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.88 });
    disposableGeos.push(railGeo);
    disposableMats.push(railMat);
    for (let l = -1; l <= 1; l++) {
      const lx = l * LANE_WIDTH;
      [-0.58, 0.58].forEach((offset) => {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(lx + offset, 0.05, -56);
        scene.add(rail);
      });
    }

    // -------------------------------------------------------------------------
    // 8 Multi-Biome Side City & Overhead Scenery Chunks (Matches unnamed__2..6)
    // -------------------------------------------------------------------------
    const sceneryChunks: SceneryChunk[] = [];
    const bldgGeoTall = new THREE.BoxGeometry(3.8, 9.2, 11.5);
    const bldgGeoMed = new THREE.BoxGeometry(3.6, 7.2, 11.5);
    const awningGeo = new THREE.BoxGeometry(1.4, 0.25, 5.2);
    const acGeo = new THREE.BoxGeometry(0.75, 0.52, 1.1);
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.16, 6.4, 8);
    const beamGeo = new THREE.BoxGeometry(11.8, 0.35, 0.38);
    const flagGeo = new THREE.ConeGeometry(0.28, 0.55, 3);
    const puffGeo = new THREE.SphereGeometry(0.85, 8, 8);
    const cactusBodyGeo = new THREE.CylinderGeometry(0.24, 0.26, 2.2, 8);
    const cactusArmGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.85, 8);
    const rockGeo = new THREE.DodecahedronGeometry(3.8, 0);
    const boatHullGeo = new THREE.BoxGeometry(2.6, 1.1, 6.8);
    const signBoardGeo = new THREE.BoxGeometry(6.8, 1.25, 0.35);

    const fMatA = new THREE.MeshStandardMaterial({ map: facadeTexA, roughness: 0.72 });
    const fMatB = new THREE.MeshStandardMaterial({ map: facadeTexB, roughness: 0.72 });
    const fMatC = new THREE.MeshStandardMaterial({ map: facadeTexC, roughness: 0.72 });
    const fMatNight = new THREE.MeshStandardMaterial({
      map: facadeTexNight,
      emissive: '#1e3a8a',
      emissiveIntensity: 0.35,
      roughness: 0.5,
    });
    const awningBlueMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.5 });
    const awningAmberMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    const smokeMat = new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.32 });
    const cactusMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.7 });
    const mesaMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.85 });
    const saloonMat = new THREE.MeshStandardMaterial({ map: saloonTex, roughness: 0.55 });
    const tradeMat = new THREE.MeshStandardMaterial({ map: tradeTex, roughness: 0.55 });
    const canalMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.18, metalness: 0.3 });
    const neonOctoMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#be123c',
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const neonCyanMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const buntingMats = ['#ec4899', '#22c55e', '#facc15', '#38bdf8', '#a855f7'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })
    );

    disposableGeos.push(
      bldgGeoTall,
      bldgGeoMed,
      awningGeo,
      acGeo,
      poleGeo,
      beamGeo,
      flagGeo,
      puffGeo,
      cactusBodyGeo,
      cactusArmGeo,
      rockGeo,
      boatHullGeo,
      signBoardGeo
    );
    disposableMats.push(
      fMatA,
      fMatB,
      fMatC,
      fMatNight,
      awningBlueMat,
      awningAmberMat,
      woodMat,
      smokeMat,
      cactusMat,
      mesaMat,
      saloonMat,
      tradeMat,
      canalMat,
      neonOctoMat,
      neonCyanMat,
      ...buntingMats
    );

    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      const stage1Group = new THREE.Group();
      const stage2Group = new THREE.Group();
      const stage3Group = new THREE.Group();

      // --- STAGE 1: Festive Jaipur/Town Buildings + Awnings + Bunting + Festival Smoke ---
      const bLeft = new THREE.Mesh(i % 2 === 0 ? bldgGeoTall : bldgGeoMed, i % 2 === 0 ? fMatA : fMatB);
      bLeft.position.set(-7.3, i % 2 === 0 ? 4.5 : 3.5, 0);
      const bRight = new THREE.Mesh(i % 2 === 1 ? bldgGeoTall : bldgGeoMed, i % 2 === 1 ? fMatC : fMatA);
      bRight.position.set(7.3, i % 2 === 1 ? 4.5 : 3.5, 0);

      const awnL = new THREE.Mesh(awningGeo, awningAmberMat);
      awnL.position.set(-5.0, 2.7, 0);
      awnL.rotation.z = -0.22;
      const awnR = new THREE.Mesh(awningGeo, awningBlueMat);
      awnR.position.set(5.0, 3.1, 0);
      awnR.rotation.z = 0.22;

      const acUnit = new THREE.Mesh(acGeo, railMat);
      acUnit.position.set(5.15, 3.6, 2.2);

      const pL1 = new THREE.Mesh(poleGeo, woodMat);
      pL1.position.set(-5.4, 3.1, 0);
      const pR1 = new THREE.Mesh(poleGeo, woodMat);
      pR1.position.set(5.4, 3.1, 0);
      const beam1 = new THREE.Mesh(beamGeo, woodMat);
      beam1.position.set(0, 6.2, 0);

      stage1Group.add(bLeft, bRight, awnL, awnR, acUnit, pL1, pR1, beam1);

      // Festive triangular bunting flags across the track
      for (let f = -4; f <= 4; f++) {
        const flag = new THREE.Mesh(flagGeo, buntingMats[(f + 8 + i) % buntingMats.length]);
        flag.rotation.x = Math.PI;
        flag.position.set(f * 1.15, 5.75 - Math.cos(f * 0.25) * 0.25, 0);
        stage1Group.add(flag);
      }
      if (i % 2 === 0) {
        const puff = new THREE.Mesh(puffGeo, smokeMat);
        puff.position.set(-2.2, 5.1, 1.5);
        stage1Group.add(puff);
      }

      // --- STAGE 2: Western Saloon Canyon + Harbor Canal & Boats ---
      if (i % 2 === 0) {
        const mesaL = new THREE.Mesh(rockGeo, mesaMat);
        mesaL.scale.set(1.5, 2.3, 2.1);
        mesaL.position.set(-9.5, 3.5, 0);
        const mesaR = new THREE.Mesh(rockGeo, mesaMat);
        mesaR.scale.set(1.4, 2.1, 1.9);
        mesaR.position.set(9.4, 3.2, 0);
        const cactusL = new THREE.Mesh(cactusBodyGeo, cactusMat);
        cactusL.position.set(-5.8, 1.1, 2);
        const cArm = new THREE.Mesh(cactusArmGeo, cactusMat);
        cArm.rotation.z = Math.PI / 3;
        cArm.position.set(-5.45, 1.35, 2);
        const pL2 = new THREE.Mesh(poleGeo, woodMat);
        pL2.position.set(-5.4, 3.1, 0);
        const pR2 = new THREE.Mesh(poleGeo, woodMat);
        pR2.position.set(5.4, 3.1, 0);
        const saloonSign = new THREE.Mesh(signBoardGeo, i % 4 === 0 ? saloonMat : tradeMat);
        saloonSign.position.set(0, 5.65, 0);
        stage2Group.add(mesaL, mesaR, cactusL, cArm, pL2, pR2, saloonSign);
      } else {
        // Scandinavian Colorful Harbor Canal (unnamed__5)
        const canalWater = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.2, 15.8), canalMat);
        canalWater.position.set(-9.2, -0.02, 0);
        const boat = new THREE.Mesh(boatHullGeo, woodMat);
        boat.position.set(-7.6, 0.55, 0);
        const hRight = new THREE.Mesh(bldgGeoTall, i % 3 === 1 ? fMatB : fMatA);
        hRight.position.set(7.4, 4.5, 0);
        const steelP1 = new THREE.Mesh(poleGeo, railMat);
        steelP1.position.set(-5.4, 3.1, 0);
        const steelP2 = new THREE.Mesh(poleGeo, railMat);
        steelP2.position.set(5.4, 3.1, 0);
        const gantry = new THREE.Mesh(beamGeo, woodMat);
        gantry.position.set(0, 6.2, 0);
        stage2Group.add(canalWater, boat, hRight, steelP1, steelP2, gantry);
      }

      // --- STAGE 3: Tokyo Neon Night Express (unnamed__6) ---
      const nLeft = new THREE.Mesh(bldgGeoTall, fMatNight);
      nLeft.position.set(-7.4, 4.6, 0);
      const nRight = new THREE.Mesh(bldgGeoTall, fMatNight);
      nRight.position.set(7.4, 4.6, 0);
      const neonBandL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5, 8.5), neonCyanMat);
      neonBandL.position.set(-5.45, 3.4, 0);
      const neonBandR = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5, 8.5), neonOctoMat);
      neonBandR.position.set(5.45, 3.4, 0);
      const nP1 = new THREE.Mesh(poleGeo, railMat);
      nP1.position.set(-5.4, 3.1, 0);
      const nP2 = new THREE.Mesh(poleGeo, railMat);
      nP2.position.set(5.4, 3.1, 0);
      const nBeam = new THREE.Mesh(beamGeo, railMat);
      nBeam.position.set(0, 6.2, 0);
      const gantryLight = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.16, 0.22), neonCyanMat);
      gantryLight.position.set(0, 5.98, 0.22);
      stage3Group.add(nLeft, nRight, neonBandL, neonBandR, nP1, nP2, nBeam, gantryLight);

      if (i % 2 === 0) {
        const octoHead = new THREE.Mesh(new THREE.SphereGeometry(1.35, 12, 12), neonOctoMat);
        octoHead.position.set(-5.9, 6.4, 0);
        stage3Group.add(octoHead);
      }

      stage2Group.visible = false;
      stage3Group.visible = false;
      group.add(stage1Group, stage2Group, stage3Group);
      group.position.z = 8 - i * 16;
      scene.add(group);
      sceneryChunks.push({ group, stage1Group, stage2Group, stage3Group });
    }

    // -------------------------------------------------------------------------
    // Hero Rig + Swapping Helper + Pursuers + Contact Shadow
    // -------------------------------------------------------------------------
    let runner = buildHeroRig(gameStateRef.current.activeCharacter, graffitiTex);
    scene.add(runner.root);

    swapCharacterRef.current = (nextChar: CharacterId) => {
      if (gameStateRef.current.activeCharacter === nextChar) return;
      gameStateRef.current.activeCharacter = nextChar;
      scene.remove(runner.root);
      runner = buildHeroRig(nextChar, graffitiTex);
      scene.add(runner.root);
    };

    const pursuers = buildPursuers();
    pursuers.root.position.set(0, 0, 3.2);
    scene.add(pursuers.root);

    const shadowGeo = new THREE.CircleGeometry(0.54, 20);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.03;
    scene.add(contactShadow);
    disposableGeos.push(shadowGeo);
    disposableMats.push(shadowMat);

    // -------------------------------------------------------------------------
    // Collectibles & Obstacles (Star-Embossed Gold Coins, Hurdles, Gates, Magnets)
    // -------------------------------------------------------------------------
    const coinCylGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.13, 20);
    const coinRimMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.85,
    });
    const coinFaceMat = new THREE.MeshStandardMaterial({
      map: coinTex,
      emissive: '#eab308',
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.72,
    });
    const hurdleBeamGeo = new THREE.BoxGeometry(2.18, 0.56, 0.32);
    const hurdleBeamMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.38 });
    const legGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.95, 8);
    const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.7 });
    const gateBarGeo = new THREE.BoxGeometry(2.24, 0.76, 0.36);
    const gateStripeGeo = new THREE.BoxGeometry(2.26, 0.24, 0.38);
    const gatePostGeo = new THREE.BoxGeometry(0.18, 2.35, 0.22);
    const gateMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 });
    const magnetTorGeo = new THREE.TorusGeometry(0.36, 0.12, 10, 18, Math.PI);
    const magnetTipGeo = new THREE.BoxGeometry(0.24, 0.22, 0.24);
    const magnetRedMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#b91c1c',
      emissiveIntensity: 0.4,
      roughness: 0.25,
    });
    const magnetTipMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.85 });

    disposableGeos.push(
      coinCylGeo,
      hurdleBeamGeo,
      legGeo,
      gateBarGeo,
      gateStripeGeo,
      gatePostGeo,
      magnetTorGeo,
      magnetTipGeo
    );
    disposableMats.push(coinRimMat, coinFaceMat, hurdleBeamMat, steelMat, gateMat, magnetRedMat, magnetTipMat);

    const entities: WorldEntity[] = [];

    const spawnCoinLine = (lane: number, startZ: number, count: number, y = 0.76, stepZ = 2.15) => {
      const st = gameStateRef.current;
      for (let i = 0; i < count; i++) {
        const g = new THREE.Group();
        const coin = new THREE.Mesh(coinCylGeo, [coinRimMat, coinFaceMat, coinFaceMat]);
        coin.rotation.x = Math.PI / 2;
        g.add(coin);
        const zPos = startZ - i * stepZ;
        g.position.set((lane - 1) * LANE_WIDTH, y, zPos);
        scene.add(g);
        entities.push({ id: st.nextId++, kind: 'COIN', lane, targetLane: lane, z: zPos, length: 0.8, mesh: g });
      }
    };

    const spawnCoinArc = (lane: number, centerZ: number, count = 5) => {
      const st = gameStateRef.current;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const y = 0.78 + Math.sin(t * Math.PI) * 1.95;
        const zPos = centerZ + 3.2 - i * 1.65;
        const g = new THREE.Group();
        const coin = new THREE.Mesh(coinCylGeo, [coinRimMat, coinFaceMat, coinFaceMat]);
        coin.rotation.x = Math.PI / 2;
        g.add(coin);
        g.position.set((lane - 1) * LANE_WIDTH, y, zPos);
        scene.add(g);
        entities.push({ id: st.nextId++, kind: 'COIN', lane, targetLane: lane, z: zPos, length: 0.8, mesh: g });
      }
    };

    const spawnMagnet = (lane: number, zPos: number, y = 0.95) => {
      const st = gameStateRef.current;
      const g = new THREE.Group();
      const arc = new THREE.Mesh(magnetTorGeo, magnetRedMat);
      const t1 = new THREE.Mesh(magnetTipGeo, magnetTipMat);
      t1.position.set(-0.36, -0.1, 0);
      const t2 = new THREE.Mesh(magnetTipGeo, magnetTipMat);
      t2.position.set(0.36, -0.1, 0);
      g.add(arc, t1, t2);
      g.position.set((lane - 1) * LANE_WIDTH, y, zPos);
      scene.add(g);
      entities.push({ id: st.nextId++, kind: 'MAGNET', lane, targetLane: lane, z: zPos, length: 1.0, mesh: g });
    };

    const spawnObstacle = (
      kind: 'TRAIN' | 'CARGO' | 'HURDLE_LOW' | 'GATE_HIGH',
      lane: number,
      zPos: number,
      opts?: { ramp?: boolean; moving?: boolean }
    ) => {
      const st = gameStateRef.current;
      let g: THREE.Group;
      let length = 1.0;

      if (kind === 'TRAIN') {
        const pair = trainTexPairs[st.nextId % trainTexPairs.length];
        const hasRamp = !!opts?.ramp;
        const moving = !!opts?.moving && !hasRamp;
        g = buildDetailedTrain(pair.side, pair.front, rampTex, pair.body, hasRamp, moving);
        g.position.set((lane - 1) * LANE_WIDTH, 0, zPos);
        length = TRAIN_LENGTH;
        scene.add(g);
        entities.push({ id: st.nextId++, kind: 'TRAIN', lane, targetLane: lane, z: zPos, length, hasRamp, moving, mesh: g });
        if (hasRamp) {
          spawnCoinLine(lane, zPos + 2.4, 4, TRAIN_HEIGHT + 0.78, 1.9);
        }
        return;
      }

      if (kind === 'CARGO') {
        g = buildCargoWagon(cargoTex);
        g.position.set((lane - 1) * LANE_WIDTH, 0, zPos);
        length = TRAIN_LENGTH;
        scene.add(g);
        entities.push({ id: st.nextId++, kind: 'CARGO', lane, targetLane: lane, z: zPos, length, mesh: g });
        return;
      }

      g = new THREE.Group();
      if (kind === 'HURDLE_LOW') {
        const beam = new THREE.Mesh(hurdleBeamGeo, hurdleBeamMat);
        beam.position.y = 0.78;
        beam.castShadow = true;
        const l1 = new THREE.Mesh(legGeo, steelMat);
        l1.position.set(-0.92, 0.47, 0);
        const l2 = new THREE.Mesh(legGeo, steelMat);
        l2.position.set(0.92, 0.47, 0);
        g.add(beam, l1, l2);
      } else {
        const bar = new THREE.Mesh(gateBarGeo, gateMat);
        bar.position.y = 1.85;
        bar.castShadow = true;
        const stripe = new THREE.Mesh(gateStripeGeo, hurdleBeamMat);
        stripe.position.y = 1.65;
        const p1 = new THREE.Mesh(gatePostGeo, steelMat);
        p1.position.set(-1.02, 1.15, 0);
        const p2 = new THREE.Mesh(gatePostGeo, steelMat);
        p2.position.set(1.02, 1.15, 0);
        g.add(bar, stripe, p1, p2);
      }
      g.position.set((lane - 1) * LANE_WIDTH, 0, zPos);
      scene.add(g);
      entities.push({ id: st.nextId++, kind, lane, targetLane: lane, z: zPos, length, mesh: g });
    };

    // Guaranteed-Solvable Tactical Wave Spawner
    const spawnStageWave = () => {
      const st = gameStateRef.current;
      const baseZ = -90;
      const laneA = Math.floor(Math.random() * 3);
      const laneB = (laneA + 1) % 3;
      const laneC = (laneA + 2) % 3;
      const roll = Math.random();

      if (st.stage === 1) {
        if (roll < 0.25) {
          spawnCoinLine(laneA, baseZ, 5);
          if (Math.random() < 0.16 && st.magnetTimer <= 0) spawnMagnet(laneB, baseZ - 4);
        } else if (roll < 0.5) {
          spawnObstacle('HURDLE_LOW', laneA, baseZ);
          spawnCoinArc(laneA, baseZ, 5);
          spawnCoinLine(laneB, baseZ, 4);
        } else if (roll < 0.72) {
          spawnObstacle('GATE_HIGH', laneA, baseZ);
          spawnCoinLine(laneA, baseZ - 1.5, 3, 0.5);
        } else {
          spawnObstacle('TRAIN', laneA, baseZ - 5, { ramp: Math.random() < 0.5, moving: false });
          spawnCoinLine(laneB, baseZ, 4);
        }
        st.spawnCooldown = 1.24 + Math.random() * 0.4;
      } else if (st.stage === 2) {
        if (roll < 0.12 && st.magnetTimer <= 0) {
          spawnMagnet(laneB, baseZ);
          spawnObstacle('HURDLE_LOW', laneA, baseZ);
        } else if (roll < 0.38) {
          spawnObstacle('TRAIN', laneA, baseZ - 6, { moving: true });
          spawnObstacle('HURDLE_LOW', laneB, baseZ);
          spawnCoinArc(laneB, baseZ, 5);
          spawnCoinLine(laneC, baseZ, 4);
        } else if (roll < 0.65) {
          spawnObstacle('TRAIN', laneA, baseZ - 5, { ramp: true });
          spawnObstacle('CARGO', laneB, baseZ - 5);
          spawnObstacle('GATE_HIGH', laneC, baseZ);
        } else if (roll < 0.85) {
          spawnObstacle('HURDLE_LOW', laneA, baseZ);
          spawnObstacle('GATE_HIGH', laneA, baseZ - 13);
          spawnObstacle('TRAIN', laneB, baseZ - 6, { moving: Math.random() < 0.45 });
          spawnCoinLine(laneC, baseZ - 2, 4);
        } else {
          spawnObstacle('HURDLE_LOW', laneA, baseZ);
          spawnObstacle('GATE_HIGH', laneB, baseZ);
          spawnCoinLine(laneC, baseZ, 5);
        }
        st.spawnCooldown = 0.96 + Math.random() * 0.32;
      } else {
        if (roll < 0.1 && st.magnetTimer <= 0) {
          spawnMagnet(laneA, baseZ, TRAIN_HEIGHT + 0.95);
          spawnObstacle('TRAIN', laneA, baseZ - 5, { ramp: true });
          spawnObstacle('TRAIN', laneB, baseZ - 5, { moving: true });
          spawnObstacle('HURDLE_LOW', laneC, baseZ);
        } else if (roll < 0.4) {
          spawnObstacle('TRAIN', laneA, baseZ - 6, { moving: true });
          spawnObstacle(Math.random() < 0.5 ? 'CARGO' : 'TRAIN', laneB, baseZ - 6, {
            moving: Math.random() < 0.4,
          });
          spawnObstacle(Math.random() < 0.5 ? 'GATE_HIGH' : 'HURDLE_LOW', laneC, baseZ);
          spawnCoinLine(laneC, baseZ - 2, 3);
        } else if (roll < 0.7) {
          spawnObstacle('TRAIN', laneA, baseZ - 6, { ramp: true });
          spawnObstacle('TRAIN', laneB, baseZ - 6, { moving: true });
          spawnObstacle('TRAIN', laneC, baseZ - 6, { moving: false });
        } else {
          spawnObstacle('HURDLE_LOW', laneA, baseZ);
          spawnObstacle('GATE_HIGH', laneB, baseZ);
          spawnObstacle('TRAIN', laneC, baseZ - 5, { moving: true });
          spawnObstacle('HURDLE_LOW', laneB, baseZ - 15);
          spawnObstacle('GATE_HIGH', laneA, baseZ - 15);
        }
        st.spawnCooldown = 0.78 + Math.random() * 0.25;
      }
    };

    const handleCrash = (ent: WorldEntity): boolean => {
      const st = gameStateRef.current;
      if (st.hoverboardTimer > 0) {
        st.hoverboardTimer = 0;
        st.shakeTimer = 0.38;
        st.pursuerAlertTimer = 2.4;
        ent.collected = true;
        ent.mesh.visible = false;
        playSubwayBoardBreak();
        return false;
      }
      st.finished = true;
      st.shakeTimer = 0.48;
      st.pursuerAlertTimer = 1.5;
      stopSubwayLoop();
      playSubwayCrash();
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
    let activeStageApplied = 1;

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

        // Stage & Speed progression
        let targetSpeed = 12.8;
        if (st.dist < STAGE_1_END) {
          st.stage = 1;
          st.scoreMult = 2 + Math.floor((st.dist / STAGE_1_END) * 2); // x2..x4
          const p = st.dist / STAGE_1_END;
          targetSpeed = 12.8 + p * 5.0;
        } else if (st.dist < STAGE_2_END) {
          if (st.stage !== 2) {
            st.stage = 2;
            playSuccessSound();
            setStageBanner('স্টেজ ২: ওয়েস্টার্ন ক্যানিয়ন ও হারবার! ⚡');
            window.setTimeout(() => setStageBanner(null), 2200);
          }
          st.scoreMult = 5 + Math.floor(((st.dist - STAGE_1_END) / (STAGE_2_END - STAGE_1_END)) * 2); // x5..x7
          const p = (st.dist - STAGE_1_END) / (STAGE_2_END - STAGE_1_END);
          targetSpeed = 17.8 + p * 6.0;
        } else {
          if (st.stage !== 3) {
            st.stage = 3;
            playSuccessSound();
            setStageBanner('স্টেজ ৩ (ফাইনাল): টোকিও নিয়ন এক্সপ্রেস! 🔥');
            window.setTimeout(() => setStageBanner(null), 2200);
          }
          st.scoreMult = 8 + Math.floor(((st.dist - STAGE_2_END) / (STAGE_3_END - STAGE_2_END)) * 1.5); // x8..x9
          const p = Math.min(1, (st.dist - STAGE_2_END) / (STAGE_3_END - STAGE_2_END));
          targetSpeed = 23.8 + p * 6.4;
        }

        // Update scenery & trackbed material when stage transitions
        if (st.stage !== activeStageApplied) {
          activeStageApplied = st.stage;
          trackMat.map = st.stage === 1 ? trackTex1 : st.stage === 2 ? trackTex2 : trackTex3;
          trackMat.needsUpdate = true;
          for (const ch of sceneryChunks) {
            ch.stage1Group.visible = st.stage === 1;
            ch.stage2Group.visible = st.stage === 2;
            ch.stage3Group.visible = st.stage === 3;
          }
        }

        const rampIn = Math.min(1, st.elapsed / 1.4);
        st.speed = THREE.MathUtils.damp(st.speed, targetSpeed * (0.72 + 0.28 * rampIn), 2.5, dt);

        // Advance distance + scroll roadbed & city chunks
        st.dist += st.speed * dt;
        trackTex1.offset.y -= st.speed * dt * 0.105;
        trackTex2.offset.y -= st.speed * dt * 0.105;
        trackTex3.offset.y -= st.speed * dt * 0.105;

        for (const ch of sceneryChunks) {
          ch.group.position.z += st.speed * dt;
          if (ch.group.position.z > 16) {
            ch.group.position.z -= 128;
          }
        }

        // Atmospheric Sky, Fog & Apron transition
        const targetSky = st.stage === 1 ? _skyStage1 : st.stage === 2 ? _skyStage2 : _skyStage3;
        const targetFog = st.stage === 1 ? _fogStage1 : st.stage === 2 ? _fogStage2 : _fogStage3;
        (scene.background as THREE.Color).lerp(targetSky, Math.min(1, dt * 1.8));
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.color.lerp(targetFog, Math.min(1, dt * 1.8));
        }
        _colorA.set(st.stage === 1 ? '#f4a29e' : st.stage === 2 ? '#d6a57c' : '#0f172a');
        apronMat.color.lerp(_colorA, Math.min(1, dt * 1.8));

        // Lane damping & timers
        st.visualLane = THREE.MathUtils.damp(st.visualLane, st.lane, 15, dt);
        if (st.slideTimer > 0) st.slideTimer = Math.max(0, st.slideTimer - dt);
        if (st.rollSpinTimer > 0) st.rollSpinTimer = Math.max(0, st.rollSpinTimer - dt);
        if (st.landSquashTimer > 0) st.landSquashTimer = Math.max(0, st.landSquashTimer - dt);
        if (st.hoverboardTimer > 0) st.hoverboardTimer = Math.max(0, st.hoverboardTimer - dt);
        if (st.magnetTimer > 0) st.magnetTimer = Math.max(0, st.magnetTimer - dt);
        if (st.shakeTimer > 0) st.shakeTimer = Math.max(0, st.shakeTimer - dt);
        if (st.pursuerAlertTimer > 0) st.pursuerAlertTimer = Math.max(0, st.pursuerAlertTimer - dt);

        st.spawnCooldown -= dt;
        if (st.spawnCooldown <= 0 && st.dist < STAGE_3_END - 55) {
          spawnStageWave();
        }

        // 1. Move entities
        for (const ent of entities) {
          if (ent.collected) continue;
          const speedMult = ent.moving ? 1.42 : 1.0;
          ent.z += st.speed * speedMult * dt;
          ent.mesh.position.z = ent.z;
        }

        // 2. Floor elevation (ground / ramp / train roof / cargo roof)
        let floorY = 0;
        let onTrain = false;
        for (const ent of entities) {
          if (ent.collected) continue;
          if (ent.kind !== 'TRAIN' && ent.kind !== 'CARGO') continue;
          const roofH = ent.kind === 'CARGO' ? CARGO_HEIGHT : TRAIN_HEIGHT;
          if (Math.abs(ent.lane - st.visualLane) < 0.56) {
            const frontZ = ent.z + ent.length * 0.5;
            const backZ = ent.z - ent.length * 0.5;
            if (0 >= backZ - 0.3 && 0 <= frontZ + 0.35 && st.jumpY >= roofH - 0.85) {
              floorY = Math.max(floorY, roofH);
              onTrain = true;
            } else if (ent.hasRamp && 0 > frontZ && 0 <= frontZ + RAMP_LENGTH + 0.6) {
              const frac = 1 - (0 - frontZ) / (RAMP_LENGTH + 0.6);
              floorY = Math.max(floorY, Math.max(0, Math.min(roofH, frac * roofH)));
              if (frac > 0.55) onTrain = true;
            }
          }
        }
        st.onTrainRoof = onTrain;

        // 3. Jump & Gravity
        const wasInAir = st.jumpY > floorY + 0.05;
        if (st.jumpY > floorY || st.jumpVel > 0) {
          st.jumpY += st.jumpVel * dt;
          st.jumpVel -= 35 * dt;
          if (st.jumpY <= floorY) {
            st.jumpY = floorY;
            st.jumpVel = 0;
            if (wasInAir) st.landSquashTimer = 0.14;
          }
        } else {
          st.jumpY = floorY;
        }

        // 4. Collisions & Pickups
        for (const ent of entities) {
          if (ent.collected) continue;

          if (ent.kind === 'COIN') {
            ent.mesh.rotation.y += dt * 4.8;
            if (st.magnetTimer > 0 && ent.z > -18 && ent.z < 2.2) {
              ent.lane = THREE.MathUtils.damp(ent.lane, st.visualLane, 10, dt);
              ent.mesh.position.x = (ent.lane - 1) * LANE_WIDTH;
              ent.mesh.position.y = THREE.MathUtils.damp(ent.mesh.position.y, st.jumpY + 0.9, 10, dt);
            }
            const dy = Math.abs(ent.mesh.position.y - (st.jumpY + 0.9));
            if (Math.abs(ent.z) < 1.15 && Math.abs(ent.lane - st.visualLane) < 0.65 && dy < 1.45) {
              ent.collected = true;
              ent.mesh.visible = false;
              st.coins += 1;
              if (st.elapsed - st.lastCoinAt < 0.55) st.coinCombo += 1;
              else st.coinCombo = 0;
              st.lastCoinAt = st.elapsed;
              playSubwayCoin(st.coinCombo);
            }
          } else if (ent.kind === 'MAGNET') {
            ent.mesh.rotation.y += dt * 3.0;
            if (Math.abs(ent.z) < 1.15 && Math.abs(ent.lane - st.visualLane) < 0.65) {
              ent.collected = true;
              ent.mesh.visible = false;
              st.magnetTimer = 8.0;
              playSuccessSound();
            }
          } else if (ent.kind === 'HURDLE_LOW') {
            if (Math.abs(ent.z) < 0.72 && Math.abs(ent.lane - st.visualLane) < 0.5) {
              if (st.jumpY < 0.95) {
                if (handleCrash(ent)) break;
              }
            }
          } else if (ent.kind === 'GATE_HIGH') {
            if (Math.abs(ent.z) < 0.72 && Math.abs(ent.lane - st.visualLane) < 0.5) {
              if (st.slideTimer <= 0 && st.jumpY < 2.2) {
                if (handleCrash(ent)) break;
              }
            }
          } else if (ent.kind === 'TRAIN' || ent.kind === 'CARGO') {
            const roofH = ent.kind === 'CARGO' ? CARGO_HEIGHT : TRAIN_HEIGHT;
            const frontZ = ent.z + ent.length * 0.5;
            const backZ = ent.z - ent.length * 0.5;
            if (0 >= backZ + 0.35 && 0 <= frontZ - 0.15 && Math.abs(ent.lane - st.visualLane) < 0.48) {
              const safeHeight = ent.hasRamp ? roofH - 0.85 : roofH - 0.55;
              if (st.jumpY < safeHeight) {
                if (handleCrash(ent)) break;
              }
            }
          }
        }

        // Cleanup passed entities
        for (let i = entities.length - 1; i >= 0; i--) {
          const e = entities[i];
          if (e.collected || e.z > 12 + e.length * 0.5) {
            scene.remove(e.mesh);
            entities.splice(i, 1);
          }
        }

        // ---------------------------------------------------------------------
        // Articulated Subway Surfers Kinematics (Sprint / Jump / Roll / Surf)
        // ---------------------------------------------------------------------
        const rx = (st.visualLane - 1) * LANE_WIDTH;
        const inAir = st.jumpY > floorY + 0.08;
        const surfing = st.hoverboardTimer > 0;

        runner.root.position.set(rx, st.jumpY, 0);
        runner.root.rotation.z = (st.visualLane - st.lane) * 0.3;
        runner.hoverboard.visible = surfing;

        // 360° Forward Roll Spin + Squash-and-stretch on landing
        if (st.rollSpinTimer > 0) {
          const rollPct = 1 - st.rollSpinTimer / 0.44;
          runner.rollPivot.rotation.x = -rollPct * Math.PI * 2;
          runner.rollPivot.position.y = 0.54;
          runner.bodyGroup.scale.set(1.06, 0.72, 1.06);
        } else if (st.slideTimer > 0) {
          runner.rollPivot.rotation.x = 0;
          runner.rollPivot.position.y = 0.58;
          runner.bodyGroup.scale.set(1.05, 0.65, 1.05);
        } else if (st.landSquashTimer > 0) {
          const sq = st.landSquashTimer / 0.14;
          runner.rollPivot.rotation.x = 0;
          runner.rollPivot.position.y = 0.9;
          runner.bodyGroup.scale.set(1 + sq * 0.12, 1 - sq * 0.16, 1 + sq * 0.12);
        } else {
          runner.rollPivot.rotation.x = 0;
          runner.rollPivot.position.y = 0.9;
          runner.bodyGroup.scale.set(1, 1, 1);
        }

        if (surfing) {
          // Sideways snowboard surf stance (like Tricky in unnamed__5!)
          runner.bodyGroup.rotation.y = THREE.MathUtils.damp(runner.bodyGroup.rotation.y, 0.92, 14, dt);
          runner.bodyGroup.rotation.x = 0.06;
          runner.leftHip.rotation.x = -0.22;
          runner.rightHip.rotation.x = 0.22;
          runner.leftKnee.rotation.x = 0.35;
          runner.rightKnee.rotation.x = 0.35;
          runner.leftShoulder.rotation.z = -1.05;
          runner.rightShoulder.rotation.z = 1.05;
          runner.leftShoulder.rotation.x = 0;
          runner.rightShoulder.rotation.x = 0;
          runner.leftElbow.rotation.x = -0.2;
          runner.rightElbow.rotation.x = -0.2;

          const flamePulse = 0.85 + Math.sin(st.elapsed * 32) * 0.28;
          runner.jetFlameL.scale.set(1, flamePulse, 1);
          runner.jetFlameR.scale.set(1, flamePulse, 1);
        } else {
          runner.bodyGroup.rotation.y = THREE.MathUtils.damp(runner.bodyGroup.rotation.y, 0, 14, dt);
          runner.leftShoulder.rotation.z = -0.14;
          runner.rightShoulder.rotation.z = 0.14;

          if (inAir) {
            // Dynamic athletic airborne jump pose
            runner.bodyGroup.rotation.x = THREE.MathUtils.damp(
              runner.bodyGroup.rotation.x,
              THREE.MathUtils.clamp(-st.jumpVel * 0.018, -0.22, 0.22),
              10,
              dt
            );
            runner.leftHip.rotation.x = -0.78;
            runner.leftKnee.rotation.x = 1.25;
            runner.rightHip.rotation.x = 0.35;
            runner.rightKnee.rotation.x = 0.65;
            runner.leftShoulder.rotation.x = -0.85;
            runner.rightShoulder.rotation.x = 0.45;
            runner.leftElbow.rotation.x = -0.7;
            runner.rightElbow.rotation.x = -0.6;
          } else {
            // Crisp sprinter stride cycle (knees kick + vertical bob)
            const cycle = st.elapsed * st.speed * 0.98;
            const s = Math.sin(cycle);
            const bob = Math.abs(Math.cos(cycle)) * 0.08;
            runner.root.position.y += bob;
            runner.bodyGroup.rotation.x = 0.16;

            runner.leftHip.rotation.x = s * 0.92;
            runner.rightHip.rotation.x = -s * 0.92;
            runner.leftKnee.rotation.x = Math.max(0.12, -s * 1.18 + 0.38);
            runner.rightKnee.rotation.x = Math.max(0.12, s * 1.18 + 0.38);

            runner.leftShoulder.rotation.x = -s * 0.85;
            runner.rightShoulder.rotation.x = s * 0.85;
            runner.leftElbow.rotation.x = -0.95;
            runner.rightElbow.rotation.x = -0.95;
          }
        }

        runner.pigtailL.rotation.z = Math.sin(st.elapsed * 14) * 0.18;
        runner.pigtailR.rotation.z = -Math.sin(st.elapsed * 14) * 0.18;

        // Contact shadow tracks beneath runner
        contactShadow.position.set(rx, floorY + 0.03, 0);
        const airHeight = Math.max(0, st.jumpY - floorY);
        const sScale = Math.max(0.45, 1 - airHeight * 0.18);
        contactShadow.scale.set(sScale, sScale, 1);

        // Chasing Inspector Guard + Bulldog (opening chase & shield break)
        const targetPursuerZ =
          st.pursuerAlertTimer > 0 ? THREE.MathUtils.lerp(3.2, 6.2, 1 - st.pursuerAlertTimer / 3.4) : 14.0;
        pursuers.root.position.z = THREE.MathUtils.damp(pursuers.root.position.z, targetPursuerZ, 3.5, dt);
        pursuers.root.position.x = THREE.MathUtils.damp(pursuers.root.position.x, rx * 0.85, 6, dt);
        pursuers.root.visible = pursuers.root.position.z < 11.5;
        if (pursuers.root.visible) {
          const ps = Math.sin(st.elapsed * 14);
          pursuers.guardLeftLeg.rotation.x = ps * 0.7;
          pursuers.guardRightLeg.rotation.x = -ps * 0.7;
          pursuers.guardLeftArm.rotation.x = -ps * 0.75;
          pursuers.guardRightArm.rotation.x = ps * 0.75;
          pursuers.dogGroup.position.y = 0.34 + Math.abs(ps) * 0.16;
        }

        // Opening Camera Sweep (first 1.9s) -> Trailing Action Cam
        const introT = Math.min(1, st.elapsed / 1.9);
        const introEase = 1 - Math.pow(1 - introT, 3);
        const camOffsetX = THREE.MathUtils.lerp(2.2, 0, introEase);
        const shakeX = st.shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
        const shakeY = st.shakeTimer > 0 ? (Math.random() - 0.5) * 0.35 : 0;

        camera.position.x = THREE.MathUtils.damp(camera.position.x, rx * 0.44 + camOffsetX, 8, dt) + shakeX;
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 4.15 + st.jumpY * 0.42, 7, dt) + shakeY;
        camera.position.z = THREE.MathUtils.lerp(7.6, 6.2, introEase);
        camera.lookAt(rx * 0.16, 1.38 + st.jumpY * 0.25, -20);

        // Win Check (Stage 3 End = 1300m)
        if (!st.finished && st.dist >= STAGE_3_END) {
          st.dist = STAGE_3_END;
          st.finished = true;
          stopSubwayLoop();
          playSuccessSound();
          try {
            confetti({ particleCount: 130, spread: 85, origin: { y: 0.65 } });
          } catch {}
          setResult('WIN');
          onWin(payout);
        }

        hudAccum += dt;
        if (hudAccum >= 0.08 || st.finished) {
          hudAccum = 0;
          const totalScore = Math.floor(st.dist * st.scoreMult * 3 + st.coins * 15);
          setHud({
            dist: Math.min(STAGE_3_END, Math.floor(st.dist)),
            score: totalScore,
            scoreMult: st.scoreMult,
            coins: st.coins,
            stage: st.stage,
            hoverboards: st.hoverboards,
            boardActive: st.hoverboardTimer > 0,
            magnetActive: st.magnetTimer > 0,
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
      stopSubwayLoop();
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

  const handleSelectCharacter = (nextChar: CharacterId) => {
    setCharacter(nextChar);
    playClickSound();
    swapCharacterRef.current?.(nextChar);
  };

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
      // Double-tap anywhere triggers Hoverboard (classic Subway Surfers gesture!)
      const now = performance.now();
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0;
        activateHoverboard();
      } else {
        lastTapRef.current = now;
        doJump();
      }
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
    else if (dy < 0) doJump();
    else doSlide();
  };

  const totalPct = Math.min(100, (hud.dist / STAGE_3_END) * 100);
  const formattedScore = String(hud.score).padStart(6, '0');

  return (
    <div className="w-full h-full bg-slate-950 relative overflow-hidden select-none">
      {/* 3D WebGL Viewport */}
      <div
        ref={mountRef}
        onPointerDown={handleTouchStart}
        onPointerUp={handleTouchEnd}
        className="w-full h-full touch-none cursor-pointer"
      />

      {/* Authentic Subway Surfers HUD (matches screenshots unnamed__2..6) */}
      <div className="absolute top-3 inset-x-3 max-w-xl mx-auto z-20 pointer-events-none space-y-2">
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left: Glossy Light-Blue Rounded Pause Button + Compact Mute */}
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setPaused((p) => !p);
              }}
              aria-label="Pause Game"
              className="w-11 h-11 rounded-xl bg-gradient-to-b from-sky-300 via-sky-400 to-blue-600 border-2 border-white shadow-[0_4px_0_#0f172a] active:translate-y-0.5 flex items-center justify-center text-white cursor-pointer"
            >
              {paused ? <Play className="w-5 h-5 fill-white" /> : <Pause className="w-5 h-5 fill-white" />}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label="Toggle Sound"
              className="w-9 h-9 rounded-xl bg-slate-900/90 border border-white/40 text-amber-300 flex items-center justify-center cursor-pointer shadow-md"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
          </div>

          {/* Top-Right: Navy Pill Multiplier+Star+Score & Coin Counter */}
          <div className="flex flex-col items-end gap-1.5">
            <div className="bg-[#0f172a]/92 border-2 border-white/85 rounded-xl px-3 py-1 shadow-lg flex items-center gap-1.5">
              <span className="text-amber-300 font-black text-xs italic">x{hud.scoreMult}</span>
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span className="text-white font-black text-sm sm:text-base tracking-wider tabular-nums">
                {formattedScore}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {hud.magnetActive && (
                <div className="bg-rose-600 border-2 border-white rounded-xl p-1 text-white shadow-md">
                  <Magnet className="w-3.5 h-3.5" />
                </div>
              )}
              <div className="bg-[#0f172a]/92 border-2 border-white/85 rounded-xl px-3 py-0.5 shadow-lg flex items-center gap-1.5">
                <span className="text-white font-black text-xs sm:text-sm tabular-nums">{hud.coins}</span>
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-amber-400 text-[10px] font-black text-amber-950 border border-amber-200">
                  ★
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Sleek Stage Distance & Payout Progress Strip */}
        <div className="bg-slate-950/80 border border-white/20 rounded-xl px-3 py-1.5 shadow-md">
          <div className="flex items-center justify-between text-[10px] font-black text-slate-200 mb-1">
            <span className="text-cyan-300">
              {gameTitle} · স্টেজ {hud.stage}/৩ ({hud.dist}m / {STAGE_3_END}m)
            </span>
            <span className="text-amber-300">পুরস্কার: ৳{payout}</span>
          </div>
          <div className="relative h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-400 transition-all duration-150"
              style={{ width: `${totalPct}%` }}
            />
            <span className="absolute top-0 bottom-0 left-[26.9%] w-0.5 bg-white/75" />
            <span className="absolute top-0 bottom-0 left-[61.5%] w-0.5 bg-white/75" />
          </div>
        </div>
      </div>

      {/* Stage Transition Banner */}
      {stageBanner && !result && !paused && (
        <div className="absolute top-32 inset-x-4 flex justify-center z-20 pointer-events-none">
          <div className="bg-slate-950/92 border-2 border-amber-300 text-amber-200 px-4 py-2 rounded-2xl text-xs sm:text-sm font-black shadow-2xl">
            {stageBanner}
          </div>
        </div>
      )}

      {/* Bottom Controls Dock (Hoverboard + Touch Controls) */}
      {!result && !paused && (
        <div className="absolute bottom-4 inset-x-3 max-w-xl mx-auto flex items-center justify-between gap-2 z-20">
          <button
            type="button"
            disabled={hud.hoverboards <= 0 || hud.boardActive}
            onClick={activateHoverboard}
            className={`px-3.5 py-2.5 rounded-2xl border-2 font-black text-xs flex items-center gap-1.5 shadow-xl cursor-pointer active:scale-95 ${
              hud.boardActive
                ? 'bg-sky-500 border-white text-white'
                : 'bg-slate-950/90 border-sky-400/80 text-sky-300 disabled:opacity-40'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>বোর্ড ×{hud.hoverboards}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => moveLane(-1)}
              className="w-11 h-11 rounded-2xl bg-slate-950/88 border border-white/30 text-white flex items-center justify-center cursor-pointer active:scale-90"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={doJump}
              className="w-11 h-11 rounded-2xl bg-[#36AB33] border border-white/45 text-white flex items-center justify-center cursor-pointer active:scale-90"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={doSlide}
              className="w-11 h-11 rounded-2xl bg-amber-500 border border-white/45 text-white flex items-center justify-center cursor-pointer active:scale-90"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => moveLane(1)}
              className="w-11 h-11 rounded-2xl bg-slate-950/88 border border-white/30 text-white flex items-center justify-center cursor-pointer active:scale-90"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Pause Overlay (Resume, Switch Jake/Tricky, Exit Lobby) */}
      {paused && !result && (
        <div className="fixed inset-0 z-40 bg-slate-950/85 flex items-center justify-center p-5">
          <div className="bg-slate-900 border-2 border-sky-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl text-white">
            <div className="text-xl font-black text-sky-300">খেলা বিরতি (PAUSED)</div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-300">ক্যারেকটার নির্বাচন করুন:</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectCharacter('jake')}
                  className={`py-2.5 rounded-xl text-xs font-black border-2 cursor-pointer ${
                    character === 'jake'
                      ? 'bg-sky-500 border-white text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  🧢 Jake (জ্যাক)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectCharacter('tricky')}
                  className={`py-2.5 rounded-xl text-xs font-black border-2 cursor-pointer ${
                    character === 'tricky'
                      ? 'bg-rose-500 border-white text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  🕶️ Tricky (ট্রিকি)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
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
                  stopSubwayLoop();
                  onClose();
                }}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-5">
          <div className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl text-white">
            <div className="text-4xl">{result === 'WIN' ? '🛹🏆' : '🚂💥'}</div>
            <div className={`text-2xl font-black ${result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result === 'WIN' ? `৩ স্টেজ সম্পূর্ণ! +৳${payout}` : `স্টেজ ${hud.stage}-এ গার্ড ধরে ফেলেছে!`}
            </div>
            <p className="text-sm font-bold text-slate-300">
              স্কোর: {formattedScore} · দূরত্ব: {hud.dist}m / {STAGE_3_END}m · কয়েন: {hud.coins}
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
                className="px-5 py-3 bg-slate-800 text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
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
