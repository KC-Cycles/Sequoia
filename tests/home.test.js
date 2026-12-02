// Training at home: which sessions the coach may pick, and targets limited to the weights on hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { forPlace, byPlace, parseKit, homeTarget, nextTarget, recommend, adviseSet, liftTable, localDate } from '../js/engine.js';

const H = 3600e3;
const NOW = new Date(2026, 10, 25, 18, 0, 0).getTime();
const KIT = [3, 5, 12, 25];

const EX = {
  squat: { name: 'Back squat', unit: 'lb', muscles: ['quads', 'glutes'], step: 5 },
  rdl: { name: 'Romanian deadlift', unit: 'lb each', muscles: ['hams', 'glutes'], step: 5 },
  row: { name: 'Row', unit: 'lb', muscles: ['back', 'arms'], step: 5 },
  press: { name: 'Press', unit: 'lb', muscles: ['shoulders', 'arms'], step: 2.5 },
  floorpress: { name: 'Floor press', unit: 'lb each', muscles: ['chest', 'arms'], step: 5 },
  bandrow: { name: 'Band row', unit: '', muscles: ['back'], step: 0 },
  deadbug: { name: 'Dead bug', unit: '', muscles: ['core'], step: 0 }
};
const rdlHome = { ex: 'rdl', sets: 3, reps: 8, top: 12, start: 20 };
const GYM = [
  { id: 'legs', group: 'squat', lean: 'lower', strength: true, title: 'Legs', blocks: [{ items: [{ ex: 'squat', sets: 3, reps: 8, start: 65 }, { ex: 'rdl', sets: 3, reps: 10, start: 20 }] }] },
  { id: 'legs2', group: 'hinge', lean: 'lower', strength: true, title: 'Hinge', blocks: [{ items: [{ ex: 'rdl', sets: 3, reps: 10, start: 20 }] }] },
  { id: 'pull', group: 'pull', lean: 'upper', strength: true, title: 'Pull', blocks: [{ items: [{ ex: 'row', sets: 3, reps: 10, start: 20 }, { ex: 'press', sets: 3, reps: 8, start: 10 }] }] },
  { id: 'reset', group: 'short', lean: 'whole', strength: false, recovery: true, title: 'Reset', blocks: [{ items: [{ ex: 'deadbug', sets: 2, reps: 8 }] }] }
];
const HOME = [
  { id: 'home-squat', group: 'home', kind: 'squat', place: 'home', lean: 'lower', strength: true, title: 'Home squat', blocks: [{ items: [{ ex: 'squat', sets: 3, reps: 8, top: 12, start: 12.5 }] }] },
  { id: 'home-hinge', group: 'home', kind: 'hinge', place: 'home', lean: 'lower', strength: true, title: 'Home hinge', blocks: [{ items: [rdlHome] }] },
  { id: 'home-push', group: 'home', kind: 'push', place: 'home', lean: 'upper', strength: true, title: 'Home push', blocks: [{ items: [{ ex: 'floorpress', sets: 3, reps: 8, top: 15, start: 12.5 }, { ex: 'bandrow', sets: 3, reps: 15 }] }] }
];
const ANY = { id: 'mob', group: 'mobility', place: 'any', lean: 'whole', strength: false, cardio: true, title: 'Mobility', blocks: [{ items: [] }] };
const ALL = GYM.concat(HOME, [ANY]);

function item(ex, w, r, n = 3, opt = {}) {
  const sets = [];
  for (let i = 0; i < n; i++) sets.push({ w, r, done: true });
  return { ex, name: EX[ex].name, unit: EX[ex].unit, reps: opt.reps ?? r, feel: opt.feel || '', sets };
}
function sess(sessionId, hoursAgo, items) {
  const at = NOW - hoursAgo * H;
  return { id: 's' + at, sessionId, group: 'x', title: sessionId, date: localDate(at), at, durationSec: 3000, setsDone: 9, setsTotal: 9, items };
}
const target = (hist, it = rdlHome, kit = KIT) => homeTarget(hist, EX[it.ex], it, kit, ALL);

/* ---------- places ---------- */
test('at the gym the coach chooses from everything except the home sessions', () => {
  assert.deepEqual(forPlace(ALL, 'gym').map(s => s.id), GYM.map(s => s.id).concat(['mob']));
  assert.deepEqual(forPlace(GYM, 'gym'), GYM);
  assert.deepEqual(forPlace(ALL, undefined).map(s => s.id), forPlace(ALL, 'gym').map(s => s.id));
});

