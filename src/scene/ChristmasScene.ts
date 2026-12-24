import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { THEMES, type ThemeId } from '../config/themes';
import { TREE_STYLES, type TreeStyleId } from '../config/styles';
import { AURORA_FRAGMENT_SHADER, AURORA_VERTEX_SHADER } from './shaders/treeShaders';
import { ParticleTree } from './ParticleTree';
import { OrnamentsAndStar } from './OrnamentsAndStar';
import { SnowSystem } from './SnowSystem';
import { FireworkSystem } from './FireworkSystem';
import { PhotoRing } from './PhotoRing';

export interface SceneAudioSignal {
  beat: number;
  mid: number;
  treble: number;
}

export class ChristmasScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly photoRing: PhotoRing;
  readonly fireworks: FireworkSystem;

  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly tree: ParticleTree;
  private readonly ornaments: OrnamentsAndStar;
  private readonly snow: SnowSystem;
  private readonly auroraMat: THREE.ShaderMaterial;
  private readonly skyDome: THREE.Mesh;
  private readonly starfieldPoints: THREE.Points;
  private readonly treeHitCollider: THREE.Mesh;

  private readonly targetBgTop = new THREE.Color();
  private readonly targetBgBottom = new THREE.Color();
  private readonly targetAuroraA = new THREE.Color();
  private readonly targetAuroraB = new THREE.Color();
  private targetBloomStrength: number;
  private styleBloomScale: number;
  private lastPortraitMode: boolean;

  private readonly raycaster = new THREE.Raycaster();
  private readonly tmpSpherical = new THREE.Spherical();
  private readonly tmpOffset = new THREE.Vector3();

  private scatterCurrent = 0;
  private scatterTarget = 0;
  private isDragging = false;
  private gestureVelocityYaw = 0;
  private gestureVelocityPitch = 0;

  // FPS 监控动态降级保护
  private useBloom = true;
  private lowFpsStrikes = 0;
  private fpsFrames = 0;
  private fpsElapsed = 0;
  private elapsed = 0;
  private readonly isMobile: boolean;

  constructor(
    container: HTMLElement,
    initialStyle: TreeStyleId,
    initialTheme: ThemeId,
    onFireworkBurst?: () => void
  ) {
    this.isMobile =
      window.matchMedia('(max-width: 768px)').matches ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.65 : 2);

    this.scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.1, 220);
    this.lastPortraitMode = aspect < 0.85;
    const idealZ = this.lastPortraitMode ? THREE.MathUtils.clamp(12.2 / aspect, 19.5, 27.0) : 17.6;
    this.camera.position.set(0, this.lastPortraitMode ? 1.6 : 1.9, idealZ);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    // 轨道阻尼控制器
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 7.5;
    this.controls.maxDistance = 32;
    this.controls.minPolarAngle = Math.PI * 0.16;
    this.controls.maxPolarAngle = Math.PI * 0.72;
    this.controls.target.set(0, aspect < 0.85 ? 0.9 : 1.1, 0);
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.addEventListener('start', () => {
      this.isDragging = true;
    });
    this.controls.addEventListener('end', () => {
      this.isDragging = false;
    });

    // 灯光系统（为晶球与立体圣星提供真实金属高光反射）
    const ambient = new THREE.AmbientLight(0x6d7fa8, 0.75);
    const warmKey = new THREE.PointLight(0xffe1a8, 42, 32, 1.4);
    warmKey.position.set(5, 6.5, 6);
    const coolRim = new THREE.PointLight(0x8bcaff, 28, 30, 1.4);
    coolRim.position.set(-6, 3, -5);
    const starLight = new THREE.PointLight(0xfff1c9, 25, 18, 1.5);
    starLight.position.set(0, 5.5, 0);
    this.scene.add(ambient, warmKey, coolRim, starLight);

    // 流动极光夜空穹顶
    const palette = THEMES[initialTheme];
    this.targetBgTop.set(palette.bgTop);
    this.targetBgBottom.set(palette.bgBottom);
    this.targetAuroraA.set(palette.auroraA);
    this.targetAuroraB.set(palette.auroraB);
    this.targetBloomStrength = palette.bloomStrength;
    this.styleBloomScale = TREE_STYLES[initialStyle].bloomScale;

    this.auroraMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERTEX_SHADER,
      fragmentShader: AURORA_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uBgTop: { value: this.targetBgTop.clone() },
        uBgBottom: { value: this.targetBgBottom.clone() },
        uAuroraA: { value: this.targetAuroraA.clone() },
        uAuroraB: { value: this.targetAuroraB.clone() },
        uBeat: { value: 0 }
      }
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(95, 36, 24), this.auroraMat);
    this.scene.add(this.skyDome);

    // 远景深空星辰
    this.starfieldPoints = this.createStarfield(this.isMobile ? 1200 : 2400);
    this.scene.add(this.starfieldPoints);

    // 核心粒子树、晶球与圣星、飘雪、烟花、发光照片星环
    const particleCount = this.isMobile ? 18000 : 36000;
    const ornamentCount = this.isMobile ? 110 : 180;
    const snowCount = this.isMobile ? 1300 : 2800;

    this.tree = new ParticleTree(particleCount, initialStyle, initialTheme, pixelRatio);
    this.ornaments = new OrnamentsAndStar(ornamentCount, initialStyle, initialTheme);
    this.snow = new SnowSystem(snowCount, pixelRatio);
    this.fireworks = new FireworkSystem(initialTheme, pixelRatio, onFireworkBurst);
    this.photoRing = new PhotoRing(initialTheme);

    this.scene.add(
      this.tree.points,
      this.ornaments.group,
      this.snow.points,
      this.fireworks.points,
      this.photoRing.group
    );

    // 隐形树体圆锥碰撞盒，用于精准捕捉点击树身激起星光涟漪
    const colliderGeo = new THREE.ConeGeometry(3.6, 9.4, 16);
    const colliderMat = new THREE.MeshBasicMaterial({ visible: false });
    this.treeHitCollider = new THREE.Mesh(colliderGeo, colliderMat);
    this.treeHitCollider.position.set(0, 0.5, 0);
    this.scene.add(this.treeHitCollider);

    // 电影级后处理管线：克制光晕避免中心糊白，同时保留星芒辉光
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      palette.bloomStrength,
      0.44,
      0.86
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  private createStarfield(count: number): THREE.Points {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const r = 42 + Math.random() * 44;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i3 + 1] = r * Math.cos(phi);
      positions[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const hue = 0.55 + (Math.random() - 0.5) * 0.25;
      tmp.setHSL(hue, 0.35, 0.72 + Math.random() * 0.25);
      colors[i3] = tmp.r;
      colors[i3 + 1] = tmp.g;
      colors[i3 + 2] = tmp.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.32,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    return new THREE.Points(geo, mat);
  }

  setStyle(styleId: TreeStyleId): void {
    this.styleBloomScale = TREE_STYLES[styleId].bloomScale;
    this.tree.setStyle(styleId);
    this.ornaments.setStyle(styleId);
  }

  setTheme(themeId: ThemeId): void {
    const palette = THEMES[themeId];
    this.targetBgTop.set(palette.bgTop);
    this.targetBgBottom.set(palette.bgBottom);
    this.targetAuroraA.set(palette.auroraA);
    this.targetAuroraB.set(palette.auroraB);
    this.targetBloomStrength = palette.bloomStrength;

    this.tree.setTheme(themeId);
    this.ornaments.setTheme(themeId);
    this.fireworks.setTheme(themeId);
    this.photoRing.setTheme(themeId);
  }

  setScatterTarget(target: number): void {
    this.scatterTarget = THREE.MathUtils.clamp(target, 0, 1);
  }

  applyGestureOrbit(deltaYaw: number, deltaPitch: number): void {
    if (this.isDragging) return;
    this.gestureVelocityYaw = THREE.MathUtils.clamp(this.gestureVelocityYaw + deltaYaw, -3.2, 3.2);
    this.gestureVelocityPitch = THREE.MathUtils.clamp(this.gestureVelocityPitch + deltaPitch, -1.5, 1.5);
  }

  raycastPhoto(ndcX: number, ndcY: number): number | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObjects(this.photoRing.getInteractiveMeshes(), false);
    if (hits.length === 0) return null;
    return this.photoRing.getPhotoIndexFromMesh(hits[0].object);
  }

  tryTriggerTreeRipple(ndcX: number, ndcY: number): boolean {
    if (this.scatterCurrent > 0.45) return false;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObject(this.treeHitCollider, false);
    if (hits.length === 0) return false;
    this.tree.triggerRipple(hits[0].point);
    return true;
  }

  projectSkyPoint(ndcX: number, ndcY: number): THREE.Vector3 {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const dist = 12 + Math.random() * 4;
    const pt = new THREE.Vector3();
    this.raycaster.ray.at(dist, pt);
    pt.y = THREE.MathUtils.clamp(pt.y, 1.6, 8.6);
    return pt;
  }

  getFrontmostPhotoIndex(): number | null {
    return this.photoRing.getFrontmostPhotoIndex(this.camera);
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.65 : 2);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    // 仅当横竖屏状态跨过阈值时自动调整最佳观赏距离，不打断桌面用户滚轮缩放
    const isPortrait = aspect < 0.85;
    if (isPortrait !== this.lastPortraitMode || isPortrait) {
      this.lastPortraitMode = isPortrait;
      const desiredDist = isPortrait ? THREE.MathUtils.clamp(12.2 / aspect, 19.5, 27.0) : 17.6;
      this.controls.target.y = isPortrait ? 0.9 : 1.1;
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(dir, desiredDist);
    }

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.tree.setPixelRatio(pixelRatio);
    this.snow.setPixelRatio(pixelRatio);
    this.fireworks.setPixelRatio(pixelRatio);
  }

  renderFrame(dt: number, audio: SceneAudioSignal, activePhotoIndex: number | null): void {
    const safeDt = Math.max(0, Math.min(dt, 0.05));
    this.elapsed += safeDt;

    // 监测帧率，若长期极低自动降级关闭重型 Bloom 保障流畅录屏
    this.fpsFrames += 1;
    this.fpsElapsed += safeDt;
    if (this.fpsElapsed >= 3.0) {
      const avgFps = this.fpsFrames / this.fpsElapsed;
      if (this.useBloom && avgFps < 18) {
        this.lowFpsStrikes += 1;
        if (this.lowFpsStrikes >= 3) {
          this.useBloom = false;
        }
      } else {
        this.lowFpsStrikes = 0;
      }
      this.fpsFrames = 0;
      this.fpsElapsed = 0;
    }

    // 平滑过渡星海散开状态
    const scatterRate = this.scatterTarget > this.scatterCurrent ? 2.1 : 2.6;
    this.scatterCurrent = THREE.MathUtils.lerp(
      this.scatterCurrent,
      this.scatterTarget,
      Math.min(1, safeDt * scatterRate)
    );
    if (Math.abs(this.scatterCurrent - this.scatterTarget) < 0.0008) {
      this.scatterCurrent = this.scatterTarget;
    }

    // 应用手势全息轨道动量（与鼠标拖拽和平共处）
    if (!this.isDragging && (Math.abs(this.gestureVelocityYaw) > 0.001 || Math.abs(this.gestureVelocityPitch) > 0.001)) {
      this.tmpOffset.copy(this.camera.position).sub(this.controls.target);
      this.tmpSpherical.setFromVector3(this.tmpOffset);
      this.tmpSpherical.theta -= this.gestureVelocityYaw * safeDt;
      this.tmpSpherical.phi = THREE.MathUtils.clamp(
        this.tmpSpherical.phi + this.gestureVelocityPitch * safeDt,
        this.controls.minPolarAngle,
        this.controls.maxPolarAngle
      );
      this.tmpOffset.setFromSpherical(this.tmpSpherical);
      this.camera.position.copy(this.controls.target).add(this.tmpOffset);
      this.gestureVelocityYaw *= Math.pow(0.86, safeDt * 60);
      this.gestureVelocityPitch *= Math.pow(0.84, safeDt * 60);
    }

    this.controls.autoRotateSpeed = this.scatterCurrent > 0.5 ? 0.28 : 0.55;
    this.controls.update();

    // 更新极光夜空渐层
    const colorLerp = Math.min(1, safeDt * 3.5);
    this.auroraMat.uniforms.uTime.value = this.elapsed;
    this.auroraMat.uniforms.uBeat.value = audio.beat;
    (this.auroraMat.uniforms.uBgTop.value as THREE.Color).lerp(this.targetBgTop, colorLerp);
    (this.auroraMat.uniforms.uBgBottom.value as THREE.Color).lerp(this.targetBgBottom, colorLerp);
    (this.auroraMat.uniforms.uAuroraA.value as THREE.Color).lerp(this.targetAuroraA, colorLerp);
    (this.auroraMat.uniforms.uAuroraB.value as THREE.Color).lerp(this.targetAuroraB, colorLerp);

    this.starfieldPoints.rotation.y = this.elapsed * 0.012;

    // 更新粒子树、晶球圣星、飘雪、烟花、照片星环
    this.tree.update(safeDt, this.elapsed, this.scatterCurrent, audio.beat, audio.treble);
    this.ornaments.update(
      safeDt,
      this.elapsed,
      this.scatterCurrent,
      audio.beat,
      audio.treble,
      this.camera.quaternion
    );
    this.snow.update(this.elapsed);
    this.fireworks.update(safeDt);
    this.photoRing.update(
      safeDt,
      this.elapsed,
      this.scatterCurrent,
      audio.beat,
      this.camera.position,
      activePhotoIndex
    );

    if (this.useBloom) {
      this.bloomPass.strength = THREE.MathUtils.lerp(
        this.bloomPass.strength,
        this.targetBloomStrength * this.styleBloomScale + audio.beat * 0.12,
        Math.min(1, safeDt * 6)
      );
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.controls.dispose();
    this.tree.dispose();
    this.ornaments.dispose();
    this.snow.dispose();
    this.fireworks.dispose();
    this.photoRing.dispose();
    this.skyDome.geometry.dispose();
    this.auroraMat.dispose();
    this.starfieldPoints.geometry.dispose();
    (this.starfieldPoints.material as THREE.Material).dispose();
    this.treeHitCollider.geometry.dispose();
    (this.treeHitCollider.material as THREE.Material).dispose();
    this.bloomPass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
