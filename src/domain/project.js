// What is stored: the sheet sizes the person uses and the projects. Measures in millimetres, with one decimal at most.
import { cleanNumber, cleanText } from '../core/text.js';
import { round } from '../core/money.js';

export const LIMITS = { projects: 2 };
export const LIMITS_TEXT = 'A versão gratuita guarda 2 projetos ao mesmo tempo. A completa não tem limite.';

/** [smallest, largest] accepted for each number. */
export const RANGES = {
  sheetSide: [100, 6000],
  pieceSide: [10, 6000],
  offcutSide: [30, 6000],
  kerf: [0, 20],
  trim: [0, 100],
  price: [0, 100_000],
  tapeSlack: [0, 100],
  quantity: [1, 500],
  offcutQuantity: [1, 50],
};
/** More units than this in one project would make the phone wait too long. */
export const MAX_UNITS = 500;
/** Each offcut is one more sheet to examine for every piece. */
export const MAX_OFFCUTS = 50;
const NAME_LENGTH = 60;

export const SIDES = ['c1', 'c2', 'l1', 'l2'];
export const TURNS = ['auto', 'yes', 'no'];

/** Usual sizes in Brazil, without price: it changes from store to store. */
export const DEFAULT_BOARDS = [
  { id: 'mdf2750x1850', name: 'MDF ou MDP 2750 × 1850', length: 2750, width: 1850, price: 0 },
  { id: 'mdf2750x1840', name: 'MDF ou MDP 2750 × 1840', length: 2750, width: 1840, price: 0 },
  { id: 'comp2440x1220', name: 'Compensado 2440 × 1220', length: 2440, width: 1220, price: 0 },
];
export const PROJECT_DEFAULTS = {
  name: '',
  length: 2750,
  width: 1850,
  price: 0,
  kerf: 3,
  trim: 10,
  grain: false,
  tapePrice: 0,
  tapeSlack: 10,
};

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const inRange = (value, [min, max], places = 1) =>
  typeof value === 'number' && value >= min && value <= max ? round(value, places) : null;
const numberOr = (value, [min, max], fallback, places = 1) => round(cleanNumber(value, { min, max, fallback }), places);
const quantityOf = (value, [min, max]) => Math.round(cleanNumber(value, { min, max, fallback: 1 }));

/** Keeps the good records of a list and gives an identifier to the ones that lost theirs. */
function cleanList(raw, clean) {
  const used = new Set();
  const list = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const record = isRecord(item) ? clean(item) : null;
    if (!record) continue;
    let id = typeof item.id === 'string' && /^[a-z0-9]{1,40}$/i.test(item.id) ? item.id : 'r1';
    for (let n = 1; used.has(id); n++) id = `r${n}`;
    used.add(id);
    list.push({ id, ...record });
  }
  return list;
}

/** Length and width inside the range, or null. */
function cleanSize(item, range) {
  const length = inRange(item.length, range);
  const width = inRange(item.width, range);
  return length && width ? { length, width } : null;
}

function cleanBoard(item) {
  const size = cleanSize(item, RANGES.sheetSide);
  if (!size) return null;
  const name = cleanText(item.name, NAME_LENGTH) || 'Chapa';
  return { name, ...size, price: numberOr(item.price, RANGES.price, 0, 2) };
}

function cleanPiece(item) {
  const size = cleanSize(item, RANGES.pieceSide);
  if (!size) return null;
  return {
    name: cleanText(item.name, NAME_LENGTH) || 'Peça',
    ...size,
    quantity: quantityOf(item.quantity, RANGES.quantity),
    turn: TURNS.includes(item.turn) ? item.turn : 'auto',
    edges: Object.fromEntries(SIDES.map(side => [side, item.edges?.[side] === true])),
  };
}

function cleanOffcut(item) {
  const size = cleanSize(item, RANGES.offcutSide);
  return size && { ...size, quantity: quantityOf(item.quantity, RANGES.offcutQuantity) };
}

function cleanProject(item) {
  const size = cleanSize(item, RANGES.sheetSide) ?? { length: PROJECT_DEFAULTS.length, width: PROJECT_DEFAULTS.width };
  return {
    name: cleanText(item.name, NAME_LENGTH) || 'Projeto sem nome',
    ...size,
    price: numberOr(item.price, RANGES.price, 0, 2),
    kerf: numberOr(item.kerf, RANGES.kerf, PROJECT_DEFAULTS.kerf),
    trim: numberOr(item.trim, RANGES.trim, PROJECT_DEFAULTS.trim),
    grain: item.grain === true,
    tapePrice: numberOr(item.tapePrice, RANGES.price, 0, 2),
    tapeSlack: numberOr(item.tapeSlack, RANGES.tapeSlack, PROJECT_DEFAULTS.tapeSlack),
    pieces: cleanList(item.pieces, cleanPiece),
    offcuts: cleanList(item.offcuts, cleanOffcut).slice(0, MAX_OFFCUTS),
  };
}