test('at home the coach chooses from the home sessions and the ones that work anywhere', () => {
  assert.deepEqual(forPlace(ALL, 'home').map(s => s.id), ['home-squat', 'home-hinge', 'home-push', 'mob']);
});

test('byPlace splits the log by where each session was done', () => {
  const hist = [sess('home-hinge', 30, [item('rdl', 12, 8)]), sess('legs2', 80, [item('rdl', 20, 10)]), sess('gone', 90, [item('rdl', 40, 10)])];
  const split = byPlace(hist, ALL);
  assert.deepEqual(split.home.map(s => s.sessionId), ['home-hinge']);
  assert.deepEqual(split.gym.map(s => s.sessionId), ['legs2', 'gone']);
  assert.deepEqual(byPlace(null, ALL), { gym: [], home: [] });
});

/* ---------- the weights she owns ---------- */
test('parseKit reads a loosely typed list of weights', () => {
  assert.deepEqual(parseKit('25, 12, 5, 3'), [3, 5, 12, 25]);
  assert.deepEqual(parseKit('25lb, 12 ,, five; 3'), [3, 12, 25]);
  assert.deepEqual(parseKit('12 12 12.5'), [12, 12.5]);
  assert.deepEqual(parseKit('25/12/5/3'), [3, 5, 12, 25]);
  assert.deepEqual(parseKit('25-12-5-3'), [3, 5, 12, 25]);
  assert.deepEqual(parseKit('25 - 12 - 5'), [5, 12, 25]);
  assert.deepEqual(parseKit('3 and 5 & 12'), [3, 5, 12]);
});

test('parseKit returns nothing for empty or impossible input', () => {
  assert.deepEqual(parseKit(''), []);
  assert.deepEqual(parseKit(null), []);
  assert.deepEqual(parseKit('0, -5, 300'), []);
  assert.equal(parseKit(Array.from({ length: 30 }, (_, i) => i + 1).join(',')).length, 12);
});

/* ---------- home targets ---------- */
test('a home lift never done starts at the owned weight nearest the generic guess', () => {
  const t = target([]);
  assert.equal(t.weight, 25);
  assert.equal(t.reps, 8);
  assert.ok(t.why.length > 10);
});

test('a gym weight carries over to the nearest owned weight: heavier starts low, lighter starts high', () => {
  assert.deepEqual([target([sess('legs2', 50, [item('rdl', 20, 10)])]).weight, target([sess('legs2', 50, [item('rdl', 20, 10)])]).reps], [25, 8]);
  assert.deepEqual([target([sess('legs2', 50, [item('rdl', 15, 10)])]).weight, target([sess('legs2', 50, [item('rdl', 15, 10)])]).reps], [12, 12]);
});

test('at home, finishing every rep earns one more rep next time', () => {
  const t = target([sess('home-hinge', 50, [item('rdl', 12, 8)])]);
  assert.equal(t.weight, 12);
  assert.equal(t.reps, 9);
  assert.match(t.why, /one more rep/i);
});

test('a big jump in weight waits for the top of the range twice running', () => {
  const once = target([sess('home-hinge', 50, [item('rdl', 12, 12)]), sess('home-hinge', 120, [item('rdl', 12, 11)])]);
  assert.deepEqual([once.weight, once.reps], [12, 12]);
  assert.match(once.why, /25 lb/);
  const twice = target([sess('home-hinge', 50, [item('rdl', 12, 12)]), sess('home-hinge', 120, [item('rdl', 12, 12)])]);
  assert.deepEqual([twice.weight, twice.reps], [12, 12]);
  assert.match(twice.why, /four counts/);
  assert.match(twice.why, /too easy/);
  const easy = target([sess('home-hinge', 50, [item('rdl', 12, 12, 3, { feel: 'easy' })]), sess('home-hinge', 120, [item('rdl', 12, 12)])]);
  assert.deepEqual([easy.weight, easy.reps], [25, 8]);
  const easyOnce = target([sess('home-hinge', 50, [item('rdl', 12, 12, 3, { feel: 'easy' })]), sess('home-hinge', 120, [item('rdl', 12, 11)])]);
  assert.deepEqual([easyOnce.weight, easyOnce.reps], [12, 12]);
});

