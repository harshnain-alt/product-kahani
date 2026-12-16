// Posts a Short through YouTube's official API.
// Needs YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YOUTUBE_REFRESH_TOKEN (connect-youtube.mjs sets them).
import fs from "node:fs";

async function read(r, what) {
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`YouTube ${what}: ${j.error_description ?? j.error?.message ?? j.error ?? r.status}`);
  return j;
}

export async function getToken(params) {
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams(params) });
  return read(r, "sign-in failed");
}

export async function postShort({ clientId, clientSecret, refreshToken, file, title, description }) {
  const { access_token } = await getToken({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" });
  const video = fs.readFileSync(file);
  const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access_token}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "video/mp4",
      "X-Upload-Content-Length": String(video.length),
    },
    body: JSON.stringify({
      snippet: { title: title.replace(/[<>]/g, "").slice(0, 100), description: description.replace(/[<>]/g, ""), categoryId: "24" },
      status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
    }),
  });
  if (!start.ok) await read(start, "refused the upload");
  const done = await read(await fetch(start.headers.get("location"), { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: video }), "upload failed");
  return { id: done.id, channel: done.snippet?.channelTitle, privacy: done.status?.privacyStatus };
}
