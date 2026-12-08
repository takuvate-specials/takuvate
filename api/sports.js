import { getSports, send } from '../lib/core.js';
export default async function handler(req, res) {
  try { send(res, 200, await getSports(), 3600); }
  catch (e) { send(res, e.status || 500, { error: e.message }); }
}
