import { THEME_ORDER, THEMES, type ThemeId } from '../config/themes';
import { STYLE_ORDER, TREE_STYLES, type TreeStyleId } from '../config/styles';
import { CHRISTMAS_TRACKS } from '../audio/melodies';
import { encodeShareHash, type AppStore } from '../state/store';
import type { PhotoRing } from '../scene/PhotoRing';

interface SvgNodeSpec {
  tag: 'path' | 'circle' | 'polygon';
  attrs: Record<string, string>;
}

const STYLE_SVG_NODES: Record<TreeStyleId, SvgNodeSpec[]> = {
  lumina: [
    { tag: 'path', attrs: { d: 'M12 3 6.5 11h3.2L5 18h14l-4.7-7h3.2L12 3Z', 'stroke-linejoin': 'round' } },
    { tag: 'path', attrs: { d: 'M12 18v3', 'stroke-linecap': 'round' } }
  ],
  spiral: [
    { tag: 'path', attrs: { d: 'M12 3c4 2 4 5 0 6.5s-5 4 0 5.5 6 4 0 6', 'stroke-linecap': 'round' } },
    { tag: 'circle', attrs: { cx: '12', cy: '3', r: '1.3' } }
  ],
  cyber: [
    { tag: 'polygon', attrs: { points: '12 2.5 19.5 6.8 19.5 15.2 12 19.5 4.5 15.2 4.5 6.8', 'stroke-linejoin': 'round' } },
    { tag: 'path', attrs: { d: 'M12 2.5v17M4.5 6.8l15 8.4M19.5 6.8l-15 8.4', opacity: '0.65' } }
  ],
  snow: [
    { tag: 'path', attrs: { d: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9', 'stroke-linecap': 'round' } },
    { tag: 'circle', attrs: { cx: '12', cy: '12', r: '2.2' } }
  ],
  heart: [
    { tag: 'path', attrs: { d: 'M12 20.5s-7.5-4.8-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 3.1c0 5.4-7.5 10.2-7.5 10.2Z', 'stroke-linejoin': 'round' } }
  ]
};

export interface OverlayHandlers {
  onStartExperience: () => void;
  onToggleMusic: () => void;
  onNextTrack: () => void;
  onUploadAudio: (file: File) => void;
  onToggleScatter: () => void;
  onLaunchFireworks: () => void;
  onToggleGesture: () => void;
  onSelectStyle: (styleId: TreeStyleId) => void;
  onUploadPhotos: (files: FileList) => Promise<void>;
  onResetPhotos: () => void;
  onRemovePhoto: (index: number) => void;
}

export class OverlayUI {
  private readonly splashEl = document.getElementById('splash-overlay')!;
  private readonly dockEl = document.getElementById('control-dock')!;
  private readonly exitPureBtn = document.getElementById('btn-exit-pure')!;
  private readonly trackPill = document.getElementById('track-pill')!;
  private readonly trackPillName = document.getElementById('track-pill-name')!;

  private readonly greetingTitle = document.getElementById('greeting-title')!;
  private readonly greetingMessage = document.getElementById('greeting-message')!;
  private readonly greetingSignature = document.getElementById('greeting-signature')!;

  private readonly btnMusicToggle = document.getElementById('btn-music-toggle')!;
  private readonly labelMusic = document.getElementById('label-music')!;
  private readonly btnScatter = document.getElementById('btn-scatter')!;
  private readonly labelScatter = document.getElementById('label-scatter')!;
  private readonly btnGesture = document.getElementById('btn-gesture')!;
  private readonly labelGesture = document.getElementById('label-gesture')!;

  private readonly gestureHud = document.getElementById('gesture-hud')!;
  private readonly gestureBadge = document.getElementById('gesture-status-badge')!;
  private readonly btnStylePicker = document.getElementById('btn-style-picker')!;
  private readonly stylePickerTray = document.getElementById('style-picker-tray')!;
  private readonly swatchesRoot = document.getElementById('theme-swatches')!;

  private readonly photoMgrModal = document.getElementById('photo-manager-modal')!;
  private readonly photoThumbGrid = document.getElementById('photo-thumb-grid')!;
  private readonly photoFileInput = document.getElementById('input-photo-files') as HTMLInputElement;
  private readonly audioFileInput = document.getElementById('input-audio-file') as HTMLInputElement;

  private readonly lightboxModal = document.getElementById('photo-lightbox')!;
  private readonly lightboxImg = document.getElementById('lightbox-img') as HTMLImageElement;
  private readonly lightboxCaptionInput = document.getElementById('lightbox-caption-input') as HTMLInputElement;
  private readonly lightboxCounter = document.getElementById('lightbox-counter')!;

  private readonly envelopeModal = document.getElementById('envelope-modal')!;
  private readonly envelopeTitle = document.getElementById('envelope-title')!;
  private readonly envelopeMessage = document.getElementById('envelope-message')!;
  private readonly envelopeSignature = document.getElementById('envelope-signature')!;

  private readonly cardEditorModal = document.getElementById('card-editor-modal')!;
  private readonly inputCardTitle = document.getElementById('input-card-title') as HTMLInputElement;
  private readonly inputCardMessage = document.getElementById('input-card-message') as HTMLTextAreaElement;
  private readonly inputCardSignature = document.getElementById('input-card-signature') as HTMLInputElement;

  private readonly toastContainer = document.getElementById('toast-container')!;
  private hudCollapsed = false;
  private splashDismissed = false;
  private lastLightboxSrc = '';

  constructor(
    private readonly store: AppStore,
    private readonly photoRing: PhotoRing,
    private readonly handlers: OverlayHandlers
  ) {
    this.buildStylePicker();
    this.buildThemeSwatches();
    this.bindEvents();
    this.syncAll();

    this.store.subscribe(() => {
      this.syncAll();
    });
  }

  private buildStylePicker(): void {
    this.stylePickerTray.textContent = '';
    for (const id of STYLE_ORDER) {
      const spec = TREE_STYLES[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'style-chip';
      btn.dataset.styleId = id;
      btn.title = spec.tagline;

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.8');
      for (const specNode of STYLE_SVG_NODES[id]) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', specNode.tag);
        for (const [k, v] of Object.entries(specNode.attrs)) {
          el.setAttribute(k, v);
        }
        svg.appendChild(el);
      }
      btn.appendChild(svg);

      const label = document.createElement('span');
      label.textContent = spec.name;
      btn.appendChild(label);

      btn.addEventListener('click', () => {
        this.handlers.onSelectStyle(id);
      });
      this.stylePickerTray.appendChild(btn);
    }
  }

  private buildThemeSwatches(): void {
    this.swatchesRoot.textContent = '';
    for (const id of THEME_ORDER) {
      const theme = THEMES[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-dot';
      btn.dataset.themeId = id;
      btn.title = `主题：${theme.name}`;
      btn.setAttribute('aria-label', `切换${theme.name}主题`);
      btn.style.background = theme.swatch;
      btn.addEventListener('click', () => {
        this.store.set('themeId', id);
        this.showToast(`已切换至「${theme.name}」`);
      });
      this.swatchesRoot.appendChild(btn);
    }
  }

  private bindEvents(): void {
    document.getElementById('btn-start-experience')!.addEventListener('click', () => {
      this.handlers.onStartExperience();
    });

    this.btnMusicToggle.addEventListener('click', () => this.handlers.onToggleMusic());
    document.getElementById('btn-music-next')!.addEventListener('click', () => this.handlers.onNextTrack());
    document.getElementById('btn-music-upload')!.addEventListener('click', () => this.audioFileInput.click());
    this.audioFileInput.addEventListener('change', () => {
      const file = this.audioFileInput.files?.[0];
      if (file) {
        this.handlers.onUploadAudio(file);
        this.audioFileInput.value = '';
      }
    });

    this.btnScatter.addEventListener('click', () => this.handlers.onToggleScatter());
    document.getElementById('btn-firework')!.addEventListener('click', () => this.handlers.onLaunchFireworks());
    this.btnGesture.addEventListener('click', () => {
      this.hudCollapsed = false;
      this.handlers.onToggleGesture();
    });

    this.btnStylePicker.addEventListener('click', () => {
      this.store.set('stylePickerOpen', !this.store.getState().stylePickerOpen);
    });

    document.getElementById('btn-hide-hud')!.addEventListener('click', () => {
      this.hudCollapsed = true;
      this.gestureHud.classList.add('hidden');
      this.showToast('已折叠手势小窗，手势控制继续运行');
    });

    // 照片星环管理
    document.getElementById('btn-photos')!.addEventListener('click', () => {
      this.renderPhotoGrid();
      this.store.set('photoModalOpen', true);
    });
    document.getElementById('btn-close-photo-mgr')!.addEventListener('click', () => {
      this.store.set('photoModalOpen', false);
    });
    document.getElementById('btn-add-more-photos')!.addEventListener('click', () => {
      this.photoFileInput.click();
    });
    this.photoFileInput.addEventListener('change', async () => {
      if (this.photoFileInput.files && this.photoFileInput.files.length > 0) {
        await this.handlers.onUploadPhotos(this.photoFileInput.files);
        this.photoFileInput.value = '';
        this.renderPhotoGrid();
      }
    });
    document.getElementById('btn-reset-photos')!.addEventListener('click', () => {
      this.handlers.onResetPhotos();
      this.renderPhotoGrid();
    });

    // 高清回忆灯箱
    document.getElementById('btn-lightbox-close')!.addEventListener('click', () => {
      this.store.set('activePhotoIndex', null);
    });
    document.getElementById('btn-lightbox-prev')!.addEventListener('click', () => this.stepPhoto(-1));
    document.getElementById('btn-lightbox-next')!.addEventListener('click', () => this.stepPhoto(1));
    this.lightboxCaptionInput.addEventListener('input', () => {
      const idx = this.store.getState().activePhotoIndex;
      if (idx !== null) {
        this.photoRing.updateCaption(idx, this.lightboxCaptionInput.value);
      }
    });

    // 烫金信封与贺卡编辑
    document.getElementById('btn-open-envelope')!.addEventListener('click', () => {
      this.store.set('envelopeOpen', true);
    });
    document.getElementById('btn-close-envelope')!.addEventListener('click', () => {
      this.store.set('envelopeOpen', false);
    });
    document.getElementById('btn-envelope-to-edit')!.addEventListener('click', () => {
      this.store.set('envelopeOpen', false);
      this.openCardEditor();
    });
    document.getElementById('btn-envelope-copy-link')!.addEventListener('click', () => {
      void this.copyShareLink();
    });

    document.getElementById('btn-card-edit')!.addEventListener('click', () => {
      this.openCardEditor();
    });
    document.getElementById('btn-close-card-editor')!.addEventListener('click', () => {
      this.store.set('cardModalOpen', false);
    });
    document.getElementById('btn-save-card')!.addEventListener('click', () => {
      this.store.updateCard({
        title: this.inputCardTitle.value,
        message: this.inputCardMessage.value,
        signature: this.inputCardSignature.value
      });
      this.store.set('cardModalOpen', false);
      this.showToast('专属祝福已生效');
    });
    document.getElementById('btn-copy-share-link')!.addEventListener('click', () => {
      this.store.updateCard({
        title: this.inputCardTitle.value,
        message: this.inputCardMessage.value,
        signature: this.inputCardSignature.value
      });
      void this.copyShareLink();
    });

    // 清屏录屏模式
    document.getElementById('btn-pure-mode')!.addEventListener('click', () => {
      this.store.set('pureMode', true);
      this.showToast('已隐藏菜单方便录屏，按 H 或点右下角可恢复');
    });
    this.exitPureBtn.addEventListener('click', () => {
      this.store.set('pureMode', false);
    });

    // 点击遮罩空白处关闭弹窗
    for (const modal of [this.photoMgrModal, this.lightboxModal, this.envelopeModal, this.cardEditorModal]) {
      modal.addEventListener('click', (e) => {
        if (e.target !== modal) return;
        this.closeAllModals();
      });
    }
  }

  private openCardEditor(): void {
    const { card } = this.store.getState();
    this.inputCardTitle.value = card.title;
    this.inputCardMessage.value = card.message;
    this.inputCardSignature.value = card.signature;
    this.store.set('cardModalOpen', true);
  }

  private stepPhoto(delta: number): void {
    const memories = this.photoRing.getMemories();
    const cur = this.store.getState().activePhotoIndex;
    if (cur === null || memories.length === 0) return;
    const next = (cur + delta + memories.length) % memories.length;
    this.store.set('activePhotoIndex', next);
  }

  closeAllModals(): void {
    this.store.set('stylePickerOpen', false);
    this.store.set('photoModalOpen', false);
    this.store.set('cardModalOpen', false);
    this.store.set('envelopeOpen', false);
    this.store.set('activePhotoIndex', null);
  }

  private async copyShareLink(): Promise<void> {
    const { styleId, themeId, card } = this.store.getState();
    const hash = encodeShareHash(themeId, card, styleId);
    const baseUrl = window.location.href.split('#')[0].split('?')[0];
    const shareUrl = `${baseUrl}?style=${styleId}${hash}`;
    try {
      window.history.replaceState(null, '', `?style=${styleId}${hash}`);
    } catch {
      // file:// 下忽略 history 限制
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      this.showToast('专属祝福链接已复制，发给朋友即可带出当前款式与祝福');
    } catch {
      this.showToast('祝福已写入当前地址栏，直接复制网址即可分享');
    }
  }

  renderPhotoGrid(): void {
    const memories = this.photoRing.getMemories();
    this.photoThumbGrid.textContent = '';

    memories.forEach((mem, idx) => {
      const card = document.createElement('div');
      card.className = 'photo-thumb-item';
      const img = document.createElement('img');
      img.src = mem.previewUrl;
      img.alt = mem.caption;
      card.appendChild(img);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'photo-thumb-del';
      del.textContent = '×';
      del.title = '移除这张照片';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handlers.onRemovePhoto(idx);
        this.renderPhotoGrid();
      });
      card.appendChild(del);

      card.addEventListener('click', () => {
        this.store.set('photoModalOpen', false);
        this.store.set('activePhotoIndex', idx);
      });
      this.photoThumbGrid.appendChild(card);
    });
  }

  private applyThemeVars(themeId: ThemeId): void {
    const theme = THEMES[themeId];
    const root = document.documentElement.style;
    root.setProperty('--accent', theme.uiAccent);
    root.setProperty('--accent-soft', theme.uiAccentSoft);
    root.setProperty('--accent-glow', theme.uiGlow);

    const dots = this.swatchesRoot.querySelectorAll<HTMLButtonElement>('.theme-dot');
    dots.forEach((dot) => {
      dot.classList.toggle('active', dot.dataset.themeId === themeId);
    });
  }

  private syncAll(): void {
    const s = this.store.getState();
    this.applyThemeVars(s.themeId);

    // 严格用 textContent 渲染自定义祝福语，杜绝 XSS 注入
    this.greetingTitle.textContent = s.card.title;
    this.greetingMessage.textContent = s.card.message;
    this.greetingSignature.textContent = `— ${s.card.signature}`;

    this.envelopeTitle.textContent = s.card.title;
    this.envelopeMessage.textContent = s.card.message;
    this.envelopeSignature.textContent = `— ${s.card.signature}`;

    if (s.started && !this.splashDismissed) {
      this.splashDismissed = true;
      this.splashEl.classList.add('fade-out');
      window.setTimeout(() => this.splashEl.classList.add('hidden'), 650);
    }

    // 底部栏、样式选择条、曲目胶囊、手势小窗与纯净模式联动
    const showChrome = s.started && !s.pureMode;
    const showStyleTray = showChrome && s.stylePickerOpen;
    this.dockEl.classList.toggle('hidden', !showChrome);
    this.stylePickerTray.classList.toggle('hidden', !showStyleTray);
    document.body.classList.toggle('style-tray-open', showStyleTray);
    this.btnStylePicker.classList.toggle('active', s.stylePickerOpen);
    this.trackPill.classList.toggle('hidden', !showChrome);
    this.exitPureBtn.classList.toggle('hidden', !(s.started && s.pureMode));
    this.gestureHud.classList.toggle('hidden', !(showChrome && s.gestureEnabled && !this.hudCollapsed));

    const styleChips = this.stylePickerTray.querySelectorAll<HTMLButtonElement>('.style-chip');
    styleChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.styleId === s.styleId);
    });

    this.btnMusicToggle.classList.toggle('active', s.audioPlaying);
    this.labelMusic.textContent = s.audioPlaying ? '暂停' : '播放';
    this.trackPill.classList.toggle('playing', s.audioPlaying);
    this.trackPillName.textContent =
      s.customAudioName ?? CHRISTMAS_TRACKS[s.trackIndex]?.name ?? '圣诞旋律';

    const scattered = s.scatterTarget > 0.5;
    this.btnScatter.classList.toggle('active', scattered);
    this.labelScatter.textContent = scattered ? '成树' : '散开';

    this.btnGesture.classList.toggle('active', s.gestureEnabled);
    this.labelGesture.textContent = s.gestureEnabled ? '关手势' : '手势';
    this.gestureBadge.textContent = s.gestureBadge;

    this.photoMgrModal.classList.toggle('hidden', !s.photoModalOpen);
    this.envelopeModal.classList.toggle('hidden', !s.envelopeOpen);
    this.cardEditorModal.classList.toggle('hidden', !s.cardModalOpen);
    const hasModal =
      s.photoModalOpen || s.envelopeOpen || s.cardModalOpen || s.activePhotoIndex !== null;
    document.body.classList.toggle('has-modal', hasModal);

    // 照片高清回忆灯箱状态同步（避免同图重复赋 DataURL）
    const memories = this.photoRing.getMemories();
    if (s.activePhotoIndex !== null && memories[s.activePhotoIndex]) {
      const mem = memories[s.activePhotoIndex];
      if (this.lastLightboxSrc !== mem.previewUrl) {
        this.lightboxImg.src = mem.previewUrl;
        this.lastLightboxSrc = mem.previewUrl;
      }
      if (document.activeElement !== this.lightboxCaptionInput) {
        this.lightboxCaptionInput.value = mem.caption;
      }
      this.lightboxCounter.textContent = `${s.activePhotoIndex + 1} / ${memories.length}`;
      this.lightboxModal.classList.remove('hidden');
    } else {
      this.lightboxModal.classList.add('hidden');
    }
  }

  private toastTimer: number | null = null;

  showToast(message: string): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastContainer.textContent = '';
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = message;
    this.toastContainer.appendChild(el);
    this.toastTimer = window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.28s ease';
      window.setTimeout(() => {
        if (el.parentElement === this.toastContainer) el.remove();
      }, 300);
    }, 2600);
  }
}
