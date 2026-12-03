import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FloorPlan from './floor-plan.jsx';
import { CATALOG } from './floor-plan-catalog.js';
import { followDimensions, resizeKitchen } from './floor-plan-resize.js';
import { useElementLabel } from './use-element-label.js';
import './floor-plan.css';
import {
  addElement,
  firstFreeSpot,
  moveElement,
  readPlanContent,
  removeElement,
  tryMove,
  tryRotate,
} from './floor-plan-content.js';
import { GRID_STEP, Placement, footprint } from './floor-plan-geometry.js';
import CatalogIcon from './catalog-icon.jsx';

const MOVES = Object.freeze({
  left: [-GRID_STEP, 0],
  right: [GRID_STEP, 0],
  up: [0, -GRID_STEP],
  down: [0, GRID_STEP],
});

/**
 * Floor plan editor of the kitchen form (WEB06 correction): the catalogue ("buy mode"),
 * the 2D plan and the actions on the selected element. It edits the JSON text of the
 * form, which stays the single source of truth: a change on the plan rewrites the JSON
 * and a change typed in the JSON redraws the plan.
 */
export default function FloorPlanEditor({
  content,
  onContentChange,
  disabled,
}) {
  const { t } = useTranslation();
  const labelFor = useElementLabel();
  const plan = useMemo(() => readPlanContent(content), [content]);
  const [selected, setSelected] = useState(-1);
  const [dragging, setDragging] = useState(null);
  const [announcement, setAnnouncement] = useState('');

  // Dimensions typed in the JSON: the walls around the floor follow them, like when the
  // kitchen is resized on the plan (walls moved by hand are left alone).
  const previousDimensions = useRef(plan?.dimensions ?? null);
  useEffect(() => {
    if (!plan) return;
    const followed = followDimensions(plan, previousDimensions.current);
    previousDimensions.current = plan.dimensions;
    if (followed) onContentChange(JSON.stringify(followed, null, 2));
  }, [plan, onContentChange]);

  if (!plan) {
    return (
      <section className="floor-plan-editor" aria-labelledby="floor-plan-title">
        <h3 id="floor-plan-title">{t('kitchenConfig.plan.title')}</h3>
        <p className="message message-warning">
          {t('kitchenConfig.plan.fixJsonFirst')}
        </p>
      </section>
    );
  }

  const selectedIndex = selected < plan.elements.length ? selected : -1;
  const selectedElement = plan.elements[selectedIndex];
  const write = (next) => onContentChange(JSON.stringify(next, null, 2));
  const refuse = (placement) =>
    setAnnouncement(
      t(
        placement === Placement.OUTSIDE
          ? 'kitchenConfig.plan.outside'
          : 'kitchenConfig.plan.overlap'
      )
    );

  const apply = ({ content: next, placement }) => {
    if (placement !== Placement.OK) return refuse(placement);
    setAnnouncement('');
    write(next);
  };

  const command = (index, name) => {
    if (disabled) return;
    if (name === 'remove') {
      write(removeElement(plan, index));
      setSelected(-1);
      setAnnouncement(
        t('kitchenConfig.plan.removed', {
          name: labelFor(plan.elements[index]),
        })
      );
      return;
    }
    if (name === 'rotate') return apply(tryRotate(plan, index));
    const [dx, dz] = MOVES[name];
    apply(tryMove(plan, index, dx, dz));
  };

  const add = (item, center) => {
    if (disabled) return;
    const spot = center ?? firstFreeSpot(plan, item);
    if (!spot) return setAnnouncement(t('kitchenConfig.plan.noRoom'));
    write(addElement(plan, item, spot));
    setSelected(plan.elements.length);
    setAnnouncement(t('kitchenConfig.plan.added', { name: t(item.labelKey) }));
  };

  return (
    <section className="floor-plan-editor" aria-labelledby="floor-plan-title">
      <div className="floor-plan-heading">
        <h3 id="floor-plan-title">{t('kitchenConfig.plan.title')}</h3>
        <span className="floor-plan-dims">
          {t('kitchenConfig.plan.dimensions', {
            width: plan.dimensions.width,
            length: plan.dimensions.length,
          })}
        </span>
      </div>
      <p className="entity-hint" id="floor-plan-help">
        {t('kitchenConfig.plan.help')}
      </p>

      <div className="floor-plan-stage">
        <FloorPlan
          content={plan}
          readOnly={disabled}
          selectedIndex={selectedIndex}
          onSelect={setSelected}
          onMove={(index, center) => {
            setAnnouncement('');
            write(moveElement(plan, index, center));
          }}
          onCommand={command}
          dropItem={dragging}
          onDropItem={(item, center) => {
            setDragging(null);
            add(item, center);
          }}
          labelFor={labelFor}
          ariaLabel={t('kitchenConfig.plan.ariaLabel', {
            width: plan.dimensions.width,
            length: plan.dimensions.length,
          })}
          onResize={(outline) => {
            const next = resizeKitchen(plan, outline);
            write(next);
            setAnnouncement(
              t('kitchenConfig.plan.resized', {
                width: next.dimensions.width,
                length: next.dimensions.length,
              })
            );
          }}
          resizeLabels={{
            left: t('kitchenConfig.plan.resize.left'),
            right: t('kitchenConfig.plan.resize.right'),
            back: t('kitchenConfig.plan.resize.back'),
            front: t('kitchenConfig.plan.resize.front'),
            corner: t('kitchenConfig.plan.resize.corner'),
          }}
          actionLabels={{
            rotate: t('kitchenConfig.plan.rotate'),
            remove: t('kitchenConfig.plan.remove'),
          }}
        />
        <div className="floor-plan-statusbar">
          <span>
            {selectedElement
              ? t('kitchenConfig.plan.selected', {
                  name: labelFor(selectedElement),
                })
              : t('kitchenConfig.plan.noSelection')}
          </span>
          <span className="floor-plan-status" role="status" aria-live="polite">
            {announcement}
          </span>
        </div>
      </div>

      <ul
        className="floor-plan-catalog"
        aria-label={t('kitchenConfig.plan.catalog')}
      >
        {CATALOG.map((item) => {
          const { width, depth } = footprint(item);
          return (
            <li key={item.key}>
              <button
                type="button"
                className="floor-plan-card"
                draggable={!disabled}
                disabled={disabled}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'copy';
                  event.dataTransfer.setData('text/plain', item.key);
                  setDragging(item);
                }}
                onDragEnd={() => setDragging(null)}
                onClick={() => add(item)}
                title={t('kitchenConfig.plan.addHint')}
              >
                <CatalogIcon item={item} />
                <span className="floor-plan-card-name">{t(item.labelKey)}</span>
                <span className="floor-plan-card-size">
                  {t('kitchenConfig.plan.size', { width, depth })}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
