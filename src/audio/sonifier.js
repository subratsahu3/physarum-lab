/**
 * Gentle pentatonic bio-sonification chime triggered when colonies link food nodes.
 */

const PENTATONIC_HZ = [220, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];

export class BioSonifier {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.noteIdx = 0;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled && !this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
      this.ctx.resume().catch(() => {});
    }
    return this.enabled;
  }

  playConnectionChime(count = 1) {
    if (!this.enabled || !this.ctx || count <= 0) return;
    const now = this.ctx.currentTime;
    const freq = PENTATONIC_HZ[this.noteIdx % PENTATONIC_HZ.length];
    this.noteIdx++;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.68);
  }
}
