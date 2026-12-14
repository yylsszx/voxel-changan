/**
 * sky.js —— 天象与光影
 * 程序化天空穹顶 · 日月轮转 · 星汉云层 · PCF 软阴影 · 色调映射曝光
 */

import * as THREE from 'three';

const c = (h) => new THREE.Color(h);

// 关键时刻调色板：深夜 / 拂晓黄昏 / 正午
const PAL = {
  night: { sky: c(0x0d1128), horizon: c(0x1a2038), fog: c(0x141726), sun: c(0x9aa5d8), sunI: 0.22, hemi: 0.22, hemiSky: c(0x232a48), hemiGnd: c(0x181a24), exp: 0.78, glow: c(0x8a94c8), glowI: 0.3 },
  dawn: { sky: c(0x3a4a7a), horizon: c(0xf0a45f), fog: c(0xd8a070), sun: c(0xffb066), sunI: 0.55, hemi: 0.35, hemiSky: c(0x6a78a8), hemiGnd: c(0x6b5b45), exp: 0.92, glow: c(0xffc080), glowI: 0.9 },
  noon: { sky: c(0x6da5dd), horizon: c(0xc9e2f2), fog: c(0xc4dcee), sun: c(0xfff3d8), sunI: 1.28, hemi: 0.55, hemiSky: c(0x9ec4e8), hemiGnd: c(0x8a7a5c), exp: 1.05, glow: c(0xfff0d0), glowI: 0.35 },
  dusk: { sky: c(0x39406e), horizon: c(0xf09a52), fog: c(0xd89068), sun: c(0xff9a4d), sunI: 0.55, hemi: 0.34, hemiSky: c(0x5c6898), hemiGnd: c(0x64543e), exp: 0.94, glow: c(0xffb070), glowI: 1.0 },
};

const lerpC = (a, b, t) => a.clone().lerp(b, t);
const lerpN = (a, b, t) => a + (b - a) * t;

