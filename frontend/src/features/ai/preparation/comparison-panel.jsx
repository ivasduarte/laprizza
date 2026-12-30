import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isAbortError } from '../../../shared/api/error-normalizer.js';
import { makeIdFor } from '../../../shared/forms/field-props.js';
import FieldError from '../../../shared/ui/feedback/field-error.jsx';
import { dash, useFormat } from '../shared/ai-format.js';
import {
  comparisonParameters,
  initialComparison,
  summaryRows,
  toComparisonRequest,
  validateComparison,
} from './comparison-model.js';
import GenerationFailure from './generation-failure.jsx';
import NumberField from './number-field.jsx';
import PlanDiagnostics from './plan-diagnostics.jsx';
import PlanGantt from './plan-gantt.jsx';
import { preparationApi } from './preparation-api.js';
import { ALGORITHMS, classifyGenerationError } from './preparation-model.js';

const idFor = makeIdFor('comparison');

/**
 * AI12.14: calculates the plans of several methods with the same data and shows them side by side.
 * Nothing is stored: to use a plan, the Manager generates it with the chosen method.
 */
export default function ComparisonPanel() {
  const { t } = useTranslation();
  const [values, setValues] = useState(initialComparison);
  const [errors, setErrors] = useState({});
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState(null);
  const [comparison, setComparison] = useState(null);
  const controller = useRef(null);
  const busy = useRef(false);

  useEffect(() => () => controller.current?.abort(), []);

  const change = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([name]) => name !== field)
      )
    );
  };
  const toggle = (name) =>
    change(
      'methods',
      values.methods.includes(name)
        ? values.methods.filter((method) => method !== name)
        : [...values.methods, name]
    );

  async function compare(event) {
    event?.preventDefault();
    if (busy.current) return;
    const found = validateComparison(values);
    setErrors(found);
    const [firstInvalid] = Object.keys(found);
    if (firstInvalid) {
      document.getElementById(idFor(firstInvalid))?.focus();
      return;
    }
    busy.current = true;
    controller.current = new AbortController();
    setRunning(true);
    setFailure(null);
    try {
      setComparison(
        await preparationApi.compare(
          toComparisonRequest(values),
          controller.current.signal
        )
      );
    } catch (error) {
      if (isAbortError(error)) return;
      setFailure(classifyGenerationError(error));
      setComparison(null);
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }

  return (
    <section className="ai-card" aria-labelledby={idFor('title')}>
      <h2 id={idFor('title')}>{t('ai.prep.compare.title')}</h2>
      <p>{t('ai.prep.compare.intro')}</p>
      <form onSubmit={compare} noValidate aria-busy={running}>
        <fieldset
          id={idFor('methods')}
          tabIndex={-1}
          aria-describedby={
            errors.methods ? `${idFor('methods')}-error` : undefined
          }
          disabled={running}
        >
          <legend>{t('ai.prep.compare.methods')}</legend>
          {ALGORITHMS.map(({ name }) => (
            <label key={name} className="ai-radio">
              <input
                type="checkbox"
                checked={values.methods.includes(name)}
                onChange={() => toggle(name)}
              />
              {t(`ai.prep.algorithms.${name}`)}
            </label>
          ))}
          <FieldError id={`${idFor('methods')}-error`} error={errors.methods} />
        </fieldset>
        <div className="ai-grid">
          {comparisonParameters(values.methods).map((parameter) => (
            <NumberField
              key={parameter.name}
              field={parameter.name}
              label={t(`ai.prep.compare.parameters.${parameter.name}`)}
              limits={parameter}
              value={values[parameter.name]}
              onChange={(event) => change(parameter.name, event.target.value)}
              errors={errors}
              idFor={idFor}
              disabled={running}
            />
          ))}
        </div>
        <div className="ai-row ai-form-actions">
          <button type="submit" disabled={running}>
            {t(`ai.prep.compare.${running ? 'running' : 'run'}`)}
          </button>
          {running && <progress aria-label={t('ai.prep.compare.running')} />}
        </div>
        <GenerationFailure
          failure={failure}
          onRetry={compare}
          running={running}
        />
      </form>
      {comparison && <ComparisonResult comparison={comparison} />}
    </section>
  );
}

function ComparisonResult({ comparison }) {
  const { t } = useTranslation();
  // The data is the same, so the orders left out are too; the search warnings are of each method.
  const plans = comparison.plans.filter(
    ({ result }) =>
      result?.diagnostics?.warnings?.length ||
      result?.diagnostics?.blocked?.length ||
      result?.diagnostics?.errors?.length
  );
  return (
    <div className="comparison-result" data-testid="comparison-result">
      <ComparisonSummary comparison={comparison} />
      {plans.length > 0 && (
        <details>
          <summary>{t('ai.prep.compare.notes')}</summary>
          {plans.map(({ algorithm, result }) => (
            <div key={algorithm.name}>
              <h4>
                {t(`ai.prep.algorithms.${algorithm.name}`, {
                  defaultValue: algorithm.name,
                })}
              </h4>
              <PlanDiagnostics result={result} />
            </div>
          ))}
        </details>
      )}
      <PlanGantt comparison={comparison} />
    </div>
  );
}

function ComparisonSummary({ comparison }) {
  const { t } = useTranslation();
  const f = useFormat();
  const id = useId();
  const seconds = (value) =>
    Number.isFinite(value) ? `${f.n(value)} s` : dash(null);
  const rows = summaryRows(comparison);
  return (
    <>
      <h3 id={id}>{t('ai.prep.compare.summary')}</h3>
      <p role="status">
        {rows.some(({ best }) => best)
          ? t('ai.prep.compare.best', {
              methods: rows
                .filter(({ best }) => best)
                .map(({ method }) =>
                  t(`ai.prep.algorithms.${method}`, { defaultValue: method })
                )
                .join(', '),
            })
          : t('ai.prep.compare.noBest')}
      </p>
      <div className="ai-scroll">
        <table className="ai-table" aria-labelledby={id}>
          <thead>
            <tr>
              <th scope="col">{t('ai.prep.algorithm')}</th>
              <th scope="col">1. {t('ai.prep.details.totalWaitingSeconds')}</th>
              <th scope="col">
                2. {t('ai.prep.details.totalReadinessGapSeconds')}
              </th>
              <th scope="col">{t('ai.prep.details.planFinishSeconds')}</th>
              <th scope="col">{t('ai.prep.details.runtime')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.method} data-testid={`comparison-${row.method}`}>
                <th scope="row">
                  {t(`ai.prep.algorithms.${row.method}`, {
                    defaultValue: row.method,
                  })}{' '}
                  {row.best && (
                    <span className="ai-tag ai-tag-ok">
                      {t('ai.prep.compare.bestTag')}
                    </span>
                  )}
                  {row.feasible === false && (
                    <span className="ai-tag ai-tag-warn">
                      {t('ai.run.notFeasible')}
                    </span>
                  )}
                </th>
                {row.error ? (
                  <td colSpan={4}>{t('ai.prep.state.searchBudget')}</td>
                ) : (
                  <>
                    <td>{seconds(row.waiting)}</td>
                    <td>{seconds(row.gap)}</td>
                    <td>{seconds(row.finish)}</td>
                    <td>
                      {row.runtimeMs === null
                        ? dash(null)
                        : `${row.runtimeMs < 1 ? '< 1' : f.n(row.runtimeMs)} ms`}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
