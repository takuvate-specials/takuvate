// Takuvate daily job (run by GitHub Actions every morning, or by hand: node scripts/daily.mjs)
// 1. Saves predictions for upcoming matches (data/days/DATE.json, Nigeria time).
// 2. Publishes today's ~20 odds accumulator once (data/accas/DATE.json).
// 3. Checks finished matches against final scores and marks each prediction right or wrong.
// It reads odds and scores through the live site's own API, so it needs no key of its own.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fit, grid, stats } from '../lib/model.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const SITE = (process.env.TAKUVATE_URL || 'https://takuvate.vercel.app').replace(/\/$/, '');
const LEAGUES = (process.env.LEAGUES || 'soccer_epl,soccer_spain_la_liga,soccer_italy_serie_a,soccer_germany_bundesliga,soccer_france_ligue_one,soccer_uefa_champs_league,basketball_nba')
  .split(',').map(s => s.trim()).filter(Boolean);
const TARGET = +(process.env.ACCA_TARGET || 20);
const GRADE_ONLY = !!process.env.GRADE_ONLY; // night run: only check results
const NOW = Date.now();
const H = 3600e3;
const wat = t => new Date(new Date(t).getTime() + H).toISOString().slice(0, 10); // Nigeria (UTC+1) date
const today = wat(NOW);

