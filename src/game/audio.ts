import { AudioSettings } from './types';

export type SfxName =
  | 'click'
  | 'coin'
  | 'build'
  | 'demolish'
  | 'combo'
  | 'repair'
  | 'tierUp'
  | 'error'
  | 'laser'
  | 'explosion'
  | 'paddle'
  | 'brick'
  | 'chomp'
  | 'powerup'
  | 'notePerfect'
  | 'noteGood'
  | 'noteMiss'
  | 'lineClear'
  | 'drop'
  | 'lap'
  | 'gameOver'
  | 'fanfare'
  | 'pickup'
  | 'hit';

export type AudioMode = 'silent' | 'floor' | 'minigame';

const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.7,
  music: 0.45,
  sfx: 0.7,
  ambience: 0.35,
  muted: false,
};

const AUDIO_STORAGE_KEY = 'eternal_arcade_audio_v1';

// Pleasant nostalgic C-major / A-minor synthwave-chiptune chord progression
const FLOOR_BASS_NOTES = [
  130.81, 130.81, 196.0, 130.81, // C3
  110.0, 110.0, 164.81, 110.0,   // A2
  87.31, 87.31, 130.81, 87.31,   // F2
  98.0, 98.0, 146.83, 123.47,    // G2
];

const FLOOR_LEAD_NOTES = [
  523.25, 0, 659.25, 587.33,
  523.25, 392.0, 440.0, 0,
  349.23, 440.0, 523.25, 659.25,
  587.33, 0, 493.88, 392.0,
  523.25, 659.25, 783.99, 659.25,
  523.25, 440.0, 392.0, 0,
  440.0, 523.25, 587.33, 659.25,
  783.99, 659.25, 587.33, 493.88,
];

const MINIGAME_BASS = [
  146.83, 146.83, 220.0, 146.83,
  116.54, 116.54, 174.61, 116.54,
  130.81, 130.81, 196.0, 130.81,
  110.0, 130.81, 146.83, 164.81,
];

const MINIGAME_ARP = [
  587.33, 698.46, 880.0, 698.46,
  587.33, 698.46, 880.0, 1046.5,
  466.16, 587.33, 698.46, 587.33,
  523.25, 659.25, 783.99, 659.25,
];

class ArcadeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private settings: AudioSettings;
  private mode: AudioMode = 'silent';
  private musicTimer: number | null = null;
  private ambienceTimer: number | null = null;
  private ambienceNoiseNode: AudioBufferSourceNode | null = null;
  private stepIndex = 0;
  private isMinigameMutedMusic = false;
  private probeDepth = 0;

  // Synchronous, scoped test suppression: never persists or changes audio preferences.
  public silentProbe<T>(fn: () => T): T {
    this.probeDepth++;
    try { return fn(); } finally { this.probeDepth--; }
  }

  constructor() {
    this.settings = this.loadSettings();
  }

  private loadSettings(): AudioSettings {
    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_AUDIO_SETTINGS, ...parsed };
      }
    } catch {
      // ignore storage failure
    }
    return { ...DEFAULT_AUDIO_SETTINGS };
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public updateSettings(partial: Partial<AudioSettings>): AudioSettings {
    this.settings = { ...this.settings, ...partial };
    this.saveSettings();
    this.applyGains();
    return { ...this.settings };
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyGains();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.ambienceGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const masterVal = this.settings.muted ? 0 : this.settings.master;
    this.masterGain.gain.setTargetAtTime(masterVal, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.settings.music * 0.28, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx * 0.5, now, 0.02);
    this.ambienceGain.gain.setTargetAtTime(
      this.mode === 'floor' ? this.settings.ambience * 0.22 : 0,
      now,
      0.08
    );
  }

  public setMode(mode: AudioMode, muteAutoMusic = false): void {
    this.mode = mode;
    this.isMinigameMutedMusic = muteAutoMusic;
    this.stopLoops();
    this.applyGains();

    if (mode === 'silent') return;

    this.unlock();
    if (!this.ctx) return;

    if (!this.isMinigameMutedMusic) {
      const stepMs = mode === 'floor' ? 240 : 165;
      this.stepIndex = 0;
      this.musicTimer = window.setInterval(() => {
        this.tickMusic();
      }, stepMs);
    }

    if (mode === 'floor') {
      this.startFloorAmbience();
    }
  }

  public stopAll(): void {
    this.mode = 'silent';
    this.stopLoops();
    this.applyGains();
  }

  private stopLoops(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ambienceTimer !== null) {
      window.clearInterval(this.ambienceTimer);
      this.ambienceTimer = null;
    }
    if (this.ambienceNoiseNode) {
      try {
        this.ambienceNoiseNode.stop();
        this.ambienceNoiseNode.disconnect();
      } catch {
        // ignore
      }
      this.ambienceNoiseNode = null;
    }
  }

  private startFloorAmbience(): void {
    if (!this.ctx || !this.ambienceGain) return;
    // Soft warm room air / subtle crowd murmur using low-passed pink-ish noise
    try {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.14;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      src.connect(filter);
      filter.connect(this.ambienceGain);
      src.start();
      this.ambienceNoiseNode = src;
    } catch {
      // ignore
    }

    // Occasional distant soft arcade bleeps in the background
    this.ambienceTimer = window.setInterval(() => {
      if (!this.ctx || !this.ambienceGain || this.mode !== 'floor' || this.settings.muted) return;
      if (this.ctx.state !== 'running') return;
      if (Math.random() > 0.45) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const freqs = [660, 880, 990, 1175, 1320];
      const f = freqs[Math.floor(Math.random() * freqs.length)];
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * (Math.random() > 0.5 ? 1.25 : 0.8), now + 0.09);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(this.ambienceGain);
      osc.start(now);
      osc.stop(now + 0.12);
    }, 950);
  }

  private tickMusic(): void {
    if (!this.ctx || !this.musicGain || this.settings.muted || this.settings.music <= 0.01) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const step = this.stepIndex++;

    if (this.mode === 'floor') {
      const bassFreq = FLOOR_BASS_NOTES[step % FLOOR_BASS_NOTES.length];
      const leadFreq = FLOOR_LEAD_NOTES[step % FLOOR_LEAD_NOTES.length];

      // Warm bass pulse
      if (step % 2 === 0 && bassFreq > 0) {
        this.playTone(bassFreq, 'triangle', 0.28, 0.26, this.musicGain, now);
      }
      // Soft retro melody
      if (leadFreq > 0) {
        this.playTone(leadFreq, 'square', 0.16, 0.11, this.musicGain, now, 1800);
      }
    } else if (this.mode === 'minigame') {
      const bassFreq = MINIGAME_BASS[step % MINIGAME_BASS.length];
      const arpFreq = MINIGAME_ARP[step % MINIGAME_ARP.length];
      this.playTone(bassFreq, 'triangle', 0.14, 0.24, this.musicGain, now);
      if (step % 2 === 0) {
        this.playTone(arpFreq, 'square', 0.11, 0.09, this.musicGain, now, 2200);
      }
    }
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    dest: AudioNode,
    startTime: number,
    lowpassHz?: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (lowpassHz) {
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = lowpassHz;
      osc.connect(flt);
      flt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public playBeatNote(lane: number): void {
    if (this.probeDepth) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const laneFreqs = [261.63, 329.63, 392.0, 523.25];
    const now = this.ctx.currentTime;
    this.playTone(laneFreqs[lane % 4], 'triangle', 0.14, 0.35, this.sfxGain, now);
  }

  public playSfx(name: SfxName): void {
    if (this.probeDepth) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted || this.settings.sfx <= 0.01) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const dest = this.sfxGain;

    switch (name) {
      case 'click':
        this.playTone(540, 'triangle', 0.045, 0.18, dest, now);
        break;
      case 'coin':
        this.playTone(987.77, 'square', 0.07, 0.16, dest, now, 2600);
        this.playTone(1318.51, 'square', 0.14, 0.18, dest, now + 0.055, 2600);
        break;
      case 'build':
        this.playTone(220, 'triangle', 0.09, 0.3, dest, now);
        this.playTone(330, 'square', 0.1, 0.16, dest, now + 0.05, 1800);
        this.playTone(440, 'square', 0.12, 0.16, dest, now + 0.1, 2000);
        break;
      case 'demolish':
        this.playTone(260, 'sawtooth', 0.11, 0.2, dest, now, 900);
        this.playTone(140, 'sawtooth', 0.14, 0.22, dest, now + 0.06, 700);
        break;
      case 'combo':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this.playTone(f, 'square', 0.14, 0.17, dest, now + idx * 0.06, 2800);
        });
        break;
      case 'repair':
        this.playTone(440, 'triangle', 0.07, 0.22, dest, now);
        this.playTone(660, 'triangle', 0.1, 0.22, dest, now + 0.07);
        break;
      case 'tierUp':
      case 'fanfare':
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, idx) => {
          this.playTone(f, 'square', 0.22, 0.18, dest, now + idx * 0.08, 3200);
        });
        break;
      case 'error':
        this.playTone(190, 'sawtooth', 0.12, 0.22, dest, now, 900);
        this.playTone(150, 'sawtooth', 0.14, 0.22, dest, now + 0.09, 800);
        break;
      case 'laser': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }
      case 'explosion': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
        g.gain.setValueAtTime(0.28, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.2);
        break;
      }
      case 'paddle':
        this.playTone(480, 'triangle', 0.06, 0.26, dest, now);
        break;
      case 'brick':
        this.playTone(720 + Math.random() * 140, 'square', 0.065, 0.16, dest, now, 2600);
        break;
      case 'chomp':
        this.playTone(340, 'triangle', 0.04, 0.14, dest, now);
        this.playTone(460, 'triangle', 0.04, 0.14, dest, now + 0.035);
        break;
      case 'powerup':
        [440, 554.37, 659.25, 880].forEach((f, i) => {
          this.playTone(f, 'triangle', 0.09, 0.22, dest, now + i * 0.045);
        });
        break;
      case 'notePerfect':
        this.playTone(880, 'triangle', 0.1, 0.25, dest, now);
        this.playTone(1318.5, 'sine', 0.12, 0.18, dest, now + 0.02);
        break;
      case 'noteGood':
        this.playTone(659.25, 'triangle', 0.09, 0.2, dest, now);
        break;
      case 'noteMiss':
        this.playTone(165, 'sawtooth', 0.11, 0.18, dest, now, 700);
        break;
      case 'lineClear':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.playTone(f, 'triangle', 0.11, 0.24, dest, now + i * 0.04);
        });
        break;
      case 'drop':
        this.playTone(190, 'triangle', 0.06, 0.22, dest, now);
        break;
      case 'lap':
        this.playTone(587.33, 'square', 0.08, 0.18, dest, now, 2400);
        this.playTone(880, 'square', 0.14, 0.2, dest, now + 0.08, 2400);
        break;
      case 'gameOver':
        [392, 349.23, 311.13, 261.63].forEach((f, i) => {
          this.playTone(f, 'sawtooth', 0.18, 0.18, dest, now + i * 0.12, 1200);
        });
        break;
      case 'pickup':
        this.playTone(659.25, 'triangle', 0.06, 0.22, dest, now);
        this.playTone(987.77, 'triangle', 0.09, 0.22, dest, now + 0.05);
        break;
      case 'hit':
        this.playTone(280, 'square', 0.055, 0.2, dest, now, 1600);
        this.playTone(170, 'triangle', 0.06, 0.22, dest, now + 0.03);
        break;
    }
  }
}

export const audioEngine = new ArcadeAudioEngine();
