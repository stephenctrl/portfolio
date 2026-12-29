import * as THREE from 'three';
import type { CertificationBadge, ProfileData, VectorCoord } from '../types/portfolio';
import {
  createBannerTexture,
  createDetailedWoodTexture,
  createMicroSurfaceTexture,
  createNightWindowTexture,
  createTavernFloorTexture,
  createTavernWallTexture,
} from './textures';
import {
  buildInteractiveCvBook,
  type InteractiveCvBook,
} from './cvBook3D';
import {
  createScrollableSheetController,
  type ScrollableSheetController,
} from './scrollableSheet';
import { buildVoxelHeightfield, VoxelGrid } from './voxelBuilder';

export interface MapMetrics {
  width: number;
  depth: number;
  centerX: number;
  centerZ: number;
  scale: number;
  sheetX: number;
  sheetZ: number;
  chestX: number;
  chestZ: number;
  diceX: number;
  diceZ: number;
  bookX: number;
  bookZ: number;
  tableW: number;
  tableD: number;
}

export interface DiceActor {
  mesh: THREE.Group;
  restX: number;
  restY: number;
  restZ: number;
  restRotY: number;
}

export interface TabletopWorld {
  root: THREE.Group;
  metrics: MapMetrics;
  sheetFront: THREE.Mesh;
  sheetController: ScrollableSheetController;
  sheetHitBox: THREE.Mesh;
  sheetHighlight: THREE.Mesh;
  chestHitBox: THREE.Mesh;
  chestHighlight: THREE.Mesh;
  chestLidPivot: THREE.Group;
  chestBadgesGroup: THREE.Group;
  chestGlowLight: THREE.PointLight;
  cvBook: InteractiveCvBook;
  diceActors: DiceActor[];
  diceHitBox: THREE.Mesh;
  diceHighlight: THREE.Mesh;
  vectorReticle: THREE.Group;
  dropBeam: THREE.Mesh;
  getTerrainHeightAt: (x: number, z: number) => number;
  clampToLandscape: (x: number, z: number) => VectorCoord;
  getDefaultVectorSpots: (count: number) => VectorCoord[];
}

const VOX_STEP_H = 0.085;
const TERRAIN_BASE_Y = 0.24;

export function computeMapMetrics(repoCount: number): MapMetrics {
  const scale = Math.min(1.65, 1 + Math.max(0, repoCount - 6) * 0.08);
  const width = 11.0 * scale;
  const depth = 8.4 * scale;
  const centerX = 2.4 + (scale - 1) * 1.9;
  const centerZ = 0.25;
  const sheetX = centerX - width / 2 - 3.4;
  const sheetZ = 0.55;
  const chestX = centerX - width / 2 - 2.35;
  const chestZ = centerZ + depth / 2 - 0.35;
  const diceX = centerX + width / 2 + 1.55;
  const diceZ = centerZ + 2.85;
  const bookX = centerX + width / 2 + 2.15;
  const bookZ = centerZ - 1.75;
  const tableW = Math.max(23.5, width + 13.5);
  const tableD = Math.max(13.5, depth + 5.6);
  return {
    width,
    depth,
    centerX,
    centerZ,
    scale,
    sheetX,
    sheetZ,
    chestX,
    chestZ,
    diceX,
    diceZ,
    bookX,
    bookZ,
    tableW,
    tableD,
  };
}

