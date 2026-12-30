import * as THREE from 'three';
import type { CertificationBadge } from '../types/portfolio';
import { computeChestBadgeOffsets } from './chestChoreography';
import { VoxelGrid } from './voxelBuilder';

interface BadgeGemActor {
  badge: CertificationBadge;
  group: THREE.Group;
  sculpture: THREE.Group;
  halo: THREE.Mesh;
  labelPlane: THREE.Mesh;
  labelMat: THREE.MeshBasicMaterial;
  hitMesh: THREE.Mesh;
  baseOffset: { x: number; y: number; z: number; yaw: number };
  currentPos: THREE.Vector3;
  currentScale: number;
}

export interface ChestBadgesController {
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
  detailPlane: THREE.Mesh;
  setOpenProgress: (openFactor: number, active: boolean) => void;
  setHoveredIndex: (idx: number) => boolean;
  setSelectedIndex: (idx: number) => void;
  getSelectedIndex: () => number;
  getSelectedBadge: () => CertificationBadge | null;
  getBadgeIndexFromObject: (obj: THREE.Object3D) => number;
  step: (dt: number, elapsedSec: number) => boolean;
  dispose: () => void;
}

const LABEL_FONT_SERIF = 'Georgia, "Times New Roman", serif';
const LABEL_FONT_MONO = '"JetBrains Mono", monospace';
const LABEL_FONT_SANS = '"Inter", "Helvetica Neue", Arial, sans-serif';

function wrapCanvasLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function createGemLabelTexture(badge: CertificationBadge, maxAniso: number): THREE.CanvasTexture {
  const w = 640;
  const h = 216;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Rich solid dark-mahogany floating plaque with gilded border for crisp contrast inside chest
  ctx.fillStyle = '#160d09';
  ctx.fillRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = badge.accentColor;
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.strokeStyle = 'rgba(248, 218, 156, 0.58)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Corner brass rivets
  const rivets = [
    [22, 22],
    [w - 22, 22],
    [22, h - 22],
    [w - 22, h - 22],
  ];
  ctx.fillStyle = '#e6c06c';
  for (const [rx, ry] of rivets) {
    ctx.fillRect(rx - 5, ry - 5, 10, 10);
  }

  // Status tag (PLANNED / VERIFIED)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = badge.accentColor;
  ctx.font = `700 24px ${LABEL_FONT_MONO}`;
  ctx.fillText(badge.status === 'planned' ? '✦  PLANNED BADGE  ✦' : '✦  VERIFIED  ✦', w / 2, 52);

  // Crisp large badge title
  ctx.fillStyle = '#fff8ea';
  ctx.font = `700 44px ${LABEL_FONT_SERIF}`;
  const titleLines = wrapCanvasLines(ctx, badge.title, w - 58).slice(0, 2);
  if (titleLines.length === 1) {
    ctx.fillText(titleLines[0], w / 2, 114);
    ctx.fillStyle = '#efd7a8';
    ctx.font = `600 24px ${LABEL_FONT_SANS}`;
    ctx.fillText(badge.issuer, w / 2, 168);
  } else {
    ctx.font = `700 36px ${LABEL_FONT_SERIF}`;
    ctx.fillText(titleLines[0], w / 2, 98);
    ctx.fillText(titleLines[1], w / 2, 138);
    ctx.fillStyle = '#efd7a8';
    ctx.font = `600 22px ${LABEL_FONT_SANS}`;
    ctx.fillText(badge.issuer, w / 2, 176);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createDetailPlaqueTexture(badge: CertificationBadge, maxAniso: number): THREE.CanvasTexture {
  const w = 920;
  const h = 440;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#160d09';
  ctx.fillRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = '#d9b56c';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = badge.accentColor;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(22, 22, w - 44, h - 44);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  ctx.fillStyle = badge.accentColor;
  ctx.font = `700 24px ${LABEL_FONT_MONO}`;
  ctx.fillText(
    badge.status === 'planned' ? 'PLANNED CERTIFICATION SLOT' : 'VERIFIED CERTIFICATION',
    52,
    46
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2d99d';
  ctx.fillText(badge.date.toUpperCase(), w - 52, 46);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#fff6e3';
  ctx.font = `700 48px ${LABEL_FONT_SERIF}`;
  ctx.fillText(badge.title, 52, 88);

  ctx.fillStyle = '#e5cfa5';
  ctx.font = `600 26px ${LABEL_FONT_SANS}`;
  ctx.fillText(badge.issuer, 52, 148);

  ctx.fillStyle = '#d9b56c';
  ctx.fillRect(52, 190, w - 104, 3);

  ctx.fillStyle = '#f5ead6';
  ctx.font = `500 26px ${LABEL_FONT_SANS}`;
  const lines = wrapCanvasLines(ctx, badge.summary, w - 104).slice(0, 4);
  lines.forEach((line, i) => ctx.fillText(line, 52, 214 + i * 36));

  // Skill tags row
  let tx = 52;
  const ty = h - 78;
  ctx.font = `700 20px ${LABEL_FONT_MONO}`;
  for (const skill of badge.skills.slice(0, 4)) {
    const label = skill.toUpperCase();
    const tw = ctx.measureText(label).width + 32;
    ctx.fillStyle = 'rgba(217, 181, 108, 0.16)';
    ctx.fillRect(tx, ty, tw, 40);
    ctx.strokeStyle = badge.accentColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx, ty, tw, 40);
    ctx.fillStyle = '#fff2d2';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, tx + 16, ty + 20);
    ctx.textBaseline = 'top';
    tx += tw + 16;
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d9b56c';
  ctx.font = `700 18px ${LABEL_FONT_MONO}`;
  ctx.fillText(badge.credentialUrl ? 'CLICK TO VERIFY ↗' : 'CLICK OUTSIDE TO BACK', w - 52, ty + 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function buildFloatingBadgeSculpture(badge: CertificationBadge): THREE.Group {
  const vg = new VoxelGrid();
  const primary = new THREE.Color(badge.primaryColor).getHex();
  const accent = new THREE.Color(badge.accentColor).getHex();

  if (badge.shape === 'shield') {
    // Rich heraldic gold-rimmed cloud crest shield (voxel-faceted!)
    vg.fillBox(-3, 2, -1, 3, 5, 0, accent, 'metal');
    vg.fillBox(-2, 1, -1, 2, 4, 1, primary, 'matte');
    vg.fillBox(-1, 0, -1, 1, 1, 0, accent, 'metal');
    vg.set(0, -1, 0, accent, 'metal');
    // Glowing inner cloud diamond core
    vg.fillBox(-1, 3, 1, 1, 4, 1, 0xfff0b3, 'emissive');
    vg.set(0, 2, 1, accent, 'emissive');
    // Front rim accent
    vg.set(-2, 5, 1, accent, 'metal');
    vg.set(2, 5, 1, accent, 'metal');
    return vg.buildGroup({ voxelSize: 0.082, castShadow: true, receiveShadow: false });
  }

  // Faceted radiant crystal gem for AI / ML Certification (and fallback)
  vg.fillBox(-2, 2, -1, 2, 4, 1, primary, 'metal');
  vg.fillBox(-1, 1, -1, 1, 5, 1, primary, 'metal');
  vg.set(0, 6, 0, accent, 'emissive');
  vg.set(0, 0, 0, accent, 'emissive');
  vg.set(-3, 3, 0, accent, 'emissive');
  vg.set(3, 3, 0, accent, 'emissive');
  vg.set(0, 3, 2, 0xc7f9ff, 'emissive');
  vg.set(0, 3, -2, accent, 'emissive');
  vg.set(-1, 5, 1, accent, 'emissive');
  vg.set(1, 5, 1, accent, 'emissive');
  return vg.buildGroup({ voxelSize: 0.082, castShadow: true, receiveShadow: false });
}

export function createChestBadgesController(
  certifications: CertificationBadge[],
  maxAniso: number
): ChestBadgesController {
  const group = new THREE.Group();
  group.position.set(0, 0.36, 0);

  const offsets = computeChestBadgeOffsets(certifications.length);
  const actors: BadgeGemActor[] = [];
  const hitMeshes: THREE.Object3D[] = [];
  const textures: THREE.Texture[] = [];

  certifications.forEach((badge, idx) => {
    const off = offsets[idx] ?? { x: 0, y: 0, z: 0, yaw: 0 };
    const actorGroup = new THREE.Group();
    actorGroup.position.set(off.x, off.y, off.z);

    const sculpture = buildFloatingBadgeSculpture(badge);
    sculpture.position.set(0, 0.08, 0);
    sculpture.rotation.y = off.yaw;
    actorGroup.add(sculpture);

    // Subtle glowing crystalline ring halo circling beneath/around each floating gem
    const haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(badge.accentColor),
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 6), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(0, -0.02, 0);
    actorGroup.add(halo);

    // Crisp floating name-plate directly below the gem (visible when chest opens!)
    const labelTex = createGemLabelTexture(badge, maxAniso);
    textures.push(labelTex);
    const labelMat = new THREE.MeshBasicMaterial({
      map: labelTex,
      transparent: true,
      opacity: 0,
      toneMapped: false,
      depthWrite: false,
    });
    const labelPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.31), labelMat);
    labelPlane.position.set(0, -0.25, 0.24);
    labelPlane.renderOrder = 6;
    actorGroup.add(labelPlane);

    // Generous raycast hitbox for clicking the gem OR its plaque inside the open chest
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.92, 0.65),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(0, 0.06, 0.06);
    hitMesh.layers.set(1);
    hitMesh.userData = { type: 'chest_badge', badgeIndex: idx };
    actorGroup.add(hitMesh);
    hitMeshes.push(hitMesh);

    group.add(actorGroup);
    actors.push({
      badge,
      group: actorGroup,
      sculpture,
      halo,
      labelPlane,
      labelMat,
      hitMesh,
      baseOffset: off,
      currentPos: new THREE.Vector3(off.x, off.y, off.z),
      currentScale: 0.72,
    });
  });

  // Floating 3D detail plaque shown when a user clicks one of the floating gems inside the chest
  const detailMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    toneMapped: false,
    depthWrite: false,
  });
  const detailPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.77), detailMat);
  detailPlane.position.set(0, -0.02, 0.42);
  detailPlane.visible = false;
  detailPlane.renderOrder = 8;
  group.add(detailPlane);

  const detailTextures = certifications.map((b) => {
    const t = createDetailPlaqueTexture(b, maxAniso);
    textures.push(t);
    return t;
  });

  // Subtle floating golden pixel dust motes rising out of the open velvet chest
  const moteCount = 18;
  const moteGeo = new THREE.BoxGeometry(0.036, 0.036, 0.036);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xffe28a,
    transparent: true,
    opacity: 0,
    toneMapped: false,
    depthWrite: false,
  });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motes.userData.sharedMaterial = true;
  const moteDummy = new THREE.Object3D();
  const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
    x: (Math.sin(i * 12.9898) * 0.5) * 1.45,
    z: (Math.cos(i * 78.233) * 0.5) * 0.82,
    speed: 0.25 + (i % 5) * 0.09,
    phase: i * 1.37,
    scale: 0.65 + (i % 3) * 0.35,
  }));
  group.add(motes);

  let openFactor = 0;
  let isActive = false;
  let hoveredIdx = -1;
  let selectedIdx = -1;
  let detailOpacity = 0;
  let elapsedLocal = 0;

  return {
    group,
    hitMeshes,
    detailPlane,
    setOpenProgress: (factor, active) => {
      openFactor = THREE.MathUtils.clamp(factor, 0, 1);
      isActive = active;
      group.position.y = THREE.MathUtils.lerp(0.36, 1.18, openFactor);
      if (!active && openFactor < 0.05) {
        selectedIdx = -1;
        hoveredIdx = -1;
        detailOpacity = 0;
        detailPlane.visible = false;
      }
    },
    setHoveredIndex: (idx) => {
      if (hoveredIdx === idx) return false;
      hoveredIdx = idx;
      return true;
    },
    setSelectedIndex: (idx) => {
      selectedIdx = idx >= 0 && idx < actors.length ? idx : -1;
      if (selectedIdx >= 0) {
        detailMat.map = detailTextures[selectedIdx];
        detailMat.needsUpdate = true;
        detailPlane.visible = true;
      }
    },
    getSelectedIndex: () => selectedIdx,
    getSelectedBadge: () => (selectedIdx >= 0 ? actors[selectedIdx]?.badge ?? null : null),
    getBadgeIndexFromObject: (obj) => {
      const idx = obj.userData?.badgeIndex;
      return typeof idx === 'number' ? idx : -1;
    },
    step: (dt, _elapsedSec) => {
      if (!isActive && openFactor <= 0.01) {
        moteMat.opacity = 0;
        actors.forEach((a) => {
          a.labelMat.opacity = 0;
          (a.halo.material as THREE.MeshBasicMaterial).opacity = 0;
        });
        detailPlane.visible = false;
        return false;
      }

      elapsedLocal += dt;

      // Keep pixel dust motes gently rising inside the open chest
      moteMat.opacity = openFactor * 0.72;
      for (let i = 0; i < moteCount; i++) {
        const s = moteSeeds[i];
        const rise = ((elapsedLocal * s.speed + s.phase) % 1.35) - 0.35;
        const swayX = Math.sin(elapsedLocal * 1.1 + s.phase) * 0.08;
        moteDummy.position.set(s.x + swayX, rise, s.z);
        moteDummy.rotation.set(0, elapsedLocal * 0.8 + s.phase, 0);
        const fadeScale = s.scale * openFactor * Math.sin(THREE.MathUtils.clamp((rise + 0.35) / 1.35, 0, 1) * Math.PI);
        moteDummy.scale.setScalar(Math.max(0.01, fadeScale));
        moteDummy.updateMatrix();
        motes.setMatrixAt(i, moteDummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;

      // Animate floating crystalline gems / shields + crisp labels
      actors.forEach((a, idx) => {
        const isSelected = selectedIdx === idx;
        const isOtherWhileSelected = selectedIdx >= 0 && !isSelected;
        const isHovered = hoveredIdx === idx;

        const bob = Math.sin(elapsedLocal * 2.1 + idx * 1.65) * 0.055 * openFactor;
        const targetX = isSelected ? 0 : isOtherWhileSelected ? a.baseOffset.x * 1.55 : a.baseOffset.x;
        const targetY =
          (isSelected ? 0.52 : isOtherWhileSelected ? 0.14 : a.baseOffset.y + 0.06) + bob;
        const targetZ = isSelected ? 0.44 : isOtherWhileSelected ? -0.14 : a.baseOffset.z + 0.14;
        const targetScale =
          (isSelected ? 1.18 : isHovered ? 1.06 : isOtherWhileSelected ? 0.65 : 0.94) *
          THREE.MathUtils.lerp(0.68, 1.0, openFactor);

        a.currentPos.x = THREE.MathUtils.damp(a.currentPos.x, targetX, 8, dt);
        a.currentPos.y = THREE.MathUtils.damp(a.currentPos.y, targetY, 8, dt);
        a.currentPos.z = THREE.MathUtils.damp(a.currentPos.z, targetZ, 8, dt);
        a.currentScale = THREE.MathUtils.damp(a.currentScale, targetScale, 9, dt);

        a.group.position.copy(a.currentPos);
        a.sculpture.scale.setScalar(a.currentScale);
        a.sculpture.rotation.y =
          a.baseOffset.yaw + Math.sin(elapsedLocal * 0.95 + idx * 1.2) * (isSelected ? 0.55 : 0.34);

        const haloMat = a.halo.material as THREE.MeshBasicMaterial;
        const haloGoal = (isSelected ? 0.85 : isHovered ? 0.68 : 0.38) * openFactor;
        haloMat.opacity = THREE.MathUtils.damp(haloMat.opacity, haloGoal, 8, dt);
        a.halo.scale.setScalar(isSelected ? 1.32 : isHovered ? 1.16 : 0.95);
        a.halo.rotation.z = elapsedLocal * (isSelected ? 1.1 : 0.45);

        // Show crisp solid name-plate immediately when chest opens; fade out when detail plaque is active
        const labelGoal = isSelected ? 0 : isOtherWhileSelected ? openFactor * 0.45 : openFactor;
        a.labelMat.opacity = labelGoal;
        a.labelPlane.visible = a.labelMat.opacity > 0.02;
      });

      const detailGoal = selectedIdx >= 0 && openFactor > 0.6 ? 1 : 0;
      detailOpacity = THREE.MathUtils.damp(detailOpacity, detailGoal, 10, dt);
      detailMat.opacity = detailOpacity;
      detailPlane.visible = detailOpacity > 0.02;

      return isActive || openFactor > 0.01;
    },
    dispose: () => {
      textures.forEach((t) => t.dispose());
      moteGeo.dispose();
      moteMat.dispose();
    },
  };
}
