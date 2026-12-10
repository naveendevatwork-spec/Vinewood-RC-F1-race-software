// Web Audio API helper for race sounds

class SoundManager {
  private audioCtx: AudioContext | null = null;

  private init() {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  public playBeep(freq = 880, type: OscillatorType = 'sine', durationSec = 0.15) {
    try {
      this.init();
      if (!this.audioCtx) return;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.2, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.audioCtx.currentTime + durationSec);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + durationSec);
    } catch {
      // Ignore audio autoplay policies if restricted
    }
  }

  public playStartLightBeep(isGreen = false) {
    if (isGreen) {
      this.playBeep(1046.50, 'triangle', 0.5); // High C pitch green light go!
    } else {
      this.playBeep(440, 'sine', 0.2); // Low A pitch red light
    }
  }

  public playLapCrossingBeep(isBestLap = false) {
    if (isBestLap) {
      // High double chime
      this.playBeep(987.77, 'sine', 0.12);
      setTimeout(() => this.playBeep(1318.51, 'sine', 0.25), 130);
    } else {
      this.playBeep(783.99, 'sine', 0.15);
    }
  }
}

export const soundManager = new SoundManager();