function vHash2(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// Continuous multi-layered terrain math quantized into fine crisp voxel steps (NO hexagons!)
function fbm(x: number, z: number): number {
  let v = 0;
  v += Math.sin(x * 7.2 + 0.6) * Math.cos(z * 6.4 - 0.3) * 0.5;
  v += Math.sin(x * 14.5 - z * 10.2 + 1.4) * 0.24;
  v += Math.cos(x * 23.1 + z * 19.7 - 0.8) * 0.11;
  return v;
}

function sampleRiver(nx: number, nz: number): number {
  const center = -0.18 + Math.sin(nz * 5.2 + 0.5) * 0.11 + nz * 0.12;
  const dist = Math.abs(nx - center);
  if (nz > -0.34 && nz < 0.48) {
    return THREE.MathUtils.clamp(1 - dist / 0.044, 0, 1);
  }
  return 0;
}

function sampleRoad(nx: number, nz: number): number {
  const r1 = Math.abs(nz - (0.04 + Math.sin(nx * 6.2) * 0.08));
  const r2 = Math.abs(nx - (0.02 + Math.cos(nz * 6.5) * 0.05));
  const d1 = nx > -0.34 && nx < 0.36 ? THREE.MathUtils.clamp(1 - r1 / 0.028, 0, 1) : 0;
  const d2 = nz > -0.12 && nz < 0.34 ? THREE.MathUtils.clamp(1 - r2 / 0.028, 0, 1) : 0;
  return Math.max(d1, d2);
}

function sampleRawHeight(nx: number, nz: number): number {
  const angle = Math.atan2(nz, nx);
  const edgeNoise =
    0.055 * Math.sin(angle * 5 + 0.9) +
    0.032 * Math.cos(angle * 9 - 0.4) +
    0.02 * Math.sin(angle * 13 + 1.1);
  const ellipseDist = Math.hypot(nx / 0.46, nz / 0.45) + edgeNoise;
  const islandMask = THREE.MathUtils.smoothstep(1.06 - ellipseDist, 0.0, 0.28);

  if (islandMask <= 0.001) return 0;

  let h = 0.36 + fbm(nx, nz) * 0.22;

  // Northern alpine mountain ridge
  const northBias = THREE.MathUtils.smoothstep(-nz, 0.08, 0.42);
  h += northBias * (0.68 + Math.max(0, Math.sin(nx * 10.5 + 0.4)) * 0.48);

  // Eastern crag peak
  const eastPeak = Math.exp(-(((nx - 0.28) / 0.14) ** 2 + ((nz + 0.14) / 0.15) ** 2));
  h += eastPeak * 0.68;

  // Western standing-stone knoll
  const westKnoll = Math.exp(-(((nx + 0.29) / 0.13) ** 2 + ((nz + 0.04) / 0.13) ** 2));
  h += westKnoll * 0.36;

  // Raised flat Central Citadel Plateau
  const plateauDist = Math.hypot(nx / 0.16, (nz + 0.02) / 0.14);
  if (plateauDist < 1.35) {
    const blend = 1 - THREE.MathUtils.smoothstep(plateauDist, 0.65, 1.35);
    h = THREE.MathUtils.lerp(h, 0.78, blend);
  }

  // Carved winding river gorge
  const river = sampleRiver(nx, nz);
  if (river > 0 && plateauDist > 0.85) {
    h -= river * 0.38;
  }

  return Math.max(0, h * islandMask);
}

function sampleSteps(nx: number, nz: number): number {
  const h = sampleRawHeight(nx, nz);
  if (h < 0.06) return 1; // ocean floor base voxel layer
  return Math.max(2, Math.round(h / VOX_STEP_H));
}

function makeTerrainFunctions(metrics: MapMetrics) {
  const { width, depth, centerX, centerZ } = metrics;

  const getTerrainHeightAt = (x: number, z: number): number => {
    const nx = (x - centerX) / width;
    const nz = (z - centerZ) / depth;
    if (Math.abs(nx) > 0.5 || Math.abs(nz) > 0.5) return TERRAIN_BASE_Y;
    return TERRAIN_BASE_Y + sampleSteps(nx, nz) * VOX_STEP_H;
  };

  const clampToLandscape = (x: number, z: number): VectorCoord => {
    const padX = width * 0.4;
    const padZ = depth * 0.38;
    let cx = THREE.MathUtils.clamp(x, centerX - padX, centerX + padX);
    let cz = THREE.MathUtils.clamp(z, centerZ - padZ, centerZ + padZ);
    const nx = (cx - centerX) / (width * 0.4);
    const nz = (cz - centerZ) / (depth * 0.38);
    const dist = Math.hypot(nx, nz);
    if (dist > 0.96) {
      cx = centerX + (nx / dist) * 0.96 * width * 0.4;
      cz = centerZ + (nz / dist) * 0.96 * depth * 0.38;
    }
    return { x: cx, z: cz };
  };

  const getDefaultVectorSpots = (count: number): VectorCoord[] => {
    const normSpots: Array<[number, number]> = [
      [0.01, -0.02],
      [-0.29, -0.03],
      [0.18, 0.1],
      [0.03, 0.24],
      [-0.14, 0.18],
      [0.27, -0.11],
      [-0.08, -0.22],
      [0.14, -0.23],
      [0.32, 0.14],
      [-0.31, 0.18],
      [0.12, 0.3],
      [-0.22, -0.2],
    ];
    return Array.from({ length: count }, (_, i) => {
      const [nx, nz] = normSpots[i % normSpots.length];
      return clampToLandscape(centerX + nx * width, centerZ + nz * depth);
    });
  };

  return { getTerrainHeightAt, clampToLandscape, getDefaultVectorSpots };
}

export function buildTabletopWorld(
  profile: ProfileData,
  certifications: CertificationBadge[],
  repoCount: number,
  maxAnisotropy = 4
): TabletopWorld {
  const root = new THREE.Group();
  const metrics = computeMapMetrics(repoCount);
  const { width, depth, centerX, centerZ, scale, sheetX, sheetZ, chestX, chestZ, tableW, tableD } = metrics;
  const { getTerrainHeightAt, clampToLandscape, getDefaultVectorSpots } =
    makeTerrainFunctions(metrics);

  // 1. Sturdy Oak Tavern Trestle Table (actual voxel legs reaching floor at y = -7.6!)
  buildTavernTable(root, tableW, tableD, centerX);

  // 2. Surrounding Pixel-Art D&D Tavern / Arcane Game Shop Room!
  buildTavernEnvironment(root, metrics);

  // 3. Obsidian & Brass Voxel War-Table Basin Frame + 4 Blocky Projector Pylons
  buildHoloBasinFrame(root, metrics);

  // 4. High-Resolution Stepped Voxel Holographic Relief Terrain (NO hexagons, NO smooth slopes!)
  const cols = 82;
  const rows = 64;
  const tmpColor = new THREE.Color();

  const terrainGroup = buildVoxelHeightfield(
    cols,
    rows,
    width,
    depth,
    TERRAIN_BASE_Y,
    VOX_STEP_H,
    (nx, nz, gx, gz) => {
      const steps = sampleSteps(nx, nz);
      const h = sampleRawHeight(nx, nz);
      const river = sampleRiver(nx, nz);
      const road = sampleRoad(nx, nz);
      const grain = (vHash2(gx, gz) - 0.5) * 0.08;
      let emissive = false;

      if (steps <= 1) {
        // Abyssal ocean with crisp pixel holographic grid hairlines
        const isGrid = gx % 8 === 0 || gz % 8 === 0;
        if (isGrid) {
          tmpColor.setRGB(0.11, 0.42, 0.52);
          emissive = true;
        } else {
          tmpColor.setRGB(0.06 + grain * 0.15, 0.16 + grain * 0.25, 0.24 + grain * 0.3);
        }
      } else if (river > 0.45 && h < 0.96) {
        tmpColor.setRGB(0.14, 0.48, 0.62);
        emissive = true;
      } else if (steps <= 3) {
        // Wet slate & golden-brown shoreline
        tmpColor.setRGB(0.32 + grain, 0.29 + grain, 0.22 + grain * 0.7);
      } else if (road > 0.38 && steps >= 3 && river < 0.45) {
        // Worn ochre dirt road
        tmpColor.setRGB(0.5 + grain, 0.4 + grain, 0.27 + grain * 0.7);
      } else if (steps <= 7) {
        // Realistic dark moss meadow
        const t = (steps - 3) / 4;
        tmpColor.setRGB(0.18 + t * 0.05 + grain, 0.27 + t * 0.05 + grain, 0.15 + grain * 0.5);
      } else if (steps <= 12) {
        // Highland pine heath & scree rock
        const t = (steps - 7) / 5;
        tmpColor.setRGB(0.24 + t * 0.12 + grain, 0.25 + t * 0.09 + grain, 0.19 + t * 0.1 + grain);
      } else if (steps <= 16) {
        // Dark granite alpine cliff rock
        const t = (steps - 12) / 4;
        tmpColor.setRGB(0.36 + t * 0.12 + grain, 0.35 + t * 0.12 + grain, 0.34 + t * 0.14 + grain);
      } else {
        // Snow-dusted peaks
        tmpColor.setRGB(0.76 + grain * 0.4, 0.8 + grain * 0.4, 0.85 + grain * 0.4);
      }

      // Crisp holographic contour bands every 5 steps (warm amber major!)
      if (steps >= 4 && steps % 5 === 0 && (gx + gz) % 2 === 0 && steps <= 15) {
        if (steps === 10) {
          tmpColor.setRGB(0.84, 0.65, 0.28);
          emissive = true;
        } else if (river < 0.45) {
          tmpColor.setRGB(
            Math.min(1, tmpColor.r * 0.7 + 0.12),
            Math.min(1, tmpColor.g * 0.7 + 0.34),
            Math.min(1, tmpColor.b * 0.7 + 0.42)
          );
        }
      }

      return { steps, r: tmpColor.r, g: tmpColor.g, b: tmpColor.b, emissive };
    }
  );
  terrainGroup.position.set(centerX, 0, centerZ);
  root.add(terrainGroup);

  // 5. Raised Pure-Voxel Architectural Landmarks & Voxel Pine Forest!
  const citadelX = centerX + 0.01 * width;
  const citadelZ = centerZ - 0.02 * depth;
  const citadelY = getTerrainHeightAt(citadelX, citadelZ);
  const citadel = buildVoxelCitadel(scale);
  citadel.position.set(citadelX, citadelY - 0.06, citadelZ);
  root.add(citadel);

  const bridgeX = centerX - 0.15 * width;
  const bridgeZ = centerZ + 0.18 * depth;
  const bridgeY = getTerrainHeightAt(bridgeX, bridgeZ);
  const bridge = buildVoxelBridge(scale);
  bridge.position.set(bridgeX, bridgeY - 0.04, bridgeZ);
  bridge.rotation.y = 0.22;
  root.add(bridge);

  const stonesX = centerX - 0.29 * width;
  const stonesZ = centerZ - 0.04 * depth;
  const stones = buildVoxelStandingStones(stonesX, stonesZ, getTerrainHeightAt);
  root.add(stones);

  // Merged voxel pine forest across slopes & highlands (zero smooth cones!)
  buildVoxelPineForest(root, metrics, getTerrainHeightAt);

  // 6. Square Pixelated Holographic Landing Reticle & Blocky Drop Beam
  const vectorReticle = buildPixelReticle();
  root.add(vectorReticle);

  const dropBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.5, 0.08),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  root.add(dropBeam);

  // 7. Fixed Angled Voxel Character Stat Sheet Easel with live scrollable 3D CanvasTexture!
  const { sheetFront, sheetController, sheetHitBox, sheetHighlight } = buildStatSheetEasel(
    root,
    profile,
    sheetX,
    sheetZ,
    maxAnisotropy
  );

  // 8. Pure-Voxel Static Tabletop Props (candle, tankard) + interactive dice!
  const { diceActors, diceHitBox, diceHighlight } = buildVoxelTableProps(root, metrics);

  // 8b. Interactive 3D Leather-Bound Portfolio & CV Book on the right tabletop!
  const cvBook = buildInteractiveCvBook(
    root,
    profile,
    [],
    certifications,
    metrics.bookX,
    metrics.bookZ,
    -0.34,
    maxAnisotropy
  );

  // 9. Articulated Mini Voxel Treasure Chest containing 3D Certification Badges!
  const {
    chestHitBox,
    chestHighlight,
    chestLidPivot,
    chestBadgesGroup,
    chestGlowLight,
  } = buildVoxelTreasureChest(root, certifications, chestX, chestZ);

  return {
    root,
    metrics,
    sheetFront,
    sheetController,
    sheetHitBox,
    sheetHighlight,
    chestHitBox,
    chestHighlight,
    chestLidPivot,
    chestBadgesGroup,
    chestGlowLight,
    cvBook,
    diceActors,
    diceHitBox,
    diceHighlight,
    vectorReticle,
    dropBeam,
    getTerrainHeightAt,
    clampToLandscape,
    getDefaultVectorSpots,
  };
}

