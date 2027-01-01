// One attempt at laying the pieces on the sheets, following one set of rules. optimizer.js tries many and keeps the best.
// Measures are integers in tenths of a millimetre. `x` and `length` run along the length of the sheet (the grain).
//
// Every free rectangle is born from a cut that crosses the one before it from edge to edge, so the result can always be
// cut on a panel saw. The blade width (`kerf`) is taken away between whatever is separated by a cut.
// This is the hot path of the app: plain loops and no function created on the way, so that phones warm up fast.

/** How to choose among the free rectangles: the smallest area left, or the smallest or largest side left. */
export const FITS = ['area', 'shortSide', 'longSide'];
/** Which cut comes first: decided by what is left on each side, or always the same. */
export const SPLITS = ['shortRest', 'longRest', 'bigRest', 'across', 'along'];

export const fitsBoard = (piece, { length, width }) =>
  (piece.length <= length && piece.width <= width) || (piece.canTurn && piece.width <= length && piece.length <= width);

function score(fit, free, length, width) {
  const restX = free.length - length;
  const restY = free.width - width;
  if (fit === 'area') return free.length * free.width - length * width;
  return restX < restY === (fit === 'shortSide') ? restX : restY;
}

/** Improves `best` ({ sheet, index, turned, value }) with the free rectangles of one sheet. */
function searchSheet(sheet, piece, fit, best) {
  const { free } = sheet;
  const turns = piece.canTurn && piece.length !== piece.width ? 2 : 1;
  for (let index = 0; index < free.length; index++) {
    const space = free[index];
    for (let turn = 0; turn < turns; turn++) {
      const length = turn ? piece.width : piece.length;
      const width = turn ? piece.length : piece.width;
      if (length > space.length || width > space.width) continue;
      const value = score(fit, space, length, width);
      if (value >= best.value) continue;
      best.value = value;
      best.sheet = sheet;
      best.index = index;
      best.turned = turn === 1;
    }
  }
}

/** True: the first cut goes across the width and leaves beside the piece a strip as wide as the free rectangle. */
function cutsAcross(split, free, restX, restY) {
  if (split === 'shortRest') return restX > restY;
  if (split === 'longRest') return restX <= restY;
  if (split === 'across') return true;
  if (split === 'along') return false;
  const biggestAcross = Math.max(restX * free.width, (free.length - restX) * restY);
  const biggestAlong = Math.max(free.length * restY, restX * (free.width - restY));
  return biggestAcross >= biggestAlong;
}

/** Puts the piece in the corner of the free rectangle and replaces the rectangle by the two that are left. */
function place({ sheet, index, turned }, piece, type, { split, kerf }) {
  const free = sheet.free[index];
  const length = turned ? piece.width : piece.length;
  const width = turned ? piece.length : piece.width;
  sheet.pieces.push({ type, x: free.x, y: free.y, length, width, turned });
  sheet.used += length * width;
  const restX = free.length - length;
  const restY = free.width - width;
  const across = cutsAcross(split, free, restX, restY);
  sheet.free[index] = sheet.free.at(-1);
  sheet.free.pop();
  if (restX > kerf)
    sheet.free.push({
      x: free.x + length + kerf,
      y: free.y,
      length: restX - kerf,
      width: across ? free.width : width,
    });
  if (restY > kerf)
    sheet.free.push({
      x: free.x,
      y: free.y + width + kerf,
      length: across ? length : free.length,
      width: restY - kerf,
    });
}

const open = (kind, origin) => {
  const { length, width } = origin;
  return { kind, origin, length, width, used: 0, pieces: [], free: [{ x: 0, y: 0, length, width }] };
};

/**
 * order: indexes of `types`, one per unit; offcuts: [{ length, width, source }]; board: { length, width } (usable area).
 * Offcuts are always tried before the boards, and a new board is opened only when nothing open can take the piece.
 * `firstSheet` takes the first sheet with room instead of the best one.
 * Returns { sheets, missing, work }: `work` counts the rectangles examined, which limits the search without a clock.
 */
export function pack({ types, offcuts, board, kerf }, order, { fit, split, firstSheet }) {
  const groups = [offcuts.map(offcut => open('offcut', offcut)), []];
  const boards = groups[1];
  const missing = [];
  const rules = { split, kerf };
  let work = 0;
  for (const type of order) {
    const piece = types[type];
    const best = { value: Infinity, sheet: null, index: 0, turned: false };
    for (const group of groups) {
      for (let i = 0; i < group.length && !(firstSheet && best.sheet); i++) {
        searchSheet(group[i], piece, fit, best);
        work += group[i].free.length;
      }
      if (best.sheet) break;
    }
    if (!best.sheet && fitsBoard(piece, board)) {
      boards.push(open('board', board));
      searchSheet(boards.at(-1), piece, fit, best);
    }
    if (best.sheet) place(best, piece, type, rules);
    else missing.push(type);
    work += 4;
  }
  return { sheets: groups.flat().filter(sheet => sheet.pieces.length), missing, work };
}
