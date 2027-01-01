// Numbers of the result, texts to share, CSV, drawing and PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawSheet, hatch } from '../src/domain/drawing.js';
import { findPlan } from '../src/domain/optimizer.js';
import * as result from '../src/domain/plan.js';
import { planPdf } from '../src/domain/plan-pdf.js';
import { PROJECT_DEFAULTS, toJob } from '../src/domain/project.js';

const sides = text => ({
  c1: text.includes('c1'),
  c2: text.includes('c2'),
  l1: text.includes('l1'),
  l2: text.includes('l2'),
});
const piece = (name, length, width, quantity, edges = '', turn = 'auto') => ({
  id: name,
  name,
  length,
  width,
  quantity,
  turn,
  edges: sides(edges),
});
const project = (pieces, rest = {}) => ({
  ...PROJECT_DEFAULTS,
  name: 'Estante',
  length: 1000,
  width: 600,
  trim: 0,
  price: 100,
  tapePrice: 2,
  offcuts: [],
  pieces,
  ...rest,
});
const planOf = p => findPlan(toJob(p), 50_000);
const latin = bytes => Buffer.from(bytes).toString('latin1');

test('cost, use of the sheet and tape', () => {
  const p = project([piece('lado', 500, 300, 2, 'c1 c2 l1'), piece('fundo', 400, 200, 1)]);
  const s = result.summarize(planOf(p), p);
  // Area: 2 × 0.15 + 0.08 = 0.38 m² of 0.6 m² = 63.33%.
  assert.equal(result.percentText(s.usedPercent), '63,3%');
  // Tape: (2 × 500 + 300) × 2 = 2600 mm = 2.6 m; with 10% more, 2.86 m; × R$ 2 = R$ 5.72.
  assert.deepEqual([s.tape.exact, s.tape.total, s.tapeCost], [2.6, 2.86, 5.72]);
  assert.deepEqual(s.tape.rows, [
    { number: 1, name: 'lado', sides: 'C1 C2 L1', quantity: 2, perPiece: 1300, metres: 2.6 },
  ]);
  assert.deepEqual([s.boards, s.boardCost, s.cost, s.placed, s.minimum], [1, 100, 105.72, 3, 1]);
});

test('only new boards are paid, and an offcut alone is enough when everything fits', () => {
  const p = project([piece('lado', 500, 300, 1)], { offcuts: [{ id: 'o', length: 500, width: 300, quantity: 1 }] });
  const plan = planOf(p);
  const s = result.summarize(plan, p);
  assert.deepEqual([s.boards, s.offcuts, s.cost, s.usedPercent], [0, 1, 0, 100]);
  assert.match(result.qualityText(s), /sem chapa nova/);
  assert.deepEqual(result.sheetTitles([...plan.sheets, { kind: 'board' }, { kind: 'board' }]), [
    'Retalho 1',
    'Chapa 1',
    'Chapa 2',
  ]);
});

test('the text about quality only promises what the area proves', () => {
  assert.equal(
    result.qualityText({ boards: 2, minimum: 2 }),
    'Pela área das peças, não dá para usar menos de 2 chapas novas.'
  );
  assert.match(result.qualityText({ boards: 3, minimum: 1 }), /mínimo teórico é 1 chapa nova\. Pode ou não existir/);
});

test('what does not fit is explained', () => {
  const p = project([piece('painel', 1200, 300, 2), piece('alta', 500, 900, 1, '', 'no'), piece('ok', 100, 100, 1)], {
    trim: 10,
  });
  const s = result.summarize(planOf(p), p);
  assert.deepEqual(
    s.missing.map(({ name, quantity, reason }) => [name, quantity, reason]),
    [
      ['painel', 2, 'Maior que a área útil da chapa (980 × 580 mm).'],
      ['alta', 1, 'Só cabe girada, e ela está marcada para não girar.'],
    ]
  );
  assert.match(result.shareText(s, p), /Não couberam: 2 painel, 1 alta/);
  const empty = result.summarize({ sheets: [], missing: [0] }, project([piece('a', 5000, 10, 1)]));
  assert.equal(empty.usedPercent, 0);
});