test('a lift with a cap never goes above it, however many weights she owns', () => {
  const light = { ex: 'press', sets: 3, reps: 6, top: 8, start: 2.5, cap: 5 };
  const at = (w, r, feel) => sess('home-push', 50, [item('press', w, r, 3, { feel })]);
  const t = (hist) => homeTarget(hist, EX.press, light, KIT, ALL);
  assert.deepEqual([t([]).weight, t([]).reps], [3, 6]);
  let x = t([at(5, 8, 'easy'), { ...at(5, 8, 'easy'), at: NOW - 120 * H, id: 'older' }]);
  assert.deepEqual([x.weight, x.reps], [5, 8]);
  assert.match(x.why, /four counts/);
  x = t([sess('pull', 50, [item('press', 15, 8)])]);
  assert.equal(x.weight, 5);
  x = t([at(12, 8)]);
  assert.equal(x.weight, 5);
  assert.equal(homeTarget([], EX.press, { ...light, cap: 1 }, KIT, ALL).weight, 3);
});

test('a weight within a tenth of one she owns is treated as that weight', () => {
  const t = target([sess('home-hinge', 50, [item('rdl', 12.5, 8)])]);
  assert.deepEqual([t.weight, t.reps], [12, 9]);
  assert.match(t.why, /one more rep/i);
});

test('a small jump in weight happens as soon as the top of the range is reached', () => {
  const t = target([sess('home-hinge', 50, [item('rdl', 10, 12)])], rdlHome, [10, 12]);
  assert.deepEqual([t.weight, t.reps], [12, 8]);
});

test('on the heaviest weight at the top of the range, the advice is a slower lowering', () => {
  const t = target([sess('home-hinge', 50, [item('rdl', 25, 12)])]);
  assert.deepEqual([t.weight, t.reps], [25, 12]);
  assert.match(t.why, /four counts/);
});

test('one hard session repeats the target; two in a row ease it', () => {
  const hard = (w, r, h) => sess('home-hinge', h, [item('rdl', w, r, 3, { feel: 'hard' })]);
  let t = target([hard(12, 10, 50)]);
  assert.deepEqual([t.weight, t.reps], [12, 10]);
  t = target([hard(12, 10, 50), hard(12, 10, 120)]);
  assert.deepEqual([t.weight, t.reps], [12, 8]);
  t = target([hard(25, 8, 50), hard(25, 8, 120)]);
  assert.deepEqual([t.weight, t.reps], [12, 12]);
  t = target([hard(3, 8, 50), hard(3, 8, 120)]);
  assert.deepEqual([t.weight, t.reps], [3, 8]);
});

test('a set that fell short, or was left unchecked, repeats the target', () => {
  const short = item('rdl', 12, 9, 3, { reps: 10 });
  let t = target([sess('home-hinge', 50, [short])]);
  assert.deepEqual([t.weight, t.reps], [12, 10]);
  const unchecked = item('rdl', 12, 10);
  unchecked.sets[2].done = false;
  t = target([sess('home-hinge', 50, [unchecked])]);
  assert.deepEqual([t.weight, t.reps], [12, 10]);
});

test('a weight typed at home that she does not own moves to the nearest one she does', () => {
  const t = target([sess('home-hinge', 50, [item('rdl', 20, 8)])]);
  assert.deepEqual([t.weight, t.reps], [25, 8]);
  const lighter = target([sess('home-hinge', 50, [item('rdl', 15, 8)])]);
  assert.deepEqual([lighter.weight, lighter.reps], [12, 12]);
});

test('a logged target outside the range is pulled back inside it', () => {
  const t = target([sess('home-hinge', 50, [item('rdl', 12, 30)])]);
  assert.ok(t.reps >= 8 && t.reps <= 12, String(t.reps));
});

test('with no weights saved, a home target is the ordinary one', () => {
  const hist = [sess('home-hinge', 50, [item('rdl', 20, 8)])];
  const t = target(hist, rdlHome, []);
  assert.equal(t.weight, nextTarget(hist, EX.rdl, rdlHome).weight);
  assert.equal(t.reps, 8);
});

test('an unweighted home exercise has no weight target and keeps its reps', () => {
  const t = target([], { ex: 'bandrow', sets: 3, reps: 15 });
  assert.equal(t.weight, null);
  assert.equal(t.reps, 15);
});

test('a night at home never changes a gym target', () => {
  const gym = sess('legs2', 100, [item('rdl', 20, 10)]);
  const home = sess('home-hinge', 30, [item('rdl', 12, 12)]);
  const gymItem = GYM[1].blocks[0].items[0];
  const before = nextTarget(byPlace([gym], ALL).gym, EX.rdl, gymItem);
  const after = nextTarget(byPlace([home, gym], ALL).gym, EX.rdl, gymItem);
  assert.deepEqual(after, before);
  assert.equal(after.weight, 25);
});