function buildTavernTable(
  root: THREE.Group,
  tableW: number,
  tableD: number,
  centerX: number
) {
  const tableX = centerX - 1.1;
  const wood = createDetailedWoodTexture(48, 30, 19, 5, 3);
  const topMesh = new THREE.Mesh(
    new THREE.BoxGeometry(tableW, 0.72, tableD),
    new THREE.MeshStandardMaterial({
      map: wood.map,
      roughnessMap: wood.roughnessMap,
      roughness: 0.85,
      metalness: 0.05,
    })
  );
  topMesh.position.set(tableX, -0.36, 0.2);
  topMesh.receiveShadow = true;
  topMesh.castShadow = true;
  root.add(topMesh);

  // Dark wrought-iron corner brackets & heavy oak apron trim
  const ironMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#24262a', 14, 9),
    roughness: 0.45,
    metalness: 0.78,
  });
  const oakLegMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#2e1c11', 16, 12),
    roughness: 0.88,
    metalness: 0.04,
  });

  // Heavy trestle legs reaching down to tavern floor y = -7.2
  const legH = 6.5;
  const legOffX = tableW / 2 - 2.0;
  const legOffZ = tableD / 2 - 1.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.95, legH, 0.95), oakLegMat);
      leg.position.set(tableX + sx * legOffX, -0.72 - legH / 2, 0.2 + sz * legOffZ);
      leg.castShadow = true;
      leg.receiveShadow = true;
      root.add(leg);

      // Brass/iron corner cap on table edge
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.68), ironMat);
      cap.position.set(
        tableX + sx * (tableW / 2 - 0.14),
        -0.36,
        0.2 + sz * (tableD / 2 - 0.14)
      );
      root.add(cap);
    }
    // Lower horizontal trestle tie-bar
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, tableD - 2.6), oakLegMat);
    tie.position.set(tableX + sx * legOffX, -5.6, 0.2);
    root.add(tie);
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(tableW - 3.6, 0.58, 0.68), oakLegMat);
  crossBeam.position.set(tableX, -5.6, 0.2);
  root.add(crossBeam);
}

// Cozy Pixel-Art D&D Tavern / Arcane Game House enclosing the whole scene!
function buildTavernEnvironment(root: THREE.Group, metrics: MapMetrics) {
  const { centerX, tableW, tableD } = metrics;
  const roomW = Math.max(48, tableW + 24);
  const roomD = Math.max(40, tableD + 26);
  const floorY = -7.2;
  const wallH = 25;
  const roomX = centerX - 1.1;
  const roomZ = -1.0;

  // Cobblestone flagstone tavern floor
  const floorTex = createTavernFloorTexture();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.94, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(roomX, floorY, roomZ);
  floor.receiveShadow = true;
  root.add(floor);

  // Dark woven tavern hearth rug under the campaign table
  const rugTex = createBannerTexture('#521d1a', '#b58d3e');
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(tableW + 4.5, 0.08, tableD + 3.5),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 })
  );
  rug.position.set(roomX, floorY + 0.04, 0.2);
  rug.receiveShadow = true;
  root.add(rug);

  // Half-timbered plaster & cobblestone tavern walls on all 4 sides
  const wallMat = new THREE.MeshStandardMaterial({
    map: createTavernWallTexture(6, 2),
    roughness: 0.92,
  });
  const sideWallMat = new THREE.MeshStandardMaterial({
    map: createTavernWallTexture(4, 2),
    roughness: 0.92,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#24160e', 14, 15),
    roughness: 0.88,
  });

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, wallH, 0.8), wallMat);
  backWall.position.set(roomX, floorY + wallH / 2, roomZ - roomD / 2);
  backWall.receiveShadow = true;
  root.add(backWall);

  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, wallH, 0.8), wallMat);
  frontWall.position.set(roomX, floorY + wallH / 2, roomZ + roomD / 2);
  root.add(frontWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, wallH, roomD), sideWallMat);
  leftWall.position.set(roomX - roomW / 2, floorY + wallH / 2, roomZ);
  leftWall.receiveShadow = true;
  root.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, wallH, roomD), sideWallMat);
  rightWall.position.set(roomX + roomW / 2, floorY + wallH / 2, roomZ);
  rightWall.receiveShadow = true;
  root.add(rightWall);

  // Dark timber plank ceiling with exposed oak rafters
  const ceilWood = createDetailedWoodTexture(34, 22, 14, 6, 4);
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    new THREE.MeshStandardMaterial({ map: ceilWood.map, roughness: 0.94 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(roomX, floorY + wallH, roomZ);
  root.add(ceiling);

  // Exposed structural timber posts & cross rafters
  for (let i = -2; i <= 2; i++) {
    const px = roomX + i * (roomW / 5);
    const postB = new THREE.Mesh(new THREE.BoxGeometry(0.9, wallH, 0.9), beamMat);
    postB.position.set(px, floorY + wallH / 2, roomZ - roomD / 2 + 0.55);
    const postF = postB.clone();
    postF.position.z = roomZ + roomD / 2 - 0.55;
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.95, roomD), beamMat);
    rafter.position.set(px, floorY + wallH - 0.55, roomZ);
    root.add(postB, postF, rafter);
  }

  // Starry Night Leaded Windows on back-left & left walls
  const winTex = createNightWindowTexture();
  const winMat = new THREE.MeshBasicMaterial({ map: winTex });
  const backWinCoords = [roomX - 12, roomX + 12];
  for (const wx of backWinCoords) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 7.6, 0.5), beamMat);
    frame.position.set(wx, 3.4, roomZ - roomD / 2 + 0.55);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 6.8), winMat);
    pane.position.set(wx, 3.4, roomZ - roomD / 2 + 0.84);
    root.add(frame, pane);
  }
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.2, 5.2), beamMat);
  sideWin.position.set(roomX - roomW / 2 + 0.55, 3.2, roomZ + 1.5);
  const sidePane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 6.4), winMat);
  sidePane.rotation.y = Math.PI / 2;
  sidePane.position.set(roomX - roomW / 2 + 0.84, 3.2, roomZ + 1.5);
  root.add(sideWin, sidePane);

  // Voxel Stone Tavern Hearth Fireplace centered on the back wall!
  const fp = buildVoxelFireplace();
  fp.position.set(roomX, floorY, roomZ - roomD / 2 + 0.6);
  root.add(fp);
  const fireLight = new THREE.PointLight(0xff8e3c, 58, 38, 1.35);
  fireLight.position.set(roomX, floorY + 2.8, roomZ - roomD / 2 + 3.2);
  root.add(fireLight);

  // Floor-to-ceiling Voxel Game Shop Bookshelves & Potion Display Racks
  const shelf1 = buildVoxelBookshelf();
  shelf1.position.set(roomX - 6.6, floorY, roomZ - roomD / 2 + 1.15);
  const shelf2 = buildVoxelBookshelf();
  shelf2.position.set(roomX + 6.6, floorY, roomZ - roomD / 2 + 1.15);
  const shelfSide = buildVoxelBookshelf();
  shelfSide.rotation.y = -Math.PI / 2;
  shelfSide.position.set(roomX + roomW / 2 - 1.15, floorY, roomZ - 2.0);
  root.add(shelf1, shelf2, shelfSide);

  // Heraldic Guild Banners hanging on back & side walls
  const bannerSpecs: Array<{ x: number; z: number; rotY: number; pri: string; emb: string }> = [
    { x: roomX - 18.5, z: roomZ - roomD / 2 + 0.65, rotY: 0, pri: '#5c1f24', emb: '#d4a64c' },
    { x: roomX + 18.5, z: roomZ - roomD / 2 + 0.65, rotY: 0, pri: '#1f4532', emb: '#d4a64c' },
    { x: roomX + roomW / 2 - 0.65, z: roomZ + 6.5, rotY: -Math.PI / 2, pri: '#24345c', emb: '#c9a452' },
    { x: roomX - roomW / 2 + 0.65, z: roomZ - 6.5, rotY: Math.PI / 2, pri: '#4a2954', emb: '#d4a64c' },
  ];
  for (const b of bannerSpecs) {
    const tex = createBannerTexture(b.pri, b.emb);
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 5.4),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide })
    );
    cloth.position.set(b.x, 4.4, b.z);
    cloth.rotation.y = b.rotY;
    const rod = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 0.24), beamMat);
    rod.position.set(b.x, 7.2, b.z);
    rod.rotation.y = b.rotY;
    root.add(cloth, rod);
  }

  // Hanging Voxel Iron Tavern Lanterns flanking the game table (emissive glow without extra PointLight shader cost!)
  const lanternPositions: Array<[number, number, number]> = [
    [roomX - tableW * 0.42, 7.2, -2.5],
    [roomX + tableW * 0.42, 7.2, -2.5],
  ];
  for (const [lx, ly, lz] of lanternPositions) {
    const l = buildVoxelHangingLantern();
    l.position.set(lx, ly, lz);
    root.add(l);
  }

  // Oak Tavern Barrels & Stools around the perimeter for cozy depth
  const barrelSpots: Array<[number, number]> = [
    [roomX - roomW / 2 + 2.4, roomZ - roomD / 2 + 2.8],
    [roomX - roomW / 2 + 4.4, roomZ - roomD / 2 + 2.4],
    [roomX + roomW / 2 - 2.6, roomZ + 11.2],
  ];
  for (const [bx, bz] of barrelSpots) {
    const barrel = buildVoxelBarrel();
    barrel.position.set(bx, floorY, bz);
    root.add(barrel);
  }

  const stoolSpots: Array<[number, number]> = [
    [roomX - tableW / 2 + 4.2, tableD / 2 + 2.1],
    [roomX + tableW / 2 - 4.2, tableD / 2 + 2.1],
    [roomX - tableW / 2 + 4.2, -tableD / 2 - 1.8],
    [roomX + tableW / 2 - 4.2, -tableD / 2 - 1.8],
  ];
  for (const [sx, sz] of stoolSpots) {
    const stool = buildVoxelStool();
    stool.position.set(sx, floorY, sz);
    root.add(stool);
  }
}

