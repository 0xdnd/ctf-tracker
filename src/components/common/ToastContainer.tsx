import React from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';
import { useToastStore } from '../../store/useToastStore';
import { EASE_OUT } from '../../utils/motion';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToastStore();

  return (
    <div
      role="region"
      aria-label="Notifications"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-16 inset-x-3 md:inset-x-auto md:right-5 z-[9999] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-1.5rem)] sm:max-w-sm md:w-full"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => {
          const barColor =
            t.type === 'success'
              ? 'bg-callout-success-fg'
              : t.type === 'error'
              ? 'bg-callout-danger-fg'
              : t.type === 'warning'
              ? 'bg-callout-warn-fg'
              : 'bg-accent';
          const ms = t.durationMs ?? 3500;
          return (
            <m.div
              key={t.id}
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.12, ease: EASE_OUT } }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className={`toast-card relative overflow-hidden pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl border shadow-lg font-sans text-xs bg-surface-elevated surface-elevated-depth ${
                t.type === 'success'
                  ? 'border-callout-success-border/40 text-primary'
                  : t.type === 'error'
                  ? 'border-callout-danger-border/40 text-primary'
                  : t.type === 'warning'
                  ? 'border-callout-warn-border/40 text-primary'
                  : 'border-accent/40 text-primary'
              }`}
            >
              <div className="flex-shrink-0 pt-0.5">
                {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-callout-success-fg" />}
                {t.type === 'error' && <AlertCircle className="w-4 h-4 text-callout-danger-fg" />}
                {t.type === 'warning' && <AlertTriangle className="w-4 h-4 text-callout-warn-fg" />}
                {t.type === 'info' && <Info className="w-4 h-4 text-callout-info-fg" />}
              </div>

              <div className="flex-1 min-w-0 pr-1">
                {t.title && <div className="font-semibold text-xs leading-tight mb-0.5">{t.title}</div>}
                <div className="text-[11px] text-secondary leading-snug">{t.message}</div>
                {t.action && (
                  <button
                    type="button"
                    onClick={() => {
                      t.action!.onClick();
                      removeToast(t.id);
                    }}
                    className="ui-control-states tap-target-sm mt-2 px-2.5 py-1 rounded-md bg-accent hover:bg-accent-hover active:bg-accent-active text-on-accent text-[11px] font-semibold focus-visible:ring-offset-surface-elevated"
                  >
                    {t.action.label}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => removeToast(t.id)}
                className="ui-focus-tight active:scale-[0.97] p-1 rounded-md text-muted hover:text-primary hover:bg-surface-hover active:bg-surface-active flex-shrink-0 cursor-pointer inline-flex items-center justify-center [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              {ms > 0 && (
                <span
                  aria-hidden="true"
                  className={`toast-progress-bar pointer-events-none absolute inset-x-0 bottom-0 h-[2px] opacity-80 ${barColor}`}
                  style={{ animationDuration: `${ms}ms` }}
                />
              )}
            </m.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
