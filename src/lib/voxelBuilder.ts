import * as THREE from 'three';

export type VoxelBucket = 'matte' | 'metal' | 'emissive';

interface VoxelEntry {
  r: number;
  g: number;
  b: number;
  bucket: VoxelBucket;
}

const FACE_DEFS: Array<{
  dir: [number, number, number];
  corners: Array<[number, number, number]>;
  uvs: Array<[number, number]>;
  shade: number;
}> = [
  // +Y (top)
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 1.0,
  },
  // -Y (bottom)
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.62,
  },
  // +X (right)
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.88,
  },
  // -X (left)
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.78,
  },
  // +Z (front)
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.93,
  },
  // -Z (back)
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.74,
  },
];

// AO levels for 0, 1, 2, 3 occluding neighbors
const AO_CURVE = [1.0, 0.82, 0.67, 0.52];

function parseHexToLinear(hex: number | string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function vHash(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

// Shared micro-bevel crisp pixel face texture (each tiny voxel gets subtle grain & crisp rim)
let sharedVoxelFaceTex: THREE.CanvasTexture | null = null;
let sharedVoxelFaceMat: THREE.MeshStandardMaterial | null = null;
let sharedVoxelMetalMat: THREE.MeshStandardMaterial | null = null;
let sharedVoxelEmissiveMat: THREE.MeshBasicMaterial | null = null;

export function getSharedVoxelFaceTexture(): THREE.CanvasTexture {
  if (sharedVoxelFaceTex) return sharedVoxelFaceTex;
  const size = 8;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const border = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      const n = (vHash(x, y, 5) - 0.5) * 14;
      const base = border ? 228 : 250;
      const v = THREE.MathUtils.clamp(Math.round(base + n), 205, 255);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedVoxelFaceTex = tex;
  return tex;
}

export function getVoxelMaterials(): {
  matte: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  emissive: THREE.MeshBasicMaterial;
} {
  const faceTex = getSharedVoxelFaceTexture();
  if (!sharedVoxelFaceMat) {
    sharedVoxelFaceMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: faceTex,
      roughness: 0.86,
      metalness: 0.05,
    });
  }
  if (!sharedVoxelMetalMat) {
    sharedVoxelMetalMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: faceTex,
      roughness: 0.34,
      metalness: 0.82,
    });
  }
  if (!sharedVoxelEmissiveMat) {
    sharedVoxelEmissiveMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
    });
  }
  return {
    matte: sharedVoxelFaceMat,
    metal: sharedVoxelMetalMat,
    emissive: sharedVoxelEmissiveMat,
  };
}

export interface VoxelBuildOptions {
  voxelSize: number;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  colorJitter?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  useSharedMaterials?: boolean;
}

export class VoxelGrid {
  private map = new Map<string, VoxelEntry>();
  private coords: Array<{ x: number; y: number; z: number; entry: VoxelEntry }> = [];

