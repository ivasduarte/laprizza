import { api } from '../../../shared/api/index.js';
import { generationTimeoutMs } from '../../ai/preparation/preparation-model.js';

export const planKeys = Object.freeze({
  list: ['preparation-plans', 'list'],
  plan: (id) => ['preparation-plans', 'plan', id],
  kitchen: (id) => ['preparation-plans', 'kitchen', id],
  line: (id) => ['preparation-plans', 'assembly-line', id],
  menu: ['preparation-plans', 'special-pizza-menu'],
  activeKitchen: ['preparation-plans', 'active-kitchen'],
});

/** How often the page checks that the plan on screen, and its kitchen, are still current. */
export const PLAN_REFRESH_MS = 15_000;

const silent = (signal) => ({ signal, feedback: 'silent' });

/** Saved and proposed plans (BCK14, `plans:read`). Failures are explained inline. */
export const plansApi = {
  list: (signal) => api.get('/preparation-plans', silent(signal)),
  get: (id, signal) =>
    api.get(`/preparation-plans/${encodeURIComponent(id)}`, silent(signal)),
  /** Kitchen configuration of a plan, as it is now (`kitchen:read`). */
  getKitchen: (id, signal) =>
    api.get(
      `/kitchen-configurations/${encodeURIComponent(id)}`,
      silent(signal)
    ),
  /** Active kitchen configuration (`kitchen:read`); null when none is active. */
  getActiveKitchen: async (signal) => {
    try {
      return await api.get('/kitchen-configurations/active', silent(signal));
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  },
  /** Assembly line of a plan whose kitchen has another one now (`kitchen:read`). */
  getLine: (id, signal) =>
    api.get(
      `/assembly-line-configurations/${encodeURIComponent(id)}`,
      silent(signal)
    ),
  /** Pizzas and sizes that can be ordered now: the same ones that can be simulated. */
  menu: (signal) => api.get('/orders/menu', silent(signal)),
  /** Plan with one more, synthetic, pizza (AI08). Nothing is stored: no order, plan or stock. */
  simulate: (body, signal) =>
    api.post('/preparation-plans/special-pizza-simulations', body, {
      ...silent(signal),
      timeoutMs: generationTimeoutMs({
        algorithm: { parameters: body.algorithm?.parameters ?? {} },
      }),
    }),
};