/** Valid state from anything: nothing stored, an old or damaged file, a backup changed by hand. */
export function parseState(raw) {
  return {
    boards: Array.isArray(raw?.boards) ? cleanList(raw.boards, cleanBoard) : structuredCopy(DEFAULT_BOARDS),
    projects: cleanList(raw?.projects, cleanProject),
  };
}
const structuredCopy = list => list.map(item => ({ ...item }));

export const countUnits = ({ pieces }) => pieces.reduce((sum, piece) => sum + piece.quantity, 0);

/** "auto" follows the project: with grain, nothing turns; without it, everything may. */
export const canTurn = (piece, project) => (piece.turn === 'auto' ? !project.grain : piece.turn === 'yes');

/** What src/domain/optimizer.js needs to know about the project. */
export const toJob = project => ({
  board: { length: project.length, width: project.width },
  trim: project.trim,
  kerf: project.kerf,
  offcuts: project.offcuts.map(({ length, width, quantity }) => ({ length, width, quantity })),
  pieces: project.pieces.map(piece => ({
    length: piece.length,
    width: piece.width,
    quantity: piece.quantity,
    canTurn: canTurn(piece, project),
  })),
});

/** Message for a number out of its range, or an empty text. */
export function rangeError(value, range, unit = 'mm') {
  if (inRange(value, range) !== null) return '';
  const suffix = unit ? ` ${unit}` : '';
  return `Informe um número entre ${range[0]} e ${range[1]}${suffix}.`;
}

/** rules: { field: [range, unit] }. Returns only the fields with a problem. */
const errorsOf = (values, rules) =>
  Object.fromEntries(
    Object.entries(rules)
      .map(([name, [range, unit]]) => [name, rangeError(values[name], range, unit)])
      .filter(([, message]) => message)
  );

export const pieceErrors = values => ({
  ...(values.name ? {} : { name: 'Dê um nome para a peça. Ex.: porta.' }),
  ...errorsOf(values, {
    length: [RANGES.pieceSide],
    width: [RANGES.pieceSide],
    quantity: [RANGES.quantity, ''],
  }),
});
export const offcutErrors = values =>
  errorsOf(values, { length: [RANGES.offcutSide], width: [RANGES.offcutSide], quantity: [RANGES.offcutQuantity, ''] });
export const boardErrors = values => ({
  ...(values.name ? {} : { name: 'Dê um nome para a chapa.' }),
  ...errorsOf(values, {
    length: [RANGES.sheetSide],
    width: [RANGES.sheetSide],
    price: [RANGES.price, 'reais'],
  }),
});
export const projectErrors = values => ({
  ...boardErrors({ ...values, name: 'ok' }),
  ...(values.name ? {} : { name: 'Dê um nome para o projeto. Ex.: armário da cozinha.' }),
  ...errorsOf(values, {
    kerf: [RANGES.kerf],
    trim: [RANGES.trim],
    tapePrice: [RANGES.price, 'reais'],
    tapeSlack: [RANGES.tapeSlack, '%'],
  }),
});

const edges = text => Object.fromEntries(SIDES.map(side => [side, text.includes(side)]));
const samplePiece = ([name, length, width, quantity, sides, turn = 'auto'], index) => ({
  id: `s${index + 1}`,
  name,
  length,
  width,
  quantity,
  turn,
  edges: edges(sides),
});

/** Made-up project for who wants to see the result before typing. */
export const sampleProject = () => ({
  ...PROJECT_DEFAULTS,
  name: 'Armário de cozinha (exemplo)',
  price: 289.9,
  tapePrice: 1.5,
  grain: true,
  pieces: [
    ['Lateral', 720, 550, 6, 'c1'],
    ['Base', 764, 550, 3, 'c1'],
    ['Travessa', 764, 100, 6, '', 'yes'],
    ['Prateleira', 762, 500, 4, 'c1'],
    ['Porta', 715, 397, 6, 'c1 c2 l1 l2'],
    ['Frente de gaveta', 397, 175, 4, 'c1 c2 l1 l2'],
    ['Lateral de gaveta', 480, 140, 8, 'c1', 'yes'],
  ].map(samplePiece),
  offcuts: [{ id: 's1', length: 900, width: 600, quantity: 1 }],
});