async function get(p) {
  const r = await fetch(SITE + p);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${p}: ${j.error || r.status}`);
  return j;
}
async function load(f, fallback) { try { return JSON.parse(await readFile(path.join(ROOT, f), 'utf8')); } catch { return fallback; } }
async function save(f, v) { await mkdir(path.dirname(path.join(ROOT, f)), { recursive: true }); await writeFile(path.join(ROOT, f), JSON.stringify(v, null, 1) + '\n'); }

// ---------- predictions ----------
function predict(e) {
  const o = e.h2h.outcomes, tot = e.totals;
  const ov = tot?.outcomes.find(x => x.name === 'Over');
  const p = { winner: o.reduce((a, b) => b.prob > a.prob ? b : a).name };
  if (tot && ov) { p.line = tot.point; p.goals = ov.prob >= .5 ? 'Over' : 'Under'; p.goalsProb = +Math.max(ov.prob, 1 - ov.prob).toFixed(3); }
  p.winnerProb = Math.max(...o.map(x => x.prob));
  if (e.sport.startsWith('soccer') && o.length === 3) {
    const line = tot?.point ?? 2.5, [lh, la] = fit(o[0].prob, o[2].prob, ov ? ov.prob : null, line), s = stats(grid(lh, la), line);
    p.xg = [+lh.toFixed(2), +la.toFixed(2)];
    p.btts = s.gg >= .5 ? 'Yes' : 'No'; p.bttsProb = +Math.max(s.gg, 1 - s.gg).toFixed(3);
    p.score = [s.best[0], s.best[1]];
  }
  return p;
}

// ---------- grading ----------
function final(m, sc) {
  const get = n => sc.scores?.find(x => x.name === n)?.score;
  const h = get(m.home), a = get(m.away);
  if (h == null || a == null || isNaN(+h) || isNaN(+a)) return null;
  return [+h, +a];
}
function gradeMatch(m, f) {
  const [h, a] = f, p = m.pred, hits = {};
  const winner = h > a ? m.home : h < a ? m.away : 'Draw';
  hits.result = p.winner === winner;
  if (p.goals) hits.goals = (h + a > p.line) === (p.goals === 'Over');
  if (p.btts) hits.btts = (h > 0 && a > 0) === (p.btts === 'Yes');
  if (p.score) hits.score = p.score[0] === h && p.score[1] === a;
  return hits;
}
function gradePick(pk, f) {
  const [h, a] = f;
  if (pk.type === 'h2h') return pk.outcome === (h > a ? pk.home : h < a ? pk.away : 'Draw');
  if (pk.type === 'totals') return (h + a > pk.point) === (pk.outcome === 'Over');
  return null;
}

// ---------- accumulator ----------
function rng(seedStr) { let s = [...seedStr].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7) || 7; return () => (s = s * 16807 % 2147483647) / 2147483647; }
function buildAcca(events) {
  const r = rng('takuvate' + today);
  // each match's safest sensible option at a price between 1.25 and 2.40
  const cands = [];
  for (const e of events) {
    const start = new Date(e.start).getTime();
    if (start < NOW + 0.5 * H || start > NOW + 30 * H || e.live) continue;
    const opts = [];
    for (const o of e.h2h.outcomes) opts.push({ type: 'h2h', outcome: o.name, label: o.name === 'Draw' ? 'Draw' : `${o.name} to win`, prob: o.prob, odds: o.best });
    for (const o of e.totals?.outcomes || []) opts.push({ type: 'totals', outcome: o.name, point: e.totals.point, label: `${o.name} ${e.totals.point}`, prob: o.prob, odds: o.best });
    const ok = opts.filter(x => x.odds >= 1.25 && x.odds <= 2.4 && x.prob >= .45);
    if (!ok.length) continue;
    ok.sort((a, b) => b.prob - a.prob);
    const pick = ok[r() < .7 || ok.length === 1 ? 0 : 1]; // mostly the safest, sometimes the next one
    cands.push({ ...pick, id: e.id, sport: e.sport, league: e.league, home: e.home, away: e.away, start: e.start, score: pick.prob * (0.85 + r() * 0.3) });
  }
  cands.sort((a, b) => b.score - a.score);
  const picks = []; let tot = 1;
  for (const c of cands) {
    if (tot >= TARGET * 0.9) break;
    if (tot * c.odds > TARGET * 1.3 && picks.length) continue; // would overshoot: look for a smaller price
    picks.push(c); tot *= c.odds;
  }
  if (!picks.length) return null;
  picks.sort((a, b) => a.start.localeCompare(b.start));
  return {
    date: today, published: new Date(NOW).toISOString(), target: TARGET,
    totalOdds: +picks.reduce((a, p) => a * p.odds, 1).toFixed(2),
    chance: +picks.reduce((a, p) => a * p.prob, 1).toFixed(4),
    status: 'pending',
    picks: picks.map(({ score, ...p }) => ({ ...p, prob: +p.prob.toFixed(3), result: 'pending' }))
  };
}

// ---------- main ----------
const events = [];
for (const lg of GRADE_ONLY ? [] : LEAGUES) {
  try { const d = await get(`/api/odds?sport=${lg}`); if (!d.demo || process.env.ALLOW_DEMO) events.push(...d.events); console.log(`${lg}: ${d.events.length} matches`); }
  catch (e) { console.log(`${lg}: skipped (${e.message})`); }
}

// 1. save predictions for matches that haven't started (updated until kick-off)
const days = {};
const day = async d => (days[d] ||= await load(`days/${d}.json`, { date: d, matches: [] }));
for (const e of events) {
  const start = new Date(e.start).getTime();
  if (start <= NOW || start > NOW + 36 * H || e.live || e.completed) continue;
  const d = await day(wat(e.start));
  const m = { id: e.id, sport: e.sport, league: e.league, home: e.home, away: e.away, start: e.start, saved: new Date(NOW).toISOString(),
    probs: e.h2h.outcomes.map(o => ({ name: o.name, prob: o.prob, best: o.best })), totals: e.totals ? { point: e.totals.point, over: e.totals.outcomes.find(x => x.name === 'Over')?.prob } : null,
    pred: predict(e), status: 'pending' };
  const i = d.matches.findIndex(x => x.id === e.id);
  if (i < 0) d.matches.push(m); else if (d.matches[i].status === 'pending') d.matches[i] = m;
}

// 2. today's accumulator, published once
let acca = await load(`accas/${today}.json`, null);
if (!acca && !GRADE_ONLY) {
  acca = buildAcca(events);
  if (acca) { await save(`accas/${today}.json`, acca); console.log(`Published acca: ${acca.picks.length} picks, odds ${acca.totalOdds}`); }
  else console.log('Not enough matches for an acca today');
}

// 3. grade the last 4 days
const recent = [...Array(5)].map((_, i) => wat(NOW - i * 24 * H));
for (const d of recent) await day(d);
const accas = {};
for (const d of recent) { const a = await load(`accas/${d}.json`, null); if (a) accas[d] = a; }
const need = new Set();
for (const d of Object.values(days)) for (const m of d.matches) if (m.status === 'pending' && new Date(m.start).getTime() < NOW - 2 * H) need.add(m.sport);
for (const a of Object.values(accas)) for (const p of a.picks) if (p.result === 'pending' && new Date(p.start).getTime() < NOW - 2 * H) need.add(p.sport);
const scores = new Map();
for (const sp of need) {
  try { for (const s of (await get(`/api/scores?sport=${sp}&days=3`)).scores) scores.set(s.id, s); }
  catch (e) { console.log(`scores ${sp}: ${e.message}`); }
}
const old = t => new Date(t).getTime() < NOW - 3 * 24 * H; // too old for the scores feed
for (const d of Object.values(days)) for (const m of d.matches) {
  if (m.status !== 'pending') continue;
  const sc = scores.get(m.id), f = sc?.completed && final(m, sc);
  if (f) { m.final = f; m.hits = gradeMatch(m, f); m.status = 'done'; }
  else if (old(m.start)) m.status = 'void';
}
for (const a of Object.values(accas)) {
  for (const p of a.picks) {
    if (p.result !== 'pending') continue;
    const sc = scores.get(p.id), f = sc?.completed && final(p, sc);
    if (f) { p.final = f; p.result = gradePick(p, f) ? 'won' : 'lost'; }
    else if (old(p.start)) p.result = 'void';
  }
  const rs = a.picks.map(p => p.result);
  a.status = rs.includes('lost') ? 'lost' : rs.includes('pending') ? 'pending' : 'won';
  await save(`accas/${a.date}.json`, a);
}
for (const d of Object.values(days)) if (d.matches.length) { d.matches.sort((a, b) => a.start.localeCompare(b.start)); await save(`days/${d.date}.json`, d); }

// 4. index: per-day hit rates and accumulator record
const files = async dir => { try { return (await readdir(path.join(ROOT, dir))).filter(f => f.endsWith('.json')).map(f => f.slice(0, 10)).sort().reverse(); } catch { return []; } };
const index = { updated: new Date(NOW).toISOString(), days: [], accas: [] };
for (const d of await files('days')) {
  const { matches } = await load(`days/${d}.json`, { matches: [] });
  const hits = {};
  for (const m of matches) if (m.hits) for (const [k, v] of Object.entries(m.hits)) { hits[k] ||= [0, 0]; hits[k][1]++; if (v) hits[k][0]++; }
  index.days.push({ date: d, matches: matches.length, done: matches.filter(m => m.status === 'done').length, hits });
}
for (const d of await files('accas')) {
  const a = await load(`accas/${d}.json`, null);
  if (a) index.accas.push({ date: d, odds: a.totalOdds, picks: a.picks.length, won: a.picks.filter(p => p.result === 'won').length, status: a.status });
}
await save('index.json', index);
console.log('Done.');