test('message for WhatsApp, with and without prices', () => {
  const p = project([piece('lado', 500, 300, 2, 'c1')], {
    kerf: 3.2,
    offcuts: [{ id: 'o', length: 510, width: 310, quantity: 1 }],
  });
  assert.equal(
    result.shareText(result.summarize(planOf(p), p), p),
    [
      'Plano de corte: Estante',
      'Chapa 1000 × 600 mm, disco de 3,2 mm, refilo de 0 mm',
      'Chapas novas: 1',
      'Retalhos usados: 1',
      'Peças no plano: 2',
      'Aproveitamento: 39,6%', // 0.3 / (0.6 + 0.1581)
      'Fita de borda: 1,1 m (já com folga)',
      'Custo de chapa e fita: R$ 102,20',
    ].join('\n')
  );
  const free = project([piece('lado', 500, 300, 1)], { price: 0 });
  assert.doesNotMatch(result.shareText(result.summarize(planOf(free), free), free), /Custo|Fita|Retalhos|couberam/);
});

test('CSV opens in a Brazilian spreadsheet and never as a formula', () => {
  const csv = result.piecesCsv({
    pieces: [piece('=1+1', 700.5, 400, 2, 'c1 l2', 'no'), piece('a;"b"', 10, 20, 1)],
  });
  assert.equal(
    csv,
    '\uFEFFPeça;Comprimento (mm);Largura (mm);Quantidade;Girar;Fita de borda\r\n' +
      "'=1+1;700,5;400;2;não gira;C1 L2\r\n" +
      '"a;""b""";10;20;1;;\r\n'
  );
});

test('pieces and leftovers of a sheet', () => {
  const p = project([piece('a', 500, 300, 2), piece('b', 100, 100, 1)]);
  const sheet = {
    pieces: [{ type: 1 }, { type: 0 }, { type: 0 }],
    free: [
      { x: 0, length: 99, width: 600 },
      { x: 5, length: 100, width: 200 },
      { x: 1, length: 300, width: 200 },
      { x: 2, length: 200, width: 100 },
    ],
  };
  assert.deepEqual(
    result.piecesOfSheet(sheet, p).map(({ number, quantity }) => [number, quantity]),
    [
      [1, 2],
      [2, 1],
    ]
  );
  assert.deepEqual(
    result.usefulLeftovers(sheet).map(({ x }) => x),
    [1, 2, 5]
  );
});

const LETTERS = { minText: 20, maxText: 36 };
const sheetWith = (pieces, free = []) => ({ kind: 'board', length: 1000, width: 600, trim: 0, pieces, free });
const placed = (type, x, y, length, width, turned = false) => ({ type, x, y, length, width, turned });

test('the drawing keeps the proportion and puts name and size inside each piece', () => {
  const p = project([piece('porta', 500, 300, 1, 'c1')]);
  const sheet = sheetWith([placed(0, 0, 0, 500, 300)], [{ x: 503, y: 0, length: 497, width: 600 }]);
  const { width, height, shapes } = drawSheet(sheet, p, { maxWidth: 500, ...LETTERS });
  assert.deepEqual([width, height], [500, 300]);
  const texts = shapes.filter(shape => shape.shape === 'text').map(({ text }) => text);
  assert.deepEqual(texts, ['sobra', '497 × 600', '1. porta', '500 × 300']);
  const box = shapes.find(shape => shape.role === 'piece');
  assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 250, 150]);
  // C1 is the top side, along the length.
  const tape = shapes.find(shape => shape.role === 'tape');
  assert.ok(tape.y1 === tape.y2 && tape.y1 < 10 && tape.x2 - tape.x1 > 240);
  assert.equal(drawSheet(sheet, p, { maxWidth: 1000, maxHeight: 60, ...LETTERS }).width, 100);
});