function buildVoxelFireplace(): THREE.Group {
  const vg = new VoxelGrid();
  const stone = 0x524b45;
  const darkStone = 0x322d29;
  const wood = 0x3b2416;
  const coal = 0x1a1412;

  // Wide stone hearth & firebox
  vg.fillBox(-6, 0, 0, 6, 1, 3, darkStone, 'matte', 0.06);
  vg.fillBox(-5, 2, 0, 5, 10, 2, stone, 'matte', 0.06);
  // Carve firebox recess
  vg.fillBox(-3, 2, 1, 3, 6, 2, coal, 'matte');
  // Tapered chimney rising to rafters
  vg.fillBox(-4, 11, 0, 4, 16, 2, stone, 'matte', 0.05);
  vg.fillBox(-3, 17, 0, 3, 30, 1, darkStone, 'matte', 0.05);
  // Thick oak mantel beam
  vg.fillBox(-6, 9, 0, 6, 9, 3, wood, 'matte', 0.05);

  // Static pixelated hearth logs & glowing ember/flame blocks
  vg.fillBox(-2, 2, 1, 2, 2, 2, 0x382012, 'matte');
  vg.fillBox(-2, 3, 1, 2, 3, 1, 0xe85d1a, 'emissive');
  vg.fillBox(-1, 4, 1, 1, 4, 1, 0xffa629, 'emissive');
  vg.set(0, 5, 1, 0xffe478, 'emissive');
  vg.set(-2, 4, 2, 0xc93b14, 'emissive');
  vg.set(2, 4, 1, 0xe85d1a, 'emissive');

  return vg.buildGroup({ voxelSize: 0.45, castShadow: false, receiveShadow: true });
}

function buildVoxelBookshelf(): THREE.Group {
  const vg = new VoxelGrid();
  const oak = 0x3b2416;
  const darkOak = 0x26160d;
  const books = [0x6e2420, 0x224a38, 0x24365c, 0x5c3e1e, 0x4b2859, 0x805b24];
  const potions = [0x4bd4b0, 0x67e8f9, 0xef5350, 0xc084fc, 0xffd166];

  vg.fillBox(-4, 0, 0, 4, 15, 1, darkOak, 'matte', 0.04);
  vg.fillBox(-4, 0, 2, -4, 15, 2, oak, 'matte', 0.04);
  vg.fillBox(4, 0, 2, 4, 15, 2, oak, 'matte', 0.04);

  for (let sy = 0; sy <= 15; sy += 3) {
    vg.fillBox(-4, sy, 0, 4, sy, 2, oak, 'matte', 0.04);
    if (sy < 15) {
      for (let x = -3; x <= 3; x++) {
        const h = (x + sy) % 3 === 0 ? 1 : 2;
        if (sy === 9 && Math.abs(x) <= 2 && x % 2 === 0) {
          // Glowing potion flasks on middle shelf!
          vg.set(x, sy + 1, 1, potions[(x + 4) % potions.length], 'emissive');
        } else {
          vg.fillBox(x, sy + 1, 1, x, sy + h, 1, books[Math.abs(x * 3 + sy) % books.length], 'matte', 0.05);
        }
      }
    }
  }
  return vg.buildGroup({ voxelSize: 0.42, castShadow: false, receiveShadow: true });
}

function buildVoxelHangingLantern(): THREE.Group {
  const vg = new VoxelGrid();
  const iron = 0x24262a;
  const glow = 0xffcf6e;
  const warm = 0xf59e0b;

  // Iron ceiling chain up to rafters
  for (let y = 5; y <= 28; y++) {
    vg.set(0, y, 0, iron, 'metal');
  }
  vg.fillBox(-2, 4, -2, 2, 4, 2, iron, 'metal');
  vg.fillBox(-1, 5, -1, 1, 5, 1, iron, 'metal');
  vg.fillBox(-1, 0, -1, 1, 0, 1, iron, 'metal');
  vg.setSymX(1, 1, 1, iron, 'metal');
  vg.setSymX(1, 2, 1, iron, 'metal');
  vg.setSymX(1, 3, 1, iron, 'metal');
  vg.setSymX(1, 1, -1, iron, 'metal');
  vg.setSymX(1, 2, -1, iron, 'metal');
  vg.setSymX(1, 3, -1, iron, 'metal');
  // Glowing amber core blocks
  vg.fillBox(0, 1, 0, 0, 3, 0, glow, 'emissive');
  vg.set(0, 2, 0, warm, 'emissive');

  return vg.buildGroup({ voxelSize: 0.36, castShadow: false, receiveShadow: false });
}

function buildVoxelBarrel(): THREE.Group {
  const vg = new VoxelGrid();
  const oak = 0x543620;
  const iron = 0x2a2c30;
  for (let y = 0; y <= 5; y++) {
    const r = y === 0 || y === 5 ? 1 : 2;
    const isBand = y === 1 || y === 4;
    for (let x = -r; x <= r; x++) {
      for (let z = -r; z <= r; z++) {
        if (Math.abs(x) === r && Math.abs(z) === r) continue;
        vg.set(x, y, z, isBand ? iron : oak, isBand ? 'metal' : 'matte', 0.05);
      }
    }
  }
  return vg.buildGroup({ voxelSize: 0.56, castShadow: false, receiveShadow: true });
}

function buildVoxelStool(): THREE.Group {
  const vg = new VoxelGrid();
  const oak = 0x452b19;
  vg.fillBox(-2, 5, -2, 2, 5, 2, oak, 'matte', 0.05);
  vg.fillBoxSymX(1, 0, 1, 1, 4, 1, oak, 'matte', 0.04);
  vg.fillBoxSymX(1, 0, -1, 1, 4, -1, oak, 'matte', 0.04);
  vg.fillBox(-1, 2, -1, 1, 2, -1, oak, 'matte');
  vg.fillBox(-1, 2, 1, 1, 2, 1, oak, 'matte');
  return vg.buildGroup({ voxelSize: 0.62, castShadow: false, receiveShadow: true });
}

