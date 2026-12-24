import * as THREE from 'three';
import { THEMES, type ThemeId } from '../config/themes';

const FIREWORK_VERTEX = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = color;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(aSize * uPixelRatio * (24.0 / max(-mvPos.z, 2.0)), 1.0, 44.0);
  }
`;

const FIREWORK_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 20.0);
    float halo = exp(-d * d * 6.0) * 0.55;
    float alpha = (core + halo) * vAlpha * smoothstep(0.5, 0.18, d);
    gl_FragColor = vec4(vColor * (0.85 + core * 0.75), clamp(alpha, 0.0, 1.0));
  }
`;

type FireworkShape = 'chrysanthemum' | 'ring' | 'willow' | 'heart';

interface FireworkSlot {
  active: boolean;
  phase: 'rocket' | 'burst';
  age: number;
  duration: number;
  rocketStart: THREE.Vector3;
  target: THREE.Vector3;
  primaryColor: THREE.Color;
  secondaryColor: THREE.Color;
  shape: FireworkShape;
  velocities: Float32Array; // PARTICLES_PER_SLOT * 3
  lifetimes: Float32Array; // PARTICLES_PER_SLOT
}

const MAX_SLOTS = 6;
const PARTICLES_PER_SLOT = 200;
const TOTAL_PARTICLES = MAX_SLOTS * PARTICLES_PER_SLOT;

export class FireworkSystem {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  private readonly positions = new Float32Array(TOTAL_PARTICLES * 3);
  private readonly colors = new Float32Array(TOTAL_PARTICLES * 3);
  private readonly sizes = new Float32Array(TOTAL_PARTICLES);
  private readonly alphas = new Float32Array(TOTAL_PARTICLES);

  private readonly slots: FireworkSlot[] = [];
  private paletteColors: string[];
  private onBurst?: () => void;

