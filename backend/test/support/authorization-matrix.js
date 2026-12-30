/**
 * Expected access per route (AA05), written by hand from Table 1 — never derived from
 * domain/auth/permissions.domain.js, so a wrong permission on a route makes the tests fail.
 *
 * Each row: [method, route pattern relative to the API version prefix, who may use it].
 * "Who" lists base roles (GUEST = no session) or AUTHENTICATED (any user with a session).
 * Multi-role and no-role personas are checked with the rules: union of the roles, and every
 * authenticated user also has the Guest permissions.
 *
 * Adding a role = adding it to the rows it may use.
 */
export const GUEST = 'GUEST';
export const ADMINISTRATOR = 'ADMINISTRATOR';
export const CUSTOMER = 'CUSTOMER';
export const EMPLOYEE = 'EMPLOYEE';
export const MANAGER = 'MANAGER';
export const AUTHENTICATED = 'AUTHENTICATED';

const PUBLIC = [GUEST, CUSTOMER, EMPLOYEE, MANAGER];
const STAFF = [EMPLOYEE, MANAGER];
const MANAGER_ONLY = [MANAGER];
// Table 1: "Administrator - Manage website user accounts, activation invitations, roles" (AA06)
const ADMINISTRATOR_ONLY = [ADMINISTRATOR];

