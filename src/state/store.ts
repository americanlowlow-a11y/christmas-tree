import { isValidThemeId, type ThemeId } from '../config/themes';
import { isValidStyleId, TREE_STYLES, type TreeStyleId } from '../config/styles';

export interface CardGreeting {
  title: string;
  message: string;
  signature: string;
}

export interface PersistedConfig {
  version: 1;
  themeId: ThemeId;
  styleId?: TreeStyleId;
  card: CardGreeting;
}

export interface AppState {
  started: boolean;
  styleId: TreeStyleId;
  stylePickerOpen: boolean;
  themeId: ThemeId;
  scatterTarget: number; // 0 = tree, 1 = galaxy
  pureMode: boolean;
  audioPlaying: boolean;
  trackIndex: number;
  customAudioName: string | null;
  card: CardGreeting;
  cardModalOpen: boolean;
  envelopeOpen: boolean;
  photoModalOpen: boolean;
  activePhotoIndex: number | null;
  gestureEnabled: boolean;
  gestureEngineMode: 'idle' | 'mediapipe' | 'fallback';
  gestureBadge: string;
}

const STORAGE_KEY = 'lumina_noel_config_v1';
const HASH_PREFIX = '#card=';

export const DEFAULT_CARD: CardGreeting = {
  title: 'Merry Christmas',
  message: '愿漫天星光与温暖旋律，陪伴你度过闪闪发光的平安夜与新年。',
  signature: '致特别的你'
};

function sanitizeText(
  value: unknown,
  fallback: string,
  maxLen: number,
  preserveNewlines = false
): string {
  if (typeof value !== 'string') return fallback;
  const normalized = preserveNewlines
    ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    : value.replace(/[\u0000-\u001f\u007f]/g, '');
  const trimmed = normalized.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function encodeShareHash(
  themeId: ThemeId,
  card: CardGreeting,
  styleId: TreeStyleId = 'lumina'
): string {
  const payload = {
    t: themeId,
    st: styleId,
    h: sanitizeText(card.title, DEFAULT_CARD.title, 48),
    m: sanitizeText(card.message, DEFAULT_CARD.message, 200, true),
    s: sanitizeText(card.signature, DEFAULT_CARD.signature, 40)
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return `${HASH_PREFIX}${bytesToBase64Url(bytes)}`;
}

export function decodeShareHash(
  hash: string
): Partial<{ themeId: ThemeId; styleId: TreeStyleId; card: CardGreeting }> | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  const encoded = hash.slice(HASH_PREFIX.length).trim();
  if (!encoded || encoded.length > 2048) return null;
  try {
    const jsonText = new TextDecoder().decode(base64UrlToBytes(encoded));
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const result: Partial<{ themeId: ThemeId; styleId: TreeStyleId; card: CardGreeting }> = {};
    if (isValidThemeId(parsed.t)) {
      result.themeId = parsed.t;
    }
    if (isValidStyleId(parsed.st)) {
      result.styleId = parsed.st;
    }
    result.card = {
      title: sanitizeText(parsed.h, DEFAULT_CARD.title, 48),
      message: sanitizeText(parsed.m, DEFAULT_CARD.message, 200, true),
      signature: sanitizeText(parsed.s, DEFAULT_CARD.signature, 40)
    };
    return result;
  } catch {
    return null;
  }
}

export function decodeStyleFromQuery(search: string): TreeStyleId | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const candidate = params.get('style') ?? params.get('tree');
    return isValidStyleId(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function loadPersistedConfig(): { styleId: TreeStyleId; themeId: ThemeId; card: CardGreeting } {
  let styleId: TreeStyleId = 'lumina';
  let themeId: ThemeId = 'champagne';
  let card: CardGreeting = { ...DEFAULT_CARD };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedConfig>;
      if (parsed && parsed.version === 1) {
        if (isValidStyleId(parsed.styleId)) styleId = parsed.styleId;
        if (isValidThemeId(parsed.themeId)) themeId = parsed.themeId;
        if (parsed.card && typeof parsed.card === 'object') {
          card = {
            title: sanitizeText(parsed.card.title, DEFAULT_CARD.title, 48),
            message: sanitizeText(parsed.card.message, DEFAULT_CARD.message, 200, true),
            signature: sanitizeText(parsed.card.signature, DEFAULT_CARD.signature, 40)
          };
        }
      }
    }
  } catch {
    // 隐私模式或受限环境静默回退默认值
  }

  // Query 直达样式参数（如 ?style=heart）自动匹配该款推荐配色
  try {
    const queryStyle = decodeStyleFromQuery(window.location.search);
    if (queryStyle) {
      styleId = queryStyle;
      themeId = TREE_STYLES[queryStyle].defaultTheme;
    }
  } catch {
    // 忽略异常 Query
  }

  // Hash 分享链接优先级最高（可携带自定义样式 + 自定义配色 + 祝福语）
  try {
    const fromHash = decodeShareHash(window.location.hash);
    if (fromHash) {
      if (fromHash.styleId) styleId = fromHash.styleId;
      if (fromHash.themeId) themeId = fromHash.themeId;
      if (fromHash.card) card = fromHash.card;
    }
  } catch {
    // 忽略畸形 Hash
  }

  return { styleId, themeId, card };
}

