import { useTranslation } from 'react-i18next';
import { downloadJson } from '../ai/shared/ai-format.js';
import { exportFileName, layoutOverview } from './layout-overview.js';

/**
 * Readable details of a kitchen or assembly line layout. The raw JSON and its export stay
 * available, but folded inside "Advanced" (technical data, not the first thing shown).
 */
export default function LayoutDetails({ name, content, children }) {
  const { t } = useTranslation();
  const overview = layoutOverview(content);
  const formatter = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  });
  const m = (value) => formatter.format(value);

  return (
    <div className="layout-details">
      <dl className="layout-overview">
        {overview.dimensions && (
          <>
            <dt>{t('kitchenConfig.overview.size')}</dt>
            <dd>
              {t('kitchenConfig.overview.sizeValue', {
                width: m(overview.dimensions.width),
                length: m(overview.dimensions.length),
                height: m(overview.dimensions.height),
              })}
            </dd>
          </>
        )}
        {overview.walls > 0 && (
          <>
            <dt>{t('kitchenConfig.overview.walls')}</dt>
            <dd>{overview.walls}</dd>
          </>
        )}
        <dt>{t('kitchenConfig.overview.objects')}</dt>
        <dd>
          {overview.elements === 0 ? (
            t('kitchenConfig.overview.none')
          ) : (
            <ul className="layout-overview-types">
              {overview.byType.map(({ type, count }) => (
                <li key={type}>
                  {count} ×{' '}
                  {t(`kitchenConfig.overview.types.${type}`, {
                    defaultValue: type,
                  })}
                </li>
              ))}
            </ul>
          )}
        </dd>
        {overview.hasAssemblyLine && (
          <>
            <dt>{t('kitchenConfig.overview.assemblyLine')}</dt>
            <dd>{t('kitchenConfig.overview.assemblyLinePlaced')}</dd>
          </>
        )}
        {overview.resources.total > 0 && (
          <>
            <dt>{t('kitchenConfig.overview.resources')}</dt>
            <dd>
              {overview.resources.total}
              {overview.resources.unavailable > 0 &&
                ` · ${t('kitchenConfig.overview.resourcesUnavailable', {
                  count: overview.resources.unavailable,
                })}`}
            </dd>
          </>
        )}
        {overview.steps > 0 && (
          <>
            <dt>{t('kitchenConfig.overview.steps')}</dt>
            <dd>{overview.steps}</dd>
          </>
        )}
      </dl>

      {children}

      <details className="layout-advanced">
        <summary>{t('kitchenConfig.overview.advanced')}</summary>
        <p>{t('kitchenConfig.overview.advancedHint')}</p>
        <button
          type="button"
          className="secondary small"
          onClick={() => downloadJson(content, exportFileName(name))}
        >
          {t('kitchenConfig.overview.export')}
        </button>
        <pre className="json-viewer" tabIndex={0}>
          {JSON.stringify(content, null, 2)}
        </pre>
      </details>
    </div>
  );
}
