// Independent judge of a cutting plan. It shares no code with the optimizer: it only looks at where the rectangles ended
// up and tries to take them apart with cuts from edge to edge, as a panel saw would.

const AXES = [
  ['x', 'length'],
  ['y', 'width'],
];
const EPSILON = 1e-6;

/** True when the boxes can be separated by full cuts, each one at least `kerf` wide. */
export function isGuillotine(boxes, kerf) {
  if (boxes.length < 2) return true;
  for (const [start, size] of AXES) {
    const sorted = [...boxes].sort((a, b) => a[start] - b[start]);
    let end = -Infinity;
    for (let i = 0; i < sorted.length; i++) {
      // Any valid cut will do: taking one never spoils the others, because each side keeps its own cuts.
      if (i && sorted[i][start] - end >= kerf - EPSILON)
        return isGuillotine(sorted.slice(0, i), kerf) && isGuillotine(sorted.slice(i), kerf);
      end = Math.max(end, sorted[i][start] + sorted[i][size]);
    }
  }
  return false;
}

/** Problems of a plan (empty = fine). */
export function planProblems(job, plan) {
  const problems = [];
  const placed = job.pieces.map(() => 0);
  const usedOffcuts = job.offcuts.map(() => 0);
  for (const [number, sheet] of plan.sheets.entries()) {
    const say = text => problems.push(`sheet ${number + 1}: ${text}`);
    const origin = sheet.kind === 'board' ? job.board : job.offcuts[sheet.source];
    if (sheet.kind === 'offcut') usedOffcuts[sheet.source]++;
    if (sheet.length !== origin.length || sheet.width !== origin.width) say('wrong size');
    const trim = sheet.kind === 'board' ? job.trim : 0;
    for (const piece of sheet.pieces) {
      const asked = job.pieces[piece.type];
      placed[piece.type]++;
      const [length, width] = piece.turned ? [asked.width, asked.length] : [asked.length, asked.width];
      if (Math.abs(piece.length - length) + Math.abs(piece.width - width) > EPSILON) say('piece with another size');
      if (piece.turned && !asked.canTurn) say('turned against the grain');
    }
    const boxes = [...sheet.pieces, ...sheet.free];
    for (const box of boxes) {
      const inside =
        box.x >= trim - EPSILON &&
        box.y >= trim - EPSILON &&
        box.x + box.length <= sheet.length - trim + EPSILON &&
        box.y + box.width <= sheet.width - trim + EPSILON;
      if (!inside) say('outside the usable area');
    }
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach(b => {
        const gapX = Math.max(a.x, b.x) - Math.min(a.x + a.length, b.x + b.length);
        const gapY = Math.max(a.y, b.y) - Math.min(a.y + a.width, b.y + b.width);
        if (Math.max(gapX, gapY) < job.kerf - EPSILON) say('overlap or no room for the blade');
      })
    );
    if (!isGuillotine(boxes, job.kerf)) say('cannot be cut from edge to edge');
  }
  job.pieces.forEach((piece, type) => {
    const missing = plan.missing.filter(t => t === type).length;
    if (placed[type] + missing !== piece.quantity) problems.push(`piece ${type}: wrong quantity`);
  });
  job.offcuts.forEach((offcut, i) => {
    if (usedOffcuts[i] > offcut.quantity) problems.push(`offcut ${i}: used more than there is`);
  });
  return problems;
}
