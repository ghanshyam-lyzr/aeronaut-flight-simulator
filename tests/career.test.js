import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET } from '../src/fleet.js';
import { AIRPORTS } from '../src/airports.js';
import { MISSIONS, missionById } from '../src/mission-catalog.js';
import { recordMission } from '../src/mission-progress.js';
import { RANKS, RATINGS, PRICES, STARTER_FLEET, payFor, maxPay, rankFor, ratingsFor, normalizeCareer, loadCareer, saveCareer, settleMission, buyAircraft, hangar, careerView, renamePilot, formatMoney, CAREER_KEY, setHome, HOME_BONUS, jobsBoard, ownedAircraftFor, newRatings } from '../src/career.js';
import { careerScreenMarkup, careerLine, briefPayMarkup, resultPayView, jobsBoardMarkup, cardPayText, missionPayLine, promotionMarkup } from '../src/career-screens.js';

const done = (ids, stars = 3, score = 1500) => Object.fromEntries(ids.map(id => [id, { score, stars, completions: 1, time: 100, date: '2026-12-09T10:00:00Z' }]));

test('every aircraft has a price, the starter fleet is free, and pay follows kind, difficulty and score', () => {
  for (const id of Object.keys(FLEET)) assert.ok(Number.isSafeInteger(PRICES[id]) && PRICES[id] >= 0, `${id} is priced`);
  for (const id of STARTER_FLEET) assert.equal(PRICES[id], 0);
  const cargo = missionById('cargo-plateau-freight');
  assert.equal(payFor(cargo, { score: 1500 }), 13500);
  assert.equal(payFor(cargo, { score: 750 }), 6800);
  assert.equal(payFor(cargo, { score: 0 }), payFor(cargo, { score: 450 }), 'finishing always pays 30%');
  assert.equal(maxPay(missionById('tour-lake-azure-loop')), 5000);
  for (const m of MISSIONS) assert.ok(maxPay(m) % 100 === 0 && maxPay(m) > 0);
  assert.equal(formatMoney(12345), '₣ 12,345');
});

test('rank climbs with career points and ratings are earned by what was flown', () => {
  assert.equal(rankFor(0).rank.id, 'student');
  assert.equal(rankFor(2999).next.id, 'private');
  const r = rankFor(9000); assert.equal(r.rank.id, 'commercial'); assert.equal(r.toNext, 9000); assert.equal(r.progress, 0);
  assert.equal(rankFor(1e6).next, null);
  assert.ok(RANKS.every((x, i) => !i || x.points > RANKS[i - 1].points));
  assert.equal(ratingsFor({}).filter(x => x.earned).length, 0);
  const p = done(['landing-pic-blanc', 'rescue-mont-argent', 'race-azure-sprint', 'cargo-plateau-freight', 'cargo-down-the-rampe', 'cargo-coast-express']);
  const earned = Object.fromEntries(ratingsFor(p).map(x => [x.id, x.earned]));
  assert.ok(earned.mountain && earned.helicopter && earned.racing && earned.cargo && !earned.aerobatic && !earned.instrument && !earned['tour-guide'] && !earned.ace);
  assert.equal(ratingsFor(done(['landing-pic-blanc'], 1, 900)).find(x => x.id === 'mountain').earned, false, 'the mountain rating needs two stars');
  assert.equal(RATINGS.length, 9);
});

test('a career settles missions: pay in owned aircraft, familiarisation otherwise, fields visited, a ledger', () => {
  const c0 = normalizeCareer(null);
  assert.deepEqual(c0.owned, [...STARTER_FLEET]); assert.equal(c0.balance, 0); assert.equal(c0.name, 'Pilot');
  const cargo = missionById('cargo-plateau-freight'), result = { score: 1400, stars: 3, time: 500 };
  const fam = settleMission(c0, cargo, result, 'cargo', '2026-12-09T10:00:00Z');
  assert.ok(fam.familiarisation && fam.pay === 0 && fam.career.balance === 0);
  assert.deepEqual(fam.visited, ['alpine-field', 'orvane-regional']);
  assert.equal(fam.career.ledger[0].familiarisation, true);
  const paid = settleMission(fam.career, missionById('landing-pic-blanc'), { score: 1200, stars: 2 }, 'trainer', '2026-12-09T11:00:00Z');
  assert.ok(!paid.familiarisation && paid.pay > 0 && paid.career.balance === paid.pay && paid.career.earned === paid.pay);
  assert.deepEqual(paid.visited, ['pic-blanc']);
  assert.equal(paid.career.ledger.length, 2); assert.equal(paid.career.ledger[0].mission, 'landing-pic-blanc');
  assert.equal(settleMission(c0, cargo, null, 'trainer').pay, 0);
  assert.equal(settleMission(c0, cargo, { score: 9999 }, 'trainer').pay, 0, 'an impossible score settles nothing');
});

