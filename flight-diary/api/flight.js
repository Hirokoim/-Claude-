// 中継の入口。Vercel では /api/flight として動く
import { buildDiary, liveFlights, UserError } from '../lib/flight.js';

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const q = (url.searchParams.get('q') ?? '').normalize('NFKC').replace(/[\s-]/g, '').toUpperCase().slice(0, 10);
  let status = 200, body;
  try {
    body = url.searchParams.has('live') ? { flights: await liveFlights() } : await buildDiary(q);
  } catch (e) {
    status = e instanceof UserError ? e.status : 500;
    body = { error: e instanceof UserError ? e.message : 'うまく取得できませんでした。もう一度試してください。' };
    if (!(e instanceof UserError)) console.error(e);
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (status === 200) res.setHeader('Cache-Control', 's-maxage=60');
  res.end(JSON.stringify(body));
}
