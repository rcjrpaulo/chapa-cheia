// The cutting plan: examples worked out by hand and properties checked by an independent judge (test/_verify.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { isGuillotine, planProblems } from './_verify.js';
import { findPlan, minimumBoards, searchPlan } from '../src/domain/optimizer.js';

const piece = (length, width, quantity = 1, canTurn = true) => ({ length, width, quantity, canTurn });
const job = (pieces, rest = {}) => ({
  board: { length: 1000, width: 600 },
  trim: 0,
  kerf: 3,
  offcuts: [],
  pieces,
  ...rest,
});
const LIGHT = 60_000; // enough work for the small cases, and fast
const boardsOf = plan => plan.sheets.filter(sheet => sheet.kind === 'board').length;

/** Same sequence in every run, so that a failure can be repeated. */
function dice(seed) {
  let state = seed;
  return limit => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return (state >>> 8) % limit;
  };
}

function randomJob(seed) {
  const roll = dice(seed);
  const pieces = Array.from({ length: 1 + roll(12) }, () =>
    piece(40 + roll(1500) + roll(10) / 10, 30 + roll(900), 1 + roll(6), roll(2) === 1)
  );
  const offcuts = Array.from({ length: roll(4) }, () => ({
    length: 200 + roll(1500),
    width: 100 + roll(900),
    quantity: 1 + roll(2),
  }));
  const board = roll(2) ? { length: 2750, width: 1850 } : { length: 1220, width: 800 };
  return { board, trim: roll(3) * 7.5, kerf: [0, 3, 3.2, 4.4][roll(4)], offcuts, pieces };
}

test('the judge recognizes what can and cannot be cut from edge to edge', () => {
  const box = (x, y, length, width) => ({ x, y, length, width });
  assert.ok(isGuillotine([box(0, 0, 10, 10), box(13, 0, 10, 10), box(0, 13, 23, 5)], 3));
  assert.ok(!isGuillotine([box(0, 0, 10, 10), box(12, 0, 10, 10)], 3), 'gap smaller than the blade');
  // The pinwheel: four pieces around a hole. Nothing overlaps and no full cut exists.
  const pinwheel = [box(0, 0, 20, 10), box(20, 0, 10, 20), box(10, 20, 20, 10), box(0, 10, 10, 20)];
  assert.ok(!isGuillotine(pinwheel, 0));
  const bad = { sheets: [{ kind: 'board', length: 1000, width: 600, pieces: [], free: [] }], missing: [] };
  bad.sheets[0].pieces = [
    { type: 0, x: 0, y: 0, length: 500, width: 300, turned: false },
    { type: 0, x: 499, y: 0, length: 500, width: 300, turned: false },
  ];
  const problems = planProblems(job([piece(500, 300, 3)]), bad).join('\n');
  assert.match(problems, /overlap[\s\S]*cannot be cut[\s\S]*wrong quantity/);
});

test('300 random jobs: nothing overlaps, everything can be cut, quantities match and the grain is kept', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const random = randomJob(seed);
    const plan = findPlan(random, LIGHT);
    assert.deepEqual(planProblems(random, plan), [], `seed ${seed}`);
    assert.ok(boardsOf(plan) >= minimumBoards(random), `seed ${seed}: below the minimum`);
  }
});

test('a piece is left out only when it fits neither the board nor an offcut', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const random = randomJob(seed);
    const { board, trim, pieces } = random;
    for (const type of new Set(findPlan(random, LIGHT).missing)) {
      const { length, width, canTurn } = pieces[type];
      const fits = (a, b) => a <= board.length - 2 * trim && b <= board.width - 2 * trim;
      assert.ok(!fits(length, width) && !(canTurn && fits(width, length)), `seed ${seed}`);
    }
  }
});

test('the blade is what separates four pieces from three', () => {
  // Without a blade, 4 × 250 = 1000: one sheet. With 3 mm, 4 × 250 + 3 × 3 = 1009: the fourth goes to another.
  const pieces = [piece(250, 600, 4, false)];
  assert.equal(boardsOf(findPlan(job(pieces, { kerf: 0 }), LIGHT)), 1);
  const plan = findPlan(job(pieces), LIGHT);
  assert.equal(boardsOf(plan), 2);
  const [a, b, c] = plan.sheets[0].pieces.map(({ x }) => x);
  assert.deepEqual([a, b, c], [0, 253, 506]);
  // 1000 − 3 × 253 = 241 mm left beside them.
  assert.deepEqual(plan.sheets[0].free, [{ x: 759, y: 0, length: 241, width: 600 }]);
  // 247 mm is the largest that fits four times: 4 × 247.7 + 9 = 999.8.
  assert.equal(boardsOf(findPlan(job([piece(247.7, 600, 4, false)]), LIGHT)), 1);
  assert.equal(boardsOf(findPlan(job([piece(247.8, 600, 4, false)]), LIGHT)), 2);
});

