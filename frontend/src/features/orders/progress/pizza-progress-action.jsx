import { useTranslation } from 'react-i18next';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import { Transition, nextTransition } from './pizza-progress.js';

/**
 * BCK17: the only step that can be recorded next for a started pizza. It opens the confirmation.
 *
 * @param {Object} props
 * @param {object} props.row - Pizza of the queue.
 * @param {object} [props.execution] - Absent while it is being read.
 * @param {boolean} props.outsidePlan - The Active plan has no cooking for this pizza.
 * @param {boolean} props.disabled
 * @param {(target: {row: object, execution: object, transition: string}) => void} props.onOpen
 */
export default function PizzaProgressAction({
  row,
  execution,
  outsidePlan,
  disabled,
  onOpen,
}) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const transition = nextTransition(execution);
  if (!transition) return '—';
  if (transition === Transition.START_COOKING && outsidePlan) {
    return <span className="entity-hint">{t('orders.start.outsidePlan')}</span>;
  }
  const action = t(`orders.progress.action.${transition}`);
  return (
    <button
      type="button"
      className="small"
      aria-haspopup="dialog"
      aria-label={t('orders.progress.openFor', {
        action,
        sequence: row.acceptanceSeq,
        pizza: mt(row.item?.pizza?.name),
      })}
      disabled={disabled}
      onClick={() => onOpen({ row, execution, transition })}
    >
      {action}
    </button>
  );
}
