import React from 'react';
import { Loader2 } from 'lucide-react';

export type IconButtonVariant = 'default' | 'surface' | 'ghost' | 'danger' | 'accent';
export type IconButtonSize = 'sm' | 'md' | 'lg';

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  'aria-label': string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  pressed?: boolean;
  isLoading?: boolean;
  /** Use `tap-target` pseudo-element instead of resizing to 44x44 in compact headers/toolbars. */
  tapTarget?: boolean;
}

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  sm: 'h-7 w-7 rounded-md',
  md: 'h-8 w-8 rounded-lg',
  lg: 'h-9 w-9 rounded-lg',
};

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  default:
    'bg-surface-elevated hover:bg-surface-hover active:bg-surface-active border border-subtle hover:border-strong text-secondary hover:text-primary btn-secondary-surface',
  surface:
    'bg-surface-card hover:bg-surface-hover active:bg-surface-active border border-subtle hover:border-strong text-secondary hover:text-primary btn-secondary-surface',
  ghost:
    'bg-transparent hover:bg-surface-hover active:bg-surface-active border border-transparent hover:border-subtle/70 text-muted hover:text-primary',
  danger:
    'bg-transparent hover:bg-callout-danger-bg active:bg-callout-danger-border/30 border border-transparent hover:border-callout-danger-border text-muted hover:text-callout-danger-fg',
  accent:
    'bg-accent hover:bg-accent-hover active:bg-accent-active border border-accent text-on-accent btn-primary-surface',
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    variant = 'surface',
    size = 'md',
    pressed,
    isLoading = false,
    disabled = false,
    tapTarget = false,
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref
) {
  const coarseClass = tapTarget
    ? 'tap-target'
    : '[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11';

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      aria-pressed={pressed}
      className={`ui-control-states inline-flex shrink-0 items-center justify-center ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${coarseClass} ${className}`}
      {...rest}
    >
      {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : children}
    </button>
  );
});
