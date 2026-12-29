import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useCan } from '../../../shared/auth/use-can.js';

/**
 * WEB10: way out of a plan that no longer fits the kitchen. Who can generate plans goes to the form
 * of WEB11, which plans the pending pizzas with the active configuration; the others are told who
 * can. Nothing is generated or activated from here.
 */
export default function ReplanAction() {
  const { t } = useTranslation();
  const canGenerate = useCan('plans:generate');
  return (
    <p className="viewer-replan" data-testid="replan-action">
      {canGenerate ? (
        <Link className="button secondary small" to="/ai?tab=preparation">
          {t('viewerPlan.replan.action')}
        </Link>
      ) : (
        t('viewerPlan.replan.askManager')
      )}
    </p>
  );
}
