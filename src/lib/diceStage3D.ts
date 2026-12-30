import * as THREE from 'three';
import type { DieType } from '../types/portfolio';
import { formatRollFlavor, getRollGlowPalette } from './dice';

export interface DiceStageController {
  group: THREE.Group;
  roll: (die: DieType, value: number) => void;
  setActive: (active: boolean) => void;
  isRolling: () => boolean;
  step: (dt: number) => boolean;
  dispose: () => void;
}

const FONT_SERIF = 'Georgia, "Times New Roman", serif';
const FONT_MONO = '"JetBrains Mono", monospace';
const FONT_SANS = '"Inter", "Helvetica Neue", Arial, sans-serif';

function buildPolyhedronGeometry(die: DieType): THREE.BufferGeometry {
  switch (die) {
    case 'd4':
      return new THREE.TetrahedronGeometry(0.46, 0);
    case 'd6':
      return new THREE.BoxGeometry(0.56, 0.56, 0.56);
    case 'd8':
      return new THREE.OctahedronGeometry(0.44, 0);
    case 'd10': {
      // Faceted pentagonal trapezohedron approximation (crisp 10-sided silhouette)
      const g = new THREE.OctahedronGeometry(0.44, 0);
      g.scale(1.0, 1.18, 1.0);
      return g;
    }
    case 'd12':
      return new THREE.DodecahedronGeometry(0.42, 0);
    case 'd20':
    default:
      return new THREE.IcosahedronGeometry(0.44, 0);
  }
}

