import './styles/main.css';
import { THEMES } from './config/themes';
import { TREE_STYLES, type TreeStyleId } from './config/styles';
import { AppStore, encodeShareHash } from './state/store';
import { ChristmasScene } from './scene/ChristmasScene';
import { ChristmasAudioEngine } from './audio/ChristmasAudioEngine';
import { GestureManager } from './gesture/GestureManager';
import { InputController } from './input/InputController';
import { OverlayUI } from './ui/OverlayUI';

function bootstrap(): void {
  const canvasRoot = document.getElementById('canvas-root');
  if (!canvasRoot) return;

  const store = new AppStore();
  const initialState = store.getState();

  const audio = new ChristmasAudioEngine();
  const scene = new ChristmasScene(canvasRoot, initialState.styleId, initialState.themeId, () => {
    audio.playFireworkBurst();
  });

  const gestureVideo = document.getElementById('gesture-video') as HTMLVideoElement;
  const gestureCanvas = document.getElementById('gesture-canvas') as HTMLCanvasElement;

  let ui: OverlayUI;

  const gesture = new GestureManager(gestureVideo, gestureCanvas, {
    onScatterChange: (scatter) => {
      const prev = store.getState().scatterTarget;
      if (prev !== scatter) {
        store.set('scatterTarget', scatter);
        audio.playChime(scatter > 0.5 ? 3 : 0);
      }
    },
    onOrbitDelta: (deltaYaw, deltaPitch) => {
      scene.applyGestureOrbit(deltaYaw, deltaPitch);
    },
    onPinchStart: () => {
      const idx = scene.getFrontmostPhotoIndex();
      if (idx !== null) {
        store.set('activePhotoIndex', idx);
        audio.playChime(2);
      }
    },
    onPinchEnd: () => {
      if (store.getState().activePhotoIndex !== null) {
        store.set('activePhotoIndex', null);
      }
    },
    onStatusChange: (mode, badge) => {
      store.set('gestureEngineMode', mode);
      store.set('gestureBadge', badge);
    }
  });
  gesture.setSkeletonColor(THEMES[initialState.themeId].skeletonColor);

  const switchStyle = (styleId: TreeStyleId) => {
    const wasSame = store.getState().styleId === styleId;
    store.selectStyle(styleId, true);
    if (store.getState().scatterTarget > 0.5) {
      store.set('scatterTarget', 0);
    }
    audio.playChime(wasSame ? 0 : 2);
    const spec = TREE_STYLES[styleId];
    ui.showToast(`已切换「${spec.name}」· ${spec.tagline}`);
    try {
      const nextState = store.getState();
      const nextHash = window.location.hash.startsWith('#card=')
        ? encodeShareHash(nextState.themeId, nextState.card, nextState.styleId)
        : '';
      window.history.replaceState(null, '', `?style=${styleId}${nextHash}`);
    } catch {
      // file:// 下忽略 history 限制
    }
  };

  ui = new OverlayUI(store, scene.photoRing, {
    onStartExperience: () => {
      store.set('started', true);
      void audio
        .play()
        .then(() => {
          store.set('audioPlaying', true);
        })
        .catch(() => {
          store.set('audioPlaying', false);
        });
      scene.fireworks.launchSalvo(3);
    },
    onToggleMusic: () => {
      void audio
        .toggle()
        .then((playing) => {
          store.set('audioPlaying', playing);
        })
        .catch(() => {
          store.set('audioPlaying', false);
        });
    },
    onNextTrack: () => {
      const idx = audio.nextTrack();
      store.set('customAudioName', null);
      store.set('trackIndex', idx);
      if (!audio.getPlaying()) {
        void audio
          .play()
          .then(() => store.set('audioPlaying', true))
          .catch(() => store.set('audioPlaying', false));
      }
      ui.showToast(`正在播放：${audio.getTrackName()}`);
    },
    onUploadAudio: (file) => {
      void audio
        .loadCustomAudioFile(file)
        .then((name) => {
          store.set('customAudioName', name);
          store.set('audioPlaying', true);
          ui.showToast(`已切换音乐：${name}`);
        })
        .catch(() => {
          store.set('audioPlaying', audio.getPlaying());
          ui.showToast('这首音乐暂时无法播放，换一首常见的 MP3 或 WAV 格式试试吧。');
        });
    },
    onToggleScatter: () => {
      const next = store.getState().scatterTarget > 0.5 ? 0 : 1;
      store.set('scatterTarget', next);
      audio.playChime(next > 0.5 ? 3 : 1);
    },
    onLaunchFireworks: () => {
      scene.fireworks.launchSalvo(4);
    },
    onToggleGesture: () => {
      if (gesture.isRunning() || gesture.isBusy()) {
        gesture.stop();
        store.set('gestureEnabled', false);
        ui.showToast('已关闭隔空手势');
        return;
      }
      ui.showToast('正在开启摄像头准备隔空手势...');
      void gesture.start().then((res) => {
        if (res.ok) {
          store.set('gestureEnabled', true);
          ui.showToast(res.message);
        } else {
          store.set('gestureEnabled', false);
          ui.showToast(res.message);
        }
      });
    },
    onSelectStyle: switchStyle,
    onUploadPhotos: async (files) => {
      const res = await scene.photoRing.addUserFiles(files);
      if (res.added > 0) {
        ui.showToast(
          res.capped
            ? `已挂上 ${res.added} 张照片（星环最多容纳 12 张）`
            : `已将 ${res.added} 张回忆挂上发光星环`
        );
      } else {
        ui.showToast('未检测到有效图片文件');
      }
    },
    onResetPhotos: () => {
      scene.photoRing.resetToDefaults();
      store.set('activePhotoIndex', null);
      ui.showToast('已恢复默认圣诞星光胶片卡');
    },
    onRemovePhoto: (index) => {
      scene.photoRing.removePhoto(index);
      if (store.getState().activePhotoIndex === index) {
        store.set('activePhotoIndex', null);
      }
    }
  });

  let chimeStep = 0;
  const input = new InputController(scene, store, {
    onPhotoClick: (index) => {
      store.set('activePhotoIndex', index);
      audio.playChime(2);
    },
    onTreeRipple: () => {
      audio.playChime(chimeStep++);
    },
    onSkyFirework: (ndcX, ndcY) => {
      const target = scene.projectSkyPoint(ndcX, ndcY);
      scene.fireworks.launch(target);
    },
    onToggleScatter: () => {
      const next = store.getState().scatterTarget > 0.5 ? 0 : 1;
      store.set('scatterTarget', next);
      audio.playChime(next > 0.5 ? 3 : 0);
    },
    onLaunchSalvo: () => {
      scene.fireworks.launchSalvo(4);
    },
    onToggleAudio: () => {
      void audio
        .toggle()
        .then((playing) => store.set('audioPlaying', playing))
        .catch(() => store.set('audioPlaying', false));
    },
    onTogglePureMode: () => {
      store.set('pureMode', !store.getState().pureMode);
    },
    onSelectStyle: switchStyle,
    onCloseOverlays: () => {
      ui.closeAllModals();
    }
  });

  // 状态同步到 3D 场景与手势骨骼配色
  store.subscribe((state, key) => {
    if (key === 'styleId') {
      scene.setStyle(state.styleId);
    } else if (key === 'themeId') {
      scene.setTheme(state.themeId);
      gesture.setSkeletonColor(THEMES[state.themeId].skeletonColor);
    } else if (key === 'scatterTarget') {
      scene.setScatterTarget(state.scatterTarget);
    }
  });

  // 响应窗口尺寸变化
  window.addEventListener('resize', () => {
    scene.resize(window.innerWidth, window.innerHeight);
  });

  // 页面切后台时自动暂停渲染与音频，防止手机发热与耗电
  let pageHidden = document.hidden;
  let lastTime = performance.now();
  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden;
    audio.handleVisibilityChange(pageHidden);
    if (!pageHidden) {
      lastTime = performance.now();
    }
  });

  const animate = (now: number) => {
    requestAnimationFrame(animate);
    if (pageHidden) return;
    const dt = Math.max(0, (now - lastTime) / 1000);
    lastTime = now;

    gesture.tick(now);
    const signal = audio.sampleSignal(dt);
    scene.renderFrame(dt, signal, store.getState().activePhotoIndex);
  };
  requestAnimationFrame(animate);

  window.addEventListener('beforeunload', () => {
    input.dispose();
    gesture.dispose();
    audio.dispose();
    scene.dispose();
  });
}

bootstrap();
