// Looks for a good cutting plan: tries every combination of simple rules and then improves the best plan by emptying a
// few sheets and filling them again in another way. It is a heuristic: the plan is good, not proven to be the best.
// Same input, same plan, always.
import { FITS, SPLITS, fitsBoard, pack } from './packer.js';

const UNIT = 10; // the search works with integers, in tenths of a millimetre
/** A leftover narrower than this is hardly ever reused, so it does not count as useful. */
export const USEFUL_SIDE = 100;
/** Rectangles examined at most. A count, not a time, so that every device reaches the same plan. */
export const WORK_LIMIT = 3_000_000;

const ORDERS = [
  piece => piece.length * piece.width,
  piece => Math.max(piece.length, piece.width) * 1e6 + Math.min(piece.length, piece.width),
  piece => Math.min(piece.length, piece.width) * 1e6 + Math.max(piece.length, piece.width),
  piece => piece.length * 1e6 + piece.width,
  piece => piece.width * 1e6 + piece.length,
  piece => piece.length + piece.width,
];

const ALL_RULES = FITS.flatMap(fit =>
  SPLITS.flatMap(split => [false, true].map(firstSheet => ({ fit, split, firstSheet })))
);

/** Repeatable pseudo-random numbers (mulberry32): the plan may not change each time the screen opens. */
function randomizer(seed) {
  let state = seed;
  return limit => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % limit;
  };
}

/** Largest useful leftover of a sheet. Kept in the sheet, because most sheets stay the same from one try to the next. */
function leftoverOf(sheet) {
  if (sheet.leftover === undefined) {
    sheet.leftover = 0;
    for (const { length, width } of sheet.free)
      if (Math.min(length, width) >= USEFUL_SIDE * UNIT) sheet.leftover = Math.max(sheet.leftover, length * width);
  }
  return sheet.leftover;
}

/** What makes a plan better: fewer pieces left out, fewer boards, a bigger single leftover. */
function rate({ sheets, missing }) {
  const rating = { missing: missing.length, boards: 0, leftover: 0, leastUsed: Infinity };
  let inOffcuts = 0;
  for (const sheet of sheets) {
    if (sheet.kind === 'board') {
      rating.boards++;
      rating.leftover = Math.max(rating.leftover, leftoverOf(sheet));
      rating.leastUsed = Math.min(rating.leastUsed, sheet.used);
    } else inOffcuts = Math.max(inOffcuts, leftoverOf(sheet));
  }
  if (!rating.boards) rating.leftover = inOffcuts;
  return rating;
}
const compare = (a, b) => a.missing - b.missing || a.boards - b.boards || b.leftover - a.leftover;
/** While a board may still be saved, emptying the least used one matters more than the size of the leftover. */
const compareEmptying = (a, b) => a.missing - b.missing || a.boards - b.boards || a.leastUsed - b.leastUsed;

/** Converts to integers. Boards lose the trim on the four sides; offcuts come already measured by their usable area. */
function prepare({ board, trim, kerf, offcuts, pieces }) {
  const units = value => Math.round(value * UNIT);
  return {
    kerf: units(kerf),
    board: { length: units(board.length - trim * 2), width: units(board.width - trim * 2) },
    offcuts: offcuts.flatMap((offcut, source) =>
      Array.from({ length: offcut.quantity }, () => ({
        length: units(offcut.length),
        width: units(offcut.width),
        source,
      }))
    ),
    types: pieces.map(({ length, width, canTurn }) => ({ length: units(length), width: units(width), canTurn })),
  };
}

/** One small change in the order: swaps two units or moves one of them. Starts the whole plan again. */
function reorder(ready, { order, rules }, random) {
  const next = [...order];
  const from = random(next.length);
  const to = random(next.length);
  if (random(2)) [next[from], next[to]] = [next[to], next[from]];
  else next.splice(to, 0, ...next.splice(from, 1));
  const nextRules = random(4) ? rules : ALL_RULES[random(ALL_RULES.length)];
  return { ...pack(ready, next, nextRules), order: next, rules: nextRules };
}

/** Sheets to empty: one to three, most of the times including the board with the least in it. */
function chooseSheets(sheets, random) {
  const chosen = new Set();
  if (random(4)) chosen.add(sheets.reduce((least, sheet) => (sheet.used < least.used ? sheet : least)));
  const count = Math.min(sheets.length, 1 + random(3));
  while (chosen.size < count) chosen.add(sheets[random(sheets.length)]);
  return chosen;
}

