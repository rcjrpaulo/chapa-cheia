// Reads a list of pieces typed or pasted: one per line, "porta 700x400 x2", or the columns of a spreadsheet.
import { parseNumber } from '../core/money.js';
import { cleanText } from '../core/text.js';
import { RANGES, SIDES, rangeError } from './project.js';

export const MAX_LINES = 300;
const LINE_LENGTH = 200;

const NUMBER = String.raw`\d[\d.,]*`;
const UNIT = String.raw`(?:\s*(mm|cm|m)(?![a-zà-ú]))?`;
const SIZE = new RegExp(String.raw`(?<![\d.,])(${NUMBER})${UNIT}\s*[x×*]\s*(${NUMBER})${UNIT}`, 'i');
const COUNT_WORD = String.raw`(?:x|un|und|unid|unidades?|p[cç]s?|pe[cç]as?)`;
const LEADING_COUNT = new RegExp(String.raw`^(\d{1,4})\s*(?:${COUNT_WORD}\b)?(?:\s+|$)`, 'i');
// "x2", "2x", "2 un", "(2)", "- 2" or just "2", after the measures.
const TRAILING_COUNT = new RegExp(
  String.raw`(?:^|\s)[(=:-]?\s*(?:x\s*(\d{1,4})|(\d{1,4})\s*${COUNT_WORD}?)\.?\)?(?=\s|$)`,
  'i'
);
const FACTOR = { mm: 1, cm: 10, m: 1000 };
const HEADER = /^(pe[cç]a|nome|descri[cç][aã]o)\s*[;\t]/i;

const problem = text => ({ error: text });

/** "c1 C2 gira" -> the sides with tape and the permission to turn, plus what was not recognized. */
function readMarks(text) {
  const edges = Object.fromEntries(SIDES.map(side => [side, false]));
  let turn = 'auto';
  const rest = text
    .replace(/(?<![\p{L}\d])n[aã]o\s+gira(?![\p{L}\d])/giu, () => ((turn = 'no'), ' '))
    .replace(/(?<![\p{L}\d])gira(?![\p{L}\d])/giu, () => ((turn = 'yes'), ' '))
    .replace(/(?<![\p{L}\d])[cl][12](?![\p{L}\d])/giu, side => ((edges[side.toLowerCase()] = true), ' '));
  return { edges, turn, rest };
}

const tidy = text =>
  cleanText(text.replace(/\s+/g, ' '), 60)
    .replace(/^[\s:;,.=-]+|[\s:;,=-]+$/g, '')
    .trim();

/** Spreadsheet columns: name, length, width, quantity and the marks. Returns the same text a person would type. */
function fromColumns(line) {
  const [name, length, width, count = '', ...marks] = line.split(/[;\t]/).map(cell => cell.trim());
  if (![length, width].every(cell => parseNumber(cell) !== null)) return line.replace(/[;\t]+/g, ' ');
  return { name, length, width, count, marks: marks.join(' ') };
}

/** Takes the quantity out of what comes before and after the measures. */
function readCounts(before, after) {
  const leading = LEADING_COUNT.exec(before);
  const trailing = TRAILING_COUNT.exec(after);
  return {
    counts: [leading?.[1], trailing?.[1] ?? trailing?.[2]].filter(Boolean).map(Number),
    before: leading ? before.slice(leading[0].length) : before,
    after: trailing ? after.replace(trailing[0], ' ') : after,
  };
}

function checked({ name, length, width, quantity, edges, turn }) {
  const error =
    rangeError(length, RANGES.pieceSide) ||
    rangeError(width, RANGES.pieceSide) ||
    rangeError(quantity, RANGES.quantity);
  if (error) return problem('Medida ou quantidade fora do limite do app.');
  return { piece: { name: name || 'Peça', length, width, quantity, turn, edges } };
}

function readColumns({ name, length, width, count, marks }) {
  const { edges, turn, rest } = readMarks(marks);
  const quantity = count === '' ? 1 : parseNumber(count.replace(/^x\s*|\s*x$/i, ''));
  if (tidy(rest) || !Number.isInteger(quantity)) return problem('Não entendi uma das colunas.');
  return checked({ name: tidy(name), length: parseNumber(length), width: parseNumber(width), quantity, edges, turn });
}

function readLine(raw) {
  // "2x 700x400": without this, the quantity would be taken for the length.
  const line = raw.slice(0, LINE_LENGTH).replace(/^\s*(\d{1,4})x\s+(?=\d[\d.,]*\s*[x×*]\s*\d)/i, '$1 un ');
  const source = /[;\t]/.test(line) ? fromColumns(line) : line;
  if (typeof source === 'object') return readColumns(source);
  const size = SIZE.exec(source);
  if (!size) return problem('Faltam as medidas, no formato 700x400.');
  const [found, length, lengthUnit, width, widthUnit] = size;
  const tail = source.slice(size.index + found.length);
  // "700x400x15" may be a thickness or a quantity: guessing wrong would waste a sheet.
  const third = /\s/.test(found) ? /^(?:\s*[x×*]\s+|[x×*])\d/i : /^[x×*]\s*\d/i;
  if (third.test(tail))
    return problem('Três medidas seguidas. Escreva só comprimento x largura e a quantidade separada: 700x400 x2.');
  const { edges, turn, rest } = readMarks(tail);
  const { counts, before, after } = readCounts(source.slice(0, size.index), rest);
  if (counts.length > 1) return problem('Há duas quantidades nesta linha.');
  if (/\d/.test(after)) return problem('Sobrou um número que não entendi depois das medidas.');
  const factor = FACTOR[(widthUnit ?? lengthUnit ?? 'mm').toLowerCase()];
  const lengthFactor = FACTOR[(lengthUnit ?? widthUnit ?? 'mm').toLowerCase()];
  return checked({
    name: tidy(`${before} ${after}`),
    length: Math.round(parseNumber(length) * lengthFactor * 10) / 10,
    width: Math.round(parseNumber(width) * factor * 10) / 10,
    quantity: counts[0] ?? 1,
    edges,
    turn,
  });
}

/** Returns { pieces, problems: [{ line, text, error }], ignored }. Empty lines and the header of our CSV are skipped. */
export function readPieces(text) {
  const lines = String(text)
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  const result = { pieces: [], problems: [], ignored: Math.max(0, lines.length - MAX_LINES) };
  lines.slice(0, MAX_LINES).forEach((line, index) => {
    if (!line.trim() || HEADER.test(line)) return;
    const { piece, error } = readLine(line);
    if (piece) result.pieces.push(piece);
    else result.problems.push({ line: index + 1, text: cleanText(line, 80), error });
  });
  return result;
}

/** Both sides this small usually mean that the person typed centimetres. */
export const looksLikeCentimetres = ({ length, width }) => Math.max(length, width) < 100;
