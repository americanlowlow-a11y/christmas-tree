export type ThemeId = 'champagne' | 'aurora' | 'rosequartz' | 'classic' | 'cyber';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  swatch: string;
  bgTop: string;
  bgBottom: string;
  treeCore: string;
  treeEdge: string;
  ribbon: string;
  star: string;
  auroraA: string;
  auroraB: string;
  ornaments: string[];
  fireworkColors: string[];
  skeletonColor: string;
  bloomStrength: number;
  uiAccent: string;
  uiAccentSoft: string;
  uiGlow: string;
}

export const THEME_ORDER: ThemeId[] = ['champagne', 'aurora', 'rosequartz', 'classic', 'cyber'];

export const THEMES: Record<ThemeId, ThemePalette> = {
  champagne: {
    id: 'champagne',
    name: '香槟金夜',
    swatch: 'linear-gradient(135deg, #fff1c2, #e5a34d)',
    bgTop: '#040814',
    bgBottom: '#101832',
    treeCore: '#fff3cc',
    treeEdge: '#e6a64c',
    ribbon: '#ff9eb8',
    star: '#fff5d1',
    auroraA: '#2d4d9c',
    auroraB: '#c98a3b',
    ornaments: ['#ffd87a', '#ff7b8d', '#fff6dc', '#e8a23f', '#9cd4ff'],
    fireworkColors: ['#ffd875', '#ff8fa8', '#fff4d2', '#7cc7ff', '#ffb86c'],
    skeletonColor: '#ffd97d',
    bloomStrength: 0.46,
    uiAccent: '#f7d288',
    uiAccentSoft: 'rgba(247, 210, 136, 0.22)',
    uiGlow: 'rgba(247, 210, 136, 0.45)'
  },
  aurora: {
    id: 'aurora',
    name: '冰雪极光',
    swatch: 'linear-gradient(135deg, #d7fbff, #4fc3ff)',
    bgTop: '#030a17',
    bgBottom: '#0a2138',
    treeCore: '#e8fcff',
    treeEdge: '#4fc3ff',
    ribbon: '#59f5ca',
    star: '#e5fbff',
    auroraA: '#1fdca8',
    auroraB: '#6d5cff',
    ornaments: ['#9ef0ff', '#6df5d0', '#c7a6ff', '#ffffff', '#63b5ff'],
    fireworkColors: ['#7ef4ff', '#62f7c8', '#b89eff', '#ffffff', '#5ea8ff'],
    skeletonColor: '#6cf0ff',
    bloomStrength: 0.48,
    uiAccent: '#86e8ff',
    uiAccentSoft: 'rgba(134, 232, 255, 0.22)',
    uiGlow: 'rgba(108, 240, 255, 0.45)'
  },
  rosequartz: {
    id: 'rosequartz',
    name: '梦幻星粉',
    swatch: 'linear-gradient(135deg, #ffe2f0, #ff6da8)',
    bgTop: '#0e0617',
    bgBottom: '#240d30',
    treeCore: '#fff0f7',
    treeEdge: '#ff74ae',
    ribbon: '#ffd48a',
    star: '#ffe6f2',
    auroraA: '#e05297',
    auroraB: '#7a52d4',
    ornaments: ['#ff9dc7', '#ffd699', '#dfb3ff', '#fff0f7', '#ff649b'],
    fireworkColors: ['#ff8fc1', '#ffd791', '#d6a4ff', '#fff0f8', '#ff6398'],
    skeletonColor: '#ff96c5',
    bloomStrength: 0.47,
    uiAccent: '#ff9fc8',
    uiAccentSoft: 'rgba(255, 159, 200, 0.24)',
    uiGlow: 'rgba(255, 146, 196, 0.45)'
  },
  classic: {
    id: 'classic',
    name: '经典绯红',
    swatch: 'linear-gradient(135deg, #ff5663, #29b369)',
    bgTop: '#040d09',
    bgBottom: '#0d231a',
    treeCore: '#d9ffd0',
    treeEdge: '#27b86a',
    ribbon: '#ffd363',
    star: '#ffea8a',
    auroraA: '#1d8a55',
    auroraB: '#c93842',
    ornaments: ['#ff3b4d', '#ffd554', '#fff5d9', '#ff6b57', '#55e396'],
    fireworkColors: ['#ff4f5e', '#ffd454', '#5ee69a', '#fff4d6', '#ff8c5a'],
    skeletonColor: '#ffda66',
    bloomStrength: 0.45,
    uiAccent: '#ffd46b',
    uiAccentSoft: 'rgba(255, 212, 107, 0.22)',
    uiGlow: 'rgba(255, 110, 102, 0.42)'
  },
  cyber: {
    id: 'cyber',
    name: '赛博霓虹',
    swatch: 'linear-gradient(135deg, #00f5ff, #c84bff)',
    bgTop: '#040516',
    bgBottom: '#16092e',
    treeCore: '#7ef9ff',
    treeEdge: '#8a52ff',
    ribbon: '#ff3dc8',
    star: '#99fbff',
    auroraA: '#00e5ff',
    auroraB: '#d926ff',
    ornaments: ['#00f5ff', '#ff47d0', '#9f6bff', '#fff066', '#4dffb8'],
    fireworkColors: ['#00f5ff', '#ff47d0', '#a96bff', '#4dffb8', '#ffe652'],
    skeletonColor: '#00f5ff',
    bloomStrength: 0.49,
    uiAccent: '#4ff3ff',
    uiAccentSoft: 'rgba(79, 243, 255, 0.22)',
    uiGlow: 'rgba(217, 38, 255, 0.45)'
  }
};

export function isValidThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(THEMES, value);
}
