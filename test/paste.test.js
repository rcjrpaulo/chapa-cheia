// Lists typed in a hurry, copied from a message or from a spreadsheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LINES, looksLikeCentimetres, readPieces } from '../src/domain/paste.js';
import { piecesCsv } from '../src/domain/plan.js';
import { sampleProject } from '../src/domain/project.js';

const brief = text => {
  const { pieces, problems } = readPieces(text);
  if (problems.length) return problems[0].error;
  const [{ name, length, width, quantity }] = pieces;
  return [name, length, width, quantity];
};

test('ways of writing the same piece', () => {
  const cases = {
    'porta 700x400 x2': ['porta', 700, 400, 2],
    'porta 700 x 400 x2': ['porta', 700, 400, 2],
    'porta 700x400 x 2': ['porta', 700, 400, 2],
    'porta 700X400 2x': ['porta', 700, 400, 2],
    'porta: 700×400 - 2 un': ['porta', 700, 400, 2],
    'porta 700*400 (2)': ['porta', 700, 400, 2],
    'porta 700x400 = 2 pçs': ['porta', 700, 400, 2],
    'porta 700x400mm 2 un.': ['porta', 700, 400, 2],
    '2 porta 700x400': ['porta', 700, 400, 2],
    '2x porta 700x400': ['porta', 700, 400, 2],
    '2x 700x400': ['Peça', 700, 400, 2],
    '2 un porta 700x400': ['porta', 700, 400, 2],
    '700x400 porta': ['porta', 700, 400, 1],
    '700x400': ['Peça', 700, 400, 1],
    'porta 70 x 40 cm x2': ['porta', 700, 400, 2],
    'porta 70,5cm x 40cm': ['porta', 705, 400, 1],
    'porta 0,7 x 0,4 m': ['porta', 700, 400, 1],
    'tampo 1.200x600': ['tampo', 1200, 600, 1],
    'porta 2 700x400 x3': ['porta 2', 700, 400, 3],
    'porta 700x400 x2 branca': ['porta branca', 700, 400, 2],
    'porta;700;400;2': ['porta', 700, 400, 2],
    'porta\t700,5\t400': ['porta', 700.5, 400, 1],
    'porta;700x400;2': ['porta', 700, 400, 2],
  };
  for (const [text, expected] of Object.entries(cases)) assert.deepEqual(brief(text), expected, text);
});

test('what is ambiguous is not guessed', () => {
  const cases = {
    'linha sem medida': /Faltam as medidas/,
    'porta 700x400x15': /Três medidas/,
    'porta 700 x 400 x 15': /Três medidas/,
    '2 porta 700x400 x3': /duas quantidades/,
    'porta 700x400 18mm': /Sobrou um número/,
    'porta 7x400': /fora do limite/,
    'porta 700x400 x900': /fora do limite/,
    'porta 7,0,0x400': /fora do limite/,
    'porta;700;400;dois': /colunas/,
    'porta;700;400;2;pintar': /colunas/,
  };
  for (const [text, expected] of Object.entries(cases)) assert.match(brief(text), expected, text);
});

test('tape and turning at the end of the line', () => {
  const [a, b, c] = readPieces('porta 700x400 x2 C1 l2 não gira\nfundo 700x400 gira\nC1 700x400').pieces;
  assert.deepEqual([a.edges, a.turn, a.quantity], [{ c1: true, c2: false, l1: false, l2: true }, 'no', 2]);
  assert.equal(b.turn, 'yes');
  assert.deepEqual([c.name, c.edges.c1], ['C1', false], 'before the measures it is part of the name');
});

test('the line with a problem is pointed out and the others are kept', () => {
  const result = readPieces('\n porta 700x400\r\n<img src=x>\n\nlado 500x300 x2\n');
  assert.deepEqual(
    result.pieces.map(({ name }) => name),
    ['porta', 'lado']
  );
  assert.deepEqual(result.problems, [
    { line: 3, text: '<img src=x>', error: 'Faltam as medidas, no formato 700x400.' },
  ]);
  const long = readPieces(
    Array(MAX_LINES + 5)
      .fill('a 100x100')
      .join('\n')
  );
  assert.deepEqual([long.pieces.length, long.ignored], [MAX_LINES, 5]);
});

test('a very long or strange line does not freeze the reading', () => {
  const started = performance.now();
  for (const text of ['1'.repeat(50_000), ' '.repeat(50_000) + 'x', '1 x '.repeat(20_000), '1.,'.repeat(20_000)])
    readPieces(text);
  assert.ok(performance.now() - started < 1000);
});

test('our own CSV comes back as the same pieces', () => {
  const { pieces } = sampleProject();
  const back = readPieces(piecesCsv({ pieces }));
  assert.deepEqual(back.problems, []);
  assert.deepEqual(
    back.pieces,
    pieces.map(({ id: _, ...piece }) => piece)
  );
});

test('two sides under 10 cm are suspicious', () => {
  assert.ok(looksLikeCentimetres({ length: 70, width: 40 }));
  assert.ok(!looksLikeCentimetres({ length: 700, width: 40 }));
});
