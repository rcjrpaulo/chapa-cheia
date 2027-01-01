// One project: the list of pieces, the offcuts and the way to the cutting plan.
import { newId, plural } from '../../core/text.js';
import { mmText, sizeText } from '../../domain/plan.js';
import { LIMITS_TEXT, MAX_OFFCUTS, MAX_UNITS, SIDES, countUnits, offcutErrors } from '../../domain/project.js';
import { findProject, save, saveProject } from '../actions.js';
import { h } from '../kit/dom.js';
import { button, confirmDialog, field, form, linkButton, showErrors, toast } from '../kit/widgets.js';
import { NEW_PIECE, pieceForm } from '../piece-form.js';
import { notFound } from './not-found.js';
import { mmField } from '../mm-field.js';

export const TOO_MANY = `Um projeto aceita até ${MAX_UNITS} peças. Divida em dois projetos.`;

const pieceNotes = ({ edges, turn }) => {
  const sides = SIDES.filter(side => edges[side]);
  return [
    sides.length && `fita ${sides.join(' ').toUpperCase()}`,
    turn === 'yes' && 'pode girar',
    turn === 'no' && 'não gira',
  ]
    .filter(Boolean)
    .join(' · ');
};

function pieceList(project) {
  if (!project.pieces.length)
    return h('p', { class: 'hint' }, 'Nenhuma peça ainda. Coloque as medidas em milímetros: 70 cm são 700 mm.');
  return h(
    'ol',
    { class: 'pieces' },
    project.pieces.map(piece =>
      h(
        'li',
        null,
        h(
          'a',
          { href: `#/peca/${project.id}.${piece.id}` },
          h('strong', null, piece.name),
          h('span', { class: 'size' }, `${sizeText(piece)} mm`),
          h('span', { class: 'count' }, `${piece.quantity} un`),
          pieceNotes(piece) && h('small', null, pieceNotes(piece))
        )
      )
    )
  );
}

function offcutSection(context, project) {
  const change = update => {
    if (saveProject(context, project.id, update)) context.render();
  };
  const add = (values, element) => {
    if (!showErrors(element, offcutErrors(values))) return;
    change(next => next.offcuts.push({ ...values, id: newId() }));
  };
  return h(
    'details',
    { class: 'card', open: project.offcuts.length > 0 },
    h('summary', null, `Retalhos que você já tem (${project.offcuts.length})`),
    h(
      'p',
      { class: 'hint' },
      'São usados antes das chapas novas. Informe a medida que dá para aproveitar, já no esquadro: neles o app não desconta refilo.'
    ),
    h(
      'ul',
      { class: 'list' },
      project.offcuts.map(offcut =>
        h(
          'li',
          null,
          `${sizeText(offcut)} mm, ${offcut.quantity} un`,
          button('Tirar', () => change(next => (next.offcuts = next.offcuts.filter(({ id }) => id !== offcut.id))), {
            'aria-label': `Tirar o retalho ${sizeText(offcut)}`,
          })
        )
      )
    ),
    project.offcuts.length < MAX_OFFCUTS &&
      form(
        { onsubmit: add },
        h(
          'div',
          { class: 'sizes' },
          mmField({ label: 'Comprimento do retalho', name: 'length', placeholder: 'mm' }),
          mmField({ label: 'Largura do retalho', name: 'width', placeholder: 'mm' }),
          field({ label: 'Quantos', name: 'quantity', kind: 'integer', value: 1 })
        ),
        button('Guardar retalho', null, { type: 'submit' })
      )
  );
}

function projectActions(context, project) {
  const duplicate = () => {
    if (!context.plan.canAdd('projects', context.store.get().projects.length)) return toast(LIMITS_TEXT);
    const id = newId();
    const name = `${project.name.slice(0, 50)} (cópia)`;
    if (!save(context, state => state.projects.push({ ...structuredClone(project), id, name }))) return;
    toast('Projeto copiado. Você está na cópia.');
    context.go(`projeto/${id}`);
  };
  const remove = async () => {
    const agreed = await confirmDialog({
      title: 'Excluir este projeto?',
      text: `"${project.name}" e suas peças serão apagados deste aparelho. Não dá para desfazer.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!agreed) return;
    if (save(context, state => (state.projects = state.projects.filter(({ id }) => id !== project.id)))) context.go('');
  };
  return h(
    'div',
    { class: 'actions project-actions' },
    button('Duplicar projeto', duplicate),
    button('Excluir projeto', remove, { kind: 'danger' })
  );
}

export function projectScreen(context) {
  const project = findProject(context.store.get(), context.param);
  if (!project) return notFound();
  const units = countUnits(project);
  const add = piece => {
    if (units + piece.quantity > MAX_UNITS) return toast(TOO_MANY);
    if (!saveProject(context, project.id, next => next.pieces.push({ ...piece, id: newId() }))) return;
    context.render();
    document.querySelector('.piece-form [name="name"]').focus();
  };
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, project.name),
    h(
      'p',
      { class: 'setup' },
      `Chapa ${sizeText(project)} mm · disco ${mmText(project.kerf)} mm · refilo ${mmText(project.trim)} mm · ${project.grain ? 'com veio' : 'sem veio'} `,
      h('a', { href: `#/dados/${project.id}` }, 'Mudar')
    ),
    h('h2', null, 'Nova peça'),
    pieceForm({
      piece: NEW_PIECE,
      submitLabel: 'Adicionar peça',
      onsave: add,
      extra: linkButton('Colar uma lista', `#/colar/${project.id}`),
    }),
    h('h2', null, `Peças (${units})`),
    pieceList(project),
    offcutSection(context, project),
    projectActions(context, project),
    units > 0 &&
      h(
        'div',
        { class: 'plan-bar' },
        h('span', null, plural(units, 'peça', 'peças')),
        linkButton('Ver plano de corte', `#/plano/${project.id}`, { kind: 'primary' })
      )
  );
}

/** Route "peca/<project>.<piece>". */
export function pieceScreen(context) {
  const [projectId, pieceId] = context.param.split('.');
  const project = findProject(context.store.get(), projectId);
  const piece = project?.pieces.find(({ id }) => id === pieceId);
  if (!piece) return notFound();
  const back = `projeto/${project.id}`;
  const onsave = values => {
    if (countUnits(project) - piece.quantity + values.quantity > MAX_UNITS) return toast(TOO_MANY);
    const change = next =>
      Object.assign(
        next.pieces.find(({ id }) => id === pieceId),
        values
      );
    if (saveProject(context, project.id, change)) context.go(back);
  };
  const remove = async () => {
    const agreed = await confirmDialog({
      title: 'Excluir esta peça?',
      text: `"${piece.name}" sai do projeto.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    const change = next => (next.pieces = next.pieces.filter(({ id }) => id !== pieceId));
    if (agreed && saveProject(context, project.id, change)) context.go(back);
  };
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Editar peça'),
    pieceForm({
      piece,
      submitLabel: 'Salvar',
      onsave,
      extra: [linkButton('Cancelar', `#/${back}`), button('Excluir peça', remove, { kind: 'danger' })],
    })
  );
}
