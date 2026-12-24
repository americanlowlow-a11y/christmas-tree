import * as THREE from 'three';
import type { TreeStyleId } from '../config/styles';

/**
 * 确定性伪随机数（保证每次切回同一款式时造型稳定优雅，同时避免每帧波动）
 */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * 在单位尺寸内求心形曲线平面点 (x, z) ∈ [-1, 1]
 */
function sampleHeart2D(theta: number): [number, number] {
  const s = Math.sin(theta);
  const hx = 16 * s * s * s;
  const hy = 13 * Math.cos(theta) - 5 * Math.cos(2 * theta) - 2 * Math.cos(3 * theta) - Math.cos(4 * theta);
  return [hx / 16.5, hy / 16.5];
}

/**
 * 零 GC 就地填充指定样式的粒子坐标与属性（严格约束包围盒半径 <= 3.7、高度 [-4.4, 5.15] 防穿模）
 * layer 编码：0=主树冠, 1=流光丝带/激光骨架, 2=游离星尘, 3=底座魔法阵, 4=纯白积雪帽, 5=赛博频谱环
 */
export function fillStyleParticles(
  styleId: TreeStyleId,
  total: number,
  outPos: Float32Array,
  outParams: Float32Array
): void {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const seedMap: Record<TreeStyleId, number> = {
    lumina: 1024,
    spiral: 2048,
    cyber: 3072,
    snow: 4096,
    heart: 5120
  };
  const rand = createRng(seedMap[styleId]);

  if (styleId === 'lumina') {
    const canopyCount = Math.floor(total * 0.7);
    const ribbonCount = Math.floor(total * 0.16);
    const dustCount = Math.floor(total * 0.08);
    const ringCount = total - canopyCount - ribbonCount - dustCount;
    let idx = 0;

    for (let i = 0; i < canopyCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const t = Math.pow(rand(), 0.86);
      const y = -4.1 + t * 9.15;
      const tierProfile = 1.0 + 0.16 * Math.sin(t * Math.PI * 8.0) * (1.0 - t * 0.35);
      const maxR = (1.0 - t * 0.94) * 3.48 * tierProfile;
      const radial = Math.pow(rand(), 0.46);
      const r = maxR * radial;
      const ang = i * goldenAngle + (rand() - 0.5) * 0.38;
      const droop = -0.22 * radial * (1.0 - t * 0.6);

      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = y + droop;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 0.9 + Math.pow(rand(), 1.8) * 2.45;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 0;
      outParams[i4 + 3] = Math.min(1, radial * 0.85 + rand() * 0.2);
      idx += 1;
    }

    for (let i = 0; i < ribbonCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const strand = i % 2;
      const u = i / ribbonCount;
      const y = -4.0 + u * 9.05;
      const baseR = (1.0 - u * 0.93) * 3.56 + 0.12;
      const ang = u * Math.PI * 2 * 5.4 + strand * Math.PI;
      const thick = (rand() - 0.5) * 0.22;
      outPos[i3] = Math.cos(ang) * (baseR + thick);
      outPos[i3 + 1] = y + (rand() - 0.5) * 0.16;
      outPos[i3 + 2] = Math.sin(ang) * (baseR + thick);

      outParams[i4] = 1.4 + rand() * 2.1;
      outParams[i4 + 1] = u;
      outParams[i4 + 2] = 1;
      outParams[i4 + 3] = rand();
      idx += 1;
    }

    for (let i = 0; i < dustCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const ang = rand() * Math.PI * 2;
      const r = 0.6 + rand() * 3.1;
      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = -4.2 + rand() * 9.4;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.05 + rand() * 1.9;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 2;
      outParams[i4 + 3] = rand();
      idx += 1;
    }

    for (let i = 0; i < ringCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const band = i % 3;
      const r = (band === 0 ? 3.55 : band === 1 ? 4.4 : 5.3) + (rand() - 0.5) * 0.26;
      const ang = rand() * Math.PI * 2;
      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = -4.35 + (rand() - 0.5) * 0.12;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.0 + rand() * 1.5;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 3;
      outParams[i4 + 3] = band / 2;
      idx += 1;
    }
    return;
  }

  if (styleId === 'spiral') {
    // 螺旋星缎：3 条极致丝滑宽幅星河缎带 + 7 层中空悬停星阶光环 + 核心柔雾光柱 + 底座旋涡
    const ribbonMain = Math.floor(total * 0.66);
    const haloTiers = Math.floor(total * 0.18);
    const dustCount = Math.floor(total * 0.1);
    const baseCount = total - ribbonMain - haloTiers - dustCount;
    let idx = 0;

    for (let i = 0; i < ribbonMain; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const strand = i % 3;
      const u = Math.pow(rand(), 0.92);
      const y = -4.05 + u * 9.15;
      const turns = 4.15;
      const centerR = (1.0 - u * 0.93) * 3.4 + 0.12;
      // 宽幅丝带横截面（中间柔光、边缘高亮滚边）
      const bandOffset = (rand() - 0.5) * 2.0; // [-1, 1]
      const widthY = 0.48 * (1.0 - u * 0.65);
      const widthR = 0.26 * (1.0 - u * 0.55);
      const ang = u * Math.PI * 2 * turns + (strand * Math.PI * 2) / 3 + bandOffset * 0.18;
      const r = centerR + Math.cos(bandOffset * Math.PI * 0.5) * widthR;
      const isEdge = Math.abs(bandOffset) > 0.72;

      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = y + bandOffset * widthY;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = isEdge ? 1.55 + rand() * 1.7 : 0.95 + rand() * 1.65;
      outParams[i4 + 1] = u;
      outParams[i4 + 2] = isEdge ? 1 : 0;
      outParams[i4 + 3] = Math.abs(bandOffset);
      idx += 1;
    }

    // 7 层中空悬停星阶圆环
    for (let i = 0; i < haloTiers; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const tier = i % 7;
      const t = (tier + 0.45) / 7.2;
      const y = -3.8 + t * 8.55 + (rand() - 0.5) * 0.08;
      const r = (1.0 - t * 0.9) * 3.28 + (rand() - 0.5) * 0.12;
      const ang = (i / haloTiers) * Math.PI * 2 * 7 + rand() * 0.2;

      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = y;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.2 + rand() * 1.7;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 1;
      outParams[i4 + 3] = t;
      idx += 1;
    }

    for (let i = 0; i < dustCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const ang = rand() * Math.PI * 2;
      const r = 0.25 + rand() * 2.6;
      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = -4.1 + rand() * 9.3;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.0 + rand() * 1.8;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 2;
      outParams[i4 + 3] = rand();
      idx += 1;
    }

    for (let i = 0; i < baseCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const arm = i % 3;
      const u = rand();
      const r = 1.6 + u * 3.5;
      const ang = u * Math.PI * 2.5 + (arm * Math.PI * 2) / 3 + (rand() - 0.5) * 0.18;
      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = -4.35 + (rand() - 0.5) * 0.1;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.1 + rand() * 1.5;
      outParams[i4 + 1] = u;
      outParams[i4 + 2] = 3;
      outParams[i4 + 3] = u;
      idx += 1;
    }
    return;
  }

  if (styleId === 'cyber') {
    // 赛博霓虹：12 层锐利六边形全息科技环 + 6 道贯穿激光棱柱骨架 + 垂直数字流 + 地面六芒星阵
    const hexRings = Math.floor(total * 0.5);
    const struts = Math.floor(total * 0.22);
    const dataStream = Math.floor(total * 0.18);
    const hexagramBase = total - hexRings - struts - dataStream;
    let idx = 0;

    // 12 层六边形全息环（layer = 5 频谱均衡器律动层）
    for (let i = 0; i < hexRings; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const tier = i % 12;
      const t = tier / 11.4;
      const y = -3.95 + t * 8.9;
      const r = (1.0 - t * 0.92) * 3.45 + 0.18;
      const side = Math.floor(rand() * 6);
      const sFrac = rand();
      const twist = tier * 0.13;
      const a0 = (side * Math.PI) / 3 + twist;
      const a1 = ((side + 1) * Math.PI) / 3 + twist;

      const x = THREE.MathUtils.lerp(Math.cos(a0) * r, Math.cos(a1) * r, sFrac);
      const z = THREE.MathUtils.lerp(Math.sin(a0) * r, Math.sin(a1) * r, sFrac);
      const jitter = (rand() - 0.5) * 0.09;

      outPos[i3] = x + jitter;
      outPos[i3 + 1] = y + (rand() - 0.5) * 0.08;
      outPos[i3 + 2] = z + jitter;

      outParams[i4] = 1.2 + rand() * 1.85;
      outParams[i4 + 1] = t; // 按高度同步频谱扫描
      outParams[i4 + 2] = 5; // cyber eq layer
      outParams[i4 + 3] = sFrac;
      idx += 1;
    }

    // 6 道从底部直插顶点的全息棱柱激光骨架 + 内部棱面格栅
    for (let i = 0; i < struts; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const edgeIdx = i % 6;
      const u = rand();
      const y = -4.0 + u * 9.15;
      const r = (1.0 - u * 0.95) * 3.48;
      const ang = (edgeIdx * Math.PI) / 3 + u * 1.48;
      const spread = (rand() - 0.5) * 0.1;

      outPos[i3] = Math.cos(ang) * r + spread;
      outPos[i3 + 1] = y;
      outPos[i3 + 2] = Math.sin(ang) * r + spread;

      outParams[i4] = 1.35 + rand() * 1.9;
      outParams[i4 + 1] = u;
      outParams[i4 + 2] = 1;
      outParams[i4 + 3] = edgeIdx / 5;
      idx += 1;
    }

    // 内部垂直数据星尘柱
    for (let i = 0; i < dataStream; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const t = rand();
      const maxR = (1.0 - t * 0.92) * 3.0;
      const r = Math.sqrt(rand()) * maxR;
      const ang = rand() * Math.PI * 2;
      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = -3.95 + t * 8.95;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 0.95 + rand() * 1.6;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 2;
      outParams[i4 + 3] = t;
      idx += 1;
    }

    // 地面科技六芒星矩阵 + 外切圆环
    for (let i = 0; i < hexagramBase; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      if (i % 3 === 0) {
        const ang = rand() * Math.PI * 2;
        const r = 4.2 + (rand() - 0.5) * 0.14;
        outPos[i3] = Math.cos(ang) * r;
        outPos[i3 + 1] = -4.35;
        outPos[i3 + 2] = Math.sin(ang) * r;
      } else {
        const tri = i % 2;
        const side = Math.floor(rand() * 3);
        const f = rand();
        const baseRot = tri === 0 ? 0 : Math.PI / 3;
        const a0 = baseRot + (side * Math.PI * 2) / 3;
        const a1 = baseRot + ((side + 1) * Math.PI * 2) / 3;
        const r = 4.15;
        outPos[i3] = THREE.MathUtils.lerp(Math.cos(a0) * r, Math.cos(a1) * r, f);
        outPos[i3 + 1] = -4.35;
        outPos[i3 + 2] = THREE.MathUtils.lerp(Math.sin(a0) * r, Math.sin(a1) * r, f);
      }

      outParams[i4] = 1.2 + rand() * 1.4;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 3;
      outParams[i4 + 3] = rand();
      idx += 1;
    }
    return;
  }

  if (styleId === 'snow') {
    // 童话雪松：6 层厚实丰满松树冠 + 专属纯白厚积雪帽（layer = 4）+ 暖光彩灯环 + 柔和雪地光环
    const foliageCount = Math.floor(total * 0.46);
    const snowCapCount = Math.floor(total * 0.28);
    const garlandCount = Math.floor(total * 0.16);
    const baseCount = total - foliageCount - snowCapCount - garlandCount;
    const tiers = 6;
    let idx = 0;

    // 6 层丰满树冠下体
    for (let i = 0; i < foliageCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const tier = Math.floor(Math.pow(rand(), 0.78) * tiers);
      const localU = rand(); // 0=该层底部, 1=该层顶部
      const tierBottomY = -4.05 + (tier / tiers) * 8.4;
      const tierHeight = (9.2 / tiers) * (1.06 - tier * 0.05);
      const tierBottomR = (1.0 - (tier / tiers) * 0.82) * 3.42;
      const tierTopR = tierBottomR * 0.32;

      const y = tierBottomY + localU * tierHeight;
      const maxR = THREE.MathUtils.lerp(tierBottomR, tierTopR, localU);
      const radial = Math.pow(rand(), 0.42);
      const ang = i * goldenAngle + (rand() - 0.5) * 0.45;
      const petalScallop = 1.0 + 0.09 * Math.sin(ang * (7 - Math.floor(tier / 2)));
      const r = maxR * radial * petalScallop;
      const droop = -0.26 * radial * (1.0 - localU * 0.7);

      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = y + droop;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.0 + rand() * 2.2;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 0;
      outParams[i4 + 3] = Math.min(1, 0.35 + radial * 0.65);
      idx += 1;
    }

    // 专属纯白厚积雪覆顶帽（layer = 4）：覆盖每一层松枝的上斜面与蓬松雪檐
    for (let i = 0; i < snowCapCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const tier = Math.floor(Math.pow(rand(), 0.82) * tiers);
      const localU = 0.25 + rand() * 0.75; // 偏向每层中上部表面积雪
      const tierBottomY = -4.05 + (tier / tiers) * 8.4;
      const tierHeight = (9.2 / tiers) * (1.06 - tier * 0.05);
      const tierBottomR = (1.0 - (tier / tiers) * 0.82) * 3.45;
      const tierTopR = tierBottomR * 0.3;

      const ang = rand() * Math.PI * 2;
      const petalScallop = 1.0 + 0.09 * Math.sin(ang * (7 - Math.floor(tier / 2)));
      const surfR = THREE.MathUtils.lerp(tierBottomR, tierTopR, localU) * petalScallop;
      const r = surfR * (0.82 + rand() * 0.21);
      const y = tierBottomY + localU * tierHeight + 0.14 - 0.18 * (1.0 - localU) + (rand() - 0.5) * 0.12;

      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = y;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.3 + rand() * 2.1;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 4; // pure frosted snow cap
      outParams[i4 + 3] = rand();
      idx += 1;
    }

    // 暖光节日灯笼彩灯串（垂挂弧线）
    for (let i = 0; i < garlandCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const u = i / garlandCount;
      const yBase = -3.85 + u * 8.7;
      const ang = u * Math.PI * 2 * 6.0;
      const sag = Math.sin(u * Math.PI * 24.0) * 0.16; // 彩灯垂弧
      const r = (1.0 - u * 0.91) * 3.52 + 0.14;

      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = yBase + sag;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.55 + rand() * 1.9;
      outParams[i4 + 1] = u;
      outParams[i4 + 2] = 1;
      outParams[i4 + 3] = rand();
      idx += 1;
    }

    // 底部柔和雪地与游离雪雾
    for (let i = 0; i < baseCount; i += 1) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      const ang = rand() * Math.PI * 2;
      const r = 1.4 + Math.pow(rand(), 0.7) * 3.6;
      outPos[i3] = Math.cos(ang) * r;
      outPos[i3 + 1] = -4.32 + (rand() - 0.5) * 0.18;
      outPos[i3 + 2] = Math.sin(ang) * r;

      outParams[i4] = 1.15 + rand() * 1.75;
      outParams[i4 + 1] = rand();
      outParams[i4 + 2] = 3;
      outParams[i4 + 3] = rand();
      idx += 1;
    }
    return;
  }

  // styleId === 'heart'：心愿星塔（9 层旋转堆叠 3D 立体发光爱心星环 + 浪漫丝带 + 升腾花瓣雨 + 地面大爱心）
  const heartRings = Math.floor(total * 0.64);
  const ribbons = Math.floor(total * 0.18);
  const petals = Math.floor(total * 0.11);
  const groundHeart = total - heartRings - ribbons - petals;
  const layers = 9;
  let idx = 0;

  for (let i = 0; i < heartRings; i += 1) {
    const i3 = idx * 3;
    const i4 = idx * 4;
    // 越往下层粒子越多，保持饱满对称的金字塔视觉
    const tier = Math.floor(Math.pow(rand(), 0.78) * layers);
    const t = tier / (layers - 0.6);
    const yBase = -3.85 + t * 8.65;
    const scale = (1.0 - t * 0.84) * 3.35 + 0.25;
    const theta = rand() * Math.PI * 2;
    const [hx, hz] = sampleHeart2D(theta);

    // 轮廓致密高光 + 轻微立体厚度填充
    const thickness = 0.86 + Math.pow(rand(), 0.35) * 0.18;
    const lx = hx * scale * thickness;
    const lz = hz * scale * thickness;
    const ly = (rand() - 0.5) * 0.26 * (1.0 - t * 0.45);

    // 每层轻微倾斜并螺旋错角，任意 360° 视角都能看出清晰浪漫的层叠爱心
    const tilt = 0.24;
    const ty = ly * Math.cos(tilt) - lz * Math.sin(tilt);
    const tz = ly * Math.sin(tilt) + lz * Math.cos(tilt);

    const rotY = tier * 0.42;
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);

    outPos[i3] = lx * c - tz * s;
    outPos[i3 + 1] = yBase + ty;
    outPos[i3 + 2] = lx * s + tz * c;

    outParams[i4] = 1.15 + Math.pow(rand(), 1.6) * 2.15;
    outParams[i4 + 1] = t;
    outParams[i4 + 2] = thickness > 0.99 ? 1 : 0;
    outParams[i4 + 3] = Math.min(1, t * 0.65 + rand() * 0.35);
    idx += 1;
  }

  // 双螺旋浪漫流光星带穿行爱心塔间
  for (let i = 0; i < ribbons; i += 1) {
    const i3 = idx * 3;
    const i4 = idx * 4;
    const strand = i % 2;
    const u = i / ribbons;
    const y = -3.95 + u * 8.95;
    const r = (1.0 - u * 0.9) * 3.45 + 0.15;
    const ang = u * Math.PI * 2 * 4.6 + strand * Math.PI;
    outPos[i3] = Math.cos(ang) * r + (rand() - 0.5) * 0.16;
    outPos[i3 + 1] = y + (rand() - 0.5) * 0.14;
    outPos[i3 + 2] = Math.sin(ang) * r + (rand() - 0.5) * 0.16;

    outParams[i4] = 1.4 + rand() * 2.0;
    outParams[i4 + 1] = u;
    outParams[i4 + 2] = 1;
    outParams[i4 + 3] = rand();
    idx += 1;
  }

  // 螺旋升腾星尘花瓣雨
  for (let i = 0; i < petals; i += 1) {
    const i3 = idx * 3;
    const i4 = idx * 4;
    const ang = rand() * Math.PI * 2;
    const r = 0.8 + rand() * 3.1;
    outPos[i3] = Math.cos(ang) * r;
    outPos[i3 + 1] = -4.1 + rand() * 9.3;
    outPos[i3 + 2] = Math.sin(ang) * r;

    outParams[i4] = 1.2 + rand() * 1.9;
    outParams[i4 + 1] = rand();
    outParams[i4 + 2] = 2;
    outParams[i4 + 3] = rand();
    idx += 1;
  }

  // 树底浪漫发光大爱心光环
  for (let i = 0; i < groundHeart; i += 1) {
    const i3 = idx * 3;
    const i4 = idx * 4;
    const theta = (i / groundHeart) * Math.PI * 2;
    const [hx, hz] = sampleHeart2D(theta);
    const scale = i % 2 === 0 ? 4.35 : 3.55;
    outPos[i3] = hx * scale + (rand() - 0.5) * 0.16;
    outPos[i3 + 1] = -4.35 + (rand() - 0.5) * 0.1;
    outPos[i3 + 2] = hz * scale + (rand() - 0.5) * 0.16;

    outParams[i4] = 1.15 + rand() * 1.5;
    outParams[i4 + 1] = rand();
    outParams[i4 + 2] = 3;
    outParams[i4 + 3] = rand();
    idx += 1;
  }
}

