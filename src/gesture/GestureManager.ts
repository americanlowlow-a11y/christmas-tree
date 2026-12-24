import {
  HAND_CONNECTIONS,
  HandGestureStateMachine,
  type HandLandmark,
  type HandPose
} from './handClassifier';
import { MediaPipeHandEngine } from './MediaPipeHandEngine';
import { OfflineFallbackEngine } from './OfflineFallbackEngine';

export interface GestureCallbacks {
  onScatterChange: (scatter: number) => void;
  onOrbitDelta: (deltaYaw: number, deltaPitch: number) => void;
  onPinchStart: () => void;
  onPinchEnd: () => void;
  onStatusChange: (mode: 'idle' | 'mediapipe' | 'fallback', badge: string) => void;
}

export interface GestureStartResult {
  ok: boolean;
  mode: 'mediapipe' | 'fallback' | 'blocked';
  message: string;
}

const POSE_LABELS: Record<HandPose, string> = {
  none: '请伸出手',
  open_palm: '星海绽放',
  closed_fist: '星光聚树',
  pinch: '查看照片',
  neutral: '旋转视角'
};

function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export class GestureManager {
  private readonly mpEngine = new MediaPipeHandEngine();
  private readonly fallbackEngine = new OfflineFallbackEngine();
  private readonly stateMachine = new HandGestureStateMachine(4, 380);

  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement;
  private hudCanvas: HTMLCanvasElement;
  private hudCtx: CanvasRenderingContext2D;
  private mode: 'idle' | 'mediapipe' | 'fallback' = 'idle';
  private running = false;
  private starting = false;
  private sessionSeq = 0;
  private lastProcessMs = 0;
  private skeletonColor = '#ffd97d';
  private pinchActive = false;

  constructor(
    videoEl: HTMLVideoElement,
    hudCanvas: HTMLCanvasElement,
    private readonly callbacks: GestureCallbacks
  ) {
    this.videoEl = videoEl;
    this.hudCanvas = hudCanvas;
    this.hudCtx = hudCanvas.getContext('2d')!;
  }

  setSkeletonColor(color: string): void {
    this.skeletonColor = color;
  }

  isRunning(): boolean {
    return this.running;
  }

  isBusy(): boolean {
    return this.starting;
  }

  async start(): Promise<GestureStartResult> {
    if (this.running) {
      return { ok: true, mode: this.mode === 'fallback' ? 'fallback' : 'mediapipe', message: '手势已开启' };
    }
    if (this.starting) {
      return { ok: false, mode: 'blocked', message: '正在准备隔空手势，请稍候片刻...' };
    }

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      return {
        ok: false,
        mode: 'blocked',
        message:
          '直接打开网页无法使用摄像头哦。请双击文件夹里的「开启满血圣诞树.bat」，就能体验隔空手势啦。'
      };
    }

    this.starting = true;
    const mySession = ++this.sessionSeq;
    let acquiredStream: MediaStream | null = null;

    try {
      acquiredStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });

      // 等待权限期间用户若取消或关闭，立刻释放刚拿到的视频轨
      if (mySession !== this.sessionSeq) {
        stopMediaStream(acquiredStream);
        return { ok: false, mode: 'blocked', message: '已取消开启手势' };
      }

      this.stream = acquiredStream;
      this.videoEl.srcObject = acquiredStream;
      await this.videoEl.play();

      if (mySession !== this.sessionSeq) {
        this.cleanupStream();
        return { ok: false, mode: 'blocked', message: '已取消开启手势' };
      }

      this.stateMachine.reset();
      this.pinchActive = false;

      try {
        this.callbacks.onStatusChange('mediapipe', '准备中');
        await this.mpEngine.init();
        if (mySession !== this.sessionSeq) {
          this.cleanupStream();
          return { ok: false, mode: 'blocked', message: '已取消开启手势' };
        }
        this.mode = 'mediapipe';
        this.running = true;
        this.callbacks.onStatusChange('mediapipe', '手势就绪');
        return { ok: true, mode: 'mediapipe', message: '隔空手势已开启，伸出手掌试试看吧' };
      } catch {
        if (mySession !== this.sessionSeq) {
          this.cleanupStream();
          return { ok: false, mode: 'blocked', message: '已取消开启手势' };
        }
        this.mode = 'fallback';
        this.running = true;
        this.callbacks.onStatusChange('fallback', '基础手势');
        return { ok: true, mode: 'fallback', message: '已开启基础隔空手势，挥手即可旋转圣诞树' };
      }
    } catch {
      stopMediaStream(acquiredStream);
      this.cleanupStream();
      return {
        ok: false,
        mode: 'blocked',
        message: '没有检测到摄像头或未开启权限，用鼠标点击下方按钮，或按空格键也能体验全部特效哦。'
      };
    } finally {
      if (mySession === this.sessionSeq) {
        this.starting = false;
      }
    }
  }

  private cleanupStream(): void {
    stopMediaStream(this.stream);
    this.stream = null;
    this.videoEl.srcObject = null;
  }

  stop(): void {
    this.sessionSeq += 1;
    this.starting = false;
    this.running = false;
    this.mode = 'idle';
    this.stateMachine.reset();
    if (this.pinchActive) {
      this.pinchActive = false;
      this.callbacks.onPinchEnd();
    }
    this.cleanupStream();
    this.hudCtx.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
    this.callbacks.onStatusChange('idle', '待开启');
  }

  tick(nowMs: number): void {
    if (!this.running || this.videoEl.readyState < 2) return;
    if (nowMs - this.lastProcessMs < 42) return;
    this.lastProcessMs = nowMs;

    if (this.mode === 'mediapipe') {
      const det = this.mpEngine.detect(this.videoEl, nowMs);
      if (det.kind === 'skip') return;

      const landmarks = det.landmarks;
      const decision = this.stateMachine.update(landmarks, nowMs);
      this.renderSkeletonHud(landmarks, decision.stablePose);

      if (decision.poseChanged) {
        this.callbacks.onStatusChange('mediapipe', POSE_LABELS[decision.stablePose]);
        if (decision.stablePose === 'open_palm') {
          this.callbacks.onScatterChange(1);
        } else if (decision.stablePose === 'closed_fist') {
          this.callbacks.onScatterChange(0);
        }

        if (decision.stablePose === 'pinch' && !this.pinchActive) {
          this.pinchActive = true;
          this.callbacks.onPinchStart();
        } else if (decision.stablePose !== 'pinch' && this.pinchActive) {
          this.pinchActive = false;
          this.callbacks.onPinchEnd();
        }
      }

      if (landmarks && (Math.abs(decision.deltaX) > 0.004 || Math.abs(decision.deltaY) > 0.004)) {
        this.callbacks.onOrbitDelta(decision.deltaX * 26, decision.deltaY * 10);
      }
    } else if (this.mode === 'fallback') {
      if (this.videoEl.videoWidth <= 0 || this.videoEl.videoHeight <= 0) return;
      const det = this.fallbackEngine.detect(this.videoEl);
      this.renderFallbackHud(det.cx, det.cy, det.pose);
      if (det.pose === 'open_palm') {
        this.callbacks.onScatterChange(1);
        this.callbacks.onStatusChange('fallback', '星海绽放');
      } else if (det.pose === 'closed_fist') {
        this.callbacks.onScatterChange(0);
        this.callbacks.onStatusChange('fallback', '星光聚树');
      } else if (det.pose === 'none') {
        this.callbacks.onStatusChange('fallback', '请伸出手');
      } else {
        this.callbacks.onStatusChange('fallback', '旋转视角');
      }
      if (Math.abs(det.deltaX) > 0.012) {
        this.callbacks.onOrbitDelta(det.deltaX * 24, 0);
      }
    }
  }

  private renderSkeletonHud(landmarks: HandLandmark[] | null, pose: HandPose): void {
    const w = this.hudCanvas.width;
    const h = this.hudCanvas.height;
    const ctx = this.hudCtx;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.scale(-1, 1);
    ctx.globalAlpha = 0.42;
    ctx.drawImage(this.videoEl, -w, 0, w, h);
    ctx.restore();

    if (!landmarks) return;

    ctx.save();
    ctx.strokeStyle = this.skeletonColor;
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.shadowColor = this.skeletonColor;
    ctx.shadowBlur = 10;

    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = landmarks[a];
      const pb = landmarks[b];
      ctx.moveTo((1 - pa.x) * w, pa.y * h);
      ctx.lineTo((1 - pb.x) * w, pb.y * h);
    }
    ctx.stroke();

    for (let i = 0; i < landmarks.length; i += 1) {
      const p = landmarks[i];
      const px = (1 - p.x) * w;
      const py = p.y * h;
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.beginPath();
      ctx.arc(px, py, isTip ? 3.5 : 2.1, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#ffffff' : this.skeletonColor;
      ctx.fill();
    }

    if (pose === 'pinch') {
      const mx = (1 - (landmarks[4].x + landmarks[8].x) * 0.5) * w;
      const my = ((landmarks[4].y + landmarks[8].y) * 0.5) * h;
      ctx.beginPath();
      ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderFallbackHud(cx: number, cy: number, pose: HandPose): void {
    const w = this.hudCanvas.width;
    const h = this.hudCanvas.height;
    const ctx = this.hudCtx;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.scale(-1, 1);
    ctx.globalAlpha = 0.45;
    ctx.drawImage(this.videoEl, -w, 0, w, h);
    ctx.restore();

    if (pose === 'none') return;
    ctx.save();
    ctx.strokeStyle = this.skeletonColor;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = this.skeletonColor;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx * w, cy * h, pose === 'open_palm' ? 24 : 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  dispose(): void {
    this.stop();
    this.mpEngine.dispose();
  }
}
