// node daily.mjs make          -> picks today's brand and product, makes the video
// node daily.mjs post          -> waits for the best time, then posts today's video
// node daily.mjs post <slug>   -> posts a video that is already in output/, now
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { listProducts, slugify } from "./lib/product.mjs";
import { postReel } from "./lib/instagram.mjs";

process.chdir(import.meta.dirname);
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const { brands, postAt } = read("brands.json");
// Every video made so far. "instagram" stays null until the video is posted.
const history = read("history.json");
const save = () => fs.writeFileSync("history.json", `${JSON.stringify(history, null, 2)}\n`);
const TODAY = ".cache/today.json";

async function pick() {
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
    const today = await pick();
    console.log(`Today: ${today.brand}, ${today.product}`);
    execFileSync(process.execPath, ["make.mjs", today.product, `--brand=${today.brand}`], { stdio: "inherit" });
    history.push({ date: new Date().toISOString().slice(0, 10), ...today, instagram: null });
    save();
    fs.mkdirSync(".cache", { recursive: true });
    fs.writeFileSync(TODAY, JSON.stringify(today));
  } else if (action === "post") {
    if (slugArg && !/^[a-z0-9-]+$/.test(slugArg)) throw new Error("That is not a video name.");
    const slug = slugArg ?? read(TODAY).slug;
    const item = history.find((p) => p.slug === slug);
    if (!item) throw new Error(`No video called ${slug} is in history.json.`);
    if (item.instagram) throw new Error(`${item.slug} was already posted.`);
    const token = process.env.INSTAGRAM_TOKEN;
    if (!token) {
      console.log("::warning::Video made but not posted: the INSTAGRAM_TOKEN secret is not set.");
      process.exit(0);
    }
    const caption = fs.readFileSync(`output/${item.slug}.txt`, "utf8").replace(" #shorts", " #reels").trim();
    if (!slugArg) await waitForBestTime();
    const videoUrl = `https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}/main/output/${item.slug}.mp4`;
    const { media, username } = await postReel({ token, videoUrl, caption });
    item.instagram = media;
    save();
    console.log(`✓ posted ${item.slug} to @${username}`);
  } else throw new Error("Use: node daily.mjs make, or node daily.mjs post");
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}
