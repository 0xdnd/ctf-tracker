import React from 'react';

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  testId?: string;
}

export interface SegmentedControlProps<T extends string = string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  mode?: 'group' | 'tablist';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
  itemClassName?: string;
}

const SIZE_CLASSES = {
  sm: 'h-6 px-2 text-xs gap-1 rounded-sm',
  md: 'h-7 px-2.5 text-xs gap-1.5 rounded-md',
} as const;

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  mode = 'group',
  size = 'md',
  fullWidth = false,
  className = '',
  itemClassName = '',
}: SegmentedControlProps<T>) {
  const isTabs = mode === 'tablist';

  return (
    <div
      role={isTabs ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={`seg-well ${fullWidth ? 'w-full' : 'shrink-0'} ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role={isTabs ? 'tab' : undefined}
            aria-selected={isTabs ? active : undefined}
            aria-pressed={isTabs ? undefined : active}
            aria-label={opt.ariaLabel}
            title={opt.title}
            data-testid={opt.testId}
            disabled={opt.disabled}
            onClick={() => {
              if (!opt.disabled) onChange(opt.value);
            }}
            className={`seg-item ${
              fullWidth ? 'flex-1 min-w-0' : ''
            } ${SIZE_CLASSES[size]} ${
              active
                ? 'bg-surface-card text-primary font-semibold border border-strong shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_2px_rgba(0,0,0,0.45)]'
                : 'text-muted hover:text-primary hover:bg-surface-hover/70 active:bg-surface-active border border-transparent'
            } ${itemClassName}`}
          >
            {opt.icon && <span className="shrink-0 flex items-center" aria-hidden="true">{opt.icon}</span>}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
