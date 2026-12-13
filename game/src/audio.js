// All sound is synthesized with WebAudio — no audio files, no network.
// The context is created lazily on the first user gesture, per browser policy.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientNodes = null;
  }

  /** Create/resume the context. Call from a click or key handler. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.startAmbient();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.linearRampToValueAtTime(
        muted ? 0 : 0.9, this.ctx.currentTime + 0.08);
    }
  }

  /** A slow two-oscillator dusk pad, barely there under the garden. */
  startAmbient() {
    if (!this.ctx || this.ambientNodes) return;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    gain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 3);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 196; // G3
    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = 294.6; // ~D4, a fifth above
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    oscA.start();
    oscB.start();
    lfo.start();
    this.ambientNodes = { oscA, oscB, lfo, gain };
  }

  /** One soft synthesized note with an exponential decay envelope. */
  tone(freq, { type = 'sine', dur = 0.25, gain = 0.12, delay = 0, slideTo = null } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  step() {
    // A muffled footfall on stone: short filtered noise-like thump via a
    // fast pitch drop on a triangle wave, kept very quiet.
    this.tone(140 + Math.random() * 30, { type: 'triangle', dur: 0.07, gain: 0.025, slideTo: 70 });
  }

  pickup() {
    this.tone(880, { dur: 0.22, gain: 0.09 });
    this.tone(1318.5, { dur: 0.34, gain: 0.08, delay: 0.09 });
    this.tone(1760, { dur: 0.4, gain: 0.05, delay: 0.18 });
  }

  mothHit() {
    this.tone(220, { type: 'sawtooth', dur: 0.28, gain: 0.05, slideTo: 82 });
    this.tone(110, { type: 'triangle', dur: 0.32, gain: 0.09, slideTo: 55 });
  }

  click() {
    this.tone(660, { type: 'triangle', dur: 0.08, gain: 0.05 });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      this.tone(freq, { dur: 0.55, gain: 0.09, delay: i * 0.13 });
      this.tone(freq / 2, { type: 'triangle', dur: 0.55, gain: 0.04, delay: i * 0.13 });
    });
  }

  levelStart() {
    this.tone(392, { dur: 0.3, gain: 0.06 });
    this.tone(587.33, { dur: 0.42, gain: 0.06, delay: 0.12 });
  }
}
