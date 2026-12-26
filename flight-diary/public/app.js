// 画面の動き。日記の文章は「型」に数字を入れて作る（AIは使わない）
const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const hm = m => `${Math.floor(((m % 1440) + 1440) % 1440 / 60)}:${String(Math.floor(((m % 60) + 60) % 60)).padStart(2, '0')}`;
const num = (n, step) => (Math.round(n / step) * step).toLocaleString('ja');
const span = m => (m >= 60 ? Math.floor(m / 60) + '時間' : '') + (m % 60 || m < 60 ? m % 60 + '分' : '');
// 緯度経度を地図の座標にする
const merc = a => Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360));
const xy = (lat, lon) => [(lon - 125.5) * 20, (merc(45.8) - merc(lat)) * 20 * 180 / Math.PI];

fetch('japan-path.txt').then(r => r.text()).then(d => $('land').setAttribute('d', d));
const jet=(x,y,r,s)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M8-6L-4-24H2L24-6z" fill="#c9d8e0"/><path d="M-50-5L-60-24H-49L-36-7z" fill="#d5341f"/><path d="M-56-3Q-40-8 0-8H30Q46-7 50 1Q46 8 30 8H-26Q-46 6-56-3z" fill="#fff"/><path d="M-50 1Q-36 8-26 8H30Q46 8 50 1Q30 5 0 4z" fill="#c9d8e0"/><path d="M38-4h6l3 3h-9z" fill="#12304a"/><path d="M-30-2H30" stroke="#12304a" stroke-width="2.500" stroke-dasharray="2.500 4.500"/><path d="M10 3L-18 28H-8L26 3z" fill="#e6eef2"/><rect x="-2" y="12" width="17" height="8" rx="4" fill="#d5341f"/></g>`;
const cloud=(x,y,s,c='#fff')=>`<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0 0q-14 0-12-11 2-9 13-7Q6-32 21-29 33-27 35-17 51-20 53-8 54 0 44 0z"/>`;
const pic=(i,g1,g2,b)=>`<svg viewBox="0 0 400 200" aria-hidden="true"><linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="${g1}"/><stop offset="1" stop-color="${g2}"/></linearGradient><path fill="url(#g${i})" d="M0 0h400v200H0z"/>${b}</svg>`;
const fuji=(c,d)=>`<path fill="${c}" d="M0 164Q74 148 124 74Q134 66 146 74Q196 148 280 164V200H0z"/><path fill="${d}" d="M146 74Q196 148 280 164V200H150Q170 130 146 74z"/><path fill="#fff" d="M98 110Q114 90 124 74 134 66 146 74 156 90 172 110L160 105 150 118 138 104 124 119 112 106z"/>`;
const city=(c,d)=>`<path fill="${c}" d="M0 200V150H24V132H52V158H70V118H96V160H112V140H138V166H156V126H176V160H204V146H226V166H250V136H274V158H296V122H322V162H344V144H372V160H400V200z"/><path fill="${d}" d="M46 132H52V158H46zM88 118H96V160H88zM170 126H176V160H170zM266 136H274V158H266zM314 122H322V162H314z"/>`;
const lit=[...Array(46)].map((_,i)=>`<rect x="${(i*53)%392+4}" y="${166+(i*17)%30}" width="4" height="4" fill="${i%4?'#ffdf8a':'#ffb27a'}"/>`).join(''),star=[...Array(26)].map((_,i)=>`<circle cx="${(i*i*47+i*131)%396+2}" cy="${(i*i*29+i*61)%104+6}" r="${i%3?1.1:1.8}" fill="#fff"/>`).join('');
const back=s=>`<g transform="translate(400 0) scale(-1 1)">${s}</g>`;

// 挿絵は離陸の時間帯と、通った場所で選ぶ
function art(l, i) {
  const h = (l.d / 60) % 24, id = 'a' + i;
  if (h >= 17 || h < 5) return pic(id, '#0f2447', '#2f5180', star + city('#14294a', '#22406c') + lit + jet(220, 70, -8, 1.2));
  if (h >= 15) return pic(id, '#5c78b0', '#ffc08c', `<circle cx="66" cy="132" r="26" fill="#fff0c4"/><path fill="#58719c" d="M0 158H400V200H0z"/>` + jet(226, 66, -8, 1.2));
  if (l.views.some(v => v.name === '富士山')) return pic(id, '#79c4ea', '#e6f5f8', fuji('#6d9cbf', '#4f7fa5') + cloud(20, 150, 1.2) + cloud(196, 158, 1.5) + jet(280, 74, -10, 1.35));
  if (i % 2) return pic(id, '#62b7e4', '#d9f1f8', cloud(262, 74, 1) + city('#4a6c8a', '#6f91ad') + jet(196, 66, -14, 1.2));
  return pic(id, '#5db9e6', '#c9eef6', cloud(40, 62, 1) + cloud(296, 96, .8) + '<path fill="#1b87b0" d="M0 140H400V200H0z"/>' + jet(236, 62, -8, 1.1));
}

