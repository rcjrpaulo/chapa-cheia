// First screen: the saved projects.
import { newId, plural } from '../../core/text.js';
import { LIMITS_TEXT, countUnits, sampleProject } from '../../domain/project.js';
import { sizeText } from '../../domain/plan.js';
import { save } from '../actions.js';
import { limitNotice } from '../kit/app.js';
import { h } from '../kit/dom.js';
import { button, emptyState, linkButton } from '../kit/widgets.js';

const card = project =>
  h(
    'li',
    null,
    h(
      'a',
      { class: 'project-link', href: `#/projeto/${project.id}` },
      h('strong', null, project.name),
      h('span', null, `${plural(countUnits(project), 'peça', 'peças')} · chapa ${sizeText(project)} mm`)
    )
  );

export function projectsScreen(context) {
  const { projects } = context.store.get();
  const openSample = () => {
    const id = newId();
    if (save(context, state => state.projects.push({ ...sampleProject(), id }))) context.go(`plano/${id}`);
  };
  const create = linkButton('Novo projeto', '#/novo', { kind: 'primary' });
  if (!projects.length)
    return h(
      'div',
      { class: 'screen' },
      h('h1', null, 'Projetos'),
      emptyState(
        'Comece pelo primeiro móvel',
        'Diga a medida da chapa, liste as peças e veja quantas chapas comprar e como cortar cada uma.',
        h('div', { class: 'actions centered' }, create, button('Ver com um exemplo', openSample))
      )
    );
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Projetos'),
    context.plan.canAdd('projects', projects.length)
      ? h('div', { class: 'actions' }, create)
      : limitNotice(context, LIMITS_TEXT),
    h('ul', { class: 'list' }, [...projects].reverse().map(card))
  );
}
