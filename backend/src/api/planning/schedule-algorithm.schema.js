import Joi from 'joi';
import {
  DEFAULT_MAX_EVALUATIONS,
  DEFAULT_TIME_LIMIT_SECONDS,
  MAX_EVALUATIONS,
  SCHEDULE_ALGORITHMS,
  ScheduleAlgorithm,
} from '../../application/planning/schedule-algorithms.js';

/**
 * Allow-list of the algorithms and of the parameters of each one, for the three routes that
 * calculate a plan (proposal, generation, amendment).
 * @param {Joi.NumberSchema} timeLimitSeconds - Each route has its own limit.
 */
export function scheduleAlgorithmSchema(timeLimitSeconds) {
  return Joi.object({
    name: Joi.string()
      .valid(...SCHEDULE_ALGORITHMS)
      .required(),
    parameters: Joi.when('name', {
      switch: [
        {
          is: ScheduleAlgorithm.EXHAUSTIVE,
          then: Joi.object({ timeLimitSeconds }).default({}),
        },
        {
          is: ScheduleAlgorithm.INSERTION_LOCAL_SEARCH,
          then: Joi.object({
            timeLimitSeconds,
            maxEvaluations: Joi.number().integer().min(1).max(MAX_EVALUATIONS),
          }).default({}),
        },
      ],
      otherwise: Joi.object({}).default({}),
    }),
  });
}

/** OpenAPI of the same fields. */
export const algorithmNameOpenApi = {
  type: 'string',
  enum: [...SCHEDULE_ALGORITHMS],
  description:
    'baseline: pizzas in acceptance order, decoded once. exhaustive: every permutation with the same decoder, best under that decoder, only for a few pizzas. constructive: table-priority rule, decoded once. insertion-local-search: best insertion, then swaps and moves, within a budget.',
};

/** @param {{type: 'number'|'integer', maximum: number}} timeLimit - As in the route. */
export const algorithmParametersOpenApi = ({ type, maximum }) => ({
  type: 'object',
  additionalProperties: false,
  description:
    'baseline and constructive take no parameters; exhaustive accepts timeLimitSeconds; insertion-local-search accepts timeLimitSeconds and maxEvaluations, and stops at the first one to end.',
  properties: {
    timeLimitSeconds: {
      type,
      minimum: 1,
      maximum,
      default: DEFAULT_TIME_LIMIT_SECONDS,
      description: 'exhaustive and insertion-local-search: time budget of the search.',
    },
    maxEvaluations: {
      type: 'integer',
      minimum: 1,
      maximum: MAX_EVALUATIONS,
      default: DEFAULT_MAX_EVALUATIONS,
      description: 'insertion-local-search only: sequences evaluated at most.',
    },
  },
});
