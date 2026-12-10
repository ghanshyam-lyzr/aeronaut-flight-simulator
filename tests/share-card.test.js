import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_STYLES, placeLine, cardDate, cardStats, fitRoute, cardLayout, drawShareCard } from '../src/share-card.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('the card names the place: over it, near it, or the region', () => {
  const places = [{ name: 'Mont Argent', x: 0, z: 0 }, { name: 'Lake Azure', x: 10000, z: 0 }];
  assert.equal(placeLine(places, 'Alpine Valley', 500, 500), 'Over Mont Argent · Alpine Valley');
  assert.equal(placeLine(places, 'Alpine Valley', 7000, 0), 'Near Lake Azure · Alpine Valley');
  assert.equal(placeLine(places, 'Alpine Valley', 5000, 20000), 'Over the Alpine Valley');
  assert.equal(placeLine([], '', 0, 0), 'Over open country');
});

test('readings and date in the pilot units', () => {
  assert.equal(cardDate(new Date(2026, 11, 9)), '9 December 2026');
  const a = cardStats({ altitude: 620, speed: 100, heading: Math.PI / 2 }, 'aviation');
  assert.deepEqual(a.map(s => s.label), ['Altitude', 'Speed', 'Heading']);
  assert.deepEqual([a[0].value, a[0].unit, a[1].value, a[1].unit, a[2].value], ['2,034', 'ft', '194', 'kt', '090']);
  const m = cardStats({ altitude: 620, speed: 100, heading: 0 }, 'metric');
  assert.deepEqual([m[0].value, m[0].unit, m[1].value, m[1].unit, m[2].value], ['620', 'm', '360', 'km/h', '360']);
});

test('routes fit their box north-up, keep their shape, and a short one stays small', () => {
  const box = { x: 100, y: 50, w: 120, h: 120 }, pts = fitRoute([{ x: 0, z: 0 }, { x: 10000, z: 0 }, { x: 10000, z: -5000 }], box, 10);
  for (const [x, y] of pts) assert.ok(x >= 110 - 1e-9 && x <= 210 + 1e-9 && y >= 60 - 1e-9 && y <= 160 + 1e-9, 'inside the padding');
  near(pts[1][0] - pts[0][0], 100, 1e-9, 'longest side fills the box'); near(pts[1][1] - pts[2][1], 50, 1e-9, 'north is up, shape kept');
  const tiny = fitRoute([{ x: 0, z: 0 }, { x: 20, z: 0 }], box, 10);
  assert.ok(tiny[1][0] - tiny[0][0] < 2, 'a 20 m hop is drawn at the 2 km minimum scale');
  assert.deepEqual(fitRoute([], box), []);
});

test('the layout keeps the card inside the photo on wide and narrow frames', () => {
  for (const [w, h] of [[1280, 720], [3060, 1280], [576, 720], [720, 720], [390, 844]]) {
    const L = cardLayout(w, h), r = L.routeBox;
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h, `${w}×${h} route box inside`);
    assert.ok(L.band <= h && L.band > 0, `${w}×${h} band`);
    assert.equal(L.wide, w / h >= 1.3);
    assert.ok(L.text.width > 0, `${w}×${h} text has room`);
  }
});

test('drawing a card touches the canvas for each style except none', () => {
  const calls = [];
  const ctx = new Proxy({ measureText: t => ({ width: t.length * 7 }), createLinearGradient: () => ({ addColorStop() {} }) }, {
    get: (o, k) => k in o ? o[k] : (...a) => calls.push(k), set: (o, k, v) => { o[k] = v; return true; } });
  const info = { aircraft: 'Vela J8', type: 'Twin turbofan', place: 'Near Lake Azure · Alpine Valley', date: new Date(2026, 11, 9), weather: 'Clear skies · 14:32',
    altitude: 620, speed: 100, heading: 0, units: 'aviation', route: [{ x: 0, z: 0 }, { x: 0, z: -3000 }], here: { x: 0, z: -3000 } };
  drawShareCard(ctx, 1280, 720, info, 'none'); assert.equal(calls.length, 0);
  drawShareCard(ctx, 1280, 720, info, 'postcard'); const postcard = calls.length; assert.ok(postcard > 20 && calls.includes('fillText') && calls.includes('stroke'));
  drawShareCard(ctx, 1280, 720, info, 'stamp'); assert.ok(calls.length > postcard);
  drawShareCard(ctx, 1280, 720, null, 'postcard');
  assert.deepEqual(CARD_STYLES.map(s => s.id), ['none', 'postcard', 'stamp']);
});