/**
 * 为指定样式生成 180 颗水晶宝石挂饰的专属 3D 排布位置
 */
export function generateOrnamentPositions(styleId: TreeStyleId, count: number): THREE.Vector3[] {
  const result: THREE.Vector3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const rand = createRng(9900 + styleId.length * 137 + styleId.charCodeAt(0));

  for (let i = 0; i < count; i += 1) {
    const u = (i + 0.5) / count;
    const t = 0.05 + Math.pow(u, 0.8) * 0.86;

    if (styleId === 'spiral') {
      // 珍珠式精准镶嵌在 3 条星缎中脊线上
      const strand = i % 3;
      const y = -3.9 + t * 8.85;
      const r = (1.0 - t * 0.92) * 3.44 + 0.14;
      const ang = t * Math.PI * 2 * 4.15 + (strand * Math.PI * 2) / 3;
      result.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    } else if (styleId === 'cyber') {
      // 12 层六边形棱角顶点与棱中点能源晶核
      const tier = i % 12;
      const ht = tier / 11.4;
      const y = -3.95 + ht * 8.9;
      const r = (1.0 - ht * 0.92) * 3.48 + 0.18;
      const vertex = Math.floor(i / 12) % 6;
      const ang = (vertex * Math.PI) / 3 + tier * 0.13 + (rand() - 0.5) * 0.14;
      result.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    } else if (styleId === 'snow') {
      // 沿 6 层积雪松枝下缘悬挂温暖糖果灯珠
      const tier = i % 6;
      const tierBottomY = -4.05 + (tier / 6) * 8.4;
      const tierR = (1.0 - (tier / 6) * 0.82) * 3.42;
      const ang = i * goldenAngle + rand() * 0.35;
      result.push(new THREE.Vector3(Math.cos(ang) * tierR, tierBottomY + 0.25 + rand() * 0.35, Math.sin(ang) * tierR));
    } else if (styleId === 'heart') {
      // 沿着 9 层立体发光爱心边缘镶嵌浪漫星钻
      const tier = i % 9;
      const ht = tier / 8.4;
      const yBase = -3.85 + ht * 8.65;
      const scale = (1.0 - ht * 0.84) * 3.35 + 0.25;
      const theta = ((Math.floor(i / 9) * 1.15) % (Math.PI * 2)) + rand() * 0.2;
      const [hx, hz] = sampleHeart2D(theta);
      const lx = hx * scale;
      const lz = hz * scale;
      const tilt = 0.24;
      const ty = -lz * Math.sin(tilt);
      const tz = lz * Math.cos(tilt);
      const rotY = tier * 0.42;
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      result.push(new THREE.Vector3(lx * c - tz * s, yBase + ty, lx * s + tz * c));
    } else {
      // lumina：经典黄金错落排布
      const y = -4.0 + t * 8.85 + (rand() - 0.5) * 0.24;
      const tierWave = 1.0 + 0.14 * Math.sin(t * Math.PI * 8.0);
      const r = (1.0 - t * 0.92) * 3.36 * tierWave * (0.86 + rand() * 0.18);
      const ang = i * goldenAngle + (rand() - 0.5) * 0.65;
      result.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
  }

  return result;
}
