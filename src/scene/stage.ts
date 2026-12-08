// Renderer, diorama camera, post-processing and quality tiers.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { buildBay, type Bay, type Pickable } from './bay.ts';

export type Tier = 'high' | 'medium' | 'low';

const HOME_TARGET = new THREE.Vector3(-0.2, 0.6, -1.0);
const HOME_DISTANCE = 19;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly bay: Bay;
  tier: Tier = 'high';
  onPick: ((id: Pickable) => void) | null = null;
  onTierChange: ((t: Tier) => void) | null = null;

  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private tiltH: ShaderPass;
  private tiltV: ShaderPass;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private hovered: Bay['pickables'][number] | null = null;
  private tween: { fromT: THREE.Vector3; toT: THREE.Vector3; fromD: number; toD: number; t: number } | null = null;
  private timer = new THREE.Timer();
  private frames: number[] = [];
  private tierLocked = false;
  private tooltip: HTMLElement;
  private crashT = -1;
  fps = 60;

  constructor(container: HTMLElement, tooltip: HTMLElement) {
    this.tooltip = tooltip;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x141b27);
    this.scene.fog = new THREE.Fog(0x141b27, 18, 30);

    this.camera = new THREE.PerspectiveCamera(30, container.clientWidth / container.clientHeight, 0.5, 60);
    // High three-quarter view, from the front right.
    const sph = new THREE.Spherical(HOME_DISTANCE, 0.92, 0.55);
    this.camera.position.setFromSpherical(sph).add(HOME_TARGET);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(HOME_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 24;
    this.controls.minPolarAngle = 0.72;
    this.controls.maxPolarAngle = 1.08;
    this.controls.minAzimuthAngle = 0.15;
    this.controls.maxAzimuthAngle = 0.95;
    this.controls.rotateSpeed = 0.5;
    this.controls.zoomSpeed = 0.6;
    this.controls.update();

    this.bay = buildBay();
    this.scene.add(this.bay.root);

    const size = new THREE.Vector2(container.clientWidth, container.clientHeight);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(size.clone().multiplyScalar(0.5), 0.45, 0.5, 0.85);
    this.composer.addPass(this.bloom);
    this.tiltH = new ShaderPass(HorizontalTiltShiftShader);
    this.tiltV = new ShaderPass(VerticalTiltShiftShader);
    this.tiltH.uniforms.r.value = this.tiltV.uniforms.r.value = 0.52;
    this.composer.addPass(this.tiltH);
    this.composer.addPass(this.tiltV);
    this.composer.addPass(new OutputPass());
    this.resize();

    window.addEventListener('resize', () => this.resize());
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', (e) => this.onPointerMove(e));
    let down = { x: 0, y: 0 };
    el.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
    el.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; // that was an orbit drag
      this.onPointerMove(e);
      if (this.hovered) this.onPick?.(this.hovered.id);
    });

    const forced = new URLSearchParams(location.search).get('tier') as Tier | null;
    if (forced && ['high', 'medium', 'low'].includes(forced)) {
      this.setTier(forced);
      this.tierLocked = true;
    }
  }

  resize(): void {
    const el = this.renderer.domElement.parentElement!;
    const w = el.clientWidth;
    const h = el.clientHeight;
    this.camera.aspect = w / h;
    // Portrait phones: pull back so the whole bay stays in frame.
    this.camera.fov = w / h < 0.8 ? 50 : 30;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    const blur = 1 / Math.max(w, h);
    this.tiltH.uniforms.h.value = blur * 2.2;
    this.tiltV.uniforms.v.value = blur * 2.2 * (w / h);
  }

  setTier(t: Tier): void {
    this.tier = t;
    const shadows = t !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.bay.key.shadow.radius = t === 'high' ? 4 : 1;
    this.bay.key.castShadow = shadows;
    this.bay.key.shadow.mapSize.setScalar(t === 'high' ? 2048 : 1024);
    this.bay.key.shadow.map?.dispose();
    this.bay.key.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    this.bay.blobShadows.visible = !shadows;
    this.bloom.enabled = t === 'high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, t === 'high' ? 2 : t === 'medium' ? 1.5 : 1));
    this.resize();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
    this.onTierChange?.(t);
  }

  /** Ease the camera toward whatever the player is using. */
  focus(id: Pickable | null): void {
    const p = id ? this.bay.pickables.find((x) => x.id === id) : null;
    const toT = p ? HOME_TARGET.clone().lerp(p.focus, 0.7) : HOME_TARGET.clone();
    const toD = p ? 13 : HOME_DISTANCE;
    this.tween = { fromT: this.controls.target.clone(), toT, fromD: this.camera.position.distanceTo(this.controls.target), toD, t: 0 };
  }

  crash(): void {
    this.crashT = 0;
  }

  private onPointerMove(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.bay.pickables.map((p) => p.mesh), false);
    const hit = hits[0] ? this.bay.pickables.find((p) => p.mesh === hits[0].object) ?? null : null;
    this.hovered = hit;
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    const ring = this.bay.hoverRing;
    if (hit) {
      ring.position.set(hit.mesh.position.x, 0.03, hit.mesh.position.z);
      this.tooltip.textContent = hit.label;
      this.tooltip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 10}px)`;
      this.tooltip.hidden = false;
    } else {
      this.tooltip.hidden = true;
    }
  }

  start(update: (dt: number, now: number) => void): void {
    this.renderer.setAnimationLoop(() => {
      this.timer.update();
      const dt = Math.min(this.timer.getDelta(), 0.1);
      const now = this.timer.getElapsed();
      update(dt, now);
      this.bay.update(dt, now);

      const ringMat = this.bay.hoverRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity += ((this.hovered ? 0.5 : 0) - ringMat.opacity) * Math.min(1, dt * 12);

      if (this.tween) {
        this.tween.t = Math.min(1, this.tween.t + dt / 0.9);
        const k = this.tween.t < 0.5 ? 4 * this.tween.t ** 3 : 1 - (-2 * this.tween.t + 2) ** 3 / 2;
        this.controls.target.lerpVectors(this.tween.fromT, this.tween.toT, k);
        const d = this.tween.fromD + (this.tween.toD - this.tween.fromD) * k;
        const dir = this.camera.position.clone().sub(this.controls.target).normalize();
        this.camera.position.copy(this.controls.target).addScaledVector(dir, d);
        if (this.tween.t >= 1) this.tween = null;
      }
      this.controls.update();

      if (this.crashT >= 0) {
        this.crashT += dt;
        this.bay.beacon.emissiveIntensity = Math.floor(this.crashT * 3) % 2 === 0 ? 4 : 0.3;
        this.bay.hemi.color.setHex(Math.floor(this.crashT * 3) % 2 === 0 ? 0xb07080 : 0x8aa2c8);
      }

      if (this.tier === 'low') this.renderer.render(this.scene, this.camera);
      else this.composer.render(dt);

      this.measure(dt);
    });
  }

  /** Pick the tier from measured frame rate during the first seconds. */
  private measure(dt: number): void {
    this.frames.push(dt);
    if (this.frames.length < 90) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    this.frames = [];
    this.fps = Math.round(1 / avg);
    if (this.tierLocked) return;
    if (this.tier === 'high' && this.fps < 50) this.setTier('medium');
    else if (this.tier === 'medium' && this.fps < 40) this.setTier('low');
    else this.tierLocked = true; // stable: stop adapting so the look doesn't flicker
  }
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
