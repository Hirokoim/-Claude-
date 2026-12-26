// 公開データを集めて、画面に渡す形にまとめる
import { AIRPORTS, nearestAirport, toPoints, splitLegs, windowViews, thin } from './legs.js';

const UA = { 'User-Agent': 'flight-diary (personal prototype)' };
const IATA = { NH: 'ANA', JL: 'JAL', BC: 'SKY', MM: 'APJ', GK: 'JJP', HD: 'ADO', '7G': 'SFJ', '6J': 'SNJ', JH: 'FDA', NU: 'JTA' };
const PREF = '北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県'.split(',');

export class UserError extends Error { constructor(msg, status = 404) { super(msg); this.status = status; } }

async function getJSON(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (res.status === 429) throw new UserError('データ提供元の回数制限に達しました。しばらくしてから試してください。', 429);
  if (res.status === 404) return null;
  if (!res.ok) throw new UserError('データ提供元から取得できませんでした。', 502);
  return res.json();
}

// 同じ問い合わせを何度も送らないための、短い記憶
const memo = new Map();
function cached(key, ms, make) {
  const hit = memo.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = make();
  if (memo.size > 3000) memo.clear();
  memo.set(key, { value, until: Date.now() + ms });
  value.catch(() => memo.delete(key));
  return value;
}

const route = cs => cached('route:' + cs, 36e5, async () => (await getJSON('https://api.adsbdb.com/v0/callsign/' + encodeURIComponent(cs)))?.response?.flightroute ?? null);

async function prefecture(p) {
  const lat = p.lat.toFixed(2), lon = p.lon.toFixed(2);
  return cached(`geo:${lat},${lon}`, 864e5, async () => {
    const r = await getJSON(`https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat=${lat}&lon=${lon}`);
    const code = r?.results?.muniCd;
    return code ? PREF[Math.floor(+code / 1000) - 1] + 'の上空' : '海の上';
  }).catch(() => null); // 県名が取れなくても、日記は作れる
}

async function findAircraft(q) {
  if (/^JA[0-9A-Z]{3,4}$/.test(q)) {
    // 機体番号なら、着陸して電波を切ったあとでも記録をたどれる
    const a = (await getJSON('https://api.adsbdb.com/v0/aircraft/' + q))?.response?.aircraft;
    const list = a?.mode_s ? [{ hex: a.mode_s.toLowerCase(), r: q, desc: `${a.manufacturer} ${a.type}` }]
      : (await getJSON('https://api.adsb.lol/v2/reg/' + q))?.ac;
    return { list, callsign: null };
  }
  const m = q.match(/^([A-Z]{3}|[A-Z0-9]{2})(\d{1,4}[A-Z]?)$/);
  if (!m) throw new UserError('便名（例：JL317、NH61）か、機体番号（例：JA846J）を入れてください。', 400);
  const callsign = (IATA[m[1]] ?? m[1]) + m[2].replace(/^0+/, '');
  return { list: (await getJSON('https://api.adsb.lol/v2/callsign/' + callsign))?.ac, callsign };
}

export function buildDiary(q) {
  return cached('diary:' + q, 6e4, async () => {
    const { list, callsign } = await findAircraft(q);
    const ac = list?.find(a => /^[0-9a-f]{6}$/.test(a.hex));
    if (!ac) throw new UserError('いま、この飛行機の電波が見つかりません。飛んでいる時間か、出発の少し前に試してください。');
    const trace = await getJSON('https://api.adsb.lol/1/trace/full/' + ac.hex);
    if (!trace?.trace?.length) throw new UserError('この飛行機の記録がまだありません。');
    const all = splitLegs(toPoints(trace));
    if (!all.length) throw new UserError('飛行した記録がまだありません。');
    const jstDay = t => new Date((t + 32400) * 1000).toISOString().slice(0, 10);
    const day = jstDay(all.at(-1).pts[0].t);
    const start = Date.parse(day + 'T00:00:00+09:00') / 1000;
    const min = t => Math.round((t - start) / 6) / 10;
    const legs = [];
    for (const leg of all.filter(l => jstDay(l.pts[0].t) === day)) {
      const first = leg.pts[0], last = leg.pts.at(-1);
      const flying = leg === all.at(-1) && trace.timestamp + trace.trace.at(-1)[0] - last.t < 180 && last.alt > 1000;
      const r = leg.callsign ? await route(leg.callsign).catch(() => null) : null;
      const planned = k => r && (AIRPORTS[r[k].iata_code] ?? { code: r[k].iata_code, name: r[k].municipality });
      // 実際の航跡を優先し、電波が欠けている端だけ便名の情報で補う
      const from = nearestAirport(first) ?? planned('origin') ?? null;
      const to = (flying ? null : nearestAirport(last)) ?? planned('destination') ?? null;
      const spots = thin(leg.pts, 240);
      const areas = [];
      for (let i = 0; i < spots.length; i += 8) areas.push(...await Promise.all(spots.slice(i, i + 8).map(async p => [min(p.t), await prefecture(p)])));
      legs.push({
        flight: r?.callsign_iata || leg.callsign || '便名不明', callsign: leg.callsign, flying,
        from: from && { code: from.code, name: from.name }, to: to && { code: to.code, name: to.name },
        pts: thin(leg.pts, 25).map(p => [min(p.t), +p.lat.toFixed(3), +p.lon.toFixed(3), Math.round(Math.max(0, p.alt) * 0.3048), Math.round(p.gs * 1.852)]),
        areas: areas.filter(a => a[1]),
        views: windowViews(leg.pts).map(v => ({ name: v.name, km: v.km, side: v.side, t: min(v.t) })),
      });
    }
    return { reg: ac.r ?? q, type: ac.desc ?? ac.t ?? '', day, searched: callsign, updated: min(trace.timestamp + trace.trace.at(-1)[0]), legs };
  });
}

export function liveFlights() {
  return cached('live', 6e4, async () => {
    const d = await getJSON('https://api.adsb.lol/v2/point/35.55/139.78/250');
    return (d?.ac ?? []).filter(a => /^JA/.test(a.r ?? '') && /^(ANA|JAL|SKY|ADO|SNJ|SFJ)\d/.test(a.flight ?? '') && a.alt_baro > 10000)
      .slice(0, 5).map(a => a.flight.trim());
  });
}
