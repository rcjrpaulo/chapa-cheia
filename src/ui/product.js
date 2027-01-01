// What startApp() needs to know about this product: state, limits, navigation and screens.
import { LIMITS, LIMITS_TEXT, parseState } from '../domain/project.js';
import { boardScreen, boardsScreen } from './screens/boards.js';
import { pasteScreen } from './screens/paste.js';
import { planScreen } from './screens/plan.js';
import { pieceScreen, projectScreen } from './screens/project.js';
import { projectFormScreen } from './screens/project-form.js';
import { projectsScreen } from './screens/projects.js';

export const product = {
  parse: parseState,
  limits: LIMITS,
  limitsText: LIMITS_TEXT,
  nav: [
    ['', 'Projetos'],
    ['chapas', 'Chapas'],
  ],
  sections: { novo: '', dados: '', projeto: '', peca: '', colar: '', plano: '', chapa: 'chapas' },
  screens: {
    '': projectsScreen,
    novo: projectFormScreen,
    dados: projectFormScreen,
    projeto: projectScreen,
    peca: pieceScreen,
    colar: pasteScreen,
    plano: planScreen,
    chapas: boardsScreen,
    chapa: boardScreen,
  },
};
