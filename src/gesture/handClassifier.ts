export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export type HandPose = 'none' | 'open_palm' | 'closed_fist' | 'pinch' | 'neutral';

export interface GestureFrameDecision {
  rawPose: HandPose;
  stablePose: HandPose;
  poseChanged: boolean;
  /** 手掌中心归一化坐标（已镜像，0=左 1=右） */
  palmX: number;
  palmY: number;
  /** 相比上一帧的平滑移动速度 */
  deltaX: number;
  deltaY: number;
  pinchRatio: number;
}

export const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

function dist2D(a: HandLandmark, b: HandLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * 纯几何分类 21 点手部骨骼手势（对距离和缩放具备尺度不变性）
 */
export function classifyHandLandmarks(landmarks: HandLandmark[]): {
  pose: HandPose;
  pinchRatio: number;
  extendedCount: number;
  palmX: number;
  palmY: number;
} {
  if (!landmarks || landmarks.length < 21) {
    return { pose: 'none', pinchRatio: 1, extendedCount: 0, palmX: 0.5, palmY: 0.5 };
  }

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmSize = Math.max(0.04, dist2D(wrist, middleMcp));

  // 四指伸展判定（指尖到腕部距离 > 第二指节到腕部距离 * 1.15）
  const fingerPairs: Array<[number, number]> = [
    [8, 6],   // 食指
    [12, 10], // 中指
    [16, 14], // 无名指
    [20, 18]  // 小指
  ];
  let fourExtended = 0;
  let otherThreeExtended = 0;
  for (let i = 0; i < fingerPairs.length; i += 1) {
    const [tipIdx, pipIdx] = fingerPairs[i];
    const dTip = dist2D(landmarks[tipIdx], wrist);
    const dPip = dist2D(landmarks[pipIdx], wrist);
    if (dTip > dPip * 1.15) {
      fourExtended += 1;
      if (i > 0) otherThreeExtended += 1;
    }
  }

  // 拇指伸展判定（指尖 4 远离小指掌骨根部 17）
  const thumbExtended = dist2D(landmarks[4], landmarks[17]) > dist2D(landmarks[3], landmarks[17]) * 1.12;
  const extendedCount = fourExtended + (thumbExtended ? 1 : 0);

  // 拇指 4 与食指 8 捏合比例
  const pinchRatio = dist2D(landmarks[4], landmarks[8]) / palmSize;

  let pose: HandPose = 'neutral';
  if (pinchRatio < 0.36 && otherThreeExtended >= 1) {
    pose = 'pinch';
  } else if (extendedCount >= 4 && fourExtended >= 3) {
    pose = 'open_palm';
  } else if (fourExtended === 0 && !thumbExtended) {
    pose = 'closed_fist';
  } else if (fourExtended === 0 && pinchRatio < 0.48) {
    pose = 'closed_fist';
  }

  // 镜像 X 坐标，使屏幕左右移动与用户直觉完全一致
  const palmX = 1 - (wrist.x * 0.35 + middleMcp.x * 0.65);
  const palmY = wrist.y * 0.35 + middleMcp.y * 0.65;

  return { pose, pinchRatio, extendedCount, palmX, palmY };
}

/**
 * 带连续帧确认与冷却期的手势防抖状态机
 */
export class HandGestureStateMachine {
  private stablePose: HandPose = 'none';
  private candidatePose: HandPose = 'none';
  private candidateFrames = 0;
  private lastSwitchMs = -9999;

  private hasPrevPalm = false;
  private smoothPalmX = 0.5;
  private smoothPalmY = 0.5;

  constructor(
    private readonly confirmFrames = 4,
    private readonly cooldownMs = 420
  ) {}

  reset(): void {
    this.stablePose = 'none';
    this.candidatePose = 'none';
    this.candidateFrames = 0;
    this.hasPrevPalm = false;
  }

  update(landmarks: HandLandmark[] | null, nowMs: number): GestureFrameDecision {
    if (!landmarks || landmarks.length < 21) {
      this.hasPrevPalm = false;
      if (this.stablePose !== 'none') {
        if (this.candidatePose === 'none') {
          this.candidateFrames += 1;
        } else {
          this.candidatePose = 'none';
          this.candidateFrames = 1;
        }
        if (this.candidateFrames >= this.confirmFrames) {
          this.stablePose = 'none';
          this.candidatePose = 'none';
          this.candidateFrames = 0;
          return {
            rawPose: 'none',
            stablePose: 'none',
            poseChanged: true,
            palmX: this.smoothPalmX,
            palmY: this.smoothPalmY,
            deltaX: 0,
            deltaY: 0,
            pinchRatio: 1
          };
        }
      } else {
        this.candidatePose = 'none';
        this.candidateFrames = 0;
      }
      return {
        rawPose: 'none',
        stablePose: this.stablePose,
        poseChanged: false,
        palmX: this.smoothPalmX,
        palmY: this.smoothPalmY,
        deltaX: 0,
        deltaY: 0,
        pinchRatio: 1
      };
    }

    const { pose: rawPose, pinchRatio, palmX, palmY } = classifyHandLandmarks(landmarks);

    // 指数平滑手掌坐标与速度
    let deltaX = 0;
    let deltaY = 0;
    if (!this.hasPrevPalm) {
      this.smoothPalmX = palmX;
      this.smoothPalmY = palmY;
      this.hasPrevPalm = true;
    } else {
      const nextX = this.smoothPalmX * 0.62 + palmX * 0.38;
      const nextY = this.smoothPalmY * 0.62 + palmY * 0.38;
      deltaX = nextX - this.smoothPalmX;
      deltaY = nextY - this.smoothPalmY;
      this.smoothPalmX = nextX;
      this.smoothPalmY = nextY;
    }

    let poseChanged = false;
    if (rawPose === this.candidatePose) {
      this.candidateFrames += 1;
    } else {
      this.candidatePose = rawPose;
      this.candidateFrames = 1;
    }

    if (
      this.candidatePose !== this.stablePose &&
      this.candidateFrames >= this.confirmFrames &&
      nowMs - this.lastSwitchMs >= this.cooldownMs
    ) {
      this.stablePose = this.candidatePose;
      this.lastSwitchMs = nowMs;
      poseChanged = true;
    }

    return {
      rawPose,
      stablePose: this.stablePose,
      poseChanged,
      palmX: this.smoothPalmX,
      palmY: this.smoothPalmY,
      deltaX,
      deltaY,
      pinchRatio
    };
  }
}
