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
  moveWithStack,
  replaceWithStack,
  readPlanContent,
  removeElement,
  tryMove,
  tryRotate,
} from './floor-plan-content.js';
import { GRID_STEP, Placement, footprint } from './floor-plan-geometry.js';
import CatalogIcon from './catalog-icon.jsx';
import { levelOf, sizeOf, snapStepOf } from './floor-plan-stacking.js';
import { MIN_SIZE, SIZE_STEP, withHeight } from './floor-plan-object-resize.js';

const metres = (value) => Math.round(value * 100) / 100;

/**
 * Size of the selected object (width and depth change by dragging its handles on the plan)
 * and a field for its height, which a top view cannot show.
 */
function ObjectSize({ element, kitchenHeight, disabled, onHeight }) {
  const { t } = useTranslation();
  const { width, depth, height } = sizeOf(element);
  const [value, setValue] = useState(String(metres(height)));
  useEffect(() => setValue(String(metres(height))), [height]);
  const apply = () => {
    const next = Number(value.replace(',', '.'));
    if (Number.isFinite(next) && Math.abs(next - height) > 1e-6) onHeight(next);
    else setValue(String(metres(height)));
  };
  return (
    <span className="floor-plan-size">
      {t('kitchenConfig.plan.objectSize', {
        width: metres(width),
        depth: metres(depth),
      })}
      <label>
        {t('kitchenConfig.plan.height')}
        <input
          type="number"
          inputMode="decimal"
          min={MIN_SIZE}
          max={kitchenHeight}
          step={SIZE_STEP}
          value={value}
          disabled={disabled}
          onChange={(event) => setValue(event.target.value)}
          onBlur={apply}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              apply();
            }
          }}
        />
        m
      </label>
    </span>
  );
}

/** Directions of the arrow keys (in grid steps). */
const MOVES = Object.freeze({
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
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
    const step = snapStepOf(plan.elements[index], GRID_STEP);
    apply(tryMove(plan, index, dx * step, dz * step));
  };

  const add = (item, center, y = 0) => {
    if (disabled) return;
    const spot = center ?? firstFreeSpot(plan, item);
    if (!spot) return setAnnouncement(t('kitchenConfig.plan.noRoom'));
    write(addElement(plan, item, spot, y));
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
          onMove={(index, center, y) => {
            setAnnouncement('');
            write(moveWithStack(plan, index, center, y));
          }}
          onResizeElement={(index, element) => {
            setAnnouncement('');
            write(replaceWithStack(plan, index, element));
          }}
          onCommand={command}
          dropItem={dragging}
          onDropItem={(item, center, y) => {
            setDragging(null);
            add(item, center, y);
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
            object: t('kitchenConfig.plan.resize.object'),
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
          {selectedElement && (
            <ObjectSize
              element={selectedElement}
              kitchenHeight={plan.dimensions.height}
              disabled={disabled}
              onHeight={(height) => {
                const level = levelOf(selectedElement);
                if (
                  !(height > 0) ||
                  level + height > plan.dimensions.height + 1e-6
                ) {
                  return setAnnouncement(
                    t('kitchenConfig.plan.tooHigh', {
                      height: plan.dimensions.height,
                    })
                  );
                }
                setAnnouncement('');
                write(
                  replaceWithStack(
                    plan,
                    selectedIndex,
                    withHeight(selectedElement, height)
                  )
                );
              }}
            />
          )}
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
