import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { Network, X } from 'lucide-react';
import { Machine } from '../../types';
import { useCtfStore } from '../../store/useCtfStore';
import { useAuthStore } from '../../store/useAuthStore';
import { playCyberSound } from '../../utils/helpers';
import { AttackGraphEdge, AttackNodePosition } from '../../types/graph';
import { exportToObsidianCanvas, exportToSvg, ExportGraphNode } from '../../utils/graphExportUtils';
import { computeAutoLayout } from '../../utils/graphAutoLayout';
import { useGraphHistory, type GraphHistoryBackend } from '../../hooks/useGraphHistory';
import type { GraphNodeCred } from './graph/NodeCredentialsList';
import { hasActiveFocusTrap } from '../../hooks/useFocusTrap';
import { NARROW_QUERY, matchesQuery } from '../../hooks/useMediaQuery';
import { useTheme } from '../../hooks/useTheme';
import { SCOPED_CLUSTER_CAP, decideScopedVisibility } from './graphScopedVisibility';
import type {
  GraphNode,
  ClusterDef,
  ClusterTemplate,
  WorldBounds,
  CanvasThemeTokens,
  ShowAllLayout,
  AttackNodeCardProps,
} from './graph/types';
import { getCanvasThemeTokens } from './graph/themeTokens';
import { getDifficultyColors, extractMachinePorts } from './graph/colors';
import {
  SCOPED_BOUNDS,
  getClusterHub,
  computeShowAllLayout,
  SHOW_ALL_CELL_W,
  SHOW_ALL_CELL_H,
  SHOW_ALL_BOUNDS_PADDING,
} from './graph/layout';
import {
  LOD_SCALE_THRESHOLD,
  LARGE_GRAPH_NODE_COUNT,
  LOD_DOT_SCALE_THRESHOLD,
  isNodeCulled,
  nodeVisibility,
  computeCanvasDelta,
} from './graph/culling';
import { AttackNodeCard } from './graph/AttackNodeCard';
import { MinimapPanel } from './graph/Minimap';
import { GraphToolbar, GraphAuthoringDock } from './graph/GraphToolbar';
import { useGraphLayout } from './graph/useGraphLayout';
import { useHubView } from './graph/useHubView';
import { GraphHudStats } from './graph/GraphHudStats';
import {
  COLLAPSE_MIN_MACHINES,
  NARROW_CANVAS_PX,
  PORTRAIT_MAX_SCALE,
  hubTextScale,
  unionBounds,
} from './graph/hubLayout';
import {
  MAX_SCALE_DEFAULT,
  computeMinimapBounds,
  isEditableElement,
  type ViewportTransform,
} from './graph/graphViewportMath';
import { useGraphNodeDrag, type TouchPointerRecord } from './graph/useGraphNodeDrag';
import { useGraphViewport, useSvgViewSize } from './graph/useGraphViewport';
import { GraphCanvas } from './graph/GraphCanvas';
import { GraphInspectorPanel } from './graph/GraphInspectorPanel';

export type { GraphNode, ClusterDef, ClusterTemplate, WorldBounds, CanvasThemeTokens, ShowAllLayout, AttackNodeCardProps };
export { getCanvasThemeTokens };
export { AttackNodeCard };
export { getDifficultyColors, extractMachinePorts };
export { getClusterHub, computeShowAllLayout, SHOW_ALL_CELL_W, SHOW_ALL_CELL_H };
export { LOD_SCALE_THRESHOLD, LARGE_GRAPH_NODE_COUNT, LOD_DOT_SCALE_THRESHOLD, isNodeCulled, nodeVisibility, computeCanvasDelta };
export type { GraphNodeCred, GraphHistoryBackend };