test('the trim is taken from the four sides of the board, and not from the offcuts', () => {
  const exact = [piece(980, 580, 1, false)];
  const plan = findPlan(job(exact, { trim: 10 }), LIGHT);
  assert.deepEqual(plan.sheets[0].pieces[0], { type: 0, x: 10, y: 10, length: 980, width: 580, turned: false });
  assert.deepEqual(findPlan(job(exact, { trim: 10.1 }), LIGHT).missing, [0]);
  const offcuts = [{ length: 980, width: 580, quantity: 1 }];
  const fromOffcut = findPlan(job(exact, { trim: 50, offcuts }), LIGHT);
  assert.deepEqual(
    fromOffcut.sheets.map(({ kind, trim }) => [kind, trim]),
    [['offcut', 0]]
  );
});

test('the grain decides whether a piece may turn', () => {
  // 500 × 900 fits in 1000 × 600 only lying down.
  const standing = findPlan(job([piece(500, 900)]), LIGHT);
  assert.equal(standing.sheets[0].pieces[0].turned, true);
  assert.equal(standing.sheets[0].pieces[0].length, 900);
  assert.deepEqual(findPlan(job([piece(500, 900, 2, false)]), LIGHT), { sheets: [], missing: [0, 0] });
});

test('offcuts are used before a new board', () => {
  const offcuts = [{ length: 500, width: 300, quantity: 2 }];
  const plan = findPlan(job([piece(500, 300, 3)], { offcuts }), LIGHT);
  assert.deepEqual(
    plan.sheets.map(({ kind, source }) => [kind, source]),
    [
      ['offcut', 0],
      ['offcut', 0],
      ['board', undefined],
    ]
  );
  assert.equal(minimumBoards(job([piece(500, 300, 3)], { offcuts })), 1);
});

test('what only fits in an offcut is placed before smaller pieces take its room', () => {
  const offcuts = [{ length: 1500, width: 200, quantity: 1 }];
  const pieces = [piece(900, 150, 1), piece(1400, 200, 1)];
  const plan = findPlan(job(pieces, { offcuts }), LIGHT);
  assert.deepEqual(plan.missing, []);
  assert.equal(boardsOf(plan), 1);
});

test('the same input always gives the same plan, and the search stops at its limit', () => {
  const random = randomJob(7);
  assert.deepEqual(findPlan(random, LIGHT), findPlan(random, LIGHT));
  const search = searchPlan(random, 500);
  let last = 0;
  let step = search.next();
  for (; !step.done; step = search.next()) {
    assert.ok(step.value >= last && step.value <= 1);
    last = step.value;
  }
  assert.equal(last, 1);
  assert.deepEqual(planProblems(random, step.value), []);
  assert.deepEqual(findPlan(job([])), { sheets: [], missing: [] });
});

test('among plans with one board, the larger single leftover wins', () => {
  // Two strips of 1000 × 100 leave 1000 × (600 − 2 × 103) = 1000 × 394 in one piece.
  const plan = findPlan(job([piece(1000, 100, 2, false)]), LIGHT);
  assert.deepEqual(plan.sheets[0].free, [{ x: 0, y: 206, length: 1000, width: 394 }]);
  // Two 400 × 300 pieces: side by side they leave 1000 × 297 (0.297 m²); stacked, 597 × 600 (0.358 m²), but
  // stacking needs 603 mm of height. So the best single leftover is 1000 × 297.
  const pair = findPlan(job([piece(400, 300, 2, false)]), LIGHT);
  const largest = Math.max(...pair.sheets[0].free.map(free => free.length * free.width));
  assert.equal(largest, 297_000);
});

test('the minimum of boards counts area with the blade', () => {
  // (500 + 3) × (300 + 3) = 152,409; the board is 1003 × 603 = 604,809: 3.97 pieces per board.
  assert.equal(minimumBoards(job([piece(500, 300, 3)])), 1);
  assert.equal(minimumBoards(job([piece(500, 300, 4)])), 2);
  assert.equal(minimumBoards(job([piece(5000, 300, 4)])), 0, 'what does not fit is not counted');
});

test('a typical kitchen stays within one board of the minimum', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const roll = dice(seed * 31);
    const pieces = Array.from({ length: 10 }, () => piece(200 + roll(800), 100 + roll(450), 4, seed % 2 === 0));
    const typical = job(pieces, { board: { length: 2750, width: 1850 }, trim: 10 });
    const plan = findPlan(typical, 600_000);
    assert.ok(boardsOf(plan) <= minimumBoards(typical) + 1, `seed ${seed}`);
  }
});
