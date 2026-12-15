import React, { useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Crosshair,
  Maximize2,
  Minimize2,
  Share2,
  Focus,
  Network,
  Download,
  Undo2,
  Redo2,
  Workflow,
  MoreHorizontal
} from 'lucide-react';
import { IconButton } from '../../common/IconButton';

export interface GraphAuthoringDockProps {
  isConnectingMode: boolean;
  onToggleConnecting: () => void;
  handleExportObsidian: () => void;
  handleExportSvg: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
  handleAutoLayout: () => void;
  /** True when there are no nodes or the SHOW ALL layout is active. */
  autoLayoutDisabled: boolean;
  /** Subnets are collapsed: auto layout arranges one open subnet at a time. */
  autoLayoutNeedsSubnet?: boolean;
  showAllNodes: boolean;
}

export const GraphAuthoringDock: React.FC<GraphAuthoringDockProps> = ({
  isConnectingMode,
  onToggleConnecting,
  handleExportObsidian,
  handleExportSvg,
  undo,
  redo,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  handleAutoLayout,
  autoLayoutDisabled,
  autoLayoutNeedsSubnet = false,
  showAllNodes,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const secondary = `flex items-center gap-0.5 ${moreOpen ? '' : 'max-sm:hidden'}`;

  return (
    <div
      data-testid="canvas-authoring-toolbar"
      className="flex flex-wrap items-center gap-0.5 bg-surface-elevated/95 backdrop-blur-sm border border-subtle p-1 rounded-xl shadow-md pointer-events-auto machined-edge"
    >
      {/* Interactive Pivot Vector Connection Mode Button */}
      <IconButton
        data-testid="graph-connect-vector"
        variant={isConnectingMode ? 'accent' : 'ghost'}
        size="sm"
        tapTarget
        pressed={isConnectingMode}
        onClick={onToggleConnecting}
        className={isConnectingMode ? '' : 'text-accent hover:text-accent'}
        title={isConnectingMode ? 'Stop linking (Alt+C)' : 'Link two machines (Alt+C)'}
        aria-label={isConnectingMode ? 'Stop linking' : 'Add link'}
      >
        <Network className="w-4 h-4" />
        <span className="hidden text-xs">{isConnectingMode ? 'Linking...' : 'Add link'}</span>
      </IconButton>

      <div className={secondary}>
        <IconButton
          data-testid="graph-auto-layout"
          variant="ghost"
          size="sm"
          tapTarget
          onClick={handleAutoLayout}
          disabled={autoLayoutDisabled}
          aria-disabled={autoLayoutDisabled ? true : undefined}
          aria-label="Auto layout"
          title={
            showAllNodes
              ? 'Auto layout is available in scoped view'
              : autoLayoutNeedsSubnet
              ? 'Open a subnet to auto-arrange its machines'
              : 'Auto layout: arrange nodes by attack path (undoable)'
          }
        >
          <Workflow className="w-4 h-4" />
        </IconButton>

        <div className="h-4 w-px bg-subtle mx-0.5" />

        <IconButton
          data-testid="graph-undo"
          variant="ghost"
          size="sm"
          tapTarget
          onClick={() => { undo(); }}
          disabled={!canUndo}
          aria-label="Undo"
          title={undoLabel ? `Undo ${undoLabel} (Ctrl/Cmd+Z)` : 'Undo (Ctrl/Cmd+Z)'}
        >
          <Undo2 className="w-4 h-4" />
        </IconButton>
        <IconButton
          data-testid="graph-redo"
          variant="ghost"
          size="sm"
          tapTarget
          onClick={() => { redo(); }}
          disabled={!canRedo}
          aria-label="Redo"
          title={redoLabel ? `Redo ${redoLabel} (Ctrl/Cmd+Shift+Z)` : 'Redo (Ctrl/Cmd+Shift+Z)'}
        >
          <Redo2 className="w-4 h-4" />
        </IconButton>

        <div className="h-4 w-px bg-subtle mx-0.5" />

        {/* Export Obsidian Canvas */}
        <IconButton
          data-testid="graph-export-canvas"
          variant="ghost"
          size="sm"
          tapTarget
          onClick={handleExportObsidian}
          className="text-callout-tip-fg hover:text-callout-tip-fg"
          title="Export as an Obsidian canvas file (.canvas)"
          aria-label="Export canvas file"
        >
          <Download className="w-4 h-4" />
          <span className="hidden text-xs">Canvas file</span>
        </IconButton>

        {/* Export SVG */}
        <IconButton
          data-testid="graph-export-svg"
          variant="ghost"
          size="sm"
          tapTarget
          onClick={handleExportSvg}
          className="text-accent hover:text-callout-info-fg"
          title="Export as an SVG image (.svg)"
          aria-label="Export SVG"
        >
          <Share2 className="w-4 h-4" />
          <span className="hidden text-xs font-semibold">SVG</span>
        </IconButton>
      </div>

      <IconButton
        variant="ghost"
        size="sm"
        tapTarget
        pressed={moreOpen}
        onClick={() => setMoreOpen((o) => !o)}
        aria-expanded={moreOpen}
        aria-label={moreOpen ? 'Fewer tools' : 'More tools'}
        title={moreOpen ? 'Fewer tools' : 'More tools'}
        className="sm:hidden"
      >
        <MoreHorizontal className="w-4 h-4" />
      </IconButton>
    </div>
  );
};

interface GraphToolbarProps {
  scale: number;
  handleZoomIn: () => void;
  handleZoomOut: () => void;
  handleResetView: () => void;
  handleFitToScreen: () => void;
  handleCenterSelection: () => void;
  isFullscreen: boolean;
  setIsFullscreen: (fullscreen: boolean) => void;
}

export const GraphToolbar: React.FC<GraphToolbarProps> = ({
  scale,
  handleZoomIn,
  handleZoomOut,
  handleResetView,
  handleFitToScreen,
  handleCenterSelection,
  isFullscreen,
  setIsFullscreen,
}) => (
  <div
    data-testid="canvas-nav-toolbar"
    className="flex items-center gap-0.5 bg-surface-elevated/95 backdrop-blur-sm border border-subtle p-1 rounded-xl shadow-md pointer-events-auto machined-edge"
  >
    <IconButton
      data-testid="graph-zoom-out"
      variant="ghost"
      size="sm"
      tapTarget
      onClick={handleZoomOut}
      aria-label="Zoom Out"
      title="Zoom Out (-)"
    >
      <ZoomOut className="w-4 h-4" />
    </IconButton>

    <span className="px-1.5 text-xs font-semibold text-muted select-none font-mono tabular-nums">
      {Math.round(scale * 100)}%
    </span>

    <IconButton
      data-testid="graph-zoom-in"
      variant="ghost"
      size="sm"
      tapTarget
      onClick={handleZoomIn}
      aria-label="Zoom In"
      title="Zoom In (+)"
    >
      <ZoomIn className="w-4 h-4" />
    </IconButton>

    <div className="h-4 w-px bg-subtle mx-0.5" />

    <div className="hidden sm:flex sm:items-center sm:gap-0.5">
      <IconButton
        data-testid="graph-reset-view"
        variant="ghost"
        size="sm"
        tapTarget
        onClick={handleResetView}
        aria-label="Reset View"
        title="Reset View (1:1)"
      >
        <RotateCcw className="w-4 h-4" />
      </IconButton>
    </div>

    <IconButton
      data-testid="graph-fit-screen"
      variant="ghost"
      size="sm"
      tapTarget
      onClick={handleFitToScreen}
      aria-label="Fit to Screen"
      title="Fit to Screen (Framing)"
    >
      <Focus className="w-4 h-4" />
    </IconButton>

    <div className="hidden sm:flex sm:items-center sm:gap-0.5">
      <IconButton
        data-testid="graph-center-selection"
        variant="ghost"
        size="sm"
        tapTarget
        onClick={handleCenterSelection}
        aria-label="Center on selected machine"
        title="Center on the selected machine, or the middle of the graph if none is selected"
      >
        <Crosshair className="w-4 h-4" />
      </IconButton>
    </div>

    <IconButton
      data-testid="graph-fullscreen-toggle"
      variant={isFullscreen ? 'accent' : 'ghost'}
      size="sm"
      tapTarget
      pressed={isFullscreen}
      onClick={() => setIsFullscreen(!isFullscreen)}
      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
      title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
    >
      {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
    </IconButton>
  </div>
);
