// Canvas-textured screens: the bedside monitor and the order computer.
// They are emissive (MeshBasicMaterial), so they glow without real lights.

import * as THREE from 'three';
import type { Vitals } from '../game/types.ts';

export class MonitorScreen {
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private trace: number[] = [];
  private phase = 0;
  private acc = 0;
  vitals: Vitals = { hr: 0, sbp: 0, dbp: 0, rr: 0, spo2: 0, temp: 0 };
  alarm = false;
  flat = false;

  constructor() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 160;
    this.ctx = c.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.trace = new Array(150).fill(0.5);
  }

  /** ECG-like waveform sample at a beat phase 0..1. */
  private ecg(p: number): number {
    if (this.flat) return 0.5;
    const g = (c: number, w: number, a: number) => a * Math.exp(-((p - c) ** 2) / (2 * w * w));
    return 0.62 - g(0.12, 0.025, 0.06) + g(0.24, 0.008, -0.08) - g(0.26, 0.012, 0.42) + g(0.29, 0.01, -0.12) - g(0.5, 0.05, 0.12);
  }

  update(dt: number, now: number): void {
    const bpm = Math.max(this.vitals.hr, 1);
    this.phase = (this.phase + (dt * bpm) / 60) % 1;
    this.acc += dt;
    // Redraw at ~15 fps: cheap, and still reads as live.
    if (this.acc < 1 / 15) return;
    this.acc = 0;
    for (let i = 0; i < 3; i++) {
      this.trace.shift();
      this.trace.push(this.ecg((this.phase + i * 0.03) % 1));
    }
    const g = this.ctx;
    const blink = this.alarm && Math.floor(now * 2.5) % 2 === 0;
    g.fillStyle = blink ? '#3a0c12' : '#071016';
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = '#43f08a';
    g.lineWidth = 2;
    g.beginPath();
    this.trace.forEach((v, i) => {
      const x = 6 + i * 1.0;
      const y = 10 + (1 - v) * 60;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.stroke();
    const v = this.vitals;
    g.font = 'bold 34px Nunito, system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillStyle = '#43f08a';
    g.fillText(this.flat ? '---' : String(v.hr), 250, 42);
    g.font = 'bold 13px Nunito, system-ui, sans-serif';
    g.fillText('HR', 250, 12);
    g.textAlign = 'left';
    g.fillStyle = '#ff6b7a';
    g.font = 'bold 13px Nunito, system-ui, sans-serif';
    g.fillText('NIBP', 8, 96);
    g.font = 'bold 26px Nunito, system-ui, sans-serif';
    g.fillText(this.flat ? '--/--' : `${v.sbp}/${v.dbp}`, 8, 124);
    g.fillStyle = '#4fd8ff';
    g.font = 'bold 13px Nunito, system-ui, sans-serif';
    g.fillText('SpO₂', 150, 96);
    g.font = 'bold 26px Nunito, system-ui, sans-serif';
    g.fillText(this.flat ? '--' : `${v.spo2}`, 150, 124);
    g.fillStyle = '#ffd166';
    g.font = 'bold 13px Nunito, system-ui, sans-serif';
    g.fillText(`RR ${this.flat ? '--' : v.rr}`, 8, 150);
    g.fillStyle = '#c9d4e3';
    g.fillText(`T ${v.temp.toFixed(1)}°`, 150, 150);
    this.texture.needsUpdate = true;
  }
}

export class ComputerScreen {
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;

  constructor() {
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 128;
    this.ctx = c.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw(0, 0);
  }

  draw(pending: number, ready: number): void {
    const g = this.ctx;
    g.fillStyle = '#20324a';
    g.fillRect(0, 0, 192, 128);
    g.fillStyle = '#ffcf8a';
    g.fillRect(0, 0, 192, 22);
    g.fillStyle = '#20324a';
    g.font = 'bold 14px Nunito, system-ui, sans-serif';
    g.fillText('ORDERS', 8, 16);
    g.fillStyle = '#e8eef6';
    g.font = '13px Nunito, system-ui, sans-serif';
    g.fillText(`Pending  ${pending}`, 10, 52);
    g.fillText(`Results  ${ready}`, 10, 74);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = 'rgba(232,238,246,0.25)';
      g.fillRect(10, 88 + i * 12, 120 + ((i * 37) % 50), 6);
    }
    this.texture.needsUpdate = true;
  }
}
