import React, { useEffect } from 'react';
import { Link2, X } from 'lucide-react';

interface ConnectSocialModalProps {
  open: boolean;
  onGoToAccounts: () => void;
  onDismiss: () => void;
}

export function ConnectSocialModal({
  open,
  onGoToAccounts,
  onDismiss,
}: ConnectSocialModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismiss();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onDismiss]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-social-modal-title"
      onClick={onDismiss}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm bg-[#080808] border border-[#282828] rounded-3xl p-6 shadow-2xl shadow-black/80"
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close connect social account prompt"
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full text-[#686868] hover:text-[#F0F0F0] hover:bg-[#101010] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-4 pr-6">
          <div className="w-12 h-12 rounded-full bg-[#2060E8]/15 border border-[#2060E8]/35 flex items-center justify-center shrink-0">
            <Link2 className="w-5 h-5 text-[#2860E8]" />
          </div>

          <div className="min-w-0">
            <h2
              id="connect-social-modal-title"
              className="font-display text-lg font-bold text-[#F0F0F0] leading-snug"
            >
              Connect a social account
            </h2>
            <p className="mt-2 text-sm text-[#F0F0F0]/80 leading-relaxed">
              Link your TikTok, Instagram, YouTube, or Facebook account so you can start submitting
              clips to campaigns and earning.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onGoToAccounts}
          className="mt-6 w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors cursor-pointer"
        >
          <Link2 className="w-4 h-4 shrink-0" />
          <span>Go to Accounts</span>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="mt-3 w-full min-h-[38px] text-center text-xs font-medium text-[#686868] hover:text-[#F0F0F0] transition-colors cursor-pointer"
        >
          Not now — just looking around
        </button>
      </div>
    </div>
  );
}
