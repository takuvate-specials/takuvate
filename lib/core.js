// Takuvate server logic: fetches The Odds API, turns bookmaker prices into
// fair (margin-free) probabilities and finds the best price for each outcome.
import { demoSports, demoOdds } from './demo.js';

const BASE = 'https://api.the-odds-api.com/v4';
const KEY = () => process.env.ODDS_API_KEY || '';
const REGIONS = process.env.ODDS_REGIONS || 'eu,uk';
const cache = new Map(); // survives while the server/function stays warm

export function send(res, status, body, maxAge = 0) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (status === 200 && maxAge) res.setHeader('Cache-Control', `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge}`);
  res.end(JSON.stringify(body));
}

async function api(path, params = {}, ttl = 300) {
  const q = new URLSearchParams({ ...params, apiKey: KEY() });
  const url = `${BASE}${path}?${q}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < ttl * 1000) return hit.v;
  const r = await fetch(url);
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    const err = new Error(r.status === 401 ? 'The API key was rejected. Check ODDS_API_KEY.' :
      r.status === 429 ? 'Out of API requests for now. Try later or upgrade your Odds API plan.' :
      `Odds API error ${r.status}: ${text.slice(0, 200)}`);
    err.status = r.status === 401 || r.status === 429 ? r.status : 502;
    throw err;
  }
  const v = { data: await r.json(), remaining: r.headers.get('x-requests-remaining') };
  cache.set(url, { t: Date.now(), v });
  return v;
}

export async function getSports() {
  if (!KEY()) return { demo: true, sports: demoSports() };
  const { data } = await api('/sports', {}, 3600);
  const sports = data.filter(s => s.active && !s.has_outrights)
    .map(s => ({ key: s.key, group: s.group, title: s.title }));
  return { demo: false, sports };
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

// Summarise one market across bookmakers: fair probability per outcome
// (each book's implied probabilities normalised to 100%, then averaged)
// and the best available price with the bookmaker offering it.
function summarise(event, key) {
  const per = {}; // outcome -> {probs:[], best, book}
  let point = null;
  if (key === 'totals') {
    // use the line most bookmakers quote
    const counts = {};
    for (const b of event.bookmakers) for (const m of b.markets) if (m.key === 'totals')
      for (const o of m.outcomes) counts[o.point] = (counts[o.point] || 0) + 1;
    const lines = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (!lines.length) return null;
    point = +lines[0][0];
  }
  let books = 0;
  for (const b of event.bookmakers) {
    const m = b.markets.find(x => x.key === key);
    if (!m) continue;
    const outs = key === 'totals' ? m.outcomes.filter(o => o.point === point) : m.outcomes;
    if (outs.length < 2 || outs.some(o => !(o.price > 1))) continue;
    const inv = outs.map(o => 1 / o.price), tot = inv.reduce((x, y) => x + y, 0);
    books++;
    outs.forEach((o, i) => {
      const p = (per[o.name] ||= { probs: [], best: 0, book: '' });
      p.probs.push(inv[i] / tot);
      if (o.price > p.best) { p.best = o.price; p.book = b.title; }
    });
  }
  if (!books) return null;
  const names = Object.keys(per);
  const fair = names.map(n => mean(per[n].probs)), s = fair.reduce((x, y) => x + y, 0);
  const outcomes = names.map((n, i) => {
    const prob = fair[i] / s;
    return { name: n, prob: +prob.toFixed(4), best: per[n].best, book: per[n].book, edge: +(prob * per[n].best - 1).toFixed(4) };
  });
  return { point, books, outcomes };
}

export function shape(events, scores = []) {
  const sc = new Map(scores.map(s => [s.id, s]));
  return events.map(e => {
    const s = sc.get(e.id);
    const h2h = summarise(e, 'h2h');
    if (h2h) { // order: home, draw, away
      const rank = n => n === e.home_team ? 0 : n === 'Draw' ? 1 : 2;
      h2h.outcomes.sort((a, b) => rank(a.name) - rank(b.name));
    }
    return {
      id: e.id, sport: e.sport_key, league: e.sport_title,
      home: e.home_team, away: e.away_team, start: e.commence_time,
      live: !!s && !s.completed && new Date(e.commence_time) < new Date(),
      completed: !!s?.completed,
      score: s?.scores ? s.scores.map(x => ({ name: x.name, score: x.score })) : null,
      h2h, totals: summarise(e, 'totals')
    };
  }).filter(e => e.h2h);
}

export async function getOdds(sport) {
  if (!KEY()) { const d = demoOdds(sport); return { demo: true, updated: new Date().toISOString(), events: shape(d.events, d.scores) }; }
  const { data, remaining } = await api(`/sports/${sport}/odds`, { regions: REGIONS, markets: 'h2h,totals', oddsFormat: 'decimal' }, 300);
  let scores = [];
  if (data.some(e => new Date(e.commence_time) < new Date())) {
    try { scores = (await api(`/sports/${sport}/scores`, {}, 60)).data; } catch { /* not every sport has scores */ }
  }
  return { demo: false, remaining, updated: new Date().toISOString(), events: shape(data, scores) };
}
