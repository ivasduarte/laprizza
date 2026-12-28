import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAbortError } from '../../../shared/api/error-normalizer.js';
import { useCan } from '../../../shared/auth/use-can.js';
import { fieldProps, makeIdFor } from '../../../shared/forms/field-props.js';
import FieldError from '../../../shared/ui/feedback/field-error.jsx';
import { newIdempotencyKey } from '../../orders/order-draft.js';
import { QUEUE_REFRESH_MS } from '../../orders/order-views.js';
import '../../../shared/ui/entity/entity.css';
import GeneratedPlan from './generated-plan.jsx';
import LeftOutOrders from './left-out-orders.jsx';
import PlanningInputs from './planning-inputs.jsx';
import { preparationApi, preparationKeys } from './preparation-api.js';
import {
  ALGORITHMS,
  HORIZON_MINUTES,
  algorithmOf,
  attemptFor,
  classifyGenerationError,
  initialValues,
  toGenerationRequest,
  validateGeneration,
} from './preparation-model.js';

const idFor = makeIdFor('preparation');

/**
 * WEB11.2: shows the queue and the kitchen the next preparation plan will use, and asks the back
 * end to generate it (BCK14). The result is a PROPOSED plan: nothing is saved or activated here,
 * and orders, executions and stock never change.
 *
 * @param {{visible?: boolean}} props - The inputs are only refreshed while the tab is open.
 */
export default function PreparationPanel({ visible = true }) {
  const { t } = useTranslation();
  const canGenerate = useCan('plans:generate');
  const queryClient = useQueryClient();

  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState(null);
  const [plan, setPlan] = useState(null);
  const controller = useRef(null);
  const attempt = useRef(null);
  // Synchronous lock: two clicks in the same tick can not both start a calculation.
  const busy = useRef(false);

  const live = {
    enabled: canGenerate,
    refetchInterval: visible ? QUEUE_REFRESH_MS : false,
  };
  const queue = useQuery({
    queryKey: preparationKeys.queue,
    queryFn: ({ signal }) => preparationApi.queue(signal),
    ...live,
  });
  const missingWork = useQuery({
    queryKey: preparationKeys.missingWork,
    queryFn: ({ signal }) => preparationApi.missingWork(signal),
    ...live,
  });
  const kitchen = useQuery({
    queryKey: preparationKeys.kitchen,
    queryFn: ({ signal }) => preparationApi.kitchen(signal),
    enabled: canGenerate,
  });

  useEffect(() => () => controller.current?.abort(), []);

  if (!canGenerate) {
    return (
      <div className="ai-card">
        <p className="message message-error" role="alert">
          {t('ai.p.forbidden')}
        </p>
      </div>
    );
  }

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: preparationKeys.all });

  const change = (field) => (event) => {
    const { value } = event.target;
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((errors) =>
      Object.fromEntries(
        Object.entries(errors).filter(([name]) => name !== field)
      )
    );
  };

  async function generate(event) {
    event?.preventDefault();
    if (busy.current) return;
    const errors = validateGeneration(values);
    setFieldErrors(errors);
    const [firstInvalid] = Object.keys(errors);
    if (firstInvalid) {
      document.getElementById(idFor(firstInvalid))?.focus();
      return;
    }

    busy.current = true;
    controller.current = new AbortController();
    setRunning(true);
    setFailure(null);
    const body = toGenerationRequest(values);
    attempt.current = attemptFor(attempt.current, body, newIdempotencyKey);
    try {
      const created = await preparationApi.generate(
        body,
        attempt.current.key,
        controller.current.signal
      );
      attempt.current = null;
      setPlan(created);
      refresh();
    } catch (error) {
      if (isAbortError(error)) return;
      const classified = classifyGenerationError(error);
      if (classified.state === 'keyReused') attempt.current = null;
      setFailure(classified);
      setFieldErrors(classified.fieldErrors);
      setPlan(null);
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }

  const numberField = (field, label, { min, max }) => (
    <div key={field}>
      <label htmlFor={idFor(field)}>{label}</label>
      <input
        {...fieldProps(field, fieldErrors, idFor)}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={values[field]}
        onChange={change(field)}
        disabled={running}
        required
      />
      <FieldError id={`${idFor(field)}-error`} error={fieldErrors[field]} />
    </div>
  );

  return (
    <>
      <p className="message message-warning">{t('ai.prep.operational')}</p>
      <PlanningInputs
        queue={queue}
        missingWork={missingWork}
        kitchen={kitchen}
        onRefresh={refresh}
      />

      <form
        className="ai-card"
        onSubmit={generate}
        noValidate
        aria-busy={running}
      >
        <h2>{t('ai.prep.generateTitle')}</h2>
        <p>{t('ai.prep.generateIntro')}</p>
        <div className="ai-grid">
          <div>
            <label htmlFor={idFor('algorithm')}>{t('ai.prep.algorithm')}</label>
            <select
              {...fieldProps('algorithm', fieldErrors, idFor)}
              value={values.algorithm}
              onChange={change('algorithm')}
              disabled={running}
            >
              {ALGORITHMS.map(({ name }) => (
                <option key={name} value={name}>
                  {t(`ai.prep.algorithms.${name}`)}
                </option>
              ))}
            </select>
            <FieldError
              id={`${idFor('algorithm')}-error`}
              error={fieldErrors.algorithm}
            />
          </div>
          {algorithmOf(values.algorithm).parameters.map((parameter) =>
            numberField(
              parameter.name,
              t(`ai.prep.parameters.${parameter.name}`),
              parameter
            )
          )}
          {numberField(
            'horizonMinutes',
            t('ai.prep.horizonMinutes'),
            HORIZON_MINUTES
          )}
        </div>
        <p className="entity-hint">
          {t(`ai.prep.algorithmHints.${values.algorithm}`)}{' '}
          {t('ai.prep.horizonHint')}
        </p>

        <div className="ai-row">
          <button type="submit" disabled={running}>
            {running ? t('ai.prep.generating') : t('ai.prep.generate')}
          </button>
          {running && <progress aria-label={t('ai.prep.generating')} />}
        </div>
        <GenerationFailure
          failure={failure}
          onRetry={generate}
          running={running}
        />
      </form>

      {plan && <GeneratedPlan plan={plan} kitchen={kitchen.data} />}
    </>
  );
}

const RETRYABLE = new Set(['unavailable', 'outcomeUnknown', 'keyReused']);

function GenerationFailure({ failure, onRetry, running }) {
  const { t } = useTranslation();
  if (!failure) return null;
  const { state, code, problems, leftOut, retryAfterSeconds } = failure;
  return (
    <>
      <div className="message message-error" role="alert">
        {t(`ai.prep.state.${state === 'nothingToPlan' ? code : state}`)}
        {retryAfterSeconds && (
          <> {t('ai.p.retryAfter', { seconds: retryAfterSeconds })}</>
        )}{' '}
        {RETRYABLE.has(state) && (
          <button
            type="button"
            className="secondary"
            onClick={onRetry}
            disabled={running}
          >
            {t('ai.r.retry')}
          </button>
        )}
        {problems.length > 0 && (
          <ul>
            {problems.map((problem, index) => (
              <li key={`${problem.code}-${index}`}>
                {problem.code}
                {problem.subjects.length > 0 && (
                  <code className="ai-subject">
                    {' '}
                    {problem.subjects.join(' · ')}
                  </code>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <LeftOutOrders orders={leftOut} />
    </>
  );
}
