import React, { useMemo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Crosshair, Maximize2, Network, Trash2, X } from 'lucide-react';
import type { Credential, Machine } from '../../../types';
import type { AttackGraphEdge } from '../../../types/graph';
import { playCyberSound } from '../../../utils/helpers';
import { CategoryBadge } from '../../common/CategoryBadge';
import { EditableIpBadge } from '../../common/EditableIpBadge';
import { PlatformIcon } from '../../common/PlatformBadge';
import { GraphEdgeInspectorDrawer } from '../GraphEdgeInspectorDrawer';
import type { GraphViewAdapter } from '../GraphView';
import { GRAPH_STATUS_LABELS } from './graphViewportMath';
import { NodeCredentialsList, type GraphNodeCred } from './NodeCredentialsList';
import type { GraphNode } from './types';

export interface GraphInspectorPanelProps {
  selectedNode: GraphNode | null;
  selectedEdge: AttackGraphEdge | null;
  edgeSourceMachine: Machine | undefined;
  edgeTargetMachine: Machine | undefined;
  credentials: Credential[];
  adapter?: GraphViewAdapter;
  isFullscreen: boolean;
  soundEnabled: boolean;
  onCloseNode: () => void;
  onStartLinkFromNode: (nodeId: string) => void;
  onActivateTarget: (machineId: string) => void;
  onOpenMachineDetails: (machineId: string) => void;
  onCloseEdge: () => void;
  onUpdateEdge: (edgeId: string, patch: Partial<AttackGraphEdge>) => void;
  onDeleteEdge: (edgeId: string) => void;
}

