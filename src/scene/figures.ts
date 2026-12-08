// Tiny, saturated, instanced figures: two draw calls for every person in the
// scene (bodies and heads). Colour-coded by role.

import * as THREE from 'three';

export const SCRUBS = {
  nurse: 0x3f7fe0,
  tech: 0x2bb3a3,
  doctor: 0x7a5cd6,
  porter: 0xe0913f,
  patientGown: 0xa9c6e8,
  visitor: 0xd65a6e,
};

const SKIN = [0xe8b896, 0xc68b62, 0x8d5a3b, 0xf0c9a8, 0xa86b48];

export interface Figure {
  role: keyof typeof SCRUBS;
  pos: THREE.Vector3;
  facing: number;
  lying?: boolean;
  /** Corridor walker: moves along x between bounds. */
  walk?: { speed: number; minX: number; maxX: number };
  skin: number;
  breath: number;
  breathRate: number;
  bob: number;
}

export class Figures {
  readonly group = new THREE.Group();
  readonly list: Figure[] = [];
  private bodies: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();
  private tint = new THREE.Color();
  patientDistress = 0;

  constructor(max = 16) {
    const body = new THREE.CapsuleGeometry(0.17, 0.5, 4, 10);
    body.translate(0, 0.42, 0);
    const head = new THREE.SphereGeometry(0.15, 12, 10);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    const headMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    this.bodies = new THREE.InstancedMesh(body, bodyMat, max);
    this.heads = new THREE.InstancedMesh(head, headMat, max);
    for (const im of [this.bodies, this.heads]) {
      im.castShadow = true;
      im.receiveShadow = true;
      im.count = 0;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(im);
    }
  }

  add(f: Omit<Figure, 'skin' | 'breath' | 'breathRate' | 'bob'> & { skin?: number }): Figure {
    const fig: Figure = { skin: SKIN[this.list.length % SKIN.length], breath: Math.random() * 6, breathRate: 0.25, bob: Math.random() * 6, ...f };
    const i = this.list.length;
    this.list.push(fig);
    this.bodies.count = this.heads.count = this.list.length;
    this.bodies.setColorAt(i, new THREE.Color(SCRUBS[fig.role]));
    this.heads.setColorAt(i, new THREE.Color(fig.skin));
    return fig;
  }

  update(dt: number): void {
    this.list.forEach((f, i) => {
      if (f.walk) {
        f.pos.x += f.walk.speed * dt;
        if (f.pos.x > f.walk.maxX) f.pos.x = f.walk.minX;
        if (f.pos.x < f.walk.minX) f.pos.x = f.walk.maxX;
        f.facing = f.walk.speed > 0 ? Math.PI / 2 : -Math.PI / 2;
        f.bob += dt * 9;
      }
      f.breath += dt * Math.PI * 2 * f.breathRate;
      const breathe = 1 + Math.sin(f.breath) * (f.lying ? 0.05 + this.patientDistress * 0.05 : 0.015);
      const bobY = f.walk ? Math.abs(Math.sin(f.bob)) * 0.05 : 0;
      if (f.lying) {
        // Lying on the bed: body along +z, head toward the wall (-z).
        this.q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
        this.s.set(1.05, 1.15, breathe);
        this.p.copy(f.pos);
        this.m.compose(this.p, this.q, this.s);
        this.bodies.setMatrixAt(i, this.m);
        this.p.set(f.pos.x, f.pos.y + 0.1, f.pos.z - 1.02);
        this.q.identity();
        this.s.setScalar(1.05);
        this.m.compose(this.p, this.q, this.s);
        this.heads.setMatrixAt(i, this.m);
        // Pale, grey-blue tint as the patient deteriorates.
        this.tint.setHex(f.skin).lerp(new THREE.Color(0x9aa6b8), this.patientDistress * 0.6);
        this.heads.setColorAt(i, this.tint);
      } else {
        this.q.setFromEuler(new THREE.Euler(0, f.facing, Math.sin(f.bob) * 0.06));
        this.s.set(1, breathe, 1);
        this.p.set(f.pos.x, f.pos.y + bobY, f.pos.z);
        this.m.compose(this.p, this.q, this.s);
        this.bodies.setMatrixAt(i, this.m);
        this.p.set(f.pos.x, f.pos.y + 1.02 + bobY, f.pos.z);
        this.q.identity();
        this.s.setScalar(1);
        this.m.compose(this.p, this.q, this.s);
        this.heads.setMatrixAt(i, this.m);
      }
    });
    this.bodies.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
    if (this.heads.instanceColor) this.heads.instanceColor.needsUpdate = true;
  }
}
