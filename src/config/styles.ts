import type { ThemeId } from './themes';

export type TreeStyleId = 'lumina' | 'spiral' | 'cyber' | 'snow' | 'heart';

export interface TreeStyleSpec {
  id: TreeStyleId;
  name: string;
  tagline: string;
  defaultTheme: ThemeId;
  topper: 'star' | 'heart';
  bloomScale: number;
}

export const STYLE_ORDER: TreeStyleId[] = ['lumina', 'spiral', 'cyber', 'snow', 'heart'];

export const TREE_STYLES: Record<TreeStyleId, TreeStyleSpec> = {
  lumina: {
    id: 'lumina',
    name: '星辉松树',
    tagline: '经典八层流光松枝与双螺旋星带',
    defaultTheme: 'champagne',
    topper: 'star',
    bloomScale: 1.0
  },
  spiral: {
    id: 'spiral',
    name: '螺旋星缎',
    tagline: '三条丝绸星河盘旋冲天的轻奢艺术风',
    defaultTheme: 'aurora',
    topper: 'star',
    bloomScale: 1.04
  },
  cyber: {
    id: 'cyber',
    name: '赛博霓虹',
    tagline: '六边形全息光环与音乐频谱律动',
    defaultTheme: 'cyber',
    topper: 'star',
    bloomScale: 1.06
  },
  snow: {
    id: 'snow',
    name: '童话雪松',
    tagline: '晶莹积雪覆顶松树与暖光彩灯串',
    defaultTheme: 'classic',
    topper: 'star',
    bloomScale: 0.94
  },
  heart: {
    id: 'heart',
    name: '心愿星塔',
    tagline: '九层立体爱心星环与树顶星钻爱心',
    defaultTheme: 'rosequartz',
    topper: 'heart',
    bloomScale: 1.02
  }
};

export function isValidStyleId(value: unknown): value is TreeStyleId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TREE_STYLES, value);
}
