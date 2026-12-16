import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

const SECOND = 10_000_000; // Edge reports time in 100 ns ticks

async function once(text, voice, rate, file) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
  const { audioStream, metadataStream } = tts.toStream(text, { rate });
  const audio = [], words = [];
  metadataStream?.on("data", (d) => {
    for (const m of JSON.parse(d.toString()).Metadata ?? []) {
      if (m.Type !== "WordBoundary") continue;
      const start = m.Data.Offset / SECOND;
      words.push({ text: m.Data.text.Text, start, end: start + m.Data.Duration / SECOND });
    }
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("voice timed out")), 25000);
    audioStream.on("data", (d) => audio.push(d));
    audioStream.on("error", reject);
    audioStream.on("close", () => { clearTimeout(timer); resolve(); });
    audioStream.on("end", () => { clearTimeout(timer); resolve(); });
  });
  tts.close();
  if (!audio.length || !words.length) throw new Error("voice returned no audio or no word timings");
  // Make the voice fuller and louder, so it stays well in front of the music.
  fs.writeFileSync(`${file}.mp3`, Buffer.concat(audio));
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `${file}.mp3`, "-af",
    "highpass=f=70,equalizer=f=180:t=q:w=1:g=2,equalizer=f=3200:t=q:w=1:g=3,acompressor=threshold=0.08:ratio=4:attack=5:release=90:makeup=3,alimiter=limit=0.89",
    "-ar", "48000", file]);
  return words;
}

export async function speak(text, brand, file) {
  // Hindi phrases are spoken from Hindi script. Captions keep the English letters.
  for (const [written, spoken] of Object.entries(brand.pronounce ?? {})) text = text.replaceAll(written, spoken);
  let last;
  // The free voice service sometimes drops a line, so wait a little longer before each retry.
  const voices = [brand.voice, brand.voice, brand.voice, brand.voice, brand.voiceFallback, brand.voiceFallback];
  for (const [i, voice] of voices.entries()) {
    if (i) await new Promise((r) => setTimeout(r, i * 2500));
    try {
      return await once(text, voice, brand.voiceRate, file);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
