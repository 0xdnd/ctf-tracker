import React, { useMemo } from 'react';
import { ATTACK_EDGE_META, type AttackGraphEdge, type AttackNodePosition } from '../../../types/graph';
import { centerX, centerY } from './constants';
import type { CanvasThemeTokens, ClusterDef, GraphNode } from './types';
import {
  HUB_DOCK_R,
  HUB_DOCK_R_PORTRAIT,
  cardinalHubAnchors,
  cardinalNodeAnchors,
  nearestAnchorPair,
  nearestAnchorToPoint,
} from './graphViewportMath';

export interface ClusterHubLookup {
  map: Map<string, { cluster: ClusterDef; x: number; y: number }>;
  first: { cluster: ClusterDef; x: number; y: number } | undefined;
}

const MAX_EDGE_LABEL_CHARS = 14;
const EDGE_CAPSULE_MIN_W = 76;
const EDGE_CAPSULE_CHAR_W = 7.0;
const EDGE_CAPSULE_PAD_X = 18;

export function formatEdgeBadgeText(rawLabel: string, port?: number): string {
  const trimmed = rawLabel.trim();
  const hasPort = typeof port === 'number' && Number.isFinite(port) && port > 0;
  const trailingPortRe = hasPort ? new RegExp(`\\s*:${port}(?!\\d)\\s*$`) : null;
  const base = trailingPortRe ? trimmed.replace(trailingPortRe, '').trim() || trimmed : trimmed;
  const shortLabel =
    base.length > MAX_EDGE_LABEL_CHARS ? `${base.slice(0, MAX_EDGE_LABEL_CHARS - 1)}…` : base;
  if (!hasPort) return shortLabel;
  if (new RegExp(`:${port}(?!\\d)`).test(shortLabel)) return shortLabel;
  return shortLabel ? `${shortLabel} :${port}` : `:${port}`;
}

export function computeEdgeCapsuleWidth(badgeText: string): number {
  return Math.max(EDGE_CAPSULE_MIN_W, Math.ceil(badgeText.length * EDGE_CAPSULE_CHAR_W) + EDGE_CAPSULE_PAD_X);
}

export interface GraphEdgeLayerProps {
  renderNodes: GraphNode[];
  allNodes: GraphNode[];
  clusterHubs: ClusterHubLookup;
  graphEdges: AttackGraphEdge[];
  hiddenOverflowIds: Set<string>;
  graphNodePositions: Record<string, AttackNodePosition>;
  defaultNodePositions: Record<string, AttackNodePosition>;
  transientNodePos: { id: string; x: number; y: number } | null;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  selectedEdgeId: string | null;
  collapsedHubOf: (id: string) => string | null;
  portrait: boolean;
  expandedHubId: string | null;
  tokens: CanvasThemeTokens;
  onSelectEdge: (edgeId: string) => void;
  layer?: 'all' | 'hub-spokes' | 'attack-edges';
}

