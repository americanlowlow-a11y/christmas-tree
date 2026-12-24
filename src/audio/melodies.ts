export interface MelodyNote {
  /** MIDI 音高，0 表示休止符 */
  midi: number;
  /** 节拍时值（以四分音符为 1） */
  beats: number;
  /** 可选和弦伴奏低音 MIDI */
  bass?: number;
  /** 是否重拍（触发粒子律动脉冲） */
  accent?: boolean;
}

export interface ChristmasTrack {
  id: string;
  name: string;
  bpm: number;
  notes: MelodyNote[];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 经典公版圣诞旋律原创编曲（八音盒 + 暖弦低音）
export const CHRISTMAS_TRACKS: ChristmasTrack[] = [
  {
    id: 'merry-christmas',
    name: 'We Wish You a Merry Christmas',
    bpm: 138,
    notes: [
      { midi: 62, beats: 1, bass: 55 },
      { midi: 67, beats: 1, bass: 55, accent: true },
      { midi: 67, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 0.5 },
      { midi: 66, beats: 0.5 },
      { midi: 64, beats: 1, bass: 48, accent: true },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1, bass: 52 },
      { midi: 69, beats: 1, bass: 57, accent: true },
      { midi: 69, beats: 0.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 0.5 },
      { midi: 66, beats: 1, bass: 50, accent: true },
      { midi: 62, beats: 1 },
      { midi: 62, beats: 1, bass: 50 },
      { midi: 71, beats: 1, bass: 59, accent: true },
      { midi: 71, beats: 0.5 },
      { midi: 72, beats: 0.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1, bass: 52, accent: true },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 0.5, bass: 48 },
      { midi: 62, beats: 0.5 },
      { midi: 64, beats: 1, bass: 48, accent: true },
      { midi: 69, beats: 1, bass: 50 },
      { midi: 66, beats: 1, bass: 50 },
      { midi: 67, beats: 2, bass: 55, accent: true },
      { midi: 0, beats: 1 }
    ]
  },
  {
    id: 'jingle-bells',
    name: 'Jingle Bells',
    bpm: 132,
    notes: [
      { midi: 64, beats: 1, bass: 48, accent: true },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 2, bass: 55, accent: true },
      { midi: 64, beats: 1, bass: 48, accent: true },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 2, bass: 55, accent: true },
      { midi: 64, beats: 1, bass: 48, accent: true },
      { midi: 67, beats: 1 },
      { midi: 60, beats: 1.5, bass: 52, accent: true },
      { midi: 62, beats: 0.5 },
      { midi: 64, beats: 3.5, bass: 48, accent: true },
      { midi: 0, beats: 0.5 },
      { midi: 65, beats: 1, bass: 53, accent: true },
      { midi: 65, beats: 1 },
      { midi: 65, beats: 1.5, bass: 53, accent: true },
      { midi: 65, beats: 0.5 },
      { midi: 65, beats: 1, bass: 48, accent: true },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1, bass: 52 },
      { midi: 64, beats: 0.5 },
      { midi: 64, beats: 0.5 },
      { midi: 67, beats: 1, bass: 55, accent: true },
      { midi: 67, beats: 1 },
      { midi: 65, beats: 1, bass: 55 },
      { midi: 62, beats: 1 },
      { midi: 60, beats: 3.5, bass: 48, accent: true },
      { midi: 0, beats: 0.5 }
    ]
  },
  {
    id: 'silent-night',
    name: 'Silent Night（平安夜）',
    bpm: 90,
    notes: [
      { midi: 67, beats: 1.5, bass: 48, accent: true },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 64, beats: 3, bass: 48, accent: true },
      { midi: 67, beats: 1.5, bass: 48, accent: true },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 64, beats: 3, bass: 52, accent: true },
      { midi: 74, beats: 2, bass: 55, accent: true },
      { midi: 74, beats: 1 },
      { midi: 71, beats: 3, bass: 55, accent: true },
      { midi: 72, beats: 2, bass: 48, accent: true },
      { midi: 72, beats: 1 },
      { midi: 67, beats: 3, bass: 48, accent: true },
      { midi: 69, beats: 2, bass: 53, accent: true },
      { midi: 69, beats: 1 },
      { midi: 72, beats: 1.5, bass: 53, accent: true },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 1 },
      { midi: 67, beats: 1.5, bass: 48, accent: true },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 64, beats: 3, bass: 48, accent: true },
      { midi: 74, beats: 2, bass: 55, accent: true },
      { midi: 74, beats: 1 },
      { midi: 77, beats: 1.5, bass: 55, accent: true },
      { midi: 74, beats: 0.5 },
      { midi: 71, beats: 1 },
      { midi: 72, beats: 3, bass: 48, accent: true },
      { midi: 76, beats: 3, bass: 52, accent: true },
      { midi: 72, beats: 1.5, bass: 55, accent: true },
      { midi: 67, beats: 0.5 },
      { midi: 64, beats: 1 },
      { midi: 67, beats: 1.5, bass: 55 },
      { midi: 65, beats: 0.5 },
      { midi: 62, beats: 1 },
      { midi: 60, beats: 4, bass: 48, accent: true }
    ]
  }
];