let data, legs = [], cur = 0, end = 0, begin = 0, run = 0, last;
const name = a => a?.name ?? 'どこか';
const pick = (list, key) => list[[...key].reduce((s, c) => s + c.charCodeAt(0), 0) % list.length];
const minutes = l => Math.round(l.a - l.d);

function diary(l, state) {
  const from = name(l.from), to = name(l.to), v = l.views.find(v => v.name === '富士山') ?? l.views.slice().sort((a, b) => a.km - b.km)[0];
  const seen = v ? v.km < 3 ? `${hm(v.t)}ごろ、${v.name}のほぼ真上。` : `${hm(v.t)}ごろ、${v.side}の窓の先${v.km}kmに${v.name}。` : '';
  if (state === 1) return pick([`${from}を飛び立って、${to}へ向かっています。`, `いまは空の上。${to}をめざしています。`], l.callsign + l.d);
  if (state === 0) return `このあと${from}から${to}へ。`;
  const back = legs.find(o => o !== l && o.d < l.d && o.from?.code === l.to?.code && o.to?.code === l.from?.code);
  const diff = back ? minutes(back) - minutes(l) : 0;
  const extra = Math.abs(diff) >= 8 ? `行きより${Math.abs(diff)}分${diff > 0 ? '早く' : '長く'}かかりました。`.replace('早くかかりました', '早く着きました') : '';
  const open = pick([`${from}から${to}まで、${span(minutes(l))}の旅。`, `${span(minutes(l))}かけて、${to}に着きました。`, `${from}を出て、${to}へ。`], l.callsign + Math.round(l.d));
  return open + seen + extra;
}

function show(d) {
  data = d;
  legs = d.legs.map(l => ({ ...l, d: l.pts[0][0], a: l.pts.at(-1)[0], line: l.pts.map(p => [...xy(p[1], p[2]), p]) }));
  begin = Math.floor(legs[0].d - 5); end = Math.ceil(legs.at(-1).a);
  cur = end;
  $('t').min = begin; $('t').max = end;
  $('result').hidden = false;
  $('title').textContent = `${d.reg}の絵日記`;
  $('sum').textContent = `${d.day.replaceAll('-', '/')}の記録です。${d.type}。この日ここまでに${legs.length}回飛びました。`;

  // 地図は、飛んだ範囲がちょうど入る大きさにする
  const all = legs.flatMap(l => l.line);
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const w = Math.max(90, Math.max(...xs) - Math.min(...xs)) * 1.25, h = Math.max(70, Math.max(...ys) - Math.min(...ys)) * 1.35;
  const x = (Math.max(...xs) + Math.min(...xs) - w) / 2, y = (Math.max(...ys) + Math.min(...ys) - h) / 2;
  $('map').setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  const k = w / 246;
  $('routes').innerHTML = legs.map(() => '<path class="tr"/>').join('');
  const ports = new Map();
  legs.forEach(l => [[l.from, l.line[0]], [l.to, l.flying ? null : l.line.at(-1)]].forEach(([a, p]) => a && p && ports.set(a.name, p)));
  $('ports').innerHTML = [...ports].map(([n, p]) => `<circle cx="${p[0]}" cy="${p[1]}" r="${2.5 * k}" fill="#fff" stroke="#12304a" stroke-width="${1.4 * k}"/><text x="${p[0]}" y="${p[1] + 12 * k}" text-anchor="middle" style="font-size:${9 * k}px;stroke-width:${2.4 * k}px">${esc(n)}</text>`).join('');
  $('plane').firstElementChild.style.transform = `scale(${0.6 * k})`;

  $('pages').innerHTML = legs.map((l, i) => {
    const mine = l.callsign === d.searched;
    return `<article class="${mine ? 'mine' : ''}">${art(l, i)}<div class="txt"><div class="top"><span>${hm(l.d)}ごろ離陸${l.flying ? '' : `、${hm(l.a)}ごろ着陸`}</span><span class="st"></span></div><h3>${esc(l.flight)} ${esc(name(l.from))}から${esc(name(l.to))}へ${mine ? '（さがした便）' : ''}</h3><p></p><div class="num"><span>最高高度 <b>${num(Math.max(...l.pts.map(p => p[3])), 100)}m</b></span><span>最高速度 <b>時速${num(Math.max(...l.pts.map(p => p[4])), 10)}km</b></span></div></div></article>`;
  }).join('');

  const main = legs.findLast(l => l.callsign === d.searched) ?? legs.at(-1);
  $('wtitle').textContent = `${main.flight}便の窓から、何が見える位置？`;
  for (const [id, side] of [['vl', '左'], ['vr', '右']])
    $(id).innerHTML = main.views.filter(v => v.side === side).map(v => `<li><span>${hm(v.t)}</span><span>${esc(v.name)}${v.km < 3 ? 'のほぼ真上' : `まで${v.km}km`}</span></li>`).join('') || '<li><span></span><span>登録した名所は近くにありません</span></li>';
  draw(cur);
}

