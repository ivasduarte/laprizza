/**
 * Constants of the shared planning contract played by the viewer (VIS08).
 * Shape reference: ai-scheduling/fixtures/schedule-example.json (`result`).
 * The contract is checked at runtime by the plan validator (VIS08.2).
 */

export const SUPPORTED_CONTRACT_VERSIONS = Object.freeze(['1.1']);
export const CONTRACT_TIME_UNIT = 'seconds';
export const RESULT_STATUS_OK = 'ok';

export const ResourceType = Object.freeze({
  ASSEMBLY_EMPLOYEE: 'ASSEMBLY_EMPLOYEE',
  OVEN: 'OVEN',
});

/** The two activities of a pizza, in precedence order (AI07). */
export const ActivityKind = Object.freeze({
  ASSEMBLY: 'assembly',
  COOKING: 'cooking',
});

export const ActivityState = Object.freeze({
  PLANNED: 'planned',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
});

/** Component timingRole (BCK13); each role maps to one robotic arm. */
export const ComponentRole = Object.freeze({
  DOUGH: 'DOUGH',
  SAUCE: 'SAUCE',
  CHEESE: 'CHEESE',
  TOPPING: 'TOPPING',
});
