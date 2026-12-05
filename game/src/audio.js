// Sound, synthesised live with WebAudio — no audio files, nothing to load.
// A scan pings, a discovery chimes, a hit thuds, and the thruster hums while
// you burn. Everything starts on the first user gesture (browsers demand it)
// and the M key, or the mute button, silences it all.

export function createAudio() {
  let context = null;
  let muted = false;
  let hum = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** Call from any user gesture: unlocks audio for the session. */
  function unlock() {
    const ctx = ensure();
    if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, duration, type, gain, when = 0, slideTo = null) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  function scanPing() {
    tone(880, 0.5, 'sine', 0.12, 0, 1320);
  }

  function discoveryChime() {
    tone(523.25, 0.35, 'sine', 0.14);
    tone(659.25, 0.35, 'sine', 0.14, 0.09);
    tone(783.99, 0.55, 'sine', 0.16, 0.18);
  }

  function hitThud() {
    tone(110, 0.25, 'square', 0.16, 0, 55);
  }

  function refuelTick() {
    tone(1200, 0.08, 'sine', 0.05);
  }

  function winFanfare() {
    tone(523.25, 0.3, 'triangle', 0.14);
    tone(659.25, 0.3, 'triangle', 0.14, 0.12);
    tone(783.99, 0.3, 'triangle', 0.14, 0.24);
    tone(1046.5, 0.7, 'triangle', 0.16, 0.36);
  }

  /** The thruster hum follows `on`: a low sawtooth that starts and stops. */
  function setThrust(on) {
    if (muted || !on) {
      if (hum !== null) {
        try { hum.gain.gain.setTargetAtTime(0.0001, context.currentTime, 0.05); hum.osc.stop(context.currentTime + 0.2); } catch { /* already stopped */ }
        hum = null;
      }
      return;
    }
    if (hum !== null) return;
    const ctx = ensure();
    if (ctx === null) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(68, ctx.currentTime);
    amp.gain.setValueAtTime(0.0001, ctx.currentTime);
    amp.gain.setTargetAtTime(0.045, ctx.currentTime, 0.08);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    hum = { osc, gain: amp };
  }

  function toggleMute() {
    muted = !muted;
    if (muted) setThrust(false);
    return muted;
  }

  return { unlock, scanPing, discoveryChime, hitThud, refuelTick, winFanfare, setThrust, toggleMute, isMuted: () => muted };
}
