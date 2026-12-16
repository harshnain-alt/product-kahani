// Finds a shoe in the store's public product list and saves its photos and description.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const clean = (h = "") => h.replace(/<[^>]+>/g, " ").replace(/&[#\w]+;/g, " ").replace(/\s+/g, " ").trim();
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export async function listProducts(store) {
  const all = [];
  for (let page = 1; page <= 4; page++) {
    const r = await fetch(`${store}/products.json?limit=250&page=${page}`);
    if (!r.ok) throw new Error(`${store} product list answered ${r.status}`);
    const { products } = await r.json();
    all.push(...products.map((p) => ({ ...p, story: clean(p.body_html) })));
    if (products.length < 250) break;
  }
  return all;
}

export async function getProduct(topic, slug, brand) {
  const dir = path.posix.join("photos", slug), file = `${dir}/product.json`;
  if (fs.existsSync(file)) return { ...JSON.parse(fs.readFileSync(file, "utf8")), dir };
  const products = await listProducts(brand.store);
  const hit = products.find((p) => norm(p.title) === norm(topic)) ?? products.find((p) => norm(p.title).startsWith(norm(topic))) ?? products.find((p) => norm(p.title).includes(norm(topic)));
  if (!hit) throw new Error(`No ${brand.storeName} product called "${topic}" was found.`);
  // A saved script points at photos by number, so use the same photos it was written for.
  const script = `scripts/${slug}.json`;
  const saved = fs.existsSync(script) ? JSON.parse(fs.readFileSync(script, "utf8")).photos : null;
  fs.mkdirSync(dir, { recursive: true });
  const photos = await Promise.all((saved ?? hit.images).slice(0, 10).map(async (im, i) => {
    const r = await fetch(`${im.src}${im.src.includes("?") ? "&" : "?"}width=1800`);
    if (!r.ok) throw new Error(`Photo ${i} answered ${r.status}`);
    const tmp = `${dir}/${i}.tmp`, jpg = `${dir}/${i}.jpg`;
    fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", tmp, "-frames:v", "1", "-q:v", "3", jpg]);
    fs.rmSync(tmp);
    return { file: `${i}.jpg`, ratio: im.width / im.height };
  }));
  const product = { title: hit.title, url: `${brand.store}/products/${hit.handle}`, story: hit.story.slice(0, 2500), photos };
  fs.writeFileSync(file, JSON.stringify(product, null, 2));
  return { ...product, dir };
}

// One picture with every photo on it, so the script writer can see what it is choosing from.
export function contactSheet(product, slug) {
  fs.mkdirSync(".cache", { recursive: true });
  const out = `.cache/${slug}.jpg`, small = `.cache/sheet-${slug}`;
  const h = Math.round(190 / product.photos[0].ratio) * 2;
  // Photos can have different sizes, so make each one the same size before putting them together.
  fs.rmSync(small, { recursive: true, force: true });
  fs.mkdirSync(small, { recursive: true });
  for (const [i, photo] of product.photos.entries())
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `${product.dir}/${photo.file}`, "-vf",
      `scale=380:${h}:force_original_aspect_ratio=decrease,pad=380:${h}:(ow-iw)/2:(oh-ih)/2:gray,setsar=1,format=rgb24`, "-frames:v", "1", `${small}/${i}.png`]);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `${small}/%d.png`, "-vf", "tile=5x2:padding=8:color=white", "-frames:v", "1", out]);
  fs.rmSync(small, { recursive: true, force: true });
  return path.resolve(out);
}
