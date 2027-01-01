// Sheet sizes the person buys: they fill the form of a new project.
import { brl } from '../../core/money.js';
import { newId } from '../../core/text.js';
import { sizeText } from '../../domain/plan.js';
import { boardErrors } from '../../domain/project.js';
import { save } from '../actions.js';
import { h } from '../kit/dom.js';
import { button, confirmDialog, field, form, linkButton, showErrors } from '../kit/widgets.js';
import { notFound } from './not-found.js';
import { mmField } from '../mm-field.js';

function boardForm({ board, submitLabel, onsave, extra }) {
  const submit = (values, element) => {
    if (showErrors(element, boardErrors(values))) onsave(values);
  };
  return form(
    { class: 'card', onsubmit: submit },
    field({
      label: 'Nome da chapa',
      name: 'name',
      value: board.name,
      maxlength: 60,
      placeholder: 'Ex.: MDF branco 15 mm',
    }),
    h(
      'div',
      { class: 'grid' },
      mmField({ label: 'Comprimento (mm)', name: 'length', value: board.length }),
      mmField({ label: 'Largura (mm)', name: 'width', value: board.width }),
      field({ label: 'Preço (R$)', name: 'price', kind: 'money', value: board.price })
    ),
    h('div', { class: 'actions' }, button(submitLabel, null, { kind: 'primary', type: 'submit' }), extra)
  );
}

export function boardsScreen(context) {
  const { boards } = context.store.get();
  const add = values => {
    if (save(context, state => state.boards.push({ ...values, id: newId() }))) context.render();
  };
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Chapas'),
    h(
      'p',
      null,
      'As medidas que você costuma comprar. Elas preenchem o projeto novo; mudar aqui não altera projeto já salvo.'
    ),
    h(
      'ul',
      { class: 'list' },
      boards.map(board =>
        h(
          'li',
          null,
          h(
            'div',
            null,
            h('strong', null, board.name),
            h('br'),
            `${sizeText(board)} mm${board.price ? ` · ${brl(board.price)}` : ' · sem preço'}`
          ),
          linkButton('Editar', `#/chapa/${board.id}`, { 'aria-label': `Editar ${board.name}` })
        )
      )
    ),
    h('h2', null, 'Nova chapa'),
    boardForm({ board: { name: '', length: '', width: '', price: 0 }, submitLabel: 'Guardar chapa', onsave: add })
  );
}

export function boardScreen(context) {
  const board = context.store.get().boards.find(({ id }) => id === context.param);
  if (!board) return notFound();
  const onsave = values => {
    const change = state =>
      Object.assign(
        state.boards.find(({ id }) => id === board.id),
        values
      );
    if (save(context, change)) context.go('chapas');
  };
  const remove = async () => {
    const agreed = await confirmDialog({
      title: 'Excluir esta chapa?',
      text: `"${board.name}" sai da lista. Os projetos salvos não mudam.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    const change = state => (state.boards = state.boards.filter(({ id }) => id !== board.id));
    if (agreed && save(context, change)) context.go('chapas');
  };
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Editar chapa'),
    boardForm({
      board,
      submitLabel: 'Salvar',
      onsave,
      extra: [linkButton('Cancelar', '#/chapas'), button('Excluir chapa', remove, { kind: 'danger' })],
    })
  );
}
