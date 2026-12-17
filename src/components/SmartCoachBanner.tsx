import React from 'react';
import { AlertCircle, Wrench, X } from 'lucide-react';
import type { SettingConflictFeedback } from '../engine/collabSync';

interface SmartCoachBannerProps {
  feedback: SettingConflictFeedback | null;
  onAction: (feedback: SettingConflictFeedback) => void;
  onDismiss: () => void;
}

/**
 * Floating non-resizing studio assistant card that appears cleanly above the canvas
 * whenever an action cannot run because of current settings (locked/hidden layer,
 * hidden user layers, 0% opacity, outside selection, Alpha Lock, AI hard-toggle OFF, etc.)
 * and offers a 1-click fix button.
 */
export const SmartCoachBanner: React.FC<SmartCoachBannerProps> = ({
  feedback,
  onAction,
  onDismiss,
}) => {
  if (!feedback) return null;

  return (
    <div
      data-testid="smart-coach-banner"
      role="status"
      aria-live="polite"
      className="fixed bottom-14 md:bottom-5 left-1/2 -translate-x-1/2 z-[125] pointer-events-none px-3 w-full max-w-[490px]"
    >
      <div className="pointer-events-auto shoal-glass rounded-2xl px-3.5 py-2.5 border border-amber-400/35 bg-[#191d26]/95 shadow-2xl flex items-center gap-3 text-[var(--ps-text)]">
        <div className="w-7 h-7 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
          <AlertCircle className="w-4 h-4 text-amber-300" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] font-semibold leading-snug text-white truncate">
            {feedback.title}
          </div>
          <div className="text-[10.5px] text-zinc-300 leading-snug line-clamp-2">
            {feedback.reason}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {feedback.actionLabel && feedback.actionKind && (
            <button
              type="button"
              data-testid="smart-coach-fix-btn"
              onClick={() => onAction(feedback)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Wrench className="w-3 h-3" />
              {feedback.actionLabel}
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss tip"
            onClick={onDismiss}
            className="w-6 h-6 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
