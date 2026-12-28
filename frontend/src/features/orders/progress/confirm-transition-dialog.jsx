import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  postPizzaQueueWorkItemIdAssemblyEnd,
  postPizzaQueueWorkItemIdComplete,
  postPizzaQueueWorkItemIdCookingEnd,
  postPizzaQueueWorkItemIdCookingStart,
} from '../../../api/generated/orders/orders';
import { useGetKitchenConfigurationsActive } from '../../../api/generated/default/default';
import { makeIdFor } from '../../../shared/forms/field-props.js';
import { useSubmit } from '../../../shared/forms/use-submit.js';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import QueryState from '../../../shared/ui/entity/query-state.jsx';
import FormErrors from '../../../shared/ui/feedback/form-errors.jsx';
import {
  Transition,
  activitiesOf,
  isSameSlot,
  ovenSlots,
  requestTransition,
  transitionErrorKey,
} from './pizza-progress.js';

const idFor = makeIdFor('confirm-transition');

const PROGRESS_API = Object.freeze({
  [Transition.END_ASSEMBLY]: postPizzaQueueWorkItemIdAssemblyEnd,
  [Transition.START_COOKING]: postPizzaQueueWorkItemIdCookingStart,
  [Transition.END_COOKING]: postPizzaQueueWorkItemIdCookingEnd,
  [Transition.COMPLETE]: postPizzaQueueWorkItemIdComplete,
});

/**
 * BCK17, BCK18: the user confirms one transition of one pizza. Mount it to open it.
 *
 * @param {Object} props
 * @param {object} props.row - Pizza of the queue.
 * @param {object} props.execution
 * @param {string} props.transition
 * @param {{ovenId: string, slot: number}|null} props.planned - Oven slot of the Active plan.
 * @param {string|null} [props.blockedText] - Why nothing can be reported now.
 * @param {(target: object) => string} props.keyOf - Idempotency-Key of the transition.
 * @param {(execution: object, transition: string) => void} props.onRecorded
 * @param {() => void} props.onFailed - The execution may have changed: read it again.
 * @param {() => void} props.onClose
 */
export default function ConfirmTransitionDialog({
  row,
  execution,
  transition,
  planned,
  blockedText = null,
  keyOf,
  onRecorded,
  onFailed,
  onClose,
}) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const dialogRef = useRef(null);
  const { submit, submitting, error } = useSubmit();
  const choosesSlot = transition === Transition.START_COOKING;
  const kitchen = useGetKitchenConfigurationsActive({
    query: { enabled: choosesSlot },
  });
  const slots = choosesSlot ? ovenSlots(kitchen.data) : [];
  const [choice, setChoice] = useState(null);
  const target =
    choice === null
      ? slots.find((slot) => isSameSlot(slot, planned))
      : slots[Number(choice)];
  const used = activitiesOf(execution).cooking?.resource;
  const errorKey = transitionErrorKey(error);
  const slotText = ({ ovenId, slot }) =>
    t('orders.progress.slot', { oven: ovenId, slot });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // The browser returns the focus to the button only when the dialog is closed, not unmounted.
  const close = () => dialogRef.current?.close();

  async function confirm(event) {
    event.preventDefault();
    if (blockedText || (choosesSlot && !target)) return;
    const command = { transition, executionId: execution.id, ...target };
    const result = await submit(() =>
      requestTransition(PROGRESS_API, {
        ...command,
        workItemId: row.workItemId,
        idempotencyKey: keyOf(command),
      })
    );
    if (result.ok) {
      close(); // first: it gives the focus back to the page
      onRecorded(result.value, transition);
    } else if (!result.skipped) {
      onFailed();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby={idFor('title')}
      onCancel={(event) => {
        if (submitting) event.preventDefault();
      }}
      onClose={onClose}
    >
      <div className="confirm-dialog-body">
        <h2 id={idFor('title')}>{t(`orders.progress.action.${transition}`)}</h2>
        <p>
          <strong>{mt(row.item?.pizza?.name)}</strong> —{' '}
          {mt(row.item?.size?.name)}
          <br />
          <code>{row.workItemId}</code>
          {used && (
            <>
              <br />
              {slotText(used)}
            </>
          )}
        </p>
        {errorKey ? (
          <p className="message message-error" role="alert">
            {t(errorKey)}
          </p>
        ) : (
          <FormErrors error={error} />
        )}
        {error?.outcomeUnknown && (
          <p className="message message-warning" role="status">
            {t('orders.progress.outcomeUnknown')}
          </p>
        )}
        {blockedText && (
          <p className="message message-warning" role="status">
            {blockedText}
          </p>
        )}
        <form id={idFor('form')} className="entity-form" onSubmit={confirm}>
          {choosesSlot && (
            <QueryState
              query={kitchen}
              isEmpty={slots.length === 0}
              emptyText={t('orders.progress.noOvens')}
            >
              <div>
                <label htmlFor={idFor('slot')}>
                  {t('orders.progress.chooseSlot')}
                </label>
                <select
                  id={idFor('slot')}
                  value={target ? slots.indexOf(target) : -1}
                  onChange={(event) => setChoice(event.target.value)}
                  disabled={submitting}
                  autoFocus // the kitchen may load after the dialog opens
                >
                  {!target && <option value={-1}>—</option>}
                  {slots.map((slot, index) => (
                    <option key={slotText(slot)} value={index}>
                      {isSameSlot(slot, planned)
                        ? t('orders.start.planned', {
                            employee: slotText(slot),
                          })
                        : slotText(slot)}
                    </option>
                  ))}
                </select>
              </div>
            </QueryState>
          )}
          <p>{t('orders.progress.confirmHint')}</p>
        </form>
        <div className="confirm-dialog-actions">
          <button
            type="button"
            className="secondary"
            onClick={close}
            disabled={submitting}
          >
            {t('feedback.confirm.cancel')}
          </button>
          <button
            type="submit"
            form={idFor('form')}
            disabled={
              submitting || Boolean(blockedText) || (choosesSlot && !target)
            }
          >
            {t('orders.progress.confirm')}
          </button>
        </div>
      </div>
    </dialog>
  );
}
