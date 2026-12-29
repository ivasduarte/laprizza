import { useTranslation } from 'react-i18next';
import { planNotes } from './plan-model.js';

/** What the plan on screen is (a preview, never the execution) and why it may be out of date. */
export default function PlanNotes({ plan, kitchen, line }) {
  const { t } = useTranslation();
  const notes = planNotes(plan, kitchen, line);
  return (
    <div data-testid="plan-notes">
      <p className="entity-hint">{t('viewerPlan.preview')}</p>
      {notes.length > 0 && (
        <div className="message message-warning" role="status">
          <strong>{t('viewerPlan.outdated')}</strong>
          <ul>
            {notes.map((note) => (
              <li key={note}>{t(`viewerPlan.notes.${note}`)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
