import * as THREE from 'three';
import { THEMES, type ThemeId } from '../config/themes';

interface OrnamentItem {
  treePos: THREE.Vector3;
  galaxyPos: THREE.Vector3;
  baseScale: number;
  phase: number;
  colorIndex: number;
}

const CRYSTAL_ORB_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vColor;

  void main() {
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(1.0);
    #endif
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CRYSTAL_ORB_FRAGMENT = /* glsl */ `
  uniform float uBeat;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vColor;

  void main() {
    vec3 n = normalize(vNormalView);
    vec3 v = normalize(vViewDir);
    float ndotv = clamp(dot(n, v), 0.0, 1.0);
    // 晶莹水晶宝石质感：亮丽内部柔光 + 白金菲涅尔光泽 + 顶部高光点
    float fresnel = pow(1.0 - ndotv, 2.2);
    vec3 lightDir = normalize(vec3(0.45, 0.72, 0.55));
    vec3 halfVec = normalize(lightDir + v);
    float spec = pow(max(dot(n, halfVec), 0.0), 36.0);

    vec3 body = vColor * (0.58 + 0.42 * ndotv + uBeat * 0.22);
    vec3 rim = mix(vColor, vec3(1.0, 0.98, 0.94), 0.65) * fresnel * 0.85;
    vec3 finalCol = body + rim + vec3(1.0) * spec * 0.95;
    gl_FragColor = vec4(finalCol, 0.96);
  }
`;

const STAR_GLOW_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STAR_GLOW_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    float core = exp(-d * d * 34.0);
    float halo = exp(-d * d * 9.0) * 0.36;

    float a = uTime * 0.22;
    mat2 r1 = mat2(cos(a), -sin(a), sin(a), cos(a));
    vec2 q = r1 * p;
    float rayMain = exp(-abs(q.y) * 42.0) * exp(-abs(q.x) * 5.2)
                  + exp(-abs(q.x) * 42.0) * exp(-abs(q.y) * 5.2);

    float b = a + 0.785398;
    mat2 r2 = mat2(cos(b), -sin(b), sin(b), cos(b));
    vec2 q2 = r2 * p;
    float rayDiag = (exp(-abs(q2.y) * 48.0) * exp(-abs(q2.x) * 8.5)
                  + exp(-abs(q2.x) * 48.0) * exp(-abs(q2.y) * 8.5)) * 0.55;

    float pulse = 0.86 + 0.2 * sin(uTime * 3.1) + uBeat * 0.28;
    float energy = (core * 1.15 + halo + (rayMain + rayDiag) * 0.62) * pulse;
    float fade = smoothstep(0.5, 0.22, d);
    gl_FragColor = vec4(uColor * (0.85 + core * 0.55), clamp(energy * fade, 0.0, 0.95));
  }
