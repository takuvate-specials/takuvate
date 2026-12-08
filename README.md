# Takuvate

Sports betting predictions from live bookmaker odds: football, tennis, basketball,
ice hockey, American football, cricket, MMA and every other sport The Odds API covers.

- Upcoming and live matches load automatically, with live scores where available.
- For each match, every bookmaker's odds are stripped of their margin and averaged
  into a fair chance for each outcome.
- "Value" flags a price that is higher than that fair chance suggests.
- Football gets a full scoreline grid (Poisson model fitted to the market),
  double chance, over/under and both teams to score.
- Bet slip with total odds, return, a shareable `TK-` code and a "copy picks list"
  button for re-entering picks on your bookmaker (SportyBet booking codes can only
  be created on SportyBet itself).

Without an API key the site runs on made-up demo matches.

## 1. Get a free API key

1. Go to https://the-odds-api.com and sign up for the free plan.
2. Copy the API key from the email / dashboard.

The free plan has 500 requests a month. Each league you open costs about 2–3
requests, and results are cached for 5 minutes, so the free plan suits personal
use. For a busy public site, upgrade to a paid plan.

## 2. Put it online with Vercel (free)

1. Create a free account at https://github.com and a new repository called `takuvate`.
2. Upload all the files in this folder to it ("Add file" → "Upload files"; keep the
   `api`, `lib` and `public` folders).
3. Create a free account at https://vercel.com and sign in with GitHub.
4. Click **Add New → Project**, pick the `takuvate` repository, and before you
   deploy open **Environment Variables** and add:
   - Name: `ODDS_API_KEY`  Value: your key
5. Click **Deploy**. Vercel gives you a live address like `takuvate.vercel.app`.
   You can add your own domain later under Project → Settings → Domains.

## Run it on your own computer (optional)

Needs Node.js 18 or newer.

```bash
cp .env.example .env    # then put your key in .env
npm start               # open http://localhost:3000
```

`server.js` also works on hosts such as Render or Railway (start command `npm start`,
set `ODDS_API_KEY` in their settings).

## Settings

| Variable | Default | What it does |
|---|---|---|
| `ODDS_API_KEY` | none (demo mode) | Your The Odds API key |
| `ODDS_REGIONS` | `eu,uk` | Bookmaker regions: `uk`, `eu`, `us`, `au`. Each extra region costs 1 more request per league |

## Files

- `public/index.html`: the website
- `api/sports.js`, `api/odds.js`: the server routes (Vercel serverless functions)
- `lib/core.js`: odds fetching, margin removal, best prices, value
- `lib/demo.js`: demo data used without a key
- `server.js`: local/self-hosted server

Predictions are estimates, not guarantees. 18+. Gamble responsibly.

## Daily 20 odds and results check

`.github/workflows/daily.yml` runs `scripts/daily.mjs` on GitHub every day:

- **06:00 Nigeria time:** saves predictions for the next 36 hours of matches, publishes
  the day's ~20 odds accumulator, and checks finished matches.
- **00:00 Nigeria time:** checks the evening's results only.

It reads odds and scores through the live site (`/api/odds`, `/api/scores`), so it needs
no key of its own, and saves everything to `data/` in this repository. The site reads
that folder back through `/api/history`. Data-only commits don't trigger a Vercel rebuild
(`vercel.json`).

Optional repository variables (GitHub → Settings → Secrets and variables → Actions → Variables):

| Variable | Default | What it does |
|---|---|---|
| `LEAGUES` | EPL, La Liga, Serie A, Bundesliga, Ligue 1, Champions League, NBA | Comma-separated Odds API sport keys to save and use for the acca |
| `TAKUVATE_URL` | `https://takuvate.vercel.app` | Your site's address (change it if you add your own domain) |

API use: about 4 requests per league each morning plus about 2 per league to check
scores, so roughly 30–45 a day with the default leagues. The Odds API free plan
(500 a month) is not enough for this plus normal browsing; use a paid plan or fewer leagues.

To run it now instead of waiting: GitHub → Actions → "Daily predictions and 20 odds" → Run workflow.