/** Fills again a few sheets of the plan, in an order that is almost the one of a simple rule. */
function refill(ready, plan, random) {
  const { types } = ready;
  const emptied = plan.sheets.length ? chooseSheets(plan.sheets, random) : new Set();
  const kept = plan.sheets.filter(sheet => !emptied.has(sheet));
  const busy = new Set(kept.map(sheet => sheet.origin));
  const units = [...plan.missing, ...[...emptied].flatMap(sheet => sheet.pieces.map(piece => piece.type))];
  const key = ORDERS[random(ORDERS.length)];
  const noise = [0, 10, 30, 80][random(4)];
  const order = units
    .map(type => ({ type, value: key(types[type]) * (100 + random(noise + 1)) }))
    .sort((a, b) => b.value - a.value || a.type - b.type)
    .map(({ type }) => type);
  const rules = ALL_RULES[random(ALL_RULES.length)];
  const part = pack({ ...ready, offcuts: ready.offcuts.filter(offcut => !busy.has(offcut)) }, order, rules);
  return { sheets: [...kept, ...part.sheets], missing: part.missing, work: part.work };
}

const toMillimetres = ({ sheets, missing }, { trim }) => {
  const back = value => value / UNIT;
  const shift = (box, offset) => ({
    ...box,
    x: back(box.x + offset),
    y: back(box.y + offset),
    length: back(box.length),
    width: back(box.width),
  });
  return {
    missing,
    sheets: sheets.map(sheet => {
      const edge = sheet.kind === 'board' ? trim : 0;
      const offset = Math.round(edge * UNIT);
      return {
        kind: sheet.kind,
        source: sheet.origin.source,
        length: back(sheet.length) + edge * 2,
        width: back(sheet.width) + edge * 2,
        trim: edge,
        pieces: sheet.pieces.map(piece => shift(piece, offset)),
        free: sheet.free.map(free => shift(free, offset)),
      };
    }),
  };
};

/**
 * job: { board: { length, width }, trim, kerf, offcuts: [{ length, width, quantity }],
 *        pieces: [{ length, width, quantity, canTurn }] }, in millimetres.
 * Generator, so that the screen can breathe between attempts: yields the share already done (0 to 1) and returns
 * { sheets, missing }. `type` of a placed piece and the items of `missing` are positions in `job.pieces`.
 */
export function* searchPlan(job, workLimit = WORK_LIMIT) {
  const ready = prepare(job);
  const units = job.pieces.flatMap((piece, type) => Array.from({ length: piece.quantity }, () => type));
  if (!units.length) return { sheets: [], missing: [] };
  const { types, board } = ready;
  // What only fits in an offcut goes first, before a smaller piece takes the place.
  const isUrgent = new Set(units.filter(type => !fitsBoard(types[type], board)));
  let best = null;
  let work = 0;
  const share = () => Math.min(1, work / workLimit);

  for (const key of ORDERS) {
    const order = [...units].sort(
      (a, b) => isUrgent.has(b) - isUrgent.has(a) || key(types[b]) - key(types[a]) || a - b
    );
    for (const rules of ALL_RULES) {
      const plan = { ...pack(ready, order, rules), order, rules };
      work += plan.work;
      plan.rating = rate(plan);
      if (!best || compare(plan.rating, best.rating) < 0) best = plan;
      yield share();
      if (work >= workLimit) return toMillimetres(best, job);
    }
  }
  const random = randomizer(units.length);
  const fewest = minimumBoards(job);
  // Two searches take turns: one changes the order of everything, good for few pieces; the other, a few sheets.
  const searches = [reorder, refill].map(change => ({ change, current: best, work: 0 }));
  while (work < workLimit) {
    const search = searches[0].work <= searches[1].work ? searches[0] : searches[1];
    const plan = search.change(ready, search.current, random);
    search.work += plan.work + 20;
    work += plan.work + 20;
    plan.rating = rate(plan);
    const order = search.current.rating.boards > fewest ? compareEmptying : compare;
    if (order(plan.rating, search.current.rating) <= 0) search.current = plan;
    if (compare(plan.rating, best.rating) < 0) best = plan;
    yield share();
  }
  return toMillimetres(best, job);
}

/** Runs the whole search at once. */
export function findPlan(job, workLimit) {
  const search = searchPlan(job, workLimit);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
}

/**
 * Boards no plan can go below. A piece plus one blade width on each axis never overlaps its neighbours inside a sheet
 * that is also one blade width larger, so the areas can be added up. Offcuts count as if they could be filled entirely.
 */
export function minimumBoards({ board, trim, kerf, offcuts, pieces }) {
  const area = ({ length, width }) => (length + kerf) * (width + kerf);
  const usable = { length: board.length - trim * 2, width: board.width - trim * 2 };
  const needed = pieces
    .filter(piece => fitsBoard(piece, usable))
    .reduce((sum, piece) => sum + area(piece) * piece.quantity, 0);
  const fromOffcuts = offcuts.reduce((sum, offcut) => sum + area(offcut) * offcut.quantity, 0);
  return Math.max(0, Math.ceil((needed - fromOffcuts) / area(usable) - 1e-9));
}
