import type { HandPose } from './handClassifier';

export interface FallbackDetection {
  pose: HandPose;
  cx: number;
  cy: number;
  deltaX: number;
  areaRatio: number;
}

/**
 * 零依赖轻量离线兜底手势引擎（仅当 MediaPipe WASM 极端环境不可用时自动接管）
 */
export class OfflineFallbackEngine {
  private readonly width = 128;
  private readonly height = 96;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private prevCx = 0.5;
  private hasPrev = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
  }

  detect(video: HTMLVideoElement): FallbackDetection {
    this.ctx.drawImage(video, 0, 0, this.width, this.height);
    const data = this.ctx.getImageData(0, 0, this.width, this.height).data;

    let count = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = this.width;
    let maxX = 0;
    let minY = this.height;
    let maxY = 0;

    for (let y = 0; y < this.height; y += 2) {
      for (let x = 0; x < this.width; x += 2) {
        const i = (y * this.width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        // YCbCr 通用肤色检测
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        if (r > 70 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 175) {
          count += 1;
          sumX += x;
          sumY += y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const sampledTotal = (this.width / 2) * (this.height / 2);
    const areaRatio = count / sampledTotal;
    if (areaRatio < 0.025) {
      this.hasPrev = false;
      return { pose: 'none', cx: 0.5, cy: 0.5, deltaX: 0, areaRatio };
    }

    const cx = 1 - sumX / count / this.width;
    const cy = sumY / count / this.height;
    const bboxArea = Math.max(1, ((maxX - minX) * (maxY - minY)) / 4);
    const fillRatio = count / bboxArea;

    const deltaX = this.hasPrev ? cx - this.prevCx : 0;
    this.prevCx = cx;
    this.hasPrev = true;

    let pose: HandPose = 'neutral';
    if (areaRatio > 0.14 && fillRatio < 0.62) {
      pose = 'open_palm';
    } else if (areaRatio > 0.045 && areaRatio < 0.13 && fillRatio >= 0.62) {
      pose = 'closed_fist';
    }

    return { pose, cx, cy, deltaX, areaRatio };
  }
}
