import { readFileSync } from 'node:fs';
import { waitingExample } from '../../support/schedule-example.js';
import { GUEST_PERMISSIONS, SESSIONS } from './sessions.js';

/**
 * BCK17: simulated back end that keeps the execution of one started pizza (BCK17) until
 * it is completed (BCK18), as the real one does.
 */

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
const example = waitingExample();
const lineContent = readJson(
  '../../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
);
const PIZZA = example.result.activities[0].pizzaId;
export const EXECUTION_ID = '507f1f77bcf86cd799439012';
const { ovenId, slot } = example.result.activities[0].cooking;
export const PLANNED_SLOT = { ovenId, slot };
const ELEMENT_OF = {
  'emp-1': 'counter-01',
  'emp-2': 'platform-01',
  'oven-1': 'oven-01',
  'oven-2': 'oven-02',
};
export const KITCHEN = {
  id: 'kc-demo',
  name: 'Demo kitchen',
  active: true,
  content: {
    dimensions: { width: 10, length: 10, height: 3 },
    resourceConfigVersion: 3,
    elements: [
      {
        id: 'oven-02',
        type: 'equipment',
        position: { x: 3, y: 0, z: 3 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
    ],
    assemblyLine: {
      configurationId: 'line-1',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    operationalResources:
      example.snapshot.kitchenConfiguration.operationalResources.map(
        (resource) => ({ ...resource, elementId: ELEMENT_OF[resource.id] })
      ),
  },
};
export const PLAN = {
  id: 'plan-1',
  status: 'ACTIVE',
  active: true,
  planVersion: 1,
  planOrigin: example.result.planOrigin,
  result: example.result,
  inputVersions: example.result.versions,
  input: { snapshot: example.snapshot },
};

export const staff = (permissions) => ({
  ...SESSIONS.EMPLOYEE,
  user: {
    ...SESSIONS.EMPLOYEE.user,
    permissions: [
      ...SESSIONS.EMPLOYEE.user.permissions,
      'kitchen:read',
      ...permissions,
    ],
  },
});
export const OPERATOR = staff([
  'orders:queue:read',
  'plans:read',
  'preparations:start',
  'preparations:progress',
]);

/** @returns {{writes: object[], state: object, recordElsewhere: Function}} The requests
 *   received, what to simulate next and an event recorded by someone else. */
export async function mockBackend(
  page,
  session,
  { plans = [PLAN], kitchen = KITCHEN } = {}
) {
  const writes = [];
  const accepted = new Set(); // keys: a refused request can be sent again
  /** `kitchen`: the active configuration; `plans`: the stored plans. Both can change later. */
  const state = {
    loseAnswer: false,
    refusal: null,
    reads: 0,
    plans,
    kitchen,
    /** Pizzas of the queue besides the started one, and the failure of its reads, if any. */
    waiting: [],
    queueFailure: null,
    queueReads: 0,
    /** The whole service answers 503, except the session. */
    down: false,
  };
  const at = '2026-12-10T10:00:00.000Z';
  const activity = (stage, resource) => ({
    stage,
    operationId: `${EXECUTION_ID}:${stage.toLowerCase()}`,
    status: 'PLANNED',
    resource,
    startedAt: null,
    endedAt: null,
  });
  const assembly = {
    ...activity('ASSEMBLY', { employeeId: 'emp-1' }),
    status: 'IN_PROGRESS',
    startedAt: at,
    planVersion: 1,
  };
  const cooking = activity('COOKING', null);
  const execution = {
    id: EXECUTION_ID,
    workItemId: PIZZA,
    planVersion: 1,
    activities: [assembly, cooking],
    completedAt: null,
  };
  const EVENTS = {
    'assembly/end': () =>
      Object.assign(assembly, { status: 'COMPLETED', endedAt: at }),
    'cooking/start': ({ ovenId, slot }) =>
      Object.assign(cooking, {
        status: 'IN_PROGRESS',
        startedAt: at,
        resource: { ovenId, slot },
      }),
    'cooking/end': () =>
      Object.assign(cooking, { status: 'COMPLETED', endedAt: at }),
    complete: () => Object.assign(execution, { completedAt: at }),
  };

  await page.route('**/api/v2/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v2', '');
    const json = (body, status = 200) => route.fulfill({ status, json: body });
    if (state.down && !path.startsWith('/auth/')) {
      return json({ error: { status: 503, code: 'UNAVAILABLE' } }, 503);
    }
    if (request.method() === 'POST' && !path.startsWith('/auth/')) {
      const key = request.headers()['idempotency-key'];
      const event = path.replace(`/pizza-queue/${PIZZA}/`, '');
      writes.push({ event, key, body: request.postDataJSON() });
      if (state.refusal) {
        const code = state.refusal;
        state.refusal = null;
        return json({ error: { status: 409, code } }, 409);
      }
      if (!accepted.has(key)) EVENTS[event](request.postDataJSON());
      accepted.add(key);
      if (state.loseAnswer) {
        state.loseAnswer = false;
        return route.abort('connectionreset');
      }
      return json(execution);
    }
    switch (path) {
      case '/health':
        return json({ status: 'ok' });
      case '/auth/guest-permissions':
        return json({ permissions: GUEST_PERMISSIONS });
      case '/auth/refresh':
        return json(session);
      case '/auth/me':
        return json(session.user);
      case '/kitchen-configurations/active':
      case `/kitchen-configurations/${state.kitchen.id}`:
        return json(state.kitchen);
      case '/assembly-line-configurations/line-1':
        return json({ id: 'line-1', name: 'Line', content: lineContent });
      case '/preparation-plans':
        return json(state.plans);
      case '/pizza-queue':
        state.queueReads += 1;
        if (state.queueFailure) {
          const { status, code } = state.queueFailure;
          return json({ error: { status, code } }, status);
        }
        // BCK18: a completed pizza leaves the queue.
        if (execution.completedAt) return json([]);
        return json([
          {
            workItemId: PIZZA,
            acceptanceSeq: 1,
            status: 'IN_PROGRESS',
            order: { id: 'order-1' },
            group: { id: 'order-1' },
            item: { pizza: { name: 'Margherita' }, size: { name: 'M' } },
          },
          ...state.waiting,
        ]);
      case `/pizza-queue/${PIZZA}/execution`:
        state.reads += 1;
        return json(execution);
      default: {
        const plan = state.plans.find(
          ({ id }) => path === `/preparation-plans/${id}`
        );
        if (plan) return json(plan);
        return json({ error: { status: 404, code: 'NOT_FOUND' } }, 404);
      }
    }
  });
  /** Someone else records the event, without a request of this page. */
  const recordElsewhere = (event, body) => EVENTS[event](body);
  return { writes, state, recordElsewhere };
}
