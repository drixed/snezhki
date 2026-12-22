// Весь звук синтезируется, файлов нет
let ac, master, noise, musicOn = false, step = 0, vol = 0.6, muted = false;
const apply = () => { if (master) master.gain.setTargetAtTime(muted ? 0 : vol, ac.currentTime, 0.03); };
export const setVolume = v => { vol = v; apply(); };
export const toggleMute = () => { muted = !muted; apply(); return muted; };
export const setMusic = v => { musicOn = v; };

export function initAudio() {
  if (ac) { ac.resume(); return; }
  ac = new AudioContext(); master = ac.createGain(); master.gain.value = muted ? 0 : vol; master.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.7; g.gain.value = 0.035;
  const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 0.13; lg.gain.value = 200; l.connect(lg).connect(f.frequency); l.start(); s.connect(f).connect(g).connect(master); s.start();
  const chords = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]], pat = [0, 2, 3, 1, 2, 3, 1, 2];
  setInterval(() => {
    if (!musicOn || ac.state !== 'running') return;
    const c = chords[(step >> 4) % 4];
    if (step % 2 === 0 || Math.random() < 0.35) tone(c[pat[step % 8]] + 12, 0.5, 0.035, 'triangle');
    if (step % 8 === 0) tone(c[0] - 12, 0.9, 0.08, 'sine');
    if (step % 4 === 2) hiss(6500, 0.05, 0.02); step++;
  }, 150);
}
function tone(midi, len, g, type = 'sine', slide = 0) {
  if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), a = ac.createGain(), f = 440 * 2 ** ((midi - 69) / 12);
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + len);
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(a).connect(master); o.start(t); o.stop(t + len);
}
function hiss(freq, len, g, to = freq, q = 1) {
  if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(1e-4, t + len); s.connect(f).connect(a).connect(master); s.start(t, Math.random()); s.stop(t + len);
}
export const sfx = {
  throw: () => hiss(700, 0.22, 0.5, 2600), foeThrow: v => hiss(500, 0.2, 0.3 * v, 1500), splat: v => { hiss(1400, 0.16, 0.8 * v, 300, 0.6); tone(40, 0.1, 0.25 * v, 'sine', 0.5); },
  hit: () => { hiss(2000, 0.14, 0.7, 400, 0.6); tone(74, 0.12, 0.13, 'triangle', 1.3); }, ko: () => { [69, 73, 76, 81].forEach((n, i) => setTimeout(tone, i * 55, n, 0.3, 0.12, 'triangle')); },
  hurt: () => { hiss(900, 0.3, 1, 200, 0.5); tone(50, 0.3, 0.35, 'sawtooth', 0.5); }, jump: () => { tone(60, 0.13, 0.09, 'sine', 1.6); hiss(900, 0.08, 0.15); }, jump2: () => tone(67, 0.16, 0.1, 'sine', 1.7),
  dash: () => hiss(400, 0.28, 0.6, 3200), step: () => hiss(1700 + Math.random() * 700, 0.06, 0.13, 900, 0.8), land: () => hiss(500, 0.14, 0.35, 200, 0.6),
  perfect: () => { tone(88, 0.7, 0.13, 'sine'); tone(95, 0.9, 0.09, 'sine'); }, parry: () => { tone(84, 0.35, 0.18, 'triangle'); tone(91, 0.4, 0.12, 'square', 1.01); }, pad: () => tone(48, 0.35, 0.28, 'triangle', 3),
  scoop: () => hiss(1100, 0.12, 0.3, 1900, 0.8), pick: () => { tone(76, 0.2, 0.13); setTimeout(tone, 90, 83, 0.3, 0.13); }, empty: () => tone(45, 0.08, 0.12, 'square'), warn: () => tone(79, 0.09, 0.07, 'square'),
  wave: () => [64, 67, 71, 76].forEach((n, i) => setTimeout(tone, i * 110, n, 0.6, 0.13, 'triangle')), over: () => [64, 60, 57, 52].forEach((n, i) => setTimeout(tone, i * 200, n, 0.7, 0.16, 'triangle')),
};
sfx.tick = () => tone(86, 0.04, 0.025, 'sine');
