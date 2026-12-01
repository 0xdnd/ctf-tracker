import {
  pointerWithin,
  closestCenter,
  type CollisionDetection,
} from '@dnd-kit/core';

export const POINTER_SENSOR_OPTIONS = {
  activationConstraint: {
    distance: 5,
  },
} as const;

const EDITABLE_TARGET_SELECTOR = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * Pointer-first collision detection:
 * - During pointer drags, only lanes/tabs directly under the cursor match so releasing
 *   outside the board (header, sidebar, toolbar) cleanly cancels the drop instead of
 *   committing to the nearest lane.
 * - During keyboard drags (`pointerCoordinates === null`), falls back to `closestCenter`.
 */
export const kanbanCollisionDetection: CollisionDetection = (args) => {
  if (args.pointerCoordinates) {
    return pointerWithin(args);
  }
  return closestCenter(args);
};

/** Avoid hijacking pointer drags that start inside editable inputs (such as inline IP editing). */
export function shouldIgnoreCardDragStart(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  return Boolean(el?.closest(EDITABLE_TARGET_SELECTOR));
}
