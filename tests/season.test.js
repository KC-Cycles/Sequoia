import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonPlan, seasonNow, doseText, GUIDE, PHASE_ORDER } from '../js/season.js';
import { seasonTrail } from '../js/art.js';

const CFG = { race: { name: 'Test 70.3', kind: 'Half Ironman', date: '2027-08-15' }, start: '2027-01-03' };   // 32 weeks

test('a plan needs a race with a real date', () => {
  assert.equal(seasonPlan(null), null);
  assert.equal(seasonPlan({}), null);
  assert.equal(seasonPlan({ race: { date: 'August' } }), null);
  assert.equal(seasonPlan({ race: { date: '2027-02-31' } }), null);
});

test('phases are counted back from race day: two weeks of taper, four of peak, ten of build, base before', () => {
  const p = seasonPlan(CFG);
  assert.deepEqual(p.phases.map(x => [x.key, x.weeks]), [['base', 16], ['build', 10], ['peak', 4], ['taper', 2]]);
  assert.equal(p.phases[0].from, '2027-01-03');
  assert.equal(p.phases[3].from, '2027-08-01');
  assert.equal(p.phases[3].to, '2027-08-15');
});

test('phases meet end to end and cover the whole season', () => {
  for (const start of ['2027-01-03', '2027-03-28', '2027-06-06', '2027-07-25', '2027-08-08']) {
    const p = seasonPlan({ ...CFG, start });
    assert.equal(p.phases[0].from, start, start);
    assert.equal(p.phases[p.phases.length - 1].to, '2027-08-15', start);
    p.phases.forEach((x, i) => { if (i) assert.equal(x.from, p.phases[i - 1].to, start); assert.ok(x.days > 0, start + ' ' + x.key); });
    assert.equal(p.phases.reduce((n, x) => n + x.days, 0), p.days, start);
    const keys = p.phases.map(x => PHASE_ORDER.indexOf(x.key));
    assert.deepEqual(keys, [...keys].sort((a, b) => a - b), start);
  }
});

test('a missing or late start falls back to twenty-four weeks before the race', () => {
  assert.equal(seasonPlan({ race: CFG.race }).start, '2027-02-28');
  assert.equal(seasonPlan({ race: CFG.race, start: '2027-09-01' }).start, '2027-02-28');
});

test('phases written into the plan are used as given, and bad ones are ignored', () => {
  const own = seasonPlan({ ...CFG, phases: [{ key: 'base', from: '2027-01-03' }, { key: 'build', from: '2027-05-02' }, { key: 'taper', from: '2027-08-01' }] });
  assert.deepEqual(own.phases.map(x => x.key), ['base', 'build', 'taper']);
  assert.equal(own.phases[1].to, '2027-08-01');
  const bad = seasonPlan({ ...CFG, phases: [{ key: 'base', from: '2027-01-03' }, { key: 'nap', from: '2027-05-02' }] });
  assert.equal(bad.phases.length, 4);
  const unordered = seasonPlan({ ...CFG, phases: [{ key: 'build', from: '2027-05-02' }, { key: 'base', from: '2027-01-03' }] });
  assert.equal(unordered.phases.length, 4);
});

test('before the season starts, today is off-season and the countdowns run', () => {
  const n = seasonNow(seasonPlan(CFG), '2026-12-08');
  assert.equal(n.phase, 'before');
  assert.equal(n.daysToStart, 26);
  assert.equal(n.weeksToStart, 4);
  assert.equal(n.daysToRace, 250);
  assert.equal(n.weeksToRace, 36);
  assert.equal(n.pos, 0);
});

test('inside the season, the phase and the week within it are named', () => {
  const p = seasonPlan(CFG);
  assert.deepEqual((({ phase, phaseWeek, phaseWeeks }) => ({ phase, phaseWeek, phaseWeeks }))(seasonNow(p, '2027-01-03')), { phase: 'base', phaseWeek: 1, phaseWeeks: 16 });
  assert.equal(seasonNow(p, '2027-01-10').phaseWeek, 2);
  assert.equal(seasonNow(p, '2027-04-25').phase, 'build');
  assert.equal(seasonNow(p, '2027-07-31').phase, 'peak');
  assert.equal(seasonNow(p, '2027-08-01').phase, 'taper');
  assert.equal(seasonNow(p, '2027-08-14').phaseWeek, 2);
  const mid = seasonNow(p, '2027-04-25');
  assert.ok(mid.pos > 0.49 && mid.pos < 0.51);
});

test('race day and the days after are their own states', () => {
  const p = seasonPlan(CFG);
  assert.equal(seasonNow(p, '2027-08-15').phase, 'race');
  assert.equal(seasonNow(p, '2027-08-15').daysToRace, 0);
  assert.equal(seasonNow(p, '2027-08-20').phase, 'after');
  assert.equal(seasonNow(p, '2027-08-20').pos, 1);
});

test('every state has lifting guidance, and the dose reads as plain words', () => {
  for (const k of ['before', ...PHASE_ORDER, 'race', 'after']) {
    assert.ok(GUIDE[k].name && GUIDE[k].about && GUIDE[k].lift && GUIDE[k].points.length, k);
  }
  assert.equal(doseText([2, 3]), '2 to 3 sessions a week');
  assert.equal(doseText([2, 2]), '2 sessions a week');
  assert.equal(doseText([1, 1]), '1 session a week');
  assert.equal(doseText([0, 1]), 'Up to 1 session a week');
  assert.equal(doseText([0, 0]), 'No lifting');
});

test('lifting eases off as the race gets closer', () => {
  const top = ['before', ...PHASE_ORDER].map(k => GUIDE[k].dose[1]);
  assert.deepEqual(top, [...top].sort((a, b) => b - a));
});

test('the trail drawing has one band per phase, a flag, and a marker only once the season has begun', () => {
  const p = seasonPlan(CFG);
  const before = seasonTrail(p.phases, null);
  assert.equal((before.match(/class="band /g) || []).length, 4);
  assert.ok(before.includes('class="flag"'));
  assert.ok(!before.includes('class="here"'));
  assert.ok(before.includes('class="here start"'));
  const mid = seasonTrail(p.phases, 0.5);
  assert.ok(mid.includes('class="here"'));
  const x = Number(/class="here" cx="([\d.]+)"/.exec(mid)[1]);
  assert.ok(x > 160 && x < 180, 'halfway along the trail, got ' + x);
  assert.equal(seasonTrail(p.phases, 0.5), mid, 'the same input draws the same picture');
});
