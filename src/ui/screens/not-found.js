// Shown when the address points to something that was deleted.
import { h } from '../kit/dom.js';
import { emptyState, linkButton } from '../kit/widgets.js';

export const notFound = () =>
  h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Não encontrado'),
    emptyState(
      'Este registro não existe mais',
      'Ele pode ter sido excluído neste aparelho.',
      linkButton('Ver projetos', '#/', { kind: 'primary' })
    )
  );