function position(l, t) {
  let i = l.line.findIndex(q => q[2][0] > t);
  if (i < 0) i = l.line.length - 1;
  i = Math.max(1, i);
  const a = l.line[i - 1], b = l.line[i], k = Math.min(1, Math.max(0, (t - a[2][0]) / (b[2][0] - a[2][0] || 1)));
  const mix = (u, v) => u + (v - u) * k;
  return { i, x: mix(a[0], b[0]), y: mix(a[1], b[1]), h: mix(a[2][3], b[2][3]), v: mix(a[2][4], b[2][4]), r: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + 90 };
}

function draw(t) {
  cur = t;
  const found = legs.findIndex(l => t <= l.a), i = found < 0 ? legs.length - 1 : found, l = legs[i];
  const air = found >= 0 && t >= l.d, p = position(l, t);
  $('plane').setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.r})`);
  $('sky').classList.toggle('night', (t / 60) % 24 >= 17 || (t / 60) % 24 < 6);
  $('sky').style.background = $('sky').classList.contains('night') ? '#14284a' : '#8fd0ee';
  $('clock').textContent = hm(t); $('t').value = t;
  const paths = $('routes').children, cards = document.querySelectorAll('article');
  legs.forEach((o, j) => {
    const s = t < o.d ? 0 : t < o.a || (o.flying && t >= o.a) ? 1 : 2;
    const pts = s === 1 && t < o.a ? [...o.line.slice(0, p.i), [p.x, p.y]] : o.line;
    paths[j].setAttribute('d', 'M' + pts.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L'));
    paths[j].style.display = s ? '' : 'none';
    paths[j].style.opacity = j === i ? 1 : .38;
    paths[j].style.strokeWidth = (j === i ? 2 : 1.1) * parseFloat($('map').getAttribute('viewBox').split(' ')[2]) / 246;
    cards[j].classList.toggle('now', s === 1);
    cards[j].querySelector('.st').textContent = ['これから', '飛行中', 'おわり'][s];
    cards[j].querySelector('p').textContent = diary(o, s);
  });
  const flyingNow = t >= end && legs.at(-1).flying;
  const area = l.areas.filter(a => a[0] <= t + .1).at(-1)?.[1] ?? name(l.from) + 'のあたり';
  $('head').textContent = flyingNow || air ? `いま、${name(l.to)}へ飛んでいます` : found < 0 ? `${name(l.to)}に着きました` : `${name(l.from)}で、ひと休み`;
  $('where').textContent = air || flyingNow ? `${hm(t)}、${area}。` : `${hm(t)}の様子です。`;
  $('meter').textContent = air || flyingNow ? `高度${num(p.h, 10)}m、時速${num(p.v, 1)}km` : '地上にいます';
  $('ll').textContent = 'この日ここまでの飛行';
  $('left').textContent = `${i + (air || found < 0 ? 1 : 0)}回目`;
}

const stop = () => { run = 0; $('play').textContent = '一日を再生'; };
function step(now) {
  if (!run) return;
  draw(Math.min(end, cur + (now - last) / 1000 * (end - begin) / 30)); last = now;
  cur < end ? requestAnimationFrame(step) : stop();
}
$('t').addEventListener('input', e => { stop(); draw(+e.target.value); });
$('play').addEventListener('click', () => {
  if (run) return stop();
  if (cur >= end) cur = begin;
  run = 1; last = performance.now(); $('play').textContent = 'とめる'; requestAnimationFrame(step);
});

async function search(q) {
  stop();
  $('msg').textContent = 'さがしています…';
  try {
    const res = await fetch('api/flight?q=' + encodeURIComponent(q));
    const d = await res.json();
    if (!res.ok) throw new Error(d.error);
    $('msg').textContent = '';
    show(d);
    history.replaceState(null, '', '#' + encodeURIComponent(q));
  } catch (e) {
    $('msg').textContent = e instanceof TypeError || e instanceof SyntaxError ? '通信できませんでした。' : e.message;
  }
}
$('f').addEventListener('submit', e => { e.preventDefault(); search($('no').value); });

fetch('api/flight?live=1').then(r => r.json()).then(d => {
  if (!d.flights?.length) return;
  $('chips').innerHTML = 'いま飛んでいる便：' + d.flights.map(f => `<button type="button">${esc(f)}</button>`).join('');
  $('chips').onclick = e => { if (e.target.tagName === 'BUTTON') { $('no').value = e.target.textContent; search(e.target.textContent); } };
}).catch(() => {});
if (location.hash) { $('no').value = decodeURIComponent(location.hash.slice(1)); search($('no').value); }