export function savePersistedConfig(styleId: TreeStyleId, themeId: ThemeId, card: CardGreeting): void {
  const payload: PersistedConfig = {
    version: 1,
    styleId,
    themeId,
    card: {
      title: sanitizeText(card.title, DEFAULT_CARD.title, 48),
      message: sanitizeText(card.message, DEFAULT_CARD.message, 200, true),
      signature: sanitizeText(card.signature, DEFAULT_CARD.signature, 40)
    }
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // 忽略受限存储
  }
}

type Listener = (state: AppState, changedKey: keyof AppState | '*') => void;

export class AppStore {
  private state: AppState;
  private listeners = new Set<Listener>();

  constructor() {
    const initial = loadPersistedConfig();
    this.state = {
      started: false,
      styleId: initial.styleId,
      stylePickerOpen: false,
      themeId: initial.themeId,
      scatterTarget: 0,
      pureMode: false,
      audioPlaying: false,
      trackIndex: 0,
      customAudioName: null,
      card: initial.card,
      cardModalOpen: false,
      envelopeOpen: false,
      photoModalOpen: false,
      activePhotoIndex: null,
      gestureEnabled: false,
      gestureEngineMode: 'idle',
      gestureBadge: '待开启'
    };
  }

  getState(): Readonly<AppState> {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  set<K extends keyof AppState>(key: K, value: AppState[K]): void {
    if (this.state[key] === value) return;
    this.state = { ...this.state, [key]: value };
    if (key === 'themeId' || key === 'card' || key === 'styleId') {
      savePersistedConfig(this.state.styleId, this.state.themeId, this.state.card);
    }
    for (const listener of this.listeners) {
      listener(this.state, key);
    }
  }

  selectStyle(styleId: TreeStyleId, applyRecommendedTheme = true): void {
    const prevStyle = this.state.styleId;
    const nextTheme = applyRecommendedTheme ? TREE_STYLES[styleId].defaultTheme : this.state.themeId;
    if (prevStyle === styleId && this.state.themeId === nextTheme) return;

    this.state = {
      ...this.state,
      styleId,
      themeId: nextTheme
    };
    savePersistedConfig(this.state.styleId, this.state.themeId, this.state.card);

    for (const listener of this.listeners) {
      if (prevStyle !== styleId) listener(this.state, 'styleId');
      listener(this.state, 'themeId');
    }
  }

  updateCard(partial: Partial<CardGreeting>): void {
    const nextCard: CardGreeting = {
      title: sanitizeText(partial.title ?? this.state.card.title, DEFAULT_CARD.title, 48),
      message: sanitizeText(partial.message ?? this.state.card.message, DEFAULT_CARD.message, 200, true),
      signature: sanitizeText(partial.signature ?? this.state.card.signature, DEFAULT_CARD.signature, 40)
    };
    this.set('card', nextCard);
  }
}
