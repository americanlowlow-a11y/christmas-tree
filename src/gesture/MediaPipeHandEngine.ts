import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { HandLandmark } from './handClassifier';

export type MediaPipeDetectResult =
  | { kind: 'skip' }
  | { kind: 'frame'; landmarks: HandLandmark[] | null };

export class MediaPipeHandEngine {
  private landmarker: HandLandmarker | null = null;
  private initPromise: Promise<void> | null = null;
  private lastVideoTime = -1;
  private lastTimestampMs = 0;
  private disposed = false;

  async init(): Promise<void> {
    if (this.landmarker) return;
    if (this.initPromise) return this.initPromise;

    this.disposed = false;
    this.initPromise = (async () => {
      // 完全同源本地化加载，不请求任何海外 CDN
      const wasmRoot = new URL('./mediapipe/wasm', window.location.href).href.replace(/\/$/, '');
      const modelPath = new URL('./mediapipe/hand_landmarker.task', window.location.href).href;

      const vision = await FilesetResolver.forVisionTasks(wasmRoot);
      let created: HandLandmarker;
      try {
        created = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5
        });
      } catch {
        // GPU 委托不支持时自动降级到 CPU 委托
        created = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'CPU'
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5
        });
      }

      if (this.disposed) {
        created.close();
        return;
      }
      this.landmarker = created;
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number): MediaPipeDetectResult {
    if (
      !this.landmarker ||
      video.readyState < 2 ||
      video.videoWidth <= 0 ||
      video.videoHeight <= 0
    ) {
      return { kind: 'skip' };
    }
    // 摄像头尚未产生新帧时跳过，绝不伪造“画面无手”击穿防抖
    if (video.currentTime === this.lastVideoTime) {
      return { kind: 'skip' };
    }
    this.lastVideoTime = video.currentTime;

    const monoTs = Math.max(Math.floor(timestampMs), this.lastTimestampMs + 1);
    this.lastTimestampMs = monoTs;

    try {
      const result = this.landmarker.detectForVideo(video, monoTs);
      const hand = result.landmarks?.[0];
      if (!hand || hand.length < 21) {
        return { kind: 'frame', landmarks: null };
      }
      return { kind: 'frame', landmarks: hand };
    } catch {
      return { kind: 'skip' };
    }
  }

  dispose(): void {
    this.disposed = true;
    this.lastVideoTime = -1;
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
