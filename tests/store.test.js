import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, KEY } from '../js/store.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { data, getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}
const session = (id = 's1') => ({ id, sessionId: 'legs-arms', group: 'squat', title: 'Legs', date: '2026-11-22', at: 1795300000000, durationSec: 3524, setsDone: 3, setsTotal: 3,
  items: [{ ex: 'squat', name: 'Back squat', unit: 'lb', reps: 8, feel: '', sets: [{ w: 70, r: 8, done: true }] }] });

test('a new store starts with an empty log and no active session', () => {
  const s = createStore(fakeStorage());
  assert.deepEqual(s.state.history, []);
  assert.equal(s.state.active, null);
});

test('save then reload keeps the log', () => {
  const st = fakeStorage();
  const a = createStore(st);
  a.state.history.push(session());
  a.save();
  const b = createStore(st);
  assert.equal(b.state.history.length, 1);
  assert.equal(b.state.history[0].items[0].sets[0].w, 70);
});

test('corrupt stored text gives an empty log instead of throwing', () => {
  const s = createStore(fakeStorage({ [KEY]: '{not json' }));
  assert.deepEqual(s.state.history, []);
});

test('a stored value of the wrong shape gives an empty log', () => {
  for (const bad of ['null', '42', '{"history":"oops"}', '[]']) {
    const s = createStore(fakeStorage({ [KEY]: bad }));
    assert.deepEqual(s.state.history, [], bad);
  }
});

test('sessions missing their items are dropped on load', () => {
  const s = createStore(fakeStorage({ [KEY]: JSON.stringify({ v: 1, history: [session(), { id: 'broken' }, null, 'x'], active: null }) }));
  assert.equal(s.state.history.length, 1);
});

test('storage that refuses to save does not throw', () => {
  const st = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  const s = createStore(st);
  assert.doesNotThrow(() => s.save());
});

test('backup then restore round-trips the log', () => {
  const a = createStore(fakeStorage());
  a.state.history.push(session('s1'), session('s2'));
  const text = a.backup();
  const b = createStore(fakeStorage());
  assert.equal(b.restore(text), 2);
  assert.equal(b.state.history.length, 2);
});

test('restore rejects text that is not a backup and leaves the log alone', () => {
  const s = createStore(fakeStorage());
  s.state.history.push(session());
  for (const bad of ['', 'hello', '{"history":5}', '{"app":"other","history":[]}']) {
    assert.throws(() => s.restore(bad), /not a backup/, bad);
  }
  assert.equal(s.state.history.length, 1);
});

test('addSeed adds starter sessions once only', () => {
  const st = fakeStorage();
  const s = createStore(st);
  assert.equal(s.addSeed([session('seed')]), true);
  assert.equal(s.addSeed([session('seed')]), false);
  assert.equal(createStore(st).state.history.length, 1);
});

test('the log is kept newest first whatever order it was stored or restored in', () => {
  const older = { ...session('old'), date: '2026-11-20', at: 1795100000000 };
  const newer = { ...session('new'), date: '2026-11-24', at: 1795500000000 };
  const s = createStore(fakeStorage({ [KEY]: JSON.stringify({ v: 1, history: [older, newer], active: null }) }));
  assert.deepEqual(s.state.history.map(x => x.id), ['new', 'old']);
  const t = createStore(fakeStorage());
  t.restore(JSON.stringify({ app: 'sequoia', v: 1, history: [older, newer] }));
  assert.deepEqual(t.state.history.map(x => x.id), ['new', 'old']);
});

// ---- deleting a session ----
const sess = (id, at) => ({ id, at, date: '2026-11-20', items: [] });
test('remove deletes one session and remembers that it was deleted, across a reload', () => {
  const st = fakeStorage();
  const s = createStore(st);
  s.restore(JSON.stringify({ app: 'sequoia', v: 1, history: [sess('a', 2), sess('b', 1)] }));
  assert.equal(s.remove('a'), true);
  assert.deepEqual(s.state.history.map(h => h.id), ['b']);
  assert.deepEqual(s.state.deleted, ['a']);
  assert.equal(s.remove('nope'), false);
  const again = createStore(st);
  assert.deepEqual(again.state.history.map(h => h.id), ['b']);
  assert.deepEqual(again.state.deleted, ['a']);
});
test('restoring a backup brings a deleted session back and forgets its deletion', () => {
  const s = createStore(fakeStorage());
  s.restore(JSON.stringify({ app: 'sequoia', v: 1, history: [sess('a', 2), sess('b', 1)] }));
  s.remove('a'); s.remove('b');
  s.restore(JSON.stringify({ app: 'sequoia', v: 1, history: [sess('a', 2)] }));
  assert.deepEqual(s.state.history.map(h => h.id), ['a']);
  assert.deepEqual(s.state.deleted, ['b']);
});
test('a backup never carries the list of deleted sessions', () => {
  const s = createStore(fakeStorage());
  s.restore(JSON.stringify({ app: 'sequoia', v: 1, history: [sess('a', 2)] }));
  s.remove('a');
  assert.deepEqual(Object.keys(JSON.parse(s.backup())).sort(), ['app', 'history', 'v']);
});

// ---- where she trains, and the weights she has there ----
test('a new store is set to the gym with no home weights', () => {
  const s = createStore(fakeStorage());
  assert.equal(s.state.place, 'gym');
  assert.deepEqual(s.state.kit, []);
});
test('a log saved by an earlier version opens with its history and session in progress intact', () => {
  const active = { sessionId: 'legs-arms', start: 5, end: 0, sets: { squat: [{ w: '65', r: '8', done: true }] }, checks: {}, feel: {}, why: {} };
  const s = createStore(fakeStorage({ [KEY]: JSON.stringify({ v: 1, history: [session()], active, seeded: true, deleted: ['x'] }) }));
  assert.equal(s.state.history.length, 1);
  assert.deepEqual(s.state.active, active);
  assert.equal(s.state.place, 'gym');
  assert.deepEqual(s.state.kit, []);
});
test('the place and the home weights are kept across a reload, cleaned up', () => {
  const st = fakeStorage();
  const s = createStore(st);
  s.setPlace('home');
  s.setKit([25, 3, 12, 12, -1, 'x', 0, 500]);
  const again = createStore(st);
  assert.equal(again.state.place, 'home');
  assert.deepEqual(again.state.kit, [3, 12, 25]);
});
test('an unknown place is treated as the gym', () => {
  const st = fakeStorage();
  const s = createStore(st);
  s.setPlace('moon');
  assert.equal(s.state.place, 'gym');
  assert.equal(createStore(fakeStorage({ [KEY]: JSON.stringify({ v: 1, history: [], place: 7, kit: 'heavy' }) })).state.place, 'gym');
  assert.deepEqual(createStore(fakeStorage({ [KEY]: JSON.stringify({ v: 1, history: [], place: 7, kit: 'heavy' }) })).state.kit, []);
});
test('a backup carries neither the place nor the home weights, and a restore leaves them alone', () => {
  const s = createStore(fakeStorage());
  s.setPlace('home'); s.setKit([5, 12]);
  s.state.history.push(session());
  const text = s.backup();
  assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ['app', 'history', 'v']);
  s.restore(text);
  assert.equal(s.state.place, 'home');
  assert.deepEqual(s.state.kit, [5, 12]);
});
