import { useTranslation } from 'react-i18next';
import { formatDateTime } from '../order-format.js';
import {
  Transition,
  activitiesOf,
  nextTransition,
  planDelay,
} from './pizza-progress.js';

/** The transition that comes next tells which activity describes the pizza now. */
function currentActivity(execution) {
  const { assembly, cooking } = activitiesOf(execution);
  const transition = nextTransition(execution);
  const inAssembly =
    transition === Transition.END_ASSEMBLY ||
    transition === Transition.START_COOKING;
  return inAssembly ? assembly : cooking;
}

/**
 * BCK17: current activity of a started pizza and its delay against the plan.
 * @param {Object} props
 * @param {object} [props.execution] - Absent while it is being read.
 * @param {boolean} props.failed - The execution could not be read.
 * @param {object|null} [props.plan] - The Active plan.
 */
export default function PizzaProgressState({ execution, failed, plan }) {
  const { t, i18n } = useTranslation();
  if (!execution) return failed ? t('entity.loadFailed') : t('layout.loading');

  const { startedAt, endedAt, resource } = currentActivity(execution);
  const delay = planDelay(execution, plan);
  return (
    <>
      {t(`orders.progress.state.${nextTransition(execution) ?? 'completed'}`, {
        time: formatDateTime(
          execution.completedAt ?? endedAt ?? startedAt,
          i18n.language
        ),
        employee: resource?.employeeId,
        oven: resource?.ovenId,
        slot: resource?.slot,
      })}
      {delay && (
        <div className="entity-hint">
          {t(`orders.progress.delay.${delay.event}.${delay.kind}`, {
            minutes: delay.minutes,
          })}
        </div>
      )}
    </>
  );
}