test('buying an aircraft needs the money once, and the hangar lists owned first then cheapest', () => {
  const rich = { ...normalizeCareer(null), balance: 20000 };
  const refused = buyAircraft(rich, 'jet'); assert.equal(refused.ok, false); assert.match(refused.reason, /short/);
  const bought = buyAircraft(rich, 'bush'); assert.ok(bought.ok && bought.career.owned.includes('bush') && bought.career.balance === 7000 && bought.career.spent === 13000);
  assert.equal(buyAircraft(bought.career, 'bush').reason, 'Already in your hangar');
  assert.equal(buyAircraft(rich, 'nope').ok, false);
  const h = hangar(bought.career);
  assert.equal(h.length, Object.keys(FLEET).length);
  assert.ok(h.slice(0, 4).every(a => a.owned) && !h[4].owned && h[4].price <= h[5].price);
  assert.equal(h.find(a => a.id === 'motorglider').affordable, true); assert.equal(h.find(a => a.id === 'jet').affordable, false);
});

test('the career survives storage and malformed data, and the view sums it up', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const c = renamePilot({ ...normalizeCareer(null), balance: 5000, owned: ['trainer', 'bush', 'bogus'], visited: ['alpine-field', 'nowhere'], ledger: [{ mission: 'nope', pay: 1 }, { mission: 'race-azure-sprint', pay: 6000, aircraft: 'racer', date: 'x' }] }, '  Ada Lovelace  ');
  assert.equal(c.name, 'Ada Lovelace'); assert.equal(renamePilot(c, '   ').name, 'Ada Lovelace');
  assert.ok(saveCareer(c, storage));
  const back = loadCareer(storage);
  assert.deepEqual(back.owned, ['trainer', 'ultralight', 'gyro', 'bush']); assert.deepEqual(back.visited, ['alpine-field']);
  assert.equal(back.ledger.length, 1); assert.equal(back.ledger[0].date, null);
  assert.equal(CAREER_KEY, 'aeronaut-career');
  assert.equal(loadCareer({ getItem: () => '{broken' }).name, 'Pilot');
  const progress = done(['race-azure-sprint', 'tour-lake-azure-loop'], 3, 1500);
  const v = careerView(back, progress);
  assert.equal(v.points, 3000); assert.equal(v.rank.id, 'private'); assert.equal(v.next.id, 'commercial'); assert.equal(v.owned, 4); assert.equal(v.visited, 1);
  assert.equal(v.airports, AIRPORTS.length); assert.equal(v.ratingsEarned, 1, 'the racing licence');
  assert.match(careerLine(back, progress), /Private pilot · 3,000 points · ₣ 5,000/);
});

test('the screens: the profile names rank, ratings, hangar and fields; the brief and result say what a run pays', () => {
  const c = { ...normalizeCareer(null), balance: 15000 };
  const html = careerScreenMarkup(c, done(['race-azure-sprint']), { typeId: 'trainer' });
  assert.ok(html.includes('id="career-name"') && html.includes('Student pilot') && html.includes('Racing licence') && html.includes('data-buy="bush"') && html.includes('QAAF'));
  assert.ok(html.includes('data-buy="jet"') && html.includes('disabled'), 'unaffordable aircraft are listed, disabled');
  assert.ok(html.includes('No pay yet'));
  const cargo = missionById('cargo-plateau-freight');
  assert.match(briefPayMarkup(c, cargo, 'trainer'), /Pays up to <strong>₣ 13,500<\/strong> in the Mira T2/);
  assert.match(briefPayMarkup(c, cargo, 'cargo'), /Familiarisation flight/);
  const st = settleMission(c, cargo, { score: 1500, stars: 3 }, 'trainer');
  assert.deepEqual(resultPayView(st, cargo, 'trainer').metric, ['Pay', '+ ₣ 13,500', '']);
  assert.match(resultPayView(settleMission(c, cargo, { score: 1500, stars: 3 }, 'cargo'), cargo, 'cargo').text, /no pay/);
  assert.equal(resultPayView(null, cargo, 'cargo'), null);
  // The whole catalog, flown perfectly, reaches the top rank and pays for most of the fleet.
  let career = normalizeCareer(null), progress = {};
  for (const m of MISSIONS) { progress = recordMission(progress, m.id, { score: 1500, stars: 3, time: m.par }).progress; career = settleMission(career, m, { score: 1500, stars: 3 }, 'trainer').career; }
  const top = careerView(career, progress);
  assert.equal(top.rank.id, 'chief'); assert.ok(top.balance >= PRICES.jet + PRICES.cargo + PRICES.helicopter, `${top.balance} earned`);
});

