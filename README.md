# Product Kahani: the story behind the product

A social page that makes its own videos. Type the name of a Comet sneaker and get a finished 1080x1920 Short with a script, voice, real product photos, captions and music.

**Page:** Product Kahani, an independent page that tells the story behind products, starting with Comet sneakers
**Audience:** Indian college students who love homegrown brands
**Reason to follow:** one product story a day
**Watch:** [the war story hidden in a rose perfume](output/rose-silence.mp4) and [the Mumbai taxi sneaker with a secret](output/kaali-peeli.mp4)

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

`.github/workflows/daily.yml` is set to run every day at 9:00 AM India time. It makes the next video in `topics.json` and commits it to `output/`. It uses the saved scripts in `scripts/`, so it needs no secrets. To add a shoe, put it in `topics.json`, run it with `--script-only`, read the script, and commit the new files.

Uploading to YouTube is done by hand.

## Make it your own page

Change the name, handle, voice and colours in `brand.json`. If the voice says a Hindi phrase badly, add it under `pronounce` in Hindi script.

## Rights and secrets

- Comet product photos and names belong to Comet and are used with permission.
- Rose Silence visuals and names belong to Averra.
- Product Kahani is independent and is not run by either brand.
- The music is original. The voice is synthetic, not a real person's.
- No API keys are used. `.env` is in `.gitignore` in case you add one.
