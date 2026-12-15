import React from 'react';
import { X } from 'lucide-react';
import { CompactIconButton } from './CompactIconButton';

export interface FilterChipProps {
  label: React.ReactNode;
  icon?: React.ReactNode;
  /** Toggle chip mode: renders as a button with aria-pressed. */
  selected?: boolean;
  onToggle?: () => void;
  /** Removable pill mode: renders a label chip with a CompactIconButton remove trigger. */
  onRemove?: () => void;
  removeLabel?: string;
  disabled?: boolean;
  className?: string;
  title?: string;
}

export const FilterChip: React.FC<FilterChipProps> = ({
  label,
  icon,
  selected = false,
  onToggle,
  onRemove,
  removeLabel = 'Remove filter',
  disabled = false,
  className = '',
  title,
}) => {
  if (onRemove) {
    return (
      <span
        title={title}
        className={`inline-flex h-7 items-center gap-1 rounded-md border border-subtle bg-surface-sunken pl-2.5 pr-1 text-xs font-medium text-secondary select-none ${
          disabled ? 'opacity-45 pointer-events-none' : ''
        } ${className}`}
      >
        {icon && <span className="shrink-0 flex items-center text-muted" aria-hidden="true">{icon}</span>}
        <span className="truncate">{label}</span>
        <CompactIconButton
          tone="muted"
          aria-label={removeLabel}
          disabled={disabled}
          onClick={onRemove}
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </CompactIconButton>
      </span>
    );
  }

  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      aria-pressed={selected}
      onClick={onToggle}
      className={`chip-base px-2.5 whitespace-nowrap cursor-pointer active:scale-[0.97] ${
        selected
          ? 'bg-accent-muted border-accent text-accent font-semibold'
          : 'bg-surface-card border-subtle text-secondary hover:bg-surface-hover hover:border-strong hover:text-primary active:bg-surface-active'
      } ${className}`}
    >
      {icon && <span className="shrink-0 flex items-center" aria-hidden="true">{icon}</span>}
      <span>{label}</span>
    </button>
  );
};
