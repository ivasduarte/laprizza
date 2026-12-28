import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  getGetPreparationExecutionsExecutionIdQueryKey,
  postPreparationExecutionsExecutionIdCorrections,
} from '../../../api/generated/orders/orders';
import { invalidateResource } from '../../../shared/api/invalidate.js';
import { makeIdFor } from '../../../shared/forms/field-props.js';
import { useSubmit } from '../../../shared/forms/use-submit.js';
import FormErrors from '../../../shared/ui/feedback/form-errors.jsx';
import { newIdempotencyKey } from '../order-draft.js';
import { ovenSlots } from '../progress/pizza-progress.js';
import { assemblyEmployeeIds } from '../start-pizza.js';
import {
  REASON_MAX_LENGTH,
  correctionBody,
  correctionErrorKey,
  correctionValues,
} from './execution-history.js';

const idFor = makeIdFor('correction');
const unique = (values) => [...new Set(values.filter(Boolean))];

/**
 * BCK18: corrects a completed preparation, with a reason. The API keeps the old values.
 * @param {{execution: object, kitchen?: object}} props - `kitchen` only suggests resources: the
 *   API checks them against the kitchen of the plan.
 */
export default function CorrectionForm({ execution, kitchen }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { submit, submitting, error } = useSubmit();
  const [values, setValues] = useState(() => correctionValues(execution));
  const [reason, setReason] = useState('');
  // One key per content: a repeated submission after a lost answer is the same request.
  const [request, setRequest] = useState({ content: null, key: null });
  const recorded = correctionValues(execution);
  const incomplete = Object.values(values).some((value) => value === '');
  const body = incomplete ? null : correctionBody(execution, values, reason);
  const errorKey = correctionErrorKey(error);

  const ovens = ovenSlots(kitchen);
  const options = {
    'assembly.employeeId': unique([
      recorded['assembly.employeeId'],
      ...assemblyEmployeeIds(kitchen),
    ]),
    'cooking.ovenId': unique([
      recorded['cooking.ovenId'],
      ...ovens.map(({ ovenId }) => ovenId),
    ]),
  };

  async function save(event) {
    event.preventDefault();
    if (!body || !body.reason) return;
    const content = JSON.stringify(body);
    const key = request.content === content ? request.key : newIdempotencyKey();
    setRequest({ content, key });
    const result = await submit(
      () =>
        postPreparationExecutionsExecutionIdCorrections(execution.id, body, {
          headers: { 'Idempotency-Key': key },
        }),
      { successKey: 'orders.history.saved' }
    );
    if (result.skipped) return;
    if (result.ok) {
      queryClient.setQueryData(
        getGetPreparationExecutionsExecutionIdQueryKey(execution.id),
        result.value
      );
    }
    // A refusal may mean that the values on screen are out of date.
    invalidateResource(queryClient, '/preparation-executions', '/pizza-queue');
  }

  const control = (field) => {
    const shared = {
      id: idFor(field),
      value: values[field],
      disabled: submitting,
      required: true,
      onChange: (event) =>
        setValues((previous) => ({ ...previous, [field]: event.target.value })),
    };
    if (options[field]) {
      return (
        <select {...shared}>
          {options[field].map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }
    return field === 'cooking.slot' ? (
      <input type="number" min="1" step="1" {...shared} />
    ) : (
      <input type="datetime-local" step="1" {...shared} />
    );
  };

  return (
    <form
      className="entity-form"
      aria-labelledby={idFor('title')}
      onSubmit={save}
    >
      <h3 id={idFor('title')}>{t('orders.history.correct')}</h3>
      <p className="entity-hint">{t('orders.history.correctHint')}</p>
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
      {Object.keys(values).map((field) => (
        <div key={field}>
          <label htmlFor={idFor(field)}>
            {t(`orders.history.fields.${field}`)}
          </label>
          {control(field)}
        </div>
      ))}
      <div>
        <label htmlFor={idFor('reason')}>{t('orders.history.reason')}</label>
        <textarea
          id={idFor('reason')}
          rows={2}
          maxLength={REASON_MAX_LENGTH}
          value={reason}
          required
          disabled={submitting}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <div className="entity-actions entity-form-actions">
        <button type="submit" disabled={submitting || !body || !reason.trim()}>
          {t('orders.history.save')}
        </button>
      </div>
    </form>
  );
}
