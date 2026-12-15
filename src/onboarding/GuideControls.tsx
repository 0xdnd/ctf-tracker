import React from 'react';
import { CyberButton } from '../components/common/CyberButton';
import { toast } from '../store/useToastStore';
import { useOnboardingStore } from './useOnboardingStore';

interface GuideControlsProps {
  /** Runs before the tour or Guide Center opens, e.g. to close the modal the buttons live in. */
  onBeforeReplay?: () => void;
  className?: string;
}

/** Show full guide, Replay tour and Reset tips buttons, shared by Settings and the shortcuts sheet. */
export const GuideControls: React.FC<GuideControlsProps> = ({ onBeforeReplay, className = '' }) => {
  const replayTour = useOnboardingStore((s) => s.replayTour);
  const resetTips = useOnboardingStore((s) => s.resetTips);
  const openGuideCenter = useOnboardingStore((s) => s.openGuideCenter);

  return (
    <div data-tour="guide-controls" className={`flex flex-wrap items-center gap-2 ${className}`}>
      <CyberButton
        variant="default"
        size="sm"
        onClick={() => {
          onBeforeReplay?.();
          openGuideCenter();
        }}
      >
        Show full guide
      </CyberButton>
      <CyberButton
        variant="secondary"
        size="sm"
        onClick={() => {
          onBeforeReplay?.();
          replayTour('full');
        }}
      >
        Replay tour
      </CyberButton>
      <CyberButton
        variant="secondary"
        size="sm"
        onClick={() => {
          resetTips();
          toast.success('Page tips will show again the next time you open each page.', 'Tips reset');
        }}
      >
        Reset tips
      </CyberButton>
    </div>
  );
};
