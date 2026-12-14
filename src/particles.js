/**
 * particles.js —— 破方块时的碎屑粒子
 */

import * as THREE from 'three';

export class Particles {
  constructor(scene) {
    this.N = 96;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.N * 3);
    this.vel = new Float32Array(this.N * 3);
    this.life = new Float32Array(this.N);
    this.col = new Float32Array(this.N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.cursor = 0;
    for (let i = 0; i < this.N; i++) this.life[i] = 0;
  }

  burst(x, y, z, rgb) {
    for (let k = 0; k < 8; k++) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % this.N;
      this.pos[i * 3] = x + 0.5; this.pos[i * 3 + 1] = y + 0.5; this.pos[i * 3 + 2] = z + 0.5;
      this.vel[i * 3] = (Math.random() - 0.5) * 4;
      this.vel[i * 3 + 1] = Math.random() * 4.5 + 1;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * 4;
      const f = 0.7 + Math.random() * 0.5;
      this.col[i * 3] = rgb[0] / 255 * f; this.col[i * 3 + 1] = rgb[1] / 255 * f; this.col[i * 3 + 2] = rgb[2] / 255 * f;
      this.life[i] = 0.55 + Math.random() * 0.3;
    }
  }

  update(dt) {
    let alive = false;
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -100; continue; }
      alive = true;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 14 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    if (alive) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
    }
  }
}