function buildHoloBasinFrame(root: THREE.Group, metrics: MapMetrics) {
  const { width, depth, centerX, centerZ } = metrics;
  const g = new THREE.Group();
  g.position.set(centerX, 0, centerZ);

  const obsidianMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#1b191b', 14, 5),
    roughness: 0.45,
    metalness: 0.35,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#b88e42', 14, 6),
    roughness: 0.32,
    metalness: 0.85,
  });
  const holoCyan = new THREE.MeshBasicMaterial({
    color: 0x4cc9df,
    transparent: true,
    opacity: 0.72,
  });

  const rimPad = 0.52;
  const baseBox = new THREE.Mesh(
    new THREE.BoxGeometry(width + rimPad * 2, 0.24, depth + rimPad * 2),
    obsidianMat
  );
  baseBox.position.y = 0.12;
  baseBox.receiveShadow = true;
  baseBox.castShadow = true;
  g.add(baseBox);

  const lipH = 0.36;
  const lipT = 0.32;
  const north = new THREE.Mesh(new THREE.BoxGeometry(width + rimPad * 2 + 0.12, lipH, lipT), obsidianMat);
  north.position.set(0, lipH / 2, -depth / 2 - rimPad + lipT / 2);
  const south = north.clone();
  south.position.z = depth / 2 + rimPad - lipT / 2;
  const west = new THREE.Mesh(new THREE.BoxGeometry(lipT, lipH, depth + rimPad * 2), obsidianMat);
  west.position.set(-width / 2 - rimPad + lipT / 2, lipH / 2, 0);
  const east = west.clone();
  east.position.x = width / 2 + rimPad - lipT / 2;
  g.add(north, south, west, east);

  // Brass corner braces
  const sN = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.05, 0.05), holoCyan);
  sN.position.set(0, 0.28, -depth / 2 - 0.04);
  const sS = sN.clone();
  sS.position.z = depth / 2 + 0.04;
  const sW = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, depth + 0.08), holoCyan);
  sW.position.set(-width / 2 - 0.04, 0.28, 0);
  const sE = sW.clone();
  sE.position.x = width / 2 + 0.04;
  g.add(sN, sS, sW, sE);

  // Blocky Voxel Holographic Corner Projector Pylons (no cylinders/octahedrons!)
  const corners: Array<[number, number]> = [
    [-width / 2 - 0.28, -depth / 2 - 0.28],
    [width / 2 + 0.28, -depth / 2 - 0.28],
    [-width / 2 - 0.28, depth / 2 + 0.28],
    [width / 2 + 0.28, depth / 2 + 0.28],
  ];
  for (const [cx, cz] of corners) {
    const pv = new VoxelGrid();
    pv.fillBox(-2, 0, -2, 2, 1, 2, 0x1e1b1d, 'metal');
    pv.fillBox(-1, 2, -1, 1, 5, 1, 0x2a2628, 'metal');
    pv.fillBox(-2, 4, -2, 2, 4, 2, 0xc29848, 'metal');
    pv.fillBox(-1, 6, -1, 1, 7, 1, 0x67e8f9, 'emissive');
    const pylon = pv.buildGroup({ voxelSize: 0.1, castShadow: true, receiveShadow: true });
    pylon.position.set(cx, 0, cz);
    g.add(pylon);
  }

  // Tiny brass corner studs
  for (const [cx, cz] of corners) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), brassMat);
    cap.position.set(cx, 0.03, cz);
    g.add(cap);
  }

  root.add(g);
}

// Fully Voxel-Built Medieval Citadel Keep (zero cylinders/cones!)
function buildVoxelCitadel(mapScale: number): THREE.Group {
  const vg = new VoxelGrid();
  const stone = 0x736a5f;
  const darkStone = 0x4e4740;
  const slate = 0x34465c;
  const slateLight = 0x465d7a;
  const timber = 0x382315;
  const brass = 0xc99a44;
  const glow = 0xffd07a;

  // Stepped stone foundation apron
  vg.fillBox(-11, -1, -9, 11, 0, 8, darkStone, 'matte', 0.05);

  // Curtain walls & battlements
  vg.fillBox(-10, 1, -8, 10, 5, -7, stone, 'matte', 0.06); // North
  vg.fillBox(-10, 1, 6, -3, 4, 7, stone, 'matte', 0.06); // South-W
  vg.fillBox(3, 1, 6, 10, 4, 7, stone, 'matte', 0.06); // South-E
  vg.fillBox(-10, 1, -7, -9, 5, 6, stone, 'matte', 0.06); // West
  vg.fillBox(9, 1, -7, 10, 5, 6, stone, 'matte', 0.06); // East

  // Crenellations
  for (let x = -9; x <= 9; x += 2) {
    vg.set(x, 6, -8, stone, 'matte', 0.04);
    if (Math.abs(x) >= 3) vg.set(x, 5, 7, stone, 'matte', 0.04);
  }
  for (let z = -6; z <= 5; z += 2) {
    vg.set(-10, 6, z, stone, 'matte', 0.04);
    vg.set(10, 6, z, stone, 'matte', 0.04);
  }

  // Timber gatehouse archway
  vg.fillBox(-2, 1, 6, 2, 4, 7, timber, 'matte', 0.04);
  vg.fillBox(-3, 5, 6, 3, 5, 7, stone, 'matte');
  vg.set(-3, 6, 7, stone, 'matte');
  vg.set(0, 6, 7, stone, 'matte');
  vg.set(3, 6, 7, stone, 'matte');

  // 4 Square Watchtowers with stepped pyramidal slate-blue pixel roofs!
  const towers: Array<[number, number, number]> = [
    [-10, -8, 8],
    [10, -8, 8],
    [-10, 7, 7],
    [10, 7, 7],
  ];
  for (const [tx, tz, th] of towers) {
    vg.fillBox(tx - 2, 1, tz - 2, tx + 2, th, tz + 2, stone, 'matte', 0.06);
    vg.set(tx, th - 2, tz + (tz > 0 ? 2 : -2), glow, 'emissive');
    for (let ry = 0; ry <= 4; ry++) {
      const r = 3 - Math.floor(ry * 0.72);
      vg.fillBox(tx - r, th + 1 + ry, tz - r, tx + r, th + 1 + ry, tz + r, ry % 2 === 0 ? slate : slateLight, 'matte', 0.04);
    }
    vg.set(tx, th + 6, tz, brass, 'metal');
  }

  // Central tall Donjon Keep Spire
  vg.fillBox(-3, 1, -11, 3, 11, -6, stone, 'matte', 0.06);
  vg.fillBox(0, 7, -6, 0, 8, -6, glow, 'emissive');
  for (let ry = 0; ry <= 5; ry++) {
    const r = Math.max(0, 4 - Math.floor(ry * 0.78));
    vg.fillBox(-r, 12 + ry, -9 - r, r, 12 + ry, -8 + r, ry % 2 === 0 ? slate : slateLight, 'matte', 0.04);
  }
  vg.fillBox(0, 18, -8, 0, 19, -8, brass, 'metal');

  const s = 0.132 * (0.9 + (mapScale - 1) * 0.25);
  return vg.buildGroup({ voxelSize: s, castShadow: true, receiveShadow: true });
}

function buildVoxelBridge(mapScale: number): THREE.Group {
  const vg = new VoxelGrid();
  const stone = 0x73695f;
  const darkStone = 0x4b443e;
  vg.fillBox(-6, 2, -2, 6, 2, 2, stone, 'matte', 0.05);
  vg.fillBox(-6, 3, -2, 6, 3, -2, stone, 'matte', 0.04);
  vg.fillBox(-6, 3, 2, 6, 3, 2, stone, 'matte', 0.04);
  vg.fillBox(-5, 0, -2, -4, 1, 2, darkStone, 'matte', 0.04);
  vg.fillBox(4, 0, -2, 5, 1, 2, darkStone, 'matte', 0.04);
  vg.fillBox(-1, 0, -2, 1, 1, 2, darkStone, 'matte', 0.04);
  const s = 0.125 * (0.9 + (mapScale - 1) * 0.18);
  return vg.buildGroup({ voxelSize: s, castShadow: true, receiveShadow: true });
}

function buildVoxelStandingStones(
  cx: number,
  cz: number,
  getH: (x: number, z: number) => number
): THREE.Group {
  const g = new THREE.Group();
  const count = 6;
  const radius = 0.72;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.3;
    const x = cx + Math.cos(a) * radius;
    const z = cz + Math.sin(a) * radius;
    const hVox = 4 + (i % 3) * 2;
    const vg = new VoxelGrid();
    vg.fillBox(-1, 0, 0, 1, hVox, 0, 0x5c5852, 'matte', 0.06);
    vg.fillBox(0, 1, 0, 0, hVox - 1, 0, 0x5de6f5, 'emissive');
    const stone = vg.buildGroup({ voxelSize: 0.105, castShadow: true, receiveShadow: true });
    stone.position.set(x, getH(x, z) - 0.04, z);
    stone.rotation.y = -a + Math.PI / 2;
    g.add(stone);
  }
  return g;
}

