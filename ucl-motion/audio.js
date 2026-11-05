// Procedural soundtrack synced to the visual timeline (120 BPM).
// Usage: node audio.js out.wav
const fs = require('fs');
const SR = 48000, DUR = 33, N = SR * DUR;
const L = new Float32Array(N), R = new Float32Array(N);
const BEAT = 0.5;
const BEATS = [6, 5, 4, 4, 4, 4, 4, 4, 5, 4, 4, 5, 6, 7];
const START = []; { let a = 0; for (const b of BEATS) { START.push(a * BEAT); a += b; } }
const GOAL = START[11] + .5, FIN = START[13];

let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const add = (i, v, pan = 0) => { if (i < 0 || i >= N) return; L[i] += v * (1 - Math.max(0, pan)); R[i] += v * (1 + Math.min(0, pan)); };

function kick(t, g = 1) {
  const i0 = Math.round(t * SR); let ph = 0;
  for (let k = 0; k < SR * .45; k++) {
    const x = k / SR; const f = 45 + 110 * Math.exp(-x * 28);
    ph += 2 * Math.PI * f / SR;
    const v = Math.sin(ph) * Math.exp(-x * 7) * g + (k < 60 ? (rnd() - .5) * .3 * g : 0);
    add(i0 + k, Math.tanh(v * 1.6) * .8);
  }
}
function hat(t, g = .12, open = false) {
  const i0 = Math.round(t * SR); let prev = 0;
  for (let k = 0; k < SR * (open ? .18 : .05); k++) {
    const n = rnd() * 2 - 1; const hp = n - prev; prev = n;
    add(i0 + k, hp * g * Math.exp(-k / SR * (open ? 18 : 70)), .3);
  }
}
function clap(t, g = .35) {
  const i0 = Math.round(t * SR); let lp = 0;
  for (let k = 0; k < SR * .3; k++) {
    const x = k / SR; const n = rnd() * 2 - 1; lp += (n - lp) * .35;
    const env = (x < .03 ? (Math.exp(-((x % .01) * 300))) : 1) * Math.exp(-x * 14);
    const tone = Math.sin(2 * Math.PI * 190 * x) * Math.exp(-x * 30) * .4;
    add(i0 + k, ((n - lp) * env + tone) * g, -.15);
  }
}
function boom(t, g = 1, len = 2.2) {
  const i0 = Math.round(t * SR); let ph = 0, lp = 0;
  for (let k = 0; k < SR * len; k++) {
    const x = k / SR; const f = 32 + 70 * Math.exp(-x * 6); ph += 2 * Math.PI * f / SR;
    const n = rnd() * 2 - 1; lp += (n - lp) * (.02 + .3 * Math.exp(-x * 8));
    const v = (Math.sin(ph) * Math.exp(-x * 2.2) * .9 + lp * Math.exp(-x * 4) * 1.2) * g;
    add(i0 + k, Math.tanh(v * 1.5) * .8);
  }
}
// noise through a resonant band-pass sweeping frequency: whoosh / riser
function sweep(t0, t1, f0, f1, g = .3, shape = 'whoosh', pan = 0) {
  const i0 = Math.round(t0 * SR), n = Math.round((t1 - t0) * SR);
  let lo = 0, bp = 0; const q = .25;
  for (let k = 0; k < n; k++) {
    const u = k / n; const f = f0 * Math.pow(f1 / f0, u);
    const F = 2 * Math.sin(Math.PI * Math.min(f, 12000) / SR);
    const x = rnd() * 2 - 1; const hi = x - lo - q * bp; bp += F * hi; lo += F * bp;
    const env = shape === 'whoosh' ? Math.pow(Math.sin(Math.PI * Math.pow(u, 1.6)), 2) : Math.pow(u, 2.2);
    add(i0 + k, bp * env * g, pan * (u * 2 - 1));
  }
}
function tone(t0, len, f, g, type = 'saw', cutoff = 1200, pan = 0, attack = .01, release = .2) {
  const i0 = Math.round(t0 * SR), n = Math.round(len * SR); let ph = 0, lp = 0, lp2 = 0;
  const a = 1 - Math.exp(-2 * Math.PI * cutoff / SR);
  for (let k = 0; k < n + release * SR; k++) {
    const x = k / SR; ph = (ph + f / SR) % 1;
    let s = type === 'saw' ? ph * 2 - 1 : type === 'sq' ? (ph < .5 ? 1 : -1) : Math.sin(ph * 2 * Math.PI);
    lp += (s - lp) * a; lp2 += (lp - lp2) * a;
    const env = Math.min(1, x / attack) * (k < n ? 1 : Math.exp(-(k - n) / SR / release * 5));
    add(i0 + k, lp2 * env * g, pan);
  }
}

