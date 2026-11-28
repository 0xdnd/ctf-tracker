import React, { useState, useRef, useMemo, useEffect, useLayoutEffect, useCallback } from 'react';
import { playCyberSound } from '../../../utils/helpers';
import { getPrefersReducedMotion } from '../../../hooks/useTheme';
import type { AttackNodePosition } from '../../../types/graph';
import type { ClusterDef, GraphNode, WorldBounds } from './types';
import { getClusterHub } from './layout';
import { LOD_DOT_SCALE_THRESHOLD, LOD_SCALE_THRESHOLD } from './culling';
import { measureSafeInsets, fitBoundsToSafeArea } from './safeArea';
import {
  PORTRAIT_MAX_SCALE,
  PORTRAIT_MIN_PX_PER_UNIT,
  PORTRAIT_OVERVIEW_MIN_PX_PER_UNIT,
  computeCollapsibleBounds,
  resolveCardPosition,
} from './hubLayout';
import {
  HUB_TWEEN_MS,
  INTERACTIVE_SELECTOR,
  MAX_SCALE_DEFAULT,
  MIN_SCALE_SCOPED,
  MIN_SCALE_SHOW_ALL,
  TOUCH_HINT_FADE_MS,
  TOUCH_HINT_MS,
  TOUCH_MOVE_SLOP,
  clientToSvgPoint,
  computeCullRect,
  type CullRect,
  type MinimapBounds,
  type ViewportTransform,
} from './graphViewportMath';
import type { TouchPointerRecord, UseGraphNodeDragResult } from './useGraphNodeDrag';

/** Track the rendered SVG size for viewport culling & narrow-canvas detection. */
export function useSvgViewSize(svgRef: React.RefObject<SVGSVGElement | null>): { w: number; h: number } | null {
  const [viewSize, setViewSize] = useState<{ w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      if (w > 0 && h > 0) {
        setViewSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
      } else {
        setViewSize(null);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [svgRef]);

  return viewSize;
}

export interface UseGraphViewportOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  viewRef: React.MutableRefObject<ViewportTransform>;
  touchPointersRef: React.MutableRefObject<Map<number, TouchPointerRecord>>;
  viewSize: { w: number; h: number } | null;
  isLargeGraph: boolean;
  showAllNodes: boolean;
  setShowAllNodes: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAllDragPositions: React.Dispatch<React.SetStateAction<Record<string, AttackNodePosition>>>;
  collapsible: boolean;
  portrait: boolean;
  hubText: number;
  maxScale: number;
  clusters: ClusterDef[];
  visibleNodes: GraphNode[];
  renderNodes: GraphNode[];
  nodesByCluster: Map<string, GraphNode[]>;
  expandedHubId: string | null;
  minimapBounds: MinimapBounds;
  selectedNode: GraphNode | null;
  setSelectedNode: React.Dispatch<React.SetStateAction<GraphNode | null>>;
  graphNodePositions: Record<string, AttackNodePosition>;
  defaultNodePositions: Record<string, AttackNodePosition>;
  soundEnabled: boolean;
  nodeDrag: Pick<
    UseGraphNodeDragResult,
    'transientNodePos' | 'nodeDragRef' | 'nodeTouchArmedRef' | 'resetNodeDrag' | 'handleCanvasNodeDragMove' | 'handleCanvasNodeDragUp'
  >;
}

