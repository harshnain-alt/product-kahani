// Run once: node connect-youtube.mjs
// Signs in to YouTube and saves the keys as GitHub secrets. Nothing secret is printed or written to this folder.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { execFileSync, execFile } from "node:child_process";
import { getToken } from "./lib/youtube.mjs";

process.chdir(import.meta.dirname);
const handle = JSON.parse(fs.readFileSync("brand.json", "utf8")).handle.toLowerCase();

function findKeyFile() {
  if (process.argv[2]) return process.argv[2];
  const folder = path.join(os.homedir(), "Downloads");
  const files = fs.readdirSync(folder).filter((f) => /^client_secret.*\.json$/.test(f)).map((f) => path.join(folder, f));
  if (!files.length) throw new Error("No client_secret file is in Downloads. Download it from Google Cloud first.");
  return files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
}

function waitForApproval(client) {
  const state = crypto.randomBytes(16).toString("hex");
  const verifier = crypto.randomBytes(48).toString("base64url");
  return new Promise((resolve, reject) => {
    let redirect;
    const server = http.createServer((req, res) => {
      const q = new URL(req.url, redirect).searchParams;
      if (!q.has("code") && !q.has("error")) return res.writeHead(404).end();
      if (q.get("state") !== state) return res.writeHead(400).end("This link does not belong to this sign-in.");
      res.end("Done. You can close this tab and go back to the terminal.");
      server.close();
      clearTimeout(timer);
      if (q.has("error")) reject(new Error(`Google said: ${q.get("error")}`));
      else resolve({ code: q.get("code"), verifier, redirect });
    });
    const timer = setTimeout(() => { server.close(); reject(new Error("No approval after 10 minutes. Run this again.")); }, 600000);
    server.listen(0, "127.0.0.1", () => {
      redirect = `http://127.0.0.1:${server.address().port}`;
      const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
        client_id: client.client_id, redirect_uri: redirect, response_type: "code", state,
        scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
        access_type: "offline", prompt: "consent select_account",
        code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
      })}`;
      console.log(`Approve in your browser, and pick the ${handle} channel. If no tab opens, use this link:\n${url}\n`);
      if (process.env.NO_OPEN) return;
      if (process.platform === "win32") execFile("rundll32", ["url.dll,FileProtocolHandler", url], () => {});
      else execFile(process.platform === "darwin" ? "open" : "xdg-open", [url], () => {});
    });
  });
}

try {
  const file = findKeyFile();
  const client = JSON.parse(fs.readFileSync(file, "utf8")).installed;
  if (!client) throw new Error('That file is not for a "Desktop app". Create the OAuth client again and choose Desktop app.');
  const repo = execFileSync("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], { encoding: "utf8" }).trim();
  const { code, verifier, redirect } = await waitForApproval(client);
  const token = await getToken({ client_id: client.client_id, client_secret: client.client_secret, code, code_verifier: verifier, redirect_uri: redirect, grant_type: "authorization_code" });
  if (!token.refresh_token) throw new Error("Google did not give a lasting sign-in. Run this again.");
  // Stop here if the wrong channel was picked, so videos never go to a personal channel.
  const r = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${token.access_token}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(`YouTube said: ${j.error?.message ?? r.status}`);
  const channel = j.items?.[0]?.snippet;
  if (channel?.customUrl?.toLowerCase() !== handle) throw new Error(`You picked ${channel?.title ?? "an account with no channel"}. Run this again and pick ${handle}.`);
  const secrets = { YOUTUBE_CLIENT_ID: client.client_id, YOUTUBE_CLIENT_SECRET: client.client_secret, YOUTUBE_REFRESH_TOKEN: token.refresh_token };
  for (const [name, value] of Object.entries(secrets)) execFileSync("gh", ["secret", "set", name, "--repo", repo], { input: value, stdio: ["pipe", "ignore", "inherit"] });
  console.log(`✓ Connected ${channel.title}. The daily run will now post to YouTube.\nYou can delete ${file}`);
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}
