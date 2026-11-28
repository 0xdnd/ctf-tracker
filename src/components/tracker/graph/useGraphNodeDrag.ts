import React, { useState, useRef, useLayoutEffect, useEffect, useCallback } from 'react';
import type { AttackNodePosition } from '../../../types/graph';
import type { GraphNode, WorldBounds } from './types';
import {
  TOUCH_LONG_PRESS_MS,
  TOUCH_MOVE_SLOP,
  screenDeltaToCanvasDelta,
  type ViewportTransform,
} from './graphViewportMath';

export interface TouchPointerRecord {
  x: number;
  y: number;
  startX: number;
  startY: number;
  onBg: boolean;
  hinted: boolean;
}

interface NodeDragState {
  isDown: boolean;
  isDragging: boolean;
  nodeId: string | null;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  initialPos: { x: number; y: number };
  currentPos: { x: number; y: number };
}

const IDLE_NODE_DRAG: NodeDragState = {
  isDown: false,
  isDragging: false,
  nodeId: null,
  pointerId: -1,
  startClientX: 0,
  startClientY: 0,
  initialPos: { x: 0, y: 0 },
  currentPos: { x: 0, y: 0 },
};

export interface UseGraphNodeDragOptions {
  svgRef: React.RefObject<SVGSVGElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  viewRef: React.MutableRefObject<ViewportTransform>;
  layoutBoundsRef: React.MutableRefObject<WorldBounds>;
  touchPointersRef: React.MutableRefObject<Map<number, TouchPointerRecord>>;
  showAllRef: React.MutableRefObject<boolean>;
  graphNodePositions: Record<string, AttackNodePosition>;
  defaultNodePositions: Record<string, AttackNodePosition>;
  setGraphNodePosition: (id: string, pos: AttackNodePosition) => void;
  setShowAllDragPositions: React.Dispatch<React.SetStateAction<Record<string, AttackNodePosition>>>;
  handleNodeSelect: (node: GraphNode) => void;
}

export interface UseGraphNodeDragResult {
  transientNodePos: { id: string; x: number; y: number } | null;
  nodeDragRef: React.MutableRefObject<NodeDragState>;
  nodeTouchArmedRef: React.MutableRefObject<boolean>;
  resetNodeDrag: () => void;
  handleNodeSelectStable: (node: GraphNode) => void;
  handleNodePointerDown: (e: React.PointerEvent<SVGGElement>, node: GraphNode) => void;
  handleNodePointerMove: (e: React.PointerEvent<SVGGElement>, node: GraphNode) => void;
  handleNodePointerUp: (e: React.PointerEvent<SVGGElement>, node: GraphNode) => void;
  handleCanvasNodeDragMove: (e: React.PointerEvent, isTouch: boolean) => void;
  handleCanvasNodeDragUp: (e: React.PointerEvent, isTouch: boolean) => void;
}

