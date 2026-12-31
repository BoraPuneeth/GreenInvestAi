/* GreenInvest AI backend. No external packages: run with `node server.js` */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { runAgent } = require('./public/engine.js');

const FILES = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/style.css': ['style.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'], '/engine.js': ['engine.js', 'text/javascript'] };

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && url === '/api/health') return send(res, 200, { status: 'ok' });
  if (req.method === 'POST' && url === '/api/optimize') {
    let body = '', tooBig = false;
    req.on('data', chunk => {
      if (tooBig) return;
      body += chunk;
      if (body.length > 100000) { tooBig = true; send(res, 413, { ok: false, errors: ['Request too large.'] }); }
    });
    req.on('end', () => {
      if (tooBig) return;
      let input;
      try { input = JSON.parse(body); } catch { return send(res, 400, { ok: false, errors: ['Invalid JSON.'] }); }
      try { const result = runAgent(input); send(res, result.ok ? 200 : 422, result); }
      catch (e) { console.error(e); send(res, 500, { ok: false, errors: ['Server error.'] }); }
    });
    return;
  }
  if (req.method === 'GET' && Object.prototype.hasOwnProperty.call(FILES, url)) {
    const [file, type] = FILES[url];
    return fs.readFile(path.join(__dirname, 'public', file), (err, data) => err ? send(res, 500, { ok: false }) : send(res, 200, data, type));
  }
  send(res, 404, { ok: false, errors: ['Not found.'] });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('GreenInvest AI running at http://localhost:' + PORT));