  constructor(initialTheme: ThemeId, pixelRatio: number, onBurst?: () => void) {
    this.paletteColors = THEMES[initialTheme].fireworkColors;
    this.onBurst = onBurst;

    for (let s = 0; s < MAX_SLOTS; s += 1) {
      this.slots.push({
        active: false,
        phase: 'rocket',
        age: 0,
        duration: 2.0,
        rocketStart: new THREE.Vector3(),
        target: new THREE.Vector3(),
        primaryColor: new THREE.Color(),
        secondaryColor: new THREE.Color(),
        shape: 'chrysanthemum',
        velocities: new Float32Array(PARTICLES_PER_SLOT * 3),
        lifetimes: new Float32Array(PARTICLES_PER_SLOT)
      });
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    this.material = new THREE.ShaderMaterial({
      vertexShader: FIREWORK_VERTEX,
      fragmentShader: FIREWORK_FRAGMENT,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: pixelRatio }
      }
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  setTheme(themeId: ThemeId): void {
    this.paletteColors = THEMES[themeId].fireworkColors;
  }

  setPixelRatio(pixelRatio: number): void {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  launch(targetPoint?: THREE.Vector3): void {
    let slot = this.slots.find((s) => !s.active);
    if (!slot) {
      // 复用最早快结束的槽位
      slot = this.slots.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest), this.slots[0]);
    }

    const tx = targetPoint ? THREE.MathUtils.clamp(targetPoint.x, -10, 10) : (Math.random() - 0.5) * 14;
    const ty = targetPoint ? THREE.MathUtils.clamp(targetPoint.y, 1.8, 8.8) : 3.2 + Math.random() * 5.2;
    const tz = targetPoint ? THREE.MathUtils.clamp(targetPoint.z, -10, 8) : -4.5 + (Math.random() - 0.5) * 8;

    slot.active = true;
    slot.phase = 'rocket';
    slot.age = 0;
    slot.duration = 0.42 + Math.random() * 0.22;
    slot.target.set(tx, ty, tz);
    slot.rocketStart.set(tx * 0.55, -4.4, tz * 0.7);

    const shapes: FireworkShape[] = ['chrysanthemum', 'ring', 'willow', 'heart'];
    slot.shape = shapes[Math.floor(Math.random() * shapes.length)];

    const c1 = this.paletteColors[Math.floor(Math.random() * this.paletteColors.length)];
    const c2 = this.paletteColors[Math.floor(Math.random() * this.paletteColors.length)];
    slot.primaryColor.set(c1);
    slot.secondaryColor.set(c2);
  }

  launchSalvo(count = 3): void {
    for (let i = 0; i < count; i += 1) {
      const spreadX = (i - (count - 1) / 2) * 4.6 + (Math.random() - 0.5) * 1.4;
      const y = 3.8 + Math.random() * 3.8;
      const z = -2.5 + (Math.random() - 0.5) * 4.5;
      this.launch(new THREE.Vector3(spreadX, y, z));
    }
  }

  private igniteBurst(slot: FireworkSlot, slotIndex: number): void {
    slot.phase = 'burst';
    slot.age = 0;
    slot.duration = slot.shape === 'willow' ? 2.55 : 2.05;
    this.onBurst?.();

    const baseOffset = slotIndex * PARTICLES_PER_SLOT;
    for (let i = 0; i < PARTICLES_PER_SLOT; i += 1) {
      const pIdx = baseOffset + i;
      const p3 = pIdx * 3;
      const v3 = i * 3;

      this.positions[p3] = slot.target.x;
      this.positions[p3 + 1] = slot.target.y;
      this.positions[p3 + 2] = slot.target.z;

      let vx = 0;
      let vy = 0;
      let vz = 0;
      let useSecondary = false;

      if (slot.shape === 'heart') {
        const t = (i / PARTICLES_PER_SLOT) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const scale = 0.24 + (Math.random() - 0.5) * 0.04;
        vx = hx * scale;
        vy = hy * scale;
        vz = (Math.random() - 0.5) * 1.1;
        useSecondary = i % 3 === 0;
      } else if (slot.shape === 'ring') {
        const isInner = i < PARTICLES_PER_SLOT * 0.45;
        const angle = (i / PARTICLES_PER_SLOT) * Math.PI * 2 * (isInner ? 2.2 : 1.0);
        const speed = (isInner ? 2.6 : 4.9) + (Math.random() - 0.5) * 0.55;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed * 0.72 + (Math.random() - 0.5) * 0.6;
        vz = (Math.random() - 0.5) * 1.4;
        useSecondary = isInner;
      } else {
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const speed =
          slot.shape === 'willow'
            ? 2.4 + Math.random() * 2.8
            : 2.1 + Math.pow(Math.random(), 0.45) * 3.8;
        vx = Math.sin(phi) * Math.cos(theta) * speed;
        vy = Math.cos(phi) * speed;
        vz = Math.sin(phi) * Math.sin(theta) * speed;
        useSecondary = Math.random() > 0.58;
      }

      slot.velocities[v3] = vx;
      slot.velocities[v3 + 1] = vy;
      slot.velocities[v3 + 2] = vz;
      slot.lifetimes[i] = 0.72 + Math.random() * 0.36;

      const c = useSecondary ? slot.secondaryColor : slot.primaryColor;
      this.colors[p3] = c.r;
      this.colors[p3 + 1] = c.g;
      this.colors[p3 + 2] = c.b;

      this.sizes[pIdx] = slot.shape === 'willow' ? 2.1 + Math.random() * 1.6 : 2.3 + Math.random() * 2.1;
      this.alphas[pIdx] = 1.0;
    }
  }

  update(dt: number): void {
    let anyActive = false;

    for (let s = 0; s < MAX_SLOTS; s += 1) {
      const slot = this.slots[s];
      const baseOffset = s * PARTICLES_PER_SLOT;

      if (!slot.active) {
        continue;
      }
      anyActive = true;
      slot.age += dt;

      if (slot.phase === 'rocket') {
        const t = Math.min(1, slot.age / slot.duration);
        const eased = 1 - Math.pow(1 - t, 2.2);
        const rx = THREE.MathUtils.lerp(slot.rocketStart.x, slot.target.x, eased);
        const ry = THREE.MathUtils.lerp(slot.rocketStart.y, slot.target.y, eased);
        const rz = THREE.MathUtils.lerp(slot.rocketStart.z, slot.target.z, eased);

        // 前 18 颗做升空曳光尾迹，其余隐藏
        for (let i = 0; i < PARTICLES_PER_SLOT; i += 1) {
          const pIdx = baseOffset + i;
          const p3 = pIdx * 3;
          if (i < 18) {
            const lag = Math.max(0, eased - i * 0.018);
            this.positions[p3] = THREE.MathUtils.lerp(slot.rocketStart.x, slot.target.x, lag);
            this.positions[p3 + 1] = THREE.MathUtils.lerp(slot.rocketStart.y, slot.target.y, lag);
            this.positions[p3 + 2] = THREE.MathUtils.lerp(slot.rocketStart.z, slot.target.z, lag);
            this.colors[p3] = 1.0;
            this.colors[p3 + 1] = 0.94;
            this.colors[p3 + 2] = 0.78;
            this.sizes[pIdx] = (1 - i / 18) * 3.2;
            this.alphas[pIdx] = (1 - i / 18) * 0.95;
          } else {
            this.alphas[pIdx] = 0;
          }
        }
        if (t >= 1) {
          // 防止升空尾迹坐标残留直接转为绽放
          this.positions[baseOffset * 3] = rx;
          this.positions[baseOffset * 3 + 1] = ry;
          this.positions[baseOffset * 3 + 2] = rz;
          this.igniteBurst(slot, s);
        }
      } else {
        const progress = slot.age / slot.duration;
        const drag = slot.shape === 'willow' ? Math.pow(0.955, dt * 60) : Math.pow(0.94, dt * 60);
        const gravity = slot.shape === 'willow' ? 2.4 : 1.75;

        for (let i = 0; i < PARTICLES_PER_SLOT; i += 1) {
          const pIdx = baseOffset + i;
          const p3 = pIdx * 3;
          const v3 = i * 3;

          slot.velocities[v3] *= drag;
          slot.velocities[v3 + 1] = slot.velocities[v3 + 1] * drag - gravity * dt;
          slot.velocities[v3 + 2] *= drag;

          this.positions[p3] += slot.velocities[v3] * dt;
          this.positions[p3 + 1] += slot.velocities[v3 + 1] * dt;
          this.positions[p3 + 2] += slot.velocities[v3 + 2] * dt;

          const lifeNorm = progress / slot.lifetimes[i];
          const flicker = 0.78 + 0.22 * Math.sin(slot.age * 24 + i);
          this.alphas[pIdx] = lifeNorm >= 1 ? 0 : Math.pow(1 - lifeNorm, 1.55) * flicker;
        }

        if (progress >= 1.08) {
          slot.active = false;
          for (let i = 0; i < PARTICLES_PER_SLOT; i += 1) {
            this.alphas[baseOffset + i] = 0;
          }
        }
      }
    }

    if (anyActive) {
      (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
