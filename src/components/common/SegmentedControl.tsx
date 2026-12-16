import React, { useLayoutEffect, useRef, useState } from 'react';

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
  const wellRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const well = wellRef.current;
    if (!well) return;
    const sync = () => {
      const activeEl = well.querySelector<HTMLElement>('[data-seg-active="true"]');
      if (!activeEl || activeEl.offsetWidth === 0) {
        setPill(null);
        return;
      }
      setPill({ x: activeEl.offsetLeft, y: activeEl.offsetTop, w: activeEl.offsetWidth, h: activeEl.offsetHeight });
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(well);
    return () => ro.disconnect();
  }, [value, options.length, fullWidth, className]);

  return (
    <div
      ref={wellRef}
      role={isTabs ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={`seg-well ${fullWidth ? 'w-full' : 'shrink-0'} ${className}`}
    >
      {pill && (
        <span
          aria-hidden="true"
          className="seg-glide-pill"
          style={{ width: pill.w, height: pill.h, transform: `translate3d(${pill.x}px,${pill.y}px,0)` }}
        />
      )}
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
            data-seg-active={active ? 'true' : undefined}
            disabled={opt.disabled}
            onClick={() => {
              if (!opt.disabled) onChange(opt.value);
            }}
            className={`seg-item relative z-[1] ${
              fullWidth ? 'flex-1 min-w-0' : ''
            } ${SIZE_CLASSES[size]} ${
              active
                ? pill
                  ? 'text-primary font-semibold border border-transparent'
                  : 'bg-surface-card text-primary font-semibold border border-subtle seg-item-active'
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
