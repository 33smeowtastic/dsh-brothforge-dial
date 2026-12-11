export const name = 'brothforge-dsh-dial';
import {activateShell} from './dist/workshop-shell/activate.js';
export {inject} from './dist/workshop-shell/activate.js';

export function apply(ctx) {
  activateShell(ctx, '@brothforge/dsh-dial');
}