export function useGraphNodeDrag({
  svgRef,
  containerRef,
  viewRef,
  layoutBoundsRef,
  touchPointersRef,
  showAllRef,
  graphNodePositions,
  defaultNodePositions,
  setGraphNodePosition,
  setShowAllDragPositions,
  handleNodeSelect,
}: UseGraphNodeDragOptions): UseGraphNodeDragResult {
  // Transient local node dragging position buffer (120 FPS performance)
  const [transientNodePos, setTransientNodePos] = useState<{ id: string; x: number; y: number } | null>(null);

  const nodeDragRef = useRef<NodeDragState>({ ...IDLE_NODE_DRAG });
  // Touch card drag arms after a long press; until then one finger scrolls the page.
  const nodeTouchArmedRef = useRef(false);
  const nodeLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearNodeTouchPress = useCallback(() => {
    nodeTouchArmedRef.current = false;
    if (nodeLongPressTimerRef.current !== null) {
      clearTimeout(nodeLongPressTimerRef.current);
      nodeLongPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearNodeTouchPress(), [clearNodeTouchPress]);

  // Keeps dragged cards inside the layout's world (scoped: 90..1510 x 50..1150)
  const clampNodePos = useCallback(
    (x: number, y: number) => {
      const b = layoutBoundsRef.current;
      return {
        x: Math.round(Math.max(b.minX + 90, Math.min(b.maxX - 90, x))),
        y: Math.round(Math.max(b.minY + 50, Math.min(b.maxY - 50, y))),
      };
    },
    [layoutBoundsRef],
  );

  const getCanvasDelta = useCallback(
    (screenDx: number, screenDy: number) =>
      screenDeltaToCanvasDelta(screenDx, screenDy, viewRef.current.scale, svgRef.current, containerRef.current),
    [viewRef, svgRef, containerRef],
  );

  // Latest-value refs keep the node callbacks identity-stable so AttackNodeCard's memo holds
  const selectRef = useRef(handleNodeSelect);
  const positionsRef = useRef({ graphNodePositions, defaultNodePositions });
  const setGraphNodePositionRef = useRef(setGraphNodePosition);
  useLayoutEffect(() => {
    selectRef.current = handleNodeSelect;
    positionsRef.current = { graphNodePositions, defaultNodePositions };
    setGraphNodePositionRef.current = setGraphNodePosition;
  });

  // Scoped: persisted + undoable. SHOW ALL: component-local only (never touches the store/history).
  const commitNodePosition = useCallback(
    (id: string, pos: AttackNodePosition) => {
      if (showAllRef.current) {
        setShowAllDragPositions((prev) => ({ ...prev, [id]: pos }));
      } else {
        setGraphNodePositionRef.current(id, pos);
      }
    },
    [showAllRef, setShowAllDragPositions],
  );

  const resetNodeDrag = useCallback(() => {
    clearNodeTouchPress();
    nodeDragRef.current = { ...IDLE_NODE_DRAG };
    setTransientNodePos(null);
  }, [clearNodeTouchPress]);

  // Suppresses the synthetic trailing browser `click` that fires immediately after a node drag ends.
  const suppressClickNodeIdRef = useRef<string | null>(null);
  const handleNodeSelectStable = useCallback((node: GraphNode) => {
    if (suppressClickNodeIdRef.current === node.id) {
      suppressClickNodeIdRef.current = null;
      return;
    }
    selectRef.current(node);
  }, []);

  const handleNodePointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>, node: GraphNode) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      suppressClickNodeIdRef.current = null;
      const isTouch = e.pointerType === 'touch';
      // A second finger makes this a graph gesture (started in the capture handler), not a card press
      if (isTouch && touchPointersRef.current.size >= 2) return;

      if (typeof e.currentTarget.setPointerCapture === 'function') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* pointer capture unsupported */
        }
      }

      const { graphNodePositions: storedPositions, defaultNodePositions: basePositions } = positionsRef.current;
      const currentX = storedPositions[node.id]?.x ?? basePositions[node.id]?.x ?? node.x;
      const currentY = storedPositions[node.id]?.y ?? basePositions[node.id]?.y ?? node.y;

      nodeDragRef.current = {
        isDown: true,
        isDragging: false,
        nodeId: node.id,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        initialPos: { x: currentX, y: currentY },
        currentPos: { x: currentX, y: currentY },
      };

      // Touch: a single finger scrolls the page; the card only becomes draggable after a long press
      clearNodeTouchPress();
      if (isTouch) {
        const pid = e.pointerId;
        nodeLongPressTimerRef.current = setTimeout(() => {
          nodeLongPressTimerRef.current = null;
          if (nodeDragRef.current.isDown && nodeDragRef.current.pointerId === pid) {
            nodeTouchArmedRef.current = true;
          }
        }, TOUCH_LONG_PRESS_MS);
      }
    },
    [clearNodeTouchPress, touchPointersRef],
  );

  const handleNodePointerMove = useCallback(
    (e: React.PointerEvent<SVGGElement>, node: GraphNode) => {
      if (!nodeDragRef.current.isDown || nodeDragRef.current.nodeId !== node.id) return;

      const screenDx = e.clientX - nodeDragRef.current.startClientX;
      const screenDy = e.clientY - nodeDragRef.current.startClientY;
      const dist = Math.hypot(screenDx, screenDy);

      if (e.pointerType === 'touch' && !nodeTouchArmedRef.current) {
        // Moved before the long press armed: this is a page scroll, not a card drag
        if (dist >= TOUCH_MOVE_SLOP) {
          clearNodeTouchPress();
          nodeDragRef.current = { ...IDLE_NODE_DRAG };
        }
        return;
      }

      if (dist >= 4) {
        nodeDragRef.current.isDragging = true;
      }

      if (nodeDragRef.current.isDragging) {
        const { dx, dy } = getCanvasDelta(screenDx, screenDy);
        const clamped = clampNodePos(
          nodeDragRef.current.initialPos.x + dx,
          nodeDragRef.current.initialPos.y + dy,
        );
        nodeDragRef.current.currentPos = clamped;
        setTransientNodePos({ id: node.id, x: clamped.x, y: clamped.y });
      }
    },
    [getCanvasDelta, clampNodePos, clearNodeTouchPress],
  );

  const handleNodePointerUp = useCallback(
    (e: React.PointerEvent<SVGGElement>, node: GraphNode) => {
      if (!nodeDragRef.current.isDown || nodeDragRef.current.nodeId !== node.id) return;
      e.stopPropagation();

      if (typeof e.currentTarget.releasePointerCapture === 'function') {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          /* pointer already released */
        }
      }

      if (nodeDragRef.current.isDragging) {
        commitNodePosition(node.id, nodeDragRef.current.currentPos);
      } else {
        // Clean click without movement threshold: select node or connect vector
        selectRef.current(node);
      }
      // Swallow the trailing synthetic browser `click` for BOTH drag and clean pointerup so:
      //  - clean clicks never double-fire (breaking Toolbar "Add link" / closing GraphEdgeInspectorDrawer)
      //  - drags never erroneously pop open the node flyout or select a link source.
      suppressClickNodeIdRef.current = node.id;
      const upNodeId = node.id;
      setTimeout(() => {
        if (suppressClickNodeIdRef.current === upNodeId) suppressClickNodeIdRef.current = null;
      }, 0);

      resetNodeDrag();
    },
    [commitNodePosition, resetNodeDrag],
  );

  const handleCanvasNodeDragMove = useCallback(
    (e: React.PointerEvent, isTouch: boolean) => {
      if (!nodeDragRef.current.isDown || !nodeDragRef.current.nodeId) return;
      if (isTouch && !nodeTouchArmedRef.current) return;

      const screenDx = e.clientX - nodeDragRef.current.startClientX;
      const screenDy = e.clientY - nodeDragRef.current.startClientY;
      if (Math.hypot(screenDx, screenDy) >= 4) {
        nodeDragRef.current.isDragging = true;
      }

      if (nodeDragRef.current.isDragging) {
        const { dx, dy } = getCanvasDelta(screenDx, screenDy);
        const clamped = clampNodePos(
          nodeDragRef.current.initialPos.x + dx,
          nodeDragRef.current.initialPos.y + dy,
        );
        nodeDragRef.current.currentPos = clamped;
        setTransientNodePos({ id: nodeDragRef.current.nodeId, x: clamped.x, y: clamped.y });
      }
    },
    [getCanvasDelta, clampNodePos],
  );

  const handleCanvasNodeDragUp = useCallback(
    (e: React.PointerEvent, isTouch: boolean) => {
      if (
        nodeDragRef.current.isDown &&
        nodeDragRef.current.nodeId &&
        (!isTouch || nodeDragRef.current.pointerId === e.pointerId)
      ) {
        const nodeId = nodeDragRef.current.nodeId;
        if (nodeDragRef.current.isDragging) {
          commitNodePosition(nodeId, nodeDragRef.current.currentPos);
        }
        resetNodeDrag();
      }
    },
    [commitNodePosition, resetNodeDrag],
  );

  return {
    transientNodePos,
    nodeDragRef,
    nodeTouchArmedRef,
    resetNodeDrag,
    handleNodeSelectStable,
    handleNodePointerDown,
    handleNodePointerMove,
    handleNodePointerUp,
    handleCanvasNodeDragMove,
    handleCanvasNodeDragUp,
  };
}
