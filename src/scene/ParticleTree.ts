import * as THREE from 'three';
import { THEMES, type ThemeId } from '../config/themes';
import { TREE_FRAGMENT_SHADER, TREE_VERTEX_SHADER } from './shaders/treeShaders';

export class ParticleTree {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  private targetCore = new THREE.Color();
  private targetEdge = new THREE.Color();
  private targetRibbon = new THREE.Color();

  constructor(particleCount: number, initialTheme: ThemeId, pixelRatio: number) {
    const palette = THEMES[initialTheme];
    this.targetCore.set(palette.treeCore);
    this.targetEdge.set(palette.treeEdge);
    this.targetRibbon.set(palette.ribbon);

    this.geometry = this.buildGeometry(particleCount);
    this.material = new THREE.ShaderMaterial({
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScatter: { value: 0 },
        uBeat: { value: 0 },
        uTreble: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uRippleOrigin: { value: new THREE.Vector3(0, 0, 0) },
        uRippleTime: { value: 99 },
        uColorCore: { value: this.targetCore.clone() },
        uColorEdge: { value: this.targetEdge.clone() },
        uColorRibbon: { value: this.targetRibbon.clone() }
      }
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  private buildGeometry(total: number): THREE.BufferGeometry {
    const positions = new Float32Array(total * 3);
    const galaxyPositions = new Float32Array(total * 3);
    const params = new Float32Array(total * 4);

    const canopyCount = Math.floor(total * 0.7);
    const ribbonCount = Math.floor(total * 0.16);
    const dustCount = Math.floor(total * 0.08);
    const ringCount = total - canopyCount - ribbonCount - dustCount;

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    let idx = 0;

    const writeGalaxy = (i3: number, seed: number) => {
      // 双臂倾斜螺旋星云 + 立体深空星团
      if (seed < 0.72) {
        const arm = (i3 % 2) * Math.PI;
        const r = 2.8 + Math.pow(Math.random(), 0.72) * 13.5;
        const theta = arm + r * 0.42 + (Math.random() - 0.5) * 0.85;
        const spreadY = (Math.random() - 0.5) * (1.8 + r * 0.16);
        const gx = Math.cos(theta) * r;
        const gz = Math.sin(theta) * r;
        // 轻微倾角让星河更有立体大片感
        const tilt = 0.28;
        galaxyPositions[i3] = gx;
        galaxyPositions[i3 + 1] = spreadY * Math.cos(tilt) - gz * Math.sin(tilt) + 0.6;
        galaxyPositions[i3 + 2] = spreadY * Math.sin(tilt) + gz * Math.cos(tilt);
      } else {
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const r = 4.5 + Math.pow(Math.random(), 0.6) * 12.5;
        galaxyPositions[i3] = r * Math.sin(phi) * Math.cos(theta);
        galaxyPositions[i3 + 1] = r * Math.cos(phi) * 0.72 + 0.8;
        galaxyPositions[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
    };

    // 层级 0：主树冠（8 层蓬松松枝垂坠造型 + 暖光核心）
    for (let i = 0; i < canopyCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const t = Math.pow(Math.random(), 0.86); // 底部粒子更丰满
      const y = -4.1 + t * 9.15;
      const tierWave = Math.sin(t * Math.PI * 8.0);
      const tierProfile = 1.0 + 0.16 * tierWave * (1.0 - t * 0.35);
      const maxRadius = (1.0 - t * 0.94) * 3.55 * tierProfile;
      // 偏向外缘，同时保留柔和树心亮度
      const radialFactor = Math.pow(Math.random(), 0.46);
      const radius = maxRadius * radialFactor;
      const angle = i * goldenAngle + (Math.random() - 0.5) * 0.38;
      // 松枝外缘略微垂坠弧度
      const droop = -0.22 * radialFactor * (1.0 - t * 0.6);

      positions[i3] = Math.cos(angle) * radius;
      positions[i3 + 1] = y + droop;
      positions[i3 + 2] = Math.sin(angle) * radius;

      writeGalaxy(i3, Math.random());

      params[i4] = 0.9 + Math.pow(Math.random(), 1.8) * 2.55; // size
      params[i4 + 1] = Math.random(); // phase
      params[i4 + 2] = 0; // layer canopy
      params[i4 + 3] = Math.min(1, radialFactor * 0.85 + Math.random() * 0.2); // colorMix
      idx += 1;
    }

    // 层级 1：双螺旋上升流光丝带
    for (let i = 0; i < ribbonCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const strand = i % 2;
      const u = i / ribbonCount;
      const y = -4.0 + u * 9.05;
      const turns = 5.4;
      const baseR = (1.0 - u * 0.93) * 3.68 + 0.16;
      const angle = u * Math.PI * 2 * turns + strand * Math.PI;
      const thickness = (Math.random() - 0.5) * 0.24;
      const vSpread = (Math.random() - 0.5) * 0.18;

      positions[i3] = Math.cos(angle) * (baseR + thickness);
      positions[i3 + 1] = y + vSpread;
      positions[i3 + 2] = Math.sin(angle) * (baseR + thickness);

      writeGalaxy(i3, Math.random() * 0.65);

      params[i4] = 1.45 + Math.random() * 2.2;
      params[i4 + 1] = u;
      params[i4 + 2] = 1; // ribbon
      params[i4 + 3] = Math.random();
      idx += 1;
    }

    // 层级 2：暖光树心与游离星尘萤火
    for (let i = 0; i < dustCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const ang = Math.random() * Math.PI * 2;
      const r = 0.6 + Math.random() * 4.4;
      positions[i3] = Math.cos(ang) * r;
      positions[i3 + 1] = -4.2 + Math.random() * 9.8;
      positions[i3 + 2] = Math.sin(ang) * r;

      writeGalaxy(i3, 0.85);

      params[i4] = 1.1 + Math.random() * 2.1;
      params[i4 + 1] = Math.random();
      params[i4 + 2] = 2; // dust
      params[i4 + 3] = Math.random();
      idx += 1;
    }

    // 层级 3：树底星轨魔法光环
    for (let i = 0; i < ringCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const ringBand = i % 3;
      const ringRadius = ringBand === 0 ? 3.9 : ringBand === 1 ? 5.1 : 6.4;
      const r = ringRadius + (Math.random() - 0.5) * 0.32;
      const ang = Math.random() * Math.PI * 2;
      positions[i3] = Math.cos(ang) * r;
      positions[i3 + 1] = -4.35 + (Math.random() - 0.5) * 0.14;
      positions[i3 + 2] = Math.sin(ang) * r;

      writeGalaxy(i3, 0.3);

      params[i4] = 1.0 + Math.random() * 1.65;
      params[i4 + 1] = Math.random();
      params[i4 + 2] = 3; // ground ring
      params[i4 + 3] = ringBand / 2;
      idx += 1;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPositions, 3));
    geometry.setAttribute('aParams', new THREE.BufferAttribute(params, 4));
    return geometry;
  }

  setTheme(themeId: ThemeId): void {
    const palette = THEMES[themeId];
    this.targetCore.set(palette.treeCore);
    this.targetEdge.set(palette.treeEdge);
    this.targetRibbon.set(palette.ribbon);
  }

  setPixelRatio(pixelRatio: number): void {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  triggerRipple(worldPoint: THREE.Vector3): void {
    this.material.uniforms.uRippleOrigin.value.copy(worldPoint);
    this.material.uniforms.uRippleTime.value = 0;
  }

  update(dt: number, elapsed: number, scatter: number, beat: number, treble: number): void {
    const u = this.material.uniforms;
    u.uTime.value = elapsed;
    u.uScatter.value = scatter;
    u.uBeat.value = beat;
    u.uTreble.value = treble;

    if (u.uRippleTime.value < 2.4) {
      u.uRippleTime.value += dt;
    }

    const lerpFactor = Math.min(1, dt * 3.8);
    (u.uColorCore.value as THREE.Color).lerp(this.targetCore, lerpFactor);
    (u.uColorEdge.value as THREE.Color).lerp(this.targetEdge, lerpFactor);
    (u.uColorRibbon.value as THREE.Color).lerp(this.targetRibbon, lerpFactor);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
