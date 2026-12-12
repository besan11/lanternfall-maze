// Synthesised sound: every cue is an oscillator, no audio files.
// Footsteps echo differently in a dead end, so you can hear one coming.

let ctx = null;
let master = null;
let muted = false;

export function wakeAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

function tone(freq, seconds, { type = "sine", gain = 0.16, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + seconds);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

function noiseBurst(seconds, { gain = 0.12, delay = 0, lowpass = 900 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = lowpass;
  const env = ctx.createGain();
  env.gain.value = gain;
  src.connect(filter).connect(env).connect(master);
  src.start(t0);
}

export const sfx = {
  step(deadEnd) {
    noiseBurst(0.07, { gain: 0.05, lowpass: deadEnd ? 420 : 760 });
    if (deadEnd) tone(96, 0.16, { type: "triangle", gain: 0.05 });
  },
  bump() { tone(74, 0.1, { type: "triangle", gain: 0.09, slide: -22 }); },
  key() { [880, 1174, 1568].forEach((f, i) => tone(f, 0.22, { gain: 0.12, delay: i * 0.07 })); },
  relic() { tone(1318, 0.3, { gain: 0.1 }); tone(1975, 0.34, { gain: 0.07, delay: 0.06 }); },
  heart() { tone(523, 0.2, { type: "triangle", gain: 0.12 }); tone(784, 0.26, { type: "triangle", gain: 0.12, delay: 0.09 }); },
  chalk() { noiseBurst(0.12, { gain: 0.08, lowpass: 2400 }); },
  flare() { noiseBurst(0.5, { gain: 0.1, lowpass: 3200 }); tone(392, 0.4, { type: "sawtooth", gain: 0.03, slide: 240 }); },
  recall() { tone(1046, 0.35, { gain: 0.1, slide: -620 }); },
  wisp() { tone(1480, 0.28, { type: "sine", gain: 0.12, slide: -900 }); noiseBurst(0.2, { gain: 0.08 }); },
  gateLocked() { tone(196, 0.3, { type: "square", gain: 0.06 }); tone(147, 0.36, { type: "square", gain: 0.06, delay: 0.1 }); },
  gateOpen() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.5, { type: "triangle", gain: 0.13, delay: i * 0.11 })); },
  floodWarn() { tone(262, 0.4, { type: "triangle", gain: 0.14 }); tone(262, 0.4, { type: "triangle", gain: 0.14, delay: 0.45 }); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.65, { type: "triangle", gain: 0.13, delay: i * 0.13 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, { type: "triangle", gain: 0.12, delay: i * 0.16 })); },
  click() { tone(660, 0.07, { gain: 0.06 }); },
};
