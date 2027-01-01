// Pasting a list: the person sees what was understood before anything enters the project.
import { newId, plural } from '../../core/text.js';
import { MAX_LINES, looksLikeCentimetres, readPieces } from '../../domain/paste.js';
import { sizeText } from '../../domain/plan.js';
import { MAX_UNITS, SIDES, countUnits } from '../../domain/project.js';
import { findProject, saveProject } from '../actions.js';
import { h, replace } from '../kit/dom.js';
import { button, field, linkButton, toast } from '../kit/widgets.js';
import { notFound } from './not-found.js';
import { TOO_MANY } from './project.js';

const EXAMPLE = 'porta 700x400 x2\nlateral 720 x 550 x4 C1\nprateleira 76,4 x 50 cm x3';

const pieceRow = piece =>
  h(
    'tr',
    null,
    h('td', null, piece.name),
    h('td', { class: 'number' }, sizeText(piece)),
    h('td', { class: 'number' }, piece.quantity),
    h(
      'td',
      null,
      SIDES.filter(side => piece.edges[side])
        .join(' ')
        .toUpperCase()
    )
  );

const problemList = problems =>
  h(
    'div',
    { class: 'notice' },
    h('h2', null, `Não entendi ${plural(problems.length, 'linha', 'linhas')}`),
    h(
      'ul',
      null,
      problems.map(({ line, text, error }) => h('li', null, `Linha ${line}: "${text}". ${error}`))
    ),
    h('p', null, 'Corrija no texto acima, ou adicione só as outras.')
  );

function preview({ pieces, problems, ignored }, add) {
  const units = pieces.reduce((sum, piece) => sum + piece.quantity, 0);
  return [
    problems.length > 0 && problemList(problems),
    ignored > 0 && h('p', { class: 'notice' }, `Li só as primeiras ${MAX_LINES} linhas. Cole o resto em outra vez.`),
    pieces.some(looksLikeCentimetres) &&
      h('p', { class: 'notice' }, 'Há peça menor que 10 cm. Se você escreveu em centímetros, ponha "cm" na linha.'),
    pieces.length > 0 && [
      h('h2', null, `Entendi ${plural(units, 'peça', 'peças')}`),
      h(
        'div',
        { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Peças entendidas' },
        h(
          'table',
          null,
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', { scope: 'col' }, 'Peça'),
              h('th', { scope: 'col', class: 'number' }, 'Medida (mm)'),
              h('th', { scope: 'col', class: 'number' }, 'Quantas'),
              h('th', { scope: 'col' }, 'Fita')
            )
          ),
          h('tbody', null, pieces.map(pieceRow))
        )
      ),
      button(`Adicionar ${plural(units, 'peça', 'peças')}`, () => add(pieces, units), { kind: 'primary' }),
    ],
  ];
}

export function pasteScreen(context) {
  const project = findProject(context.store.get(), context.param);
  if (!project) return notFound();
  const add = (pieces, units) => {
    if (countUnits(project) + units > MAX_UNITS) return toast(TOO_MANY);
    const change = next => next.pieces.push(...pieces.map(piece => ({ ...piece, id: newId() })));
    if (!saveProject(context, project.id, change)) return;
    toast(`${plural(units, 'peça adicionada', 'peças adicionadas')}.`);
    context.go(`projeto/${project.id}`);
  };
  const result = h('div', { 'aria-live': 'polite' });
  const read = event => replace(result, preview(readPieces(event.target.value), add));
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Colar uma lista'),
    h(
      'p',
      null,
      'Uma peça por linha: nome, comprimento x largura e a quantidade com um x na frente. Também aceita colunas copiadas de uma planilha (peça, comprimento, largura, quantidade).'
    ),
    field({
      label: 'Lista de peças',
      name: 'list',
      kind: 'multiline',
      rows: 8,
      maxlength: 30_000,
      placeholder: EXAMPLE,
      oninput: read,
      hint: 'As medidas são em mm. Para outra unidade, escreva cm ou m depois do número. Fita: C1, C2, L1, L2 no fim da linha.',
    }),
    result,
    h('p', { class: 'back' }, linkButton('Voltar ao projeto', `#/projeto/${project.id}`))
  );
}
