// 航跡（点の列）を「1回の飛行」ごとに区切り、景色や県を調べるための計算だけを集めたファイル
export const AIRPORTS = Object.fromEntries(`HND 羽田 35.553 139.781,NRT 成田 35.765 140.386,CTS 新千歳 42.775 141.692,OKD 丘珠 43.117 141.381,ITM 伊丹 34.785 135.438,KIX 関西 34.434 135.233,UKB 神戸 34.633 135.224,FUK 福岡 33.585 130.451,OKA 那覇 26.196 127.646,NGO 中部 34.858 136.805,NKM 名古屋小牧 35.255 136.924,KOJ 鹿児島 31.803 130.719,KMJ 熊本 32.837 130.855,NGS 長崎 32.917 129.914,KMI 宮崎 31.877 131.449,OIT 大分 33.479 131.737,MYJ 松山 33.827 132.7,HIJ 広島 34.436 132.919,OKJ 岡山 34.757 133.855,TAK 高松 34.214 134.016,TKS 徳島 34.133 134.607,KCZ 高知 33.546 133.669,SDJ 仙台 38.14 140.917,AOJ 青森 40.735 140.691,HKD 函館 41.77 140.822,AKJ 旭川 43.671 142.447,KUH 釧路 43.041 144.193,MMB 女満別 43.881 144.164,OBO 帯広 42.733 143.217,AXT 秋田 39.616 140.219,KIJ 新潟 37.956 139.111,TOY 富山 36.648 137.188,KMQ 小松 36.395 136.407,ISG 石垣 24.396 124.245,MMY 宮古 24.783 125.295,KKJ 北九州 33.846 131.035,UBJ 山口宇部 33.93 131.279,FSZ 静岡 34.796 138.189,IBR 茨城 36.181 140.415,MMJ 松本 36.167 137.923,HNA 花巻 39.429 141.135,MSJ 三沢 40.703 141.368,SYO 庄内 38.812 139.787,GAJ 山形 38.412 140.371,FKS 福島 37.227 140.431,IZO 出雲 35.414 132.89,YGJ 米子 35.492 133.236,TTJ 鳥取 35.53 134.167,IWK 岩国 34.144 132.236,HSG 佐賀 33.15 130.302,ASJ 奄美 28.431 129.713,SHM 南紀白浜 33.662 135.364,NTQ 能登 37.293 136.962,WKJ 稚内 45.404 141.801,HAC 八丈島 33.115 139.786`
  .split(',').map(s => { const [code, name, lat, lon] = s.split(' '); return [code, { code, name, lat: +lat, lon: +lon }]; }));

const LANDMARKS = [['富士山',35.3606,138.7274],['江の島',35.2997,139.4803],['浜名湖',34.75,137.6],['名古屋の街',35.17,136.9],['琵琶湖',35.25,136.08],['大阪城',34.6873,135.5259],['明石海峡大橋',34.6167,135.0217],['姫路城',34.8394,134.6939],['瀬戸大橋',34.4,133.81],['しまなみ海道',34.25,133.05],['宮島',34.2959,132.3199],['関門海峡',33.95,130.96],['伊豆大島',34.73,139.4],['南アルプス',35.674,138.239],['御嶽山',35.893,137.48],['大山',35.371,133.546],['鳴門海峡',34.24,134.65],['桜島',31.593,130.657],['阿蘇山',32.884,131.104],['松島',38.37,141.07],['猪苗代湖',37.48,140.09],['佐渡島',38.05,138.4],['十和田湖',40.46,140.88],['洞爺湖',42.6,140.86],['津軽海峡',41.5,140.7]];

const rad = d => d * Math.PI / 180;
export const km = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2));

export function nearestAirport(p) {
  const best = Object.values(AIRPORTS).map(a => [km(p, a), a]).sort((x, y) => x[0] - y[0])[0];
  return best[0] < 30 && p.alt < 10000 ? best[1] : null;
}

// adsb.lol の trace を読みやすい形にする。t は秒（UNIX時間）、alt はフィート、gs はノット
export function toPoints({ timestamp, trace }) {
  let cs = '';
  return trace.map(r => {
    if (r[8]?.flight) cs = r[8].flight.trim();
    return { t: timestamp + r[0], lat: r[1], lon: r[2], alt: r[3] === 'ground' ? 'ground' : r[3] ?? null, gs: r[4] ?? 0, cs };
  });
}

export function splitLegs(points) {
  const legs = [];
  let cur = [];
  const close = () => { if (cur.length) legs.push(cur); cur = []; };
  for (const p of points) {
    const air = typeof p.alt === 'number' && p.gs > 80;
    if (!air) { if (p.alt === 'ground' || p.gs <= 80) close(); continue; }
    const last = cur.at(-1);
    // 20分以上とぎれ、低い高度をはさんでいれば、途中で着陸したとみなす
    if (last && p.t - last.t > 1200 && Math.min(last.alt, p.alt) < 5000) close();
    cur.push(p);
  }
  close();
  // 同じ便名で、すぐ続きがあるものは1回の飛行（着陸直前の乱れで分かれないように）
  const main = l => l[Math.floor(l.length / 2)].cs;
  const joined = [];
  for (const l of legs) {
    const prev = joined.at(-1);
    if (prev && main(prev) === main(l) && l[0].t - prev.at(-1).t < 900) prev.push(...l);
    else joined.push(l);
  }
  return joined.filter(l => l.length > 5 && l.at(-1).t - l[0].t > 300 && l.some(p => p.alt > 3000))
    .map(pts => {
      const count = {};
      pts.forEach(p => p.cs && (count[p.cs] = (count[p.cs] || 0) + 1));
      return { callsign: Object.keys(count).sort((a, b) => count[b] - count[a])[0] || '', pts };
    });
}

// 一番近づいたときに、進行方向の左右どちらにあったか
export function windowViews(pts) {
  return LANDMARKS.map(([name, lat, lon]) => {
    const spot = { lat, lon };
    let i = 0, min = Infinity;
    pts.forEach((p, n) => { const d = km(p, spot); if (d < min) { min = d; i = n; } });
    const p = pts[i], a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 3)], co = Math.cos(rad(p.lat));
    const cross = (b.lon - a.lon) * co * (lat - p.lat) - (b.lat - a.lat) * (lon - p.lon) * co;
    return { name, km: Math.round(min), side: cross > 0 ? '左' : '右', t: p.t, alt: p.alt };
  }).filter(v => v.km < 60 && v.alt > 5000).sort((a, b) => a.t - b.t);
}

export function thin(pts, seconds) {
  const out = [];
  for (const p of pts) if (!out.length || p.t - out.at(-1).t >= seconds) out.push(p);
  if (out.at(-1) !== pts.at(-1)) out.push(pts.at(-1));
  return out;
}
