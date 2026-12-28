import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { postPizzaQueueWorkItemIdStart } from '../../api/generated/orders/orders';
import { useGetKitchenConfigurationsActive } from '../../api/generated/default/default';
import { fieldProps, makeIdFor } from '../../shared/forms/field-props.js';
import { useFieldErrors } from '../../shared/forms/use-field-errors.js';
import { useSubmit } from '../../shared/forms/use-submit.js';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import FieldError from '../../shared/ui/feedback/field-error.jsx';
import FormErrors from '../../shared/ui/feedback/form-errors.jsx';
import { newIdempotencyKey } from './order-draft.js';
import {
  REASON_MAX_LENGTH,
  assemblyEmployeeIds,
  requestStart,
  startErrorKey,
} from './start-pizza.js';

const idFor = makeIdFor('start-pizza');

/**
 * BCK16: starts one pizza. Mount it to open it: the Idempotency-Key lives as long as the dialog,
 * so repeating a request that got no answer never creates a second execution.
 *
 * @param {Object} props
 * @param {object} props.row - Pizza of the queue.
 * @param {string} [props.plannedEmployeeId] - Employee of the Active plan, selected at first.
 * @param {() => void} props.onStarted
 * @param {() => void} props.onRefused - The pizza or the plan may have changed: read them again.
 * @param {() => void} props.onClose
 */
export default function StartPizzaDialog({
  row,
  plannedEmployeeId = '',
  onStarted,
  onRefused,
  onClose,
}) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const dialogRef = useRef(null);
  const formRef = useRef(null);
  const [idempotencyKey] = useState(() => newIdempotencyKey());
  const [employeeId, setEmployeeId] = useState(plannedEmployeeId);
  const [departures, setDepartures] = useState([]);
  const [reason, setReason] = useState('');
  const [openAssemblyId, setOpenAssemblyId] = useState('');
  const { errors, setErrors, clearField } = useFieldErrors(formRef);
  const { submit, submitting, error, clearError } = useSubmit();
  const kitchen = useGetKitchenConfigurationsActive();
  const employees = assemblyEmployeeIds(kitchen.data);
  const askReason = departures.length > 0;
  const errorKey = startErrorKey(
    openAssemblyId ? { code: 'EMPLOYEE_BUSY' } : error
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (askReason) document.getElementById(idFor('reason'))?.focus();
  }, [askReason]);

  // The browser returns the focus to the start button only when the dialog is closed, not unmounted.
  const close = () => dialogRef.current?.close();

  function changeEmployee(event) {
    setEmployeeId(event.target.value);
    setDepartures([]); // another employee, other departures
    setOpenAssemblyId('');
    clearField('employeeId');
    clearError();
  }

  async function start(event) {
    event.preventDefault();
    if (!employees.includes(employeeId)) {
      setErrors({ employeeId: { type: 'any.required' } });
      return;
    }
    if (askReason && !reason.trim()) {
      setErrors({ reason: { type: 'any.required' } });
      return;
    }
    setOpenAssemblyId('');
    const result = await submit(() =>
      requestStart(postPizzaQueueWorkItemIdStart, {
        workItemId: row.workItemId,
        employeeId,
        idempotencyKey,
        departures,
        reason,
      })
    );
    if (result.ok && result.value.execution) {
      close(); // first: it gives the focus back to the page
      onStarted();
    } else if (result.ok && result.value.openAssemblyId) {
      setOpenAssemblyId(result.value.openAssemblyId);
      onRefused();
    } else if (result.ok) {
      setDepartures(result.value.departures);
    } else if (['conflict', 'notFound'].includes(result.error?.kind)) {
      onRefused();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby="start-pizza-title"
      onCancel={(event) => {
        if (submitting) event.preventDefault();
      }}
      onClose={onClose}
    >
      <div className="confirm-dialog-body">
        <h2 id="start-pizza-title">{t('orders.start.title')}</h2>
        <p>
          <strong>{mt(row.item?.pizza?.name)}</strong> —{' '}
          {mt(row.item?.size?.name)}
          <br />
          <code>{row.workItemId}</code>
        </p>
        <QueryState
          query={kitchen}
          isEmpty={employees.length === 0}
          emptyText={t('orders.start.noEmployees')}
        >
          <form
            id={idFor('form')}
            ref={formRef}
            className="entity-form"
            noValidate
            onSubmit={start}
          >
            {errorKey ? (
              <p className="message message-error" role="alert">
                {t(errorKey, { workItemId: openAssemblyId })}
              </p>
            ) : (
              <FormErrors error={error} />
            )}
            <div>
              <label htmlFor={idFor('employeeId')}>
                {t('orders.start.employee')}
              </label>
              <select
                {...fieldProps('employeeId', errors, idFor)}
                autoFocus // the kitchen may load after the dialog opens
                value={employeeId}
                onChange={changeEmployee}
                disabled={submitting}
              >
                <option value="">{t('orders.start.chooseEmployee')}</option>
                {employees.map((id) => (
                  <option key={id} value={id}>
                    {id === plannedEmployeeId
                      ? t('orders.start.planned', { employee: id })
                      : id}
                  </option>
                ))}
              </select>
              <FieldError
                id={`${idFor('employeeId')}-error`}
                error={errors.employeeId}
              />
            </div>
            {askReason && (
              <>
                <div className="message message-warning" role="status">
                  <strong>{t('orders.start.departures')}</strong>
                  <ul>
                    {departures.map((departure) => (
                      <li key={departure}>
                        {t(`orders.start.departure.${departure}`, {
                          defaultValue: departure,
                        })}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <label htmlFor={idFor('reason')}>
                    {t('orders.start.reason')}
                  </label>
                  <textarea
                    {...fieldProps('reason', errors, idFor)}
                    rows={3}
                    maxLength={REASON_MAX_LENGTH}
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value);
                      clearField('reason');
                    }}
                    disabled={submitting}
                  />
                  <FieldError
                    id={`${idFor('reason')}-error`}
                    error={errors.reason}
                  />
                </div>
              </>
            )}
          </form>
        </QueryState>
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
            disabled={submitting || employees.length === 0}
          >
            {t('orders.start.confirm')}
          </button>
        </div>
      </div>
    </dialog>
  );
}
