// Small helpers for building the toy-like diorama: bevelled boxes, flat
// materials, and a static batcher that merges geometry per material so the
// whole room costs a handful of draw calls.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PALETTE = {
  floor: 0x5d6878,
  floorEdge: 0x2b3240,
  wall: 0x7d8796,
  wallTrim: 0x5a6474,
  corridorFloor: 0x4d5868,
  metal: 0x9aa3b0,
  darkMetal: 0x3d4552,
  mattress: 0xc9d1dc,
  sheet: 0xa8b8cc,
  curtain: 0x5f7f9a,
  wood: 0x8a7a68,
  plastic: 0xb7bfca,
  screenOff: 0x1a2028,
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();

/** Shared flat material. Little texture: shape and light do the work. */
export function mat(color: number, opts: { rough?: number; metal?: number; emissive?: number; emissiveIntensity?: number } = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${opts.rough ?? 0.85}|${opts.metal ?? 0}|${opts.emissive ?? 0}|${opts.emissiveIntensity ?? 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.85,
      metalness: opts.metal ?? 0,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
    });
    matCache.set(key, m);
  }
  return m;
}

export function rbox(w: number, h: number, d: number, r = 0.04): THREE.BufferGeometry {
  const radius = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  return new RoundedBoxGeometry(w, h, d, 2, Math.max(radius, 0.005));
}

/** Collects static geometry by material and merges it into one mesh per material. */
export class Batcher {
  private groups = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geo: THREE.BufferGeometry, material: THREE.Material, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale),
    );
    g.applyMatrix4(m);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal'].includes(name)) g.deleteAttribute(name);
    const list = this.groups.get(material) ?? [];
    list.push(g);
    this.groups.set(material, list);
  }

  box(w: number, h: number, d: number, material: THREE.Material, pos: [number, number, number], r = 0.04, rot?: [number, number, number]): void {
    this.add(rbox(w, h, d, r), material, pos, rot);
  }

  build(opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    for (const [material, geos] of this.groups) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = opts.castShadow ?? true;
      mesh.receiveShadow = opts.receiveShadow ?? true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    this.groups.clear();
    return group;
  }
}

/** Radial gradient texture for fake light pools and blob shadows. */
export function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let poolTex: THREE.Texture | null = null;

/** An additive glow on the floor standing in for a real light (emissives, not extra lights). */
export function lightPool(color: number, radius: number, opacity: number, pos: [number, number, number]): THREE.Mesh {
  poolTex ??= radialTexture();
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ color, map: poolTex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(...pos);
  m.renderOrder = 2;
  return m;
}