  private key(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  has(x: number, y: number, z: number): boolean {
    return this.map.has(this.key(x, y, z));
  }

  private isOpaque(x: number, y: number, z: number): boolean {
    const e = this.map.get(this.key(x, y, z));
    return e !== undefined && e.bucket !== 'emissive';
  }

  set(
    x: number,
    y: number,
    z: number,
    hex: number | string,
    bucket: VoxelBucket = 'matte',
    jitter = 0
  ): this {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    let [r, g, b] = parseHexToLinear(hex);
    if (jitter > 0) {
      const j = (vHash(ix, iy, iz) - 0.5) * jitter;
      r = THREE.MathUtils.clamp(r + j, 0.01, 1);
      g = THREE.MathUtils.clamp(g + j, 0.01, 1);
      b = THREE.MathUtils.clamp(b + j, 0.01, 1);
    }
    const k = this.key(ix, iy, iz);
    const entry: VoxelEntry = { r, g, b, bucket };
    if (this.map.has(k)) {
      const idx = this.coords.findIndex((c) => c.x === ix && c.y === iy && c.z === iz);
      if (idx !== -1) this.coords[idx].entry = entry;
    } else {
      this.coords.push({ x: ix, y: iy, z: iz, entry });
    }
    this.map.set(k, entry);
    return this;
  }

  del(x: number, y: number, z: number): this {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    const k = this.key(ix, iy, iz);
    if (this.map.delete(k)) {
      const idx = this.coords.findIndex((c) => c.x === ix && c.y === iy && c.z === iz);
      if (idx !== -1) this.coords.splice(idx, 1);
    }
    return this;
  }

  setSymX(
    x: number,
    y: number,
    z: number,
    hex: number | string,
    bucket: VoxelBucket = 'matte',
    jitter = 0
  ): this {
    this.set(x, y, z, hex, bucket, jitter);
    if (Math.round(x) !== 0) {
      this.set(-x, y, z, hex, bucket, jitter);
    }
    return this;
  }

  fillBox(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    hex: number | string,
    bucket: VoxelBucket = 'matte',
    jitter = 0
  ): this {
    const minX = Math.min(Math.round(x0), Math.round(x1));
    const maxX = Math.max(Math.round(x0), Math.round(x1));
    const minY = Math.min(Math.round(y0), Math.round(y1));
    const maxY = Math.max(Math.round(y0), Math.round(y1));
    const minZ = Math.min(Math.round(z0), Math.round(z1));
    const maxZ = Math.max(Math.round(z0), Math.round(z1));
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          this.set(x, y, z, hex, bucket, jitter);
        }
      }
    }
    return this;
  }

  fillBoxSymX(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    hex: number | string,
    bucket: VoxelBucket = 'matte',
    jitter = 0
  ): this {
    this.fillBox(x0, y0, z0, x1, y1, z1, hex, bucket, jitter);
    this.fillBox(-x0, y0, z0, -x1, y1, z1, hex, bucket, jitter);
    return this;
  }

  fillEllipsoid(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    hex: number | string,
    bucket: VoxelBucket = 'matte',
    jitter = 0
  ): this {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
          const dx = (x - cx) / rx;
          const dy = (y - cy) / ry;
          const dz = (z - cz) / rz;
          if (dx * dx + dy * dy + dz * dz <= 1.0) {
            this.set(x, y, z, hex, bucket, jitter);
          }
        }
      }
    }
    return this;
  }

  fillLine(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    hex: number | string,
    bucket: VoxelBucket = 'matte',
    jitter = 0
  ): this {
    const steps = Math.max(
      Math.abs(Math.round(x1 - x0)),
      Math.abs(Math.round(y1 - y0)),
      Math.abs(Math.round(z1 - z0)),
      1
    );
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.set(
        x0 + (x1 - x0) * t,
        y0 + (y1 - y0) * t,
        z0 + (z1 - z0) * t,
        hex,
        bucket,
        jitter
      );
    }
    return this;
  }

  buildGroup(opts: VoxelBuildOptions): THREE.Group {
    const {
      voxelSize: s,
      offsetX = 0,
      offsetY = 0,
      offsetZ = 0,
      castShadow = true,
      receiveShadow = true,
      useSharedMaterials = true,
    } = opts;

    const buckets: Record<
      VoxelBucket,
      { pos: number[]; norm: number[]; col: number[]; uv: number[]; idx: number[] }
    > = {
      matte: { pos: [], norm: [], col: [], uv: [], idx: [] },
      metal: { pos: [], norm: [], col: [], uv: [], idx: [] },
      emissive: { pos: [], norm: [], col: [], uv: [], idx: [] },
    };

    const vertexAO = (
      x: number,
      y: number,
      z: number,
      dir: [number, number, number],
      corner: [number, number, number]
    ): number => {
      const [dx, dy, dz] = dir;
      const sx = corner[0] === 1 ? 1 : -1;
      const sy = corner[1] === 1 ? 1 : -1;
      const sz = corner[2] === 1 ? 1 : -1;
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      let side1 = 0;
      let side2 = 0;
      let diag = 0;
      if (dx !== 0) {
        side1 = this.isOpaque(nx, ny + sy, nz) ? 1 : 0;
        side2 = this.isOpaque(nx, ny, nz + sz) ? 1 : 0;
        diag = this.isOpaque(nx, ny + sy, nz + sz) ? 1 : 0;
      } else if (dy !== 0) {
        side1 = this.isOpaque(nx + sx, ny, nz) ? 1 : 0;
        side2 = this.isOpaque(nx, ny, nz + sz) ? 1 : 0;
        diag = this.isOpaque(nx + sx, ny, nz + sz) ? 1 : 0;
      } else {
        side1 = this.isOpaque(nx + sx, ny, nz) ? 1 : 0;
        side2 = this.isOpaque(nx, ny + sy, nz) ? 1 : 0;
        diag = this.isOpaque(nx + sx, ny + sy, nz) ? 1 : 0;
      }
      const occ = side1 && side2 ? 3 : side1 + side2 + diag;
      return AO_CURVE[occ];
    };

    for (let ci = 0; ci < this.coords.length; ci++) {
      const { x, y, z, entry } = this.coords[ci];
      const out = buckets[entry.bucket];

      for (let fi = 0; fi < FACE_DEFS.length; fi++) {
        const f = FACE_DEFS[fi];
        const nx = x + f.dir[0];
        const ny = y + f.dir[1];
        const nz = z + f.dir[2];

        const neighbor = this.map.get(this.key(nx, ny, nz));
        if (neighbor) {
          // Cull interior faces; keep emissive visible only when facing air or opaque? Only cull if neighbor same or opaque
          if (entry.bucket !== 'emissive' && neighbor.bucket !== 'emissive') continue;
          if (entry.bucket === 'emissive' && neighbor.bucket === 'emissive') continue;
        }

        const baseIdx = out.pos.length / 3;
        const aoVals: number[] = [];

        for (let k = 0; k < 4; k++) {
          const c = f.corners[k];
          out.pos.push((x + c[0] - 0.5) * s + offsetX, (y + c[1]) * s + offsetY, (z + c[2] - 0.5) * s + offsetZ);
          out.norm.push(f.dir[0], f.dir[1], f.dir[2]);
          out.uv.push(f.uvs[k][0], f.uvs[k][1]);

          if (entry.bucket === 'emissive') {
            aoVals.push(1);
            out.col.push(entry.r, entry.g, entry.b);
          } else {
            const ao = vertexAO(x, y, z, f.dir, c);
            aoVals.push(ao);
            const mul = ao * f.shade;
            out.col.push(entry.r * mul, entry.g * mul, entry.b * mul);
          }
        }

        // Flip diagonal if needed to prevent AO artifacts
        if (aoVals[0] + aoVals[2] > aoVals[1] + aoVals[3]) {
          out.idx.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
        } else {
          out.idx.push(baseIdx + 1, baseIdx + 2, baseIdx + 3, baseIdx + 1, baseIdx + 3, baseIdx);
        }
      }
    }

    const group = new THREE.Group();
    const shared = getVoxelMaterials();
    const faceTex = getSharedVoxelFaceTexture();

    (['matte', 'metal', 'emissive'] as VoxelBucket[]).forEach((bucketName) => {
      const b = buckets[bucketName];
      if (b.idx.length === 0) return;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      geo.computeBoundingSphere();

      let mat: THREE.Material;
      if (useSharedMaterials) {
        mat = shared[bucketName];
      } else if (bucketName === 'matte') {
        mat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          map: faceTex,
          roughness: 0.86,
          metalness: 0.05,
        });
      } else if (bucketName === 'metal') {
        mat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          map: faceTex,
          roughness: 0.34,
          metalness: 0.82,
        });
      } else {
        mat = new THREE.MeshBasicMaterial({ vertexColors: true });
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.sharedMaterial = useSharedMaterials;
      mesh.castShadow = bucketName !== 'emissive' && castShadow;
      mesh.receiveShadow = bucketName !== 'emissive' && receiveShadow;
      group.add(mesh);
    });

    return group;
  }
}

