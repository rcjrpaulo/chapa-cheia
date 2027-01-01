// The cutting plan: numbers, drawing of each sheet, edge tape and the ways to take it to the shop.
import { localIso } from '../../core/dates.js';
import { brl } from '../../core/money.js';
import { fileName, plural } from '../../core/text.js';
import {
  metresText,
  percentText,
  piecesCsv,
  piecesOfSheet,
  qualityText,
  shareText,
  sheetTitles,
  sizeText,
  summarize,
  usefulLeftovers,
} from '../../domain/plan.js';
import { planPdf } from '../../domain/plan-pdf.js';
import { MAX_UNITS, countUnits, toJob } from '../../domain/project.js';
import { findProject } from '../actions.js';
import { h, replace } from '../kit/dom.js';
import { saveFile, shareFile, whatsappLink } from '../kit/files.js';
import { button, emptyState, linkButton, toast } from '../kit/widgets.js';
import { knownPlan, runPlan } from '../plan-runner.js';
import { sheetSvg } from '../sheet-svg.js';
import { notFound } from './not-found.js';
import { TOO_MANY } from './project.js';

const PDF = 'application/pdf';

const tile = (label, value, note) =>
  h('div', null, h('dt', null, label), h('dd', null, value, note && h('small', null, note)));

function numbers(summary) {
  const { tape } = summary;
  return h(
    'dl',
    { class: 'tiles' },
    tile(
      'Chapas novas',
      String(summary.boards),
      summary.offcuts > 0 && `mais ${plural(summary.offcuts, 'retalho seu', 'retalhos seus')}`
    ),
    tile('Aproveitamento', percentText(summary.usedPercent)),
    tape.total > 0 && tile('Fita de borda', metresText(tape.total), 'já com a folga'),
    summary.cost > 0 &&
      tile(
        'Custo',
        brl(summary.cost),
        summary.tapeCost > 0 ? `chapa ${brl(summary.boardCost)} + fita ${brl(summary.tapeCost)}` : 'só as chapas'
      )
  );
}

const missingNotice = missing =>
  h(
    'div',
    { class: 'notice', role: 'alert' },
    h('h2', null, 'Não couberam na chapa'),
    h(
      'ul',
      null,
      missing.map(piece => h('li', null, `${piece.quantity} un ${piece.name} (${sizeText(piece)} mm). ${piece.reason}`))
    )
  );

function exportActions(context, { plan, project, summary }) {
  const name = `plano-de-corte-${fileName(project.name)}`;
  const pdf = () => planPdf(plan, project, { appName: context.config.name, today: localIso() });
  return h(
    'div',
    { class: 'actions export' },
    button('Baixar PDF', () => saveFile(`${name}.pdf`, pdf(), PDF), { kind: 'primary' }),
    button('Compartilhar PDF', async () => {
      const result = await shareFile(`${name}.pdf`, pdf(), PDF, `Plano de corte: ${project.name}`);
      if (result === 'saved') toast('PDF baixado. Anexe o arquivo na conversa.');
    }),
    linkButton('Resumo no WhatsApp', whatsappLink(shareText(summary, project)), {
      target: '_blank',
      rel: 'noopener noreferrer',
    }),
    button('Lista em CSV', () => saveFile(`${fileName(project.name)}-pecas.csv`, piecesCsv(project), 'text/csv'))
  );
}