export const GraphInspectorPanel: React.FC<GraphInspectorPanelProps> = ({
  selectedNode,
  selectedEdge,
  edgeSourceMachine,
  edgeTargetMachine,
  credentials,
  adapter,
  isFullscreen,
  soundEnabled,
  onCloseNode,
  onStartLinkFromNode,
  onActivateTarget,
  onOpenMachineDetails,
  onCloseEdge,
  onUpdateEdge,
  onDeleteEdge,
}) => {
  const selectedNodeCreds = useMemo<GraphNodeCred[]>(() => {
    if (!selectedNode) return [];
    const fromVault: GraphNodeCred[] = credentials
      .filter((c) => c.sourceMachineId === selectedNode.id || Boolean(c.verifications?.[selectedNode.id]))
      .map((c) => ({
        id: c.id,
        domain: c.domain,
        username: c.username,
        secret: c.secret,
        type: c.type,
      }));
    const fromAdapter = adapter?.getNodeCreds ? adapter.getNodeCreds(selectedNode.id) : [];
    const seen = new Set<string>();
    return [...fromAdapter, ...fromVault].filter((item) => {
      const key = `${item.domain || ''}|${item.username}|${item.secret}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [selectedNode, credentials, adapter]);

  return (
    <>
      {/* Selected Node Tactical Detail Flyout Card */}
      <AnimatePresence>
        {selectedNode && (
          <m.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.16 }}
            className={`absolute right-4 z-30 w-80 max-w-[calc(100%-2rem)] p-3.5 rounded-xl bg-surface-elevated/95 backdrop-blur-sm border border-subtle hover:border-accent shadow-xl space-y-2.5 pointer-events-auto font-sans machined-edge ${
              isFullscreen ? 'bottom-6' : 'bottom-16'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <PlatformIcon platform={selectedNode.platform} className="w-4 h-4" />
                  <span className="text-sm font-semibold text-primary">{selectedNode.name}</span>
                  <CategoryBadge machine={selectedNode.machine} size="xs" />
                </div>
                <div>
                  {adapter ? (
                    <span className="inline-flex items-center rounded-md border border-subtle bg-surface-sunken px-1.5 py-0.5 font-mono text-[11px] font-semibold text-secondary">
                      {selectedNode.ip || 'IP not set'}
                    </span>
                  ) : (
                    <EditableIpBadge machineId={selectedNode.id} initialIp={selectedNode.ip} size="xs" showLabel />
                  )}
                </div>
              </div>

              <button
                data-testid="flyout-close-btn"
                onClick={onCloseNode}
                className="p-1 rounded-md text-muted hover:text-primary flex-shrink-0 active:scale-[0.97] transition-transform cursor-pointer"
                title="Close details"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-surface-sunken p-2 rounded-lg border border-subtle">
                <span className="text-muted font-semibold">OS / System:</span>
                <div className="font-semibold text-primary mt-0.5 truncate">{selectedNode.os}</div>
              </div>
              <div className="bg-surface-sunken p-2 rounded-lg border border-subtle">
                <span className="text-muted font-semibold">Status:</span>
                <div
                  className={`font-semibold mt-0.5 ${
                    selectedNode.status === 'root' || selectedNode.status === 'completed'
                      ? 'text-callout-success-fg'
                      : selectedNode.status === 'foothold'
                        ? 'text-callout-warn-fg'
                        : 'text-accent'
                  }`}
                >
                  {GRAPH_STATUS_LABELS[selectedNode.status] || selectedNode.status}
                </div>
              </div>
            </div>

            {selectedNode.machine.quickNotes && adapter && (
              <p className="rounded-lg border border-subtle bg-surface-sunken px-2.5 py-1.5 text-[11px] text-secondary leading-relaxed">
                {selectedNode.machine.quickNotes}
              </p>
            )}

            <NodeCredentialsList
              creds={selectedNodeCreds}
              nodeIp={selectedNode.ip}
              nodeDomain={selectedNode.machine.domain}
            />

            <div className="flex items-center gap-2 pt-2 border-t border-subtle">
              <button
                title={
                  adapter
                    ? adapter.activateNodeLabel || 'Focus this target'
                    : 'Make this the machine you are working on'
                }
                onClick={() => {
                  if (adapter?.onActivateNode) {
                    adapter.onActivateNode(selectedNode.machine);
                  } else {
                    onActivateTarget(selectedNode.id);
                  }
                  if (soundEnabled) playCyberSound('engage');
                }}
                className="flex-1 py-1.5 px-3 rounded-lg bg-callout-success-bg border border-callout-success-border text-callout-success-fg hover:bg-callout-success-fg hover:text-surface-base font-semibold text-xs transition-[transform,box-shadow,background-color,border-color,color] active:scale-[0.97] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{adapter?.activateNodeLabel || 'Set as active machine'}</span>
              </button>

              <button
                data-testid="flyout-connect-btn"
                onClick={() => onStartLinkFromNode(selectedNode.id)}
                className="py-1.5 px-2.5 rounded-lg bg-accent/15 border border-accent/40 text-accent hover:bg-accent hover:text-on-accent text-xs font-semibold transition-colors flex items-center gap-1 active:scale-[0.97] cursor-pointer"
                title="Draw a link from this machine to another one"
              >
                <Network className="w-3.5 h-3.5" />
                <span>Link from here</span>
              </button>

              {adapter?.onDeleteNode && selectedNode.machine.isCustom ? (
                <button
                  type="button"
                  onClick={() => {
                    adapter.onDeleteNode?.(selectedNode.machine);
                    onCloseNode();
                    if (soundEnabled) playCyberSound('click');
                  }}
                  className="py-1.5 px-2.5 rounded-lg bg-surface-sunken border border-subtle hover:border-callout-danger-border text-muted hover:text-callout-danger-fg text-xs transition-colors active:scale-[0.97] cursor-pointer"
                  title="Remove internal host"
                  aria-label="Remove internal host"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              ) : !adapter || adapter.onOpenNodeDetails ? (
                <button
                  onClick={() => {
                    if (adapter?.onOpenNodeDetails) {
                      adapter.onOpenNodeDetails(selectedNode.machine);
                    } else {
                      onOpenMachineDetails(selectedNode.id);
                    }
                    if (soundEnabled) playCyberSound('click');
                  }}
                  className="py-1.5 px-2.5 rounded-lg bg-surface-sunken border border-subtle hover:border-accent text-muted hover:text-primary text-xs transition-colors active:scale-[0.97] cursor-pointer"
                  title="Open full machine details"
                  aria-label="Open full machine details"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Milestone 3: Slide-Over Attack Vector & Pivot Inspector Drawer */}
      <GraphEdgeInspectorDrawer
        isOpen={Boolean(selectedEdge)}
        edge={selectedEdge}
        sourceMachine={edgeSourceMachine}
        targetMachine={edgeTargetMachine}
        onClose={onCloseEdge}
        onUpdateEdge={onUpdateEdge}
        onDeleteEdge={onDeleteEdge}
      />
    </>
  );
};