export function useGraphViewport({
  containerRef,
  svgRef,
  viewRef,
  touchPointersRef,
  viewSize,
  isLargeGraph,
  showAllNodes,
  setShowAllNodes,
  setShowAllDragPositions,
  collapsible,
  portrait,
  hubText,
  maxScale,
  clusters,
  visibleNodes,
  renderNodes,
  nodesByCluster,
  expandedHubId,
  minimapBounds,
  selectedNode,
  setSelectedNode,
  graphNodePositions,
  defaultNodePositions,
  soundEnabled,
  nodeDrag,
}: UseGraphViewportOptions) {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isCanvasDragging, setIsCanvasDragging] = useState(false);
  // Throttled view used only for culling while a gesture is in flight (null when idle)
  const [liveCullView, setLiveCullView] = useState<ViewportTransform | null>(null);
  // "Use two fingers to move the graph" hint
  const [touchHint, setTouchHint] = useState<'off' | 'on' | 'fading'>('off');

  const viewportGRef = useRef<SVGGElement>(null);
  const minimapRectRef = useRef<SVGRectElement>(null);
  const viewDirtyRef = useRef(false);
  const tweenRafRef = useRef<number | null>(null);
  const panRafRef = useRef<number | null>(null);
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCullAtRef = useRef(0);
  const liveViewEnabledRef = useRef(false);
  const appliedViewRef = useRef<ViewportTransform>({ x: 0, y: 0, scale: 1 });
  const viewSizeRef = useRef<{ w: number; h: number } | null>(null);
  const minScaleRef = useRef(MIN_SCALE_SCOPED);
  const maxScaleRef = useRef(MAX_SCALE_DEFAULT);
  const scopedViewRef = useRef<ViewportTransform | null>(null);
  const isMinimapDraggingRef = useRef(false);
  const touchStartDistRef = useRef(0);
  const touchStartScaleRef = useRef(1);
  const touchHintTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const canvasPanRef = useRef({
    isPanning: false,
    startClientX: 0,
    startClientY: 0,
    initialPan: { x: 0, y: 0 },
  });

  const minScale = showAllNodes ? MIN_SCALE_SHOW_ALL : MIN_SCALE_SCOPED;
  liveViewEnabledRef.current = isLargeGraph;
  appliedViewRef.current = liveCullView ?? { x: pan.x, y: pan.y, scale };
  viewSizeRef.current = viewSize;
  minScaleRef.current = minScale;
  maxScaleRef.current = maxScale;

  const cancelTween = useCallback(() => {
    if (tweenRafRef.current !== null) {
      cancelAnimationFrame(tweenRafRef.current);
      tweenRafRef.current = null;
    }
  }, []);

  const showTouchHint = useCallback(() => {
    touchHintTimersRef.current.forEach(clearTimeout);
    touchHintTimersRef.current = [];
    setTouchHint('on');
    const reduce = getPrefersReducedMotion();
    if (reduce) {
      touchHintTimersRef.current.push(setTimeout(() => setTouchHint('off'), TOUCH_HINT_MS));
    } else {
      touchHintTimersRef.current.push(setTimeout(() => setTouchHint('fading'), TOUCH_HINT_MS));
      touchHintTimersRef.current.push(setTimeout(() => setTouchHint('off'), TOUCH_HINT_MS + TOUCH_HINT_FADE_MS));
    }
  }, []);

  useEffect(() => () => {
    touchHintTimersRef.current.forEach(clearTimeout);
    if (wheelTimerRef.current !== null) clearTimeout(wheelTimerRef.current);
    if (panRafRef.current !== null) cancelAnimationFrame(panRafRef.current);
    if (tweenRafRef.current !== null) cancelAnimationFrame(tweenRafRef.current);
  }, []);

  // Pushes the live view to the viewport <g> (and the minimap frame) without a React render
  const applyViewToDom = useCallback(() => {
    const v = viewRef.current;
    viewportGRef.current?.setAttribute('transform', `translate(${v.x}, ${v.y}) scale(${v.scale})`);
    const r = minimapRectRef.current;
    if (r) {
      r.setAttribute('x', String(-v.x / v.scale));
      r.setAttribute('y', String(-v.y / v.scale));
      r.setAttribute('width', String(1600 / v.scale));
      r.setAttribute('height', String(1200 / v.scale));
    }
  }, [viewRef]);

  // Commit the live view into React state (gesture end / wheel idle)
  const commitLiveView = useCallback(() => {
    if (wheelTimerRef.current !== null) {
      clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = null;
    }
    if (panRafRef.current !== null) {
      cancelAnimationFrame(panRafRef.current);
      panRafRef.current = null;
    }
    const v = viewRef.current;
    viewDirtyRef.current = false;
    applyViewToDom();
    setScale(v.scale);
    setPan({ x: v.x, y: v.y });
    setLiveCullView(null);
  }, [applyViewToDom, viewRef]);

  // Throttled (~200ms) culling-rect refresh while a gesture is in flight
  const refreshLiveCull = useCallback(() => {
    if (!liveViewEnabledRef.current) return;
    const a = appliedViewRef.current;
    const cur = viewRef.current;
    const tierOf = (sc: number) => (sc < LOD_DOT_SCALE_THRESHOLD ? 2 : sc < LOD_SCALE_THRESHOLD ? 1 : 0);
    const size = viewSizeRef.current;
    const ratio = cur.scale / a.scale;
    if (tierOf(cur.scale) !== 0 && tierOf(a.scale) === tierOf(cur.scale) && ratio < 1.5 && ratio > 1 / 1.5) {
      const aspect = size ? Math.min(size.w / 1600, size.h / 1200) || 1 : 1;
      const visibleW = (size ? size.w / aspect : 1600) / cur.scale;
      const visibleH = (size ? size.h / aspect : 1200) / cur.scale;
      const movedX = Math.abs(cur.x / cur.scale - a.x / a.scale);
      const movedY = Math.abs(cur.y / cur.scale - a.y / a.scale);
      if (movedX < visibleW * 0.5 && movedY < visibleH * 0.5) return;
    }
    const now = performance.now();
    if (now - lastCullAtRef.current < 200) return;
    lastCullAtRef.current = now;
    const v = viewRef.current;
    setLiveCullView({ x: v.x, y: v.y, scale: v.scale });
  }, [viewRef]);

  // Keep the ref + DOM transform in lockstep with committed state (programmatic changes, commits)
  useLayoutEffect(() => {
    viewRef.current = { x: pan.x, y: pan.y, scale };
    viewDirtyRef.current = false;
    if (wheelTimerRef.current !== null) {
      clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = null;
    }
    applyViewToDom();
    setLiveCullView(null);
  }, [pan, scale, applyViewToDom, viewRef]);

  const getBaseView = () => (viewDirtyRef.current ? viewRef.current : { x: pan.x, y: pan.y, scale });

  const cullRect = useMemo<CullRect | null>(() => {
    if (!isLargeGraph || !viewSize) return null;
    return computeCullRect(liveCullView ?? { x: pan.x, y: pan.y, scale }, viewSize);
  }, [isLargeGraph, viewSize, liveCullView, pan, scale]);

  const touchCentroid = () => {
    let sx = 0;
    let sy = 0;
    touchPointersRef.current.forEach((p) => {
      sx += p.x;
      sy += p.y;
    });
    const n = touchPointersRef.current.size || 1;
    return { x: sx / n, y: sy / n };
  };

  const panToClient = (clientX: number, clientY: number) => {
    const screenDx = clientX - canvasPanRef.current.startClientX;
    const screenDy = clientY - canvasPanRef.current.startClientY;
    const rect = containerRef.current?.getBoundingClientRect();
    const w = rect && rect.width > 0 ? rect.width : 1600;
    const h = rect && rect.height > 0 ? rect.height : 1200;
    const aspect = Math.min(w / 1600, h / 1200) || 1;

    viewRef.current = {
      x: canvasPanRef.current.initialPan.x + screenDx / aspect,
      y: canvasPanRef.current.initialPan.y + screenDy / aspect,
      scale: viewRef.current.scale,
    };
    viewDirtyRef.current = true;
    if (panRafRef.current === null) {
      panRafRef.current = requestAnimationFrame(() => {
        panRafRef.current = null;
        applyViewToDom();
      });
    }
    refreshLiveCull();
  };

  // Capture phase: runs even when a card or edge stops the bubbling pointerdown, so a second finger
  // that lands on a card still counts toward the two-finger graph gesture.
  const handleCanvasPointerDownCapture = (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    const target = e.target as HTMLElement | SVGElement;
    if (target.closest('[data-testid="graph-minimap-svg"]')) return;
    const onBg = !target.closest(INTERACTIVE_SELECTOR);
    const pointers = touchPointersRef.current;
    pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      onBg,
      hinted: false,
    });
    if (pointers.size === 2) {
      if (nodeDrag.nodeDragRef.current.isDown) nodeDrag.resetNodeDrag();
      const c = touchCentroid();
      canvasPanRef.current = {
        isPanning: true,
        startClientX: c.x,
        startClientY: c.y,
        initialPan: { x: viewRef.current.x, y: viewRef.current.y },
      };
      setIsCanvasDragging(true);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement | SVGElement;
    if (target.closest(INTERACTIVE_SELECTOR)) return;
    cancelTween();
    if (e.button !== 0 || e.pointerType === 'touch') return;

    canvasPanRef.current = {
      isPanning: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialPan: { x: viewRef.current.x, y: viewRef.current.y },
    };
    setIsCanvasDragging(true);
    if (typeof containerRef.current?.setPointerCapture === 'function') {
      try {
        containerRef.current.setPointerCapture(e.pointerId);
      } catch {
        /* pointer capture unsupported */
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    const isTouch = e.pointerType === 'touch';
    if (isTouch) {
      const t = touchPointersRef.current.get(e.pointerId);
      if (t) {
        t.x = e.clientX;
        t.y = e.clientY;
      }
      if (touchPointersRef.current.size >= 2) {
        if (canvasPanRef.current.isPanning) {
          const c = touchCentroid();
          panToClient(c.x, c.y);
        }
        return;
      }
      if (t && t.onBg && !t.hinted && Math.hypot(e.clientX - t.startX, e.clientY - t.startY) >= TOUCH_MOVE_SLOP / 2) {
        t.hinted = true;
        showTouchHint();
      }
    }

    if (!isTouch && canvasPanRef.current.isPanning) {
      panToClient(e.clientX, e.clientY);
    }

    nodeDrag.handleCanvasNodeDragMove(e, isTouch);
  };

  const handleCanvasPointerCancel = (e: React.PointerEvent) => {
    const isTouch = e.pointerType === 'touch';
    if (isTouch) {
      const t = touchPointersRef.current.get(e.pointerId);
      touchPointersRef.current.delete(e.pointerId);
      if (e.type === 'pointercancel' && t && t.onBg && !t.hinted && !canvasPanRef.current.isPanning) {
        showTouchHint();
      }
    }
    if (canvasPanRef.current.isPanning && (!isTouch || touchPointersRef.current.size < 2)) {
      canvasPanRef.current.isPanning = false;
      setIsCanvasDragging(false);
      if (viewDirtyRef.current) commitLiveView();
      setLiveCullView(null);
    }
    if (nodeDrag.nodeDragRef.current.isDown && (!isTouch || nodeDrag.nodeDragRef.current.pointerId === e.pointerId)) {
      nodeDrag.resetNodeDrag();
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent) => {
    const isTouch = e.pointerType === 'touch';
    if (isTouch) touchPointersRef.current.delete(e.pointerId);
    if (canvasPanRef.current.isPanning && (!isTouch || touchPointersRef.current.size < 2)) {
      canvasPanRef.current.isPanning = false;
      setIsCanvasDragging(false);
      if (viewDirtyRef.current) commitLiveView();
      if (typeof containerRef.current?.releasePointerCapture === 'function') {
        try {
          containerRef.current.releasePointerCapture(e.pointerId);
        } catch {
          /* pointer already released */
        }
      }
    }
    nodeDrag.handleCanvasNodeDragUp(e, isTouch);
  };

  // Wheel Zoom-To-Cursor Handler
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelTween();
      const view = viewRef.current;
      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      const newScale = Math.min(Math.max(view.scale * zoomFactor, minScaleRef.current), maxScaleRef.current);
      if (newScale === view.scale) return;

      const cursor = clientToSvgPoint(e.clientX, e.clientY, svgRef.current, containerRef.current);
      const newPanX = cursor.x - (cursor.x - view.x) * (newScale / view.scale);
      const newPanY = cursor.y - (cursor.y - view.y) * (newScale / view.scale);

      viewRef.current = { x: newPanX, y: newPanY, scale: newScale };
      viewDirtyRef.current = true;
      applyViewToDom();
      refreshLiveCull();
      if (wheelTimerRef.current !== null) clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = setTimeout(commitLiveView, 150);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyViewToDom, commitLiveView, refreshLiveCull, cancelTween, containerRef, svgRef, viewRef]);

  // Two fingers (or an armed card drag) own the gesture: prevent browser scroll/zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      if (!e.cancelable) return;
      if (touchPointersRef.current.size >= 2 || nodeDrag.nodeTouchArmedRef.current) e.preventDefault();
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, [containerRef, touchPointersRef, nodeDrag.nodeTouchArmedRef]);

  // Touch Pinch Zoom Handlers (Wave 0 midpoint-anchored)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      touchStartDistRef.current = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
      if (viewDirtyRef.current) commitLiveView();
      touchStartScaleRef.current = viewRef.current.scale;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchStartDistRef.current > 0) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
      const factor = currentDist / touchStartDistRef.current;
      const view = viewRef.current;
      const newScale = Math.min(Math.max(touchStartScaleRef.current * factor, minScaleRef.current), maxScaleRef.current);
      if (newScale === view.scale) return;

      const midClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midClientY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const mid = clientToSvgPoint(midClientX, midClientY, svgRef.current, containerRef.current);

      viewRef.current = {
        x: mid.x - (mid.x - view.x) * (newScale / view.scale),
        y: mid.y - (mid.y - view.y) * (newScale / view.scale),
        scale: newScale,
      };
      viewDirtyRef.current = true;
      applyViewToDom();
      refreshLiveCull();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      touchStartDistRef.current = 0;
      if (viewDirtyRef.current && !canvasPanRef.current.isPanning) commitLiveView();
    }
  };

  // Programmatic Navigation, Fit & Tween Controls
  const fitAspect = (viewSize ? Math.min(viewSize.w / 1600, viewSize.h / 1200) : 1) || 1;

  const handleZoomIn = () => {
    cancelTween();
    const base = getBaseView();
    const readable = portrait ? PORTRAIT_MIN_PX_PER_UNIT / fitAspect : 0;
    const newScale = Math.min(Math.max(base.scale * 1.2, readable), maxScaleRef.current);
    setScale(newScale);
    setPan({
      x: 800 - (800 - base.x) * (newScale / base.scale),
      y: 600 - (600 - base.y) * (newScale / base.scale),
    });
  };

  const handleZoomOut = () => {
    cancelTween();
    const base = getBaseView();
    const newScale = Math.max(base.scale / 1.2, minScale);
    setScale(newScale);
    setPan({
      x: 800 - (800 - base.x) * (newScale / base.scale),
      y: 600 - (600 - base.y) * (newScale / base.scale),
    });
  };

  const goToView = (t: ViewportTransform, animate: boolean) => {
    cancelTween();
    const reduce = getPrefersReducedMotion();
    if (!animate || reduce || !viewSizeRef.current || typeof requestAnimationFrame === 'undefined') {
      setScale(t.scale);
      setPan({ x: t.x, y: t.y });
      return;
    }
    const from = { ...getBaseView() };
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / HUB_TWEEN_MS);
      const e = 1 - Math.pow(1 - p, 3);
      viewRef.current = {
        x: from.x + (t.x - from.x) * e,
        y: from.y + (t.y - from.y) * e,
        scale: from.scale + (t.scale - from.scale) * e,
      };
      viewDirtyRef.current = true;
      applyViewToDom();
      refreshLiveCull();
      if (p < 1) {
        tweenRafRef.current = requestAnimationFrame(step);
      } else {
        tweenRafRef.current = null;
        commitLiveView();
      }
    };
    tweenRafRef.current = requestAnimationFrame(step);
  };

  const solveFit = (b: WorldBounds, pad: number, maxFitScale = 1.8, readable = true) => {
    const size = viewSize ?? { w: 1600, h: 1200 };
    const insets = viewSize ? measureSafeInsets(containerRef.current) : { top: 0, right: 0, bottom: 0, left: 0 };
    const readableFloor = portrait
      ? (readable ? PORTRAIT_MIN_PX_PER_UNIT : PORTRAIT_OVERVIEW_MIN_PX_PER_UNIT) / fitAspect
      : 0;
    return fitBoundsToSafeArea(
      { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad },
      size,
      insets,
      { minScale: Math.max(minScale, readableFloor), maxScale: Math.max(maxFitScale, readableFloor), anchorTop: portrait },
    );
  };

  const currentPosOf = useCallback(
    (n: GraphNode) =>
      nodeDrag.transientNodePos?.id === n.id
        ? { x: nodeDrag.transientNodePos.x, y: nodeDrag.transientNodePos.y }
        : resolveCardPosition(n.id, graphNodePositions, defaultNodePositions, n),
    [nodeDrag.transientNodePos, graphNodePositions, defaultNodePositions],
  );

  const hubPoints = useMemo(() => clusters.map((c) => ({ id: c.id, ...getClusterHub(c) })), [clusters]);

  const collapsibleBounds = useCallback(
    (hubId: string | null): WorldBounds =>
      computeCollapsibleBounds({
        hubId,
        hubs: hubPoints,
        focusCards: hubId ? (nodesByCluster.get(hubId) ?? []).map(currentPosOf) : [],
        drawnCards: renderNodes.map(currentPosOf),
        textScale: hubText,
        portrait,
      }),
    [hubPoints, nodesByCluster, currentPosOf, renderNodes, hubText, portrait],
  );

  const fitCollapsible = (hubId: string | null, animate: boolean) => {
    const r = solveFit(
      collapsibleBounds(hubId),
      portrait ? 4 : 28,
      portrait ? PORTRAIT_MAX_SCALE : hubId ? MAX_SCALE_DEFAULT : 1.4,
      hubId !== null,
    );
    goToView({ x: r.x, y: r.y, scale: r.scale }, animate);
  };

  const handleResetView = () => {
    setSelectedNode(null);
    if (collapsible && viewSize) {
      fitCollapsible(null, true);
      return;
    }
    if (!collapsible && !showAllNodes && viewSize && visibleNodes.length > 0) {
      handleFitToScreen();
      return;
    }
    cancelTween();
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  const handleFitToScreen = () => {
    if (collapsible) {
      fitCollapsible(null, true);
      return;
    }
    if (visibleNodes.length === 0) {
      handleResetView();
      return;
    }

    let minX = 800 - 60;
    let maxX = 800 + 60;
    let minY = 600 - 60;
    let maxY = 600 + 60;

    visibleNodes.forEach((n) => {
      const { x, y } = currentPosOf(n);
      minX = Math.min(minX, x - 95);
      maxX = Math.max(maxX, x + 95);
      minY = Math.min(minY, y - 47);
      maxY = Math.max(maxY, y + 47);
    });
    if (showAllNodes || !collapsible) {
      clusters.forEach((c) => {
        const hub = getClusterHub(c);
        minX = Math.min(minX, hub.x - 95);
        maxX = Math.max(maxX, hub.x + 95);
        minY = Math.min(minY, hub.y - 55);
        maxY = Math.max(maxY, hub.y + 55);
      });
    }

    const r = solveFit({ minX, minY, maxX, maxY }, 80);
    goToView({ x: r.x, y: r.y, scale: r.scale }, false);
  };

  // Toggling SHOW ALL: fit the whole world on entry; on exit restore the scoped view
  const fitRef = useRef(handleFitToScreen);
  const prevShowAllRef = useRef(showAllNodes);
  useLayoutEffect(() => {
    fitRef.current = handleFitToScreen;
  });
  useLayoutEffect(() => {
    if (prevShowAllRef.current === showAllNodes) return;
    prevShowAllRef.current = showAllNodes;
    if (showAllNodes) {
      fitRef.current();
    } else {
      setShowAllDragPositions({});
      const v = scopedViewRef.current ?? { x: 0, y: 0, scale: 1 };
      setScale(v.scale);
      setPan({ x: v.x, y: v.y });
    }
  }, [showAllNodes, setShowAllDragPositions]);

  // Collapsible hubs: frame everything inside the safe area on first measure, then follow expand / collapse
  const fitCollapsibleRef = useRef(fitCollapsible);
  const didInitialFitRef = useRef(false);
  const lastFitHubRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    fitCollapsibleRef.current = fitCollapsible;
  });
  useLayoutEffect(() => {
    if (!viewSize) return;
    if (!didInitialFitRef.current) {
      didInitialFitRef.current = true;
      lastFitHubRef.current = expandedHubId;
      if (collapsible) {
        fitCollapsibleRef.current(expandedHubId, false);
      } else if (!showAllNodes && visibleNodes.length > 0) {
        fitRef.current();
      }
      return;
    }
    if (!collapsible) return;
    if (lastFitHubRef.current === expandedHubId) return;
    lastFitHubRef.current = expandedHubId;
    fitCollapsibleRef.current(expandedHubId, true);
  }, [collapsible, showAllNodes, visibleNodes.length, viewSize, expandedHubId]);

  const showAllMachines = () => {
    if (showAllNodes) return;
    scopedViewRef.current = { ...getBaseView() };
    setShowAllNodes(true);
    if (soundEnabled) playCyberSound('toggle');
  };

  const toggleShowAll = () => {
    if (!showAllNodes) scopedViewRef.current = { ...getBaseView() };
    setShowAllNodes(!showAllNodes);
    if (soundEnabled) playCyberSound('toggle');
  };

  const handleCenterSelection = () => {
    let targetX = 800;
    let targetY = 600;
    if (selectedNode) {
      targetX =
        nodeDrag.transientNodePos?.id === selectedNode.id
          ? nodeDrag.transientNodePos.x
          : (graphNodePositions[selectedNode.id]?.x ?? defaultNodePositions[selectedNode.id]?.x ?? selectedNode.x);
      targetY =
        nodeDrag.transientNodePos?.id === selectedNode.id
          ? nodeDrag.transientNodePos.y
          : (graphNodePositions[selectedNode.id]?.y ?? defaultNodePositions[selectedNode.id]?.y ?? selectedNode.y);
    }
    const targetScale = Math.max(getBaseView().scale, 1.0);
    setScale(targetScale);
    setPan({ x: 800 - targetX * targetScale, y: 600 - targetY * targetScale });
    if (soundEnabled) playCyberSound('click');
  };

  const handleMinimapPointerEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const targetWorldX = minimapBounds.x + ((e.clientX - rect.left) / rect.width) * minimapBounds.w;
    const targetWorldY = minimapBounds.y + ((e.clientY - rect.top) / rect.height) * minimapBounds.h;
    const liveScale = getBaseView().scale;
    setScale(liveScale);
    setPan({ x: 800 - targetWorldX * liveScale, y: 600 - targetWorldY * liveScale });
  };

  return {
    scale,
    pan,
    isCanvasDragging,
    liveCullView,
    cullRect,
    touchHint,
    fitAspect,
    viewportGRef,
    minimapRectRef,
    isMinimapDraggingRef,
    handleCanvasPointerDownCapture,
    handleCanvasPointerDown,
    handleCanvasPointerMove,
    handleCanvasPointerCancel,
    handleCanvasPointerUp,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleZoomIn,
    handleZoomOut,
    handleResetView,
    handleFitToScreen,
    handleCenterSelection,
    showAllMachines,
    toggleShowAll,
    handleMinimapPointerEvent,
  };
}
