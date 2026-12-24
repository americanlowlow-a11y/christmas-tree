import { describe, expect, it } from 'vitest';
import {
  classifyHandLandmarks,
  HandGestureStateMachine,
  type HandLandmark
} from '../src/gesture/handClassifier';
import { decodeShareHash, encodeShareHash, DEFAULT_CARD } from '../src/state/store';
import { THEME_ORDER, THEMES, isValidThemeId } from '../src/config/themes';
import { CHRISTMAS_TRACKS, midiToFreq } from '../src/audio/melodies';

function makeHand(spec: {
  thumbOpen: boolean;
  fingersOpen: [boolean, boolean, boolean, boolean];
  pinch?: boolean;
  offsetX?: number;
  offsetY?: number;
}): HandLandmark[] {
  const ox = spec.offsetX ?? 0.5;
  const oy = spec.offsetY ?? 0.7;
  const pts: HandLandmark[] = Array.from({ length: 21 }, () => ({ x: ox, y: oy, z: 0 }));

  // 腕部 0 与掌指基准 9（palmSize = 0.20）
  pts[0] = { x: ox, y: oy, z: 0 };
  pts[5] = { x: ox - 0.08, y: oy - 0.18, z: 0 };
  pts[9] = { x: ox, y: oy - 0.2, z: 0 };
  pts[13] = { x: ox + 0.07, y: oy - 0.18, z: 0 };
  pts[17] = { x: ox + 0.13, y: oy - 0.14, z: 0 };

  // 拇指 1-4
  pts[1] = { x: ox - 0.06, y: oy - 0.04, z: 0 };
  pts[2] = { x: ox - 0.1, y: oy - 0.09, z: 0 };
  pts[3] = { x: ox - 0.13, y: oy - 0.13, z: 0 };
  pts[4] = spec.thumbOpen
    ? { x: ox - 0.2, y: oy - 0.17, z: 0 }
    : { x: ox - 0.04, y: oy - 0.14, z: 0 };

  const fingerBases = [
    { mcp: 5, pip: 6, dip: 7, tip: 8, x: ox - 0.08 },
    { mcp: 9, pip: 10, dip: 11, tip: 12, x: ox },
    { mcp: 13, pip: 14, dip: 15, tip: 16, x: ox + 0.07 },
    { mcp: 17, pip: 18, dip: 19, tip: 20, x: ox + 0.13 }
  ];

  fingerBases.forEach((f, idx) => {
    const open = spec.fingersOpen[idx];
    pts[f.pip] = { x: f.x, y: oy - 0.28, z: 0 };
    pts[f.dip] = { x: f.x, y: open ? oy - 0.35 : oy - 0.22, z: 0 };
    pts[f.tip] = { x: f.x, y: open ? oy - 0.42 : oy - 0.16, z: 0 };
  });

  if (spec.pinch) {
    // 拇指 4 与食指 8 紧密捏合（距离远小于 0.36 * palmSize），中指等保持伸展
    pts[4] = { x: ox - 0.09, y: oy - 0.27, z: 0 };
    pts[8] = { x: ox - 0.08, y: oy - 0.28, z: 0 };
  }

  return pts;
}

describe('21 点手部骨骼手势分类与防抖状态机', () => {
  it('准确识别五指张开（星海绽放）', () => {
    const hand = makeHand({ thumbOpen: true, fingersOpen: [true, true, true, true] });
    const res = classifyHandLandmarks(hand);
    expect(res.pose).toBe('open_palm');
    expect(res.extendedCount).toBe(5);
  });

  it('准确识别握紧拳头（引力聚树），不会被误判为捏合', () => {
    const hand = makeHand({ thumbOpen: false, fingersOpen: [false, false, false, false] });
    const res = classifyHandLandmarks(hand);
    expect(res.pose).toBe('closed_fist');
  });

  it('准确识别拇指食指捏合（隔空抓照片）', () => {
    const hand = makeHand({
      thumbOpen: true,
      fingersOpen: [false, true, true, true],
      pinch: true
    });
    const res = classifyHandLandmarks(hand);
    expect(res.pose).toBe('pinch');
    expect(res.pinchRatio).toBeLessThan(0.36);
  });

  it('状态机需连续帧确认且遵守冷却防抖', () => {
    const sm = new HandGestureStateMachine(3, 300);
    const openHand = makeHand({ thumbOpen: true, fingersOpen: [true, true, true, true] });
    const fistHand = makeHand({ thumbOpen: false, fingersOpen: [false, false, false, false] });

    // 前 2 帧不应提前切换
    expect(sm.update(openHand, 1000).poseChanged).toBe(false);
    expect(sm.update(openHand, 1050).poseChanged).toBe(false);
    // 第 3 帧确认切换为 open_palm
    const d3 = sm.update(openHand, 1100);
    expect(d3.poseChanged).toBe(true);
    expect(d3.stablePose).toBe('open_palm');

    // 冷却期内（< 300ms）即使连续 3 帧也不切换
    sm.update(fistHand, 1150);
    sm.update(fistHand, 1200);
    const blocked = sm.update(fistHand, 1250);
    expect(blocked.poseChanged).toBe(false);
    expect(blocked.stablePose).toBe('open_palm');

    // 超过冷却期后顺利切换为 closed_fist
    const switched = sm.update(fistHand, 1450);
    expect(switched.poseChanged).toBe(true);
    expect(switched.stablePose).toBe('closed_fist');
  });

  it('守卫测试：捏合态偶发 1~2 帧无手(null)不会击穿防抖误关灯箱', () => {
    const sm = new HandGestureStateMachine(3, 200);
    const pinchHand = makeHand({
      thumbOpen: true,
      fingersOpen: [false, true, true, true],
      pinch: true
    });
    sm.update(pinchHand, 100);
    sm.update(pinchHand, 150);
    const active = sm.update(pinchHand, 200);
    expect(active.stablePose).toBe('pinch');

    // 连续 2 帧丢失手部应仍保持 pinch
    expect(sm.update(null, 250).stablePose).toBe('pinch');
    expect(sm.update(null, 300).stablePose).toBe('pinch');
    // 第 3 帧连续无手才退出到 none
    const released = sm.update(null, 350);
    expect(released.poseChanged).toBe(true);
    expect(released.stablePose).toBe('none');
  });
});

