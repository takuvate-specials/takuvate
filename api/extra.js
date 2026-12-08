import { getExtra, send } from '../lib/core.js';
export default async function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams;
  const sport = q.get('sport') || '', event = q.get('event') || '';
  if (!/^[a-z0-9_]{2,60}$/.test(sport) || !/^[a-z0-9_]{2,64}$/.test(event)) return send(res, 400, { error: 'Bad request' });
  try { send(res, 200, await getExtra(sport, event), 600); }
  catch (e) { send(res, e.status || 500, { error: e.message }); }
}
