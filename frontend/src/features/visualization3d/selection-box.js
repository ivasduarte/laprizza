import { Box3 } from 'three';

/** Box of an object in world space, or null while it has no geometry yet. */
export function boxOf(object) {
  if (!object) return null;
  const box = new Box3().setFromObject(object);
  return box.isEmpty() ? null : box;
}
