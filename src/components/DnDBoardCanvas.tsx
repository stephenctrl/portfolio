import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CameraPreset,
  CertificationBadge,
  DieType,
  PieceArchetype,
  ProfileData,
  ProjectRepo,
  ScreenOrigin,
  VectorCoord,
} from '../types/portfolio';
import { createMiniaturePiece, type BuiltMiniature } from '../lib/miniatures';
import { evaluateChestCameraStage } from '../lib/chestChoreography';
import {
  buildTabletopWorld,
  type TabletopWorld,
} from '../lib/tabletopProps';
import { createDetailedContactShadowTexture } from '../lib/textures';
import {
  BOOK_OPEN_SPAN_H,
  BOOK_OPEN_SPAN_W,
  BOOK_PAGE_H,
  BOOK_PAGE_W,
} from '../lib/cvBook3D';
import {
  QUEST_CARD_H,
  QUEST_CARD_W,
  createQuestCard3D,
} from '../lib/questCard3D';
import { dndAudio } from '../lib/dndAudio';

export interface HeldPieceInfo {
  repo: ProjectRepo;
  archetype: PieceArchetype;
  screenX: number;
  screenY: number;
}

export interface HoverInfo {
  kind: 'piece' | 'sheet' | 'chest' | 'dice' | 'book';
  label: string;
  screenX: number;
  screenY: number;
  repo?: ProjectRepo;
  archetype?: PieceArchetype;
}

export interface BookStatusInfo {
  open: boolean;
  pageStart: number;
  pageEnd: number;
  totalPages: number;
  canPrev: boolean;
  canNext: boolean;
}

export interface BoardCanvasHandle {
  moveCameraTo: (preset: CameraPreset) => void;
  focusPiece: (repoName: string) => ScreenOrigin | null;
  getSheetOrigin: () => ScreenOrigin;
  getChestOrigin: () => ScreenOrigin;
  getDiceOrigin: () => ScreenOrigin;
  scrollSheetBy: (deltaPx: number) => void;
  bookNextPage: () => void;
  bookPrevPage: () => void;
  triggerDiceRoll: (die: DieType, value: number) => void;
  openQuestCard: (repo: ProjectRepo, archetype: PieceArchetype, index: number, total: number) => void;
  closeQuestCard: () => void;
  resetPieces: () => void;
}

interface DnDBoardCanvasProps {
  projects: ProjectRepo[];
  profile: ProfileData;
  certifications: CertificationBadge[];
  chestOpen: boolean;
  diceOpen: boolean;
  sheetLocked: boolean;
  bookOpen: boolean;
  cameraPreset: CameraPreset;
  presetTrigger: number;
  resetLayoutTrigger: number;
  handleRef?: React.MutableRefObject<BoardCanvasHandle | null>;
  onSelectRepo: (repo: ProjectRepo, archetype: PieceArchetype, origin: ScreenOrigin) => void;
  onOpenSheet: (origin: ScreenOrigin) => void;
  onExitSheet: () => void;
  onOpenBook: () => void;
  onExitBook: () => void;
  onBookStatus: (status: BookStatusInfo) => void;
  onDownloadCv: () => void;
  onOpenChest: (origin: ScreenOrigin) => void;
  onExitChest: () => void;
  onOpenDice: (origin: ScreenOrigin) => void;
  onExitDice: () => void;
  onHoldUpdate: (info: HeldPieceInfo | null) => void;
  onHoldMove?: (screenX: number, screenY: number) => void;
  onHoverUpdate: (info: HoverInfo | null) => void;
  onHoverMove?: (screenX: number, screenY: number) => void;
  onExitQuest?: () => void;
  onContextLost: (lost: boolean) => void;
}

const STORAGE_KEY = 'dnd_portfolio_holomap_v4';

function loadSavedVectorLayout(
  projects: ProjectRepo[],
  clampFn: (x: number, z: number) => VectorCoord
): Record<string, VectorCoord> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, VectorCoord>;
    const valid: Record<string, VectorCoord> = {};
    for (const p of projects) {
      const c = parsed[p.name];
      if (c && Number.isFinite(c.x) && Number.isFinite(c.z)) {
        valid[p.name] = clampFn(c.x, c.z);
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function saveVectorLayout(layout: Record<string, VectorCoord>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // ignore storage quota errors
  }
}

const _vec3 = new THREE.Vector3();
const _hitPoint = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8);
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _camStartPos = new THREE.Vector3();
const _camStartTarget = new THREE.Vector3();
const _sheetNormal = new THREE.Vector3();
const _sheetQuat = new THREE.Quaternion();
const _sheetCenter = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camBack = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _camDown = new THREE.Vector3();
const _bookBasis = new THREE.Matrix4();
const _bookReadingPos = new THREE.Vector3();
const _bookReadingQuat = new THREE.Quaternion();
const _questReadingPos = new THREE.Vector3();
const _questReadingQuat = new THREE.Quaternion();
const _questOriginWorld = new THREE.Vector3();
const _chestAbovePos = new THREE.Vector3();
const _chestAboveTarget = new THREE.Vector3();
const _chestInsidePos = new THREE.Vector3();
const _chestInsideTarget = new THREE.Vector3();
const SHEET_PLANE_W = 3.92;
const SHEET_PLANE_H = 5.12;
const SHEET_GLIDE_MS = 420;
const CHEST_GLIDE_MS = 1280;
const CHEST_OPEN_ANGLE = -2.02;

interface PieceRuntime {
  repo: ProjectRepo;
  built: BuiltMiniature;
  shadow: THREE.Mesh;
  coord: VectorCoord;
  targetX: number;
  targetZ: number;
  targetY: number;
  velX: number;
  velZ: number;
  tiltX: number;
  tiltZ: number;
  hoverOpacity: number;
  bouncePhase: number;
}

interface DicePhysicsState {
  active: boolean;
  y: number;
  vy: number;
  x: number;
  vx: number;
  z: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  bounces: number;
}

