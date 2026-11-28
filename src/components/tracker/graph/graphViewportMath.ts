import { computeCanvasDelta } from './culling';
import type { WorldBounds } from './types';

// Anything the canvas must not treat as bare background (pan start, touch hint)
export const INTERACTIVE_SELECTOR =
  '[data-node-interactive],[data-edge-interactive],[data-hub-interactive],button,input,select';

// SHOW ALL spans a much larger world, so it may zoom out further than the scoped view (0.2).
export const MIN_SCALE_SCOPED = 0.2;
export const MIN_SCALE_SHOW_ALL = 0.05;
/** Highest zoom outside phone portrait (portrait uses PORTRAIT_MAX_SCALE). */
export const MAX_SCALE_DEFAULT = 3.0;
export const HUB_TWEEN_MS = 260;

// Touch gestures: one finger scrolls the page, two fingers pan/zoom the graph, and a card drags only
// after a short press. Mouse and pen keep the direct drag-to-pan path.
export const TOUCH_LONG_PRESS_MS = 350;
export const TOUCH_MOVE_SLOP = 8;
export const TOUCH_HINT_MS = 1500;
export const TOUCH_HINT_FADE_MS = 300;

// Edge docking radius around a collapsed hub (just outside its status-dot ring)
export const HUB_DOCK_R = 56;
export const HUB_DOCK_R_PORTRAIT = 34;

export const GRAPH_STATUS_LABELS: Record<string, string> = {
  backlog: 'Target Backlog',
  recon: 'Active Recon',
  todo: 'Target Backlog',
  'in-progress': 'Active Recon',
  foothold: 'Foothold',
  root: 'Root Pwned',
  completed: 'Completed',
};

export interface Point2D {
  x: number;
  y: number;
}

export interface ViewportTransform {
  x: number;
  y: number;
  scale: number;
}

export interface MinimapBounds {
  x: number;
  y: number;
  w: number;
  h: number;
  unit: number;
}

export interface CullRect {
  outer: WorldBounds;
  inner: WorldBounds;
}

// Fields that own the Escape key (cancel an edit, clear a search) while they have focus
export function isEditableElement(el: EventTarget | Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

/** Convert client screen coordinates into SVG root coordinate space (1600x1200 viewBox). */
export function clientToSvgPoint(
  clientX: number,
  clientY: number,
  svg: SVGSVGElement | null,
  container: HTMLDivElement | null,
): Point2D {
  if (svg && typeof svg.getScreenCTM === 'function') {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      try {
        const inv = ctm.inverse();
        return {
          x: clientX * inv.a + clientY * inv.c + inv.e,
          y: clientX * inv.b + clientY * inv.d + inv.f,
        };
      } catch {
        /* non-invertible matrix; keep fallback */
      }
    }
  }
  if (container) {
    const rect = container.getBoundingClientRect();
    const w = rect.width || 1600;
    const h = rect.height || 1200;
    const aspect = Math.min(w / 1600, h / 1200) || 1;
    const ox = (w - 1600 * aspect) / 2;
    const oy = (h - 1200 * aspect) / 2;
    return {
      x: (clientX - rect.left - ox) / aspect,
      y: (clientY - rect.top - oy) / aspect,
    };
  }
  return { x: 800, y: 600 };
}

/** Translate a screen-pixel pointer delta into graph world-space delta. */
export function screenDeltaToCanvasDelta(
  screenDx: number,
  screenDy: number,
  scale: number,
  svg: SVGSVGElement | null,
  container: HTMLDivElement | null,
): { dx: number; dy: number } {
  if (svg && typeof svg.getScreenCTM === 'function') {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      try {
        const inv = ctm.inverse();
        const dxSvg = screenDx * inv.a + screenDy * inv.c;
        const dySvg = screenDx * inv.b + screenDy * inv.d;
        return { dx: dxSvg / scale, dy: dySvg / scale };
      } catch {
        /* best effort; fall through */
      }
    }
  }
  const rect = container?.getBoundingClientRect();
  return computeCanvasDelta(screenDx, screenDy, scale, rect);
}

/** Expand world bounds to the 4:3 minimap basis so it never letterboxes. */
export function computeMinimapBounds(worldBounds: WorldBounds): MinimapBounds {
  let x = worldBounds.minX;
  let y = worldBounds.minY;
  let w = worldBounds.maxX - worldBounds.minX;
  let h = worldBounds.maxY - worldBounds.minY;
  if (w * 3 > h * 4) {
    const newH = (w * 3) / 4;
    y -= (newH - h) / 2;
    h = newH;
  } else {
    const newW = (h * 4) / 3;
    x -= (newW - w) / 2;
    w = newW;
  }
  return { x, y, w, h, unit: w / 1600 };
}

/** World-space rect (visible area + one viewport margin per side) used to cull off-screen cards. */
export function computeCullRect(
  v: ViewportTransform,
  viewSize: { w: number; h: number },
): CullRect {
  // SVG viewBox 1600x1200 with default xMidYMid meet
  const aspect = Math.min(viewSize.w / 1600, viewSize.h / 1200) || 1;
  const ox = (viewSize.w - 1600 * aspect) / 2;
  const oy = (viewSize.h - 1200 * aspect) / 2;
  const minX = (-ox / aspect - v.x) / v.scale;
  const maxX = ((viewSize.w - ox) / aspect - v.x) / v.scale;
  const minY = (-oy / aspect - v.y) / v.scale;
  const maxY = ((viewSize.h - oy) / aspect - v.y) / v.scale;
  const mw = maxX - minX;
  const mh = maxY - minY;
  return {
    outer: { minX: minX - mw, maxX: maxX + mw, minY: minY - mh, maxY: maxY + mh },
    inner: { minX, maxX, minY, maxY },
  };
}

export function cardinalNodeAnchors(x: number, y: number): Point2D[] {
  return [
    { x, y: y - 42 },
    { x, y: y + 42 },
    { x: x - 90, y },
    { x: x + 90, y },
  ];
}

export function cardinalHubAnchors(hx: number, hy: number, dock: number): Point2D[] {
  return [
    { x: hx, y: hy - dock },
    { x: hx, y: hy + dock },
    { x: hx - dock, y: hy },
    { x: hx + dock, y: hy },
  ];
}

export function nearestAnchorToPoint(anchors: Point2D[], px: number, py: number): Point2D {
  return anchors.reduce((best, curr) =>
    Math.hypot(curr.x - px, curr.y - py) < Math.hypot(best.x - px, best.y - py) ? curr : best,
  );
}

export function nearestAnchorPair(
  srcAnchors: Point2D[],
  tgtAnchors: Point2D[],
): { src: Point2D; tgt: Point2D } {
  let bestDist = Infinity;
  let bestSrc = srcAnchors[3] ?? srcAnchors[0];
  let bestTgt = tgtAnchors[2] ?? tgtAnchors[0];
  for (const s of srcAnchors) {
    for (const t of tgtAnchors) {
      const d = Math.hypot(t.x - s.x, t.y - s.y);
      if (d < bestDist) {
        bestDist = d;
        bestSrc = s;
        bestTgt = t;
      }
    }
  }
  return { src: bestSrc, tgt: bestTgt };
}
