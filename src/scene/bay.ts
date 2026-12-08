// The ED bay diorama: one cutaway bay on a plinth with a strip of corridor
// behind it. Grey-box pass: honest shapes, one shadow-casting key light, and
// emissive screens and lamps standing in for every other light.

import * as THREE from 'three';
import { Batcher, PALETTE, lightPool, mat, radialTexture } from './kit.ts';
import { ComputerScreen, MonitorScreen } from './screens.ts';
import { Figures } from './figures.ts';
import type { BayObject } from '../game/types.ts';

export type Pickable = BayObject | 'sheet' | 'monitor';

export interface Bay {
  root: THREE.Group;
  key: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  monitor: MonitorScreen;
  computer: ComputerScreen;
  figures: Figures;
  pickables: { mesh: THREE.Mesh; id: Pickable; focus: THREE.Vector3; label: string }[];
  hoverRing: THREE.Mesh;
  beacon: THREE.MeshStandardMaterial;
  examLamp: THREE.MeshStandardMaterial;
  blobShadows: THREE.Group;
  pools: THREE.Group;
  patient: ReturnType<Figures['add']>;
  update(dt: number, now: number): void;
}

export function buildBay(): Bay {
  const root = new THREE.Group();
  const b = new Batcher();

  const floor = mat(PALETTE.floor, { rough: 0.95 });
  const plinth = mat(PALETTE.floorEdge, { rough: 1 });
  const wall = mat(PALETTE.wall, { rough: 0.95 });
  const trim = mat(PALETTE.wallTrim);
  const metal = mat(PALETTE.metal, { rough: 0.5, metal: 0.3 });
  const dark = mat(PALETTE.darkMetal, { rough: 0.6, metal: 0.2 });
  const mattress = mat(PALETTE.mattress);
  const blanket = mat(PALETTE.sheet);
  const curtain = mat(PALETTE.curtain);
  const plastic = mat(PALETTE.plastic, { rough: 0.6 });
  const wood = mat(PALETTE.wood);
  const corrFloor = mat(PALETTE.corridorFloor, { rough: 0.9 });

  // ── Plinth, floors and walls ─────────────────────────────────────────
  b.box(6.6, 0.4, 7.2, plinth, [0, -0.21, -1.0], 0.08);
  b.box(6.2, 0.06, 5.0, floor, [0, -0.02, 0], 0.02);
  b.box(6.2, 0.06, 1.8, corrFloor, [0, -0.02, -3.5], 0.02);
  // Left wall, full height.
  b.box(0.18, 2.4, 5.0, wall, [-3.1, 1.2, 0], 0.03);
  b.box(0.2, 0.12, 5.0, trim, [-3.0, 0.06, 0], 0.02);
  // Back partition: low wall with glass above, so the corridor reads through.
  b.box(6.2, 1.0, 0.16, wall, [0, 0.5, -2.5], 0.03);
  b.box(6.2, 0.08, 0.22, trim, [0, 1.02, -2.5], 0.02);
  for (const x of [-3.05, -1.0, 1.0, 3.05]) b.box(0.1, 1.4, 0.12, trim, [x, 1.7, -2.5], 0.02);
  b.box(6.2, 0.08, 0.12, trim, [0, 2.38, -2.5], 0.02);
  // Corridor far wall with doors.
  b.box(6.2, 2.4, 0.16, wall, [0, 1.2, -4.42], 0.03);
  for (const x of [-2.2, 0.6, 2.4]) b.box(0.9, 2.0, 0.06, trim, [x, 1.0, -4.32], 0.02);

  // ── Bed ──────────────────────────────────────────────────────────────
  const bedX = 0.1;
  const bedZ = -0.6;
  b.box(1.0, 0.12, 2.1, dark, [bedX, 0.5, bedZ], 0.03);
  b.box(0.9, 0.18, 2.0, mattress, [bedX, 0.64, bedZ], 0.07);
  b.box(0.95, 0.06, 1.2, blanket, [bedX, 0.75, bedZ + 0.4], 0.03);
  b.box(0.6, 0.12, 0.35, mattress, [bedX, 0.79, bedZ - 0.78], 0.06);
  for (const [dx, dz] of [[-0.42, -0.95], [0.42, -0.95], [-0.42, 0.95], [0.42, 0.95]]) {
    b.box(0.05, 0.45, 0.05, metal, [bedX + dx, 0.22, bedZ + dz], 0.02);
  }
  b.box(1.0, 0.5, 0.06, plastic, [bedX, 0.85, bedZ - 1.05], 0.03); // headboard
  b.box(1.0, 0.32, 0.06, plastic, [bedX, 0.72, bedZ + 1.05], 0.03); // footboard
  b.box(0.06, 0.2, 1.0, metal, [bedX + 0.5, 0.82, bedZ - 0.2], 0.02); // side rail

  // ── Monitor on a pole (head of bed, left) ───────────────────────────
  const monPos = new THREE.Vector3(-0.85, 1.55, -1.75);
  b.box(0.06, 1.5, 0.06, metal, [monPos.x, 0.75, monPos.z], 0.02);
  b.box(0.4, 0.05, 0.4, dark, [monPos.x, 0.03, monPos.z], 0.02);
  b.box(0.62, 0.44, 0.12, dark, [monPos.x, monPos.y, monPos.z], 0.04);
  const monitor = new MonitorScreen();
  const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.34), new THREE.MeshBasicMaterial({ map: monitor.texture, toneMapped: false }));
  monScreen.position.set(monPos.x, monPos.y, monPos.z + 0.065);
  root.add(monScreen);

  // ── Wall computer (left wall) ───────────────────────────────────────
  const pcPos = new THREE.Vector3(-2.85, 1.25, 0.9);
  b.box(0.5, 0.06, 0.9, wood, [-2.75, 0.95, 0.9], 0.02);
  b.box(0.08, 0.95, 0.08, metal, [-2.75, 0.47, 0.6], 0.02);
  b.box(0.08, 0.36, 0.6, dark, [pcPos.x, pcPos.y, pcPos.z], 0.03);
  b.box(0.3, 0.03, 0.5, dark, [-2.7, 0.99, 0.9], 0.01);
  const computer = new ComputerScreen();
  const pcScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.31), new THREE.MeshBasicMaterial({ map: computer.texture, toneMapped: false }));
  pcScreen.position.set(pcPos.x + 0.045, pcPos.y, pcPos.z);
  pcScreen.rotation.y = Math.PI / 2;
  root.add(pcScreen);

  // ── ECG cart (right of bed head) ────────────────────────────────────
  const ecgPos = new THREE.Vector3(1.35, 0.55, -1.6);
  b.box(0.5, 0.8, 0.4, plastic, [ecgPos.x, 0.5, ecgPos.z], 0.05);
  b.box(0.42, 0.3, 0.06, dark, [ecgPos.x, 1.05, ecgPos.z - 0.1], 0.03, [-0.3, 0, 0]);
  for (const [dx, dz] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) b.box(0.07, 0.07, 0.07, dark, [ecgPos.x + dx, 0.05, ecgPos.z + dz], 0.03);
  const ecgScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), new THREE.MeshBasicMaterial({ color: 0x5ce0b0, toneMapped: false }));
  ecgScreen.position.set(ecgPos.x, 1.06, ecgPos.z - 0.06);
  ecgScreen.rotation.x = -0.3;
  root.add(ecgScreen);

  // ── Ultrasound (right side, mid) ────────────────────────────────────
  const usPos = new THREE.Vector3(1.45, 1.0, 0.35);
  b.box(0.5, 0.12, 0.55, dark, [usPos.x, 0.08, usPos.z], 0.04);
  b.box(0.12, 0.8, 0.12, metal, [usPos.x, 0.5, usPos.z], 0.03);
  b.box(0.56, 0.12, 0.42, plastic, [usPos.x, 0.95, usPos.z], 0.04);
  b.box(0.5, 0.36, 0.06, dark, [usPos.x, 1.28, usPos.z - 0.16], 0.03, [-0.15, 0, 0]);
  const usScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), new THREE.MeshBasicMaterial({ color: 0x9ab8d8, toneMapped: false }));
  usScreen.position.set(usPos.x, 1.29, usPos.z - 0.125);
  usScreen.rotation.x = -0.15;
  root.add(usScreen);

  // ── Over-bed table with stethoscope and the triage sheet ────────────
  const tablePos = new THREE.Vector3(0.95, 0.9, 0.75);
  b.box(0.7, 0.05, 0.4, wood, [tablePos.x, 0.88, tablePos.z], 0.02);
  b.box(0.05, 0.86, 0.05, metal, [tablePos.x + 0.3, 0.43, tablePos.z], 0.02);
  b.box(0.5, 0.04, 0.4, dark, [tablePos.x + 0.15, 0.02, tablePos.z], 0.02);
  const steth = new THREE.TorusGeometry(0.1, 0.018, 6, 18);
  b.add(steth, mat(0x2a3a4a, { rough: 0.4 }), [tablePos.x - 0.12, 0.92, tablePos.z], [Math.PI / 2, 0, 0]);
  b.box(0.08, 0.04, 0.08, metal, [tablePos.x - 0.12, 0.93, tablePos.z + 0.14], 0.02);
  // Clipboard at the foot of the bed.
  const sheetPos = new THREE.Vector3(bedX, 0.92, bedZ + 1.12);
  b.box(0.3, 0.4, 0.03, wood, [sheetPos.x, sheetPos.y, sheetPos.z], 0.01, [-0.2, 0, 0]);
  b.box(0.26, 0.32, 0.01, mat(0xf2efe6, { rough: 1 }), [sheetPos.x, sheetPos.y - 0.02, sheetPos.z + 0.02], 0.004, [-0.2, 0, 0]);

  // ── Exam lamp (warm), O2 panel, sink, chair, curtain ────────────────
  const lampHead = new THREE.Vector3(-1.05, 1.75, 0.35);
  b.box(0.06, 1.7, 0.06, metal, [-1.25, 0.85, 0.2], 0.02);
  b.box(0.45, 0.04, 0.45, dark, [-1.25, 0.03, 0.2], 0.02);
  b.box(0.45, 0.05, 0.05, metal, [-1.12, 1.72, 0.28], 0.02, [0, -0.6, -0.4]);
  const examLamp = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc27a, emissiveIntensity: 2.2 });
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.1, 16), examLamp);
  lamp.position.copy(lampHead);
  lamp.rotation.z = 0.5;
  root.add(lamp);
  b.box(0.9, 0.3, 0.06, plastic, [-1.6, 1.35, -2.4], 0.03); // O2 / suction panel
  b.box(0.08, 0.14, 0.08, mat(0x3cb371), [-1.85, 1.2, -2.35], 0.02);
  b.box(0.6, 0.85, 0.5, plastic, [-2.75, 0.43, -1.9], 0.04); // sink cabinet
  b.box(0.45, 0.08, 0.38, metal, [-2.75, 0.89, -1.9], 0.03);
  b.box(0.48, 0.08, 0.48, wood, [-2.1, 0.45, 1.6], 0.03); // chair
  b.box(0.48, 0.5, 0.08, wood, [-2.1, 0.75, 1.38], 0.03);
  for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) b.box(0.04, 0.42, 0.04, metal, [-2.1 + dx, 0.21, 1.6 + dz], 0.01);
  b.box(0.04, 0.04, 4.6, metal, [2.95, 2.3, -0.1], 0.02); // curtain rail (curtain pulled back)
  for (let i = 0; i < 6; i++) {
    const z = -2.25 + i * 0.22;
    b.box(0.05, 2.0, 0.2, curtain, [2.95 + (i % 2) * 0.06, 1.25, z], 0.02);
  }

  // ── Nurse station in the corridor ───────────────────────────────────
  b.box(1.8, 0.9, 0.5, wood, [-1.2, 0.45, -3.85], 0.05);
  b.box(1.9, 0.06, 0.6, plastic, [-1.2, 0.92, -3.85], 0.03);
  b.box(0.36, 0.26, 0.05, dark, [-0.7, 1.12, -3.85], 0.02);

  const statics = b.build();
  root.add(statics);

  // Corridor light panels and the nurse-station lamp: emissive, no real lights.
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffe2b0, emissiveIntensity: 1.1 });
  for (const x of [-2.2, 0, 2.2]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.3), panelMat);
    p.position.set(x, 2.3, -4.2);
    root.add(p);
  }
  const deskLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb86b, emissiveIntensity: 2.5 }));
  deskLamp.position.set(-1.8, 1.12, -3.85);
  root.add(deskLamp);
  const stationScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), new THREE.MeshBasicMaterial({ color: 0x8fc4ff, toneMapped: false }));
  stationScreen.position.set(-0.7, 1.12, -3.82);
  root.add(stationScreen);

  // Crash beacon above the bed head (dark until the arrest).
  const beacon = new THREE.MeshStandardMaterial({ color: 0x5a1a20, emissive: 0xff2a3a, emissiveIntensity: 0 });
  const beaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), beacon);
  beaconMesh.position.set(0.1, 2.0, -2.42);
  beaconMesh.rotation.x = Math.PI / 2;
  root.add(beaconMesh);

  // ── Light pools (fake bounce light from emissives) ──────────────────
  const pools = new THREE.Group();
  pools.add(lightPool(0xffb86b, 1.4, 0.35, [-0.9, 0.02, 0.5]));
  pools.add(lightPool(0x43f08a, 0.6, 0.18, [-0.85, 0.02, -1.5]));
  pools.add(lightPool(0xffcf8a, 0.8, 0.22, [-2.5, 0.02, 0.9]));
  for (const x of [-2.2, 0, 2.2]) pools.add(lightPool(0xffe2b0, 0.9, 0.3, [x, 0.02, -3.6]));
  pools.add(lightPool(0xffb86b, 0.7, 0.25, [-1.8, 0.96, -3.85]));
  root.add(pools);

  // Blob shadows for the low tier (real shadows off).
  const blobShadows = new THREE.Group();
  const blobTex = radialTexture('rgba(10,14,24,0.55)', 'rgba(10,14,24,0)');
  const blob = (w: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.015, z);
    blobShadows.add(m);
  };
  blob(1.6, 2.8, bedX, bedZ);
  blob(0.8, 0.8, monPos.x, monPos.z);
  blob(0.9, 0.8, ecgPos.x, ecgPos.z);
  blob(0.9, 0.9, usPos.x, usPos.z);
  blob(1.0, 0.7, tablePos.x, tablePos.z);
  blobShadows.visible = false;
  root.add(blobShadows);

  // ── Figures ──────────────────────────────────────────────────────────
  const figures = new Figures();
  const patient = figures.add({ role: 'patientGown', pos: new THREE.Vector3(bedX, 0.92, bedZ + 0.55), facing: 0, lying: true });
  figures.add({ role: 'nurse', pos: new THREE.Vector3(-0.6, 0, -0.2), facing: Math.PI / 2 });
  figures.add({ role: 'tech', pos: new THREE.Vector3(1.95, 0, -1.2), facing: -Math.PI / 2 });
  figures.add({ role: 'doctor', pos: new THREE.Vector3(-1.4, 0, -3.5), facing: 0 });
  figures.add({ role: 'porter', pos: new THREE.Vector3(-2.5, 0, -3.1), facing: 0, walk: { speed: 0.5, minX: -3.0, maxX: 3.0 } });
  figures.add({ role: 'nurse', pos: new THREE.Vector3(1.5, 0, -3.3), facing: 0, walk: { speed: -0.38, minX: -3.0, maxX: 3.0 } });
  figures.add({ role: 'visitor', pos: new THREE.Vector3(0.2, 0, -3.0), facing: 0, walk: { speed: 0.28, minX: -3.0, maxX: 3.0 } });
  root.add(figures.group);

  // ── Lights: one low key light with soft shadows, cool fill ──────────
  const hemi = new THREE.HemisphereLight(0x8aa2c8, 0x1a2232, 1.1);
  root.add(hemi);
  const key = new THREE.DirectionalLight(0xdfe6ff, 1.7);
  key.position.set(6, 4.2, 3.5); // low elevation for long shadows
  key.target.position.set(0, 0, -0.8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 5;
  key.shadow.camera.bottom = -5;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 20;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  root.add(key, key.target);

  // ── Pickables: invisible hit volumes with camera focus points ───────
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const pickables: Bay['pickables'] = [];
  const pick = (id: Pickable, label: string, size: [number, number, number], center: THREE.Vector3, focus: THREE.Vector3) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), hitMat);
    m.position.copy(center);
    m.userData.pick = id;
    root.add(m);
    pickables.push({ mesh: m, id, focus, label });
  };
  pick('patient', 'Patient', [0.9, 0.6, 1.9], new THREE.Vector3(bedX, 0.85, bedZ), new THREE.Vector3(bedX, 0.8, bedZ));
  pick('monitor', 'Monitor', [0.7, 0.55, 0.3], monPos, monPos.clone());
  pick('computer', 'Order computer', [0.5, 0.6, 0.8], pcPos, pcPos.clone().add(new THREE.Vector3(0.4, -0.2, 0)));
  pick('ecg', 'ECG cart', [0.6, 1.2, 0.6], new THREE.Vector3(ecgPos.x, 0.6, ecgPos.z), ecgPos.clone());
  pick('ultrasound', 'Ultrasound', [0.7, 1.5, 0.7], new THREE.Vector3(usPos.x, 0.75, usPos.z), usPos.clone());
  pick('stethoscope', 'Stethoscope', [0.4, 0.2, 0.4], new THREE.Vector3(tablePos.x - 0.12, 0.95, tablePos.z), tablePos.clone());
  pick('sheet', 'Triage sheet', [0.4, 0.5, 0.2], sheetPos, sheetPos.clone());

  const hoverRing = lightPool(0x7fd6ff, 0.7, 0.0, [0, 0.03, 0]);
  root.add(hoverRing);

  statics.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });

  return {
    root, key, hemi, monitor, computer, figures, pickables, hoverRing, beacon, examLamp, blobShadows, pools, patient,
    update(dt: number, now: number) {
      monitor.update(dt, now);
      figures.update(dt);
    },
  };
}
