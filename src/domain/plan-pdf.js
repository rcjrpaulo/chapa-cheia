// The plan as a document: summary, one landscape page per sheet and the list of edge tape.
import { brDate } from '../core/dates.js';
import { brl, plain } from '../core/money.js';
import { wrapText } from '../core/pdf.js';
import { createReport } from '../core/report.js';
import { plural } from '../core/text.js';
import { drawSheet } from './drawing.js';
import {
  metresText,
  mmText,
  percentText,
  piecesOfSheet,
  qualityText,
  sheetTitles,
  sizeText,
  summarize,
  tapeList,
  usefulLeftovers,
} from './plan.js';

const LANDSCAPE = { width: 297, height: 210 };
const INK = '#1b2420';
const SOFT = '#55625b';
const ACCENT = '#14584a';
const LIST_WIDTH = 70;
const ROW = 5;
const DRAWING_BOTTOM = 188;
const TEXT = { minText: 2.3, maxText: 4.2 };

const RECTS = {
  sheet: { fill: '#ffffff', stroke: INK, lineWidth: 0.4 },
  free: { fill: '#f4f5f2', stroke: '#9aa59f', lineWidth: 0.15 },
  piece: { fill: '#f3dfbd', stroke: INK, lineWidth: 0.25 },
};
const LINES = { hatch: { stroke: '#d3d9d4', width: 0.15 }, tape: { stroke: '#b3401f', width: 0.7 } };
const TEXT_COLORS = { 'free-text': SOFT, 'piece-text': INK };
const POINT = 72 / 25.4;

function paint(pdf, { shapes }, left, top) {
  for (const item of shapes) {
    if (item.shape === 'rect') pdf.rect(left + item.x, top + item.y, item.width, item.height, RECTS[item.role]);
    else if (item.shape === 'line')
      pdf.line(left + item.x1, top + item.y1, left + item.x2, top + item.y2, LINES[item.role]);
    else
      pdf.text(item.text, left + item.x, top + item.y, {
        size: item.size * POINT,
        align: 'center',
        fill: TEXT_COLORS[item.role],
        rotate: item.rotate ? 90 : 0,
      });
  }
}

/** List beside the drawing. Returns the pieces that did not fit in the column. */
function pieceColumn(doc, pieces, leftovers, top) {
  const { pdf } = doc;
  const left = doc.margin + doc.width - LIST_WIDTH;
  const right = doc.margin + doc.width;
  let y = top;
  const title = text => {
    pdf.text(text, left, y + 3.5, { size: 10, bold: true, fill: ACCENT });
    y += 6;
  };
  const row = (start, end) => {
    const [line] = wrapText(start, LIST_WIDTH - 28, 9);
    pdf.text(line, left, y + 3.5, { size: 9, fill: INK });
    pdf.text(end, right, y + 3.5, { size: 9, fill: INK, align: 'right' });
    pdf.line(left, y + ROW, right, y + ROW, { stroke: '#dfe4e0', width: 0.15 });
    y += ROW;
  };
  const room = Math.floor((DRAWING_BOTTOM - top - 6) / ROW);
  title('Peças desta chapa');
  pieces.slice(0, room).forEach(piece => row(`${piece.quantity} un  ${piece.number}. ${piece.name}`, sizeText(piece)));
  const roomForLeftovers = Math.floor((DRAWING_BOTTOM - y - 9) / ROW);
  if (leftovers.length && roomForLeftovers > 0) {
    y += 3;
    title('Sobras que dá para guardar');
    leftovers.slice(0, roomForLeftovers).forEach((free, i) => row(`Sobra ${i + 1}`, sizeText(free)));
  }
  return pieces.slice(room);
}

const PIECE_COLUMNS = [
  { title: 'Nº', width: 1 },
  { title: 'Peça', width: 6 },
  { title: 'Medida (mm)', width: 3, align: 'right' },
  { title: 'Quantidade', width: 2, align: 'right' },
];
const pieceRow = piece => [String(piece.number), piece.name, sizeText(piece), String(piece.quantity)];

function sheetPage(doc, { sheet, title, project, count }) {
  doc.newPage();
  const kind = sheet.kind === 'board' ? '' : ' (retalho seu)';
  doc.text(`${title}${kind}: ${sizeText(sheet)} mm`, { size: 15, bold: true, fill: ACCENT, gap: 1 });
  const used = sheet.pieces.reduce((sum, piece) => sum + piece.length * piece.width, 0);
  const grain = project.grain ? ' O veio corre na horizontal do desenho.' : '';
  doc.text(
    `Folha ${count}. Aproveitamento ${percentText((used / (sheet.length * sheet.width)) * 100)}. Linha grossa: lado com fita.${grain}`,
    { size: 9, fill: SOFT, gap: 3 }
  );
  const drawing = drawSheet(sheet, project, {
    maxWidth: doc.width - LIST_WIDTH - 6,
    maxHeight: DRAWING_BOTTOM - doc.y,
    ...TEXT,
  });
  paint(doc.pdf, drawing, doc.margin, doc.y);
  const rest = pieceColumn(doc, piecesOfSheet(sheet, project), usefulLeftovers(sheet), doc.y);
  if (!rest.length) return;
  doc.newPage();
  doc.heading(`${title}: continuação da lista de peças`);
  doc.table({ columns: PIECE_COLUMNS, rows: rest.map(pieceRow) });
}

