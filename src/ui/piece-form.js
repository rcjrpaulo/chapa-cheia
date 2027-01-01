// Form of a piece, used to add and to edit.
import { SIDES, pieceErrors } from '../domain/project.js';
import { h } from './kit/dom.js';
import { button, field, form, showErrors } from './kit/widgets.js';
import { mmField } from './mm-field.js';

const TURN_OPTIONS = [
  ['auto', 'Seguir o projeto'],
  ['yes', 'Pode girar'],
  ['no', 'Não pode girar'],
];
const SIDE_LABELS = {
  c1: 'C1 (comprimento)',
  c2: 'C2 (comprimento)',
  l1: 'L1 (largura)',
  l2: 'L2 (largura)',
};
export const NEW_PIECE = { name: '', length: '', width: '', quantity: 1, turn: 'auto', edges: {} };

function tapeFields({ edges }) {
  const box = h(
    'fieldset',
    { class: 'sides' },
    h('legend', null, 'Fita de borda: em quais lados?'),
    SIDES.map(side => field({ label: SIDE_LABELS[side], name: side, kind: 'checkbox', value: edges[side] }))
  );
  const all = () => {
    const controls = [...box.querySelectorAll('input')];
    const mark = controls.some(control => !control.checked);
    controls.forEach(control => (control.checked = mark));
  };
  box.append(button('Marcar ou desmarcar os 4 lados', all));
  return box;
}

/** `onsave(piece)` receives only valid pieces. */
export function pieceForm({ piece, submitLabel, onsave, extra }) {
  const submit = (values, element) => {
    if (!showErrors(element, pieceErrors(values))) return;
    const { name, length, width, quantity, turn } = values;
    onsave({
      name,
      length,
      width,
      quantity,
      turn,
      edges: Object.fromEntries(SIDES.map(side => [side, values[side]])),
    });
  };
  const hasOptions = piece.turn !== 'auto' || SIDES.some(side => piece.edges[side]);
  return form(
    { class: 'card piece-form', onsubmit: submit },
    field({ label: 'Peça', name: 'name', value: piece.name, maxlength: 60, placeholder: 'Ex.: porta' }),
    h(
      'div',
      { class: 'sizes' },
      mmField({ label: 'Comprimento', name: 'length', value: piece.length, placeholder: 'mm' }),
      mmField({ label: 'Largura', name: 'width', value: piece.width, placeholder: 'mm' }),
      field({ label: 'Quantas', name: 'quantity', kind: 'integer', value: piece.quantity })
    ),
    h(
      'details',
      { open: hasOptions },
      h('summary', null, 'Fita de borda e sentido'),
      tapeFields(piece),
      field({
        label: 'Girar a peça na chapa',
        name: 'turn',
        kind: 'select',
        value: piece.turn,
        options: TURN_OPTIONS,
        hint: 'Seguir o projeto: gira quando o material não tem veio.',
      })
    ),
    h('div', { class: 'actions' }, button(submitLabel, null, { kind: 'primary', type: 'submit' }), extra)
  );
}
