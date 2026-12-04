/**
 * Zoom and pan of the 2D plan (mouse wheel and two-finger pinch): the visible part of the
 * drawing as an SVG viewBox inside the full drawing area.
 */

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Visible area for a zoom level centred on (cx, cz), kept inside the drawing `bounds`. */
export function zoomView(bounds, zoom, cx, cz) {
  const scale = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const width = bounds.width / scale;
  const length = bounds.length / scale;
  const minX = clamp(
    cx - width / 2,
    bounds.minX,
    bounds.minX + bounds.width - width
  );
  const minZ = clamp(
    cz - length / 2,
    bounds.minZ,
    bounds.minZ + bounds.length - length
  );
  return {
    zoom: scale,
    minX,
    minZ,
    width,
    length,
    cx: minX + width / 2,
    cz: minZ + length / 2,
  };
}

/** The whole drawing (zoom 1). */
export const fullView = (bounds) =>
  zoomView(
    bounds,
    MIN_ZOOM,
    bounds.minX + bounds.width / 2,
    bounds.minZ + bounds.length / 2
  );

/**
 * New view after zooming by `factor` around `point` (plan metres): the point under the
 * cursor or between the fingers stays under them.
 */
export function zoomAt(bounds, view, factor, point) {
  const zoom = clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const ratio = view.zoom / zoom;
  const cx = point.x + (view.cx - point.x) * ratio;
  const cz = point.z + (view.cz - point.z) * ratio;
  return zoomView(bounds, zoom, cx, cz);
}

/** New view after moving the drawing by (dx, dz) metres (dragging the empty floor). */
export const panBy = (bounds, view, dx, dz) =>
  zoomView(bounds, view.zoom, view.cx - dx, view.cz - dz);

/** Zoom factor of one wheel step (trackpads send small deltas, mice large ones). */
export const wheelFactor = (deltaY) =>
  Math.exp(-clamp(deltaY, -200, 200) * 0.0015);