function summaryPage(doc, { project, summary, today }) {
  doc.text('Plano de corte', { size: 11, bold: true, fill: SOFT, gap: 0 });
  doc.text(project.name, { size: 20, bold: true, fill: ACCENT, gap: 2 });
  doc.pairs([
    ['Data', brDate(today)],
    ['Chapa', `${sizeText(project)} mm`],
    ['Espessura do disco', `${mmText(project.kerf)} mm`],
    ['Refilo em cada borda da chapa', `${mmText(project.trim)} mm`],
    ['Veio', project.grain ? 'respeitado (só giram as peças liberadas)' : 'sem veio no material'],
  ]);
  doc.heading('Resumo');
  const { tape } = summary;
  doc.pairs([
    ['Chapas novas', String(summary.boards)],
    ['Retalhos usados', summary.offcuts && String(summary.offcuts)],
    ['Aproveitamento', percentText(summary.usedPercent)],
    ['Chapas', summary.boardCost && `${summary.boards} x ${brl(project.price)} = ${brl(summary.boardCost)}`],
    [
      'Fita de borda',
      tape.total && `${metresText(tape.total)} (${metresText(tape.exact)} + ${plain(project.tapeSlack, 1)}%)`,
    ],
    ['Fita', summary.tapeCost && brl(summary.tapeCost)],
    ['Total de chapa e fita', summary.cost && brl(summary.cost)],
  ]);
  doc.space(2);
  doc.text(qualityText(summary), { size: 9, fill: SOFT });
  if (summary.missing.length) {
    doc.heading('Não couberam');
    summary.missing.forEach(piece =>
      doc.text(`${piece.quantity} un ${piece.name} (${sizeText(piece)} mm). ${piece.reason}`)
    );
  }
  doc.heading('Peças');
  const rows = project.pieces.map((piece, index) => pieceRow({ ...piece, number: index + 1 }));
  doc.table({ columns: PIECE_COLUMNS, rows });
  doc.text('Confira as medidas no móvel e a espessura do disco com quem vai cortar antes de começar.', {
    size: 9,
    fill: SOFT,
  });
}

function tapePages(doc, project, { total, exact, rows }) {
  doc.newPage();
  doc.heading('Fita de borda', 15);
  doc.text('C1 e C2 são os lados do comprimento da peça; L1 e L2, os da largura.', { size: 9, fill: SOFT });
  const totals = [
    ['', 'Soma', '', '', '', metresText(exact)],
    ['', `Com folga de ${plain(project.tapeSlack, 1)}%`, '', '', '', metresText(total)],
  ];
  doc.table({
    columns: [
      { title: 'Nº', width: 1 },
      { title: 'Peça', width: 6 },
      { title: 'Lados', width: 3 },
      { title: 'Por peça (mm)', width: 3, align: 'right' },
      { title: 'Quantidade', width: 2, align: 'right' },
      { title: 'Total', width: 2, align: 'right' },
    ],
    rows: [
      ...rows.map(row => [
        String(row.number),
        row.name,
        row.sides,
        mmText(row.perPiece),
        String(row.quantity),
        metresText(row.metres),
      ]),
      ...totals,
    ],
    strong: index => index >= rows.length,
  });
}

/** Bytes of the PDF. `today` is the date written on it. */
export function planPdf(plan, project, { appName, today }) {
  const summary = summarize(plan, project);
  const doc = createReport({
    title: `Plano de corte: ${project.name}`,
    accent: ACCENT,
    margin: 12,
    page: LANDSCAPE,
    footer: `${appName} | ${project.name} | ${plural(summary.boards, 'chapa nova', 'chapas novas')}`,
  });
  summaryPage(doc, { project, summary, today });
  const titles = sheetTitles(plan.sheets);
  plan.sheets.forEach((sheet, index) =>
    sheetPage(doc, { sheet, title: titles[index], project, count: `${index + 1} de ${plan.sheets.length}` })
  );
  const tape = tapeList(project);
  if (tape.rows.length) tapePages(doc, project, tape);
  return doc.finish();
}
