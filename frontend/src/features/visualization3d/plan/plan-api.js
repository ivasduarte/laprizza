import { api } from '../../../shared/api/index.js';

export const planKeys = Object.freeze({
  list: ['preparation-plans', 'list'],
  plan: (id) => ['preparation-plans', 'plan', id],
  kitchen: (id) => ['preparation-plans', 'kitchen', id],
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
};
