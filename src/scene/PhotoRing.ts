import * as THREE from 'three';
import { THEMES, type ThemeId } from '../config/themes';

export interface PhotoMemory {
  id: string;
  caption: string;
  previewUrl: string;
  isDefault: boolean;
}

interface PhotoSlot {
  memory: PhotoMemory;
  group: THREE.Group;
  planeMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  borderLine: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  texture: THREE.CanvasTexture;
  orbitAngle: number;
  orbitY: number;
  orbitRadius: number;
  galaxyPos: THREE.Vector3;
  phase: number;
}

const MAX_PHOTOS = 12;

interface DefaultCardSpec {
  title: string;
  subtitle: string;
  caption: string;
  c1: string;
  c2: string;
  accent: string;
  icon: 'star' | 'tree' | 'snow' | 'bell' | 'gift' | 'moon';
}

const DEFAULT_CARDS: DefaultCardSpec[] = [
  {
    title: '平安夜星愿',
    subtitle: 'CHRISTMAS EVE',
    caption: '这一刻的漫天星辉，愿与你共享',
    c1: '#101d3b',
    c2: '#2d1c3d',
    accent: '#ffd87a',
    icon: 'star'
  },
  {
    title: '冬日极光森林',
    subtitle: 'AURORA NIGHT',
    caption: '在雪落无声的夜里，点亮温暖微光',
    c1: '#072235',
    c2: '#164552',
    accent: '#7df5e0',
    icon: 'tree'
  },
  {
    title: '雪落满人间',
    subtitle: 'FIRST SNOW',
    caption: '每一片落雪，都是冬日写给你的诗',
    c1: '#1a1d3a',
    c2: '#3a2c54',
    accent: '#b9dcff',
    icon: 'snow'
  },
  {
    title: '金色雪橇铃',
    subtitle: 'JINGLE BELLS',
    caption: '听见钟声响起时，所有愿望都会发芽',
    c1: '#2e161d',
    c2: '#522229',
    accent: '#ffcf70',
    icon: 'bell'
  },
  {
    title: '岁末好礼',
    subtitle: 'WARM WISHES',
    caption: '把一整年的温柔，打包成今晚的惊喜',
    c1: '#122921',
    c2: '#2a4a38',
    accent: '#ff969e',
    icon: 'gift'
  },
  {
    title: '星河长明',
    subtitle: 'SHINING YEAR',
    caption: '点击下方“照片”按钮，可换成你的专属回忆',
    c1: '#1f1233',
    c2: '#421d4f',
    accent: '#ffa3cb',
    icon: 'moon'
  }
];