export class Sky {
  constructor(scene, renderer, quality) {
    this.scene = scene;
    this.quality = quality;
    this.time = 8.2;                       // 自辰时始（清晨）
    this.timeSpeed = 1;                    // 1 → 一昼夜约 14 分钟

    // ── 天空穹顶 ──
    const skyGeo = new THREE.SphereGeometry(940, 24, 14);
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x6da5dd) },
      horizonColor: { value: new THREE.Color(0xc9e2f2) },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      moonDir: { value: new THREE.Vector3(0, -1, 0) },
      sunGlow: { value: new THREE.Color(0xfff0d0) },
      glowI: { value: 0.35 },
      night: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 topColor, horizonColor, sunGlow, sunDir, moonDir;
        uniform float glowI, night;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.62));
          float sd = dot(vDir, normalize(sunDir));
          col += sunGlow * glowI * pow(max(sd, 0.0), 24.0);                     // 朝晖
          col += vec3(1.0, 0.94, 0.8) * smoothstep(0.9993, 0.9997, sd) * 2.0;   // 日轮
          float md = dot(vDir, normalize(moonDir));
          col += vec3(0.92, 0.95, 1.0) * smoothstep(0.99955, 0.99985, md) * (night + 0.15); // 月轮
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(skyGeo, skyMat);
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // ── 星汉 ──
    const starGeo = new THREE.BufferGeometry();
    const N = 700, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.acos(Math.random() * 0.95);
      const R = 880;
      pos[i * 3] = Math.cos(a) * Math.sin(r) * R;
      pos[i * 3 + 1] = Math.cos(r) * R * 0.9 + 40;
      pos[i * 3 + 2] = Math.sin(a) * Math.sin(r) * R;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // ── 云层 ──
    this.cloudMats = [];
    for (const [y, scale, op] of [[108, 1.0, 0.5], [126, 1.6, 0.34]]) {
      const tex = Sky.cloudTexture();
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: op, depthWrite: false, fog: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1900, 1900), mat);
      mesh.rotation.x = -Math.PI / 2; mesh.rotation.z = Math.random() * Math.PI;
      mesh.position.y = y;
      mesh.renderOrder = -1;
      scene.add(mesh);
      this.cloudMats.push({ mat, tex, speed: 0.0016 / scale });
    }

    // ── 光源 ──
    this.sun = new THREE.DirectionalLight(0xfff3d8, 1.2);
    this.sun.castShadow = quality.shadows;
    const S = quality.shadowArea;
    this.sun.shadow.camera.left = -S; this.sun.shadow.camera.right = S;
    this.sun.shadow.camera.top = S; this.sun.shadow.camera.bottom = -S;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 480;
    this.sun.shadow.mapSize.set(quality.shadowRes, quality.shadowRes);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    this.sunTarget = new THREE.Object3D();
    scene.add(this.sun); scene.add(this.sunTarget);
    this.sun.target = this.sunTarget;

    this.hemi = new THREE.HemisphereLight(0x9ec4e8, 0x8a7a5c, 0.5);
    scene.add(this.hemi);

    scene.fog = new THREE.Fog(0xc4dcee, 100, 300);
  }

  static cloudTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 46; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 12 + rnd() * 30;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const a = 0.16 + rnd() * 0.2;
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /** 由时刻推各时段插值权重 */
  static palette(t) {
    // 太阳高度角（6 时升 18 时落）
    const elev = Math.sin(((t - 6) / 12) * Math.PI);
    if (elev > 0.22) {
      const k = Math.min(1, (elev - 0.22) / 0.5);
      return { mix: lerpP(PAL.dawn, PAL.noon, k), night: 0 };
    }
    if (elev > -0.1) {
      if (t < 12) {
        const k = (elev + 0.1) / 0.32;
        return { mix: lerpP(PAL.night, PAL.dawn, k), night: 1 - k };
      }
      const k = Math.min(1, (0.22 - elev) / 0.32);
      return { mix: lerpP(PAL.dusk, PAL.night, k), night: k };
    }
    return { mix: PAL.night, night: 1 };
  }

  setQuality(q) {
    this.quality = q;
    this.sun.castShadow = q.shadows;
    this.sun.shadow.mapSize.set(q.shadowRes, q.shadowRes);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }

  update(dt, playerPos, fogNear, fogFar, onNightChange) {
    this.time = (this.time + dt * this.timeSpeed * 24 / 840) % 24;   // 840 秒一昼夜
    const t = this.time;
    const { mix, night } = Sky.palette(t);

    // 太阳轨道：东升（+x）→ 正午偏南高照 → 西落（含纬度倾角）
    const elev = Math.sin(((t - 6) / 12) * Math.PI);
    const H = ((t - 12) / 12) * Math.PI;                     // 时角
    const sd = new THREE.Vector3(
      -Math.sin(H) * 0.9,
      Math.max(elev, -0.25) * 1.15 + 0.03,
      Math.cos(H) * 0.7 + 0.3,
    ).normalize();
    const md = sd.clone().multiplyScalar(-1);

    this.skyUniforms.topColor.value.copy(mix.sky);
    this.skyUniforms.horizonColor.value.copy(mix.horizon);
    this.skyUniforms.sunGlow.value.copy(mix.glow);
    this.skyUniforms.glowI.value = mix.glowI;
    this.skyUniforms.sunDir.value.copy(sd);
    this.skyUniforms.moonDir.value.copy(md);
    this.skyUniforms.night.value = night;

    this.starMat.opacity = Math.min(1, night * 1.25);
    this.stars.position.set(playerPos.x, 0, playerPos.z);
    this.dome.position.set(playerPos.x, 0, playerPos.z);

    for (const c of this.cloudMats) {
      c.tex.offset.x += dt * c.speed;
      c.mat.opacity = lerpN(0.16, 0.5, 1 - night);
    }

    this.sun.color.copy(mix.sun);
    this.sun.intensity = mix.sunI;
    this.hemi.intensity = mix.hemi;
    this.hemi.color.copy(mix.hemiSky);
    this.hemi.groundColor.copy(mix.hemiGnd);
    this.scene.fog.color.copy(mix.fog);
    this.scene.fog.near = fogNear;
    this.scene.fog.far = fogFar;

    // 光源跟随（朝夕换月，阴影接续）
    const dir = elev >= -0.06 ? sd : md;
    const S = this.quality.shadowArea;
    const snap = (S * 2) / this.quality.shadowRes;
    this.sunTarget.position.set(Math.round(playerPos.x / snap) * snap, Math.round(playerPos.y / 16) * 16, Math.round(playerPos.z / snap) * snap);
    this.sun.position.copy(this.sunTarget.position).addScaledVector(dir, 210);

    if (onNightChange) onNightChange(night, mix.exp, t);
    return { night, exposure: mix.exp, t };
  }
}

function lerpP(a, b, k) {
  return {
    sky: lerpC(a.sky, b.sky, k), horizon: lerpC(a.horizon, b.horizon, k), fog: lerpC(a.fog, b.fog, k),
    sun: lerpC(a.sun, b.sun, k), sunI: lerpN(a.sunI, b.sunI, k), hemi: lerpN(a.hemi, b.hemi, k),
    hemiSky: lerpC(a.hemiSky, b.hemiSky, k), hemiGnd: lerpC(a.hemiGnd, b.hemiGnd, k),
    exp: lerpN(a.exp, b.exp, k), glow: lerpC(a.glow, b.glow, k), glowI: lerpN(a.glowI, b.glowI, k),
  };
}
