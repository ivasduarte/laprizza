import { nextTransition } from '../../orders/progress/pizza-progress.js';
import { ViewerMode, ViewerStatus } from '../playback/kitchen-viewer-api.js';

/**
 * BCK17: rules of the operational mode of the 3D page, without React or requests.
 *
 * The page always starts in demonstration mode, which only plays or simulates pizzas. In
 * operational mode the staff confirm each transition of a real pizza. The events of the viewer are
 * simulated and are never used here.
 */
export const KitchenMode = Object.freeze({
  DEMONSTRATION: 'demonstration',
  OPERATIONAL: 'operational',
});

/** Why the operational mode cannot be used: kitchenConfig.viewer.operational.unavailable.<reason>. */
export const Unavailable = Object.freeze({
  LOADING: 'loading',
  FAILED: 'failed',
  NO_ACTIVE_PLAN: 'noActivePlan',
  NO_ACTIVE_KITCHEN: 'noActiveKitchen',
  NO_ASSEMBLY_LINE: 'noAssemblyLine',
  KITCHEN_REPLACED: 'kitchenReplaced',
  RESOURCES_CHANGED: 'resourcesChanged',
  OTHER_KITCHEN: 'otherKitchen',
});

/** Why a transition cannot be reported now: kitchenConfig.viewer.operational.blocked.<reason>. */
export const ReportingBlock = Object.freeze({
  NOT_LOADED: 'notLoaded',
  ACCELERATED: 'accelerated',
  PAUSED: 'paused',
  BLOCKED: 'blocked',
  /** The pizza queue on screen is old (WEB10). */
  NOT_CURRENT: 'notCurrent',
  UNAVAILABLE: 'unavailable',
});

const NORMAL_SPEED = 1;

const resourceVersion = (kitchen) =>
  kitchen.content?.resourceConfigVersion ?? 1;

/**
 * WEB10: why the Active plan cannot be executed in the active configuration. The back end makes the
 * same check (KITCHEN_CONFIGURATION_MISMATCH). The layout is not part of it: it does not change the
 * work.
 * @returns {string|null} A value of Unavailable that a new plan solves, or null.
 */
export function planMismatch(plan, activeKitchen) {
  const versions = plan.result?.versions;
  if (versions?.kitchenConfigurationId !== activeKitchen.id) {
    return Unavailable.KITCHEN_REPLACED;
  }
  return versions.resourceConfigVersion === resourceVersion(activeKitchen)
    ? null
    : Unavailable.RESOURCES_CHANGED;
}

/** The plan does not fit the active configuration: only a new plan allows the execution. */
export const needsReplanning = (unavailable) =>
  unavailable === Unavailable.KITCHEN_REPLACED ||
  unavailable === Unavailable.RESOURCES_CHANGED;

/** The kitchen on screen is no longer the active configuration, or has older resources. */
export const isSceneOutdated = (shown, activeKitchen) =>
  Boolean(shown && activeKitchen) &&
  (shown.id !== activeKitchen.id ||
    resourceVersion(shown) < resourceVersion(activeKitchen));

/**
 * WEB10: the active kitchen on screen is not what it is now, also when only its layout changed.
 * That does not stop the execution, so the scene is not loaded again by itself.
 */
export const isSceneStale = (shown, activeKitchen) =>
  isSceneOutdated(shown, activeKitchen) ||
  (shown?.content?.layoutVersion ?? 1) <
    (activeKitchen?.content?.layoutVersion ?? 1);

/**
 * @param {{isPending: boolean, isError: boolean, plan: object|null}} activePlan
 * @param {{isPending: boolean, error: object|null, data?: object}} activeKitchen - The active
 *   configuration, read again while the page is open.
 * @param {{kitchen: object|null, assemblyLine: object|null, planKitchenId?: string|null}} scene -
 *   What is on screen; `planKitchenId`: kitchen of the chosen plan, which the page keeps showing.
 * @returns {string|null} A value of Unavailable, or null when the mode can be used.
 */
export function unavailability(activePlan, activeKitchen, scene) {
  if (activeKitchen.error?.status === 404) return Unavailable.NO_ACTIVE_KITCHEN;
  if (activePlan.isError || activeKitchen.error) return Unavailable.FAILED;
  if (activePlan.isPending || activeKitchen.isPending) {
    return Unavailable.LOADING;
  }
  if (!activePlan.plan) return Unavailable.NO_ACTIVE_PLAN;
  const active = activeKitchen.data;
  const mismatch = planMismatch(activePlan.plan, active);
  if (mismatch) return mismatch;
  if (scene.planKitchenId && scene.planKitchenId !== active.id) {
    return Unavailable.OTHER_KITCHEN;
  }
  // An outdated scene is loaded again when the mode is entered.
  const line = isSceneOutdated(scene.kitchen, active)
    ? active.content?.assemblyLine
    : scene.assemblyLine;
  return line ? null : Unavailable.NO_ASSEMBLY_LINE;
}

/**
 * Reporting needs the Active plan on screen at normal speed. A plan that finished playing does not
 * block it: the real work is often later than the plan.
 *
 * @param {object|null} viewer - getState() of the viewer.
 * @param {string} [snapshotId] - Snapshot of the Active plan.
 * @returns {string|null} A value of ReportingBlock, or null when a transition can be reported.
 */
export function reportingBlock(viewer, snapshotId) {
  if (viewer?.status === ViewerStatus.BLOCKED) return ReportingBlock.BLOCKED;
  if (viewer?.status === ViewerStatus.UNAVAILABLE) {
    return ReportingBlock.UNAVAILABLE;
  }
  const showsPlan =
    viewer?.mode === ViewerMode.AI_PLAN &&
    Boolean(snapshotId) &&
    viewer.planId === snapshotId;
  if (!showsPlan) return ReportingBlock.NOT_LOADED;
  if (viewer.status === ViewerStatus.PAUSED) return ReportingBlock.PAUSED;
  if (viewer.speed !== NORMAL_SPEED) return ReportingBlock.ACCELERATED;
  return null;
}

const isCompleted = ({ execution, transition }) =>
  Number(Boolean(execution) && !transition);

/**
 * Pizzas of the operational panel, by arrival, with the completed ones last. They come only from
 * the pizza queue of the API, so a simulated pizza is never one of them. A completed pizza leaves
 * the panel when the queue is read again.
 *
 * @param {object[]} queue - Rows of GET /pizza-queue.
 * @param {Map<string, object>} executions - By work item id.
 * @param {object} plan - The Active plan.
 * @returns {{started: {row: object, execution?: object, transition: string|null}[],
 *   waiting: number}}
 */
export function operationalWork(queue, executions, plan) {
  const planned = new Set(
    (plan?.result?.activities ?? []).map(({ pizzaId }) => pizzaId)
  );
  const inPlan = ({ workItemId }) => planned.has(workItemId);
  const started = queue
    .filter(({ status }) => status === 'IN_PROGRESS')
    .map((row) => {
      const execution = executions.get(row.workItemId);
      return { row, execution, transition: nextTransition(execution) };
    })
    .filter(
      ({ row, execution, transition }) =>
        !execution || transition || inPlan(row)
    )
    .sort(
      (a, b) =>
        isCompleted(a) - isCompleted(b) ||
        a.row.acceptanceSeq - b.row.acceptanceSeq
    );
  const waiting = queue.filter(
    (row) => row.status === 'QUEUED' && inPlan(row)
  ).length;
  return { started, waiting };
}