/* ---------- one rotation across both places ---------- */
const legsDay = (id, h) => sess(id, h, [item('squat', 50, 8, 2), item('rdl', 20, 10, 2)]);

test('after a hinge day at the gym, the next leg day at home is the squat one', () => {
  const r = recommend(forPlace(ALL, 'home'), EX, [legsDay('legs2', 72), sess('pull', 20, [item('row', 20, 10, 6), item('press', 10, 8, 6)])], NOW, [], ALL);
  assert.equal(r.sessionId, 'home-squat');
});

test('after a squat day at the gym, the next leg day at home is the hinge one', () => {
  const r = recommend(forPlace(ALL, 'home'), EX, [legsDay('legs', 72), sess('pull', 20, [item('row', 20, 10, 6), item('press', 10, 8, 6)])], NOW, [], ALL);
  assert.equal(r.sessionId, 'home-hinge');
});

test('at home the kind of day trained least recently wins, even over the session done longest ago', () => {
  const hist = [legsDay('home-squat', 300), legsDay('home-hinge', 200), legsDay('legs', 72), sess('pull', 20, [item('row', 20, 10, 6), item('press', 10, 8, 6)])];
  const r = recommend(forPlace(ALL, 'home'), EX, hist, NOW, [], ALL);
  assert.equal(r.sessionId, 'home-hinge');
});

test('after a squat day at home, the gym picks the hinge session among those not done yet', () => {
  const r = recommend(forPlace(ALL, 'gym'), EX, [legsDay('home-squat', 72), sess('pull', 20, [item('row', 20, 10, 6), item('press', 10, 8, 6)])], NOW, [], ALL);
  assert.equal(r.sessionId, 'legs2');
});

test('with no home session in the log, the gym pick is the same with or without the home library', () => {
  for (const hist of [[], [legsDay('legs', 20)], [legsDay('legs', 72), sess('pull', 20, [item('row', 20, 10, 6), item('press', 10, 8, 6)])]]) {
    assert.deepEqual(recommend(forPlace(ALL, 'gym'), EX, hist, NOW, [], ALL), recommend(GYM.concat([ANY]), EX, hist, NOW));
  }
});

test('at home, a light day offers a session that works anywhere, never a gym one', () => {
  const heavy = sess('legs', 20, [item('squat', 85, 8, 5), item('rdl', 30, 10, 5), item('row', 25, 10, 5), item('press', 15, 8, 5)]);
  const r = recommend(forPlace(ALL, 'home'), EX, [heavy], NOW, [], ALL);
  assert.equal(r.light, true);
  assert.equal(r.sessionId, 'mob');
});

test('at home with nothing logged, the first session is a home leg day', () => {
  const r = recommend(forPlace(ALL, 'home'), EX, [], NOW, [], ALL);
  assert.equal(r.sessionId, 'home-squat');
});

/* ---------- advice and the lift table ---------- */
test('at home, an easy set earns more reps, never a weight she may not own', () => {
  const adv = adviseSet('easy', 12, 5, true);
  assert.equal(adv.next, null);
  assert.match(adv.text, /two reps/);
  assert.equal(adviseSet('easy', 12, 5).next, 17);
  assert.equal(adviseSet('hard', 12, 5, true).next, null);
});

test('the lift table shows a home-only lift with its home target', () => {
  const hist = [sess('home-push', 50, [item('floorpress', 12, 8)])];
  const row = liftTable(hist, EX, ALL, KIT).find(r => r.ex === 'floorpress');
  assert.equal(row.last, 12);
  assert.equal(row.next, 12);
});

test('the lift table keeps the gym target for a lift done in both places', () => {
  const hist = [sess('home-hinge', 30, [item('rdl', 12, 12)]), sess('legs2', 100, [item('rdl', 20, 10)])];
  const row = liftTable(hist, EX, ALL, KIT).find(r => r.ex === 'rdl');
  assert.equal(row.next, 25);
  assert.equal(row.best, 20);
  assert.equal(row.last, 12);
});

test('a carry or a hold on the heaviest weight is not told to slow its lowering', () => {
  const carry = { ex: 'row', sets: 2, reps: 20, top: 30, per: 'steps / side', start: 25 };
  const done = item('row', 25, 30, 2);
  const t = homeTarget([sess('home-hinge', 50, [done])], EX.row, carry, KIT, ALL);
  assert.deepEqual([t.weight, t.reps], [25, 30]);
  assert.ok(!/lowering|counts/.test(t.why), t.why);
  assert.match(t.why, /heaviest/);
});
