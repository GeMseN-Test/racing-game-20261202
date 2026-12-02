// Sound: one job — every sound is synthesized with WebAudio, no audio files.
// Engine hum follows speed, skid hisses while drifting, beeps count the start.

export function makeAudio() {
  const audio = {
    ctx: null,
    muted: false,
    engineOsc: null,
    engineGain: null,
    skidGain: null,
    started: false,
  };

  audio.unlock = function unlock() {
    if (audio.started) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new Ctx();
      audio.started = true;
      // Engine: a sawtooth through a low-pass, pitch follows speed.
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 70;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(filter);
      filter.connect(audio.engineGain);
      audio.engineGain.connect(audio.ctx.destination);
      audio.engineOsc.start();
      // Skid: looped noise through a band-pass, gain follows drifting.
      const len = audio.ctx.sampleRate * 1;
      const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = audio.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = audio.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1400;
      audio.skidGain = audio.ctx.createGain();
      audio.skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(audio.skidGain);
      audio.skidGain.connect(audio.ctx.destination);
      noise.start();
    } catch {
      audio.ctx = null;
    }
  };

  audio.engine = function engine(speed, drifting, racing) {
    if (!audio.ctx || audio.muted) {
      if (audio.engineGain) audio.engineGain.gain.value = 0;
      if (audio.skidGain) audio.skidGain.gain.value = 0;
      return;
    }
    const t = audio.ctx.currentTime;
    const target = racing ? 0.045 + Math.abs(speed) / 540 * 0.05 : 0;
    audio.engineGain.gain.setTargetAtTime(target, t, 0.08);
    audio.engineOsc.frequency.setTargetAtTime(65 + Math.abs(speed) * 0.32, t, 0.08);
    audio.skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
  };

  audio.beep = function beep(freq, when, dur) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime + (when || 0);
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.18));
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start(t);
    osc.stop(t + (dur || 0.18) + 0.05);
  };

  audio.countdown = function countdown() {
    audio.beep(660, 0, 0.16);
    audio.beep(660, 1, 0.16);
    audio.beep(660, 2, 0.16);
    audio.beep(990, 3, 0.4);
  };

  audio.fanfare = function fanfare() {
    audio.beep(523, 0, 0.16);
    audio.beep(659, 0.16, 0.16);
    audio.beep(784, 0.32, 0.16);
    audio.beep(1047, 0.48, 0.45);
  };

  audio.toggleMute = function toggleMute() {
    audio.muted = !audio.muted;
    return audio.muted;
  };

  return audio;
}
