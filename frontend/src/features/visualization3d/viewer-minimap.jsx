import { useTranslation } from 'react-i18next';
import FloorPlan from '../kitchen-configuration/floor-plan/floor-plan.jsx';
import { readPlanContent } from '../kitchen-configuration/floor-plan/floor-plan-content.js';
import { useElementLabel } from '../kitchen-configuration/floor-plan/use-element-label.js';

/** Footprint of the assembly line (VIS03) for the plan: its size and its placement in the kitchen. */
function lineFootprint(line) {
  const dimensions = line?.content?.dimensions;
  const placement = line?.placement;
  if (
    !(dimensions?.width > 0 && dimensions?.length > 0) ||
    !placement?.position
  )
    return null;
  return {
    width: dimensions.width,
    length: dimensions.length,
    position: placement.position,
    rotationY: placement.rotation?.y ?? 0,
    name: line.name,
  };
}

/**
 * Mini-map of the 3D viewer: the 2D floor plan of the kitchen, with the assembly line and
 * the camera position (dot). Clicking a point of the plan moves the camera there.
 */
export default function ViewerMinimap({ content, line, pose, onPick }) {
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
        line={lineFootprint(line)}
        ariaLabel={t('kitchenConfig.viewer.minimapLabel')}
      >
        {pose && (
          <circle
            className="viewer-minimap-camera"
            cx={pose.x}
            cy={pose.z}
            r={unit * 1.1}
            aria-hidden="true"
          />
        )}
      </FloorPlan>
    </div>
  );
}
