// Creates a project or changes its sheet, blade, trim, grain and prices.
import { decimal } from '../../core/money.js';
import { newId } from '../../core/text.js';
import { mmText } from '../../domain/plan.js';
import { LIMITS_TEXT, PROJECT_DEFAULTS, projectErrors } from '../../domain/project.js';
import { findProject, save, saveProject } from '../actions.js';
import { limitNotice } from '../kit/app.js';
import { h } from '../kit/dom.js';
import { button, field, form, linkButton, showErrors } from '../kit/widgets.js';
import { notFound } from './not-found.js';
import { mmField } from '../mm-field.js';

const sameSize = a => b => a.length === b.length && a.width === b.width;

/** Choosing a sheet fills the size and the price, which stay editable. */
function boardPicker(boards, current) {
  const chosen = boards.find(sameSize(current));
  const fill = event => {
    const board = boards.find(({ id }) => id === event.target.value);
    if (!board) return;
    // namedItem: `elements.length` would be how many controls the form has.
    const put = (name, text) => (event.target.form.elements.namedItem(name).value = text);
    put('length', mmText(board.length));
    put('width', mmText(board.width));
    put('price', decimal(board.price));
  };
  return field({
    label: 'Chapa',
    name: 'board',
    kind: 'select',
    value: chosen?.id ?? '',
    options: [...boards.map(({ id, name }) => [id, name]), ['', 'Outra medida']],
    onchange: fill,
  });
}

const fields = (project, boards) => [
  h(
    'section',
    { class: 'card' },
    field({ label: 'Nome do projeto', name: 'name', value: project.name, maxlength: 60 }),
    boardPicker(boards, project),
    h(
      'div',
      { class: 'grid' },
      mmField({ label: 'Comprimento da chapa (mm)', name: 'length', value: project.length }),
      mmField({ label: 'Largura da chapa (mm)', name: 'width', value: project.width }),
      field({
        label: 'Preço da chapa (R$)',
        name: 'price',
        kind: 'money',
        value: project.price,
        hint: 'Deixe 0 se não quiser o custo.',
      })
    )
  ),
  h(
    'section',
    { class: 'card' },
    h('h2', null, 'Corte'),
    h(
      'div',
      { class: 'grid' },
      mmField({
        label: 'Espessura do disco (mm)',
        name: 'kerf',
        value: project.kerf,
        hint: 'O que a serra come em cada corte. Pergunte a quem vai cortar.',
      }),
      mmField({
        label: 'Refilo em cada borda (mm)',
        name: 'trim',
        value: project.trim,
        hint: 'Quanto sai de cada lado da chapa antes de começar.',
      })
    ),
    field({
      label: 'O material tem veio (desenho de madeira)',
      name: 'grain',
      kind: 'checkbox',
      value: project.grain,
      hint: 'Com veio, o comprimento da peça acompanha o comprimento da chapa e nada gira, a não ser a peça que você liberar.',
    })
  ),
  h(
    'section',
    { class: 'card' },
    h('h2', null, 'Fita de borda'),
    h(
      'div',
      { class: 'grid' },
      field({ label: 'Preço do metro (R$)', name: 'tapePrice', kind: 'money', value: project.tapePrice }),
      mmField({
        label: 'Folga (%)',
        name: 'tapeSlack',
        value: project.tapeSlack,
        hint: 'O que se perde nas pontas e nos refilos.',
      })
    )
  ),
];

/** Route "novo" creates; "dados/<id>" edits. */
export function projectFormScreen(context) {
  const state = context.store.get();
  const editing = context.param ? findProject(state, context.param) : null;
  if (context.param && !editing) return notFound();
  if (!editing && !context.plan.canAdd('projects', state.projects.length))
    return h('div', { class: 'screen' }, h('h1', null, 'Novo projeto'), limitNotice(context, LIMITS_TEXT));

  const submit = ({ board: _, ...values }, element) => {
    if (!showErrors(element, projectErrors(values))) return;
    const id = editing?.id ?? newId();
    const saved = editing
      ? saveProject(context, id, project => Object.assign(project, values))
      : save(context, next => next.projects.push({ ...values, id }));
    if (saved) context.go(`projeto/${id}`);
  };
  const first = state.boards[0];
  const initial = editing ?? {
    ...PROJECT_DEFAULTS,
    ...(first && { length: first.length, width: first.width, price: first.price }),
  };
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, editing ? 'Chapa e corte' : 'Novo projeto'),
    form(
      { onsubmit: submit },
      fields(initial, state.boards),
      h(
        'div',
        { class: 'actions' },
        button(editing ? 'Salvar' : 'Criar e listar as peças', null, { kind: 'primary', type: 'submit' }),
        linkButton('Cancelar', editing ? `#/projeto/${editing.id}` : '#/')
      )
    )
  );
}
