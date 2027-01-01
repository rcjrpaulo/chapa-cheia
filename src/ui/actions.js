// What the screens do with the stored projects.
import { toast } from './kit/widgets.js';

/** Saves and tells the person when the device refuses. Returns whether it was saved. */
export function save(context, change) {
  const saved = context.store.update(change);
  if (!saved) toast('O aparelho não deixou salvar. Libere espaço e tente de novo.');
  return saved;
}

export const findProject = (state, id) => state.projects.find(project => project.id === id);

/** Changes one project of the store. */
export const saveProject = (context, id, change) => save(context, state => change(findProject(state, id)));
