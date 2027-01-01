// Paints the shapes of src/domain/drawing.js as SVG. The colors are in product.css.
import { drawSheet } from '../domain/drawing.js';
import { h } from './kit/dom.js';

const WIDTH = 1000;
const TEXT = { minText: 23, maxText: 36 };

const PAINT = {
  rect: ({ role, x, y, width, height }) => h('rect', { class: `cut-${role}`, x, y, width, height }),
  line: ({ role, x1, y1, x2, y2 }) => h('line', { class: `cut-${role}`, x1, y1, x2, y2 }),
  text: ({ role, text, size, x, y, rotate }) =>
    h(
      'text',
      {
        class: `cut-${role}`,
        x,
        y,
        'font-size': size,
        'text-anchor': 'middle',
        transform: rotate ? `rotate(-90 ${x} ${y})` : null,
      },
      text
    ),
};

export function sheetSvg(sheet, project, label) {
  const { width, height, shapes } = drawSheet(sheet, project, { maxWidth: WIDTH, maxHeight: WIDTH, ...TEXT });
  return h(
    'svg',
    { class: 'cut', viewBox: `-4 -4 ${width + 8} ${height + 8}`, role: 'img', 'aria-label': label },
    shapes.map(shape => PAINT[shape.shape](shape))
  );
}
