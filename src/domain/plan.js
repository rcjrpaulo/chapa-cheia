// Numbers and lists of a plan already calculated: cost, use of the sheets, edge tape, texts to share and CSV.
import { brl, plain, round } from '../core/money.js';
import { plural } from '../core/text.js';
import { USEFUL_SIDE, minimumBoards } from './optimizer.js';
import { SIDES, toJob } from './project.js';

/** Millimetres as the trade writes them: "2750", "3,2", without a thousands separator. */
export const mmText = value => String(round(value, 1)).replace('.', ',');
export const sizeText = ({ length, width }) => `${mmText(length)} × ${mmText(width)}`;
const area = ({ length, width }) => length * width;
const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);

/** Name of each sheet of the plan: "Chapa 1", "Chapa 2", "Retalho 1"… */
export function sheetTitles(sheets) {
  const counts = { board: 0, offcut: 0 };
  return sheets.map(({ kind }) => `${kind === 'board' ? 'Chapa' : 'Retalho'} ${++counts[kind]}`);
}

/** Pieces of one sheet, equal ones together: [{ number, name, length, width, quantity }] in the order of the project. */
export function piecesOfSheet(sheet, project) {
  return project.pieces
    .map(({ name, length, width }, type) => ({
      number: type + 1,
      name,
      length,
      width,
      quantity: sheet.pieces.filter(piece => piece.type === type).length,
    }))
    .filter(piece => piece.quantity);
}

/** Leftovers big enough to keep, the largest first. */
export const usefulLeftovers = sheet =>
  sheet.free
    .filter(({ length, width }) => Math.min(length, width) >= USEFUL_SIDE)
    .sort((a, b) => area(b) - area(a) || a.x - b.x);

/** Sides C1 and C2 follow the length of the piece; L1 and L2, the width. */
const tapeOfPiece = ({ length, width, edges }) => (edges.c1 + edges.c2) * length + (edges.l1 + edges.l2) * width;

/** Tape for every piece of the project: [{ name, sides, perPiece (mm), quantity, metres }] and the totals in metres. */
export function tapeList(project) {
  const rows = project.pieces
    .map((piece, index) => {
      const perPiece = tapeOfPiece(piece);
      return {
        number: index + 1,
        name: piece.name,
        sides: SIDES.filter(side => piece.edges[side])
          .join(' ')
          .toUpperCase(),
        quantity: piece.quantity,
        perPiece,
        metres: (perPiece * piece.quantity) / 1000,
      };
    })
    .filter(row => row.perPiece);
  const exact = sum(rows, row => row.metres);
  return { rows, exact: round(exact), total: round(exact * (1 + project.tapeSlack / 100)) };
}

/** Pieces left out, with the reason a person can act on. */
function missingPieces(plan, project) {
  const usable = { length: project.length - project.trim * 2, width: project.width - project.trim * 2 };
  return project.pieces
    .map((piece, type) => {
      const fitsTurned = piece.width <= usable.length && piece.length <= usable.width;
      return {
        name: piece.name,
        length: piece.length,
        width: piece.width,
        quantity: plan.missing.filter(missing => missing === type).length,
        reason: fitsTurned
          ? 'Só cabe girada, e ela está marcada para não girar.'
          : `Maior que a área útil da chapa (${sizeText(usable)} mm).`,
      };
    })
    .filter(piece => piece.quantity);
}

/** Everything the result screen and the PDF show. */
export function summarize(plan, project) {
  const boards = plan.sheets.filter(sheet => sheet.kind === 'board').length;
  const used = sum(plan.sheets, sheet => sum(sheet.pieces, area));
  const total = sum(plan.sheets, area);
  const tape = tapeList(project);
  const boardCost = round(boards * project.price);
  const tapeCost = round(tape.total * project.tapePrice);
  return {
    boards,
    offcuts: plan.sheets.length - boards,
    placed: sum(plan.sheets, sheet => sheet.pieces.length),
    usedPercent: total ? (used / total) * 100 : 0,
    minimum: minimumBoards(toJob(project)),
    missing: missingPieces(plan, project),
    tape,
    boardCost,
    tapeCost,
    cost: round(boardCost + tapeCost),
  };
}

export const percentText = value => `${plain(value, 1)}%`;
export const metresText = value => `${plain(value, 2)} m`;

/** What can honestly be said about how good the plan is. */
export function qualityText({ boards, minimum }) {
  if (!boards) return 'Tudo coube nos seus retalhos, sem chapa nova.';
  if (boards <= minimum)
    return `Pela área das peças, não dá para usar menos de ${plural(minimum, 'chapa nova', 'chapas novas')}.`;
  return `Pela área das peças, o mínimo teórico é ${plural(minimum, 'chapa nova', 'chapas novas')}. Pode ou não existir um plano com menos: o app testa muitas combinações, não todas.`;
}

/** Short text for WhatsApp. */
export function shareText(summary, project) {
  const lines = [
    `Plano de corte: ${project.name}`,
    `Chapa ${sizeText(project)} mm, disco de ${mmText(project.kerf)} mm, refilo de ${mmText(project.trim)} mm`,
    `Chapas novas: ${summary.boards}`,
    summary.offcuts && `Retalhos usados: ${summary.offcuts}`,
    `Peças no plano: ${summary.placed}`,
    `Aproveitamento: ${percentText(summary.usedPercent)}`,
    summary.tape.total && `Fita de borda: ${metresText(summary.tape.total)} (já com folga)`,
    summary.cost && `Custo de chapa e fita: ${brl(summary.cost)}`,
    summary.missing.length && `Não couberam: ${summary.missing.map(p => `${p.quantity} ${p.name}`).join(', ')}`,
  ];
  return lines.filter(Boolean).join('\n');
}

const TURN_TEXT = { auto: '', yes: 'gira', no: 'não gira' };
/** A cell that starts like a formula would run when the file is opened in a spreadsheet. */
const cell = value => {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[;"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** List of pieces for a spreadsheet in Portuguese (semicolon, decimal comma, accents through the BOM). */
export function piecesCsv({ pieces }) {
  const header = ['Peça', 'Comprimento (mm)', 'Largura (mm)', 'Quantidade', 'Girar', 'Fita de borda'];
  const rows = pieces.map(piece => [
    piece.name,
    mmText(piece.length),
    mmText(piece.width),
    piece.quantity,
    TURN_TEXT[piece.turn],
    SIDES.filter(side => piece.edges[side])
      .join(' ')
      .toUpperCase(),
  ]);
  return '\uFEFF' + [header, ...rows].map(row => row.map(cell).join(';')).join('\r\n') + '\r\n';
}
