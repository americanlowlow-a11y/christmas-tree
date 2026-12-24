import type { ChristmasScene } from '../scene/ChristmasScene';
import type { AppStore } from '../state/store';
import { THEME_ORDER } from '../config/themes';
import { STYLE_ORDER, type TreeStyleId } from '../config/styles';

export interface InputActions {
  onPhotoClick: (index: number) => void;
  onTreeRipple: () => void;
  onSkyFirework: (ndcX: number, ndcY: number) => void;
  onToggleScatter: () => void;
  onLaunchSalvo: () => void;
  onToggleAudio: () => void;
  onTogglePureMode: () => void;
  onSelectStyle: (styleId: TreeStyleId) => void;
  onCloseOverlays: () => void;
}

export class InputController {
  private downX = 0;
  private downY = 0;
  private isPointerDown = false;
  private lastTapTime = 0;
  private readonly clickThresholdPx = 6;
  private readonly domElement: HTMLElement;

  constructor(
    private readonly scene: ChristmasScene,
    private readonly store: AppStore,
    private readonly actions: InputActions
  ) {
    this.domElement = scene.renderer.domElement;
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.isPointerDown = true;
    this.downX = e.clientX;
    this.downY = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;

    const state = this.store.getState();
    if (
      !state.started ||
      state.cardModalOpen ||
      state.envelopeOpen ||
      state.photoModalOpen ||
      state.activePhotoIndex !== null
    ) {
      return;
    }

    const moveDist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
    // 严格区分拖拽旋转与点击交互，彻底杜绝拖拽松手误触
    if (moveDist > this.clickThresholdPx) return;

    // 点击舞台空白处顺便收起样式选择条
    if (state.stylePickerOpen) {
      this.store.set('stylePickerOpen', false);
    }

    const rect = this.domElement.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    // 1. 优先检测是否点击了发光照片星环中的某张相框
    const photoIdx = this.scene.raycastPhoto(ndcX, ndcY);
    if (photoIdx !== null) {
      this.actions.onPhotoClick(photoIdx);
      return;
    }

    // 2. 双击屏幕任意处快速切换星海绽放 / 引力聚树
    const now = performance.now();
    if (now - this.lastTapTime < 290) {
      this.lastTapTime = 0;
      this.actions.onToggleScatter();
      return;
    }
    this.lastTapTime = now;

    // 3. 单击树身激起金色星光涟漪，单击夜空绽放 3D 烟花
    if (this.scene.tryTriggerTreeRipple(ndcX, ndcY)) {
      this.actions.onTreeRipple();
    } else {
      this.actions.onSkyFirework(ndcX, ndcY);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (e.key === 'Escape') {
        this.actions.onCloseOverlays();
      }
      return;
    }

    if (e.key === 'Escape') {
      this.actions.onCloseOverlays();
      return;
    }

    const state = this.store.getState();
    if (
      !state.started ||
      state.cardModalOpen ||
      state.envelopeOpen ||
      state.photoModalOpen ||
      state.activePhotoIndex !== null
    ) {
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      this.actions.onToggleScatter();
    } else if (e.key === 'f' || e.key === 'F') {
      this.actions.onLaunchSalvo();
    } else if (e.key === 'm' || e.key === 'M') {
      this.actions.onToggleAudio();
    } else if (e.key === 'h' || e.key === 'H') {
      this.actions.onTogglePureMode();
    } else if (e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') {
      const curIdx = STYLE_ORDER.indexOf(state.styleId);
      const step = e.key === 'q' || e.key === 'Q' ? -1 : 1;
      const nextStyle = STYLE_ORDER[(curIdx + step + STYLE_ORDER.length) % STYLE_ORDER.length];
      this.actions.onSelectStyle(nextStyle);
    } else if (e.key >= '1' && e.key <= '5') {
      const idx = Number(e.key) - 1;
      if (THEME_ORDER[idx]) {
        this.store.set('themeId', THEME_ORDER[idx]);
      }
    }
  };

  dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
