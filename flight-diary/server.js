// 自分のパソコンで試すための小さなサーバー（node server.js）
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import handler from './api/flight.js';

const FILES = { '/': ['index.html', 'text/html'], '/japan-path.txt': ['japan-path.txt', 'text/plain'], '/app.js': ['app.js', 'text/javascript'] };
const port = process.env.PORT || 3000;
createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/api/flight') return handler(req, res);
  const file = FILES[path];
  if (!file) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('Content-Type', file[1] + '; charset=utf-8');
  res.end(await readFile(new URL('./public/' + file[0], import.meta.url)));
}).listen(port, () => console.log(`http://localhost:${port}`));