// Pure-voxel stepped pine trees instanced into ONE single draw call (56x fewer draw calls!)
function buildVoxelPineForest(
  root: THREE.Group,
  metrics: MapMetrics,
  getH: (x: number, z: number) => number
) {
  const { width, depth, centerX, centerZ } = metrics;
  const trunk = 0x452d1d;
  const pine1 = 0x2c472b;
  const pine2 = 0x3b5c36;
  const pineTop = 0x4d7343;

  const placements: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
  for (let i = 0; i < 150 && placements.length < 56; i++) {
    const r1 = Math.sin(i * 127.1 + 1.3) * 43758.5453;
    const r2 = Math.sin(i * 311.7 + 4.9) * 43758.5453;
    const nx = (r1 - Math.floor(r1) - 0.5) * 0.84;
    const nz = (r2 - Math.floor(r2) - 0.5) * 0.8;
    const h = sampleRawHeight(nx, nz);
    const river = sampleRiver(nx, nz);
    const road = sampleRoad(nx, nz);
    const distKeep = Math.hypot(nx / 0.2, (nz + 0.02) / 0.18);
    const distStones = Math.hypot(nx + 0.29, nz + 0.04);

    if (h < 0.26 || h > 0.94 || river > 0.2 || road > 0.2 || distKeep < 1.0 || distStones < 0.11) {
      continue;
    }

    const x = centerX + nx * width;
    const z = centerZ + nz * depth;
    const y = getH(x, z);
    const vs = 0.068 + ((i * 23) % 5) * 0.011;
    placements.push({ x, y: y - 0.01, z, scale: vs / 0.085, rotY: ((i * 17) % 4) * (Math.PI / 2) });
  }

  if (placements.length === 0) return;

  const vg = new VoxelGrid();
  vg.fillBox(0, 0, 0, 0, 2, 0, trunk, 'matte');
  vg.fillBox(-2, 2, -2, 2, 2, 2, pine1, 'matte', 0.05);
  vg.fillBox(-1, 3, -1, 1, 4, 1, pine2, 'matte', 0.05);
  vg.fillBox(-1, 5, -1, 1, 5, 1, pine1, 'matte', 0.05);
  vg.set(0, 6, 0, pineTop, 'matte');
  vg.set(0, 7, 0, pineTop, 'matte');

  const protoGroup = vg.buildGroup({ voxelSize: 0.085, castShadow: false, receiveShadow: true });
  const protoMesh = protoGroup.children[0] as THREE.Mesh | undefined;
  if (!protoMesh) return;

  const inst = new THREE.InstancedMesh(protoMesh.geometry, protoMesh.material, placements.length);
  inst.userData.sharedMaterial = true;
  inst.receiveShadow = true;
  inst.castShadow = false;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.scale, p.scale * (0.94 + (i % 3) * 0.06), p.scale);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  root.add(inst);
}

// Square pixelated holographic landing reticle
function buildPixelReticle(): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Shape();
  outer.moveTo(-0.62, -0.62);
  outer.lineTo(0.62, -0.62);
  outer.lineTo(0.62, 0.62);
  outer.lineTo(-0.62, 0.62);
  outer.closePath();
  const h1 = new THREE.Path();
  h1.moveTo(-0.52, -0.52);
  h1.lineTo(-0.52, 0.52);
  h1.lineTo(0.52, 0.52);
  h1.lineTo(0.52, -0.52);
  h1.closePath();
  outer.holes.push(h1);

  const ringOuter = new THREE.Mesh(
    new THREE.ShapeGeometry(outer),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ringOuter.rotation.x = -Math.PI / 2;

  const ringInner = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.02, 0.24),
    new THREE.MeshBasicMaterial({
      color: 0xf4c95d,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  ringInner.position.y = 0.01;
  g.add(ringOuter, ringInner);
  return g;
}

// Geometrically verified angled 3D Stat Sheet easel — ZERO stand piercing!
function buildStatSheetEasel(
  root: THREE.Group,
  profile: ProfileData,
  posX: number,
  posZ: number,
  maxAnisotropy: number
): {
  sheetFront: THREE.Mesh;
  sheetController: ScrollableSheetController;
  sheetHitBox: THREE.Mesh;
  sheetHighlight: THREE.Mesh;
} {
  const walnutMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#342318', 16, 21),
    roughness: 0.82,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#c29848', 14, 22),
    roughness: 0.3,
    metalness: 0.86,
  });

  const group = new THREE.Group();
  group.position.set(posX, 0, posZ);
  group.rotation.y = 0.36;

  // Flat wooden deck foot base strictly underneath the entire stand
  const foot = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.18, 2.75), walnutMat);
  foot.position.set(0, 0.09, -0.58);
  foot.castShadow = true;
  foot.receiveShadow = true;
  group.add(foot);

  const pivotY = 0.24;
  const pivotZ = 0.62;
  const tiltAngle = -0.38;
  const boardW = 4.35;
  const boardH = 5.45;
  const backThick = 0.16;

  const tilt = new THREE.Group();
  tilt.position.set(0, pivotY, pivotZ);
  tilt.rotation.x = tiltAngle;

  // Solid walnut backing plate (local z: [-0.16, 0])
  const backing = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, backThick), walnutMat);
  backing.position.set(0, boardH / 2, -backThick / 2);
  backing.castShadow = true;
  backing.receiveShadow = true;
  tilt.add(backing);

  // Brass bottom retaining lip sits strictly BELOW paper bottom edge
  const lip = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.14, 0.16, 0.36), brassMat);
  lip.position.set(0, 0.05, 0.04);
  lip.castShadow = true;
  tilt.add(lip);

  // Offset under-page stack (aged parchment tone so it doesn't flash bright behind top sheet)
  const underPage = new THREE.Mesh(
    new THREE.BoxGeometry(3.96, 5.1, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x9c7b4d, roughness: 0.96, metalness: 0.0 })
  );
  underPage.position.set(0.04, boardH / 2 + 0.08, 0.012);
  underPage.rotation.z = -0.012;
  tilt.add(underPage);

  // High-res GPU-native UV-scrolling 3D parchment front face (ZERO uploads during scroll!)
  const sheetController = createScrollableSheetController(profile, maxAnisotropy);
  const sheetFront = new THREE.Mesh(
    new THREE.PlaneGeometry(3.92, 5.12),
    new THREE.MeshStandardMaterial({
      map: sheetController.contentTexture,
      color: 0xf4ead6,
      roughness: 0.97,
      metalness: 0.0,
    })
  );
  sheetFront.position.set(0, boardH / 2 + 0.08, 0.032);
  sheetFront.receiveShadow = true;
  tilt.add(sheetFront);

  // Static toasted outer frame + feathered parchment clip bands pinned over scrolling ink
  const sheetFrame = new THREE.Mesh(
    new THREE.PlaneGeometry(3.92, 5.12),
    new THREE.MeshStandardMaterial({
      map: sheetController.frameTexture,
      color: 0xf4ead6,
      roughness: 0.97,
      metalness: 0.0,
      transparent: true,
      depthWrite: false,
    })
  );
  sheetFrame.position.set(0, boardH / 2 + 0.08, 0.035);
  sheetFrame.receiveShadow = true;
  sheetFrame.renderOrder = 2;
  tilt.add(sheetFrame);

  // Zero-upload 3D scrollbar, bottom scroll cue, and hovered card highlight
  sheetController.overlayGroup.position.set(0, boardH / 2 + 0.08, 0.032);
  tilt.add(sheetController.overlayGroup);

  // Blocky brass clip bar & pixel-art wax seal tucked cleanly into the bottom-right corner margin
  const clip = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.24, 0.14), brassMat);
  clip.position.set(0, boardH - 0.04, 0.045);
  clip.castShadow = true;
  tilt.add(clip);

  const sealVg = new VoxelGrid();
  sealVg.fillBox(-2, -1, 0, 2, 1, 0, 0x8a1c1c, 'matte');
  sealVg.fillBox(-1, -2, 0, 1, 2, 0, 0x731616, 'matte');
  sealVg.set(0, 0, 0, 0xc23838, 'matte');
  const seal = sealVg.buildGroup({ voxelSize: 0.068, castShadow: false, receiveShadow: false });
  seal.position.set(1.78, 0.42, 0.04);
  tilt.add(seal);

  // Subtle hover highlight frame behind backing
  const sheetHighlight = new THREE.Mesh(
    new THREE.BoxGeometry(boardW + 0.18, boardH + 0.18, 0.05),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  sheetHighlight.position.set(0, boardH / 2, -0.18);
  tilt.add(sheetHighlight);

  const sheetHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(boardW + 0.1, boardH + 0.1, 0.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  sheetHitBox.position.set(0, boardH / 2, 0.02);
  sheetHitBox.layers.set(1);
  sheetHitBox.userData = { type: 'sheet' };
  tilt.add(sheetHitBox);

  group.add(tilt);

  // Dual blocky square rear A-frame support legs strictly behind backing rear face (ZERO piercing!)
  const anchorLocalY = 3.2;
  const anchorLocalZ = -backThick;
  const sinT = Math.sin(Math.abs(tiltAngle));
  const cosT = Math.cos(Math.abs(tiltAngle));
  const topY = pivotY + anchorLocalY * cosT + anchorLocalZ * sinT;
  const topZ = pivotZ - anchorLocalY * sinT + anchorLocalZ * cosT;

  for (const side of [-1.25, 1.25]) {
    const start = new THREE.Vector3(side, topY - 0.08, topZ - 0.08);
    const end = new THREE.Vector3(side, 0.16, -1.78);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, len), walnutMat);
    leg.position.copy(start).addScaledVector(dir, 0.5);
    leg.lookAt(end);
    leg.castShadow = true;
    group.add(leg);

    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.18), brassMat);
    hinge.position.copy(start);
    group.add(hinge);
  }

  root.add(group);
  return { sheetFront, sheetController, sheetHitBox, sheetHighlight };
}

