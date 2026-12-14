import React from 'react';
import {
  ShieldCheck,
  AlertCircle,
  Clock,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Music,
  Users,
  Wallet,
} from 'lucide-react';
import type { Campaign, CreatorActivity } from '../shared/types';
import { CampaignImage, PlatformMark, StatusText, formatCurrency, formatDate } from './PlatformIcon';

function formatCompactCurrency(amount: number): string {
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    return `$${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (amount >= 1000) {
    const k = amount / 1000;
    return `$${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

function formatCompactAge(iso: string): string {
  const createdMs = Date.parse(iso);
  if (!Number.isFinite(createdMs)) return 'Active';
  const days = Math.max(0, Math.floor((Date.now() - createdMs) / 86_400_000));
  if (days === 0) return 'Today';
  if (days < 30) return `${days}d ago`;
  return `${Math.max(1, Math.floor(days / 30))}mo ago`;
}

export interface CampaignCardProps {
  campaign: Campaign;
  activity?: CreatorActivity;
  isPlatformVerified?: boolean;
  onViewCampaign: (campaign: Campaign) => void;
  variant?: 'grid' | 'list' | 'compact' | 'whop' | 'featured';
  primaryActionLabel?: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: (campaign: Campaign) => void;
}

export function CampaignCard({
  campaign,
  activity,
  isPlatformVerified = false,
  onViewCampaign,
  variant = 'grid',
  primaryActionLabel = 'View Campaign',
  secondaryActionLabel,
  onSecondaryAction,
}: CampaignCardProps) {
  const slotsLeft = Math.max(0, campaign.totalSlots - campaign.filledSlots);
  const needsVerification = campaign.verificationRequired && !isPlatformVerified && !activity;
  const submittedCount = activity?.deliverables.length ?? 0;

  const totalBudget = campaign.totalBudget ?? campaign.totalSlots * campaign.rewardAmount;
  const paidOutAmount =
    campaign.paidOutAmount ??
    Math.round(Math.min(totalBudget, Math.floor(campaign.filledSlots * 0.5) * campaign.rewardAmount));
  const remainingBudget = Math.max(0, totalBudget - paidOutAmount);
  const paidOutPct = Math.min(100, Math.round((paidOutAmount / Math.max(1, totalBudget)) * 100));
  const rateText =
    campaign.rateLabel ??
    `${formatCurrency(Math.round(campaign.rewardAmount / Math.max(1, campaign.deliverablesRequired)))} / asset`;

  const activityPct = activity
    ? Math.min(100, Math.round((submittedCount / Math.max(1, campaign.deliverablesRequired)) * 100))
    : 0;

  const isDeadlineExpired = (() => {
    if (!campaign.deadline) return false;
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(campaign.deadline)
      ? Date.parse(`${campaign.deadline}T23:59:59`)
      : Date.parse(campaign.deadline);
    return !Number.isNaN(parsed) && parsed < Date.now();
  })();
  const isCreatorPaidOut = activity?.status === 'Approved' || activity?.status === 'Completed';
  const isCompleted =
    campaign.status === 'Completed' ||
    slotsLeft === 0 ||
    (totalBudget > 0 && paidOutAmount >= totalBudget) ||
    isDeadlineExpired ||
    isCreatorPaidOut;
  const remainingPct = Math.max(0, 100 - paidOutPct);

  if (variant === 'featured') {
    return (
      <article className="group w-[79vw] max-w-[304px] sm:w-[304px] shrink-0 snap-start bg-[#080808] border border-[#282828] hover:border-[#2860E8]/70 rounded-2xl overflow-hidden flex flex-col justify-between transition-colors">
        <div
          onClick={() => onViewCampaign(campaign)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onViewCampaign(campaign);
            }
          }}
          className="cursor-pointer flex flex-col flex-1 justify-between"
        >
          {/* Top Visual Banner with Scrim */}
          <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#101010]">
            <CampaignImage
              src={campaign.imageUrl}
              alt={`${campaign.brandName} — ${campaign.title}`}
              brandName={campaign.brandName}
              platform={campaign.platform}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#080808]/25 to-[#080808]/35"
            />

            {/* Top-left Platform · Category (separated clearly so platform & brief type never blur) */}
            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#080808]/80 backdrop-blur-md border border-white/15 text-[11px] font-medium text-[#F0F0F0]">
              <PlatformMark platform={campaign.platform} className="w-3 h-3 shrink-0" />
              <span>{campaign.platform}</span>
              {campaign.contentLabel && (
                <>
                  <span aria-hidden="true" className="text-[#8E8E8E]">·</span>
                  <span className="text-[#D4D4D4]">{campaign.contentLabel}</span>
                </>
              )}
            </div>

            {/* Bottom-right Clippers Count Pill */}
            <div
              aria-label={`${campaign.filledSlots} clippers`}
              className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#080808]/85 backdrop-blur-md border border-white/15 font-mono text-[11px] font-semibold text-[#F0F0F0] tabular-nums"
            >
              <Users className="w-3.5 h-3.5 text-[#D4D4D4] shrink-0" />
              <span>{campaign.filledSlots}</span>
            </div>
          </div>

          {/* Card Content */}
          <div className="p-3.5 pt-2 flex flex-col flex-1 justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#8E8E8E]">
                <span className="font-semibold text-[#E5E5E5] truncate">{campaign.brandName}</span>
                {activity ? (
                  <span className="text-emerald-400 font-semibold shrink-0">Joined</span>
                ) : isCompleted ? (
                  <span className="text-[#8E8E8E] font-medium shrink-0">Completed</span>
                ) : (
                  <span className="font-mono text-[#A0A0A0] tabular-nums shrink-0">
                    {slotsLeft} spots left
                  </span>
                )}
              </div>
              <h3 className="mt-1 font-display text-[15px] font-bold text-[#F0F0F0] leading-snug line-clamp-2 group-hover:text-[#4D85FF] transition-colors">
                {campaign.title}
              </h3>
            </div>

            {/* Clear 2-Column Earnings & Budget Pool Clarity Block */}
            <div className="space-y-2.5 pt-2.5 border-t border-[#1E1E1E]">
              <div className="grid grid-cols-2 gap-2 items-end">
                <div className="min-w-0">
                  <span className="block text-[10px] font-medium uppercase tracking-wider text-[#8E8E8E]">
                    Payout
                  </span>
                  <div className="mt-0.5 flex items-baseline gap-1 min-w-0">
                    <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                      {rateText}
                    </span>
                  </div>
                  {campaign.deliverablesRequired > 1 && (
                    <span className="block font-mono text-[10px] text-[#8E8E8E] tabular-nums">
                      {formatCurrency(campaign.rewardAmount)} total ({campaign.deliverablesRequired} clips)
                    </span>
                  )}
                </div>

                <div className="min-w-0 text-right">
                  <span className="inline-flex items-center justify-end gap-1 text-[10px] font-medium uppercase tracking-wider text-[#8E8E8E]">
                    <Wallet className="w-3 h-3 text-[#4D85FF]" />
                    <span>Pool left</span>
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#F0F0F0] tabular-nums whitespace-nowrap">
                    {formatCurrency(remainingBudget)}
                  </p>
                  <span className="block font-mono text-[10px] text-[#686868] tabular-nums">
                    of {formatCompactCurrency(totalBudget)} · {remainingPct}%
                  </span>
                </div>
              </div>

              <div className="h-1.5 w-full bg-[#1C1C1C] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2060E8] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(6, paidOutPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  }

  if (variant === 'compact') {
    return (
      <article className="group w-full bg-[#080808] border border-[#282828] hover:border-[#2860E8]/60 rounded-2xl p-3 sm:p-3.5 flex items-center gap-3 sm:gap-4 transition-colors">
        <button
          type="button"
          onClick={() => onViewCampaign(campaign)}
          className="flex-1 min-w-0 flex items-center gap-3 sm:gap-4 text-left cursor-pointer"
        >
          <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#101010] border border-[#282828] shrink-0">
            <CampaignImage
              src={campaign.imageUrl}
              alt={`${campaign.brandName} — ${campaign.title}`}
              brandName={campaign.brandName}
              platform={campaign.platform}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            />
            {activity && (
              <span
                aria-label="Joined"
                className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-[#080808] flex items-center justify-center shadow"
              >
                <CheckCircle2 className="w-3 h-3" />
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#686868] min-w-0">
              <PlatformMark platform={campaign.platform} className="w-3 h-3 text-[#F0F0F0] shrink-0" />
              <span className="font-medium text-[#B8B8B8] truncate">{campaign.brandName}</span>
              {campaign.contentLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#8BB2FF] font-medium shrink-0">
                    {campaign.contentLabel === 'Music' && <Music className="w-3 h-3 shrink-0" />}
                    {campaign.contentLabel}
                  </span>
                </>
              )}
              {activity && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-400 font-medium shrink-0">Joined</span>
                </>
              )}
            </div>

            <h2 className="mt-0.5 font-display text-sm sm:text-[15px] font-semibold text-[#F0F0F0] truncate leading-snug">
              {campaign.title}
            </h2>

            <div className="mt-1.5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8E8E8E] tabular-nums whitespace-nowrap">
                <Wallet className="w-3 h-3 text-[#4D85FF] shrink-0" />
                <span className="text-[#F0F0F0] font-medium">{formatCurrency(remainingBudget)}</span>
                <span>pool left</span>
              </span>
              <div className="h-1 flex-1 max-w-[85px] bg-[#222222] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2060E8] rounded-full"
                  style={{ width: `${Math.max(4, paidOutPct)}%` }}
                />
              </div>
              <span
                aria-label={`${campaign.filledSlots} clippers`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#121212] border border-[#282828] font-mono text-[11px] text-[#D4D4D4] tabular-nums shrink-0"
              >
                <Users className="w-3 h-3 text-[#D4D4D4]" />
                {campaign.filledSlots}
              </span>
            </div>
          </div>

          <div className="shrink-0 flex flex-col items-end gap-1">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 font-mono text-xs font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
              {rateText}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] text-[#686868] group-hover:text-[#F0F0F0] transition-colors whitespace-nowrap">
              <span>{activity ? 'Open' : isCompleted ? 'Completed' : `${slotsLeft} spots`}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      </article>
    );
  }

  if (variant === 'whop') {
    const isMusic = campaign.contentLabel === 'Music';
    const launchAge = formatCompactAge(campaign.createdAt);
    const categoryLabel = campaign.contentLabel || campaign.brandCategory;

    const slashIdx = rateText.indexOf('/');
    const rawAmount = slashIdx === -1 ? rateText : rateText.slice(0, slashIdx).trim();
    const rawUnit = slashIdx === -1 ? '' : rateText.slice(slashIdx + 1).trim();
    const parsedNum = Number.parseFloat(rawAmount.replace(/[^0-9.]/g, ''));
    const unitKey = rawUnit.toLowerCase();

    let displayAmount = rawAmount;
    let displayUnit = rawUnit;
    let per1MSubLabel = 'Per 1M views';

    if (!Number.isNaN(parsedNum) && parsedNum > 0) {
      if (unitKey === '1k') {
        displayUnit = '1K';
        per1MSubLabel = `${formatCompactCurrency(Math.round(parsedNum * 1000))} / 1M`;
      } else if (unitKey === '100k') {
        displayUnit = '100K';
        per1MSubLabel = `${formatCompactCurrency(Math.round(parsedNum * 10))} / 1M`;
      } else if (unitKey === '1m') {
        displayUnit = '1M';
        per1MSubLabel = 'Per 1M views';
      } else {
        const per100k =
          parsedNum >= 50
            ? Math.max(5, Math.round(parsedNum / 10))
            : Math.max(1, Math.round(parsedNum));
        displayAmount = formatCurrency(per100k);
        displayUnit = '100K';
        per1MSubLabel = `${formatCompactCurrency(per100k * 10)} / 1M`;
      }
    }

    const ratePillText = displayUnit ? `${displayAmount}/${displayUnit}` : displayAmount;

    return (
      <article className="group relative h-full bg-[#0A0A0A] border border-white/15 hover:border-[#2860E8]/70 rounded-2xl overflow-hidden transition-colors">
        {/* Ambient Blurred Campaign Backdrop (Clipster Luminous Card Style) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <CampaignImage
            src={campaign.imageUrl}
            alt=""
            brandName={campaign.brandName}
            platform={campaign.platform}
            className="w-full h-full object-cover scale-110 blur-[12px] opacity-75 saturate-150 transition-all duration-300 group-hover:opacity-85 group-hover:scale-115"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-[#090909]/55 to-[#080808]/92" />
        </div>

        <button
          type="button"
          onClick={() => onViewCampaign(campaign)}
          className="relative z-10 w-full h-full p-3.5 sm:p-4 flex flex-col justify-between gap-3.5 text-left cursor-pointer [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]"
        >
          {/* Top Zone: Square Campaign Cover + Category · Age + Title + Brand */}
          <div className="flex items-start gap-3 w-full">
            <div className="relative w-[78px] h-[78px] rounded-2xl overflow-hidden bg-[#141414] border border-white/15 shrink-0 shadow-md">
              <CampaignImage
                src={campaign.imageUrl}
                alt={`${campaign.brandName} — ${campaign.title}`}
                brandName={campaign.brandName}
                platform={campaign.platform}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
              />
              {isMusic && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 right-1 w-5 h-5 rounded-md bg-[#080808]/80 backdrop-blur-sm border border-white/20 flex items-center justify-center"
                >
                  <Music className="w-3 h-3 text-[#4DB2FF]" />
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#C8C8C8] min-w-0">
                <span className="font-medium truncate">{categoryLabel}</span>
                <span aria-hidden="true" className="text-[#8E8E8E]">
                  ·
                </span>
                <span className="tabular-nums shrink-0">{launchAge}</span>
              </div>

              <h2 className="mt-1 font-display text-[15px] font-bold text-[#F0F0F0] leading-snug line-clamp-2 group-hover:text-[#6B9BFF] transition-colors">
                {campaign.title}
              </h2>

              <p className="mt-1 text-[11px] font-medium text-[#B0B0B0] truncate">
                {campaign.brandName}
              </p>
            </div>
          </div>

          {/* Middle & Bottom Zone: Platform + Clippers Pill + Rate Badge + Progress & Paid/Left */}
          <div className="space-y-2.5 w-full">
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  title={campaign.platform}
                  className="w-7 h-7 rounded-full bg-[#080808]/65 backdrop-blur-sm border border-white/15 flex items-center justify-center text-[#F0F0F0] shrink-0"
                >
                  <PlatformMark platform={campaign.platform} className="w-3.5 h-3.5" />
                </span>

                <span
                  aria-label={`${campaign.filledSlots} clippers`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#080808]/65 backdrop-blur-sm border border-white/15 font-mono text-[11px] font-semibold text-[#F0F0F0] tabular-nums shrink-0"
                >
                  <Users className="w-3 h-3 text-[#D4D4D4] shrink-0" />
                  <span>{campaign.filledSlots}</span>
                </span>

                {isCreatorPaidOut ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-semibold text-emerald-300 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Paid out
                  </span>
                ) : activity ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-semibold text-emerald-300 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Joined
                  </span>
                ) : isCompleted ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#080808]/65 border border-white/15 text-[10px] font-medium text-[#C8C8C8] shrink-0">
                    {isDeadlineExpired ? 'Ended' : 'Completed'}
                  </span>
                ) : null}
              </div>

              <div className="text-right shrink-0">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 font-mono text-xs font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                  {ratePillText}
                </span>
                <span className="block mt-0.5 text-[10px] text-[#B8B8B8] tabular-nums whitespace-nowrap">
                  {per1MSubLabel}
                </span>
              </div>
            </div>

            {/* Slim Progress Bar + Paid/Total & Remaining Left */}
            <div className="space-y-1.5 w-full">
              <div className="h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-orange-500 rounded-full transition-all duration-300"
                  style={{ width: `${paidOutPct > 0 ? Math.max(4, paidOutPct) : 0}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <span
                  aria-label={`${formatCompactCurrency(paidOutAmount)} paid out of ${formatCompactCurrency(totalBudget)}`}
                  className="truncate"
                >
                  <span className="font-bold text-[#F0F0F0]">
                    {formatCompactCurrency(paidOutAmount)}
                  </span>
                  <span className="text-[#A8A8A8]">/{formatCompactCurrency(totalBudget)}</span>
                </span>
                <span className="text-[#D4D4D4] shrink-0">
                  {formatCompactCurrency(remainingBudget)} left
                </span>
              </div>
            </div>
          </div>
        </button>
      </article>
    );
  }

  if (variant === 'list') {
    return (
      <article className="group bg-[#080808] border border-[#282828] rounded-2xl p-4 sm:p-5 transition-colors hover:border-[#2860E8]/50 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 sm:gap-5">
          {/* Left: Thumbnail + Title, Category, Platform & Requirement */}
          <div className="flex items-start gap-3.5 sm:gap-5 min-w-0 flex-1">
            <div className="relative w-24 h-24 sm:w-40 sm:h-32 rounded-xl overflow-hidden bg-[#101010] border border-[#282828] shrink-0">
              <CampaignImage
                src={campaign.imageUrl}
                alt={`${campaign.brandName} — ${campaign.title}`}
                brandName={campaign.brandName}
                platform={campaign.platform}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              {activity && (
                <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 backdrop-blur-md border border-emerald-400/40 text-[10px] font-semibold text-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Joined
                </span>
              )}
              <span
                className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#080808]/85 backdrop-blur-md border border-white/15 font-mono text-[11px] font-semibold text-[#F0F0F0] tabular-nums"
                title={`${campaign.filledSlots} clippers`}
              >
                <Users className="w-3 h-3 text-[#D4D4D4] shrink-0" />
                <span>{campaign.filledSlots}</span>
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#686868] tracking-[0.01em] min-w-0">
                  <span className="font-semibold text-[#F0F0F0]">{campaign.brandName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#686868]">{campaign.brandCategory}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#F0F0F0] shrink-0">
                    <PlatformMark platform={campaign.platform} className="w-3.5 h-3.5" />
                    {campaign.platform}
                  </span>
                </div>
              </div>

              <h2 className="mt-1 font-display text-base sm:text-lg font-semibold text-[#F0F0F0] leading-snug tracking-[0.01em]">
                {campaign.title}
              </h2>

              <p className="mt-1.5 text-xs sm:text-sm text-[#686868] leading-relaxed line-clamp-2">
                {campaign.contentRequirement}
              </p>

              {/* Paid-Out Budget Progress Bar */}
              <div className="mt-3 max-w-xl">
                <div className="flex items-center justify-between text-[11px] sm:text-xs text-[#686868]">
                  <span>
                    Paid out{' '}
                    <span className="font-mono font-medium text-[#F0F0F0] tabular-nums">
                      {paidOutPct}%
                    </span>{' '}
                    <span className="hidden sm:inline font-mono text-[#686868] tabular-nums">
                      ({formatCurrency(paidOutAmount)} / {formatCurrency(totalBudget)})
                    </span>
                  </span>
                  {activity ? (
                    <StatusText status={activity.status} />
                  ) : (
                    <span className="font-mono text-[#686868] tabular-nums">{slotsLeft} slots left</span>
                  )}
                </div>
                <div className="mt-1.5 h-1.5 w-full bg-[#282828] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2060E8] rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(4, paidOutPct)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right: Reward / Rate, Deadline, Submissions + View Campaign */}
          <div className="pt-3.5 lg:pt-0 border-t lg:border-t-0 border-[#282828] flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-4 sm:gap-6 shrink-0 lg:self-center">
            <dl className="grid grid-cols-3 gap-4 sm:gap-6">
              <div>
                <dt className="text-[11px] text-[#686868]">Reward · Rate</dt>
                <dd className="mt-0.5 font-mono text-sm sm:text-base font-semibold text-[#F0F0F0] tabular-nums">
                  {formatCurrency(campaign.rewardAmount)}
                </dd>
                <dd className="font-mono text-[11px] text-[#686868] tabular-nums whitespace-nowrap">
                  {rateText}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#686868]">Deadline</dt>
                <dd className="mt-0.5 font-mono text-xs sm:text-sm font-medium text-[#F0F0F0] tabular-nums whitespace-nowrap">
                  {formatDate(campaign.deadline)}
                </dd>
                <dd className="text-[11px] text-[#686868] whitespace-nowrap">
                  {needsVerification ? (
                    <span className="text-amber-400">Verify {campaign.platform}</span>
                  ) : campaign.verificationRequired ? (
                    <span className="text-emerald-400">Verified eligible</span>
                  ) : (
                    <span>Open brief</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#686868]">Submissions</dt>
                <dd className="mt-0.5 font-mono text-xs sm:text-sm font-medium text-[#F0F0F0] tabular-nums whitespace-nowrap">
                  {campaign.deliverablesRequired} {campaign.deliverablesRequired === 1 ? 'asset' : 'assets'}
                </dd>
                <dd className="text-[11px] text-[#686868] whitespace-nowrap">
                  {activity ? `${submittedCount}/${campaign.deliverablesRequired} uploaded` : campaign.deliverableFormat.split(' ')[0]}
                </dd>
              </div>
            </dl>

            <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
              {secondaryActionLabel && onSecondaryAction && (
                <button
                  type="button"
                  onClick={() => onSecondaryAction(campaign)}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-[#F0F0F0] bg-[#101010] hover:border-[#2860E8] hover:text-[#2860E8] border border-[#282828] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {secondaryActionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => onViewCampaign(campaign)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {primaryActionLabel}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group bg-[#080808] border border-[#282828] rounded-2xl overflow-hidden flex flex-col justify-between transition-colors hover:border-[#2860E8]/50">
      <div>
        {/* 4:3 Campaign Image with resilient fallback */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#101010] border-b border-[#282828]">
          <CampaignImage
            src={campaign.imageUrl}
            alt={`${campaign.brandName} — ${campaign.title}`}
            brandName={campaign.brandName}
            platform={campaign.platform}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
          <div
            aria-label={`${campaign.filledSlots} clippers`}
            className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#080808]/85 backdrop-blur-md border border-white/15 font-mono text-[11px] font-semibold text-[#F0F0F0] tabular-nums"
          >
            <Users className="w-3.5 h-3.5 text-[#D4D4D4] shrink-0" />
            <span>{campaign.filledSlots}</span>
          </div>
        </div>

        {/* Card Body */}
        <div className="p-5">
          {/* Unboxed Metadata Line */}
          <div className="flex items-center justify-between gap-2 text-xs text-[#686868] tracking-[0.01em]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-semibold text-[#F0F0F0] truncate">{campaign.brandName}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-[#686868]">{campaign.brandCategory}</span>
            </div>
            <span className="inline-flex items-center gap-1 text-[#F0F0F0] shrink-0">
              <PlatformMark platform={campaign.platform} className="w-3.5 h-3.5" />
              {campaign.platform}
            </span>
          </div>

          <h2 className="mt-2 font-display text-lg font-semibold text-[#F0F0F0] leading-snug tracking-[0.01em]">
            {campaign.title}
          </h2>

          <p className="mt-2 text-sm text-[#686868] leading-relaxed line-clamp-2">
            {campaign.contentRequirement}
          </p>

          {/* Progress Info: Deliverable Progress when joined, or Paid-Out Budget Progress in Discover */}
          {activity ? (
            <div className="mt-4 pt-3 border-t border-[#282828]">
              <div className="flex items-center justify-between text-xs text-[#686868]">
                <span>
                  Deliverables:{' '}
                  <span className="font-mono font-medium text-[#F0F0F0] tabular-nums">
                    {submittedCount}/{campaign.deliverablesRequired}
                  </span>
                </span>
                <StatusText status={activity.status} />
              </div>
              <div className="mt-2 h-1.5 w-full bg-[#282828] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    activity.status === 'Rejected'
                      ? 'bg-red-500'
                      : activity.status === 'Approved' || activity.status === 'Completed'
                        ? 'bg-emerald-500'
                        : 'bg-[#2060E8]'
                  }`}
                  style={{ width: `${Math.max(12, activityPct)}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="mt-4 pt-3 border-t border-[#282828]">
              <div className="flex items-center justify-between text-xs text-[#686868]">
                <span>
                  Paid out{' '}
                  <span className="font-mono font-medium text-[#F0F0F0] tabular-nums">{paidOutPct}%</span>
                </span>
                <span className="font-mono text-[#686868] tabular-nums">{slotsLeft} slots left</span>
              </div>
              <div className="mt-2 h-1.5 w-full bg-[#282828] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2060E8] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(4, paidOutPct)}%` }}
                />
              </div>
            </div>
          )}

          {/* Structured Tabular Specs */}
          <dl className="mt-4 pt-4 border-t border-[#282828] grid grid-cols-3 gap-3">
            <div>
              <dt className="text-[11px] text-[#686868]">Reward · Rate</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[#F0F0F0] tabular-nums">
                {formatCurrency(campaign.rewardAmount)}
              </dd>
              <dd className="font-mono text-[11px] text-[#686868] tabular-nums truncate">{rateText}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#686868]">Deadline</dt>
              <dd className="mt-0.5 font-mono text-xs font-medium text-[#F0F0F0] tabular-nums">
                {formatDate(campaign.deadline)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#686868]">Submissions</dt>
              <dd className="mt-0.5 font-mono text-xs font-medium text-[#F0F0F0] tabular-nums">
                {campaign.deliverablesRequired} {campaign.deliverablesRequired === 1 ? 'asset' : 'assets'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Card Footer */}
      <div className="px-5 pb-5 pt-1 flex items-center justify-between gap-3">
        {activity ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#686868] truncate">
            {activity.status === 'Active' ? (
              <>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#2860E8] shrink-0" />
                Ready for submission
              </>
            ) : (
              <>
                <Clock className="w-3.5 h-3.5 text-[#686868] shrink-0" />
                Updated {formatDate(activity.lastUpdatedAt)}
              </>
            )}
          </span>
        ) : needsVerification ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-amber-400 truncate">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            Verify {campaign.platform} to join
          </span>
        ) : campaign.verificationRequired ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 truncate">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            {campaign.platform} verified
          </span>
        ) : (
          <span className="text-xs text-[#686868] truncate">Open to all creators</span>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={() => onSecondaryAction(campaign)}
              className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-[#F0F0F0] bg-[#101010] hover:border-[#2860E8] hover:text-[#2860E8] border border-[#282828] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {secondaryActionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => onViewCampaign(campaign)}
            className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {primaryActionLabel}
          </button>
        </div>
      </div>
    </article>
  );
}
