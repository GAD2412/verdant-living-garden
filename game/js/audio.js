// Original procedural audio (WebAudio, no files): a wind bed, birdsong, rain hiss, water trickle and short action sounds.
// Starts on the first user gesture, as browsers require.

let ctx = null, master, ambient = {}, muted = false;

function noiseBuffer(sec = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0; for (let i = 0; i < d.length; i++) { last = (last + (Math.random() * 2 - 1) * 0.12) * 0.98; d[i] = last * 3; }
  return b;
}
function noiseLoop(freq, q, gain, type = 'bandpass') {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = gain; src.connect(f).connect(g).connect(master); src.start();
  return { f, g };
}
function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function burst(freq, q, dur, gain, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, src = ctx.createBufferSource(); src.buffer = noiseBuffer(0.6);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + dur + 0.05);
}

export const audio = {
  start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
      ambient.wind = noiseLoop(380, 0.6, 0.05); ambient.rain = noiseLoop(5200, 0.5, 0); ambient.water = noiseLoop(1500, 1.4, 0.012);
      this.birdTimer = setInterval(() => { if (!muted && Math.random() < 0.6 && ambient.birds !== 0) this.bird(); }, 2600);
    } catch { ctx = null; }
  },
  mood({ rain = 0, wind = 0.4, season = 0 } = {}) {
    if (!ctx) return;
    ambient.rain.g.gain.setTargetAtTime(rain * 0.07, ctx.currentTime, 0.6);
    ambient.wind.g.gain.setTargetAtTime(0.03 + wind * 0.06, ctx.currentTime, 0.6);
    ambient.wind.f.frequency.setTargetAtTime(260 + wind * 380, ctx.currentTime, 0.6);
    ambient.birds = season === 3 || rain > 0.5 ? 0 : 1;
  },
  mute(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
  toggleMute() { this.mute(!muted); return muted; },
  bird() { const b = 2400 + Math.random() * 1400; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) tone(b + i * 160, 0.09, { type: 'sine', gain: 0.045, slide: 500, delay: i * 0.11 }); },
  click() { tone(520, 0.05, { type: 'triangle', gain: 0.06 }); },
  deny() { tone(190, 0.16, { type: 'sawtooth', gain: 0.06, slide: -60 }); },
  step() { burst(300, 2, 0.08, 0.05); },
  dig() { burst(220, 1.2, 0.2, 0.2); burst(120, 1, 0.25, 0.15, 0.05); },
  plant() { burst(250, 1, 0.12, 0.12); tone(420, 0.12, { type: 'sine', gain: 0.07, slide: 260, delay: 0.05 }); },
  splash() { burst(2400, 0.8, 0.28, 0.08); burst(1200, 1.2, 0.3, 0.07, 0.04); },
  pour() { burst(3000, 0.6, 0.12, 0.05); },
  refill() { for (let i = 0; i < 5; i++) burst(1000 + i * 150, 2, 0.18, 0.07, i * 0.07); },
  harvest() { tone(660, 0.12, { gain: 0.1 }); tone(880, 0.18, { gain: 0.1, delay: 0.09 }); tone(1320, 0.28, { gain: 0.08, delay: 0.18 }); },
  coin() { tone(1040, 0.07, { type: 'square', gain: 0.05 }); tone(1560, 0.2, { type: 'square', gain: 0.05, delay: 0.07 }); },
  gate() { burst(180, 1.5, 0.35, 0.18); tone(120, 0.25, { type: 'triangle', gain: 0.08, slide: -30 }); },
  snip() { burst(5000, 3, 0.05, 0.1); burst(4200, 3, 0.05, 0.08, 0.08); },
  newDay() { [392, 494, 587, 784].forEach((f, i) => tone(f, 0.55, { gain: 0.07, delay: i * 0.13 })); },
  fanfare() { [523, 659, 784, 1047, 784, 1047, 1318].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.1, delay: i * 0.16 })); },
  bloom() { tone(880, 0.3, { gain: 0.05 }); tone(1175, 0.4, { gain: 0.05, delay: 0.1 }); },
};
