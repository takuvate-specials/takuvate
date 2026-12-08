import { getScores, send } from '../lib/core.js';
export default async function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams;
  const sport = q.get('sport') || '', days = Math.min(3, Math.max(1, +q.get('days') || 3));
  if (!/^[a-z0-9_]{2,60}$/.test(sport)) return send(res, 400, { error: 'Bad sport key' });
  try { send(res, 200, await getScores(sport, days), 600); }
  catch (e) { send(res, e.status || 500, { error: e.message }); }
}
