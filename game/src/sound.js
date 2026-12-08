// sound.js — WebAudio-synthesised sound for Turf Clash 5v5.
// One job: every sound effect (kick thump, pass tick, whistle, crowd swell)
// is generated with oscillators and noise buffers. No audio files exist.

export function createSound() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let started = false;

  function ensureContext() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function startCrowdAmbience() {
    if (!ensureContext() || started) return;
    started = true;
    // Looping filtered noise = a soft stadium murmur.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03; // brown-ish
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 480;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.05;
    src.connect(filter); filter.connect(crowdGain); crowdGain.connect(master);
    src.start();
  }

  function blip(freqFrom, freqTo, seconds, type, volume) {
    if (!ensureContext()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + seconds + 0.02);
  }

  return {
    unlock() { startCrowdAmbience(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    kick(power = 0.5) { blip(150 + power * 60, 45, 0.14, 'sine', 0.5 + power * 0.3); },
    pass() { blip(300, 140, 0.07, 'triangle', 0.28); },
    bounce() { blip(190, 90, 0.06, 'sine', 0.16); },
    whistle(times = 1) {
      if (!ensureContext()) return;
      for (let i = 0; i < times; i++) {
        setTimeout(() => blip(2350, 2250, 0.28, 'square', 0.10), i * 340);
      }
    },
    crowdSwell() {
      if (!crowdGain || !ctx) return;
      const t = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(0.30, t + 0.25);
      crowdGain.gain.exponentialRampToValueAtTime(0.05, t + 3.2);
    },
  };
}