test('in a turned piece the tape follows the side it belongs to', () => {
  const p = project([piece('porta', 500, 300, 1, 'c2 l1')]);
  const { shapes } = drawSheet(sheetWith([placed(0, 0, 0, 300, 500, true)]), p, { maxWidth: 1000, ...LETTERS });
  const [c2, l1] = shapes.filter(shape => shape.role === 'tape');
  assert.ok(c2.x1 === c2.x2 && c2.x1 > 290, 'C2 stands on the right');
  assert.ok(l1.y1 === l1.y2 && l1.y1 < 10, 'L1 lies on the top');
});

test('small pieces get shorter labels, standing text only when it helps, and never text that does not fit', () => {
  const name = 'um nome comprido demais para caber aqui dentro';
  const p = project([
    piece(name, 200, 100, 1),
    piece('b', 300, 30, 1),
    piece('c', 30, 300, 1),
    piece('d', 35, 30, 1),
    piece('e', 12, 12, 1),
  ]);
  const at = type => {
    const { length, width } = p.pieces[type];
    const { shapes } = drawSheet(sheetWith([placed(type, 0, 0, length, width)]), p, { maxWidth: 1000, ...LETTERS });
    return shapes.filter(({ shape }) => shape === 'text').map(({ text, rotate }) => [text, rotate]);
  };
  assert.match(at(0)[0][0], /^1\. um nome.*…$/);
  assert.deepEqual(at(1), [['2. 300 × 30', false]]);
  assert.deepEqual(at(2), [['3. 30 × 300', true]]);
  assert.deepEqual(at(3), [['4', false]]);
  assert.deepEqual(at(4), []);
});

test('the hatch never leaves its box', () => {
  const box = { x: 10, y: 20, width: 50, height: 30 };
  const lines = hatch(box, 7);
  assert.equal(lines.length, 11); // (50 + 30) / 7 = 11.4
  for (const { x1, x2, y1, y2 } of lines)
    assert.ok(Math.min(x1, x2) >= 10 && Math.max(x1, x2) <= 60 && Math.min(y1, y2) >= 20 && Math.max(y1, y2) <= 50);
});

const pagesOf = pdf => Number(/\/Count (\d+)/.exec(latin(pdf))[1]);
const options = { appName: 'Chapa Cheia', today: '2027-01-02' };

test('PDF: summary, one page per sheet and the tape', () => {
  const p = project([piece('lado', 500, 300, 5, 'c1', 'no')], { grain: true });
  const plan = planOf(p);
  // 2 × 500 + 3 = 1003 mm do not fit in 1000, nor 2 × 300 + 3 in 600: one piece per sheet.
  assert.equal(plan.sheets.length, 5);
  const pdf = planPdf(plan, p, options);
  assert.equal(pagesOf(pdf), 7);
  const text = latin(pdf);
  for (const expected of ['02/01/2027', 'Chapa 5: 1000', 'O veio corre na horizontal', 'Fita de borda', 'C1'])
    assert.ok(text.includes(expected), expected);
  assert.match(text, /MediaBox \[0 0 841\.89 595\.276\]/);
});

test('PDF: no tape page without tape, offcuts named and what did not fit listed', () => {
  const p = project([piece('a', 400, 300, 1), piece('enorme', 3000, 300, 1)], {
    price: 0,
    offcuts: [{ id: 'o', length: 500, width: 400, quantity: 1 }],
  });
  const pdf = planPdf(planOf(p), p, options);
  assert.equal(pagesOf(pdf), 2);
  const text = latin(pdf);
  assert.ok(text.includes('\\(retalho seu\\)') && text.includes('couberam') && !text.includes('Total de chapa'));
});

test('PDF: a list longer than the column goes on in another page', () => {
  const many = Array.from({ length: 40 }, (_, i) => piece(`p${i}`, 50 + i, 40, 1));
  const p = project(many, { length: 2750, width: 1850 });
  const text = latin(planPdf(planOf(p), p, options));
  assert.ok(text.includes('continua\xe7\xe3o da lista'));
  // The last piece appears in the summary and again in the list of its sheet.
  assert.ok(text.split('p39').length > 2);
});