/* ---------- arrangement ---------- */
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const BASS = [33, 29, 36, 31];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// intro riser into the particle explosion
sweep(0, 1.5, 200, 7000, .35, 'riser');
tone(0, 1.5, mtof(45), .12, 'sin', 400, 0, 1.2, .1);
for (let k = 0; k < 24; k++) tone(k * 1.5 / 24, .04, mtof(81 + (k % 4) * 3) * (1 + k / 24), .03 * k / 24, 'sin', 4000, (k % 2 ? .5 : -.5), .002, .1);
boom(1.5, 1.1, 2.5);

const silentKick = t => t >= 27.5 && t < 29.5;
for (let b = 3; b < 66; b++) {
  const t = b * BEAT;
  if (!silentKick(t)) kick(t, b % 4 === 3 ? 1 : .9);
  if (!silentKick(t)) hat(t + .25, .1); hat(t + .125, .04); hat(t + .375, .04);
  if (b % 2 === 1 && !silentKick(t)) clap(t, .3);
}
// snare roll building into the drop
for (let k = 0; k < 32; k++) { const u = k / 32; clap(27.5 + u * 2, .08 + .3 * u * u); }
sweep(27.5, 29.5, 150, 9000, .5, 'riser');

// bass + pad per bar (2s), starting at the reveal
for (let bar = 0; bar < 16; bar++) {
  const t = 1.5 + bar * 2; if (t >= 32.6) break;
  const ci = bar % 4;
  for (let e = 0; e < 8; e++) { const tt = t + e * .25; if (tt >= 32.6 || silentKick(tt)) continue; tone(tt + .03, .17, mtof(BASS[ci] + (e % 4 === 3 ? 12 : 0)), .2, 'saw', 380, 0, .005, .05); }
  CHORDS[ci].forEach((m, j) => { tone(t, 2, mtof(m) * 1.003, .035, 'saw', 1600, -.6 + j * .6, .25, .4); tone(t, 2, mtof(m) * .997, .035, 'saw', 1600, .6 - j * .6, .25, .4); });
  // arpeggio sparkle
  for (let e = 0; e < 8; e++) { const m = CHORDS[ci][e % 3] + 12 + (e > 3 ? 12 : 0); const tt = t + e * .25; if (tt < 32.6) tone(tt, .1, mtof(m), .028, 'sq', 3000, (e % 2 ? .45 : -.45), .002, .15); }
}

// transitions: whoosh into each cut + sub hit on the cut
for (let i = 1; i < 14; i++) {
  const b = START[i];
  sweep(b - .45, b + .05, 300, 6000, .28, 'whoosh', i % 2 ? .8 : -.8);
  if (i !== 13) boom(b, .35, .9);
}
// anime impact cut 8->9, goal, final drop
boom(START[8], .8, 1.6); sweep(START[8], START[8] + .4, 9000, 400, .25, 'whoosh');
boom(GOAL, 1.3, 2.8); sweep(GOAL - .3, GOAL + .02, 500, 10000, .4, 'riser');
for (let k = 0; k < 7; k++) tone(START[12] + .15 + k * .3, .08, mtof(84 + [0, 2, 4, 5, 7, 9, 12][k]), .07, 'sq', 5000, 0, .002, .2); // scoreboard ticks
boom(FIN, 1.4, 3.2);
boom(32.3, .9, .7);

/* ---------- simple stereo reverb (Schroeder) ---------- */
function reverb(x, combs, mix) {
  const y = new Float32Array(N);
  for (const d of combs) { const buf = new Float32Array(d); let p = 0; for (let i = 0; i < N; i++) { const o = buf[p]; buf[p] = x[i] + o * .78; p = (p + 1) % d; y[i] += o / combs.length; } }
  for (const d of [556, 441]) { const buf = new Float32Array(d); let p = 0; for (let i = 0; i < N; i++) { const o = buf[p]; const v = y[i] + o * .5; buf[p] = v; y[i] = o - v * .5; p = (p + 1) % d; } }
  for (let i = 0; i < N; i++) x[i] += y[i] * mix;
}
reverb(L, [1557, 1617, 1491, 1422], .22); reverb(R, [1277, 1356, 1188, 1116], .22);

// master: fade out, soft clip, normalize
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR; const f = t > 32.4 ? Math.max(0, 1 - (t - 32.4) / .6) : 1;
  L[i] = Math.tanh(L[i] * 1.1) * f; R[i] = Math.tanh(R[i] * 1.1) * f;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const g = .89 / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * g * 32767), 46 + i * 4); }
fs.writeFileSync(process.argv[2] || 'soundtrack.wav', buf);
console.log('peak', peak.toFixed(3));
