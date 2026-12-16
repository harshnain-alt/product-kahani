// node make.mjs "KAALI PEELI"   -> makes a video about that shoe
// node make.mjs            -> makes the next unmade shoe in topics.json
// add --brand=Averra to use another brand from brands.json
// add --script-only to stop after the script, so you can read it first
// add --fresh to write a new script for a topic that already has one
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { getProduct, slugify } from "./lib/product.mjs";
import { getScript } from "./lib/script.mjs";
import { speak } from "./lib/voice.mjs";
import { BEAT, makeMusic, makePop } from "./lib/music.mjs";

process.chdir(import.meta.dirname);
const FPS = 30;
const brand = JSON.parse(fs.readFileSync("brand.json", "utf8"));
const args = process.argv.slice(2);
const fresh = args.includes("--fresh");
const brandName = args.find((a) => a.startsWith("--brand="))?.slice(8);
if (brandName) {
  const b = JSON.parse(fs.readFileSync("brands.json", "utf8")).brands.find((x) => x.name === brandName);
  if (!b) { console.error(`✗ ${brandName} is not in brands.json`); process.exit(1); }
  Object.assign(brand, { store: b.store, storeName: b.name, credit: `Photos: ${b.name}`, layout: b.layout });
}
const began = Date.now();
const done = (step, note) => console.log(`✓ ${step.padEnd(9)} ${note}  (${((Date.now() - began) / 1000).toFixed(0)}s)`);

async function main() {
  // 1. Topic
  let topic = args.filter((a) => !a.startsWith("--")).join(" ").trim();
  if (!topic) {
    topic = JSON.parse(fs.readFileSync("topics.json", "utf8")).find((t) => !fs.existsSync(`output/${slugify(t)}.mp4`));
    if (!topic) throw new Error("Every topic in topics.json already has a video. Add a new one.");
  }
  const slug = slugify(topic);
  if (!slug) throw new Error("The topic needs at least one letter or number.");
  const product = await getProduct(topic, slug, brand);
  const maker = product.brandName ?? brand.storeName;
  done("topic", `${maker} ${product.title}, ${product.photos.length} photos`);

  // 2. Script
  const { script, source } = await getScript(product, slug, brand, fresh);
  done("script", `${script.scenes.length} scenes from ${source}`);

  if (args.includes("--script-only")) return;

  // 3. Voice, with a start and end time for every word
  const gen = "public/generated";
  fs.rmSync(gen, { recursive: true, force: true });
  fs.mkdirSync(gen, { recursive: true });
  fs.mkdirSync("output", { recursive: true });
  for (const p of product.photos) fs.copyFileSync(`${product.dir}/${p.file}`, `${gen}/${p.file}`);
  const spoken = [];
  for (const [i, s] of script.scenes.entries()) {
    const words = await speak(s.say, { ...brand, voiceRate: script.voiceRate ?? brand.voiceRate }, `${gen}/s${i}.wav`);
    // The voice drops punctuation. Take it back from the script when the words line up.
    const written = s.say.trim().split(/\s+/);
    spoken.push(written.length === words.length ? words.map((w, n) => ({ ...w, text: written[n] })) : words);
  }
  let from = 0;
  const scenes = script.scenes.map((s, i) => {
    const last = i === script.scenes.length - 1;
    const frames = Math.ceil((spoken[i].at(-1).end + (last ? 1.6 : 0.34)) * FPS);
    // Cuts inside a scene land on the beat.
    const keep = s.shots.slice(0, Math.max(1, Math.floor(frames / FPS / 1.6))); // every shot stays up long enough to see
    const shots = keep.map((shot, n) => {
      const beats = Math.round((from + (frames * n) / keep.length) / FPS / BEAT);
      const { file, ratio } = product.photos[shot.photo];
      return { ...shot, image: `generated/${file}`, ratio, at: n ? Math.round(beats * BEAT * FPS) - from : 0 };
    });
    const scene = { ...s, shots, words: spoken[i], audio: `generated/s${i}.wav`, from, frames };
    from += frames;
    return scene;
  });
  done("voice", `${(from / FPS).toFixed(1)}s, ${spoken.flat().length} timed words`);

  // 4. Music
  makeMusic(`${gen}/music.wav`, from / FPS, script.mood);
  makePop(`${gen}/pop.wav`);
  done("music", "original beat");

  // 5. Visuals and captions
  const look = {
    ...brand,
    credit: product.credit ?? brand.credit,
    photoSaturation: script.photoSaturation ?? brand.photoSaturation,
    colors: { ...brand.colors, ...script.theme },
    layout: script.layout ?? brand.layout ?? "full",
  };
  const inputProps = { brand: look, scenes, total: from };
  const serveUrl = await bundle({ entryPoint: path.resolve("src/index.jsx") });
  const composition = await selectComposition({ serveUrl, id: "Short", inputProps });
  const raw = `${gen}/raw.mp4`;
  let percent = 0;
  await renderMedia({
    composition, serveUrl, inputProps, codec: "h264", crf: 18, outputLocation: raw,
    onProgress: ({ progress }) => {
      if (progress * 100 >= percent + 25) console.log(`  rendering ${(percent += 25)}%`);
    },
  });
  await renderStill({ composition, serveUrl, inputProps, frame: 40, output: `output/${slug}.png` });
  done("visuals", "animation and captions rendered");

  // 6. Even out the volume, then check the file really is a good Short
  const out = `output/${slug}.mp4`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", raw, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
    "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out]);
  const info = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", out]));
  const v = info.streams.find((s) => s.codec_type === "video");
  const secs = Number(info.format.duration);
  if (v?.width !== 1080 || v?.height !== 1920) throw new Error("Final video is not 1080x1920");
  if (!info.streams.some((s) => s.codec_type === "audio")) throw new Error("Final video has no sound");
  if (secs < 12 || secs > 60) throw new Error(`Final video is ${secs.toFixed(1)}s, expected 12 to 60`);
  const tags = (script.hashtags ?? []).map((h) => `#${h.replace(/[^\p{L}\p{N}]/gu, "")}`).join(" ");
  // Openly licensed photos must name their photographer and licence. Only the ones shown are listed.
  const shown = [...new Set(scenes.flatMap((s) => s.shots.map((x) => x.photo)))].map((n) => product.photos[n]);
  const about = product.facts
    ? `Read more: ${product.url}\nPhotos, cropped and recoloured: ${shown.map((p) => `${p.creator}, ${p.license}, ${p.source}`).join(" | ")}\n${brand.name} is an independent page, not connected to ${maker}.`
    : `Product and visuals: ${maker}, ${product.url}\n${brand.name} is an independent page.${product.brandName ? "" : " Photos used with permission."}`;
  fs.writeFileSync(`output/${slug}.txt`, `${script.title}\n\n${script.description}\n\n${about}\n\n${tags} #shorts\n`);
  done("checked", `1080x1920, ${secs.toFixed(1)}s, has sound`);
  console.log(`→ ${out}`);
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