export const DnDBoardCanvas: React.FC<DnDBoardCanvasProps> = ({
  projects,
  profile,
  certifications,
  chestOpen,
  diceOpen,
  sheetLocked,
  bookOpen,
  cameraPreset,
  presetTrigger,
  resetLayoutTrigger,
  handleRef,
  onSelectRepo,
  onOpenSheet,
  onExitSheet,
  onOpenBook,
  onExitBook,
  onBookStatus,
  onDownloadCv,
  onOpenChest,
  onExitChest,
  onOpenDice,
  onExitDice,
  onHoldUpdate,
  onHoldMove,
  onHoverUpdate,
  onHoverMove,
  onExitQuest,
  onContextLost,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const callbacksRef = useRef({
    onSelectRepo,
    onOpenSheet,
    onExitSheet,
    onOpenBook,
    onExitBook,
    onBookStatus,
    onDownloadCv,
    onOpenChest,
    onExitChest,
    onOpenDice,
    onExitDice,
    onHoldUpdate,
    onHoldMove,
    onHoverUpdate,
    onHoverMove,
    onExitQuest,
    onContextLost,
  });
  callbacksRef.current = {
    onSelectRepo,
    onOpenSheet,
    onExitSheet,
    onOpenBook,
    onExitBook,
    onBookStatus,
    onDownloadCv,
    onOpenChest,
    onExitChest,
    onOpenDice,
    onExitDice,
    onHoldUpdate,
    onHoldMove,
    onHoverUpdate,
    onHoverMove,
    onExitQuest,
    onContextLost,
  };
  const chestOpenRef = useRef(chestOpen);
  chestOpenRef.current = chestOpen;
  const diceOpenRef = useRef(diceOpen);
  diceOpenRef.current = diceOpen;
  const sheetLockedRef = useRef(sheetLocked);
  sheetLockedRef.current = sheetLocked;
  const bookOpenRef = useRef(bookOpen);
  bookOpenRef.current = bookOpen;
  const certificationsRef = useRef(certifications);
  certificationsRef.current = certifications;
  const lastRollCritRef = useRef<'nat20' | 'nat1' | undefined>(undefined);

  const apiRef = useRef<(BoardCanvasHandle & {
    setChestOpen: (open: boolean) => void;
    setDiceOpen: (open: boolean) => void;
    setSheetLocked: (locked: boolean) => void;
    setBookOpen: (open: boolean) => void;
    rebuildForProjects: (next: ProjectRepo[]) => void;
  }) | null>(null);
  const initialProjectsRef = useRef(projects);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const maxDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(maxDpr);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Only re-render shadow map when pieces, dice, or chest actually move (huge FPS win!)
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16100c);
    scene.fog = new THREE.FogExp2(0x16100c, 0.012);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 100);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Rich chiaroscuro warm-amber key + cool arcane rim contrast (crisp shadows, zero extra point lights)
    scene.add(new THREE.HemisphereLight(0x9bb3cc, 0x452613, 0.9));

    const keyLight = new THREE.DirectionalLight(0xffdca6, 2.85);
    keyLight.position.set(9.5, 19.5, 13.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.mapSize.height = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 56;
    const d = 21.0;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x52c4e0, 0.98);
    rimLight.position.set(-14, 11.5, -12.5);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.09;
    controls.minDistance = 3.8;
    controls.maxDistance = 38.0;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.minPolarAngle = 0.22;

    const shadowTex = createDetailedContactShadowTexture();
    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const sheetUvRaycaster = new THREE.Raycaster();

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    let world: TabletopWorld = buildTabletopWorld(
      profile,
      certificationsRef.current,
      projects.length,
      maxAniso,
      projects
    );
    let cvBookNeedsFontRefresh = false;
    let idleFontRefreshHandle: number | null = null;
    world.chestGlowLight.visible = chestOpenRef.current;
    scene.add(world.root);

    const questCard = createQuestCard3D(maxAniso);
    scene.add(questCard.root);
    let questOpen = false;

    function computeQuestCardPose() {
      camera.updateMatrixWorld(true);
      camera.getWorldDirection(_camFwd).normalize();
      _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
      _camBack.copy(_camFwd).negate();

      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const tanHalfV = Math.tan(vFovRad / 2);
      const isPortrait = camera.aspect < 0.85;
      const hRatio = isPortrait ? 0.68 : 0.77;
      const wRatio = isPortrait ? 0.88 : 0.82;
      const distForH = ((QUEST_CARD_H + 0.22) / 2) / (tanHalfV * hRatio);
      const distForW = ((QUEST_CARD_W + 0.22) / 2) / (tanHalfV * Math.max(camera.aspect, 0.35) * wRatio);
      const dist = THREE.MathUtils.clamp(Math.max(distForH, distForW), 3.4, 14.0);

      _questReadingPos
        .copy(camera.position)
        .addScaledVector(_camFwd, dist)
        .addScaledVector(_camUp, isPortrait ? 0.06 : 0.08);
      _bookBasis.makeBasis(_camRight, _camUp, _camBack);
      _questReadingQuat.setFromRotationMatrix(_bookBasis);
      return { pos: _questReadingPos, quat: _questReadingQuat };
    }

    function syncNameplatesVisibility() {
      const show =
        !sheetLockedRef.current &&
        !bookOpenRef.current &&
        !chestOpenRef.current &&
        !diceOpenRef.current &&
        !questOpen;
      for (let i = 0; i < pieces.length; i++) {
        pieces[i].built.nameplate.visible = show;
      }
    }

    function getSheetCameraPose() {
      world.root.updateMatrixWorld(true);
      world.sheetFront.getWorldPosition(_sheetCenter);
      world.sheetFront.getWorldQuaternion(_sheetQuat);
      _sheetNormal.set(0, 0, 1).applyQuaternion(_sheetQuat).normalize();
      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const tanHalfV = Math.tan(vFovRad / 2);
      const distForH = (SHEET_PLANE_H / 2) / (tanHalfV * 0.84);
      const widthRatio = camera.aspect < 0.9 ? 0.8 : 0.86;
      const distForW = (SHEET_PLANE_W / 2) / (tanHalfV * Math.max(camera.aspect, 0.4) * widthRatio);
      const dist = THREE.MathUtils.clamp(Math.max(distForH, distForW), 4.6, 17.5);
      return {
        pos: [
          _sheetCenter.x + _sheetNormal.x * dist,
          _sheetCenter.y + _sheetNormal.y * dist,
          _sheetCenter.z + _sheetNormal.z * dist,
        ] as [number, number, number],
        target: [_sheetCenter.x, _sheetCenter.y, _sheetCenter.z] as [number, number, number],
      };
    }

    function openSheetLink(href: string) {
      if (href.startsWith('mailto:')) {
        window.location.href = href;
        return;
      }
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    function computeBookReadingPose() {
      camera.updateMatrixWorld(true);
      camera.getWorldDirection(_camFwd).normalize();
      _camBack.copy(_camFwd).negate();
      _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
      _camDown.copy(_camUp).negate();

      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const tanHalfV = Math.tan(vFovRad / 2);
      const isPortrait = camera.aspect < 0.85;
      const fitW = isPortrait ? BOOK_PAGE_W + 0.42 : BOOK_OPEN_SPAN_W;
      const fitH = isPortrait ? BOOK_PAGE_H + 0.36 : BOOK_OPEN_SPAN_H;
      const hRatio = isPortrait ? 0.74 : 0.85;
      const wRatio = isPortrait ? 0.90 : 0.89;
      const distForH = (fitH / 2) / (tanHalfV * hRatio);
      const distForW = (fitW / 2) / (tanHalfV * Math.max(camera.aspect, 0.35) * wRatio);
      const dist = THREE.MathUtils.clamp(Math.max(distForH, distForW), 2.8, 12.0);

      // Shift slightly upward in portrait so book sits cleanly between top button & bottom controls
      const upOffset = isPortrait ? 0.04 : 0.02;
      _bookReadingPos
        .copy(camera.position)
        .addScaledVector(_camFwd, dist)
        .addScaledVector(_camUp, upOffset);

      _bookBasis.makeBasis(_camRight, _camBack, _camDown);
      _bookReadingQuat.setFromRotationMatrix(_bookBasis);
      return {
        pos: _bookReadingPos,
        quat: _bookReadingQuat,
        scale: 1,
        isPortrait,
      };
    }

    function emitBookStatus() {
      const totalPages = world.cvBook.getPageCount();
      const spreadIdx = world.cvBook.getSpreadIndex();
      const spreadCount = world.cvBook.getSpreadCount();
      const focus = world.cvBook.getMobilePageFocus();
      if (focus === 'left') {
        const p = spreadIdx * 2 + 1;
        callbacksRef.current.onBookStatus({
          open: bookOpenRef.current,
          pageStart: p,
          pageEnd: p,
          totalPages,
          canPrev: spreadIdx > 0,
          canNext: true,
        });
      } else if (focus === 'right') {
        const p = Math.min(totalPages, spreadIdx * 2 + 2);
        callbacksRef.current.onBookStatus({
          open: bookOpenRef.current,
          pageStart: p,
          pageEnd: p,
          totalPages,
          canPrev: true,
          canNext: spreadIdx < spreadCount - 1,
        });
      } else {
        const p1 = spreadIdx * 2 + 1;
        const p2 = Math.min(totalPages, p1 + 1);
        callbacksRef.current.onBookStatus({
          open: bookOpenRef.current,
          pageStart: p1,
          pageEnd: p2,
          totalPages,
          canPrev: spreadIdx > 0,
          canNext: spreadIdx < spreadCount - 1,
        });
      }
    }

    function stepBookForward() {
      if (!bookOpenRef.current || world.cvBook.isFlipping()) return;
      const focus = world.cvBook.getMobilePageFocus();
      if (focus === 'left') {
        world.cvBook.setMobilePageFocus('right');
        dndAudio.playPageFlip();
        emitBookStatus();
        requestRender();
        return;
      }
      if (world.cvBook.flipNext()) {
        if (focus === 'right') {
          world.cvBook.setMobilePageFocus('left');
        }
        dndAudio.playPageFlip();
        emitBookStatus();
        requestRender();
      }
    }

    function stepBookBackward() {
      if (!bookOpenRef.current || world.cvBook.isFlipping()) return;
      const focus = world.cvBook.getMobilePageFocus();
      if (focus === 'right') {
        world.cvBook.setMobilePageFocus('left');
        dndAudio.playPageFlip();
        emitBookStatus();
        requestRender();
        return;
      }
      if (world.cvBook.flipPrev()) {
        if (focus === 'left') {
          world.cvBook.setMobilePageFocus('right');
        }
        dndAudio.playPageFlip();
        emitBookStatus();
        requestRender();
      }
    }

    function updateChestStagePoses() {
      world.root.updateMatrixWorld(true);
      const isPortrait = camera.aspect < 0.85;
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const halfSpanW = 1.06; // fits both floating badge plaques side-by-side with margin
      const distForW = halfSpanW / (tanHalfV * Math.max(camera.aspect, 0.35) * 0.84);
      const insideZ = THREE.MathUtils.clamp(Math.max(2.48, distForW), 2.48, 7.6);
      const insideY = THREE.MathUtils.clamp(1.14 + insideZ * 0.48, 2.38, 4.4);
      _chestAbovePos.set(0, isPortrait ? 4.85 : 4.25, isPortrait ? 2.85 : 2.15);
      _chestAboveTarget.set(0, 0.72, 0.0);
      _chestInsidePos.set(0, insideY, insideZ);
      _chestInsideTarget.set(0, 1.14, 0.04);
      world.chestGroup.localToWorld(_chestAbovePos);
      world.chestGroup.localToWorld(_chestAboveTarget);
      world.chestGroup.localToWorld(_chestInsidePos);
      world.chestGroup.localToWorld(_chestInsideTarget);
    }

    function getDiceCameraPose() {
      const m = world.metrics;
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const distForW = 1.18 / (tanHalfV * Math.max(camera.aspect, 0.35) * 0.86);
      const zDist = THREE.MathUtils.clamp(Math.max(5.15, distForW), 5.15, 8.2);
      const yPos = THREE.MathUtils.clamp(1.55 + zDist * 0.33, 3.25, 4.5);
      return {
        pos: [m.diceX, yPos, m.diceZ + zDist] as [number, number, number],
        target: [m.diceX, 1.55, m.diceZ] as [number, number, number],
      };
    }

    function getPresetCoords(preset: CameraPreset) {
      const m = world.metrics;
      if (preset === 'sheet') {
        return getSheetCameraPose();
      }
      if (preset === 'chest') {
        updateChestStagePoses();
        return {
          pos: [_chestInsidePos.x, _chestInsidePos.y, _chestInsidePos.z] as [number, number, number],
          target: [_chestInsideTarget.x, _chestInsideTarget.y, _chestInsideTarget.z] as [number, number, number],
        };
      }
      if (preset === 'dice') {
        return getDiceCameraPose();
      }
      // Default hero board view framing 3D stat sheet, mini chest, expanded voxel relief map, book, dice & tavern!
      const isPortrait = camera.aspect < 0.85;
      if (isPortrait) {
        return {
          pos: [m.centerX + 0.2, 15.8 + m.scale * 1.1, 27.5 + m.scale * 2.1] as [number, number, number],
          target: [m.centerX + 0.2, 0.55, m.centerZ + 0.1] as [number, number, number],
        };
      }
      return {
        pos: [
          m.centerX - 0.45,
          9.4 + m.scale * 1.55,
          17.6 + m.scale * 2.25,
        ] as [number, number, number],
        target: [m.centerX - 0.4, 0.65, m.centerZ + 0.1] as [number, number, number],
      };
    }

    const startCam = getPresetCoords('board');
    camera.position.set(...startCam.pos);
    controls.target.set(...startCam.target);
    controls.update();

    let pieces: PieceRuntime[] = [];
    let interactiveHits: THREE.Object3D[] = [
      world.sheetHitBox,
      world.chestHitBox,
      world.diceHitBox,
      world.cvBook.hitBox,
    ];
    let savedLayout: Record<string, VectorCoord> = loadSavedVectorLayout(
      projects,
      world.clampToLandscape
    );

    let dicePhys: DicePhysicsState[] = world.diceActors.map((a) => ({
      active: false,
      y: a.restY,
      vy: 0,
      x: a.restX,
      vx: 0,
      z: a.restZ,
      vz: 0,
      rx: 0,
      ry: a.restRotY,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      bounces: 0,
    }));

    function syncDicePhysFromWorld() {
      dicePhys = world.diceActors.map((a) => ({
        active: false,
        y: a.restY,
        vy: 0,
        x: a.restX,
        vx: 0,
        z: a.restZ,
        vz: 0,
        rx: 0,
        ry: a.restRotY,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        bounces: 0,
      }));
    }

    function disposeGroupContents(grp: THREE.Object3D) {
      grp.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          if (mesh.userData.sharedMaterial) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            const std = m as THREE.MeshStandardMaterial;
            if (std.map && !mesh.userData.sharedMap) std.map.dispose();
            if (std.emissiveMap) std.emissiveMap.dispose();
            if (std.roughnessMap) std.roughnessMap.dispose();
            m.dispose();
          });
        }
      });
    }

    function clearPieces() {
      for (const p of pieces) {
        piecesGroup.remove(p.built.group);
        piecesGroup.remove(p.shadow);
        disposeGroupContents(p.built.group);
        (p.shadow.material as THREE.Material).dispose();
        p.shadow.geometry.dispose();
      }
      pieces = [];
      interactiveHits = [
        world.sheetHitBox,
        world.chestHitBox,
        world.diceHitBox,
        world.cvBook.hitBox,
      ];
    }

    function nudgeAwayFromNeighbors(
      desiredX: number,
      desiredZ: number,
      ignoreRepoName: string
    ): VectorCoord {
      let x = desiredX;
      let z = desiredZ;
      const minSpacing = 1.32;
      for (let pass = 0; pass < 3; pass++) {
        for (const other of pieces) {
          if (other.repo.name === ignoreRepoName) continue;
          const dx = x - other.coord.x;
          const dz = z - other.coord.z;
          const dist = Math.hypot(dx, dz);
          if (dist < minSpacing) {
            const ang = dist > 0.001 ? Math.atan2(dz, dx) : pass * 1.1;
            const push = minSpacing - dist + 0.06;
            x += Math.cos(ang) * push;
            z += Math.sin(ang) * push;
          }
        }
        const c = world.clampToLandscape(x, z);
        x = c.x;
        z = c.z;
      }
      return { x, z };
    }

    function buildPieces(list: ProjectRepo[]) {
      clearPieces();
      const defaults = world.getDefaultVectorSpots(list.length);

      list.forEach((repo, idx) => {
        const coord = savedLayout[repo.name] ?? defaults[idx];
        const groundY = world.getTerrainHeightAt(coord.x, coord.z);
        const built = createMiniaturePiece(repo, idx);
        built.group.position.set(coord.x, groundY, coord.z);
        piecesGroup.add(built.group);

        const shadowMat = new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.64,
          depthWrite: false,
        });
        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(coord.x, groundY + 0.02, coord.z);
        piecesGroup.add(shadow);

        const showPlates =
          !sheetLockedRef.current &&
          !bookOpenRef.current &&
          !chestOpenRef.current &&
          !diceOpenRef.current &&
          !questOpen;
        built.nameplate.visible = showPlates;

        interactiveHits.push(built.hitBox);

        pieces.push({
          repo,
          built,
          shadow,
          coord: { x: coord.x, z: coord.z },
          targetX: coord.x,
          targetZ: coord.z,
          targetY: groundY,
          velX: 0,
          velZ: 0,
          tiltX: 0,
          tiltZ: 0,
          hoverOpacity: 0,
          bouncePhase: 0,
        });
      });
    }

    buildPieces(projects);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTickTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 4);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 160);
        }
      };
      frameId = window.setTimeout(poll, 4);
    }

    let pointerDown = false;
    let downTime = 0;
    let downX = 0;
    let downY = 0;
    let sheetDragging = false;
    let sheetLastDragY = 0;
    let sheetDragTravel = 0;
    let bookSwiping = false;
    let bookSwipeStartX = 0;
    let bookSwipeStartY = 0;
    let lastSheetHoverCast = 0;
    let pressedPiece: PieceRuntime | null = null;
    let pressedSheet = false;
    let pressedChest = false;
    let pressedDice = false;
    let pressedBook = false;
    let draggingPiece: PieceRuntime | null = null;
    let dragOffsetX = 0;
    let dragOffsetZ = 0;
    let hoveredPiece: PieceRuntime | null = null;
    let hoveringSheet = false;
    let hoveringChest = false;
    let hoveringDice = false;
    let hoveringBook = false;
    let lastHoverCast = 0;
    let cameraAnimating = false;
    let camGlideStartMs = 0;
    let camGlideTimed = false;
    let prevWasSheetPreset = false;
    let sheetHighlightOpacity = 0;
    let chestHighlightOpacity = 0;
    let diceHighlightOpacity = 0;
    let chestLidAngle = chestOpenRef.current ? CHEST_OPEN_ANGLE : 0;
    let chestBadgeProgress = chestOpenRef.current ? 1 : 0;
    let chestGlow = chestOpenRef.current ? 18 : 0;
    let chestStageActive = false;
    let chestStageStartMs = 0;
    let chestElapsedSec = 0;
    let holdTimer: number | null = null;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hintWaveStartMs = performance.now() + 650;
    let hintWaveDone = prefersReducedMotion;

    function setReticleOpacity(val: number) {
      world.vectorReticle.traverse((c) => {
        const mesh = c as THREE.Mesh;
        if (mesh.isMesh) {
          (mesh.material as THREE.MeshBasicMaterial).opacity = val;
        }
      });
      (world.dropBeam.material as THREE.MeshBasicMaterial).opacity = val * 0.42;
    }

    function updateNdc(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    function projectWorldPoint(x: number, y: number, z: number): ScreenOrigin {
      _vec3.set(x, y, z).project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: Math.round(rect.left + ((_vec3.x + 1) / 2) * rect.width),
        y: Math.round(rect.top + (-(_vec3.y - 1) / 2) * rect.height),
      };
    }

    function projectPieceToScreen(piece: PieceRuntime): ScreenOrigin {
      return projectWorldPoint(
        piece.built.group.position.x,
        piece.built.group.position.y + 1.5,
        piece.built.group.position.z
      );
    }

    function focusCameraOnPiece(piece: PieceRuntime): ScreenOrigin {
      const px = piece.built.group.position.x;
      const py = piece.built.group.position.y;
      const pz = piece.built.group.position.z;
      _camGoalTarget.set(px, py + 0.65, pz);
      _camGoalPos.set(px - 0.85, py + 2.55, pz + 4.35);
      camGlideTimed = false;
      cameraAnimating = true;
      requestRender();
      return projectWorldPoint(px, py + 0.85, pz);
    }

    function launchDiceTumble() {
      const { diceX, diceZ } = world.metrics;
      world.diceActors.forEach((actor, idx) => {
        const s = dicePhys[idx];
        s.active = true;
        s.x = actor.restX;
        s.z = actor.restZ;
        s.y = actor.restY + 0.15;
        s.vy = 5.4 + idx * 0.72 + Math.random() * 0.9;
        s.vx = (Math.random() - 0.5) * 1.4;
        s.vz = (Math.random() - 0.5) * 1.3;
        s.vrx = (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 5);
        s.vry = (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 5);
        s.vrz = (Math.random() > 0.5 ? 1 : -1) * (9 + Math.random() * 5);
        s.bounces = 0;
        // Nudge slightly inside tray center
        if (Math.hypot(s.x - diceX, s.z - diceZ) > 1.2) {
          s.x = diceX + (idx - 1) * 0.45;
          s.z = diceZ + (idx % 2 === 0 ? -0.25 : 0.35);
        }
      });
      dndAudio.playDiceRoll();
      requestRender();
    }

    function stepScene(): boolean {
      const now = performance.now();
      const dt = Math.min((now - lastTickTime) / 1000, 0.05);
      lastTickTime = now;

      let needsAnotherFrame = false;
      let shadowDirty = false;

      // Smoothly animate scrolling on the real 3D paper texture (zero upload!)
      if (world.sheetController.step(dt)) {
        needsAnotherFrame = true;
      }

      // Smoothly animate lifting/opening/page-turning on the real 3D CV book!
      const wasFlipping = world.cvBook.isFlipping();
      if (world.cvBook.step(dt)) {
        needsAnotherFrame = true;
      }
      if (wasFlipping && !world.cvBook.isFlipping()) {
        emitBookStatus();
      }

      if (questCard.step(dt)) {
        needsAnotherFrame = true;
      }

      if (cameraAnimating) {
        if (prefersReducedMotion) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          const wasDamping = controls.enableDamping;
          controls.enableDamping = false;
          controls.update();
          controls.enableDamping = wasDamping;
          cameraAnimating = false;
          camGlideTimed = false;
        } else if (camGlideTimed) {
          const rawT = Math.min(1, (now - camGlideStartMs) / SHEET_GLIDE_MS);
          const eased = 1 - Math.pow(1 - rawT, 3);
          camera.position.lerpVectors(_camStartPos, _camGoalPos, eased);
          controls.target.lerpVectors(_camStartTarget, _camGoalTarget, eased);
          if (rawT >= 1) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            const wasDamping = controls.enableDamping;
            controls.enableDamping = false;
            controls.update();
            controls.enableDamping = wasDamping;
            cameraAnimating = false;
            camGlideTimed = false;
          } else {
            needsAnotherFrame = true;
          }
        } else {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 5.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 5.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 5.2, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 5.2, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 5.2, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 5.2, dt);
          if (
            camera.position.distanceToSquared(_camGoalPos) < 0.002 &&
            controls.target.distanceToSquared(_camGoalTarget) < 0.002
          ) {
            cameraAnimating = false;
          } else {
            needsAnotherFrame = true;
          }
        }
      }

      // Single gentle staggered shimmer pulse on clickable props upon arrival (zero lights/shadows touched!)
      let hintSheetPulse = 0;
      let hintChestPulse = 0;
      let hintDicePulse = 0;
      let hintBookPulse = false;
      const onIdleBoard =
        !sheetLockedRef.current &&
        !bookOpenRef.current &&
        !chestOpenRef.current &&
        !diceOpenRef.current &&
        !questOpen;
      if (!hintWaveDone) {
        if (!onIdleBoard) {
          hintWaveDone = true;
        } else {
          const elapsedWave = (now - hintWaveStartMs) / 1000;
          if (elapsedWave >= 0 && elapsedWave < 4.4) {
            const bell = (start: number, dur: number) => {
              const p = (elapsedWave - start) / dur;
              if (p <= 0 || p >= 1) return 0;
              return Math.sin(p * Math.PI) * 0.34;
            };
            hintSheetPulse = bell(0.0, 1.3);
            hintChestPulse = bell(0.75, 1.3);
            hintBookPulse = elapsedWave >= 1.5 && elapsedWave <= 2.8;
            hintDicePulse = bell(2.25, 1.3);
            needsAnotherFrame = true;
          } else if (elapsedWave < 0) {
            needsAnotherFrame = true;
          } else {
            hintWaveDone = true;
          }
        }
      }

      const sheetGoal =
        hoveringSheet && !sheetLockedRef.current && !bookOpenRef.current ? 0.58 : hintSheetPulse;
      if (Math.abs(sheetHighlightOpacity - sheetGoal) > 0.005) {
        sheetHighlightOpacity = THREE.MathUtils.damp(sheetHighlightOpacity, sheetGoal, 10, dt);
        (world.sheetHighlight.material as THREE.MeshBasicMaterial).opacity = sheetHighlightOpacity;
        needsAnotherFrame = true;
      }

      const chestHlGoal = hoveringChest && !bookOpenRef.current ? 0.56 : hintChestPulse;
      if (Math.abs(chestHighlightOpacity - chestHlGoal) > 0.005) {
        chestHighlightOpacity = THREE.MathUtils.damp(chestHighlightOpacity, chestHlGoal, 10, dt);
        (world.chestHighlight.material as THREE.MeshBasicMaterial).opacity = chestHighlightOpacity;
        needsAnotherFrame = true;
      }

      const diceHlGoal = hoveringDice && !bookOpenRef.current ? 0.56 : hintDicePulse;
      if (Math.abs(diceHighlightOpacity - diceHlGoal) > 0.005) {
        diceHighlightOpacity = THREE.MathUtils.damp(diceHighlightOpacity, diceHlGoal, 10, dt);
        (world.diceHighlight.material as THREE.MeshBasicMaterial).opacity = diceHighlightOpacity;
        needsAnotherFrame = true;
      }

      world.cvBook.setHoveredHighlight((hoveringBook && !bookOpenRef.current) || hintBookPulse);

      // Articulated Treasure Chest: 2-stage overhead-open -> inside-chest camera choreography + floating gems!
      if (chestStageActive && chestOpenRef.current) {
        const rawT = Math.min(1, (now - chestStageStartMs) / CHEST_GLIDE_MS);
        const stage = evaluateChestCameraStage(
          _camStartPos,
          _camStartTarget,
          _chestAbovePos,
          _chestAboveTarget,
          _chestInsidePos,
          _chestInsideTarget,
          rawT
        );
        camera.position.set(stage.pos.x, stage.pos.y, stage.pos.z);
        controls.target.set(stage.target.x, stage.target.y, stage.target.z);
        chestLidAngle = CHEST_OPEN_ANGLE * stage.lidFactor;
        chestBadgeProgress = stage.badgeFloatFactor;
        chestGlow = 18 * stage.glowFactor;
        world.chestLidPivot.rotation.x = chestLidAngle;
        world.chestGlowLight.intensity = chestGlow;
        world.chestGlowLight.visible = chestGlow > 0.08;
        world.chestBadges.setOpenProgress(chestBadgeProgress, true);
        shadowDirty = true;
        if (rawT >= 1) {
          const wasDamping = controls.enableDamping;
          controls.enableDamping = false;
          controls.update();
          controls.enableDamping = wasDamping;
          chestStageActive = false;
        } else {
          needsAnotherFrame = true;
        }
      } else {
        const lidGoal = chestOpenRef.current ? CHEST_OPEN_ANGLE : 0;
        const badgeGoal = chestOpenRef.current ? 1 : 0;
        const glowGoal = chestOpenRef.current ? 18 : 0;
        if (
          Math.abs(chestLidAngle - lidGoal) > 0.006 ||
          Math.abs(chestBadgeProgress - badgeGoal) > 0.005 ||
          Math.abs(chestGlow - glowGoal) > 0.1
        ) {
          chestLidAngle = THREE.MathUtils.damp(chestLidAngle, lidGoal, 6.2, dt);
          chestBadgeProgress = THREE.MathUtils.damp(chestBadgeProgress, badgeGoal, 6.0, dt);
          chestGlow = THREE.MathUtils.damp(chestGlow, glowGoal, 5.8, dt);
          world.chestLidPivot.rotation.x = chestLidAngle;
          world.chestGlowLight.intensity = chestGlow;
          world.chestGlowLight.visible = chestGlow > 0.08;
          world.chestBadges.setOpenProgress(chestBadgeProgress, chestOpenRef.current);
          shadowDirty = true;
          needsAnotherFrame = true;
        } else {
          world.chestGlowLight.visible = chestGlow > 0.08;
        }
      }

      if (chestOpenRef.current || chestBadgeProgress > 0.01) {
        chestElapsedSec += dt;
        if (world.chestBadges.step(dt, chestElapsedSec)) {
          needsAnotherFrame = true;
        }
      }

      // Hero 3D polyhedral dice roll stage: bounce inside tray -> levitate & glow with result plaque!
      const wasDiceRolling = world.diceStage.isRolling();
      if (world.diceStage.step(dt)) {
        shadowDirty = true;
        needsAnotherFrame = true;
      }
      if (wasDiceRolling && !world.diceStage.isRolling()) {
        dndAudio.playDiceReveal(lastRollCritRef.current);
      }

      // Physical tumbling voxel dice simulation inside felt dice tray
      const { diceX, diceZ } = world.metrics;
      for (let i = 0; i < dicePhys.length; i++) {
        const s = dicePhys[i];
        if (!s.active) continue;
        const actor = world.diceActors[i];
        s.vy -= 18.5 * dt;
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        s.y += s.vy * dt;
        s.rx += s.vrx * dt;
        s.ry += s.vry * dt;
        s.rz += s.vrz * dt;

        // Soft containment inside wooden felt tray walls
        const minX = diceX - 0.88;
        const maxX = diceX + 0.88;
        const minZ = diceZ - 0.72;
        const maxZ = diceZ + 0.72;
        if (s.x < minX) {
          s.x = minX;
          s.vx = Math.abs(s.vx) * 0.65;
        } else if (s.x > maxX) {
          s.x = maxX;
          s.vx = -Math.abs(s.vx) * 0.65;
        }
        if (s.z < minZ) {
          s.z = minZ;
          s.vz = Math.abs(s.vz) * 0.65;
        } else if (s.z > maxZ) {
          s.z = maxZ;
          s.vz = -Math.abs(s.vz) * 0.65;
        }

        if (s.y <= actor.restY) {
          s.y = actor.restY;
          if (Math.abs(s.vy) > 1.05 && s.bounces < 4) {
            s.vy = -s.vy * 0.48;
            s.vx *= 0.64;
            s.vz *= 0.64;
            s.vrx *= 0.56;
            s.vry *= 0.56;
            s.vrz *= 0.56;
            s.bounces += 1;
          } else {
            // Settle cleanly upright on nearest 90-degree face so it rests flat
            s.active = false;
            s.vy = 0;
            s.vx = 0;
            s.vz = 0;
            s.rx = Math.round(s.rx / (Math.PI / 2)) * (Math.PI / 2);
            s.rz = Math.round(s.rz / (Math.PI / 2)) * (Math.PI / 2);
          }
        }
        actor.mesh.position.set(s.x, s.y, s.z);
        actor.mesh.rotation.set(s.rx, s.ry, s.rz);
        shadowDirty = true;
        if (s.active) needsAnotherFrame = true;
      }

      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        const isHeld = draggingPiece === p;
        const isHovered = hoveredPiece === p && !draggingPiece;

        const prevX = p.built.group.position.x;
        const prevY = p.built.group.position.y;
        const prevZ = p.built.group.position.z;

        const groundAtTarget = world.getTerrainHeightAt(p.targetX, p.targetZ);
        if (isHeld) {
          p.targetY = groundAtTarget + 1.65;
        }

        const nextX = THREE.MathUtils.damp(prevX, p.targetX, isHeld ? 16 : 10, dt);
        const nextZ = THREE.MathUtils.damp(prevZ, p.targetZ, isHeld ? 16 : 10, dt);
        let nextY = THREE.MathUtils.damp(prevY, p.targetY, isHeld ? 11 : 11, dt);

        if (!isHeld && p.bouncePhase > 0.01 && Math.abs(nextY - p.targetY) < 0.16) {
          p.bouncePhase = Math.max(0, p.bouncePhase - dt * 3.8);
          nextY += Math.sin(p.bouncePhase * Math.PI) * 0.065 * p.bouncePhase;
          needsAnotherFrame = true;
        }

        p.velX = (nextX - prevX) / Math.max(dt, 0.008);
        p.velZ = (nextZ - prevZ) / Math.max(dt, 0.008);
        const goalTiltZ = isHeld ? THREE.MathUtils.clamp(-p.velX * 0.04, -0.24, 0.24) : 0;
        const goalTiltX = isHeld ? THREE.MathUtils.clamp(p.velZ * 0.04, -0.24, 0.24) : 0;
        p.tiltX = THREE.MathUtils.damp(p.tiltX, goalTiltX, 9, dt);
        p.tiltZ = THREE.MathUtils.damp(p.tiltZ, goalTiltZ, 9, dt);

        p.built.group.position.set(nextX, nextY, nextZ);
        p.built.group.rotation.set(p.tiltX, 0, p.tiltZ);

        const shadowGroundY = world.getTerrainHeightAt(nextX, nextZ);
        const lift = Math.max(0, nextY - shadowGroundY);
        p.shadow.position.set(nextX, shadowGroundY + 0.025, nextZ);
        const shadowScale = 1 + lift * 0.28;
        p.shadow.scale.set(shadowScale, shadowScale, 1);
        (p.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.16, 0.64 - lift * 0.26);

        if (isHeld) {
          world.vectorReticle.position.set(nextX, shadowGroundY + 0.032, nextZ);
          world.dropBeam.position.set(nextX, shadowGroundY + lift / 2, nextZ);
          world.dropBeam.scale.set(1, Math.max(0.1, lift / 1.5), 1);
        }

        const ringGoal = isHeld ? 0.92 : isHovered ? 0.62 : 0;
        if (Math.abs(p.hoverOpacity - ringGoal) > 0.005) {
          p.hoverOpacity = THREE.MathUtils.damp(p.hoverOpacity, ringGoal, 12, dt);
          (p.built.baseRing.material as THREE.MeshBasicMaterial).opacity = p.hoverOpacity;
          needsAnotherFrame = true;
        }

        if (
          isHeld ||
          Math.abs(nextX - p.targetX) > 0.002 ||
          Math.abs(nextY - p.targetY) > 0.002 ||
          Math.abs(nextZ - p.targetZ) > 0.002 ||
          Math.abs(p.tiltX) > 0.002 ||
          Math.abs(p.tiltZ) > 0.002
        ) {
          shadowDirty = true;
          needsAnotherFrame = true;
        }
      }

      if (draggingPiece) {
        const sp = projectPieceToScreen(draggingPiece);
        if (callbacksRef.current.onHoldMove) {
          callbacksRef.current.onHoldMove(sp.x, sp.y);
        } else {
          callbacksRef.current.onHoldUpdate({
            repo: draggingPiece.repo,
            archetype: draggingPiece.built.archetype,
            screenX: sp.x,
            screenY: sp.y,
          });
        }
      }

      if (shadowDirty && !isSoftwareGl) {
        renderer.shadowMap.needsUpdate = true;
      }

      return needsAnotherFrame;
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const moving = stepScene();
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (disposed) return;
          if (renderDirty || moving) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function clearHoldTimer() {
      if (holdTimer !== null) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
    }

    function startHoldLift(piece: PieceRuntime) {
      if (draggingPiece) return;
      draggingPiece = piece;
      piece.targetY = world.getTerrainHeightAt(piece.coord.x, piece.coord.z) + 1.65;
      piece.bouncePhase = 0;
      controls.enabled = false;
      renderer.domElement.style.cursor = 'grabbing';
      dndAudio.playPickup();
      callbacksRef.current.onHoverUpdate(null);

      setReticleOpacity(0.85);
      const sp = projectPieceToScreen(piece);
      callbacksRef.current.onHoldUpdate({
        repo: piece.repo,
        archetype: piece.built.archetype,
        screenX: sp.x,
        screenY: sp.y,
      });
      requestRender();
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (questOpen) {
        updateNdc(e.clientX, e.clientY);
        sheetUvRaycaster.setFromCamera(_ndc, camera);
        const cardHits = sheetUvRaycaster.intersectObject(questCard.hitMesh, false);
        if (cardHits.length === 0) {
          callbacksRef.current.onExitQuest?.();
        }
        return;
      }
      if (bookOpenRef.current) {
        updateNdc(e.clientX, e.clientY);
        sheetUvRaycaster.setFromCamera(_ndc, camera);
        const pageHits = sheetUvRaycaster.intersectObjects(
          [world.cvBook.leftPageMesh, world.cvBook.rightPageMesh],
          false
        );
        if (pageHits.length === 0) {
          callbacksRef.current.onExitBook();
          return;
        }
        bookSwiping = true;
        bookSwipeStartX = e.clientX;
        bookSwipeStartY = e.clientY;
        return;
      }
      if (chestOpenRef.current) {
        updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(_ndc, camera);
        const badgeHits = raycaster.intersectObjects(world.chestBadges.hitMeshes, false);
        if (badgeHits.length > 0) {
          const idx = world.chestBadges.getBadgeIndexFromObject(badgeHits[0].object);
          if (idx >= 0) {
            const curSelected = world.chestBadges.getSelectedIndex();
            if (curSelected === idx) {
              const badge = world.chestBadges.getSelectedBadge();
              if (badge?.credentialUrl) {
                openSheetLink(badge.credentialUrl);
              } else {
                world.chestBadges.setSelectedIndex(-1);
                dndAudio.playParchment();
              }
            } else {
              world.chestBadges.setSelectedIndex(idx);
              dndAudio.playGemSelect();
            }
            requestRender();
            return;
          }
        }
        if (world.chestBadges.getSelectedIndex() >= 0) {
          world.chestBadges.setSelectedIndex(-1);
          dndAudio.playParchment();
          requestRender();
          return;
        }
        callbacksRef.current.onExitChest();
        return;
      }
      if (diceOpenRef.current) {
        return;
      }
      if (sheetLockedRef.current) {
        updateNdc(e.clientX, e.clientY);
        sheetUvRaycaster.setFromCamera(_ndc, camera);
        const paperHits = sheetUvRaycaster.intersectObject(world.sheetFront, false);
        if (paperHits.length === 0) {
          callbacksRef.current.onExitSheet();
          return;
        }
        // Start touch/mouse vertical drag directly on the 3D paper!
        sheetDragging = true;
        sheetLastDragY = e.clientY;
        sheetDragTravel = 0;
        downX = e.clientX;
        downY = e.clientY;
        return;
      }
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(interactiveHits, false);
      if (hits.length === 0) return;

      const hit = hits[0].object;
      pointerDown = true;
      downTime = performance.now();
      downX = e.clientX;
      downY = e.clientY;
      cameraAnimating = false;

      if (hit.userData.type === 'sheet') {
        pressedSheet = true;
        return;
      }

      if (hit.userData.type === 'book') {
        pressedBook = true;
        return;
      }

      if (hit.userData.type === 'chest') {
        pressedChest = true;
        return;
      }

      if (hit.userData.type === 'dice') {
        pressedDice = true;
        return;
      }

      if (hit.userData.type === 'piece') {
        const found = pieces.find((p) => p.repo.name === hit.userData.repoName);
        if (!found) return;
        pressedPiece = found;
        controls.enabled = false;

        _dragPlane.constant = -world.getTerrainHeightAt(found.coord.x, found.coord.z);
        if (raycaster.ray.intersectPlane(_dragPlane, _hitPoint)) {
          dragOffsetX = found.built.group.position.x - _hitPoint.x;
          dragOffsetZ = found.built.group.position.z - _hitPoint.z;
        } else {
          dragOffsetX = 0;
          dragOffsetZ = 0;
        }

        clearHoldTimer();
        holdTimer = window.setTimeout(() => {
          if (pointerDown && pressedPiece === found) {
            startHoldLift(found);
          }
        }, 140);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (bookOpenRef.current) {
        e.preventDefault();
        if (Math.abs(e.deltaY) > 16 || Math.abs(e.deltaX) > 16) {
          const forward = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX > 0 : e.deltaY > 0;
          if (forward) stepBookForward();
          else stepBookBackward();
        }
        return;
      }
      if (!sheetLockedRef.current) return;
      e.preventDefault();
      if (world.sheetController.scrollBy(e.deltaY * 1.4)) {
        requestRender();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (questOpen) {
        renderer.domElement.style.cursor = 'default';
        return;
      }
      if (bookOpenRef.current) {
        if (bookSwiping) return;
        const nowBook = performance.now();
        if (nowBook - lastSheetHoverCast < 32) return;
        lastSheetHoverCast = nowBook;
        updateNdc(e.clientX, e.clientY);
        sheetUvRaycaster.setFromCamera(_ndc, camera);
        const pageHits = sheetUvRaycaster.intersectObjects(
          [world.cvBook.leftPageMesh, world.cvBook.rightPageMesh],
          false
        );
        if (pageHits.length === 0) {
          const res = world.cvBook.setHoveredHotspot(null);
          renderer.domElement.style.cursor = 'default';
          if (res.changed) requestRender();
          return;
        }
        const hit = pageHits[0];
        const side = hit.object.userData.side as 'left' | 'right';
        const uv = hit.uv;
        const res = uv
          ? world.cvBook.setHoveredHotspot(side, uv.x, uv.y)
          : world.cvBook.setHoveredHotspot(null);
        renderer.domElement.style.cursor = res.isInteractive ? 'pointer' : 'default';
        if (res.changed) requestRender();
        return;
      }
      if (chestOpenRef.current) {
        const nowChest = performance.now();
        if (nowChest - lastSheetHoverCast < 32) return;
        lastSheetHoverCast = nowChest;
        updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(_ndc, camera);
        const badgeHits = raycaster.intersectObjects(world.chestBadges.hitMeshes, false);
        const idx =
          badgeHits.length > 0 ? world.chestBadges.getBadgeIndexFromObject(badgeHits[0].object) : -1;
        const changed = world.chestBadges.setHoveredIndex(idx);
        renderer.domElement.style.cursor = idx >= 0 ? 'pointer' : 'default';
        if (changed) requestRender();
        return;
      }
      if (diceOpenRef.current) {
        renderer.domElement.style.cursor = 'default';
        return;
      }
      if (sheetLockedRef.current) {
        if (sheetDragging) {
          const dy = e.clientY - sheetLastDragY;
          sheetLastDragY = e.clientY;
          sheetDragTravel += Math.abs(dy);
          if (world.sheetController.scrollBy(-dy * 2.1)) {
            requestRender();
          }
          renderer.domElement.style.cursor = 'grabbing';
          return;
        }
        // Throttled UV hover test — ONLY re-renders WebGL when hovered card actually changes!
        const nowSheet = performance.now();
        if (nowSheet - lastSheetHoverCast < 32) return;
        lastSheetHoverCast = nowSheet;
        updateNdc(e.clientX, e.clientY);
        sheetUvRaycaster.setFromCamera(_ndc, camera);
        const hits = sheetUvRaycaster.intersectObject(world.sheetFront, false);
        const uv = hits[0]?.uv;
        const link = uv ? world.sheetController.hitTestContact(uv.x, uv.y) : null;
        const changed = world.sheetController.setHoveredHref(link?.href ?? null);
        renderer.domElement.style.cursor = link ? 'pointer' : hits.length > 0 ? 'ns-resize' : 'default';
        if (changed) requestRender();
        return;
      }
      updateNdc(e.clientX, e.clientY);

      if (pointerDown && pressedPiece) {
        const travel = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (!draggingPiece && travel > 6) {
          clearHoldTimer();
          startHoldLift(pressedPiece);
        }

        if (draggingPiece) {
          raycaster.setFromCamera(_ndc, camera);
          if (raycaster.ray.intersectPlane(_dragPlane, _hitPoint)) {
            const clamped = world.clampToLandscape(
              _hitPoint.x + dragOffsetX,
              _hitPoint.z + dragOffsetZ
            );
            draggingPiece.targetX = clamped.x;
            draggingPiece.targetZ = clamped.z;
            setReticleOpacity(0.88);
            requestRender();
          }
        }
        return;
      }

      const now = performance.now();
      if (now - lastHoverCast < 40) return;
      lastHoverCast = now;

      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(interactiveHits, false);

      if (hits.length === 0) {
        const changed =
          hoveredPiece !== null ||
          hoveringSheet ||
          hoveringChest ||
          hoveringDice ||
          hoveringBook;
        hoveredPiece = null;
        hoveringSheet = false;
        hoveringChest = false;
        hoveringDice = false;
        hoveringBook = false;
        renderer.domElement.style.cursor = 'grab';
        callbacksRef.current.onHoverUpdate(null);
        if (changed) requestRender();
        return;
      }

      const hit = hits[0].object;
      if (hit.userData.type === 'sheet') {
        const changed =
          !hoveringSheet ||
          hoveredPiece !== null ||
          hoveringChest ||
          hoveringDice ||
          hoveringBook;
        hoveredPiece = null;
        hoveringSheet = true;
        hoveringChest = false;
        hoveringDice = false;
        hoveringBook = false;
        renderer.domElement.style.cursor = 'pointer';
        if (changed) {
          callbacksRef.current.onHoverUpdate({
            kind: 'sheet',
            label: 'Character Sheet · Click to read bio & skills',
            screenX: e.clientX,
            screenY: e.clientY,
          });
          requestRender();
        } else {
          callbacksRef.current.onHoverMove?.(e.clientX, e.clientY);
        }
      } else if (hit.userData.type === 'book') {
        const changed =
          !hoveringBook ||
          hoveredPiece !== null ||
          hoveringSheet ||
          hoveringChest ||
          hoveringDice;
        hoveredPiece = null;
        hoveringSheet = false;
        hoveringChest = false;
        hoveringDice = false;
        hoveringBook = true;
        renderer.domElement.style.cursor = 'pointer';
        if (changed) {
          callbacksRef.current.onHoverUpdate({
            kind: 'book',
            label: 'Portfolio & CV Book · Click to open & download CV',
            screenX: e.clientX,
            screenY: e.clientY,
          });
          requestRender();
        } else {
          callbacksRef.current.onHoverMove?.(e.clientX, e.clientY);
        }
      } else if (hit.userData.type === 'chest') {
        const changed =
          !hoveringChest ||
          hoveredPiece !== null ||
          hoveringSheet ||
          hoveringDice ||
          hoveringBook;
        hoveredPiece = null;
        hoveringSheet = false;
        hoveringChest = true;
        hoveringDice = false;
        hoveringBook = false;
        renderer.domElement.style.cursor = 'pointer';
        if (changed) {
          callbacksRef.current.onHoverUpdate({
            kind: 'chest',
            label: 'Badge Chest · Click to open 3D certifications',
            screenX: e.clientX,
            screenY: e.clientY,
          });
          requestRender();
        } else {
          callbacksRef.current.onHoverMove?.(e.clientX, e.clientY);
        }
      } else if (hit.userData.type === 'dice') {
        const changed =
          !hoveringDice ||
          hoveredPiece !== null ||
          hoveringSheet ||
          hoveringChest ||
          hoveringBook;
        hoveredPiece = null;
        hoveringSheet = false;
        hoveringChest = false;
        hoveringDice = true;
        hoveringBook = false;
        renderer.domElement.style.cursor = 'pointer';
        if (changed) {
          callbacksRef.current.onHoverUpdate({
            kind: 'dice',
            label: 'Dice Tray · Click to roll the polyhedral dice',
            screenX: e.clientX,
            screenY: e.clientY,
          });
          requestRender();
        } else {
          callbacksRef.current.onHoverMove?.(e.clientX, e.clientY);
        }
      } else if (hit.userData.type === 'piece') {
        hoveringSheet = false;
        hoveringChest = false;
        hoveringDice = false;
        hoveringBook = false;
        const found = pieces.find((p) => p.repo.name === hit.userData.repoName) ?? null;
        const changed = found !== hoveredPiece;
        hoveredPiece = found;
        renderer.domElement.style.cursor = 'grab';
        if (found) {
          if (changed) {
            callbacksRef.current.onHoverUpdate({
              kind: 'piece',
              label: `${found.repo.name} · Hold to lift · Click to preview`,
              screenX: e.clientX,
              screenY: e.clientY,
              repo: found.repo,
              archetype: found.built.archetype,
            });
            requestRender();
          } else {
            callbacksRef.current.onHoverMove?.(e.clientX, e.clientY);
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      clearHoldTimer();
      if (bookSwiping) {
        const dx = e.clientX - bookSwipeStartX;
        const dy = e.clientY - bookSwipeStartY;
        bookSwiping = false;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) stepBookForward();
          else stepBookBackward();
          return;
        }
        if (Math.hypot(dx, dy) < 9 && bookOpenRef.current) {
          updateNdc(e.clientX, e.clientY);
          sheetUvRaycaster.setFromCamera(_ndc, camera);
          const pageHits = sheetUvRaycaster.intersectObjects(
            [world.cvBook.leftPageMesh, world.cvBook.rightPageMesh],
            false
          );
          const hit = pageHits[0];
          if (hit?.uv) {
            const side = hit.object.userData.side as 'left' | 'right';
            const action = world.cvBook.hitTestPage(side, hit.uv.x, hit.uv.y);
            if (action?.kind === 'download_cv') {
              dndAudio.playParchment();
              callbacksRef.current.onDownloadCv();
            } else if (action?.kind === 'link') {
              openSheetLink(action.href);
            } else if (action?.kind === 'flip_next') {
              stepBookForward();
            } else if (action?.kind === 'flip_prev') {
              stepBookBackward();
            }
          }
        }
        return;
      }
      if (sheetDragging) {
        const wasTap = sheetDragTravel < 7;
        sheetDragging = false;
        sheetDragTravel = 0;
        renderer.domElement.style.cursor = 'ns-resize';
        if (wasTap && sheetLockedRef.current) {
          updateNdc(e.clientX, e.clientY);
          sheetUvRaycaster.setFromCamera(_ndc, camera);
          const hits = sheetUvRaycaster.intersectObject(world.sheetFront, false);
          const uv = hits[0]?.uv;
          const link = uv ? world.sheetController.hitTestContact(uv.x, uv.y) : null;
          if (link) {
            openSheetLink(link.href);
          }
        }
        return;
      }
      const wasDown = pointerDown;
      const elapsed = performance.now() - downTime;
      const travel = Math.hypot(e.clientX - downX, e.clientY - downY);
      const wasClick = wasDown && elapsed < 240 && travel < 6;

      pointerDown = false;
      if (
        !sheetLockedRef.current &&
        !chestOpenRef.current &&
        !diceOpenRef.current &&
        !bookOpenRef.current &&
        !questOpen
      ) {
        controls.enabled = true;
      }

      if (pressedSheet) {
        pressedSheet = false;
        if (wasClick) {
          dndAudio.playParchment();
          const origin = projectWorldPoint(world.metrics.sheetX, 2.55, world.metrics.sheetZ);
          sheetLockedRef.current = true;
          world.sheetController.setInteractive(true);
          controls.enabled = false;
          hoveringSheet = false;
          renderer.domElement.style.cursor = 'ns-resize';
          callbacksRef.current.onHoverUpdate(null);
          const cfg = getPresetCoords('sheet');
          _camStartPos.copy(camera.position);
          _camStartTarget.copy(controls.target);
          _camGoalPos.set(...cfg.pos);
          _camGoalTarget.set(...cfg.target);
          camGlideStartMs = performance.now();
          camGlideTimed = true;
          prevWasSheetPreset = true;
          cameraAnimating = true;
          requestRender();
          callbacksRef.current.onOpenSheet(origin);
        }
        return;
      }

      if (pressedBook) {
        pressedBook = false;
        if (wasClick) {
          callbacksRef.current.onOpenBook();
        }
        return;
      }

      if (pressedChest) {
        pressedChest = false;
        if (wasClick) {
          const origin = projectWorldPoint(world.metrics.chestX, 0.9, world.metrics.chestZ);
          callbacksRef.current.onOpenChest(origin);
        }
        return;
      }

      if (pressedDice) {
        pressedDice = false;
        if (wasClick) {
          const origin = projectWorldPoint(world.metrics.diceX, 0.5, world.metrics.diceZ);
          callbacksRef.current.onOpenDice(origin);
        }
        return;
      }

      if (draggingPiece) {
        const piece = draggingPiece;
        draggingPiece = null;
        setReticleOpacity(0);
        callbacksRef.current.onHoldUpdate(null);

        if (wasClick) {
          piece.targetX = piece.coord.x;
          piece.targetZ = piece.coord.z;
          piece.targetY = world.getTerrainHeightAt(piece.coord.x, piece.coord.z);
          dndAudio.playInspect();
          const origin = projectPieceToScreen(piece);
          callbacksRef.current.onSelectRepo(piece.repo, piece.built.archetype, origin);
        } else {
          const placed = nudgeAwayFromNeighbors(piece.targetX, piece.targetZ, piece.repo.name);
          piece.coord = placed;
          piece.targetX = placed.x;
          piece.targetZ = placed.z;
          piece.targetY = world.getTerrainHeightAt(placed.x, placed.z);
          piece.bouncePhase = 1;
          savedLayout[piece.repo.name] = placed;
          saveVectorLayout(savedLayout);
          dndAudio.playDrop();
        }
        renderer.domElement.style.cursor = 'grab';
        requestRender();
      } else if (pressedPiece && wasClick) {
        const piece = pressedPiece;
        dndAudio.playInspect();
        const origin = projectPieceToScreen(piece);
        callbacksRef.current.onSelectRepo(piece.repo, piece.built.archetype, origin);
      }

      pressedPiece = null;
    };

    const onControlChange = () => requestRender();
    const onControlStart = () => {
      cameraAnimating = false;
      camGlideTimed = false;
    };
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlStart);

    const onContextLostEvent = (e: Event) => {
      e.preventDefault();
      callbacksRef.current.onContextLost(true);
    };
    const onContextRestoredEvent = () => {
      callbacksRef.current.onContextLost(false);
      requestRender();
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('webglcontextlost', onContextLostEvent);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestoredEvent);

    // Upgrade 3D sheet typography immediately when web fonts load; defer heavy 8-page CV book repaint to idle/open!
    function flushBookFontRefresh() {
      if (!cvBookNeedsFontRefresh || disposed) return;
      cvBookNeedsFontRefresh = false;
      world.cvBook.rebuildContent(
        pieces.map((p) => p.repo),
        certificationsRef.current
      );
      requestRender();
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (disposed) return;
        world.sheetController.refreshFonts();
        cvBookNeedsFontRefresh = true;
        if (bookOpenRef.current) {
          flushBookFontRefresh();
        } else if (typeof window.requestIdleCallback === 'function') {
          idleFontRefreshHandle = window.requestIdleCallback(flushBookFontRefresh, { timeout: 1800 });
        } else {
          idleFontRefreshHandle = window.setTimeout(flushBookFontRefresh, 600);
        }
        requestRender();
      });
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      if (questOpen) {
        const pose = computeQuestCardPose();
        questCard.updateTarget(pose.pos, pose.quat);
      }
      if (bookOpenRef.current) {
        const pose = computeBookReadingPose();
        world.cvBook.setMobilePageFocus(
          pose.isPortrait
            ? world.cvBook.getMobilePageFocus() === 'right'
              ? 'right'
              : 'left'
            : 'both'
        );
        world.cvBook.setOpenTarget(true, pose);
        emitBookStatus();
      }
      if (chestOpenRef.current && !chestStageActive) {
        updateChestStagePoses();
        camera.position.copy(_chestInsidePos);
        controls.target.copy(_chestInsideTarget);
        const wasDamping = controls.enableDamping;
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = wasDamping;
      }
      if (diceOpenRef.current) {
        const cfg = getDiceCameraPose();
        camera.position.set(...cfg.pos);
        controls.target.set(...cfg.target);
        const wasDamping = controls.enableDamping;
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = wasDamping;
      }
      if (sheetLockedRef.current) {
        const cfg = getSheetCameraPose();
        _camGoalPos.set(...cfg.pos);
        _camGoalTarget.set(...cfg.target);
        camera.position.copy(_camGoalPos);
        controls.target.copy(_camGoalTarget);
        const wasDamping = controls.enableDamping;
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = wasDamping;
        cameraAnimating = false;
      }
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const publicHandle: BoardCanvasHandle = {
      moveCameraTo: (preset: CameraPreset) => {
        const cfg = getPresetCoords(preset);
        _camStartPos.copy(camera.position);
        _camStartTarget.copy(controls.target);
        _camGoalPos.set(...cfg.pos);
        _camGoalTarget.set(...cfg.target);
        camGlideStartMs = performance.now();
        camGlideTimed = preset === 'sheet' || prevWasSheetPreset;
        prevWasSheetPreset = preset === 'sheet';
        cameraAnimating = true;
        requestRender();
      },
      focusPiece: (repoName: string) => {
        const found = pieces.find((p) => p.repo.name === repoName);
        if (!found) return null;
        return focusCameraOnPiece(found);
      },
      getSheetOrigin: () => projectWorldPoint(world.metrics.sheetX, 2.55, world.metrics.sheetZ),
      getChestOrigin: () => projectWorldPoint(world.metrics.chestX, 0.9, world.metrics.chestZ),
      getDiceOrigin: () => projectWorldPoint(world.metrics.diceX, 0.5, world.metrics.diceZ),
      scrollSheetBy: (deltaPx: number) => {
        if (!sheetLockedRef.current) return;
        if (world.sheetController.scrollBy(deltaPx)) {
          requestRender();
        }
      },
      bookNextPage: () => stepBookForward(),
      bookPrevPage: () => stepBookBackward(),
      triggerDiceRoll: (die: DieType, value: number) => {
        lastRollCritRef.current = die === 'd20' ? (value === 20 ? 'nat20' : value === 1 ? 'nat1' : undefined) : undefined;
        world.diceActors.forEach((a) => {
          a.mesh.visible = false;
        });
        world.diceStage.setActive(true);
        world.diceStage.roll(die, value);
        dndAudio.playDiceRoll();
        const cfg = getDiceCameraPose();
        _camGoalPos.set(...cfg.pos);
        _camGoalTarget.set(...cfg.target);
        if (
          camera.position.distanceToSquared(_camGoalPos) > 0.04 ||
          controls.target.distanceToSquared(_camGoalTarget) > 0.04
        ) {
          _camStartPos.copy(camera.position);
          _camStartTarget.copy(controls.target);
          camGlideStartMs = performance.now();
          camGlideTimed = true;
          cameraAnimating = true;
        }
        requestRender();
      },
      openQuestCard: (repo: ProjectRepo, archetype: PieceArchetype, index: number, total: number) => {
        questOpen = true;
        controls.enabled = false;
        cameraAnimating = false;
        camGlideTimed = false;
        hoveringSheet = false;
        hoveringChest = false;
        hoveringDice = false;
        hoveringBook = false;
        hoveredPiece = null;
        callbacksRef.current.onHoverUpdate(null);
        renderer.domElement.style.cursor = 'default';
        syncNameplatesVisibility();

        const found = pieces.find((p) => p.repo.name === repo.name);
        if (found) {
          _questOriginWorld.copy(found.built.group.position).y += 0.9;
        } else {
          _questOriginWorld.set(world.metrics.centerX, 1.2, world.metrics.centerZ);
        }
        const pose = computeQuestCardPose();
        questCard.open(repo, archetype, index, total, _questOriginWorld, pose.pos, pose.quat, () => {
          requestRender();
        });
        requestRender();
      },
      closeQuestCard: () => {
        if (!questOpen) return;
        questOpen = false;
        questCard.close();
        syncNameplatesVisibility();
        if (!sheetLockedRef.current && !bookOpenRef.current && !chestOpenRef.current && !diceOpenRef.current) {
          controls.enabled = true;
          renderer.domElement.style.cursor = 'grab';
        }
        requestRender();
      },
      resetPieces: () => {
        savedLayout = {};
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
        const defaults = world.getDefaultVectorSpots(pieces.length);
        pieces.forEach((p, idx) => {
          const c = defaults[idx];
          p.coord = { x: c.x, z: c.z };
          p.targetX = c.x;
          p.targetZ = c.z;
          p.targetY = world.getTerrainHeightAt(c.x, c.z);
          p.bouncePhase = 0.65;
        });
        dndAudio.playDrop();
        requestRender();
      },
    };

    if (handleRef) handleRef.current = publicHandle;

    apiRef.current = {
      ...publicHandle,
      setChestOpen: (open: boolean) => {
        const prev = chestOpenRef.current;
        chestOpenRef.current = open;
        syncNameplatesVisibility();
        if (open) {
          controls.enabled = false;
          cameraAnimating = false;
          camGlideTimed = false;
          hoveringChest = false;
          hoveringSheet = false;
          hoveringDice = false;
          hoveringBook = false;
          hoveredPiece = null;
          callbacksRef.current.onHoverUpdate(null);
          renderer.domElement.style.cursor = 'default';
          updateChestStagePoses();
          _camStartPos.copy(camera.position);
          _camStartTarget.copy(controls.target);
          chestStageStartMs = performance.now();
          chestStageActive = true;
          world.chestBadges.setSelectedIndex(-1);
          world.chestBadges.setHoveredIndex(-1);
          world.chestBadges.setOpenProgress(0, true);
          if (!prev) {
            dndAudio.playChestOpen();
          }
          requestRender();
        } else {
          chestStageActive = false;
          world.chestBadges.setSelectedIndex(-1);
          world.chestBadges.setHoveredIndex(-1);
          world.chestBadges.setOpenProgress(chestBadgeProgress, false);
          if (!sheetLockedRef.current && !bookOpenRef.current && !diceOpenRef.current && !questOpen) {
            controls.enabled = true;
            renderer.domElement.style.cursor = 'grab';
          }
          requestRender();
        }
      },
      setDiceOpen: (open: boolean) => {
        const prev = diceOpenRef.current;
        diceOpenRef.current = open;
        syncNameplatesVisibility();
        world.diceActors.forEach((a) => {
          a.mesh.visible = !open;
        });
        if (open) {
          controls.enabled = false;
          hoveringDice = false;
          hoveringChest = false;
          hoveringSheet = false;
          hoveringBook = false;
          hoveredPiece = null;
          callbacksRef.current.onHoverUpdate(null);
          renderer.domElement.style.cursor = 'default';
          world.diceStage.setActive(true);
          if (!prev && !cameraAnimating) {
            const cfg = getDiceCameraPose();
            _camStartPos.copy(camera.position);
            _camStartTarget.copy(controls.target);
            _camGoalPos.set(...cfg.pos);
            _camGoalTarget.set(...cfg.target);
            camGlideStartMs = performance.now();
            camGlideTimed = true;
            cameraAnimating = true;
          }
          requestRender();
        } else {
          world.diceStage.setActive(false);
          if (!sheetLockedRef.current && !bookOpenRef.current && !chestOpenRef.current && !questOpen) {
            controls.enabled = true;
            renderer.domElement.style.cursor = 'grab';
          }
          requestRender();
        }
      },
      setSheetLocked: (locked: boolean) => {
        const prev = sheetLockedRef.current;
        sheetLockedRef.current = locked;
        syncNameplatesVisibility();
        world.sheetController.setInteractive(locked);
        if (locked) {
          controls.enabled = false;
          hoveringSheet = false;
          hoveredPiece = null;
          hoveringChest = false;
          hoveringDice = false;
          renderer.domElement.style.cursor = 'ns-resize';
          callbacksRef.current.onHoverUpdate(null);
          prevWasSheetPreset = true;
          if (prev && cameraAnimating && camGlideTimed) {
            return;
          }
          const cfg = getSheetCameraPose();
          _camStartPos.copy(camera.position);
          _camStartTarget.copy(controls.target);
          _camGoalPos.set(...cfg.pos);
          _camGoalTarget.set(...cfg.target);
          camera.updateMatrixWorld(true);
          if (
            camera.position.distanceToSquared(_camGoalPos) < 0.01 &&
            controls.target.distanceToSquared(_camGoalTarget) < 0.01
          ) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            const wasDamping = controls.enableDamping;
            controls.enableDamping = false;
            controls.update();
            controls.enableDamping = wasDamping;
            cameraAnimating = false;
            camGlideTimed = false;
          } else {
            camGlideStartMs = performance.now();
            camGlideTimed = true;
            cameraAnimating = true;
          }
          requestRender();
        } else {
          sheetDragging = false;
          if (!chestOpenRef.current && !diceOpenRef.current && !bookOpenRef.current && !questOpen) {
            controls.enabled = true;
            renderer.domElement.style.cursor = 'grab';
          }
          requestRender();
        }
      },
      setBookOpen: (open: boolean) => {
        const prev = bookOpenRef.current;
        bookOpenRef.current = open;
        syncNameplatesVisibility();
        if (open) {
          if (cvBookNeedsFontRefresh) {
            flushBookFontRefresh();
          }
          controls.enabled = false;
          cameraAnimating = false;
          camGlideTimed = false;
          hoveringBook = false;
          hoveringSheet = false;
          hoveringChest = false;
          hoveringDice = false;
          hoveredPiece = null;
          callbacksRef.current.onHoverUpdate(null);
          renderer.domElement.style.cursor = 'default';
          const pose = computeBookReadingPose();
          world.cvBook.setMobilePageFocus(pose.isPortrait ? 'left' : 'both');
          world.cvBook.setOpenTarget(true, pose);
          if (!prev) {
            dndAudio.playBookOpen();
          }
          emitBookStatus();
          requestRender();
        } else {
          bookSwiping = false;
          world.cvBook.setHoveredHotspot(null);
          world.cvBook.setOpenTarget(false);
          if (!sheetLockedRef.current && !chestOpenRef.current && !diceOpenRef.current && !questOpen) {
            controls.enabled = true;
            renderer.domElement.style.cursor = 'grab';
          }
          if (prev) {
            dndAudio.playParchment();
          }
          requestRender();
        }
      },
      rebuildForProjects: (next: ProjectRepo[]) => {
        if (next.length !== pieces.length) {
          scene.remove(world.root);
          world.sheetController.dispose();
          world.cvBook.dispose();
          world.chestBadges.dispose();
          world.diceStage.dispose();
          disposeGroupContents(world.root);
          world = buildTabletopWorld(profile, certificationsRef.current, next.length, maxAniso, next);
          world.chestGlowLight.visible = chestOpenRef.current;
          scene.add(world.root);
          syncDicePhysFromWorld();
          cvBookNeedsFontRefresh = false;
          renderer.shadowMap.needsUpdate = true;
        } else {
          world.cvBook.rebuildContent(next, certificationsRef.current);
          cvBookNeedsFontRefresh = false;
        }
        savedLayout = loadSavedVectorLayout(next, world.clampToLandscape);
        buildPieces(next);
        renderer.shadowMap.needsUpdate = true;
        requestRender();
      },
    };

    requestRender();

    return () => {
      disposed = true;
      clearHoldTimer();
      if (idleFontRefreshHandle !== null) {
        if (typeof window.cancelIdleCallback === 'function') {
          window.cancelIdleCallback(idleFontRefreshHandle);
        } else {
          clearTimeout(idleFontRefreshHandle);
        }
      }
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLostEvent);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestoredEvent);
      window.removeEventListener('resize', onResize);

      clearPieces();
      questCard.dispose();
      world.sheetController.dispose();
      world.cvBook.dispose();
      world.chestBadges.dispose();
      world.diceStage.dispose();
      disposeGroupContents(world.root);
      shadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      apiRef.current = null;
      if (handleRef) handleRef.current = null;
    };
    // Initialize WebGL canvas once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (presetTrigger === 0) return;
    apiRef.current?.moveCameraTo(cameraPreset);
  }, [cameraPreset, presetTrigger]);

  useEffect(() => {
    apiRef.current?.setChestOpen(chestOpen);
  }, [chestOpen]);

  useEffect(() => {
    apiRef.current?.setDiceOpen(diceOpen);
  }, [diceOpen]);

  useEffect(() => {
    apiRef.current?.setSheetLocked(sheetLocked);
  }, [sheetLocked]);

  useEffect(() => {
    apiRef.current?.setBookOpen(bookOpen);
  }, [bookOpen]);

  useEffect(() => {
    if (resetLayoutTrigger === 0) return;
    apiRef.current?.resetPieces();
  }, [resetLayoutTrigger]);

  useEffect(() => {
    if (projects === initialProjectsRef.current) return;
    apiRef.current?.rebuildForProjects(projects);
  }, [projects]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full overflow-hidden select-none"
      aria-label="Interactive 3D holographic Dungeons and Dragons portfolio relief map"
    />
  );
};
