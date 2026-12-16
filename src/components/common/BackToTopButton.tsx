import React, { useState, useEffect } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { ArrowUp } from 'lucide-react';
import { useScrollState, useScrollActions } from '../../context/ScrollContext';
import { useCtfStore } from '../../store/useCtfStore';
import { playCyberSound } from '../../utils/helpers';

export const BackToTopButton: React.FC = React.memo(() => {
  const { isScrolled, scrollProgressMotion } = useScrollState();
  const { scrollToTop } = useScrollActions();
  const soundEnabled = useCtfStore((s) => s.soundEnabled);
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    if (!isScrolled) return;
    setPercent(Math.round(scrollProgressMotion.get() * 100));
    return scrollProgressMotion.on('change', (latest) => {
      const p = Math.round(latest * 100);
      setPercent((prev) => (Math.abs(prev - p) >= 2 || p === 0 || p === 100 ? p : prev));
    });
  }, [isScrolled, scrollProgressMotion]);

  const handleClick = () => {
    scrollToTop();
    if (soundEnabled) playCyberSound('toggle');
  };

  return (
    <AnimatePresence>
      {isScrolled && (
        <m.button
          initial={{ opacity: 0, scale: 0.85, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 10, transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] } }}
          whileTap={{ scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          type="button"
          onClick={handleClick}
          className="ui-control-states dashboard-float back-to-top-pill group"
          title="Scroll Back to Top"
        >
          <div className="relative">
            <ArrowUp className="w-4 h-4 transition-transform group-hover:-translate-y-0.5" />
                      </div>
          <div className="flex flex-col text-left">
            <span className="font-medium text-[11px] leading-tight">Top</span>
            <span className="text-[11px] text-secondary font-mono tabular-nums font-normal leading-tight">
              {percent}%
            </span>
          </div>
        </m.button>
      )}
    </AnimatePresence>
  );
});
