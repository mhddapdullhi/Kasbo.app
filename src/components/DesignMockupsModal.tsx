import React from 'react';
import { X } from 'lucide-react';

interface DesignMockupsModalProps {
  onClose: () => void;
}

const MOCKUPS = [
  {
    title: '01. Discover — Campaign Marketplace',
    subtitle: 'Platform filters, CampaignCard feed, and View Campaign CTA',
    src: '/src/assets/images/ui_discover_dark_1795807209720.jpg',
  },
  {
    title: '02. My Activity — 6-Stage Pipeline',
    subtitle: 'Active, Submitted, Under Review, Approved, Rejected, Completed',
    src: '/src/assets/images/ui_activity_dark_1795807210254.jpg',
  },
  {
    title: '03. Wallet — Earnings & Payouts',
    subtitle: 'Balances, Withdraw Funds gateway, and reward transaction ledger',
    src: '/src/assets/images/ui_wallet_dark_1795807211775.jpg',
  },
  {
    title: '04. Profile — Creator & Social Channels',
    subtitle: 'TikTok, Instagram, YouTube, Facebook verification & account settings',
    src: '/src/assets/images/ui_profile_dark_1795807211436.jpg',
  },
];

export function DesignMockupsModal({ onClose }: DesignMockupsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mockups-modal-title"
    >
      <div className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-2xl w-full max-w-6xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 z-10 bg-[#080808]/95 backdrop-blur-md border-b border-[#282828] px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2 id="mockups-modal-title" className="font-display text-base font-semibold text-[#F0F0F0]">
              Cadence — Dark Studio Mobile App UI Designs
            </h2>
            <p className="text-xs text-[#686868]">
              Full 9:16 vertical UI screen designs across Discover, My Activity, Wallet, and Profile
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UI mockups"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#F0F0F0] bg-[#282828] hover:bg-[#2060E8] rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {MOCKUPS.map((screen) => (
            <figure
              key={screen.title}
              className="bg-[#101010] border border-[#282828] rounded-2xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[9/16] w-full bg-[#080808] overflow-hidden border-b border-[#282828]">
                <img
                  src={screen.src}
                  alt={screen.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="p-4">
                <p className="font-display text-sm font-semibold text-[#F0F0F0]">{screen.title}</p>
                <p className="text-xs text-[#686868] mt-1">{screen.subtitle}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}
