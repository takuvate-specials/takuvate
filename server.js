// Local / self-hosted server: serves public/ and the /api routes.
// On Vercel this file is not used; api/*.js run as serverless functions.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
// load .env without dependencies
if (existsSync(path.join(dir, '.env'))) for (const line of readFileSync(path.join(dir, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const routes = { '/api/sports': (await import('./api/sports.js')).default, '/api/odds': (await import('./api/odds.js')).default, '/api/extra': (await import('./api/extra.js')).default, '/api/scores': (await import('./api/scores.js')).default, '/api/history': (await import('./api/history.js')).default };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (routes[pathname]) return routes[pathname](req, res);
  const file = path.join(dir, 'public', path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, ''));
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(process.env.PORT || 3000, () => console.log(`Takuvate on http://localhost:${process.env.PORT || 3000}${process.env.ODDS_API_KEY ? '' : ' (demo data: set ODDS_API_KEY for live odds)'}`));
