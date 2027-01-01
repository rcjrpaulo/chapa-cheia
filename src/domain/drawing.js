// The drawing of one sheet as plain shapes, so that the screen (SVG) and the PDF show exactly the same thing.
import { textWidth } from '../core/pdf.js';
import { sizeText } from './plan.js';
import { USEFUL_SIDE } from './optimizer.js';

const POINT = 72 / 25.4;
/** textWidth() works with points and millimetres; here the unit is the same for both, whatever it is. */
const widthOf = (text, size) => textWidth(text, size * POINT);

/** Cuts the text with "…" until it fits. */
function shorten(text, width, size) {
  if (widthOf(text, size) <= width) return text;
  let cut = text.length - 1;
  while (cut > 0 && widthOf(`${text.slice(0, cut)}…`, size) > width) cut--;
  return cut > 0 ? `${text.slice(0, cut).trim()}…` : '';
}

/** Largest size, up to `max`, in which the lines fit the box. Zero when not even `min` fits. */
function sizeThatFits(lines, width, height, { min, max }) {
  const widest = Math.max(...lines.map(line => widthOf(line, 1)));
  const size = Math.min(max, width / widest, height / (lines.length * 1.2));
  return size >= min ? size : 0;
}

/**
 * Texts inside a box, written along its longer side when needed. `options` goes from the most complete to the
 * shortest; the first that fits is used.
 */
function label(box, options, limits, role) {
  const inside = side => side - Math.min(limits.min * 1.2, side * 0.16);
  const width = inside(box.width);
  const height = inside(box.height);
  for (const lines of options) {
    const flat = sizeThatFits(lines, width, height, limits);
    const upright = sizeThatFits(lines, height, width, limits);
    if (!flat && !upright) continue;
    const rotate = upright > flat * 1.25; // standing text is harder to read: only when it gets clearly larger
    const size = rotate ? upright : flat;
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    return lines.map((text, i) => {
      const shift = (i - (lines.length - 1) / 2) * size * 1.2 + size * 0.35;
      return {
        shape: 'text',
        role,
        text,
        size,
        rotate,
        x: middle.x + (rotate ? shift : 0),
        y: middle.y + (rotate ? 0 : shift),
      };
    });
  }
  return [];
}

/** Diagonal lines inside a box, `step` apart. */
export function hatch({ x, y, width, height }, step) {
  const lines = [];
  for (let at = step; at < width + height; at += step)
    lines.push({
      shape: 'line',
      role: 'hatch',
      x1: x + Math.min(at, width),
      y1: y + Math.max(0, at - width),
      x2: x + Math.max(0, at - height),
      y2: y + Math.min(at, height),
    });
  return lines;
}

/** Lines over the sides that receive tape. When the piece is turned, its length stands up. */
function tapeLines(box, { edges }, turned, inset) {
  const [left, right] = [box.x + inset, box.x + box.width - inset];
  const [top, bottom] = [box.y + inset, box.y + box.height - inset];
  const flat = [
    [left, top, right, top],
    [left, bottom, right, bottom],
  ];
  const upright = [
    [left, top, left, bottom],
    [right, top, right, bottom],
  ];
  const [alongLength, alongWidth] = turned ? [upright, flat] : [flat, upright];
  return [
    [edges.c1, alongLength[0]],
    [edges.c2, alongLength[1]],
    [edges.l1, alongWidth[0]],
    [edges.l2, alongWidth[1]],
  ]
    .filter(([taped]) => taped)
    .map(([, [x1, y1, x2, y2]]) => ({ shape: 'line', role: 'tape', x1, y1, x2, y2 }));
}

/**
 * Fits the sheet in `maxWidth` × `maxHeight` of any unit. `minText` and `maxText` limit the letters in that unit.
 * Returns { width, height, shapes }, where a shape is a rect, a line or a text with a `role` the painter turns into color.
 */
export function drawSheet(sheet, project, { maxWidth, maxHeight = Infinity, minText, maxText }) {
  const scale = Math.min(maxWidth / sheet.length, maxHeight / sheet.width);
  const toBox = ({ x, y, length, width }) => ({
    x: x * scale,
    y: y * scale,
    width: length * scale,
    height: width * scale,
  });
  const limits = { min: minText, max: maxText };
  const whole = toBox({ x: 0, y: 0, length: sheet.length, width: sheet.width });
  const shapes = [{ shape: 'rect', role: 'sheet', ...whole }];
  for (const free of sheet.free) {
    const box = toBox(free);
    shapes.push({ shape: 'rect', role: 'free', ...box }, ...hatch(box, minText));
    if (Math.min(free.length, free.width) >= USEFUL_SIDE)
      shapes.push(...label(box, [['sobra', sizeText(free)], [sizeText(free)]], limits, 'free-text'));
  }
  for (const placed of sheet.pieces) {
    const piece = project.pieces[placed.type];
    const box = toBox(placed);
    const number = String(placed.type + 1);
    const name = shorten(`${number}. ${piece.name}`, Math.max(box.width, box.height) - minText, minText);
    const options = [[name, sizeText(piece)], [`${number}. ${sizeText(piece)}`], [sizeText(piece)], [number]];
    shapes.push(
      { shape: 'rect', role: 'piece', ...box },
      ...tapeLines(box, piece, placed.turned, minText * 0.15),
      ...label(box, name ? options : options.slice(1), limits, 'piece-text')
    );
  }
  return { width: whole.width, height: whole.height, shapes };
}
