// Posts a Reel through Instagram's official API. Needs INSTAGRAM_TOKEN.
const API = "https://graph.instagram.com/v25.0";

async function call(path, token, params) {
  const r = await fetch(`${API}/${path}`, {
    method: params ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}` },
    body: params ? new URLSearchParams(params) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Instagram said: ${j.error?.message ?? r.status}`);
  return j;
}

export async function postReel({ token, videoUrl, caption }) {
  const me = await call("me?fields=user_id,username", token);
  const id = me.user_id ?? me.id;
  const { id: container } = await call(`${id}/media`, token, { media_type: "REELS", video_url: videoUrl, caption, share_to_feed: "true" });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 10000));
    const { status_code, status } = await call(`${container}?fields=status_code,status`, token);
    if (status_code === "FINISHED") {
      const { id: media } = await call(`${id}/media_publish`, token, { creation_id: container });
      return { media, username: me.username };
    }
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`Instagram could not process the video: ${status}`);
  }
  throw new Error("Instagram took too long to process the video.");
}