function createRevealTexture(
  die: DieType,
  value: number,
  maxAniso: number
): THREE.CanvasTexture {
  const palette = getRollGlowPalette(die, value);
  const flavor = formatRollFlavor(die, value);
  const w = 680;
  const h = 360;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Soft outer luminous glow halo behind crisp floating badge
  const rad = ctx.createRadialGradient(w / 2, 134, 24, w / 2, 134, 178);
  rad.addColorStop(0, `${palette.accentHex}66`);
  rad.addColorStop(0.55, `${palette.accentHex}22`);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Solid dark carved slate-mahogany floating result banner
  ctx.fillStyle = '#140c08';
  ctx.fillRect(42, 22, w - 84, h - 44);
  ctx.strokeStyle = palette.accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(48, 28, w - 96, h - 56);
  ctx.strokeStyle = 'rgba(255, 245, 214, 0.58)';
  ctx.lineWidth = 2;
  ctx.strokeRect(60, 40, w - 120, h - 80);

  // Top label (e.g., CRITICAL 20 / D20 ROLLED)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.accentHex;
  ctx.font = `700 24px ${FONT_MONO}`;
  ctx.fillText(`✦  ${palette.badgeText}  ✦`, w / 2, 80);

  // Huge razor-sharp glowing result number
  ctx.shadowColor = palette.accentHex;
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#fff8e8';
  ctx.font = `700 128px ${FONT_SERIF}`;
  ctx.fillText(String(value), w / 2, 184);
  ctx.shadowBlur = 0;

  // Compact crisp flavor caption
  ctx.fillStyle = '#f2e2c2';
  ctx.font = `600 23px ${FONT_SANS}`;
  ctx.fillText(flavor, w / 2, 284);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

export function createDiceStageController(
  trayCenterX: number,
  trayCenterZ: number,
  maxAniso: number
): DiceStageController {
  const group = new THREE.Group();
  group.position.set(trayCenterX, 0, trayCenterZ);

  // Hero active tumbling polyhedral die
  const diePivot = new THREE.Group();
  const restY = 0.42;
  diePivot.position.set(0, restY, 0);
  diePivot.visible = false;

  const dieMat = new THREE.MeshStandardMaterial({
    color: 0x2c4b85,
    roughness: 0.34,
    metalness: 0.58,
    flatShading: true,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xf4d27c,
    transparent: true,
    opacity: 0.92,
  });

  let currentDieType: DieType = 'd20';
  let dieMesh = new THREE.Mesh(buildPolyhedronGeometry('d20'), dieMat);
  dieMesh.castShadow = true;
  dieMesh.receiveShadow = true;
  let edgeLines = new THREE.LineSegments(new THREE.EdgesGeometry(dieMesh.geometry), edgeMat);
  dieMesh.add(edgeLines);
  diePivot.add(dieMesh);
  group.add(diePivot);

  // Glowing halo ring beneath & around the levitating rolled die
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffe484,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    toneMapped: false,
    depthWrite: false,
  });
  const haloRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.68, 8), haloMat);
  haloRing.position.set(0, 1.38, 0);
  haloRing.rotation.x = -Math.PI / 2;
  haloRing.visible = false;
  group.add(haloRing);

  // Dynamic glow light erupting when the roll floats up
  const glowLight = new THREE.PointLight(0xffd15c, 0, 9.5, 1.35);
  glowLight.position.set(0, 1.7, 0.35);
  glowLight.visible = false;
  group.add(glowLight);

  // Floating crisp result plaque rendered right above the glowing levitating die
  const revealMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    toneMapped: false,
    depthWrite: false,
  });
  const revealPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 1.14), revealMat);
  revealPlane.position.set(0, 2.38, 0.16);
  revealPlane.renderOrder = 9;
  revealPlane.visible = false;
  group.add(revealPlane);

  // Sparkle burst motes circling the glowing revealed roll
  const moteCount = 16;
  const moteGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xffe484,
    transparent: true,
    opacity: 0,
    toneMapped: false,
    depthWrite: false,
  });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motes.userData.sharedMaterial = true;
  motes.visible = false;
  const moteDummy = new THREE.Object3D();
  group.add(motes);

  let revealTexture: THREE.CanvasTexture | null = null;
  let active = false;
  let phase: 'idle' | 'tumble' | 'float' = 'idle';
  let elapsed = 0;

  // Physics state for real visible dice tumble inside tray
  let x = 0;
  let y = restY;
  let z = 0;
  let vx = 0;
  let vy = 0;
  let vz = 0;
  let rx = 0;
  let ry = 0;
  let rz = 0;
  let vrx = 0;
  let vry = 0;
  let vrz = 0;
  let bounces = 0;
  let floatTime = 0;
  let currentPalette = getRollGlowPalette('d20', 20);

  function swapGeometryIfNeeded(die: DieType) {
    if (die === currentDieType) return;
    currentDieType = die;
    dieMesh.geometry.dispose();
    edgeLines.geometry.dispose();
    const nextGeo = buildPolyhedronGeometry(die);
    dieMesh.geometry = nextGeo;
    edgeLines.geometry = new THREE.EdgesGeometry(nextGeo);
  }

  return {
    group,
    roll: (die, value) => {
      swapGeometryIfNeeded(die);
      currentPalette = getRollGlowPalette(die, value);
      dieMat.color.setHex(currentPalette.bodyHex);
      dieMat.emissive.setHex(currentPalette.lightHex);
      dieMat.emissiveIntensity = 0.08;
      haloMat.color.setHex(currentPalette.ringHex);
      glowLight.color.setHex(currentPalette.lightHex);
      moteMat.color.setHex(currentPalette.ringHex);

      if (revealTexture) revealTexture.dispose();
      revealTexture = createRevealTexture(die, value, maxAniso);
      revealMat.map = revealTexture;
      revealMat.needsUpdate = true;
      revealMat.opacity = 0;
      revealPlane.visible = false;
      haloRing.visible = false;
      haloMat.opacity = 0;
      motes.visible = false;
      moteMat.opacity = 0;
      glowLight.intensity = 0;
      glowLight.visible = false;

      // Launch visibly from the side/front of the tray with crisp bounces & spin
      x = -0.58;
      z = 0.34;
      y = 1.25;
      vx = 1.5 + (Math.random() - 0.5) * 0.35;
      vz = -0.9 + (Math.random() - 0.5) * 0.35;
      vy = 2.1 + Math.random() * 0.45;
      rx = Math.random() * Math.PI * 2;
      ry = Math.random() * Math.PI * 2;
      rz = Math.random() * Math.PI * 2;
      vrx = (Math.random() > 0.5 ? 1 : -1) * (11.5 + Math.random() * 3.5);
      vry = (Math.random() > 0.5 ? 1 : -1) * (9.5 + Math.random() * 3.5);
      vrz = (Math.random() > 0.5 ? 1 : -1) * (10.5 + Math.random() * 3.0);
      bounces = 0;
      floatTime = 0;
      phase = 'tumble';
      diePivot.visible = true;
      diePivot.position.set(x, y, z);
      diePivot.rotation.set(rx, ry, rz);
      diePivot.scale.setScalar(1.0);
    },
    setActive: (on) => {
      active = on;
      if (!on) {
        phase = 'idle';
        diePivot.visible = false;
        haloRing.visible = false;
        revealPlane.visible = false;
        motes.visible = false;
        glowLight.visible = false;
      }
    },
    isRolling: () => phase === 'tumble',
    step: (dt) => {
      if (!active || phase === 'idle') return false;
      elapsed += dt;

      if (phase === 'tumble') {
        vy -= 17.5 * dt;
        x += vx * dt;
        y += vy * dt;
        z += vz * dt;
        rx += vrx * dt;
        ry += vry * dt;
        rz += vrz * dt;

        // Soft containment inside felt tray inner walls
        const limX = 0.92;
        const limZ = 0.78;
        if (x < -limX) {
          x = -limX;
          vx = Math.abs(vx) * 0.65;
        } else if (x > limX) {
          x = limX;
          vx = -Math.abs(vx) * 0.65;
        }
        if (z < -limZ) {
          z = -limZ;
          vz = Math.abs(vz) * 0.65;
        } else if (z > limZ) {
          z = limZ;
          vz = -Math.abs(vz) * 0.65;
        }

        if (y <= restY) {
          y = restY;
          if (Math.abs(vy) > 1.2 && bounces < 2) {
            vy = -vy * 0.48;
            vx *= 0.62;
            vz *= 0.62;
            vrx *= 0.56;
            vry *= 0.56;
            vrz *= 0.56;
            bounces += 1;
          } else {
            // Finished bouncing! Transition to majestic levitating glow reveal!
            phase = 'float';
            floatTime = 0;
            revealPlane.visible = true;
            haloRing.visible = true;
            motes.visible = true;
            glowLight.visible = true;
          }
        }

        diePivot.position.set(x, y, z);
        diePivot.rotation.set(rx, ry, rz);
        return true;
      }

      // Phase === 'float': float smoothly upward to center stage and glow brightly!
      floatTime += dt;
      const revealT = THREE.MathUtils.clamp(floatTime / 0.55, 0, 1);
      const eased = 1 - Math.pow(1 - revealT, 3);
      const bob = Math.sin(floatTime * 2.2) * 0.06 * eased;

      x = THREE.MathUtils.damp(x, 0, 6.5, dt);
      z = THREE.MathUtils.damp(z, 0.06, 6.5, dt);
      y = THREE.MathUtils.damp(y, 1.38 + bob, 6.0, dt);

      diePivot.position.set(x, y, z);
      diePivot.scale.setScalar(THREE.MathUtils.lerp(1.0, 1.24, eased));
      diePivot.rotation.y += dt * 0.85;
      diePivot.rotation.x = THREE.MathUtils.damp(diePivot.rotation.x, 0.25, 4.5, dt);
      diePivot.rotation.z = THREE.MathUtils.damp(diePivot.rotation.z, 0, 4.5, dt);

      dieMat.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.72, eased) + Math.sin(floatTime * 3.0) * 0.08 * eased;
      glowLight.intensity = THREE.MathUtils.lerp(0, 16, eased);

      haloRing.position.set(x, y - 0.14, z);
      haloRing.scale.setScalar(THREE.MathUtils.lerp(0.4, 1.18, eased) + Math.sin(floatTime * 2.6) * 0.04 * eased);
      haloRing.rotation.z = floatTime * 0.9;
      haloMat.opacity = eased * 0.82;

      revealPlane.position.set(0, 2.34 + bob * 0.75, 0.18);
      revealMat.opacity = eased;

      // Orbiting radiant sparkles around the revealed roll
      moteMat.opacity = eased * 0.86;
      for (let i = 0; i < moteCount; i++) {
        const ang = (i / moteCount) * Math.PI * 2 + floatTime * (0.9 + (i % 2) * 0.35);
        const rad = 0.72 + Math.sin(floatTime * 2.1 + i) * 0.14;
        const my = y + Math.sin(floatTime * 2.5 + i * 0.9) * 0.38;
        moteDummy.position.set(x + Math.cos(ang) * rad, my, z + Math.sin(ang) * rad);
        moteDummy.rotation.set(ang, ang * 1.4, 0);
        moteDummy.scale.setScalar(eased * (0.65 + (i % 3) * 0.28));
        moteDummy.updateMatrix();
        motes.setMatrixAt(i, moteDummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;

      return true;
    },
    dispose: () => {
      dieMesh.geometry.dispose();
      edgeLines.geometry.dispose();
      dieMat.dispose();
      edgeMat.dispose();
      haloRing.geometry.dispose();
      haloMat.dispose();
      revealPlane.geometry.dispose();
      revealMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      if (revealTexture) revealTexture.dispose();
    },
  };
}