// Pure-voxel static tabletop props (candle, tome, tankard) + interactive tumbling dice!
function buildVoxelTableProps(
  root: THREE.Group,
  metrics: MapMetrics
): { diceActors: DiceActor[]; diceHitBox: THREE.Mesh; diceHighlight: THREE.Mesh } {
  const { width, centerX, centerZ, depth, diceX, diceZ } = metrics;
  const rightEdge = centerX + width / 2;

  // 1. PURE-VOXEL BRASS CANDLESTICK WITH DRIPPING WAX & PIXEL FLAME (static at rest!)
  const cv = new VoxelGrid();
  const brass = 0xc99a44;
  const darkBrass = 0x8f6b2a;
  const wax = 0xe8d9b5;
  const drip = 0xd6c396;
  const wick = 0x1c1816;
  cv.fillBox(-4, 0, -4, 4, 0, 4, darkBrass, 'metal');
  cv.del(-4, 0, -4);
  cv.del(4, 0, -4);
  cv.del(-4, 0, 4);
  cv.del(4, 0, 4);
  cv.fillBox(-4, 1, -4, 4, 1, 4, brass, 'metal');
  cv.fillBox(-3, 1, -3, 3, 1, 3, darkBrass, 'metal');
  cv.fillBox(-1, 2, -1, 1, 4, 1, brass, 'metal');
  cv.fillBox(-2, 4, -2, 2, 4, 2, brass, 'metal');
  cv.fillBox(-1, 5, -1, 1, 13, 1, wax, 'matte', 0.04);
  cv.set(-2, 11, 0, drip, 'matte');
  cv.set(-2, 10, 0, drip, 'matte');
  cv.set(2, 12, 1, drip, 'matte');
  cv.set(1, 9, 2, drip, 'matte');
  cv.set(0, 14, 0, wick, 'matte');
  cv.set(0, 15, 0, 0xe85d1a, 'emissive');
  cv.fillBox(-1, 15, 0, 1, 16, 0, 0xff9f29, 'emissive');
  cv.set(0, 16, 0, 0xfff08a, 'emissive');
  cv.set(0, 17, 0, 0xffe066, 'emissive');
  cv.set(0, 18, 0, 0xffa630, 'emissive');

  const candle = cv.buildGroup({ voxelSize: 0.125, castShadow: true, receiveShadow: true });
  candle.position.set(centerX - width / 2 - 1.15, 0, centerZ - depth / 2 - 0.35);
  const steadyGlow = new THREE.PointLight(0xffb563, 20, 26, 1.35);
  steadyGlow.position.set(0, 2.35, 0);
  candle.add(steadyGlow);
  root.add(candle);

  // (Leather-bound CV Portfolio Book is now mounted separately as an interactive 3D object!)

  // 3. INTERACTIVE PURE-VOXEL DICE TRAY + TUMBLING POLYHEDRAL DICE
  const trayGroup = new THREE.Group();
  trayGroup.position.set(diceX, 0, diceZ);
  const feltMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#5c1f1e', 16, 44),
    roughness: 0.94,
    metalness: 0.02,
  });
  const trayFrameMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#3b2314', 16, 45),
    roughness: 0.8,
    metalness: 0.08,
  });
  const trayBase = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.08, 2.5), feltMat);
  trayBase.position.y = 0.04;
  trayBase.receiveShadow = true;
  trayGroup.add(trayBase);
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.22, 0.14), trayFrameMat);
  wallN.position.set(0, 0.11, -1.25);
  const wallS = wallN.clone();
  wallS.position.z = 1.25;
  const wallW = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 2.64), trayFrameMat);
  wallW.position.set(-1.4, 0.11, 0);
  const wallE = wallW.clone();
  wallE.position.x = 1.4;
  trayGroup.add(wallN, wallS, wallW, wallE);

  const diceHighlight = new THREE.Mesh(
    new THREE.BoxGeometry(3.12, 0.05, 2.86),
    new THREE.MeshBasicMaterial({
      color: 0xf4c95d,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  diceHighlight.position.y = 0.03;
  trayGroup.add(diceHighlight);

  const diceHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(3.15, 1.35, 2.9),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  diceHitBox.position.y = 0.6;
  diceHitBox.layers.set(1);
  diceHitBox.userData = { type: 'dice' };
  trayGroup.add(diceHitBox);
  root.add(trayGroup);

  const dieColors = [0x1c7858, 0x5c3494, 0x9c282e];
  const dieOffsets: Array<[number, number, number]> = [
    [-0.55, -0.45, 0.3],
    [0.52, -0.05, 0.85],
    [-0.35, 0.56, -0.4],
  ];
  const diceActors: DiceActor[] = dieOffsets.map(([ox, oz, ry], idx) => {
    const dv = new VoxelGrid();
    // Centered voxel gem cube so rotations tumble cleanly around its center of mass!
    dv.fillBox(-1, -1, -1, 1, 1, 1, dieColors[idx], 'metal', 0.05);
    dv.set(0, 2, 0, dieColors[idx], 'metal');
    dv.set(0, -2, 0, dieColors[idx], 'metal');
    dv.set(-1, 1, 1, 0xf2cf72, 'emissive');
    dv.set(1, 0, 1, 0xf2cf72, 'emissive');
    dv.set(0, 2, 0, 0xf2cf72, 'emissive');
    dv.set(1, 1, -1, 0xf2cf72, 'emissive');
    const dieInner = dv.buildGroup({ voxelSize: 0.175, castShadow: true, receiveShadow: true });
    // voxel y spans [-2*s .. +3*s], so center is at +0.5*s
    dieInner.position.y = -0.5 * 0.175;

    const pivot = new THREE.Group();
    pivot.add(dieInner);
    const rx = diceX + ox;
    const rz = diceZ + oz;
    const restY = 0.08 + 2.5 * 0.175;
    pivot.position.set(rx, restY, rz);
    pivot.rotation.y = ry;
    root.add(pivot);
    return { mesh: pivot, restX: rx, restY, restZ: rz, restRotY: ry };
  });

  // 4. PURE-VOXEL OAK & IRON TAVERN TANKARD WITH FOAM CROWN
  const mv = new VoxelGrid();
  const oak = 0x543520;
  const iron = 0x2b2d30;
  const foam = 0xf2ebd9;
  mv.fillBox(-2, 0, -2, 2, 0, 2, iron, 'metal');
  mv.fillBox(-2, 1, -2, 2, 5, 2, oak, 'matte', 0.05);
  mv.fillBox(-2, 4, -2, 2, 4, 2, iron, 'metal');
  mv.fillBox(-2, 1, -2, 2, 1, 2, iron, 'metal');
  mv.fillBox(-1, 6, -1, 1, 6, 1, foam, 'matte');
  mv.set(2, 5, 0, foam, 'matte');
  mv.fillBox(3, 4, 0, 4, 4, 0, oak, 'matte');
  mv.fillBox(4, 2, 0, 4, 3, 0, oak, 'matte');
  mv.fillBox(3, 1, 0, 4, 1, 0, oak, 'matte');
  const mug = mv.buildGroup({ voxelSize: 0.175, castShadow: true, receiveShadow: true });
  mug.position.set(rightEdge + 2.35, 0, centerZ + 0.35);
  mug.rotation.y = -0.5;
  root.add(mug);

  return { diceActors, diceHitBox, diceHighlight };
}

function buildTinyVoxelBadge(badge: CertificationBadge): THREE.Group {
  const vg = new VoxelGrid();
  const primary = new THREE.Color(badge.primaryColor).getHex();
  const accent = new THREE.Color(badge.accentColor).getHex();

  if (badge.shape === 'shield') {
    vg.fillBox(-2, 1, 0, 2, 4, 0, accent, 'metal');
    vg.fillBox(-1, 0, 0, 1, 3, 0, primary, 'matte');
    vg.set(0, -1, 0, accent, 'metal');
    vg.set(0, 2, 1, 0xfef08a, 'emissive');
  } else if (badge.shape === 'gem') {
    vg.fillBox(-1, 1, 0, 1, 3, 0, primary, 'metal');
    vg.set(0, 4, 0, accent, 'emissive');
    vg.set(0, 0, 0, accent, 'emissive');
    vg.set(-2, 2, 0, accent, 'metal');
    vg.set(2, 2, 0, accent, 'metal');
  } else if (badge.shape === 'star') {
    vg.fillBox(-1, 1, 0, 1, 3, 0, accent, 'metal');
    vg.set(0, 4, 0, accent, 'emissive');
    vg.set(0, 0, 0, accent, 'metal');
    vg.set(-2, 2, 0, accent, 'metal');
    vg.set(2, 2, 0, accent, 'metal');
    vg.set(0, 2, 1, primary, 'emissive');
  } else if (badge.shape === 'compass') {
    vg.fillBox(-2, 1, 0, 2, 3, 0, primary, 'matte');
    vg.fillBox(-1, 0, 0, 1, 4, 0, primary, 'matte');
    vg.set(0, 2, 1, accent, 'emissive');
    vg.set(0, 4, 0, accent, 'metal');
    vg.set(0, 0, 0, accent, 'metal');
    vg.set(-2, 2, 0, accent, 'metal');
    vg.set(2, 2, 0, accent, 'metal');
  } else {
    vg.fillBox(-2, 1, 0, 2, 3, 0, primary, 'matte');
    vg.fillBox(-1, 0, 0, 1, 4, 0, primary, 'matte');
    vg.fillBox(-1, 1, 1, 1, 3, 1, accent, 'metal');
  }
  return vg.buildGroup({ voxelSize: 0.088, castShadow: true, receiveShadow: false });
}

// Pure-voxel oak, iron & gold mini treasure chest containing nested 3D certification badges!
function buildVoxelTreasureChest(
  root: THREE.Group,
  certifications: CertificationBadge[],
  posX: number,
  posZ: number
): {
  chestHitBox: THREE.Mesh;
  chestHighlight: THREE.Mesh;
  chestLidPivot: THREE.Group;
  chestBadgesGroup: THREE.Group;
  chestGlowLight: THREE.PointLight;
} {
  const chestGroup = new THREE.Group();
  chestGroup.position.set(posX, 0, posZ);
  chestGroup.rotation.y = 0.52;

  const vox = 0.14;
  const oak = 0x5c361e;
  const darkOak = 0x3b2112;
  const iron = 0x26282e;
  const gold = 0xd6a642;
  const velvet = 0x7c1f1a;

  // Lower hollow oak chest body
  const baseVg = new VoxelGrid();
  baseVg.fillBox(-7, 0, -4, 7, 0, 4, darkOak, 'matte', 0.05);
  // Front & back walls
  baseVg.fillBox(-7, 1, -4, 7, 5, -4, oak, 'matte', 0.05);
  baseVg.fillBox(-7, 1, 4, 7, 5, 4, oak, 'matte', 0.05);
  // Left & right walls
  baseVg.fillBox(-7, 1, -3, -7, 5, 3, oak, 'matte', 0.05);
  baseVg.fillBox(7, 1, -3, 7, 5, 3, oak, 'matte', 0.05);
  // Iron vertical reinforcement bands & brass bottom corners
  for (const bx of [-7, -4, 4, 7]) {
    baseVg.fillBox(bx, 0, -4, bx, 5, -4, iron, 'metal');
    baseVg.fillBox(bx, 0, 4, bx, 5, 4, iron, 'metal');
  }
  baseVg.fillBox(-7, 0, -4, -6, 1, -4, gold, 'metal');
  baseVg.fillBox(6, 0, -4, 7, 1, -4, gold, 'metal');
  baseVg.fillBox(-7, 0, 4, -6, 1, 4, gold, 'metal');
  baseVg.fillBox(6, 0, 4, 7, 1, 4, gold, 'metal');
  // Ornate golden front clasp lockplate
  baseVg.fillBox(-1, 3, 5, 1, 5, 5, gold, 'metal');
  baseVg.set(0, 4, 5, iron, 'metal');
  // Crimson velvet interior tray floor
  baseVg.fillBox(-6, 1, -3, 6, 2, 3, velvet, 'matte', 0.03);

  const baseMesh = baseVg.buildGroup({ voxelSize: vox, castShadow: true, receiveShadow: true });
  chestGroup.add(baseMesh);

  // Hinged curved voxel lid pivoted strictly along the back upper rim (z = -4 * vox, y = 6 * vox)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 6 * vox, -4 * vox);

  const lidVg = new VoxelGrid();
  // Offset forward along +Z so lid closes directly on top of base walls (local z: 0..8)
  lidVg.fillBox(-7, 0, 0, 7, 1, 8, oak, 'matte', 0.05);
  lidVg.fillBox(-7, 2, 1, 7, 2, 7, oak, 'matte', 0.05);
  lidVg.fillBox(-6, 3, 2, 6, 3, 6, darkOak, 'matte', 0.05);
  for (const bx of [-7, -4, 4, 7]) {
    lidVg.fillBox(bx, 0, 0, bx, 1, 8, iron, 'metal');
    lidVg.fillBox(bx, 2, 1, bx, 2, 7, iron, 'metal');
  }
  lidVg.fillBox(-1, 0, 8, 1, 1, 9, gold, 'metal'); // front latch lip
  lidVg.fillBox(-1, 2, 3, 1, 3, 5, gold, 'metal'); // crown crest plate

  const lidMesh = lidVg.buildGroup({ voxelSize: vox, castShadow: true, receiveShadow: true });
  // voxelBuilder maps z=0..8 directly to local z=-0.5*vox..+8.5*vox, flush on top of base walls
  lidMesh.position.set(0, 0, 0);
  lidPivot.add(lidMesh);
  chestGroup.add(lidPivot);

  // Nested 3D voxel certification badges inside the chest (rise cleanly when lid opens!)
  const chestBadgesGroup = new THREE.Group();
  chestBadgesGroup.position.set(0, 0.38, 0);
  const visibleBadges = certifications.slice(0, 5);
  visibleBadges.forEach((badge, idx) => {
    const bm = buildTinyVoxelBadge(badge);
    const spread = (idx - (visibleBadges.length - 1) / 2) * 0.42;
    const arcZ = Math.abs(idx - (visibleBadges.length - 1) / 2) * 0.06;
    bm.position.set(spread, 0, arcZ);
    bm.rotation.y = (idx - (visibleBadges.length - 1) / 2) * -0.18;
    chestBadgesGroup.add(bm);
  });
  chestGroup.add(chestBadgesGroup);

  // Soft warm treasure light inside chest (0 when closed, lights up when opened!)
  const chestGlowLight = new THREE.PointLight(0xffcf6e, 0, 8, 1.4);
  chestGlowLight.position.set(0, 1.2, 0.2);
  chestGroup.add(chestGlowLight);

  // Pixel hover highlight plate underneath chest
  const chestHighlight = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.06, 1.65),
    new THREE.MeshBasicMaterial({
      color: 0xf4c95d,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  chestHighlight.position.y = 0.03;
  chestGroup.add(chestHighlight);

  const chestHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 1.85, 1.75),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  chestHitBox.position.y = 0.9;
  chestHitBox.layers.set(1);
  chestHitBox.userData = { type: 'chest' };
  chestGroup.add(chestHitBox);

  root.add(chestGroup);
  return { chestHitBox, chestHighlight, chestLidPivot: lidPivot, chestBadgesGroup, chestGlowLight };
}
