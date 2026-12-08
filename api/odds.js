import { getOdds, send } from '../lib/core.js';
export default async function handler(req, res) {
  const sport = new URL(req.url, 'http://x').searchParams.get('sport') || '';
  if (!/^[a-z0-9_]{2,60}$/.test(sport)) return send(res, 400, { error: 'Bad sport key' });
  try { send(res, 200, await getOdds(sport), 300); }
  catch (e) { send(res, e.status || 500, { error: e.message }); }
}