export const AUTHORIZATION_MATRIX = Object.freeze([
  // Session (any authenticated user, whatever the roles)
  ['GET', '/auth/me', AUTHENTICATED],
  ['POST', '/auth/logout', AUTHENTICATED],
  ['POST', '/auth/logout-all', AUTHENTICATED],
  ['POST', '/auth/password/change', AUTHENTICATED],

  // Public catalogue, with the allergens of each product (Table 1: Guest)
  ['GET', '/catalogue', PUBLIC],
  ['GET', '/catalogue/:id', PUBLIC],
  // Allergen management: MANAGER only (Table 1: "Manage ... allergens")
  ['GET', '/allergens', MANAGER_ONLY],
  ['GET', '/allergens/:id', MANAGER_ONLY],
  ['GET', '/allergens/name/:name', MANAGER_ONLY],
  ['POST', '/allergens', MANAGER_ONLY],
  ['PUT', '/allergens/:id', MANAGER_ONLY],

  // Products and pizza configuration: staff consult, manager manages
  ['GET', '/products', STAFF],
  ['GET', '/products/:id', STAFF],
  ['POST', '/products', MANAGER_ONLY],
  ['PATCH', '/products/:id', MANAGER_ONLY],
  ['GET', '/products/:productId/size-configurations', STAFF],
  ['GET', '/products/:productId/size-configurations/:sizeId', STAFF],
  ['POST', '/products/:productId/size-configurations', MANAGER_ONLY],
  ['PUT', '/products/:productId/size-configurations/:sizeId', MANAGER_ONLY],
  ['DELETE', '/products/:productId/size-configurations/:sizeId', MANAGER_ONLY],
  ['GET', '/product-categories', STAFF],
  ['GET', '/product-categories/:id', STAFF],
  ['POST', '/product-categories', MANAGER_ONLY],
  ['PUT', '/product-categories/:id', MANAGER_ONLY],
  ['DELETE', '/product-categories/:id', MANAGER_ONLY],
  ['GET', '/pizza-size', STAFF],
  ['GET', '/pizza-size/:id', STAFF],
  ['POST', '/pizza-size', MANAGER_ONLY],
  ['PATCH', '/pizza-size/:id', MANAGER_ONLY],
  ['GET', '/pizza-component-type', STAFF],
  ['GET', '/pizza-component-type/:id', STAFF],
  ['POST', '/pizza-component-type', MANAGER_ONLY],
  ['PUT', '/pizza-component-type/:id', MANAGER_ONLY],
  ['DELETE', '/pizza-component-type/:id', MANAGER_ONLY],
  ['GET', '/predefined-pizzas', STAFF],
  ['GET', '/predefined-pizzas/:id', STAFF],
  ['GET', '/predefined-pizzas/name/:name', STAFF],
  ['POST', '/predefined-pizzas', MANAGER_ONLY],
  ['PUT', '/predefined-pizzas/:id', MANAGER_ONLY],

  // BCK12/AA08: Guests and Customers quote and submit their own orders (submission = confirmation).
  // GET /orders/:id is open to the Guest permission; the service only answers the owner, the
  // guest holding the order token or the staff (otherwise 404).
  ['GET', '/orders/menu', PUBLIC],
  ['POST', '/orders/quote', PUBLIC],
  ['POST', '/orders', PUBLIC],
  ['GET', '/orders/mine', AUTHENTICATED],
  ['GET', '/orders/:id', PUBLIC],
  // Internal order views and the pizza preparation feed: staff only (no Guests).
  ['GET', '/orders', STAFF],
  ['GET', '/pizza-queue', STAFF],
  ['POST', '/pizza-queue/:workItemId/start', STAFF],
  // BCK17: staff record the progress of a started pizza and read its current execution.
  ['GET', '/pizza-queue/:workItemId/execution', STAFF],
  ['POST', '/pizza-queue/:workItemId/assembly/end', STAFF],
  ['POST', '/pizza-queue/:workItemId/cooking/start', STAFF],
  ['POST', '/pizza-queue/:workItemId/cooking/end', STAFF],
  // BCK18: staff complete a cooked pizza; only the Manager reads the execution history and
  // corrects a completed execution.
  ['POST', '/pizza-queue/:workItemId/complete', STAFF],
  ['GET', '/preparation-executions', MANAGER_ONLY],
  ['GET', '/preparation-executions/:executionId', MANAGER_ONLY],
  ['POST', '/preparation-executions/:executionId/corrections', MANAGER_ONLY],

  // BCK14: staff consult the preparation plans; only the Manager generates, saves and
  // activates them.
  ['GET', '/preparation-plans', STAFF],
  ['POST', '/preparation-plans', MANAGER_ONLY],
  // BCK14 (D10): only the Manager reads and changes the automatic generation option.
  ['GET', '/preparation-plans/automatic-generation', MANAGER_ONLY],
  ['PUT', '/preparation-plans/automatic-generation', MANAGER_ONLY],
  ['GET', '/preparation-plans/planning-alert', MANAGER_ONLY],
  // AI08 / VIS10: special pizza simulation, nothing is stored.
  ['POST', '/preparation-plans/special-pizza-simulations', MANAGER_ONLY],
  ['GET', '/preparation-plans/:id', STAFF],
  ['POST', '/preparation-plans/:id/save', MANAGER_ONLY],
  ['POST', '/preparation-plans/:id/activate', MANAGER_ONLY],
  // BCK15: staff consult the missing work and the amendments; only the Manager previews and
  // confirms them.
  ['GET', '/preparation-plans/missing-work', STAFF],
  ['GET', '/preparation-plans/amendments', STAFF],
  ['POST', '/preparation-plans/amendments', MANAGER_ONLY],
  ['GET', '/preparation-plans/amendments/:amendmentId', STAFF],
  ['POST', '/preparation-plans/amendments/:amendmentId/confirm', MANAGER_ONLY],

  // Stock: staff read, changes require the manager role
  ['GET', '/stock', STAFF],
  ['GET', '/stock/:productId', STAFF],
  ['PATCH', '/stock/:productId', MANAGER_ONLY],

  // Customers: the manager manages them; a customer only reads their own record
  ['GET', '/customers', MANAGER_ONLY],
  ['GET', '/customers/:id', MANAGER_ONLY],
  ['POST', '/customers', MANAGER_ONLY],
  ['PATCH', '/customers/:id', MANAGER_ONLY],
  ['GET', '/customers/me', [CUSTOMER]],
  ['POST', '/customers/me', [CUSTOMER]],
  ['PATCH', '/customers/me', [CUSTOMER]],

  // Kitchen viewer and configurations: read by the staff (Table 1), changed by the MANAGER only
  ['GET', '/kitchen-configurations', STAFF],
  ['GET', '/kitchen-configurations/active', STAFF],
  ['GET', '/kitchen-configurations/:id', STAFF],
  ['POST', '/kitchen-configurations', MANAGER_ONLY],
  ['POST', '/kitchen-configurations/validate', MANAGER_ONLY],
  ['POST', '/kitchen-configurations/:id/availability-changes', MANAGER_ONLY],
  ['PATCH', '/kitchen-configurations/:id', MANAGER_ONLY],
  ['DELETE', '/kitchen-configurations/:id', MANAGER_ONLY],
  ['PATCH', '/kitchen-configurations/:id/activate', MANAGER_ONLY],
  ['GET', '/assembly-line-configurations', STAFF],
  ['GET', '/assembly-line-configurations/:id', STAFF],
  ['POST', '/assembly-line-configurations', MANAGER_ONLY],
  ['POST', '/assembly-line-configurations/validate', MANAGER_ONLY],
  ['PATCH', '/assembly-line-configurations/:id', MANAGER_ONLY],
  ['DELETE', '/assembly-line-configurations/:id', MANAGER_ONLY],

  // Planning: forecasts, supplier scenarios and BOM/Requirements Planning data
  ['GET', '/forecasts', MANAGER_ONLY],
  ['GET', '/forecasts/:id', MANAGER_ONLY],
  ['POST', '/forecasts', MANAGER_ONLY],
  ['PUT', '/forecasts/:id', MANAGER_ONLY],
  ['POST', '/planning/bom', MANAGER_ONLY],
  ['POST', '/planning/requirements', MANAGER_ONLY],
  ['POST', '/planning/schedule', MANAGER_ONLY],
  ['POST', '/planning/schedule/comparison', MANAGER_ONLY],
  ['GET', '/planning/runs', MANAGER_ONLY],
  ['GET', '/planning/runs/:id', MANAGER_ONLY],
  ['GET', '/supplier-scenarios', MANAGER_ONLY],
  ['GET', '/supplier-scenarios/:id', MANAGER_ONLY],
  ['POST', '/supplier-scenarios', MANAGER_ONLY],
  ['POST', '/supplier-scenarios/validate', MANAGER_ONLY],
  ['PUT', '/supplier-scenarios/:id', MANAGER_ONLY],
  ['GET', '/ai-data/snapshot', MANAGER_ONLY],
  ['GET', '/ai-data/products/export', MANAGER_ONLY],

  // Shared documents (SYS04): every authenticated role reads; only administrators write
  ['GET', '/shared-resources', [CUSTOMER, EMPLOYEE, MANAGER, ADMINISTRATOR]],
  ['GET', '/shared-resources/:name', [CUSTOMER, EMPLOYEE, MANAGER, ADMINISTRATOR]],
  ['PUT', '/shared-resources/:name', ADMINISTRATOR_ONLY],
  ['DELETE', '/shared-resources/:name', ADMINISTRATOR_ONLY],

  // GDP04: reading the Privacy Policy is public (see PUBLIC_ENTRY_POINTS); the Manager publishes.
  ['POST', '/privacy-policy/versions', MANAGER_ONLY],

  // User administration: ADMINISTRATOR only (AA06). The Manager no longer manages users.
  ['GET', '/users', ADMINISTRATOR_ONLY],
  ['GET', '/users/assignable-roles', ADMINISTRATOR_ONLY],
  ['GET', '/users/:id', ADMINISTRATOR_ONLY],
  ['POST', '/users', ADMINISTRATOR_ONLY],
  ['PATCH', '/users/:id', ADMINISTRATOR_ONLY],
  ['PUT', '/users/:id/roles/:role', ADMINISTRATOR_ONLY],
  ['DELETE', '/users/:id/roles/:role', ADMINISTRATOR_ONLY],
  ['GET', '/users/:id/role-history', ADMINISTRATOR_ONLY],
  ['POST', '/users/:id/invitation', ADMINISTRATOR_ONLY],
]);