export interface VoxelHeightSample {
  steps: number;
  r: number;
  g: number;
  b: number;
  emissive?: boolean;
}

// High-resolution face-culled stepped voxel terrain relief builder (no smooth slopes, no hexagons!)
export function buildVoxelHeightfield(
  cols: number,
  rows: number,
  worldW: number,
  worldD: number,
  baseY: number,
  stepH: number,
  sampler: (nx: number, nz: number, gx: number, gz: number) => VoxelHeightSample
): THREE.Group {
  const cellW = worldW / cols;
  const cellD = worldD / rows;

  const grid: VoxelHeightSample[][] = [];
  for (let gz = 0; gz < rows; gz++) {
    const nz = (gz + 0.5) / rows - 0.5;
    const row: VoxelHeightSample[] = [];
    for (let gx = 0; gx < cols; gx++) {
      const nx = (gx + 0.5) / cols - 0.5;
      row.push(sampler(nx, nz, gx, gz));
    }
    grid.push(row);
  }

  const matte = { pos: [] as number[], norm: [] as number[], col: [] as number[], uv: [] as number[], idx: [] as number[] };
  const glow = { pos: [] as number[], norm: [] as number[], col: [] as number[], uv: [] as number[], idx: [] as number[] };

  const pushQuad = (
    target: typeof matte,
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    normal: [number, number, number],
    r: number,
    g: number,
    b: number
  ) => {
    const base = target.pos.length / 3;
    target.pos.push(...p0, ...p1, ...p2, ...p3);
    target.norm.push(...normal, ...normal, ...normal, ...normal);
    target.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    target.col.push(r, g, b, r, g, b, r, g, b, r, g, b);
    target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let gz = 0; gz < rows; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      const cell = grid[gz][gx];
      const x0 = -worldW / 2 + gx * cellW;
      const x1 = x0 + cellW;
      const z0 = -worldD / 2 + gz * cellD;
      const z1 = z0 + cellD;
      const yTop = baseY + cell.steps * stepH;

      const target = cell.emissive ? glow : matte;
      const shadeTop = cell.emissive ? 1.0 : 1.0;

      // Top face (with subtle AO from higher orthogonal neighbors)
      let aoTop = 1.0;
      if (!cell.emissive) {
        let higher = 0;
        if (gx > 0 && grid[gz][gx - 1].steps > cell.steps) higher++;
        if (gx < cols - 1 && grid[gz][gx + 1].steps > cell.steps) higher++;
        if (gz > 0 && grid[gz - 1][gx].steps > cell.steps) higher++;
        if (gz < rows - 1 && grid[gz + 1][gx].steps > cell.steps) higher++;
        aoTop = 1 - higher * 0.085;
      }

      pushQuad(
        target,
        [x0, yTop, z1],
        [x1, yTop, z1],
        [x1, yTop, z0],
        [x0, yTop, z0],
        [0, 1, 0],
        cell.r * shadeTop * aoTop,
        cell.g * shadeTop * aoTop,
        cell.b * shadeTop * aoTop
      );

      // Vertical cliff sides wherever neighbor is lower
      const sLeft = gx > 0 ? grid[gz][gx - 1].steps : 0;
      const sRight = gx < cols - 1 ? grid[gz][gx + 1].steps : 0;
      const sBack = gz > 0 ? grid[gz - 1][gx].steps : 0;
      const sFront = gz < rows - 1 ? grid[gz + 1][gx].steps : 0;

      // Slightly darker rock/soil cliff tint
      const cr = cell.emissive ? cell.r * 0.85 : cell.r * 0.68;
      const cg = cell.emissive ? cell.g * 0.85 : cell.g * 0.66;
      const cb = cell.emissive ? cell.b * 0.85 : cell.b * 0.62;

      if (sFront < cell.steps) {
        const yBot = baseY + sFront * stepH;
        pushQuad(target, [x0, yBot, z1], [x1, yBot, z1], [x1, yTop, z1], [x0, yTop, z1], [0, 0, 1], cr * 0.96, cg * 0.96, cb * 0.96);
      }
      if (sBack < cell.steps) {
        const yBot = baseY + sBack * stepH;
        pushQuad(target, [x1, yBot, z0], [x0, yBot, z0], [x0, yTop, z0], [x1, yTop, z0], [0, 0, -1], cr * 0.78, cg * 0.78, cb * 0.78);
      }
      if (sRight < cell.steps) {
        const yBot = baseY + sRight * stepH;
        pushQuad(target, [x1, yBot, z1], [x1, yBot, z0], [x1, yTop, z0], [x1, yTop, z1], [1, 0, 0], cr * 0.88, cg * 0.88, cb * 0.88);
      }
      if (sLeft < cell.steps) {
        const yBot = baseY + sLeft * stepH;
        pushQuad(target, [x0, yBot, z0], [x0, yBot, z1], [x0, yTop, z1], [x0, yTop, z0], [-1, 0, 0], cr * 0.82, cg * 0.82, cb * 0.82);
      }
    }
  }

  const group = new THREE.Group();
  const faceTex = getSharedVoxelFaceTexture();

  if (matte.idx.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(matte.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(matte.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(matte.col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(matte.uv, 2));
    geo.setIndex(matte.idx);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: faceTex,
      roughness: 0.9,
      metalness: 0.08,
    });
    const m = new THREE.Mesh(geo, mat);
    m.userData.sharedMap = true;
    m.receiveShadow = true;
    m.castShadow = true;
    group.add(m);
  }

  if (glow.idx.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(glow.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(glow.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(glow.col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(glow.uv, 2));
    geo.setIndex(glow.idx);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = false;
    m.castShadow = false;
    group.add(m);
  }

  return group;
}
