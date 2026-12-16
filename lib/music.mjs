// Original background beat, made from maths. No samples, so no copyright.
import fs from "node:fs";

const SR = 44100;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function save(file, data) {
  const b = Buffer.alloc(44 + data.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + data.length * 2, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(data.length * 2, 40);
  data.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2));
  fs.writeFileSync(file, b);
}

export const BEAT = 60 / 104; // seconds

export function makeMusic(file, seconds, mood) {
  const out = new Float32Array(Math.ceil(seconds * SR));
  const beat = BEAT;
  const add = (at, len, fn) => {
    const s = Math.floor(at * SR), n = Math.floor(len * SR);
    for (let i = 0; i < n && s + i < out.length; i++) out[s + i] += fn(i / SR);
  };
  const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 65]];
  if (mood === "soft") {
    // Slow chords and a few single notes, no drums.
    const bar = beat * 4;
    for (let n = 0; n * bar < seconds; n++) {
      const chord = chords[n % 4];
      for (const m of chord) add(n * bar, bar * 1.25, (x) => Math.sin(2 * Math.PI * hz(m) * x) * Math.min(1, x / 0.7) * Math.min(1, (bar * 1.25 - x) / 0.9) * 0.14);
      add(n * bar, bar, (x) => Math.sin(2 * Math.PI * hz(chord[0] - 12) * x) * Math.min(1, x / 0.3) * Math.exp(-x * 0.9) * 0.28);
      for (const [k, at] of [[2, 1], [3, 2.5]]) add(n * bar + at * beat, 1.6, (x) => Math.sin(2 * Math.PI * hz(chord[k] + 12) * x) * Math.exp(-x * 3) * 0.2);
    }
  }
  for (let b = 0; mood !== "soft" && b * beat < seconds; b++) {
    const t = b * beat, chord = chords[Math.floor(b / 4) % 4];
    if (b % 2 === 0) add(t, 0.28, (x) => Math.sin(2 * Math.PI * (48 * x + 9 * (1 - Math.exp(-x * 28)))) * Math.exp(-x * 13) * 0.8);
    else add(t, 0.16, (x) => (Math.random() * 2 - 1) * Math.exp(-x * 30) * 0.24);
    for (const h of [0, 0.5]) add(t + h * beat, 0.05, (x) => (Math.random() * 2 - 1) * Math.exp(-x * 95) * 0.11);
    if (b % 4 !== 3) add(t, beat * 0.9, (x) => Math.sin(2 * Math.PI * hz(chord[0] - 12) * x) * Math.exp(-x * 3) * 0.32);
    for (let k = 0; k < 2; k++) {
      const f = hz(chord[(b * 2 + k) % 4] + 12);
      add(t + (k * beat) / 2, 0.5, (x) => (Math.sin(2 * Math.PI * f * x) + 0.35 * Math.sin(4 * Math.PI * f * x)) * Math.exp(-x * 8) * 0.13);
    }
  }
  const fade = SR * 1.2;
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  save(file, out);
}

export function makePop(file) {
  const out = new Float32Array(SR * 0.16);
  for (let i = 0; i < out.length; i++) {
    const x = i / SR;
    out[i] = Math.sin(2 * Math.PI * (320 * x + 1500 * x * x)) * Math.exp(-x * 30) * 0.7;
  }
  save(file, out);
}
