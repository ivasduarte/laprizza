import { useTranslation } from 'react-i18next';
import FloorPlan from '../kitchen-configuration/floor-plan/floor-plan.jsx';
import { readPlanContent } from '../kitchen-configuration/floor-plan/floor-plan-content.js';
import { useElementLabel } from '../kitchen-configuration/floor-plan/use-element-label.js';

/**
 * Mini-map of the 3D viewer: the 2D floor plan of the kitchen with the camera (dot) and
 * what it looks at (arrow). Clicking a point of the plan moves the camera there.
 */
export default function ViewerMinimap({ content, pose, onPick }) {
  const { t } = useTranslation();
  const labelFor = useElementLabel();
  const plan = readPlanContent(content);
  if (!plan) return null;
  const unit = Math.max(
    0.2,
    Math.min(plan.dimensions.width, plan.dimensions.length) / 40
  );
  return (
    <div className="viewer-minimap">
      <FloorPlan
        content={plan}
        readOnly
        labelFor={labelFor}
        onPick={onPick}
        zoomable={false}
        ariaLabel={t('kitchenConfig.viewer.minimapLabel')}
      >
        {pose && (
          <g className="viewer-minimap-camera" aria-hidden="true">
            <line
              x1={pose.x}
              y1={pose.z}
              x2={pose.targetX}
              y2={pose.targetZ}
              strokeWidth={unit * 0.35}
            />
            <circle
              cx={pose.targetX}
              cy={pose.targetZ}
              r={unit * 0.6}
              className="target"
            />
            <circle cx={pose.x} cy={pose.z} r={unit * 0.9} />
          </g>
        )}
      </FloorPlan>
    </div>
  );
}
