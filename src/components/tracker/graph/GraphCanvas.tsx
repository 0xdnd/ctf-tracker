import React from 'react';
import { ATTACK_EDGE_META, ATTACK_EDGE_TYPES, type AttackGraphEdge, type AttackNodePosition } from '../../../types/graph';
import { AttackNodeCard } from './AttackNodeCard';
import { centerX, centerY } from './constants';
import { nodeVisibility } from './culling';
import { GraphEdgeLayer, type ClusterHubLookup } from './GraphEdgeLayer';
import type { CullRect } from './graphViewportMath';
import { HubCluster } from './HubCluster';
import { getClusterHub } from './layout';
import type { CanvasThemeTokens, ClusterDef, GraphNode } from './types';

const EMPTY_NODES: GraphNode[] = [];

export interface GraphCanvasProps {
  svgRef: React.RefObject<SVGSVGElement>;
  viewportGRef: React.RefObject<SVGGElement>;
  isCanvasDragging: boolean;
  pan: { x: number; y: number };
  scale: number;
  tokens: CanvasThemeTokens;
  isDark: boolean;
  clusters: ClusterDef[];
  clusterHubs: ClusterHubLookup;
  hoveredClusterId: string | undefined;
  collapsible: boolean;
  expandedHubId: string | null;
  hubText: number;
  portrait: boolean;
  nodesByCluster: Map<string, GraphNode[]>;
  filterActive: boolean;
  visibleMachineIds: Set<string>;
  onHubToggle: (clusterId: string) => void;
  renderNodes: GraphNode[];
  allNodes: GraphNode[];
  graphEdges: AttackGraphEdge[];
  hiddenOverflowIds: Set<string>;
  graphNodePositions: Record<string, AttackNodePosition>;
  defaultNodePositions: Record<string, AttackNodePosition>;
  transientNodePos: { id: string; x: number; y: number } | null;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  focusedNodeId: string | null;
  connectingSourceId: string | null;
  selectedEdgeId: string | null;
  collapsedHubOf: (id: string) => string | null;
  cullRect: CullRect | null;
  lodTier: 'full' | 'compact' | 'dot';
  animatePulses: boolean;
  rigHeaderLabel: string;
  rigLhostLabel: string;
  rigCaptionFont: number;
  rigCaptionW: number;
  onSelectEdge: (edgeId: string) => void;
  onSelectNode: (node: GraphNode) => void;
  onHoverNode: (id: string | null) => void;
  onFocusNode: (id: string | null) => void;
  onNodePointerDown: (e: React.PointerEvent<SVGGElement>, node: GraphNode) => void;
  onNodePointerMove: (e: React.PointerEvent<SVGGElement>, node: GraphNode) => void;
  onNodePointerUp: (e: React.PointerEvent<SVGGElement>, node: GraphNode) => void;
}

