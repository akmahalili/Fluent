'use strict';
/* Local test server: `npm start`, then open http://127.0.0.1:3000. Reads keys from .env (never commit it). */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, 'public');
for (const line of fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8').split(/\r?\n/) : []) {
  const m = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const router = require('./api/[route].js');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const server = http.createServer(async (req, res) => {
  const pathName = new URL(req.url, 'http://localhost').pathname;
  if (pathName.startsWith('/api/')) {
    try {
      if (req.method === 'POST') {
        let raw = '';
        for await (const c of req) { raw += c; if (raw.length > 60000) { res.writeHead(413); return res.end(); } }
        req.body = raw;
      }
      return router(req, res);
    } catch (e) { res.writeHead(500); return res.end(JSON.stringify({ error: 'Server error' })); }
  }
  const name = pathName === '/' ? 'index.html' : decodeURIComponent(pathName).replace(/^\//, '');
  if (!['GET', 'HEAD'].includes(req.method) || name.includes('..') || name.startsWith('.')) { res.writeHead(404); return res.end(); }
  const file = path.join(root, name);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(name)] || 'application/octet-stream' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
});
if (require.main === module) server.listen(process.env.PORT || 3000, '127.0.0.1', () => console.log('Fluent running on http://127.0.0.1:' + (process.env.PORT || 3000)));
module.exports = server;
