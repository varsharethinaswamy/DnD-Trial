# ⚔ Dungeons & Dragons — Hosted AI Dungeon Master

A browser-based D&D adventure where AI plays the Dungeon Master, deployed to a **public link you can click and play** — and share with friends.

Powered by **Google Gemini's free tier** (no credit card, no cost for casual play) and hosted free on **Vercel**. Your API key stays secret on the server and is never exposed in the browser.

End result: a link like `https://your-dnd-game.vercel.app` that anyone can open and play.

---

## One-time setup (~10 minutes)

You'll do two free signups (Google AI Studio for the AI, Vercel for hosting), then deploy. No payment info required for either.

### Step 1 — Get a free Gemini API key

1. Go to **https://aistudio.google.com/apikey**
2. Sign in with a Google account and click **Create API key**.
3. Copy the key (it starts with `AIza...`). Keep it somewhere safe for Step 3.

> The free tier allows roughly 10 requests/minute and 250/day — plenty for casual solo or duo play. No credit card needed.
> Note: the free tier isn't available in the EU/UK/Switzerland; those regions need a billing account.

### Step 2 — Put this project on Vercel

The easiest path is the Vercel website (no command line needed):

1. Create a free account at **https://vercel.com** (sign in with GitHub, GitLab, or email).
2. Push this folder to a GitHub repo, **or** use the Vercel CLI (see "CLI option" below).
3. In Vercel, click **Add New → Project**, import the repo, and click **Deploy**.

Vercel auto-detects the setup — `public/` is served as the site, and `api/dm.js` becomes a serverless function at `/api/dm`. No build settings to change.

### Step 3 — Add your key as an environment variable

This is what keeps your key secret.

1. In your Vercel project, go to **Settings → Environment Variables**.
2. Add a variable:
   - **Name:** `GEMINI_API_KEY`
   - **Value:** the `AIza...` key from Step 1
3. Save, then go to **Deployments → ⋯ → Redeploy** so the key takes effect.

### Done

Open your project's URL (e.g. `https://your-dnd-game.vercel.app`). Create a hero and play. Share the link with anyone.

---

## CLI option (faster if you're comfortable with a terminal)

```bash
npm i -g vercel        # install the Vercel CLI
cd dnd-vercel
vercel                 # follow prompts to create + deploy the project
vercel env add GEMINI_API_KEY    # paste your AIza... key when asked
vercel --prod          # redeploy to production with the key
```

---

## How it works

```
Browser (public/)  ──fetch /api/dm──▶  Vercel function (api/dm.js)  ──▶  Google Gemini
  game.js                                 - holds GEMINI_API_KEY (secret)
  - character sheet                       - builds the DM system prompt
  - parses state tags                     - calls gemini-2.5-flash
  - renders narration
```

The browser never sees the key — it only ever calls your own `/api/dm` endpoint, which adds the key server-side before talking to Gemini.

## Files

- `public/index.html` — the three screens: title, character creation, game
- `public/style.css` — parchment / medieval theme
- `public/game.js` — character creation, conversation history, calling `/api/dm`, and parsing the AI's `<hp>`, `<item>`, `<roll>` state tags
- `api/dm.js` — the serverless function that proxies to Gemini and keeps the key secret
- `vercel.json` — minimal routing config

## Customizing

- **Model:** change `MODEL` at the top of `api/dm.js` (e.g. `gemini-2.5-flash-lite` for higher rate limits, or a paid `gemini-3` model if you upgrade).
- **DM style:** edit `buildSystemPrompt()` in `api/dm.js`.
- **Classes / items / AC:** edit the maps at the top of `public/game.js`.

## Troubleshooting

- **"Server is missing GEMINI_API_KEY"** → the env var isn't set, or you didn't redeploy after adding it. Redo Step 3.
- **"The DM falters: Quota exceeded" (429)** → you hit the free-tier rate limit. Wait a minute, or switch to `gemini-2.5-flash-lite` in `api/dm.js`.
- **Empty responses** → occasionally a safety filter or token limit triggers; try the action again or rephrase.
- **Local testing:** run `vercel dev` in this folder to test the whole thing (site + function) on `http://localhost:3000` before deploying.