function drawDefaultArtwork(spec: DefaultCardSpec): { texture: THREE.CanvasTexture; previewUrl: string } {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, spec.c1);
  grad.addColorStop(1, spec.c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 背景柔光星云
  const rad = ctx.createRadialGradient(size * 0.5, size * 0.42, 18, size * 0.5, size * 0.42, size * 0.46);
  rad.addColorStop(0, `${spec.accent}44`);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // 点缀星辰
  for (let i = 0; i < 42; i += 1) {
    const x = ((i * 97 + 31) % 460) + 26;
    const y = ((i * 61 + 47) % 340) + 26;
    const r = (i % 3) + 1.1;
    ctx.fillStyle = i % 4 === 0 ? spec.accent : 'rgba(255,255,255,0.68)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 居中矢量节日图案
  ctx.save();
  ctx.translate(size * 0.5, size * 0.41);
  ctx.strokeStyle = spec.accent;
  ctx.fillStyle = spec.accent;
  ctx.lineWidth = 5;
  ctx.shadowColor = spec.accent;
  ctx.shadowBlur = 22;

  if (spec.icon === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? 74 : 24;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (spec.icon === 'tree') {
    const layers = [
      { y: -76, w: 32, h: 42 },
      { y: -42, w: 54, h: 52 },
      { y: 0, w: 76, h: 64 }
    ];
    for (const l of layers) {
      ctx.beginPath();
      ctx.moveTo(0, l.y);
      ctx.lineTo(l.w, l.y + l.h);
      ctx.lineTo(-l.w, l.y + l.h);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.fillRect(-10, 66, 20, 22);
  } else if (spec.icon === 'snow') {
    for (let i = 0; i < 6; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -72);
      ctx.moveTo(0, -44);
      ctx.lineTo(18, -58);
      ctx.moveTo(0, -44);
      ctx.lineTo(-18, -58);
      ctx.stroke();
      ctx.restore();
    }
  } else if (spec.icon === 'bell') {
    ctx.beginPath();
    ctx.arc(0, -16, 46, Math.PI, 0);
    ctx.lineTo(58, 44);
    ctx.lineTo(-58, 44);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 54, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.icon === 'gift') {
    ctx.strokeRect(-52, -32, 104, 88);
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.lineTo(0, 56);
    ctx.moveTo(-52, 8);
    ctx.lineTo(52, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-18, -46, 16, 0, Math.PI * 2);
    ctx.arc(18, -46, 16, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0.35, Math.PI * 1.65);
    ctx.arc(22, -8, 44, Math.PI * 1.55, 0.45, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 底部胶片文字与鎏金内边框
  ctx.strokeStyle = `${spec.accent}aa`;
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 32px "Microsoft YaHei", "PingFang SC", serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.title, size * 0.5, size * 0.77);

  ctx.fillStyle = spec.accent;
  ctx.font = '500 15px Georgia, serif';
  ctx.fillText(spec.subtitle, size * 0.5, size * 0.845);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return { texture, previewUrl: canvas.toDataURL('image/jpeg', 0.9) };
}

async function loadPhotoFileToTextures(
  file: File
): Promise<{ texture: THREE.CanvasTexture; previewUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片解码失败'));
      el.src = objectUrl;
    });

    // 1. 生成 512x512 3D 相框纹理（居中裁剪 + 精致拍立得暖金描边）
    const texSize = 512;
    const canvas = document.createElement('canvas');
    canvas.width = texSize;
    canvas.height = texSize;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0d101c';
    ctx.fillRect(0, 0, texSize, texSize);

    const pad = 22;
    const drawArea = texSize - pad * 2;
    const scale = Math.max(drawArea / img.naturalWidth, drawArea / img.naturalHeight);
    const sw = drawArea / scale;
    const sh = drawArea / scale;
    const sx = (img.naturalWidth - sw) / 2;
    const sy = (img.naturalHeight - sh) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, drawArea, drawArea, 14);
    ctx.clip();
    ctx.drawImage(img, sx, sy, sw, sh, pad, pad, drawArea, drawArea);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 232, 180, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(pad - 2, pad - 2, drawArea + 4, drawArea + 4, 16);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    // 2. 生成高清灯箱预览图（限制最长边 1280px 防大图爆内存）
    const maxEdge = 1280;
    const ratio = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const pw = Math.max(1, Math.round(img.naturalWidth * ratio));
    const ph = Math.max(1, Math.round(img.naturalHeight * ratio));
    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = pw;
    previewCanvas.height = ph;
    const pCtx = previewCanvas.getContext('2d')!;
    pCtx.drawImage(img, 0, 0, pw, ph);
    const previewUrl = previewCanvas.toDataURL('image/jpeg', 0.9);

    return { texture, previewUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export class PhotoRing {
  readonly group = new THREE.Group();
  private slots: PhotoSlot[] = [];
  private readonly planeGeo = new THREE.PlaneGeometry(1.36, 1.36);
  private readonly borderGeo: THREE.BufferGeometry;
  private borderColor = new THREE.Color();
  private targetBorderColor = new THREE.Color();
  private readonly tmpWorld = new THREE.Vector3();
  private readonly tmpNdc = new THREE.Vector3();
  private uidCounter = 1;

  constructor(initialTheme: ThemeId) {
    this.borderColor.set(THEMES[initialTheme].star);
    this.targetBorderColor.copy(this.borderColor);

    const half = 0.71;
    const pts = [
      new THREE.Vector3(-half, -half, 0.01),
      new THREE.Vector3(half, -half, 0.01),
      new THREE.Vector3(half, half, 0.01),
      new THREE.Vector3(-half, half, 0.01)
    ];
    this.borderGeo = new THREE.BufferGeometry().setFromPoints(pts);

    this.resetToDefaults();
  }

  setTheme(themeId: ThemeId): void {
    this.targetBorderColor.set(THEMES[themeId].star);
  }

  getMemories(): PhotoMemory[] {
    return this.slots.map((s) => s.memory);
  }

  getInteractiveMeshes(): THREE.Object3D[] {
    return this.slots.map((s) => s.planeMesh);
  }

  getPhotoIndexFromMesh(mesh: THREE.Object3D): number | null {
    const idx = this.slots.findIndex((s) => s.planeMesh === mesh);
    return idx >= 0 ? idx : null;
  }

  updateCaption(index: number, caption: string): void {
    const slot = this.slots[index];
    if (!slot) return;
    slot.memory.caption = caption.trim().slice(0, 80);
  }

  resetToDefaults(): void {
    this.clearSlots();
    for (const spec of DEFAULT_CARDS) {
      const { texture, previewUrl } = drawDefaultArtwork(spec);
      this.appendSlot(
        {
          id: `default-${this.uidCounter++}`,
          caption: spec.caption,
          previewUrl,
          isDefault: true
        },
        texture
      );
    }
    this.relayoutOrbit();
  }

  async addUserFiles(files: FileList | File[]): Promise<{ added: number; total: number; capped: boolean }> {
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      return { added: 0, total: this.slots.length, capped: false };
    }

    const allDefaults = this.slots.length > 0 && this.slots.every((s) => s.memory.isDefault);
    const availableCapacity = allDefaults ? MAX_PHOTOS : Math.max(0, MAX_PHOTOS - this.slots.length);
    if (availableCapacity === 0) {
      return { added: 0, total: this.slots.length, capped: true };
    }

    const decoded: Array<{ texture: THREE.CanvasTexture; previewUrl: string; caption: string }> = [];
    let capped = false;
    for (const file of imageFiles) {
      if (decoded.length >= availableCapacity) {
        capped = true;
        break;
      }
      try {
        const { texture, previewUrl } = await loadPhotoFileToTextures(file);
        const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 32);
        decoded.push({
          texture,
          previewUrl,
          caption: baseName || '温暖圣诞回忆'
        });
      } catch {
        // 单张损坏图片跳过，绝不清空原有星环
      }
    }

    if (decoded.length === 0) {
      return { added: 0, total: this.slots.length, capped: false };
    }

    // 确认至少有 1 张有效图片解码成功后，才替换默认示例卡片
    if (allDefaults) {
      this.clearSlots();
    }

    for (const item of decoded) {
      this.appendSlot(
        {
          id: `user-${this.uidCounter++}`,
          caption: item.caption,
          previewUrl: item.previewUrl,
          isDefault: false
        },
        item.texture
      );
    }
    this.relayoutOrbit();
    return { added: decoded.length, total: this.slots.length, capped };
  }

  removePhoto(index: number): void {
    const slot = this.slots[index];
    if (!slot) return;
    this.group.remove(slot.group);
    slot.texture.dispose();
    slot.planeMesh.material.dispose();
    slot.borderLine.material.dispose();
    this.slots.splice(index, 1);
    if (this.slots.length === 0) {
      this.resetToDefaults();
    } else {
      this.relayoutOrbit();
    }
  }

  private clearSlots(): void {
    for (const slot of this.slots) {
      this.group.remove(slot.group);
      slot.texture.dispose();
      slot.planeMesh.material.dispose();
      slot.borderLine.material.dispose();
    }
    this.slots = [];
  }

  private appendSlot(memory: PhotoMemory, texture: THREE.CanvasTexture): void {
    // 略压低照片自身乘法颜色，避免被 Bloom 阈值过曝糊白；由外发光鎏金边框提供星辉质感
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      color: new THREE.Color(0xd2d2d2),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96
    });
    const planeMesh = new THREE.Mesh(this.planeGeo, mat);

    const borderMat = new THREE.LineBasicMaterial({
      color: this.borderColor.clone(),
      transparent: true,
      opacity: 0.9
    });
    const borderLine = new THREE.LineLoop(this.borderGeo, borderMat);

    const holder = new THREE.Group();
    holder.add(planeMesh, borderLine);
    this.group.add(holder);

    this.slots.push({
      memory,
      group: holder,
      planeMesh,
      borderLine,
      texture,
      orbitAngle: 0,
      orbitY: 0,
      orbitRadius: 4.5,
      galaxyPos: new THREE.Vector3(),
      phase: Math.random() * Math.PI * 2
    });
  }

  private relayoutOrbit(): void {
    const count = this.slots.length;
    for (let i = 0; i < count; i += 1) {
      const slot = this.slots[i];
      const frac = i / Math.max(1, count);
      slot.orbitAngle = frac * Math.PI * 2;
      // 沿树身中下部优雅错落螺旋排布
      slot.orbitY = -1.9 + ((i % 3) - 1) * 1.45 + Math.sin(frac * Math.PI * 2) * 0.45;
      slot.orbitRadius = 4.35 + (i % 2) * 0.55;

      // 星海散开时，相框舒展为壮观的环绕画廊圈
      const gRadius = 6.8 + (i % 2) * 1.1;
      slot.galaxyPos.set(
        Math.cos(slot.orbitAngle) * gRadius,
        0.5 + Math.sin(frac * Math.PI * 4) * 1.7,
        Math.sin(slot.orbitAngle) * gRadius
      );
    }
  }

  /**
   * 找出镜头视野中最靠近画面中央的前景照片索引（供手势“隔空捏合抓照片”使用）
   */
  getFrontmostPhotoIndex(camera: THREE.Camera): number | null {
    if (this.slots.length === 0) return null;
    let bestIdx: number | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      slot.group.getWorldPosition(this.tmpWorld);
      this.tmpNdc.copy(this.tmpWorld).project(camera);
      if (this.tmpNdc.z > 1 || this.tmpNdc.z < -1) continue;
      const centerDist = Math.hypot(this.tmpNdc.x, this.tmpNdc.y);
      const camDist = this.tmpWorld.distanceTo(camera.position);
      const score = centerDist * 2.2 + camDist * 0.05;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx ?? 0;
  }

  update(
    dt: number,
    elapsed: number,
    scatter: number,
    beat: number,
    cameraPosition: THREE.Vector3,
    highlightedIndex: number | null
  ): void {
    const smoothT = scatter * scatter * (3 - 2 * scatter);
    const colorLerp = Math.min(1, dt * 3.8);
    this.borderColor.lerp(this.targetBorderColor, colorLerp);

    const orbitSpin = elapsed * 0.16;

    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      const ang = slot.orbitAngle + orbitSpin;
      const treeX = Math.cos(ang) * slot.orbitRadius;
      const treeZ = Math.sin(ang) * slot.orbitRadius;
      const treeY = slot.orbitY + Math.sin(elapsed * 1.2 + slot.phase) * 0.16;

      const galAng = slot.orbitAngle + orbitSpin * 0.65;
      const galR = Math.hypot(slot.galaxyPos.x, slot.galaxyPos.z);
      const galX = Math.cos(galAng) * galR;
      const galZ = Math.sin(galAng) * galR;
      const galY = slot.galaxyPos.y + Math.sin(elapsed * 0.9 + slot.phase) * 0.22;

      slot.group.position.set(
        THREE.MathUtils.lerp(treeX, galX, smoothT),
        THREE.MathUtils.lerp(treeY, galY, smoothT),
        THREE.MathUtils.lerp(treeZ, galZ, smoothT)
      );

      // 相框轻柔面向观众，保留优雅漂浮摆动
      slot.group.lookAt(cameraPosition);
      slot.group.rotation.z += Math.sin(elapsed * 0.8 + slot.phase) * 0.05;

      const isActive = highlightedIndex === i;
      const targetScale = (isActive ? 1.24 : 1.0) * (1.0 + beat * 0.05) * THREE.MathUtils.lerp(1.0, 1.16, smoothT);
      slot.group.scale.setScalar(targetScale);
      slot.borderLine.material.color.copy(this.borderColor);
      slot.borderLine.material.opacity = isActive ? 1.0 : 0.72 + beat * 0.25;
    }
  }

  dispose(): void {
    this.clearSlots();
    this.planeGeo.dispose();
    this.borderGeo.dispose();
  }
}
