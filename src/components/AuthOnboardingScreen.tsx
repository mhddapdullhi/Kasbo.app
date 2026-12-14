import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertCircle, ArrowRight, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { signOutUser } from '../firebase';
import { CadenceTokenHero } from './CadenceLogo';

export const PENDING_LOGIN_ROLE_KEY = 'cadence_pending_login_role';
export const PENDING_BRAND_NAME_KEY = 'cadence_pending_brand_name';

interface AuthGateProps {
  firebaseUser: User | null;
  autoSigningIn?: boolean;
  registerError?: string | null;
  onRetryRegister?: () => void;
  onEnterApp?: () => void;
}

interface ValueSlide {
  prefix: string;
  accent: string;
  suffix: string;
  subtitle: string;
}

const VIEWS_TO_MONEY_SLIDES: ValueSlide[] = [
  {
    prefix: 'Turn every ',
    accent: '10K views',
    suffix: ' into real cash.',
    subtitle: 'Join verified brand clipping campaigns and earn payouts across TikTok, Reels & Shorts.',
  },
  {
    prefix: 'Earn up to ',
    accent: '$2.50 CPM',
    suffix: ' on viral clips.',
    subtitle: 'Pick active brand drops, submit your clip link in seconds, and track live view approvals.',
  },
  {
    prefix: 'Cash out fast via ',
    accent: 'EVC Plus',
    suffix: ' or Stripe.',
    subtitle: 'Withdraw verified earnings directly to Somalia mobile money, bank ACH, or instant debit.',
  },
];

export function AuthOnboardingScreen({
  firebaseUser,
  autoSigningIn = false,
  registerError = null,
  onRetryRegister,
  onEnterApp,
}: AuthGateProps) {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    if (firebaseUser) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % VIEWS_TO_MONEY_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [firebaseUser]);

  if (firebaseUser) {
    return (
      <div className="min-h-screen bg-[#101010] text-[#F0F0F0] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm text-center space-y-6">
          <CadenceTokenHero sizeClass="w-36 h-36 sm:w-44 sm:h-44" />

          {registerError ? (
            <div className="bg-[#080808] border border-[#282828] rounded-3xl p-6 space-y-4 text-left">
              <div className="flex items-start gap-2.5 text-red-200 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{registerError}</span>
              </div>
              <div className="space-y-2.5">
                {onRetryRegister && (
                  <button
                    type="button"
                    onClick={onRetryRegister}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-[#2060E8] hover:bg-[#2860E8] text-sm font-semibold text-[#F0F0F0] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Try again</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#101010] border border-[#282828] hover:border-[#686868] text-xs font-medium text-[#8E8E8E] hover:text-[#F0F0F0] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="inline-flex items-center justify-center gap-2 text-sm font-medium text-[#F0F0F0]">
                <Loader2 className="w-4 h-4 animate-spin text-[#4D85FF]" />
                <span>{autoSigningIn ? 'Opening kasbo...' : 'Loading your studio...'}</span>
              </div>
              <p className="text-xs text-[#686868]">{firebaseUser.email}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const currentSlide = VIEWS_TO_MONEY_SLIDES[activeSlide];

  return (
    <div className="min-h-screen bg-[#101010] text-[#F0F0F0] relative overflow-hidden flex flex-col justify-between px-6 py-8 sm:py-10">
      {/* Subtle studio cobalt halo at top */}
      <div
        className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[540px] h-[360px] rounded-full bg-[#2060E8]/14 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 flex-1 flex flex-col items-center justify-center w-full max-w-md mx-auto text-center">
        {/* Tactile 3D Cadence Coin Logo */}
        <div className="mb-6 sm:mb-8">
          <CadenceTokenHero sizeClass="w-48 h-48 sm:w-56 sm:h-56" />
        </div>

        {/* Bold Display Headline with highlighted key metric/brand phrase */}
        <div className="space-y-3 max-w-sm mx-auto">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12] text-[#F0F0F0] text-balance">
            {currentSlide.prefix}
            <span className="text-[#4D85FF]">{currentSlide.accent}</span>
            {currentSlide.suffix}
          </h1>
          <p className="text-sm sm:text-[15px] text-[#8E8E8E] leading-relaxed min-h-[44px]">
            {currentSlide.subtitle}
          </p>
        </div>

        {/* 3-Dot Value Indicator */}
        <div className="flex items-center justify-center gap-1.5 my-6" role="tablist" aria-label="Highlights">
          {VIEWS_TO_MONEY_SLIDES.map((slide, idx) => {
            const selected = idx === activeSlide;
            return (
              <button
                key={slide.accent}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`Highlight ${idx + 1}: ${slide.accent}`}
                onClick={() => setActiveSlide(idx)}
                className="p-2 flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`h-2 rounded-full transition-all duration-200 ${
                    selected ? 'w-5 bg-[#4D85FF]' : 'w-2 bg-[#282828] hover:bg-[#686868]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Direct Get Started CTA (zero Google sign-in friction on entry) */}
        <div className="w-full max-w-xs mx-auto mt-1">
          <button
            type="button"
            onClick={() => onEnterApp?.()}
            className="w-full min-h-[52px] px-6 py-3.5 rounded-full bg-[#2860E8] hover:bg-[#346DF2] text-sm font-semibold text-[#F0F0F0] shadow-[0_10px_28px_rgba(32,96,232,0.38)] inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            <span>Get Started</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <p className="relative z-10 text-center text-[11px] text-[#686868] max-w-xs mx-auto leading-relaxed pt-4">
        By using kasbo, you agree to our Terms of Use and Creator Guidelines.
      </p>
    </div>
  );
}
