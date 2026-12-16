// node daily.mjs make          -> picks today's brand and product, makes the video
// node daily.mjs post          -> waits for the best time, then posts today's video
// node daily.mjs post <slug>   -> posts a video that is already in output/, now
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { listProducts, slugify } from "./lib/product.mjs";
import { postReel } from "./lib/instagram.mjs";
import { postShort } from "./lib/youtube.mjs";

process.chdir(import.meta.dirname);
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const { brands, postAt, queue = [] } = read("brands.json");
// Every video made so far. "youtube" and "instagram" stay null until the video is posted there.
const history = read("history.json");
const save = () => fs.writeFileSync("history.json", `${JSON.stringify(history, null, 2)}\n`);
const TODAY = ".cache/today.json";

async function pick(failed = []) {
  // Stories already chosen and checked go first, in order.
  for (const item of queue) {
    const slug = slugify(item.product);
    if (!failed.includes(slug) && !history.some((x) => x.slug === slug) && fs.existsSync(`scripts/${slug}.json`)) return { ...item, slug };
  }
  // After that, look for something new.
  const allowed = brands.filter((b) => b.mayUsePhotos);
  if (!allowed.length) throw new Error("No brand in brands.json has mayUsePhotos set to true.");
  // The brand that has waited longest goes first.
  const last = (b) => history.findLastIndex((p) => p.brand === b.name);
  allowed.sort((a, b) => last(a) - last(b));
  // New scripts need Claude. Without it, use the scripts already saved in scripts/.
  const canWrite = !process.env.CI || Boolean(process.env.CLAUDE_CODE_OAUTH_TOKEN);
  for (const brand of allowed) {
    const skip = new RegExp(brand.skip || "$^", "i");
    const options = (await listProducts(brand.store))
      .map((p) => ({ name: p.title.replace(/\s*\(.*$/, "").trim(), story: p.story, images: p.images.length }))
      .map((p) => ({ ...p, slug: slugify(p.name) }))
      .filter((p) => p.slug && p.images >= 5 && p.story.length >= 250 && !skip.test(p.name))
      .filter((p) => !fs.existsSync(`output/${p.slug}.mp4`) && !history.some((x) => x.slug === p.slug))
      .filter((p) => !failed.includes(p.slug))
      .filter((p) => canWrite || fs.existsSync(`scripts/${p.slug}.json`))
      .sort((a, b) => b.story.length - a.story.length); // the richest story first
    if (options.length) return { brand: brand.name, product: options[0].name, slug: options[0].slug };
  }
  throw new Error(canWrite ? "Every product has a video already. Add a brand to brands.json." : "No saved scripts are left. Add the CLAUDE_CODE_OAUTH_TOKEN secret so new ones can be written.");
}

async function waitForBestTime() {
  const now = new Date();
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: postAt.timezone, weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  const [h, m] = (parts.weekday === "Saturday" ? postAt.saturday : postAt.weekday).split(":").map(Number);
  const wait = h * 60 + m - (Number(parts.hour) * 60 + Number(parts.minute));
  if (wait > 0 && wait <= 180) {
    console.log(`Waiting ${wait} minutes, until ${h}:${String(m).padStart(2, "0")}.`);
    await new Promise((r) => setTimeout(r, wait * 60000));
  }
}

const [action, slugArg] = process.argv.slice(2);
try {
  if (action === "pick") console.log(await pick());
  else if (action === "make") {
    // If one product fails, try the next, so a single bad product cannot stop the page.
    const failed = [];
    let today;
    while (!today) {
      const next = await pick(failed);
      console.log(`Today: ${next.brand}, ${next.product}`);
      try {
        execFileSync(process.execPath, ["make.mjs", next.product, ...(brands.some((b) => b.name === next.brand) ? [`--brand=${next.brand}`] : [])], { stdio: "inherit" });
        today = next;
      } catch {
        fs.rmSync(`output/${next.slug}.mp4`, { force: true });
        failed.push(next.slug);
        console.log(`::warning::Could not make ${next.product}.`);
        if (failed.length === 3) throw new Error("Three products failed in a row.");
      }
    }
    history.push({ date: new Date().toISOString().slice(0, 10), ...today, youtube: null, instagram: null });
    save();
    fs.mkdirSync(".cache", { recursive: true });
    fs.writeFileSync(TODAY, JSON.stringify(today));
  } else if (action === "post") {
    if (slugArg && !/^[a-z0-9-]+$/.test(slugArg)) throw new Error("That is not a video name.");
    const slug = slugArg ?? read(TODAY).slug;
    const item = history.find((p) => p.slug === slug);
    if (!item) throw new Error(`No video called ${slug} is in history.json.`);
    const [title, ...rest] = fs.readFileSync(`output/${slug}.txt`, "utf8").trim().split("\n");
    const env = process.env;
    const places = {
      youtube: {
        ready: env.YOUTUBE_CLIENT_ID && env.YOUTUBE_CLIENT_SECRET && env.YOUTUBE_REFRESH_TOKEN,
        async post() {
          const { id, channel, privacy } = await postShort({
            clientId: env.YOUTUBE_CLIENT_ID, clientSecret: env.YOUTUBE_CLIENT_SECRET, refreshToken: env.YOUTUBE_REFRESH_TOKEN,
            file: `output/${slug}.mp4`, title, description: rest.join("\n").trim(),
          });
          if (privacy !== "public") console.log(`::warning::YouTube set this video to ${privacy}, not public.`);
          return { id, where: `${channel}: https://youtube.com/shorts/${id}` };
        },
      },
      instagram: {
        ready: env.INSTAGRAM_TOKEN,
        async post() {
          const caption = [title, ...rest].join("\n").replace(" #shorts", " #reels");
          const videoUrl = `https://raw.githubusercontent.com/${env.GITHUB_REPOSITORY}/main/output/${slug}.mp4`;
          const { media, username } = await postReel({ token: env.INSTAGRAM_TOKEN, videoUrl, caption });
          return { id: media, where: `@${username}` };
        },
      },
    };
    const connected = Object.keys(places).filter((p) => places[p].ready);
    if (!connected.length) {
      console.log("::warning::Video made but not posted: no YouTube or Instagram account is connected.");
      process.exit(0);
    }
    const todo = connected.filter((p) => !item[p]);
    if (!todo.length) throw new Error(`${slug} was already posted.`);
    if (!slugArg) await waitForBestTime();
    // One place failing must not stop the other.
    const failed = [];
    for (const p of todo) {
      try {
        const { id, where } = await places[p].post();
        item[p] = id;
        save();
        console.log(`✓ posted ${slug} to ${p}, ${where}`);
      } catch (e) {
        failed.push(e.message);
      }
    }
    if (failed.length) throw new Error(failed.join(" | "));
  } else throw new Error("Use: node daily.mjs make, or node daily.mjs post");
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}
