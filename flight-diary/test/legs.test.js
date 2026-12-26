import test from 'node:test';
import assert from 'node:assert/strict';
import { splitLegs, windowViews, nearestAirport } from '../lib/legs.js';

const flight = (t0, cs, a, b) => Array.from({ length: 30 }, (_, i) => ({ t: t0 + i * 60, lat: a[0] + (b[0] - a[0]) * i / 29, lon: a[1] + (b[1] - a[1]) * i / 29, alt: i < 3 || i > 26 ? 1000 : 30000, gs: 300, cs }));
const HND = [35.553, 139.781], ITM = [34.785, 135.438];

test('地上をはさむと2回の飛行に分かれる', () => {
  const ground = { t: 2000, lat: ITM[0], lon: ITM[1], alt: 'ground', gs: 0, cs: 'JAL1' };
  const legs = splitLegs([...flight(0, 'JAL1', HND, ITM), ground, ...flight(4000, 'JAL2', ITM, HND)]);
  assert.deepEqual(legs.map(l => l.callsign), ['JAL1', 'JAL2']);
});

test('地上の記録が欠けても、低い高度の長い空白で区切る', () => {
  assert.equal(splitLegs([...flight(0, 'JAL1', HND, ITM), ...flight(6000, 'JAL2', ITM, HND)]).length, 2);
});

test('西へ飛ぶと、富士山は右の窓（南側を通る場合）', () => {
  const fuji = windowViews(flight(0, 'X', [35.1, 140.0], [35.1, 137.5])).find(v => v.name === '富士山');
  assert.equal(fuji.side, '右');
});

test('低い高度で空港の近くなら空港と判定する', () => {
  assert.equal(nearestAirport({ lat: HND[0], lon: HND[1], alt: 500 }).code, 'HND');
  assert.equal(nearestAirport({ lat: HND[0], lon: HND[1], alt: 30000 }), null);
});

test('同じ便名の短いとぎれは、1回の飛行にまとめる', () => {
  const blip = { t: 1750, lat: ITM[0], lon: ITM[1], alt: 'ground', gs: 0, cs: 'JAL1' };
  assert.equal(splitLegs([...flight(0, 'JAL1', HND, ITM), blip, ...flight(1800, 'JAL1', ITM, ITM)]).length, 1);
});