function sheetFigure(sheet, title, project) {
  const pieces = piecesOfSheet(sheet, project);
  const leftovers = usefulLeftovers(sheet);
  const drawing = h(
    'div',
    { class: 'drawing', tabindex: '0', role: 'region', 'aria-label': `Desenho: ${title}` },
    sheetSvg(sheet, project, `${title} com ${plural(sheet.pieces.length, 'peça', 'peças')}. A lista está logo abaixo.`)
  );
  const zoom = button('Ampliar desenho', () => {
    const large = drawing.classList.toggle('large');
    zoom.textContent = large ? 'Reduzir desenho' : 'Ampliar desenho';
  });
  return h(
    'section',
    { class: 'card sheet' },
    h('h2', null, `${title}: ${sizeText(sheet)} mm`),
    drawing,
    h('div', { class: 'actions' }, zoom),
    h(
      'ul',
      { class: 'sheet-pieces' },
      pieces.map(piece => h('li', null, `${piece.quantity} un · ${piece.number}. ${piece.name} · ${sizeText(piece)}`))
    ),
    leftovers.length > 0 &&
      h('p', { class: 'hint' }, `Sobras que dá para guardar: ${leftovers.map(sizeText).join('; ')}.`)
  );
}

function tapeSection({ rows, exact, total }, project) {
  const cells = ['Peça', 'Lados', 'Quantas', 'Total'];
  return h(
    'details',
    { class: 'card' },
    h('summary', null, `Lista da fita de borda (${metresText(total)})`),
    h(
      'div',
      { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Fita de borda' },
      h(
        'table',
        null,
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            cells.map(text => h('th', { scope: 'col' }, text))
          )
        ),
        h(
          'tbody',
          null,
          rows.map(row =>
            h(
              'tr',
              null,
              [row.name, row.sides, row.quantity, metresText(row.metres)].map(text => h('td', null, text))
            )
          )
        )
      )
    ),
    h('p', null, `Soma: ${metresText(exact)}. Com a folga de ${percentText(project.tapeSlack)}: ${metresText(total)}.`)
  );
}

function result(context, plan, project) {
  const summary = summarize(plan, project);
  const titles = sheetTitles(plan.sheets);
  return [
    numbers(summary),
    summary.missing.length > 0 && missingNotice(summary.missing),
    plan.sheets.length > 0 && h('p', { class: 'hint' }, qualityText(summary)),
    exportActions(context, { plan, project, summary }),
    h(
      'p',
      { class: 'legend' },
      h('span', { class: 'key key-tape' }, 'lado com fita'),
      h('span', { class: 'key key-free' }, 'sobra'),
      project.grain && h('span', null, 'O veio corre na horizontal')
    ),
    plan.sheets.map((sheet, index) => sheetFigure(sheet, titles[index], project)),
    summary.tape.rows.length > 0 && tapeSection(summary.tape, project),
    h(
      'p',
      { class: 'hint' },
      'Baixe o PDF antes de cortar e use sempre a mesma folha até o fim: mudar qualquer medida refaz o plano inteiro.'
    ),
  ];
}

export function planScreen(context) {
  const project = findProject(context.store.get(), context.param);
  if (!project) return notFound();
  const back = `#/projeto/${project.id}`;
  const area = h('div', { class: 'plan' });
  const screen = h(
    'div',
    { class: 'screen' },
    h('h1', null, `Plano de corte: ${project.name}`),
    h('p', null, h('a', { href: back }, 'Voltar às peças')),
    area
  );
  const units = countUnits(project);
  if (!units || units > MAX_UNITS) {
    const text = units ? TOO_MANY : 'Liste as peças do móvel para ver o plano.';
    replace(
      area,
      emptyState('Ainda não dá para calcular', text, linkButton('Ir para as peças', back, { kind: 'primary' }))
    );
    return screen;
  }
  const job = toJob(project);
  const known = knownPlan(job);
  if (known) {
    replace(area, result(context, known, project));
    return screen;
  }
  const bar = h('progress', { max: 1, 'aria-label': 'Calculando o plano' });
  replace(area, h('p', null, 'Testando jeitos de cortar…'), bar);
  // Starts after the screen is on the page: leaving it stops the search.
  setTimeout(async () => {
    const plan = await runPlan(job, { onProgress: share => (bar.value = share), isWanted: () => area.isConnected });
    if (plan) replace(area, result(context, plan, project));
  }, 0);
  return screen;
}