/**
 * Unguarded routes on purpose: system probes and the authentication entry points (Table 1:
 * "access the local and external authentication entry points").
 */
export const PUBLIC_ENTRY_POINTS = Object.freeze([
  ['GET', '/health'],
  ['GET', '/version'],
  ['GET', '/openapi.json'],
  ['GET', '/auth/guest-permissions'],
  ['POST', '/auth/login'],
  ['POST', '/auth/refresh'],
  ['POST', '/auth/password/forgot'],
  ['POST', '/auth/password/reset'],
  // Local sign-up: a Guest creates their own (inactive) Customer account.
  ['POST', '/auth/register'],
  // AA07: the account is not active yet, so activation cannot require a session.
  ['POST', '/auth/activation/inspect'],
  ['POST', '/auth/activation/local'],
  // GDP04: the Privacy Policy and its history are readable before and after the login.
  ['GET', '/privacy-policy'],
  ['GET', '/privacy-policy/versions'],
  ['GET', '/privacy-policy/versions/:version'],
]);

/** Sample values for route parameters (well-formed ids that do not exist). */
const SAMPLE_PARAMS = { role: 'EMPLOYEE', name: 'manual.txt' };
const SAMPLE_ID = 'abcdef0000000000000000aa';

/** Concrete path for a route pattern, e.g. "/customers/:id" -> "/customers/abcdef...". */
export function samplePath(pattern) {
  return pattern.replace(/:([A-Za-z]+)/g, (_match, param) => SAMPLE_PARAMS[param] ?? SAMPLE_ID);
}

/**
 * Whether a persona (its roles; null for Guest) may use a route with the given access rule.
 * Union of the roles; every authenticated user also has the Guest permissions.
 */
export function isAllowed(access, roles) {
  if (roles === null) return access !== AUTHENTICATED && access.includes(GUEST);
  if (access === AUTHENTICATED) return true;
  return access.includes(GUEST) || roles.some((role) => access.includes(role));
}