export const GraphEdgeLayer: React.FC<GraphEdgeLayerProps> = ({
  renderNodes,
  allNodes,
  clusterHubs,
  graphEdges,
  hiddenOverflowIds,
  graphNodePositions,
  defaultNodePositions,
  transientNodePos,
  selectedNodeId,
  hoveredNodeId,
  selectedEdgeId,
  collapsedHubOf,
  portrait,
  expandedHubId,
  tokens,
  onSelectEdge,
  layer = 'all',
}) => {
  const allNodeById = useMemo(() => {
    const map = new Map<string, GraphNode>();
    allNodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [allNodes]);

  const dock = portrait ? HUB_DOCK_R_PORTRAIT : HUB_DOCK_R;

  const resolvePos = (nodeId: string, fallbackX = centerX, fallbackY = centerY) => {
    if (transientNodePos?.id === nodeId) return { x: transientNodePos.x, y: transientNodePos.y };
    const stored = graphNodePositions[nodeId] ?? defaultNodePositions[nodeId];
    if (stored) return stored;
    const node = allNodeById.get(nodeId);
    return { x: node?.x ?? fallbackX, y: node?.y ?? fallbackY };
  };

  const showHubSpokes = layer === 'all' || layer === 'hub-spokes';
  const showAttackEdges = layer === 'all' || layer === 'attack-edges';

  return (
    <>
      {/* Tactical Edges from Subnet Hubs to Target Nodes */}
      {showHubSpokes && renderNodes.map((node) => {
        const hub = clusterHubs.map.get(node.cluster) ?? clusterHubs.first;
        const clusterX = hub ? hub.x : centerX;
        const clusterY = hub ? hub.y : centerY;

        const { x: currentX, y: currentY } = resolvePos(node.id, node.x, node.y);
        const targetAnchor = nearestAnchorToPoint(cardinalNodeAnchors(currentX, currentY), clusterX, clusterY);

        const isRooted = node.status === 'root' || node.status === 'completed';
        const isFoothold = node.status === 'foothold';
        const isSelected = selectedNodeId === node.id;
        const isHovered = hoveredNodeId === node.id;

        return (
          <line
            key={`edge-${node.id}`}
            x1={clusterX}
            y1={clusterY}
            x2={targetAnchor.x}
            y2={targetAnchor.y}
            stroke={
              isSelected
                ? tokens.accent
                : isRooted
                  ? tokens.statusRoot
                  : isFoothold
                    ? tokens.statusFoothold
                    : tokens.accent
            }
            strokeWidth={isSelected ? 2.5 : isHovered ? 2 : isRooted ? 1.8 : 1}
            strokeDasharray={isSelected || isRooted ? 'none' : '3 3'}
            opacity={isSelected ? 1 : isHovered ? 0.9 : isRooted ? 0.75 : 0.35}
          />
        );
      })}

      {/* Custom Attack Vectors & Pivot Tunnel Edges (Milestone 3) */}
      {showAttackEdges && graphEdges.map((edge) => {
        if (hiddenOverflowIds.has(edge.sourceId) || hiddenOverflowIds.has(edge.targetId)) return null;
        const meta = ATTACK_EDGE_META[edge.type] || ATTACK_EDGE_META['pivot-ssh'];
        const isSelectedEdge = selectedEdgeId === edge.id;

        const srcPos = resolvePos(edge.sourceId);
        const tgtPos = resolvePos(edge.targetId);

        const srcHub = collapsedHubOf(edge.sourceId);
        const tgtHub = collapsedHubOf(edge.targetId);
        if (srcHub && srcHub === tgtHub) return null;
        if (
          portrait &&
          expandedHubId !== null &&
          ((srcHub && srcHub !== expandedHubId) || (tgtHub && tgtHub !== expandedHubId))
        ) {
          return null;
        }
        const srcHubPos = srcHub ? clusterHubs.map.get(srcHub) : undefined;
        const tgtHubPos = tgtHub ? clusterHubs.map.get(tgtHub) : undefined;

        const srcAnchors = srcHubPos
          ? cardinalHubAnchors(srcHubPos.x, srcHubPos.y, dock)
          : cardinalNodeAnchors(srcPos.x, srcPos.y);
        const tgtAnchors = tgtHubPos
          ? cardinalHubAnchors(tgtHubPos.x, tgtHubPos.y, dock)
          : cardinalNodeAnchors(tgtPos.x, tgtPos.y);

        const { src: bestSrc, tgt: bestTgt } = nearestAnchorPair(srcAnchors, tgtAnchors);

        const midX = (bestSrc.x + bestTgt.x) / 2;
        const midY = (bestSrc.y + bestTgt.y) / 2;
        const badgeText = formatEdgeBadgeText(edge.label || meta.label, edge.port);
        const capsuleW = computeEdgeCapsuleWidth(badgeText);

        return (
          <g
            key={`attack-edge-${edge.id}`}
            id={`attack-edge-${edge.id}`}
            data-testid={`attack-edge-${edge.id}`}
            data-edge-interactive="true"
            className="cursor-pointer group"
            onClick={(e) => {
              e.stopPropagation();
              onSelectEdge(edge.id);
            }}
            onPointerDown={(e) => {
              // Prevent canvas pan initiation on edge press; selection fires once in onClick.
              e.stopPropagation();
            }}
          >
            {/* Invisible broad hitbox for easy clicking */}
            <line
              x1={bestSrc.x}
              y1={bestSrc.y}
              x2={bestTgt.x}
              y2={bestTgt.y}
              stroke="transparent"
              strokeWidth="16"
            />

            {/* Outer Glow Halo for Selected / Compromised Vector */}
            {(isSelectedEdge || edge.status === 'compromised') && (
              <line
                x1={bestSrc.x}
                y1={bestSrc.y}
                x2={bestTgt.x}
                y2={bestTgt.y}
                stroke={meta.color}
                strokeWidth={isSelectedEdge ? '6' : '4'}
                opacity={isSelectedEdge ? '0.6' : '0.25'}
                strokeLinecap="round"
              />
            )}

            {/* Primary Vector Line */}
            <line
              x1={bestSrc.x}
              y1={bestSrc.y}
              x2={bestTgt.x}
              y2={bestTgt.y}
              stroke={meta.color}
              strokeWidth={isSelectedEdge ? '3' : '2'}
              strokeDasharray={edge.status === 'compromised' ? 'none' : '6 4'}
              markerEnd={`url(#arrow-${edge.type})`}
              className="transition-colors"
            />

            {/* Midpoint Protocol & Port Badge Capsule */}
            <g className="pointer-events-none select-none">
              <rect
                x={midX - capsuleW / 2}
                y={midY - 11}
                width={capsuleW}
                height="22"
                rx="4"
                fill={tokens.cardBg}
                stroke={meta.color}
                strokeWidth={isSelectedEdge ? '1.8' : '1'}
                fillOpacity="0.95"
              />
              <text
                x={midX}
                y={midY + 4}
                fill={meta.color}
                fontSize="11"
                fontFamily="'JetBrains Mono', ui-monospace, monospace"
                fontWeight="600"
                textAnchor="middle"
              >
                {badgeText}
              </text>
            </g>
          </g>
        );
      })}
    </>
  );
};
