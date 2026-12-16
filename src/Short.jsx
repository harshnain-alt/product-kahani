import React from "react";
import { AbsoluteFill, Audio, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont } from "@remotion/google-fonts/ArchivoBlack";

const { fontFamily } = loadFont("normal", { weights: ["400"], subsets: ["latin"] });
const OVERLAP = 14; // a scene stays underneath while the next one slides over it
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const usePop = (delay = 0, damping = 13) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - delay, fps, config: { damping, stiffness: 170 } });
};

// Full screen photo with a camera that moves to the detail being described.
const Photo = ({ shot: scene, hook, saturation = 1, vh = 1920 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const W = Math.max(1080, vh * scene.ratio), H = W / scene.ratio;
  const k = hook ? 1 : spring({ frame: f - 2, fps, config: { damping: 24, stiffness: 26 } });
  const from = scene.zoom > 1.35 ? 1.04 : scene.zoom + 0.22;
  const z = (from + (scene.zoom - from) * k) * (1 + f * (hook ? 0.0022 : 0.0007));
  const cx = 0.5 + (scene.x - 0.5) * k, cy = 0.5 + (scene.y - 0.5) * k;
  const tx = within(540 - cx * W * z, 1080 - W * z, 0), ty = within(vh * 0.47 - cy * H * z, vh - H * z, 0);
  return <Img src={staticFile(scene.image)} style={{ position: "absolute", left: 0, top: 0, width: W, height: H, maxWidth: "none", filter: `saturate(${saturation})`, transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${z})` }} />;
};

// Headlines look like a taxi number plate.
const Plate = ({ text, size, c, delay = 2, tilt = 0 }) => {
  const k = usePop(delay);
  return (
    <div style={{ display: "inline-block", background: c.ink, color: c.pop, border: `8px solid ${c.ink}`, borderRadius: 26, boxShadow: `inset 0 0 0 6px ${c.pop}`, padding: "26px 48px 30px", fontSize: size, lineHeight: 1, textAlign: "center", textTransform: "uppercase", letterSpacing: -1, maxWidth: 940, textWrap: "balance", transform: `scale(${0.6 + 0.4 * k}) rotate(${tilt + (1 - k) * -7}deg)` }}>
      {text}
    </div>
  );
};

const Cards = ({ scene, c }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  // The second card lands when its words are spoken.
  const first = scene.right.split(" ")[0].toLowerCase();
  const said = scene.words.find((w) => w.text.toLowerCase().startsWith(first));
  const a = usePop(8, 11), b = usePop(said ? Math.round(said.start * fps) - 3 : Math.round(scene.frames * 0.45), 11);
  const card = (text, k, i) => (
    <div style={{ width: 455, height: 330, borderRadius: 34, background: i ? c.ink : c.pop, color: i ? c.pop : c.ink, border: `10px solid ${c.ink}`, boxShadow: i ? `inset 0 0 0 7px ${c.pop}` : "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, transformOrigin: "50% 100%", opacity: Math.min(1, k * 3), transform: `perspective(900px) rotateX(${(1 - k) * 95}deg) rotate(${(i ? 2 : -2) + Math.sin(f / 9 + i) * 1.2}deg)` }}>
      <div style={{ fontSize: Math.min(text.length > 9 ? 64 : 68, 540 / Math.max(...text.split(" ").map((w) => w.length))), lineHeight: 0.98, textAlign: "center", textTransform: "uppercase" }}>{text}</div>
    </div>
  );
  return (
    <div style={{ position: "absolute", top: 520, left: 60, width: 960, display: "flex", justifyContent: "space-between" }}>
      {card(scene.left, a, 0)}{card(scene.right, b, 1)}
    </div>
  );
};

const Cta = ({ brand, c }) => {
  const f = useCurrentFrame();
  const b = usePop(14, 9);
  return (
    <>
      <div style={{ position: "absolute", top: 180, left: 0, width: 1080, textAlign: "center" }}>
        <Plate text={brand.name} size={122} c={c} />
        <div style={{ marginTop: 30 }}><span style={{ background: "#fff", color: c.ink, fontSize: 42, padding: "14px 28px", borderRadius: 18 }}>{brand.tagline}</span></div>
      </div>
      <div style={{ position: "absolute", top: 1205, left: 0, width: 1080, textAlign: "center" }}>
        <span style={{ display: "inline-block", padding: "24px 76px", borderRadius: 999, background: c.lace, color: "#fff", border: `10px solid ${c.ink}`, fontSize: 78, transform: `scale(${b * (1 + Math.sin(f / 6) * 0.04)})` }}>FOLLOW</span>
      </div>
    </>
  );
};

const pages = (words) => {
  const out = [];
  for (const w of words) {
    const page = out.at(-1);
    if (page && page.length < 3 && !/[.?!,]$/.test(page.at(-1).text) && [...page, w].map((x) => x.text).join(" ").length <= 17) page.push(w);
    else out.push([w]);
  }
  return out;
};

const Captions = ({ words, c }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps, all = pages(words);
  const i = Math.max(0, all.findLastIndex((p) => p[0].start <= t + 0.04));
  const scale = interpolate(f - all[i][0].start * fps, [0, 4], [0.88, 1], clamp);
  return (
    <div style={{ position: "absolute", top: 1395, left: 40, width: 1000, display: "flex", justifyContent: "center" }}>
      <div style={{ background: "#fff", border: `8px solid ${c.ink}`, borderRadius: 30, padding: "16px 26px 20px", fontSize: 82, lineHeight: 1.1, whiteSpace: "nowrap", color: c.ink, transform: `scale(${scale})` }}>
        {all[i].map((w, n) => {
          const on = t >= w.start - 0.04 && (n === all[i].length - 1 || t < all[i][n + 1].start - 0.04);
          return <span key={n} style={{ background: on ? c.pop : "transparent", borderRadius: 14, padding: "0 12px" }}>{w.text}</span>;
        })}
      </div>
    </div>
  );
};

const Flash = ({ on }) => {
  const f = useCurrentFrame();
  return on ? <AbsoluteFill style={{ background: "#fff", opacity: interpolate(f, [0, 4], [0.55, 0], clamp) }} /> : null;
};

// One question on an empty black screen, typed out.
const Question = ({ text, c }) => {
  const f = useCurrentFrame();
  const shown = Math.floor(interpolate(f, [4, 4 + text.length * 0.9], [0, text.length], clamp));
  return (
    <AbsoluteFill style={{ background: c.ink, alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 900, marginTop: -240, fontSize: 128, lineHeight: 1, letterSpacing: -3, color: "#fff", textAlign: "center", textTransform: "uppercase", transform: `scale(${1 + f * 0.0015})` }}>
        {text.slice(0, shown)}<span style={{ opacity: 0 }}>{text.slice(shown)}</span>
      </div>
    </AbsoluteFill>
  );
};

const Scene = ({ scene, index, brand }) => {
  const f = useCurrentFrame();
  const c = brand.colors;
  const slide = index === 0 ? 0 : interpolate(f, [0, OVERLAP], [100, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const way = [`translateX(${slide}%)`, `translateY(${slide}%)`, `translateX(${-slide}%)`][index % 3];
  const big = index === 0 || scene.visual === "cards";
  const size = scene.headline.length <= 10 ? (big ? 124 : 92) : scene.headline.length <= 15 ? (big ? 96 : 78) : (big ? 84 : 66);
  return (
    <AbsoluteFill style={{ transform: way, overflow: "hidden", fontFamily, background: c.ink }}>
      {scene.visual !== "black" && scene.shots.map((shot, n) => (
        <Sequence key={n} from={shot.at} durationInFrames={Math.max(1, (scene.shots[n + 1]?.at ?? scene.frames + OVERLAP) - shot.at)}>
          {brand.layout === "band" ? (
            <div style={{ position: "absolute", top: 430, left: 0, width: 1080, height: 950, overflow: "hidden" }}>
              <Photo shot={shot} hook={index === 0} saturation={brand.photoSaturation} vh={950} />
              <div style={{ position: "absolute", inset: 0, background: `linear-gradient(${c.ink}, transparent 16%, transparent 84%, ${c.ink})` }} />
            </div>
          ) : <Photo shot={shot} hook={index === 0} saturation={brand.photoSaturation} />}
          <Flash on={n > 0} />
        </Sequence>
      ))}
      {scene.visual === "black" && <Question text={scene.headline} c={c} />}
      {scene.visual === "cta" && <Cta brand={brand} c={c} />}
      {(scene.visual === "photo" || scene.visual === "cards") && (
        <div style={{ position: "absolute", top: 205, left: 0, width: 1080, textAlign: "center" }}>
          <Plate text={scene.headline} size={size} c={c} delay={index === 0 ? -8 : 2} tilt={index % 2 ? 1.5 : -1.5} />
        </div>
      )}
      {scene.visual === "cards" && <Cards scene={scene} c={c} />}
      {f < scene.frames && <Captions words={scene.words} c={c} />}
    </AbsoluteFill>
  );
};

export const Short = ({ brand, scenes, total }) => {
  const f = useCurrentFrame();
  const c = brand.colors;
  return (
    <AbsoluteFill style={{ background: c.ink, fontFamily }}>
      {scenes.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={s.frames + (i < scenes.length - 1 ? OVERLAP : 0)}>
          <Scene scene={s} index={i} brand={brand} />
          <Audio src={staticFile(s.audio)} />
          {i > 0 && <Audio src={staticFile("generated/pop.wav")} volume={0.14} />}
        </Sequence>
      ))}
      {scenes.length > 0 && <Audio src={staticFile("generated/music.wav")} volume={0.1} />}
      <div style={{ position: "absolute", top: 70, left: 60, width: 960, height: 22, borderRadius: 11, border: `5px solid ${c.ink}`, boxSizing: "border-box", background: "#fff", overflow: "hidden" }}>
        <div style={{ width: `${(f / total) * 100}%`, height: "100%", background: c.lace }} />
      </div>
      <div style={{ position: "absolute", top: 110, left: 60, width: 960, display: "flex", justifyContent: "space-between", fontSize: 34, color: c.ink }}>
        <span style={{ background: "#fff", borderRadius: 12, padding: "4px 14px" }}>{brand.handle}</span>
        <span style={{ background: "#fff", borderRadius: 12, padding: "4px 14px" }}>{brand.credit}</span>
      </div>
    </AbsoluteFill>
  );
};