`;

export class OrnamentsAndStar {
  readonly group = new THREE.Group();
  private readonly ornamentsMesh: THREE.InstancedMesh;
  private readonly ornamentItems: OrnamentItem[] = [];
  private readonly ornamentMat: THREE.ShaderMaterial;

  private readonly starGroup = new THREE.Group();
  private readonly starOuter: THREE.Mesh;
  private readonly starInner: THREE.Mesh;
  private readonly starRingA: THREE.Mesh;
  private readonly starRingB: THREE.Mesh;
  private readonly starFlare: THREE.Mesh;
  private readonly starFlareMat: THREE.ShaderMaterial;
  private readonly starCoreMat: THREE.MeshStandardMaterial;
  private readonly starRingMat: THREE.MeshBasicMaterial;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();
  private readonly targetStarColor = new THREE.Color();
  private ornamentTargetColors: THREE.Color[] = [];
  private ornamentCurrentColors: THREE.Color[] = [];

  constructor(ornamentCount: number, initialTheme: ThemeId) {
    const palette = THEMES[initialTheme];
    this.targetStarColor.set(palette.star);

    // 1. 晶莹发光宝石挂饰（纯正无共振随机黄金分布，绝不形成笨重珠链、暗夜绝不发黑）
    const sphereGeo = new THREE.IcosahedronGeometry(0.072, 2);
    this.ornamentMat = new THREE.ShaderMaterial({
      vertexShader: CRYSTAL_ORB_VERTEX,
      fragmentShader: CRYSTAL_ORB_FRAGMENT,
      transparent: true,
      uniforms: {
        uBeat: { value: 0 }
      }
    });

    this.ornamentsMesh = new THREE.InstancedMesh(sphereGeo, this.ornamentMat, ornamentCount);
    this.ornamentsMesh.frustumCulled = false;

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < ornamentCount; i += 1) {
      // 底部多、顶部少的自然挂饰分布 + 柔和微扰打破规律链条感
      const u = (i + 0.5) / ornamentCount;
      const t = 0.05 + Math.pow(u, 0.78) * 0.87;
      const y = -4.0 + t * 8.85 + (Math.random() - 0.5) * 0.24;
      const tierWave = 1.0 + 0.14 * Math.sin(t * Math.PI * 8.0);
      const r = (1.0 - t * 0.92) * 3.36 * tierWave * (0.86 + Math.random() * 0.18);
      const angle = i * goldenAngle + (Math.random() - 0.5) * 0.65;

      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const gR = 5.2 + Math.random() * 10.5;
      const gTheta = Math.random() * Math.PI * 2;
      const gPhi = Math.acos(2 * Math.random() - 1);
      const galaxyPos = new THREE.Vector3(
        gR * Math.sin(gPhi) * Math.cos(gTheta),
        gR * Math.cos(gPhi) * 0.65 + 0.6,
        gR * Math.sin(gPhi) * Math.sin(gTheta)
      );

      const colorIndex = Math.floor(Math.random() * palette.ornaments.length);
      const col = new THREE.Color(palette.ornaments[colorIndex]);
      this.ornamentCurrentColors.push(col.clone());
      this.ornamentTargetColors.push(col.clone());
      this.ornamentsMesh.setColorAt(i, col);

      this.ornamentItems.push({
        treePos,
        galaxyPos,
        baseScale: 0.7 + Math.random() * 0.72,
        phase: Math.random() * Math.PI * 2,
        colorIndex
      });
    }
    if (this.ornamentsMesh.instanceColor) {
      this.ornamentsMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.ornamentsMesh);

    // 2. 树顶精致修长立体八角圣星 + 旋转纤细光环 + 十字耀斑
    this.starCoreMat = new THREE.MeshStandardMaterial({
      color: this.targetStarColor.clone(),
      emissive: this.targetStarColor.clone(),
      emissiveIntensity: 1.05,
      metalness: 0.35,
      roughness: 0.18
    });

    const outerGeo = new THREE.OctahedronGeometry(0.32, 0);
    outerGeo.scale(0.68, 1.55, 0.68);
    this.starOuter = new THREE.Mesh(outerGeo, this.starCoreMat);

    const innerGeo = new THREE.OctahedronGeometry(0.32, 0);
    innerGeo.scale(1.42, 0.62, 0.62);
    this.starInner = new THREE.Mesh(innerGeo, this.starCoreMat);

    this.starRingMat = new THREE.MeshBasicMaterial({
      color: this.targetStarColor.clone(),
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringGeoA = new THREE.TorusGeometry(0.56, 0.011, 12, 64);
    const ringGeoB = new THREE.TorusGeometry(0.76, 0.008, 12, 64);
    this.starRingA = new THREE.Mesh(ringGeoA, this.starRingMat);
    this.starRingB = new THREE.Mesh(ringGeoB, this.starRingMat);
    this.starRingA.rotation.x = Math.PI * 0.36;
    this.starRingB.rotation.y = Math.PI * 0.42;

    this.starFlareMat = new THREE.ShaderMaterial({
      vertexShader: STAR_GLOW_VERTEX,
      fragmentShader: STAR_GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uBeat: { value: 0 },
        uColor: { value: this.targetStarColor.clone() }
      }
    });
    this.starFlare = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), this.starFlareMat);

    this.starGroup.add(this.starOuter, this.starInner, this.starRingA, this.starRingB, this.starFlare);
    this.starGroup.position.set(0, 5.4, 0);
    this.group.add(this.starGroup);
  }

  setTheme(themeId: ThemeId): void {
    const palette = THEMES[themeId];
    this.targetStarColor.set(palette.star);
    for (let i = 0; i < this.ornamentItems.length; i += 1) {
      const hex = palette.ornaments[this.ornamentItems[i].colorIndex % palette.ornaments.length];
      this.ornamentTargetColors[i].set(hex);
    }
  }

  update(
    dt: number,
    elapsed: number,
    scatter: number,
    beat: number,
    treble: number,
    cameraQuaternion: THREE.Quaternion
  ): void {
    const smoothT = scatter * scatter * (3 - 2 * scatter);
    const colorLerp = Math.min(1, dt * 3.8);

    let colorsDirty = false;
    for (let i = 0; i < this.ornamentItems.length; i += 1) {
      const item = this.ornamentItems[i];
      this.tmpVec.lerpVectors(item.treePos, item.galaxyPos, smoothT);
      if (smoothT > 0.002 && smoothT < 0.998) {
        const swirl = Math.sin(smoothT * Math.PI) * (1.8 + (item.phase / (Math.PI * 2)) * 1.2);
        const c = Math.cos(swirl);
        const s = Math.sin(swirl);
        const nx = this.tmpVec.x * c - this.tmpVec.z * s;
        const nz = this.tmpVec.x * s + this.tmpVec.z * c;
        this.tmpVec.x = nx;
        this.tmpVec.z = nz;
      }
      if (smoothT > 0.01) {
        this.tmpVec.y += Math.sin(elapsed * 0.8 + item.phase) * 0.25 * smoothT;
      }

      const pulse = 1.0 + beat * 0.25 + Math.sin(elapsed * 2.5 + item.phase) * 0.09;
      const scale = item.baseScale * pulse;
      this.dummy.position.copy(this.tmpVec);
      this.dummy.scale.setScalar(scale);
      this.dummy.rotation.set(elapsed * 0.35 + item.phase, elapsed * 0.55 + item.phase, 0);
      this.dummy.updateMatrix();
      this.ornamentsMesh.setMatrixAt(i, this.dummy.matrix);

      const cur = this.ornamentCurrentColors[i];
      const tgt = this.ornamentTargetColors[i];
      if (Math.abs(cur.r - tgt.r) + Math.abs(cur.g - tgt.g) + Math.abs(cur.b - tgt.b) > 0.002) {
        cur.lerp(tgt, colorLerp);
        this.ornamentsMesh.setColorAt(i, cur);
        colorsDirty = true;
      }
    }
    this.ornamentsMesh.instanceMatrix.needsUpdate = true;
    if (colorsDirty && this.ornamentsMesh.instanceColor) {
      this.ornamentsMesh.instanceColor.needsUpdate = true;
    }
    this.ornamentMat.uniforms.uBeat.value = beat;

    const starY = THREE.MathUtils.lerp(5.4, 6.45, smoothT) + Math.sin(elapsed * 1.8) * 0.07;
    this.starGroup.position.set(0, starY, 0);
    this.starOuter.rotation.y = elapsed * 0.85;
    this.starInner.rotation.y = -elapsed * 1.05;
    this.starRingA.rotation.z = elapsed * 0.65;
    this.starRingB.rotation.x = elapsed * 0.52;

    const starScale = 1.0 + beat * 0.14 + treble * 0.1;
    this.starOuter.scale.setScalar(starScale);
    this.starInner.scale.setScalar(starScale);

    this.starFlare.quaternion.copy(cameraQuaternion);
    this.starFlareMat.uniforms.uTime.value = elapsed;
    this.starFlareMat.uniforms.uBeat.value = beat + treble * 0.45;
    (this.starFlareMat.uniforms.uColor.value as THREE.Color).lerp(this.targetStarColor, colorLerp);
    this.starCoreMat.color.lerp(this.targetStarColor, colorLerp);
    this.starCoreMat.emissive.lerp(this.targetStarColor, colorLerp);
    this.starRingMat.color.lerp(this.targetStarColor, colorLerp);
  }

  dispose(): void {
    this.ornamentsMesh.geometry.dispose();
    this.ornamentMat.dispose();
    this.starOuter.geometry.dispose();
    this.starInner.geometry.dispose();
    this.starRingA.geometry.dispose();
    this.starRingB.geometry.dispose();
    this.starFlare.geometry.dispose();
    this.starCoreMat.dispose();
    this.starRingMat.dispose();
    this.starFlareMat.dispose();
  }
}
