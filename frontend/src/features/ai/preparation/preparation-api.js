import { api } from '../../../shared/api/index.js';
import { comparisonTimeoutMs } from './comparison-model.js';
import { generationTimeoutMs } from './preparation-model.js';

export const preparationKeys = Object.freeze({
  all: ['ai', 'preparation'],
  queue: ['ai', 'preparation', 'queue'],
  missingWork: ['ai', 'preparation', 'missing-work'],
  kitchen: ['ai', 'preparation', 'kitchen'],
});

const silent = (signal) => ({ signal, feedback: 'silent' });

/**
 * WEB11: planning inputs and plan generation (BCK12, BCK13, BCK14). The browser never talks to
 * the AI service: the back end reads the queue and the kitchen again when it calculates.
 * Failures are explained inline by the panel.
 */
export const preparationApi = {
  queue: (signal) =>
    api.get('/pizza-queue', { ...silent(signal), query: { status: 'QUEUED' } }),
  missingWork: (signal) =>
    api.get('/preparation-plans/missing-work', silent(signal)),
  /** The active kitchen as the planner receives it, with the timing rules in force (or null). */
  kitchen: async (signal) =>
    (await api.get('/ai-data/snapshot', silent(signal)))
      ?.kitchenConfiguration ?? null,
  /** Creates a PROPOSED plan. Never saves or activates it, nor changes orders or stock. */
  generate: (body, key, signal) =>
    api.post('/preparation-plans', body, {
      ...silent(signal),
      headers: { 'Idempotency-Key': key },
      timeoutMs: generationTimeoutMs(body),
    }),
  /** AI12.14: the plans of several methods with the same data. Nothing is stored. */
  compare: (body, signal) =>
    api.post('/planning/schedule/comparison', body, {
      ...silent(signal),
      timeoutMs: comparisonTimeoutMs(body),
    }),
};
