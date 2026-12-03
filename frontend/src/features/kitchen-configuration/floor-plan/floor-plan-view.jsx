import { useTranslation } from 'react-i18next';
import FloorPlan from './floor-plan.jsx';
import { useElementLabel } from './use-element-label.js';
import { readPlanContent } from './floor-plan-content.js';

/** Read-only 2D floor plan of a saved configuration (WEB06 correction, "View"). */
export default function FloorPlanView({ content }) {
  const { t } = useTranslation();
  const labelFor = useElementLabel();
  const plan = readPlanContent(content);
  if (!plan) return null;
  return (
    <FloorPlan
      content={plan}
      readOnly
      labelFor={labelFor}
      ariaLabel={t('kitchenConfig.plan.ariaLabel', {
        width: plan.dimensions.width,
        length: plan.dimensions.length,
      })}
    />
  );
}
