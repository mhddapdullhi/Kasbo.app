import React, { useId } from 'react';

interface LogoMarkProps {
  size?: number;
  className?: string;
}

/**
 * Kasbo brand emblem:
 * 45-degree sliced dual-blue circle (#4DB2FF / #1E6FE0) with sharp diagonal cut and rounded Play cutout.
 */
export function KasboLogoMark({ size = 32, className = '' }: LogoMarkProps) {
  const uid = useId().replace(/:/g, '');
  const maskId = `kasbo-cutout-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId}>
          <rect width="40" height="40" fill="white" />
          {/* 45-degree diagonal slice cut */}
          <path
            d="M4.5 35.5L35.5 4.5"
            stroke="black"
            strokeWidth="3.1"
            strokeLinecap="round"
          />
          {/* Generous halo + rounded Play cutout */}
          <path
            d="M15.8 12.7C15.8 11.75 16.84 11.17 17.65 11.67L28.35 18.27C29.12 18.75 29.12 19.87 28.35 20.35L17.65 26.95C16.84 27.45 15.8 26.87 15.8 25.92V12.7Z"
            fill="black"
          />
        </mask>
      </defs>

      <g mask={`url(#${maskId})`}>
        {/* Upper-left sky blue half (#4DB2FF) */}
        <path d="M7.27 32.73A18 18 0 0 1 32.73 7.27L7.27 32.73Z" fill="#4DB2FF" />
        {/* Lower-right cobalt blue half (#1E6FE0) */}
        <path d="M32.73 7.27A18 18 0 0 1 7.27 32.73L32.73 7.27Z" fill="#1E6FE0" />
      </g>
    </svg>
  );
}

export const CadenceLogoMark = KasboLogoMark;

interface KasboWordmarkLockupProps {
  markSize?: number;
  textClassName?: string;
  className?: string;
}

export function KasboWordmarkLockup({
  markSize = 28,
  textClassName = 'text-xl',
  className = '',
}: KasboWordmarkLockupProps) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <KasboLogoMark size={markSize} className="shrink-0" />
      <span
        className={`font-display font-bold tracking-tight leading-none text-[#F0F0F0] ${textClassName}`}
      >
        kasb<span className="text-[#4DB2FF]">o</span>
      </span>
    </span>
  );
}

interface CadenceTokenHeroProps {
  sizeClass?: string;
}

/**
 * Clean Kasbo medallion hero for splash / onboarding screens.
 */
export function CadenceTokenHero({
  sizeClass = 'w-44 h-44 sm:w-52 sm:h-52',
}: CadenceTokenHeroProps) {
  return (
    <div className={`relative mx-auto flex flex-col items-center justify-center ${sizeClass}`}>
      <div
        className="absolute inset-2 rounded-full bg-[#1E6FE0]/30 blur-3xl pointer-events-none"
        aria-hidden="true"
      />
      <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-[32px] bg-[#0B162B] border border-[#1E6FE0]/45 flex items-center justify-center shadow-[0_20px_50px_rgba(30,111,224,0.35)]">
        <KasboLogoMark size={82} />
      </div>
      <div className="relative mt-4 flex flex-col items-center gap-1">
        <span className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-none text-[#F0F0F0]">
          kasb<span className="text-[#4DB2FF]">o</span>
        </span>
        <span className="text-[10px] font-semibold tracking-[0.26em] uppercase text-[#8E8E8E]">
          GOOYO. KASBO.
        </span>
      </div>
    </div>
  );
}
