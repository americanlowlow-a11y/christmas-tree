import * as THREE from 'three';
import { THEMES, type ThemeId } from '../config/themes';
import type { TreeStyleId } from '../config/styles';
import { TREE_FRAGMENT_SHADER, TREE_VERTEX_SHADER } from './shaders/treeShaders';
import { fillStyleParticles } from './treeGenerators';

/**
 * 在连点切款中途，将当前 GPU 着色器所处视觉中间态（含旋涡旋转与离散 layer 阶跃）无损烤回起点缓冲
 */
export function bakeMorphSnapshot(
  fromPositions: Float32Array,
  toPositions: Float32Array,
  fromParams: Float32Array,
  toParams: Float32Array,
  morphProgress: number
): void {
  const m = morphProgress * morphProgress * (3 - 2 * morphProgress);
  if (m >= 0.999) {
    fromPositions.set(toPositions);
    fromParams.set(toParams);
    return;
  }
  if (m <= 0.001) return;

  const swirlWave = Math.sin(m * Math.PI);
  const count = Math.floor(fromPositions.length / 3);

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const i4 = i * 4;

    const size = fromParams[i4] + (toParams[i4] - fromParams[i4]) * m;
    const phase = fromParams[i4 + 1] + (toParams[i4 + 1] - fromParams[i4 + 1]) * m;
    // 离散层枚举严格阶跃，绝不做线性混合防止错入其他 layer 分支
    const layer = m < 0.5 ? fromParams[i4 + 2] : toParams[i4 + 2];
    const colorMix = fromParams[i4 + 3] + (toParams[i4 + 3] - fromParams[i4 + 3]) * m;

    fromParams[i4] = size;
    fromParams[i4 + 1] = phase;
    fromParams[i4 + 2] = layer;
    fromParams[i4 + 3] = colorMix;

    const lx = fromPositions[i3] + (toPositions[i3] - fromPositions[i3]) * m;
    const ly = fromPositions[i3 + 1] + (toPositions[i3 + 1] - fromPositions[i3 + 1]) * m;
    const lz = fromPositions[i3 + 2] + (toPositions[i3 + 2] - fromPositions[i3 + 2]) * m;

    const swirl = swirlWave * (1.35 + phase * 1.1);
    const c = Math.cos(swirl);
    const s = Math.sin(swirl);
    // 与 GLSL 列主序 mat2(c, -s, s, c) 严格保持同向，实现连点切款像素级零跳变
    fromPositions[i3] = lx * c + lz * s;
    fromPositions[i3 + 1] = ly + swirlWave * (phase - 0.5) * 0.9;
    fromPositions[i3 + 2] = -lx * s + lz * c;
  }
}

export class ParticleTree {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  // 固定预分配双缓冲数组，切款全程零 GC
  private readonly fromPositions: Float32Array;
  private readonly toPositions: Float32Array;
  private readonly fromParams: Float32Array;
  private readonly toParams: Float32Array;
  private readonly particleCount: number;

  private currentStyle: TreeStyleId;
  private morphProgress = 1;
  private readonly morphDuration = 1.05;

  private targetCore = new THREE.Color();
  private targetEdge = new THREE.Color();
  private targetRibbon = new THREE.Color();

  constructor(
    particleCount: number,
    initialStyle: TreeStyleId,
    initialTheme: ThemeId,
    pixelRatio: number
  ) {
    this.particleCount = particleCount;
    this.currentStyle = initialStyle;

    const palette = THEMES[initialTheme];
    this.targetCore.set(palette.treeCore);
    this.targetEdge.set(palette.treeEdge);
    this.targetRibbon.set(palette.ribbon);

    this.fromPositions = new Float32Array(particleCount * 3);
    this.toPositions = new Float32Array(particleCount * 3);
    this.fromParams = new Float32Array(particleCount * 4);
    this.toParams = new Float32Array(particleCount * 4);
    const galaxyPositions = this.buildGalaxyPositions(particleCount);

    fillStyleParticles(initialStyle, particleCount, this.fromPositions, this.fromParams);
    this.toPositions.set(this.fromPositions);
    this.toParams.set(this.fromParams);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.fromPositions, 3));
    this.geometry.setAttribute('aTargetPos', new THREE.BufferAttribute(this.toPositions, 3));
    this.geometry.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPositions, 3));
    this.geometry.setAttribute('aParams', new THREE.BufferAttribute(this.fromParams, 4));
    this.geometry.setAttribute('aTargetParams', new THREE.BufferAttribute(this.toParams, 4));

    this.material = new THREE.ShaderMaterial({
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 1 },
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

  private buildGalaxyPositions(total: number): Float32Array {
    const galaxy = new Float32Array(total * 3);
    const tilt = 0.28;
    for (let i = 0; i < total; i += 1) {
      const i3 = i * 3;
      if (Math.random() < 0.72) {
        const arm = (i % 2) * Math.PI;
        const r = 2.8 + Math.pow(Math.random(), 0.72) * 13.5;
        const theta = arm + r * 0.42 + (Math.random() - 0.5) * 0.85;
        const spreadY = (Math.random() - 0.5) * (1.8 + r * 0.16);
        const gx = Math.cos(theta) * r;
        const gz = Math.sin(theta) * r;
        galaxy[i3] = gx;
        galaxy[i3 + 1] = spreadY * Math.cos(tilt) - gz * Math.sin(tilt) + 0.6;
        galaxy[i3 + 2] = spreadY * Math.sin(tilt) + gz * Math.cos(tilt);
      } else {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 4.5 + Math.pow(Math.random(), 0.6) * 12.5;
        galaxy[i3] = r * Math.sin(phi) * Math.cos(theta);
        galaxy[i3 + 1] = r * Math.cos(phi) * 0.72 + 0.8;
        galaxy[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
    }
    return galaxy;
  }

  setStyle(styleId: TreeStyleId): void {
    if (styleId === this.currentStyle) return;
    this.currentStyle = styleId;

    bakeMorphSnapshot(
      this.fromPositions,
      this.toPositions,
      this.fromParams,
      this.toParams,
      this.morphProgress
    );

    fillStyleParticles(styleId, this.particleCount, this.toPositions, this.toParams);
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aTargetPos as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aParams as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aTargetParams as THREE.BufferAttribute).needsUpdate = true;

    this.morphProgress = 0;
    this.material.uniforms.uMorph.value = 0;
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

    if (this.morphProgress < 1) {
      this.morphProgress = Math.min(1, this.morphProgress + dt / this.morphDuration);
      u.uMorph.value = this.morphProgress;
    }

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
