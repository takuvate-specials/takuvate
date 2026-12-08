// Serves the saved daily predictions, results and accumulators.
// The daily GitHub job writes them to data/ in the repository; on Vercel we read
// the latest copy straight from GitHub so no redeploy is needed.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { send } from '../lib/core.js';

const REPO = process.env.DATA_REPO || 'takuvate-specials/takuvate';
const OK = /^(index|days\/\d{4}-\d{2}-\d{2}|accas\/\d{4}-\d{2}-\d{2})$/;

export default async function handler(req, res) {
  const f = new URL(req.url, 'http://x').searchParams.get('f') || '';
  if (!OK.test(f)) return send(res, 400, { error: 'Bad file' });
  try {
    if (process.env.VERCEL) {
      const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/data/${f}.json`, { cache: 'no-store' });
      if (r.status === 404) return send(res, 404, { error: 'Nothing saved for that day.' });
      if (!r.ok) throw new Error('GitHub ' + r.status);
      return send(res, 200, await r.json(), 120);
    }
    const body = await readFile(path.join(process.cwd(), 'data', f + '.json'), 'utf8');
    send(res, 200, JSON.parse(body));
  } catch (e) {
    send(res, e.code === 'ENOENT' ? 404 : 500, { error: e.code === 'ENOENT' ? 'Nothing saved for that day.' : e.message });
  }
}
