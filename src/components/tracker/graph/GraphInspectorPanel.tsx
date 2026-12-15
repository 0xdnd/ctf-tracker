import React, { useMemo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Crosshair, Maximize2, Network, Trash2, X } from 'lucide-react';
import type { Credential, Machine } from '../../../types';
import type { AttackGraphEdge } from '../../../types/graph';
import { playCyberSound } from '../../../utils/helpers';
import { CategoryBadge } from '../../common/CategoryBadge';
import { EditableIpBadge } from '../../common/EditableIpBadge';
import { PlatformIcon } from '../../common/PlatformBadge';
import { CyberButton } from '../../common/CyberButton';
import { IconButton } from '../../common/IconButton';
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

              <IconButton
                data-testid="flyout-close-btn"
                variant="ghost"
                size="sm"
                tapTarget
                onClick={onCloseNode}
                className="flex-shrink-0"
                title="Close details"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </IconButton>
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
              <CyberButton
                variant="secondary"
                size="sm"
                soundEnabled={false}
                iconLeft={<Crosshair className="w-3.5 h-3.5 text-callout-success-fg" />}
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
                className="flex-1"
              >
                {adapter?.activateNodeLabel || 'Set as active machine'}
              </CyberButton>

              <CyberButton
                data-testid="flyout-connect-btn"
                variant="secondary"
                size="sm"
                soundEnabled={soundEnabled}
                iconLeft={<Network className="w-3.5 h-3.5 text-accent" />}
                onClick={() => onStartLinkFromNode(selectedNode.id)}
                className="border-accent/40 text-accent"
                title="Draw a link from this machine to another one"
              >
                Link from here
              </CyberButton>

              {adapter?.onDeleteNode && selectedNode.machine.isCustom ? (
                <IconButton
                  variant="danger"
                  size="sm"
                  tapTarget
                  onClick={() => {
                    adapter.onDeleteNode?.(selectedNode.machine);
                    onCloseNode();
                    if (soundEnabled) playCyberSound('click');
                  }}
                  title="Remove internal host"
                  aria-label="Remove internal host"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </IconButton>
              ) : !adapter || adapter.onOpenNodeDetails ? (
                <IconButton
                  variant="surface"
                  size="sm"
                  tapTarget
                  onClick={() => {
                    if (adapter?.onOpenNodeDetails) {
                      adapter.onOpenNodeDetails(selectedNode.machine);
                    } else {
                      onOpenMachineDetails(selectedNode.id);
                    }
                    if (soundEnabled) playCyberSound('click');
                  }}
                  title="Open full machine details"
                  aria-label="Open full machine details"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </IconButton>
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
