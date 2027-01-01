// Field for a measure. The shared number field writes "2.750"; in a workshop it is "2750".
import { mmText } from '../domain/plan.js';
import { field } from './kit/widgets.js';

export const mmField = ({ value = '', ...props }) =>
  field({ ...props, kind: 'number', value: typeof value === 'number' ? mmText(value) : value });
