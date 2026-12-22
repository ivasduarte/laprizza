/**
 * Screen position of the info card of the selected object. The card sits centred above
 * the object (its bottom edge on the anchor point); near the edges of the view it is moved
 * just enough to stay whole, below the toolbar.
 *
 * Pure so it can be unit tested with `node --test`.
 *
 * @param {{x: number, y: number}} anchor - the anchor point, in pixels of the canvas.
 * @param {{width: number, height: number}} view - size of the canvas.
 * @param {{width: number, height: number}} card - size of the card.
 * @param {number} top - first free pixel below the toolbar.
 * @param {number} [margin=8]
 * @returns {[number, number]} the clamped anchor point.
 */
export function clampCardAnchor(anchor, view, card, top, margin = 8) {
  const clamp = (value, min, max) =>
    max < min ? min : Math.min(Math.max(value, min), max);
  const halfWidth = card.width / 2;
  return [
    clamp(anchor.x, margin + halfWidth, view.width - margin - halfWidth),
    clamp(anchor.y, top + margin + card.height, view.height - margin),
  ];
}
