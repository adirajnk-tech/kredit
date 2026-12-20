import type { AppContext } from '../../../application/context.js';

export const listCategories = (ctx: AppContext) => ctx.repos.categories.listActive();
