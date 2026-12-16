# Product Kahani: the story behind the product

A social page that makes its own videos. Type the name of a Comet sneaker and get a finished 1080x1920 Short with a script, voice, real product photos, captions and music.

**Page:** Product Kahani, an independent page that tells the story behind products, starting with Comet sneakers
**Audience:** Indian college students who love homegrown brands
**Reason to follow:** one product story a day
**YouTube:** [@productkahani](https://www.youtube.com/@productkahani)  
**Watch:** [The war story hidden in a rose perfume](https://youtube.com/shorts/Jba4x5ARGfk) and [Kaali Peeli: the Mumbai taxi sneaker with a secret](https://youtube.com/shorts/nImxGWSVI7Q). The MP4s are in [`output/`](output).

## Run it

You need [Node.js](https://nodejs.org) 22 or newer and [ffmpeg](https://ffmpeg.org/download.html).

```
npm install
node make.mjs "KAALI PEELI"
```

```
✓ topic     Comet KAALI PEELI, 10 photos
✓ script    8 scenes
✓ voice     spoken, with a time for every word
✓ music     original beat
✓ visuals   animation and captions rendered
✓ checked   1080x1920, has sound
→ output/kaali-peeli.mp4
```

Kaali Peeli and the other shoes in `topics.json` already have saved scripts, so they run with no account or API key. A **new** shoe also needs [Claude Code](https://claude.com/claude-code) installed and signed in.

| Command | What it does |
|---|---|
| `node make.mjs "shoe name"` | Makes a video about any shoe on wearcomet.com |
| `node make.mjs` | Makes the next shoe in `topics.json` that has no video yet |
| `node make.mjs --script-only "shoe name"` | Stops after the script, so you can read it first |
| `node make.mjs --fresh "shoe name"` | Writes a new script for a shoe that already has one |

## How it works

| Step | What happens | File |
|---|---|---|
| Topic | Finds the shoe in Comet's public product list and saves its photos and description | `lib/product.mjs` |
| Script | `claude -p` looks at the photos, writes the story and picks each camera shot. Scripts that break the story rules are rejected and retried | `lib/script.mjs` |
| Voice | Microsoft Edge text to speech, neutral English, free | `lib/voice.mjs` |
| Music | An original beat generated in code | `lib/music.mjs` |
| Visuals | Remotion moves the camera across the photos, with cuts inside scenes timed to the beat | `src/Short.jsx` |
| Captions | Word timings from the voice, highlighted as they are spoken | `src/Short.jsx` |
| Check | Evens out the volume, then confirms size, length and sound | `make.mjs` |

Each run saves three files in `output/`: the MP4, a cover image, and a `.txt` with the title, description and hashtags to paste when posting.

## Other brands

`node make.mjs "Rose Silence"` makes an episode about an Averra perfume. Its images come from an existing product video, and `scripts/rose-silence.json` sets its own colours, music and layout. Any product works this way: put images and a `product.json` in `photos/<name>/`.

## Daily schedule

`.github/workflows/daily.yml` starts every evening:

1. **Pick:** the next product in the `queue` in `brands.json`. It mixes famous products, such as the Ambassador, Rubik's Cube and Post-it, with Comet sneakers. When the queue is finished, it looks for a new product from the brands listed there.
2. **Make:** the full video, saved to `output/`.
3. **Post:** to YouTube Shorts, and to Instagram Reels if it is connected, at 7:30 PM India time, or 8:30 PM on Saturdays. Change the times in `brands.json`.

It uses GitHub repository secrets. None of them are stored in the code.

| Secret | Why | Without it |
|---|---|---|
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN` | Post the Short through YouTube's official API | Nothing is posted to YouTube |
| `INSTAGRAM_TOKEN` | Posts the Reel through Instagram's official API. Needs a Creator or Business account | Nothing is posted to Instagram |
| `CLAUDE_CODE_OAUTH_TOKEN` | Writes new scripts. Create it with `claude setup-token` | Only products with a script in `scripts/` are used |

### Connect YouTube (once)

1. In [Google Cloud](https://console.cloud.google.com), make a project and turn on **YouTube Data API v3**.
2. Set up the OAuth consent screen as **External**, then choose **Publish app**. In testing mode the sign-in stops working after 7 days.
3. Create an OAuth client of type **Desktop app** and download its JSON file.
4. Run `node connect-youtube.mjs` and approve with the page's own channel. It saves the three secrets for you.

To post a video that already exists, open **Actions > Daily video > Run workflow** and type its name, such as `aeres-nubra`. A video is never posted twice to the same place.

To add a brand, add its Shopify store to `brands.json`. Only set `mayUsePhotos` to `true` if the brand has allowed you to use its photos.

## Make it your own page

Change the name, handle, voice and colours in `brand.json`. If the voice says a Hindi phrase badly, add it under `pronounce` in Hindi script.

## Rights and secrets

- Comet product photos and names belong to Comet and are used with permission.
- Rose Silence visuals and names belong to Averra.
- Famous products use photos that are public domain, CC0 or CC BY. Each `photos/<name>/product.json` lists the photographer, licence and source, and every video's description credits the photos it shows. Their facts come from the linked Wikipedia pages.
- Product Kahani is independent and is not run by any of these brands.
- The music is original. The voice is synthetic, not a real person's.
- No keys are in the code. Posting keys live in GitHub secrets, and `.env` and `client_secret*.json` are in `.gitignore`.