export const GraphCanvas: React.FC<GraphCanvasProps> = ({
  svgRef,
  viewportGRef,
  isCanvasDragging,
  pan,
  scale,
  tokens,
  isDark,
  clusters,
  clusterHubs,
  hoveredClusterId,
  collapsible,
  expandedHubId,
  hubText,
  portrait,
  nodesByCluster,
  filterActive,
  visibleMachineIds,
  onHubToggle,
  renderNodes,
  allNodes,
  graphEdges,
  hiddenOverflowIds,
  graphNodePositions,
  defaultNodePositions,
  transientNodePos,
  selectedNodeId,
  hoveredNodeId,
  focusedNodeId,
  connectingSourceId,
  selectedEdgeId,
  collapsedHubOf,
  cullRect,
  lodTier,
  animatePulses,
  rigHeaderLabel,
  rigLhostLabel,
  rigCaptionFont,
  rigCaptionW,
  onSelectEdge,
  onSelectNode,
  onHoverNode,
  onFocusNode,
  onNodePointerDown,
  onNodePointerMove,
  onNodePointerUp,
}) => (
  <div
    id="graph-canvas"
    className={`w-full h-full overflow-hidden ${isCanvasDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
  >
    <svg
      ref={svgRef}
      id="zerobox-attack-graph-svg"
      data-testid="graph-viewport-svg"
      className="w-full h-full pointer-events-auto"
      viewBox="0 0 1600 1200"
    >
      <defs>
        <pattern id="graph-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="12" r={isDark ? '1' : '1.15'} fill={tokens.gridColor} opacity={isDark ? '0.24' : '0.42'} />
        </pattern>
        <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="clusterGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={tokens.accent} stopOpacity="0.3" />
          <stop offset="100%" stopColor={tokens.accent} stopOpacity="0" />
        </radialGradient>
        {ATTACK_EDGE_TYPES.map((t) => {
          const meta = ATTACK_EDGE_META[t];
          return (
            <marker
              key={`arrow-${t}`}
              id={`arrow-${t}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill={meta.color} />
            </marker>
          );
        })}
      </defs>

      {/* Oversized so the letterbox area around the 1600x1200 basis (tall phones, wide windows) is painted too */}
      <rect x="-3000" y="-3000" width="7600" height="7200" fill={tokens.canvasBg} className="pointer-events-none" />
      <rect x="-3000" y="-3000" width="7600" height="7200" fill="url(#graph-grid)" className="pointer-events-none" />

      {/* INNER VIEWPORT TRANSFORM GROUP */}
      <g
        ref={viewportGRef}
        id="canvas-viewport"
        data-testid="canvas-viewport"
        transform={`translate(${pan.x}, ${pan.y}) scale(${scale})`}
        style={{ transformOrigin: '0 0' }}
      >
        {/* Subnet Cluster Hubs & Radiating Background Paths */}
        {clusters.map((cluster) => {
          const hub = getClusterHub(cluster);
          return (
            <HubCluster
              key={cluster.id}
              cluster={cluster}
              x={hub.x}
              y={hub.y}
              tokens={tokens}
              isHovered={hoveredClusterId === cluster.id}
              collapsible={collapsible}
              expanded={expandedHubId === cluster.id}
              textScale={expandedHubId ? 1 : hubText}
              portrait={portrait}
              hidden={portrait && expandedHubId !== null && expandedHubId !== cluster.id}
              nodes={nodesByCluster.get(cluster.id) ?? EMPTY_NODES}
              matchedIds={filterActive ? visibleMachineIds : null}
              onToggle={onHubToggle}
            />
          );
        })}

        <GraphEdgeLayer
          layer="hub-spokes"
          renderNodes={renderNodes}
          allNodes={allNodes}
          clusterHubs={clusterHubs}
          graphEdges={graphEdges}
          hiddenOverflowIds={hiddenOverflowIds}
          graphNodePositions={graphNodePositions}
          defaultNodePositions={defaultNodePositions}
          transientNodePos={transientNodePos}
          selectedNodeId={selectedNodeId}
          hoveredNodeId={hoveredNodeId}
          selectedEdgeId={selectedEdgeId}
          collapsedHubOf={collapsedHubOf}
          portrait={portrait}
          expandedHubId={expandedHubId}
          tokens={tokens}
          onSelectEdge={onSelectEdge}
        />

        {/* Pure SVG Machine Node Cards (<AttackNodeCard>) */}
        <g
          key={collapsible ? `cards-${expandedHubId ?? 'none'}` : 'cards'}
          className={collapsible ? 'animate-in fade-in duration-200 motion-reduce:animate-none' : undefined}
        >
          {renderNodes.map((node) => {
            const currentX =
              transientNodePos?.id === node.id
                ? transientNodePos.x
                : (graphNodePositions[node.id]?.x ?? defaultNodePositions[node.id]?.x ?? node.x);
            const currentY =
              transientNodePos?.id === node.id
                ? transientNodePos.y
                : (graphNodePositions[node.id]?.y ?? defaultNodePositions[node.id]?.y ?? node.y);

            const isSelected = selectedNodeId === node.id;
            const isHovered = hoveredNodeId === node.id;
            const isConnectingSource = connectingSourceId === node.id;

            const visibility = nodeVisibility(
              cullRect?.outer ?? null,
              cullRect?.inner ?? null,
              currentX,
              currentY,
              isSelected ||
                isHovered ||
                isConnectingSource ||
                focusedNodeId === node.id ||
                transientNodePos?.id === node.id,
            );
            if (visibility === 'culled') return null;
            const cardLod = visibility === 'ring' && lodTier === 'full' ? 'compact' : lodTier;

            return (
              <AttackNodeCard
                key={node.id}
                node={node}
                x={currentX}
                y={currentY}
                animate={animatePulses}
                lod={cardLod}
                isFocused={focusedNodeId === node.id}
                isSelected={isSelected}
                isHovered={isHovered}
                isConnectingSource={isConnectingSource}
                isDark={isDark}
                tokens={tokens}
                onSelect={onSelectNode}
                onHover={onHoverNode}
                onFocusChange={onFocusNode}
                onPointerDown={onNodePointerDown}
                onPointerMove={onNodePointerMove}
                onPointerUp={onNodePointerUp}
              />
            );
          })}
        </g>

        {/* Custom pivot vectors render above machine cards so midpoint pills never get sliced behind cards */}
        <GraphEdgeLayer
          layer="attack-edges"
          renderNodes={renderNodes}
          allNodes={allNodes}
          clusterHubs={clusterHubs}
          graphEdges={graphEdges}
          hiddenOverflowIds={hiddenOverflowIds}
          graphNodePositions={graphNodePositions}
          defaultNodePositions={defaultNodePositions}
          transientNodePos={transientNodePos}
          selectedNodeId={selectedNodeId}
          hoveredNodeId={hoveredNodeId}
          selectedEdgeId={selectedEdgeId}
          collapsedHubOf={collapsedHubOf}
          portrait={portrait}
          expandedHubId={expandedHubId}
          tokens={tokens}
          onSelectEdge={onSelectEdge}
        />

        {/* Central Operator Node (Kali Attack Rig) */}
        <g
          data-graph-rig="true"
          className="pointer-events-none select-none"
          style={portrait && expandedHubId ? { display: 'none' } : undefined}
        >
          <circle cx={centerX} cy={centerY} r="70" fill="url(#centerGlow)" />
          <circle
            cx={centerX}
            cy={centerY}
            r="34"
            fill={tokens.cardBg}
            stroke={tokens.statusRoot}
            strokeWidth="2.4"
          />
          <circle cx={centerX} cy={centerY} r="12" fill={tokens.statusRoot} />
          <rect
            x={centerX - rigCaptionW / 2}
            y={centerY + 36}
            width={rigCaptionW}
            height={rigCaptionFont * 3.6}
            rx="6"
            fill={tokens.cardBg}
            fillOpacity="0.95"
            stroke={tokens.statusRoot}
            strokeWidth="1.2"
          />
          <text
            x={centerX}
            y={centerY + 36 + rigCaptionFont * 1.5}
            fill={tokens.statusRoot}
            fontSize={rigCaptionFont}
            fontFamily="monospace"
            fontWeight="bold"
            textAnchor="middle"
          >
            {rigHeaderLabel}
          </text>
          <text
            x={centerX}
            y={centerY + 36 + rigCaptionFont * 2.9}
            fill={tokens.accent}
            fontSize={rigCaptionFont}
            fontFamily="monospace"
            textAnchor="middle"
          >
            {`${rigLhostLabel} (your IP)`}
          </text>
        </g>
      </g>
    </svg>
  </div>
);
