import test from 'node:test';
import assert from 'node:assert/strict';
import { SEG, frame, figureSVG } from '../js/figures.js';
import { FIGS } from '../js/data/figs.js';
import { SESSIONS } from '../js/data/sessions.js';
import { EXERCISES } from '../js/data/exercises.js';

const used = [...new Set(SESSIONS.flatMap(s => s.blocks.flatMap(b => b.items.filter(i => i.ex).map(i => i.ex))))];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const TS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

test('every exercise used in a session has a figure', () => {
  for (const id of used) assert.ok(FIGS[EXERCISES[id].fig || id], 'no figure for ' + id);
});

test('limbs keep their length through the whole movement', () => {
  for (const id of Object.keys(FIGS)) for (const t of TS) {
    const j = frame(FIGS[id], t);
    const check = (a, b, len, what) => { if (a && b) assert.ok(Math.abs(dist(a, b) - len) < 0.6, id + ' ' + what + ' at t=' + t + ': ' + dist(a, b).toFixed(2)); };
    check(j.hip, j.sh, SEG.torso, 'torso');
    check(j.sh, j.elF, SEG.uarm, 'front upper arm'); check(j.elF, j.haF, SEG.farm, 'front forearm');
    check(j.sh, j.elB, SEG.uarm, 'back upper arm'); check(j.elB, j.haB, SEG.farm, 'back forearm');
    check(j.hip, j.knF, SEG.thigh, 'front thigh'); check(j.knF, j.ftF, SEG.shin, 'front shin');
    check(j.hip, j.knB, SEG.thigh, 'back thigh'); check(j.knB, j.ftB, SEG.shin, 'back shin');
  }
});

test('planted hands and feet stay where the pose puts them', () => {
  for (const id of Object.keys(FIGS)) for (const t of TS) {
    const j = frame(FIGS[id], t);
    assert.deepEqual(j.missed, [], id + ' cannot reach ' + j.missed.join(', ') + ' at t=' + t);
  }
});

test('every joint stays inside the drawing', () => {
  for (const id of Object.keys(FIGS)) for (const t of TS) {
    const j = frame(FIGS[id], t);
    for (const k of ['hip', 'sh', 'head', 'elF', 'haF', 'elB', 'haB', 'knF', 'ftF', 'knB', 'ftB']) {
      const p = j[k];
      if (!p) continue;
      const pad = k === 'head' ? SEG.head + 1 : 2;
      assert.ok(p[0] >= pad && p[0] <= 120 - pad && p[1] >= pad && p[1] <= 118, id + ' ' + k + ' out of frame at t=' + t + ': ' + p.map(n => n.toFixed(1)));
    }
  }
});

test('figureSVG returns an animated svg for a known exercise', () => {
  const svg = figureSVG('squat');
  assert.match(svg, /^<svg /);
  assert.match(svg, /<animate /);
  assert.match(svg, /role="img"/);
});

test('figureSVG without animation shows both positions and no animate tags', () => {
  const svg = figureSVG('squat', { animate: false });
  assert.match(svg, /^<svg /);
  assert.ok(!svg.includes('<animate'));
  assert.match(svg, /class="fig-ghost"/);
});

test('figureSVG returns an empty string for an unknown exercise', () => {
  assert.equal(figureSVG('nope'), '');
});

test('a resistance band is drawn between the two hands and stretches with them', () => {
  const svg = figureSVG('pullapart');
  assert.match(svg, /<g class="fig-cable"><line [^>]*><animate /);
  const still = figureSVG('pullapart', { animate: false });
  assert.match(still, /class="fig-cable"/);
});

test('each new home exercise has a figure whose two positions differ', () => {
  for (const id of ['dbsquat', 'floorpress', 'pullover', 'latraise', 'glutebridge', 'hamwalk', 'bandrow', 'pullapart', 'bandrot']) {
    assert.ok(FIGS[id], id);
    assert.notDeepEqual(frame(FIGS[id], 0), frame(FIGS[id], 1), id);
  }
});

// Joint angles measured from the drawn positions, at every point of the movement.
// 0 is up and 90 is forward, so a knee that bends the normal way gives a positive angle.
const heading = (a, b) => (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI + 360) % 360;
const signed = d => { d = ((d % 360) + 360) % 360; return d > 180 ? d - 360 : d; };
const FINE = Array.from({ length: 33 }, (_, i) => i / 32);

test('no knee bends backwards or folds further than a knee can', () => {
  for (const id of Object.keys(FIGS)) for (const t of FINE) {
    const j = frame(FIGS[id], t);
    for (const [kn, ft, which] of [[j.knF, j.ftF, 'front'], [j.knB, j.ftB, 'back']]) {
      if (!kn) continue;
      const bend = signed(heading(kn, ft) - heading(j.hip, kn));
      assert.ok(bend >= -12 && bend <= 152, id + ' ' + which + ' knee at t=' + t.toFixed(2) + ': ' + bend.toFixed(0));
    }
  }
});

test('no elbow folds flat against the upper arm or passes through it', () => {
  for (const id of Object.keys(FIGS)) for (const t of FINE) {
    const j = frame(FIGS[id], t);
    for (const [el, ha, which] of [[j.elF, j.haF, 'front'], [j.elB, j.haB, 'back']]) {
      if (!el) continue;
      const bend = Math.abs(signed(heading(j.sh, el) - heading(el, ha)));
      assert.ok(bend <= 152, id + ' ' + which + ' elbow at t=' + t.toFixed(2) + ': ' + bend.toFixed(0));
    }
  }
});

test('a lying leg curl brings the heel up toward the hips, not down through the bench', () => {
  for (const t of FINE) { const j = frame(FIGS.curl, t); assert.ok(j.ftF[1] <= j.knF[1] + 0.5, 'foot below the knee at t=' + t.toFixed(2)); }
});

test('at the top of a pull-up the shoulders stay below the bar', () => {
  const j = frame(FIGS.pullup, 1);
  assert.ok(j.sh[1] - 17 >= 6, 'shoulder ' + j.sh[1]);
});
