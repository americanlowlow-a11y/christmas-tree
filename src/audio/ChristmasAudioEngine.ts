import { CHRISTMAS_TRACKS, midiToFreq } from './melodies';
import type { SceneAudioSignal } from '../scene/ChristmasScene';

export class ChristmasAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isPlaying = false;
  private trackIndex = 0;
  private noteIndex = 0;
  private nextNoteTime = 0;
  private schedulerId: number | null = null;

  // 自定义本地音乐播放管线
  private customAudioEl: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private customSourceNode: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private usingCustomAudio = false;

  // 实时律动包络（低延迟由调度器驱动，或本地音乐 FFT 驱动）
  private beatEnergy = 0;
  private midEnergy = 0;
  private trebleEnergy = 0;
  private pausedByVisibility = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.55;

      // 柔和立体声延迟混响，营造星光音乐盒空间感
      this.delayNode = this.ctx.createDelay(0.6);
      this.delayNode.delayTime.value = 0.24;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.28;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2600;

      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.delayNode);
      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  getTrackName(): string {
    return CHRISTMAS_TRACKS[this.trackIndex]?.name ?? '';
  }

  getTrackIndex(): number {
    return this.trackIndex;
  }

  getPlaying(): boolean {
    return this.isPlaying;
  }

  async play(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.pausedByVisibility = false;

    if (this.usingCustomAudio && this.customAudioEl) {
      await this.customAudioEl.play().catch(() => {
        // 忽略受限播放异常
      });
      return;
    }

    this.nextNoteTime = ctx.currentTime + 0.06;
    this.startScheduler();
  }

  pause(): void {
    this.isPlaying = false;
    this.stopScheduler();
    if (this.customAudioEl && !this.customAudioEl.paused) {
      this.customAudioEl.pause();
    }
  }

  async toggle(): Promise<boolean> {
    if (this.isPlaying) {
      this.pause();
      return false;
    }
    await this.play();
    return true;
  }

  nextTrack(): number {
    this.usingCustomAudio = false;
    if (this.customAudioEl) {
      this.customAudioEl.pause();
    }
    this.trackIndex = (this.trackIndex + 1) % CHRISTMAS_TRACKS.length;
    this.noteIndex = 0;
    if (this.isPlaying && this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.08;
      this.startScheduler();
    }
    return this.trackIndex;
  }

  async loadCustomAudioFile(file: File): Promise<string> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const nextUrl = URL.createObjectURL(file);
    const prevUrl = this.customObjectUrl;
    const prevUsingCustom = this.usingCustomAudio;
    const prevPlaying = this.isPlaying;

    if (!this.customAudioEl) {
      this.customAudioEl = new Audio();
      this.customAudioEl.loop = true;
      this.customAudioEl.crossOrigin = 'anonymous';
      this.customSourceNode = ctx.createMediaElementSource(this.customAudioEl);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);
      this.customSourceNode.connect(this.analyser);
      this.analyser.connect(this.masterGain ?? ctx.destination);
    }

    const prevSrc = this.customAudioEl.src;
    this.customAudioEl.src = nextUrl;

    try {
      await this.customAudioEl.play();
    } catch (err) {
      // 播放/解码失败时彻底回滚，不中断原有播放与状态一致性
      URL.revokeObjectURL(nextUrl);
      if (prevSrc && prevUsingCustom) {
        this.customAudioEl.src = prevSrc;
        this.usingCustomAudio = true;
        if (prevPlaying) {
          this.isPlaying = true;
          void this.customAudioEl.play().catch(() => {
            this.isPlaying = false;
          });
        } else {
          this.isPlaying = false;
        }
      } else {
        this.customAudioEl.removeAttribute('src');
        this.customAudioEl.load();
        this.usingCustomAudio = prevUsingCustom;
        this.isPlaying = prevPlaying;
      }
      throw err;
    }

    // 确认播放成功后才停用合成器并替换旧 URL
    this.stopScheduler();
    if (prevUrl) {
      URL.revokeObjectURL(prevUrl);
    }
    this.customObjectUrl = nextUrl;
    this.usingCustomAudio = true;
    this.isPlaying = true;
    return file.name.replace(/\.[^.]+$/, '').slice(0, 26);
  }

  handleVisibilityChange(hidden: boolean): void {
    if (hidden && this.isPlaying) {
      this.pausedByVisibility = true;
      this.pause();
    } else if (!hidden && this.pausedByVisibility) {
      this.pausedByVisibility = false;
      void this.play();
    }
  }

  private startScheduler(): void {
    this.stopScheduler();
    this.schedulerId = window.setInterval(() => this.scheduleAhead(), 35);
  }

  private stopScheduler(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private scheduleAhead(): void {
    if (!this.ctx || !this.isPlaying || this.usingCustomAudio) return;
    const track = CHRISTMAS_TRACKS[this.trackIndex];
    const secPerBeat = 60 / track.bpm;

    // 防止锁屏/卡顿恢复后 nextNoteTime 大幅落后造成单帧海量音频节点爆音
    if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }

    while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
      const note = track.notes[this.noteIndex];
      const dur = note.beats * secPerBeat;
      if (note.midi > 0) {
        this.triggerCelesta(this.nextNoteTime, midiToFreq(note.midi), dur);
        this.midEnergy = Math.min(1, this.midEnergy + 0.55);
        this.trebleEnergy = Math.min(1, this.trebleEnergy + 0.65);
      }
      if (note.bass) {
        this.triggerWarmPad(this.nextNoteTime, midiToFreq(note.bass), dur * 1.65);
      }
      if (note.accent) {
        this.triggerSleighBell(this.nextNoteTime);
        this.beatEnergy = 1.0;
      }

      this.nextNoteTime += dur;
      this.noteIndex = (this.noteIndex + 1) % track.notes.length;
    }
  }

  private triggerCelesta(startTime: number, freq: number, duration: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.18;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.24, startTime + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + Math.max(0.45, duration * 1.35));

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.masterGain);

    const stopTime = startTime + Math.max(0.55, duration * 1.45);
    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(stopTime);
    osc2.stop(stopTime);
  }

  private triggerWarmPad(startTime: number, freq: number, duration: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.value = 540;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.16, startTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + Math.max(0.8, duration));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + Math.max(0.9, duration + 0.1));
  }

  private triggerSleighBell(startTime: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 6800;
    filter.Q.value = 5.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.055, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(startTime);
    src.stop(startTime + 0.16);
  }

  playChime(pitchOffset = 0): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [72, 76, 79, 84];
    const midi = notes[Math.abs(pitchOffset) % notes.length];
    this.triggerCelesta(now, midiToFreq(midi), 0.75);
    this.trebleEnergy = Math.min(1, this.trebleEnergy + 0.7);
  }

  playFireworkBurst(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 低频温柔烟花绽放冲击
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(115, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.32);
    boomGain.gain.setValueAtTime(0.16, now);
    boomGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
    boom.connect(boomGain);
    boomGain.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.38);

    // 星火星光轻响
    const crackle = this.ctx.createBufferSource();
    crackle.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 3400;
    hp.Q.value = 1.2;
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.09, now + 0.02);
    cGain.gain.exponentialRampToValueAtTime(0.0006, now + 0.48);
    crackle.connect(hp);
    hp.connect(cGain);
    cGain.connect(this.masterGain);
    crackle.start(now + 0.02);
    crackle.stop(now + 0.5);

    this.beatEnergy = Math.min(1, this.beatEnergy + 0.6);
  }

  sampleSignal(dt: number): SceneAudioSignal {
    if (this.usingCustomAudio && this.isPlaying && this.analyser && this.freqBins) {
      this.analyser.getByteFrequencyData(this.freqBins);
      let bassSum = 0;
      let midSum = 0;
      let trebleSum = 0;
      for (let i = 0; i < 10; i += 1) bassSum += this.freqBins[i];
      for (let i = 10; i < 36; i += 1) midSum += this.freqBins[i];
      for (let i = 36; i < 84; i += 1) trebleSum += this.freqBins[i];
      this.beatEnergy = Math.min(1, (bassSum / (10 * 255)) * 1.4);
      this.midEnergy = Math.min(1, (midSum / (26 * 255)) * 1.5);
      this.trebleEnergy = Math.min(1, (trebleSum / (48 * 255)) * 1.7);
    } else {
      const decay = Math.pow(0.86, dt * 60);
      this.beatEnergy *= decay;
      this.midEnergy *= Math.pow(0.9, dt * 60);
      this.trebleEnergy *= Math.pow(0.88, dt * 60);
    }

    return {
      beat: this.beatEnergy,
      mid: this.midEnergy,
      treble: this.trebleEnergy
    };
  }

  dispose(): void {
    this.pause();
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