test('a home base pays ten percent more on missions that start there, and is kept with the career', () => {
  const cargo = missionById('cargo-plateau-freight');
  assert.equal(HOME_BONUS, 0.1);
  assert.equal(payFor(cargo, { score: 1500 }, 'alpine-field'), 14900); assert.equal(payFor(cargo, { score: 1500 }, 'orvane-regional'), 13500);
  assert.equal(maxPay(cargo, 'alpine-field'), 14900);
  const c = setHome(normalizeCareer(null), 'alpine-field');
  assert.equal(c.home, 'alpine-field'); assert.equal(setHome(c, 'nowhere').home, null); assert.equal(normalizeCareer({ home: 'bogus' }).home, null);
  const st = settleMission(c, cargo, { score: 1500, stars: 3 }, 'trainer');
  assert.ok(st.homeBonus && st.pay === 14900);
  assert.equal(settleMission(c, missionById('cargo-down-the-rampe'), { score: 1500, stars: 3 }, 'trainer').homeBonus, false);
  assert.equal(careerView(c, {}).homeName, 'Alpine Field');
  assert.match(briefPayMarkup(c, cargo, 'trainer'), /Home base: \+10% included/);
  assert.match(missionPayLine(c, cargo, 'trainer'), /Pays up to ₣ 14,900 by score · home base \+10%/);
  assert.match(missionPayLine(c, cargo, 'cargo'), /Familiarisation flight · unpaid · own the Montis C90/);
  assert.ok(careerScreenMarkup(c, {}).includes('data-home="alpine-field"') && careerScreenMarkup(c, {}).includes('class="career-field home"'));
});

test('the jobs board lists the best pay the hangar can fly first, and the cards say what each mission pays', () => {
  const c = normalizeCareer(null);
  const jobs = jobsBoard(c, {}, { limit: 8 });
  assert.equal(jobs.length, 8); assert.ok(jobs.every(j => j.mission.kind !== 'lesson'));
  const flyable = jobs.filter(j => j.aircraft);
  assert.ok(flyable.length > 0 && flyable.every(j => ['trainer', 'ultralight', 'gyro'].includes(j.aircraft)), 'a starter aircraft flies the jobs listed first');
  for (let i = 1; i < flyable.length; i++) assert.ok(flyable[i - 1].pay >= flyable[i].pay, 'best pay first');
  assert.equal(ownedAircraftFor(c, missionById('rescue-mont-argent')), null, 'no helicopter owned');
  assert.equal(ownedAircraftFor({ ...c, owned: [...c.owned, 'helicopter'] }, missionById('rescue-mont-argent')), 'helicopter');
  assert.equal(ownedAircraftFor(c, missionById('cargo-plateau-freight')), 'trainer', 'the trainer suits Orvane');
  assert.equal(cardPayText(c, missionById('cargo-plateau-freight')), '₣ 13,500'); assert.equal(cardPayText(c, missionById('rescue-mont-argent')), 'unpaid');
  assert.equal(cardPayText(setHome(c, 'alpine-field'), missionById('cargo-plateau-freight')), '₣ 14,900 · home');
  const html = jobsBoardMarkup(c, {});
  assert.ok(html.includes('Jobs board') && html.includes('data-mission="') && html.includes('up to ₣') && html.includes('set a home base'));
  assert.ok(jobsBoardMarkup(setHome(c, 'alpine-field'), {}).includes('home base Alpine Field'));
});

test('promotions and new ratings are told apart and drawn on the result', () => {
  const before = {}, after = { 'race-azure-sprint': { score: 1500, stars: 3, completions: 1, time: 100, date: null } };
  const earned = newRatings(before, after);
  assert.deepEqual(earned.map(r => r.id), ['racing']);
  assert.deepEqual(newRatings(after, after), []);
  assert.equal(promotionMarkup(null, []), '');
  const html = promotionMarkup(RANKS[1], earned);
  assert.ok(html.includes('Promoted') && html.includes('Private pilot') && html.includes('New rating') && html.includes('Racing licence'));
});
