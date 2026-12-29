/**
 * Menu seed: the restaurant's full menu (price list of 22/12/2026).
 *
 *   npm run seed:menu -- --confirm
 *
 * - 3 sizes, 6 categories (5 of the menu + "Ingredientes"), the 14 EU allergens, 27 pizza
 *   ingredients (components priced per size), 51 menu products and the 18 predefined pizzas
 *   with their recipe and their own price per size (ADR-0062).
 * - Same rules as the AI01 demo seed (scripts/seed-ai01-demo.js): validated with the domain
 *   functions before writing, upsert by fixed _id in its own reserved range ("de02…"), never
 *   overwrites a record with the same name, reuses allergens that already exist.
 * - The doughs are stock controlled, with the dough units of each size: the AI calculates the
 *   preparation times with them. Each dough gets 50 units of stock, again on every run.
 * - Writes no scenarios.
 */
import { pathToFileURL } from 'node:url';
import { runSeed } from './seed-ai01-demo.js';

export const MENU_ID_PREFIX = 'de02';
export const MENU_SEED_FILE = new URL('../seed/menu.json', import.meta.url);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSeed({
    seedFile: MENU_SEED_FILE,
    idPrefix: MENU_ID_PREFIX,
    label: 'do menu',
    command: 'npm run seed:menu',
  }).catch((err) => {
    const code = err.code ? ` [${err.code}]` : '';
    console.error(`Seed do menu falhou${code}: ${err.message}`);
    process.exitCode = 1;
  });
}