export interface GraphViewAdapter {
  title?: string;
  positions: Record<string, AttackNodePosition>;
  edges: AttackGraphEdge[];
  historyBackend: GraphHistoryBackend;
  disableHubCollapse?: boolean;
  onActivateNode?: (machine: Machine) => void;
  activateNodeLabel?: string;
  onOpenNodeDetails?: (machine: Machine) => void;
  onDeleteNode?: (machine: Machine) => void;
  getNodeCreds?: (machineId: string) => GraphNodeCred[];
  hudActions?: React.ReactNode;
}

export interface GraphViewProps {
  filteredMachines: Machine[];
  adapter?: GraphViewAdapter;
}

export const GraphView: React.FC<GraphViewProps> = ({ filteredMachines = [], adapter }) => {
  const activeTargetId = useCtfStore((s) => s.activeTargetId);
  const setActiveTarget = useCtfStore((s) => s.setActiveTarget);
  const setSelectedMachineId = useCtfStore((s) => s.setSelectedMachineId);
  const credentials = useCtfStore((s) => s.credentials);
  const soundEnabled = useCtfStore((s) => s.soundEnabled);
  const globalLhost = useCtfStore((s) => s.globalVars.lhost);
  const operatorCallsign = useAuthStore((s) => s.user?.callsign || s.user?.name || '');
  const rigHeaderLabel = operatorCallsign.trim()
    ? `${operatorCallsign.trim().slice(0, 14).toUpperCase()}'S MACHINE`
    : 'YOUR MACHINE';
  const rigLhostLabel =
    globalLhost && globalLhost.trim() && !/x/i.test(globalLhost) && globalLhost.trim() !== '10.10.14.5'
      ? globalLhost.trim()
      : '10.10.14.x';

  const allMachines = useCtfStore((s) => s.machines);
  const ctfNodePositions = useCtfStore((s) => s.graphNodePositions);
  const themePreset = useCtfStore((s) => s.themePreset || 'obsidian');
  const ctfGraphEdges = useCtfStore((s) => s.graphEdges);
  const storedNodePositions = adapter ? adapter.positions : ctfNodePositions;
  const graphEdges = adapter ? adapter.edges : ctfGraphEdges;
  const [personalOnly, setPersonalOnly] = useState(false);

  const {
    addGraphEdge,
    updateGraphEdge,
    deleteGraphEdge,
    setGraphNodePosition,
    applyNodePositions,
    undo,
    redo,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
  } = useGraphHistory(
    adapter ? { backend: adapter.historyBackend, edges: adapter.edges, positions: adapter.positions } : undefined,
  );

  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [isConnectingMode, setIsConnectingMode] = useState(false);
  const [connectingSourceId, setConnectingSourceId] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMinimapOpen, setIsMinimapOpen] = useState(
    () => !matchesQuery('(pointer: coarse)') && !matchesQuery(NARROW_QUERY),
  );
  const [showAllNodes, setShowAllNodes] = useState(false);
  const [showAllDragPositions, setShowAllDragPositions] = useState<Record<string, AttackNodePosition>>({});

  const { isDark } = useTheme();
  const tokens = useMemo(() => getCanvasThemeTokens(themePreset, isDark), [themePreset, isDark]);

  // Shared DOM & interaction refs passed between node drag and viewport gesture engines
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewRef = useRef<ViewportTransform>({ x: 0, y: 0, scale: 1 });
  const layoutBoundsRef = useRef<WorldBounds>(SCOPED_BOUNDS);
  const touchPointersRef = useRef(new Map<number, TouchPointerRecord>());
  const showAllRef = useRef(false);
  showAllRef.current = showAllNodes;
  const graphNodePositions = showAllNodes ? showAllDragPositions : storedNodePositions;

  const viewSize = useSvgViewSize(svgRef);

  // 1. Scoping & Topology Layout
  const linkedEdgeNodeIds = useMemo(() => {
    const ids = new Set<string>();
    graphEdges.forEach((e) => {
      ids.add(e.sourceId);
      ids.add(e.targetId);
    });
    return ids;
  }, [graphEdges]);

  const personalMachines = useMemo(() => {
    if (adapter) return filteredMachines;
    return filteredMachines.filter(
      (m) =>
        Boolean(m.isCustom) ||
        m.platform === 'Custom' ||
        m.id === activeTargetId ||
        m.status !== 'backlog' ||
        Boolean(m.userPwnedAt) ||
        Boolean(m.rootPwnedAt) ||
        linkedEdgeNodeIds.has(m.id),
    );
  }, [adapter, filteredMachines, activeTargetId, linkedEdgeNodeIds]);

  const effectiveFilteredMachines = useMemo(() => {
    if (adapter) return filteredMachines;
    return personalOnly ? personalMachines : filteredMachines;
  }, [adapter, personalOnly, personalMachines, filteredMachines]);

  const universeMachines = useMemo(() => {
    if (adapter || personalOnly) return effectiveFilteredMachines;
    return allMachines.length > 0 ? allMachines : effectiveFilteredMachines;
  }, [adapter, personalOnly, allMachines, effectiveFilteredMachines]);

  const filterActive = effectiveFilteredMachines.length < universeMachines.length;
  const { scopedPool, matchCount } = useMemo(() => {
    if (!filterActive) return { scopedPool: universeMachines, matchCount: universeMachines.length };
    const ids = new Set(effectiveFilteredMachines.map((m) => m.id));
    const matches = universeMachines.filter((m) => ids.has(m.id));
    const allInFirstCap =
      universeMachines.slice(0, SCOPED_CLUSTER_CAP).length >= matches.length &&
      matches.every((m) => universeMachines.indexOf(m) < SCOPED_CLUSTER_CAP);
    return { scopedPool: allInFirstCap ? universeMachines : matches, matchCount: matches.length };
  }, [filterActive, universeMachines, effectiveFilteredMachines]);

  const collapsible = adapter?.disableHubCollapse
    ? false
    : !showAllNodes && universeMachines.length > COLLAPSE_MIN_MACHINES;
  const portrait = collapsible && viewSize !== null && viewSize.w < NARROW_CANVAS_PX;

  const { hubText, rigCaptionFont, rigCaptionW, maxScale } = useMemo(() => {
    const k = portrait ? 1 : hubTextScale(viewSize);
    const captionFont = portrait ? 14 : Math.round(14 * Math.max(k, 1.3));
    return {
      hubText: k,
      rigCaptionFont: captionFont,
      rigCaptionW: portrait ? 210 : Math.ceil(captionFont * 0.62 * 20) + 24,
      maxScale: portrait ? PORTRAIT_MAX_SCALE : MAX_SCALE_DEFAULT,
    };
  }, [portrait, viewSize]);

  const {
    clusters,
    defaultNodePositions,
    clusteredNodes,
    overflowNodes,
    layoutBounds,
    realSubnetCount,
    allNodes,
    hiddenOverflowNodes,
    hubBlocks,
  } = useGraphLayout({
    universeMachines,
    scopedPool,
    showAllNodes,
    storedNodePositions,
    collapsible,
    portrait,
    hubText,
  });

  const hiddenOverflowIds = useMemo(() => new Set(hiddenOverflowNodes.map((n) => n.id)), [hiddenOverflowNodes]);
  const visibleMachineIds = useMemo(
    () => new Set((effectiveFilteredMachines || []).map((m) => m.id)),
    [effectiveFilteredMachines],
  );

  const pinnedMatchingOverflow = showAllNodes
    ? 0
    : overflowNodes.filter((n) => !hiddenOverflowIds.has(n.id) && (!filterActive || visibleMachineIds.has(n.id)))
        .length;
  const scopedVisibility = decideScopedVisibility(showAllNodes ? 0 : matchCount, pinnedMatchingOverflow);

  const visibleNodes = useMemo(
    () => allNodes.filter((n) => visibleMachineIds.has(n.id)),
    [allNodes, visibleMachineIds],
  );

  const { nodesByCluster, expansion: hubExpansion, expandedHubId, renderNodes, collapsedHubOf } = useHubView({
    collapsible,
    clusters,
    clusteredNodes,
    visibleNodes,
    visibleMachineIds,
    filterActive,
  });

  const clusterHubs = useMemo(() => {
    const map = new Map<string, { cluster: ClusterDef; x: number; y: number }>();
    clusters.forEach((c) => {
      const hub = getClusterHub(c);
      map.set(c.id, { cluster: c, x: hub.x, y: hub.y });
    });
    return { map, first: clusters.length > 0 ? map.get(clusters[0].id) : undefined };
  }, [clusters]);

  const hoveredClusterId = hoveredNodeId ? visibleNodes.find((n) => n.id === hoveredNodeId)?.cluster : undefined;

  const expandedBlock = expandedHubId ? hubBlocks[expandedHubId] : undefined;
  const scopedBounds = useMemo<WorldBounds>(
    () =>
      expandedBlock
        ? unionBounds(SCOPED_BOUNDS, {
            minX: expandedBlock.minX - 130,
            minY: expandedBlock.minY - 90,
            maxX: expandedBlock.maxX + 130,
            maxY: expandedBlock.maxY + 90,
          })
        : SCOPED_BOUNDS,
    [expandedBlock],
  );

  layoutBoundsRef.current = showAllNodes ? layoutBounds : scopedBounds;

  const worldBounds = useMemo<WorldBounds>(() => {
    if (!showAllNodes) return scopedBounds;
    let { minX, minY, maxX, maxY } = layoutBounds;
    allNodes.forEach((n) => {
      const p = graphNodePositions[n.id];
      if (!p) return;
      minX = Math.min(minX, p.x - 90 - SHOW_ALL_BOUNDS_PADDING);
      maxX = Math.max(maxX, p.x + 90 + SHOW_ALL_BOUNDS_PADDING);
      minY = Math.min(minY, p.y - 42 - SHOW_ALL_BOUNDS_PADDING);
      maxY = Math.max(maxY, p.y + 42 + SHOW_ALL_BOUNDS_PADDING);
    });
    return { minX, minY, maxX, maxY };
  }, [showAllNodes, scopedBounds, layoutBounds, allNodes, graphNodePositions]);

  const minimapBounds = useMemo(() => computeMinimapBounds(worldBounds), [worldBounds]);
  const isLargeGraph = visibleNodes.length > LARGE_GRAPH_NODE_COUNT;

  // 2. Selection, Node Dragging & Viewport Gesture Engines
  const handleNodeSelect = useCallback(
    (node: GraphNode) => {
      if (isConnectingMode) {
        if (!connectingSourceId) {
          setConnectingSourceId(node.id);
          if (soundEnabled) playCyberSound('click');
        } else if (connectingSourceId !== node.id) {
          const newEdge = addGraphEdge({
            sourceId: connectingSourceId,
            targetId: node.id,
            type: 'pivot-ssh',
            status: 'potential',
          });
          setSelectedEdgeId(newEdge.id);
          setConnectingSourceId(null);
          setIsConnectingMode(false);
          if (soundEnabled) playCyberSound('root');
        } else {
          setConnectingSourceId(null);
          if (soundEnabled) playCyberSound('toggle');
        }
      } else {
        setSelectedNode(node);
        setSelectedEdgeId(null);
      }
    },
    [isConnectingMode, connectingSourceId, addGraphEdge, soundEnabled],
  );

  const nodeDrag = useGraphNodeDrag({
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
  });

  const viewport = useGraphViewport({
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
  });

  const tierScale = viewport.liveCullView?.scale ?? viewport.scale;
  const lodTier: 'full' | 'compact' | 'dot' = !isLargeGraph
    ? 'full'
    : tierScale < LOD_DOT_SCALE_THRESHOLD
      ? 'dot'
      : tierScale < LOD_SCALE_THRESHOLD
        ? 'compact'
        : 'full';
  const animatePulses = !isLargeGraph;

  // 3. Hub Focus, Export, Auto-Layout & Layered Escape
  const pendingHubFocusRef = useRef<string | null>(null);
  const expandedHubIdRef = useRef<string | null>(null);
  expandedHubIdRef.current = expandedHubId;
  useEffect(() => {
    const id = pendingHubFocusRef.current;
    if (id === null) return;
    pendingHubFocusRef.current = null;
    containerRef.current
      ?.querySelector<SVGGElement>(`[data-testid="graph-hub-${id}"]`)
      ?.focus({ preventScroll: true });
  }, [expandedHubId]);

  const hubToggle = hubExpansion.toggle;
  const hubCollapse = hubExpansion.collapse;
  const handleHubToggle = useCallback(
    (clusterId: string) => {
      pendingHubFocusRef.current = clusterId;
      setSelectedNode(null);
      hubToggle(clusterId);
      if (soundEnabled) playCyberSound('click');
    },
    [hubToggle, soundEnabled],
  );

  const foldHub = useCallback(() => {
    pendingHubFocusRef.current = expandedHubIdRef.current;
    setSelectedNode(null);
    hubCollapse();
  }, [hubCollapse]);

  const selectedFoldedInto = selectedNode ? collapsedHubOf(selectedNode.id) : null;
  useEffect(() => {
    if (selectedFoldedInto) setSelectedNode(null);
  }, [selectedFoldedInto]);

  const selectedEdge = useMemo(
    () => graphEdges.find((e) => e.id === selectedEdgeId) || null,
    [graphEdges, selectedEdgeId],
  );
  const edgeSourceMachine = useMemo(
    () => (selectedEdge ? universeMachines.find((m) => m.id === selectedEdge.sourceId) : undefined),
    [selectedEdge, universeMachines],
  );
  const edgeTargetMachine = useMemo(
    () => (selectedEdge ? universeMachines.find((m) => m.id === selectedEdge.targetId) : undefined),
    [selectedEdge, universeMachines],
  );

  const handleExportObsidian = useCallback(() => {
    const nodesForExport: ExportGraphNode[] = [...allNodes, ...hiddenOverflowNodes].map((n) => {
      const curX = graphNodePositions[n.id]?.x ?? defaultNodePositions[n.id]?.x ?? n.x;
      const curY = graphNodePositions[n.id]?.y ?? defaultNodePositions[n.id]?.y ?? n.y;
      return {
        id: n.id,
        name: n.name,
        ip: n.ip,
        os: String(n.os),
        difficulty: String(n.difficulty),
        status: n.status,
        x: curX,
        y: curY,
        machine: n.machine,
      };
    });
    exportToObsidianCanvas(nodesForExport, graphEdges);
    if (soundEnabled) playCyberSound('flag');
  }, [allNodes, hiddenOverflowNodes, graphNodePositions, defaultNodePositions, graphEdges, soundEnabled]);

  const handleExportSvg = useCallback(() => {
    exportToSvg('zerobox-attack-graph-svg');
    if (soundEnabled) playCyberSound('click');
  }, [soundEnabled]);

  const handleAutoLayout = useCallback(() => {
    if (showAllNodes) return;
    if (collapsible) {
      const block = expandedHubId ? hubBlocks[expandedHubId] : undefined;
      const ids = expandedHubId ? (nodesByCluster.get(expandedHubId) ?? []).map((n) => n.id) : [];
      if (!block || ids.length === 0) return;
      const positions = computeAutoLayout(ids, graphEdges, {
        originX: block.minX + 90,
        originY: block.minY + 55,
        maxX: block.maxX - 90,
        maxY: block.maxY - 55,
      });
      applyNodePositions(positions, 'Auto layout');
      if (soundEnabled) playCyberSound('click');
      return;
    }
    const positions = computeAutoLayout(
      allNodes.map((n) => n.id),
      graphEdges,
      { maxX: 1510, maxY: 1150 },
    );
    applyNodePositions(positions, 'Auto layout');
    if (soundEnabled) playCyberSound('click');
  }, [
    allNodes,
    graphEdges,
    applyNodePositions,
    soundEnabled,
    showAllNodes,
    collapsible,
    expandedHubId,
    hubBlocks,
    nodesByCluster,
  ]);

  const escapeStateRef = useRef({ layers: false, hub: false, fullscreen: false, collapseHub: foldHub });
  escapeStateRef.current = {
    layers: Boolean(selectedNode || selectedEdgeId || isConnectingMode || connectingSourceId),
    hub: expandedHubId !== null,
    fullscreen: isFullscreen,
    collapseHub: foldHub,
  };
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const st = escapeStateRef.current;
      if (st.layers) {
        setSelectedNode(null);
        setSelectedEdgeId(null);
        setIsConnectingMode(false);
        setConnectingSourceId(null);
        return;
      }
      const claimed =
        e.defaultPrevented || hasActiveFocusTrap() || Boolean(document.querySelector('[data-escape-open]'));
      if (st.hub) {
        if (claimed || isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
        st.collapseHub();
        return;
      }
      if (st.fullscreen && !claimed) setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSelectEdge = useCallback(
    (edgeId: string) => {
      setSelectedEdgeId(edgeId);
      setSelectedNode(null);
      if (soundEnabled) playCyberSound('click');
    },
    [soundEnabled],
  );

  const handleStartLinkFromNode = useCallback(
    (nodeId: string) => {
      setIsConnectingMode(true);
      setConnectingSourceId(nodeId);
      setSelectedNode(null);
      if (soundEnabled) playCyberSound('click');
    },
    [soundEnabled],
  );

  return (
    <div
      ref={containerRef}
      className={`relative w-full border border-subtle bg-surface-card overflow-hidden font-sans shadow-2xl select-none touch-pan-x touch-pan-y transition-[box-shadow,background-color,border-color,color] duration-300 machined-edge ${
        isFullscreen
          ? 'fixed inset-0 z-modal rounded-none h-dvh'
          : 'rounded-2xl min-h-[420px] h-[calc(100dvh-14.5rem)]'
      }`}
      onPointerDownCapture={viewport.handleCanvasPointerDownCapture}
      onPointerDown={viewport.handleCanvasPointerDown}
      onPointerMove={viewport.handleCanvasPointerMove}
      onPointerUp={viewport.handleCanvasPointerUp}
      onPointerCancel={viewport.handleCanvasPointerCancel}
      onLostPointerCapture={viewport.handleCanvasPointerCancel}
      onContextMenu={(e) => {
        if (touchPointersRef.current.size > 0) e.preventDefault();
      }}
      onTouchStart={viewport.handleTouchStart}
      onTouchMove={viewport.handleTouchMove}
      onTouchEnd={viewport.handleTouchEnd}
      onTouchCancel={viewport.handleTouchEnd}
    >
      {viewport.touchHint !== 'off' && (
        <div
          role="status"
          data-testid="graph-touch-hint"
          className={`pointer-events-none absolute inset-x-0 top-1/2 z-30 flex -translate-y-1/2 justify-center px-4 transition-opacity duration-300 motion-reduce:transition-none ${
            viewport.touchHint === 'fading' ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <span className="rounded-xl border border-subtle bg-surface-elevated/95 px-4 py-2 text-sm font-semibold text-primary shadow-xs backdrop-blur-sm">
            Use two fingers to move the graph
          </span>
        </div>
      )}

      {/* Top HUD & Authoring Dock */}
      <div className="absolute inset-x-4 top-4 z-20 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <GraphHudStats
          title={adapter?.title}
          visibleCount={visibleNodes.length}
          universeCount={universeMachines.length}
          subnetCount={realSubnetCount}
          linkCount={graphEdges.length}
          showAllNodes={showAllNodes}
          filterActive={filterActive}
          showMoreControl={scopedVisibility.showMoreControl}
          hiddenCount={scopedVisibility.hiddenCount}
          expandedHubName={expandedHubId ? (clusters.find((c) => c.id === expandedHubId)?.name ?? '') : undefined}
          personalOnly={!adapter ? personalOnly : undefined}
          personalCount={!adapter ? personalMachines.length : undefined}
          onTogglePersonalOnly={
            !adapter
              ? () => {
                  setPersonalOnly((prev) => !prev);
                  setSelectedNode(null);
                  if (soundEnabled) playCyberSound('toggle');
                }
              : undefined
          }
          extraActions={adapter?.hudActions}
          onToggleShowAll={viewport.toggleShowAll}
          onShowAll={viewport.showAllMachines}
          onCollapseHub={foldHub}
        />

        <GraphAuthoringDock
          isConnectingMode={isConnectingMode}
          onToggleConnecting={() => {
            setIsConnectingMode(!isConnectingMode);
            setConnectingSourceId(null);
            if (soundEnabled) playCyberSound('toggle');
          }}
          handleExportObsidian={handleExportObsidian}
          handleExportSvg={handleExportSvg}
          undo={undo}
          redo={redo}
          canUndo={canUndo}
          canRedo={canRedo}
          undoLabel={undoLabel}
          redoLabel={redoLabel}
          handleAutoLayout={handleAutoLayout}
          autoLayoutDisabled={allNodes.length === 0 || showAllNodes || (collapsible && !expandedHubId)}
          autoLayoutNeedsSubnet={collapsible && !expandedHubId}
          showAllNodes={showAllNodes}
        />
      </div>

      {/* Bottom-Right Floating Zoom / Viewport Pill */}
      <div className="absolute bottom-4 right-4 z-20 pointer-events-none">
        <GraphToolbar
          scale={portrait ? viewport.scale * viewport.fitAspect : viewport.scale}
          handleZoomIn={viewport.handleZoomIn}
          handleZoomOut={viewport.handleZoomOut}
          handleResetView={viewport.handleResetView}
          handleFitToScreen={viewport.handleFitToScreen}
          handleCenterSelection={viewport.handleCenterSelection}
          isFullscreen={isFullscreen}
          setIsFullscreen={setIsFullscreen}
        />
      </div>

      {/* Interactive Vector Connection Mode Banner */}
      {isConnectingMode && (
        <div
          data-testid="connect-vector-banner"
          className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 rounded-lg bg-accent text-on-accent font-semibold text-xs shadow-lg flex items-center gap-2 animate-in fade-in pointer-events-auto font-mono"
        >
          <Network className="w-3.5 h-3.5" />
          <span>{connectingSourceId ? 'Click the machine to link to' : 'Click the machine to link from'}</span>
          <button
            type="button"
            onClick={() => {
              setIsConnectingMode(false);
              setConnectingSourceId(null);
            }}
            className="p-0.5 rounded-md hover:bg-surface-inverse/20 ml-1 font-semibold active:scale-[0.97] transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface-base"
            title="Cancel linking"
            aria-label="Cancel linking"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tactical Minimap & Legend in Canvas Corner */}
      <div
        data-graph-corner="true"
        className="absolute bottom-4 left-4 z-20 flex flex-col items-start gap-2 pointer-events-auto select-none"
      >
        {!expandedHubId && !portrait && (
          <div className="hidden lg:flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3 py-1.5 rounded-xl bg-surface-elevated/95 border border-subtle backdrop-blur-sm shadow-xs text-xs font-sans machined-edge">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-callout-success-fg" />
              <span className="text-secondary">Root (Compromised)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-callout-warn-fg" />
              <span className="text-secondary">Foothold (User)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-accent" />
              <span className="text-secondary">Backlog or recon</span>
            </span>
          </div>
        )}
        <MinimapPanel
          tokens={tokens}
          clusters={clusters}
          graphEdges={graphEdges}
          allNodes={allNodes}
          visibleNodes={renderNodes}
          graphNodePositions={graphNodePositions}
          defaultNodePositions={defaultNodePositions}
          transientNodePos={nodeDrag.transientNodePos}
          selectedNodeId={selectedNode?.id ?? null}
          minimapBounds={minimapBounds}
          isMinimapOpen={isMinimapOpen && !portrait}
          setIsMinimapOpen={setIsMinimapOpen}
          isMinimapDraggingRef={viewport.isMinimapDraggingRef}
          handleMinimapPointerEvent={viewport.handleMinimapPointerEvent}
          minimapRectRef={viewport.minimapRectRef}
          pan={viewport.pan}
          scale={viewport.scale}
        />
      </div>

      {/* Interactive SVG Canvas */}
      <GraphCanvas
        svgRef={svgRef}
        viewportGRef={viewport.viewportGRef}
        isCanvasDragging={viewport.isCanvasDragging}
        pan={viewport.pan}
        scale={viewport.scale}
        tokens={tokens}
        isDark={isDark}
        clusters={clusters}
        clusterHubs={clusterHubs}
        hoveredClusterId={hoveredClusterId}
        collapsible={collapsible}
        expandedHubId={expandedHubId}
        hubText={hubText}
        portrait={portrait}
        nodesByCluster={nodesByCluster}
        filterActive={filterActive}
        visibleMachineIds={visibleMachineIds}
        onHubToggle={handleHubToggle}
        renderNodes={renderNodes}
        allNodes={allNodes}
        graphEdges={graphEdges}
        hiddenOverflowIds={hiddenOverflowIds}
        graphNodePositions={graphNodePositions}
        defaultNodePositions={defaultNodePositions}
        transientNodePos={nodeDrag.transientNodePos}
        selectedNodeId={selectedNode?.id ?? null}
        hoveredNodeId={hoveredNodeId}
        focusedNodeId={focusedNodeId}
        connectingSourceId={connectingSourceId}
        selectedEdgeId={selectedEdgeId}
        collapsedHubOf={collapsedHubOf}
        cullRect={viewport.cullRect}
        lodTier={lodTier}
        animatePulses={animatePulses}
        rigHeaderLabel={rigHeaderLabel}
        rigLhostLabel={rigLhostLabel}
        rigCaptionFont={rigCaptionFont}
        rigCaptionW={rigCaptionW}
        onSelectEdge={handleSelectEdge}
        onSelectNode={nodeDrag.handleNodeSelectStable}
        onHoverNode={setHoveredNodeId}
        onFocusNode={setFocusedNodeId}
        onNodePointerDown={nodeDrag.handleNodePointerDown}
        onNodePointerMove={nodeDrag.handleNodePointerMove}
        onNodePointerUp={nodeDrag.handleNodePointerUp}
      />

      {/* Node Flyout & Edge Inspector Drawer */}
      <GraphInspectorPanel
        selectedNode={selectedNode}
        selectedEdge={selectedEdge}
        edgeSourceMachine={edgeSourceMachine}
        edgeTargetMachine={edgeTargetMachine}
        credentials={credentials}
        adapter={adapter}
        isFullscreen={isFullscreen}
        soundEnabled={soundEnabled}
        onCloseNode={() => setSelectedNode(null)}
        onStartLinkFromNode={handleStartLinkFromNode}
        onActivateTarget={setActiveTarget}
        onOpenMachineDetails={setSelectedMachineId}
        onCloseEdge={() => setSelectedEdgeId(null)}
        onUpdateEdge={updateGraphEdge}
        onDeleteEdge={deleteGraphEdge}
      />
    </div>
  );
};