describe('祝福贺卡 URL Hash 分享编解码与安全容错', () => {
  it('支持中文祝福语与主题完整往返编解码', () => {
    const hash = encodeShareHash('aurora', {
      title: '平安夜快乐 ✨',
      message: '愿漫天极光与星海照亮你的 2027！',
      signature: '你的好朋友'
    });
    expect(hash.startsWith('#card=')).toBe(true);

    const decoded = decodeShareHash(hash);
    expect(decoded?.themeId).toBe('aurora');
    expect(decoded?.card?.title).toBe('平安夜快乐 ✨');
    expect(decoded?.card?.message).toBe('愿漫天极光与星海照亮你的 2027！');
    expect(decoded?.card?.signature).toBe('你的好朋友');
  });

  it('面对畸形或损坏的 Hash 安全返回 null 不崩溃', () => {
    expect(decodeShareHash('')).toBeNull();
    expect(decodeShareHash('#other=123')).toBeNull();
    expect(decodeShareHash('#card=%%%not_base64%%%')).toBeNull();
  });

  it('过滤空白与非法控制字符，但保留贺卡正文换行排版', () => {
    const hash = encodeShareHash('champagne', {
      title: '   ',
      message: '第一行祝福\r\n第二行\u0000温暖',
      signature: ''
    });
    const decoded = decodeShareHash(hash);
    expect(decoded?.card?.title).toBe(DEFAULT_CARD.title);
    expect(decoded?.card?.message).toBe('第一行祝福\n第二行温暖');
    expect(decoded?.card?.signature).toBe(DEFAULT_CARD.signature);
  });

  it('守卫测试：原型链属性名绝不通过主题校验，防构造链接崩溃', () => {
    expect(isValidThemeId('toString')).toBe(false);
    expect(isValidThemeId('constructor')).toBe(false);
    expect(isValidThemeId('__proto__')).toBe(false);
    const forgedPayload = btoa(JSON.stringify({ t: 'toString', h: 'Hi' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    const decoded = decodeShareHash(`#card=${forgedPayload}`);
    expect(decoded?.themeId).toBeUndefined();
  });
});

describe('主题调色板与离线圣诞乐谱完整性', () => {
  it('四大主题全部注册且参数有效', () => {
    expect(THEME_ORDER).toHaveLength(4);
    for (const id of THEME_ORDER) {
      expect(isValidThemeId(id)).toBe(true);
      const t = THEMES[id];
      expect(t.ornaments.length).toBeGreaterThanOrEqual(4);
      expect(t.fireworkColors.length).toBeGreaterThanOrEqual(4);
      expect(t.bloomStrength).toBeGreaterThanOrEqual(0.3);
      expect(t.bloomStrength).toBeLessThanOrEqual(0.65);
    }
    expect(isValidThemeId('unknown')).toBe(false);
  });

  it('内置 3 首经典圣诞曲目时值与 MIDI 频率合法', () => {
    expect(CHRISTMAS_TRACKS).toHaveLength(3);
    expect(Math.round(midiToFreq(69))).toBe(440);
    for (const track of CHRISTMAS_TRACKS) {
      expect(track.bpm).toBeGreaterThan(60);
      expect(track.notes.length).toBeGreaterThan(20);
      for (const note of track.notes) {
        expect(note.beats).toBeGreaterThan(0);
        expect(note.midi).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
