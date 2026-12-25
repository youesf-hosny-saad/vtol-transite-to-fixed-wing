import type { PhysicsState } from '../types/simulation';

/**
 * Lightweight zero-dependency Web Audio API procedural sound engine.
 * Synthesizes rotor blade-pass hum, wind rush noise scaled to airspeed,
 * and subtle buffet rumble during wing stall.
 */
export class VtolAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rotorOsc: OscillatorNode | null = null;
  private rotorSubOsc: OscillatorNode | null = null;
  private rotorGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private enabled = false;

  public setEnabled(enable: boolean): void {
    this.enabled = enable;
    if (enable) {
      if (!this.ctx) {
        this.init();
      } else if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.18, this.ctx.currentTime, 0.08);
      }
    } else if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.08);
    }
  }

  private init(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // 1. Rotor harmonic hum (dual detuned oscillators)
    const rotorGain = ctx.createGain();
    rotorGain.gain.value = 0.25;
    const rotorFilter = ctx.createBiquadFilter();
    rotorFilter.type = 'lowpass';
    rotorFilter.frequency.value = 220;

    const rotorOsc = ctx.createOscillator();
    rotorOsc.type = 'sawtooth';
    rotorOsc.frequency.value = 62;

    const rotorSubOsc = ctx.createOscillator();
    rotorSubOsc.type = 'triangle';
    rotorSubOsc.frequency.value = 31;

    rotorOsc.connect(rotorFilter);
    rotorSubOsc.connect(rotorFilter);
    rotorFilter.connect(rotorGain);
    rotorGain.connect(masterGain);

    rotorOsc.start();
    rotorSubOsc.start();

    this.rotorOsc = rotorOsc;
    this.rotorSubOsc = rotorSubOsc;
    this.rotorGain = rotorGain;

    // 2. Filtered noise for airspeed rush & stall buffet
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;
    whiteNoise.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.9;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.05;

    whiteNoise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    whiteNoise.start();

    this.windFilter = windFilter;
    this.windGain = windGain;
  }

  public update(physics: PhysicsState): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const avgRpm = (physics.rpmLeftPct + physics.rpmRightPct) * 0.5;
    const baseFreq = 38 + (avgRpm / 100) * 66;

    this.rotorOsc?.frequency.setTargetAtTime(baseFreq, t, 0.08);
    this.rotorSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.08);
    this.rotorGain?.gain.setTargetAtTime(0.14 + (avgRpm / 100) * 0.22, t, 0.08);

    const airRatio = Math.min(1, physics.airspeedKmh / 200);
    const buffetBoost = physics.isStalling ? 0.28 : 0;
    this.windFilter?.frequency.setTargetAtTime(240 + airRatio * 980, t, 0.09);
    this.windGain?.gain.setTargetAtTime(0.04 + airRatio * 0.24 + buffetBoost, t, 0.09);
  }

  public triggerCrashImpact(): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || !this.masterGain) return;
    const t = this.ctx.currentTime;

    // Low-frequency impact thump
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(110, t);
    boom.frequency.exponentialRampToValueAtTime(24, t + 0.65);
    boomGain.gain.setValueAtTime(1.1, t);
    boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
    boom.connect(boomGain);
    boomGain.connect(this.masterGain);
    boom.start(t);
    boom.stop(t + 0.8);

    // Filtered debris crunch noise burst
    const len = Math.floor(this.ctx.sampleRate * 0.8);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.22));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, t);
    filter.frequency.exponentialRampToValueAtTime(140, t + 0.75);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.95, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(t);
  }

  public dispose(): void {
    try {
      this.rotorOsc?.stop();
      this.rotorSubOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore already closed
    }
    this.ctx = null;
  }
}
