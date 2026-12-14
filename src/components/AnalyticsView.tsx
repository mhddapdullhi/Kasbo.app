import React, { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Compass, Eye, TrendingUp } from 'lucide-react';
import type {
  Campaign,
  CreatorActivity,
  SocialAccount,
  SocialPlatform,
  WalletTransaction,
} from '../shared/types';
import { CampaignImage, PlatformMark, formatCurrency } from './PlatformIcon';

interface AnalyticsViewProps {
  campaigns: Campaign[];
  activities: CreatorActivity[];
  socialAccounts: SocialAccount[];
  transactions: WalletTransaction[];
  onOpenCampaign?: (campaign: Campaign) => void;
  onGoToDiscover?: () => void;
}

type TimeframeKey = '7d' | '30d' | '90d' | 'all';
type MetricTabKey = 'Views' | 'Likes' | 'Comments' | 'Shares';
type SeriesMode = 'Cumulative' | 'Daily';

const TIMEFRAME_OPTIONS: { key: TimeframeKey; shortLabel: string; label: string; days: number | null }[] = [
  { key: '7d', shortLabel: '7D', label: 'Last 7 days', days: 7 },
  { key: '30d', shortLabel: '30D', label: 'Last 30 days', days: 30 },
  { key: '90d', shortLabel: '90D', label: 'Last 90 days', days: 90 },
  { key: 'all', shortLabel: 'All', label: 'All time', days: null },
];

const PLATFORMS: SocialPlatform[] = ['TikTok', 'Instagram', 'YouTube', 'Facebook'];
const METRIC_TABS: MetricTabKey[] = ['Views', 'Likes', 'Comments', 'Shares'];

function hashCode(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function formatCompactCount(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 10_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return num.toLocaleString('en-US');
}

function formatShortDay(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface CampaignBreakdownRow {
  campaign: Campaign;
  submissions: number;
  approved: number;
  views: number;
  likes: number;
  earned: number;
}

export function AnalyticsView({
  campaigns,
  activities,
  socialAccounts,
  transactions,
  onOpenCampaign,
  onGoToDiscover,
}: AnalyticsViewProps) {
  const [platformFilter, setPlatformFilter] = useState<'All' | SocialPlatform>('All');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('30d');
  const [activeMetric, setActiveMetric] = useState<MetricTabKey>('Views');
  const [seriesMode, setSeriesMode] = useState<SeriesMode>('Cumulative');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeTimeframe =
    TIMEFRAME_OPTIONS.find((t) => t.key === timeframe) ?? TIMEFRAME_OPTIONS[1];

  const stats = useMemo(() => {
    const campaignMap = new Map(campaigns.map((c) => [c.id, c]));
    const socialFollowersByPlatform = new Map<SocialPlatform, number>();
    socialAccounts.forEach((s) => {
      socialFollowersByPlatform.set(s.platform, s.connected ? s.followers : 0);
    });

    const daysCount = activeTimeframe.days ?? 30;
    const now = new Date();
    const cutoffMs =
      activeTimeframe.days !== null
        ? now.getTime() - activeTimeframe.days * 86_400_000
        : 0;

    const bucketKeys: string[] = [];
    const bucketLabels: string[] = [];
    const dailyData: Record<
      string,
      { Views: number; Likes: number; Comments: number; Shares: number }
    > = {};

    for (let i = daysCount - 1; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      bucketKeys.push(key);
      bucketLabels.push(formatShortDay(d));
      dailyData[key] = { Views: 0, Likes: 0, Comments: 0, Shares: 0 };
    }

    let submissionsCount = 0;
    let approvedCount = 0;
    let totalViews = 0;
    let totalLikes = 0;
    let totalComments = 0;
    let totalShares = 0;
    let earnedAmount = 0;

    const breakdownByCampaign = new Map<string, CampaignBreakdownRow>();

    activities.forEach((act) => {
      const camp = campaignMap.get(act.campaignId);
      if (!camp) return;
      if (platformFilter !== 'All' && camp.platform !== platformFilter) return;

      const followers = socialFollowersByPlatform.get(camp.platform) || 0;
      let campSubmissions = 0;
      let campApproved = 0;
      let campViews = 0;
      let campLikes = 0;
      let campEarned = 0;

      act.deliverables.forEach((del) => {
        const subTime = Date.parse(del.submittedAt) || now.getTime();
        if (cutoffMs > 0 && subTime < cutoffMs) return;

        submissionsCount += 1;
        campSubmissions += 1;
        const isApproved = del.status === 'Approved' || act.status === 'Completed';
        if (isApproved) {
          approvedCount += 1;
          campApproved += 1;
        }

        const seed = hashCode(del.id);
        const reachBase = followers > 0 ? Math.max(450, Math.round(followers * 0.14)) : 0;
        const statusMultiplier = isApproved ? 1 : del.status === 'Rejected' ? 0.15 : 0.35;
        const delViews = Math.round(reachBase * statusMultiplier * (0.8 + (seed % 45) / 100));
        const delLikes = Math.round(delViews * (0.065 + (seed % 25) / 1000));
        const delComments = Math.round(delViews * (0.008 + (seed % 8) / 2000));
        const delShares = Math.round(delViews * (0.012 + (seed % 10) / 1500));

        totalViews += delViews;
        totalLikes += delLikes;
        totalComments += delComments;
        totalShares += delShares;
        campViews += delViews;
        campLikes += delLikes;

        const dayKey = new Date(subTime).toISOString().slice(0, 10);
        const targetKey = dailyData[dayKey]
          ? dayKey
          : bucketKeys[bucketKeys.length - 1];
        if (targetKey && dailyData[targetKey]) {
          dailyData[targetKey].Views += delViews;
          dailyData[targetKey].Likes += delLikes;
          dailyData[targetKey].Comments += delComments;
          dailyData[targetKey].Shares += delShares;
        }
      });

      if (act.status === 'Approved' || act.status === 'Completed') {
        const actTime = Date.parse(act.lastUpdatedAt) || now.getTime();
        if (cutoffMs === 0 || actTime >= cutoffMs) {
          earnedAmount += act.rewardAmount;
          campEarned += act.rewardAmount;
        }
      }

      if (campSubmissions > 0 || campEarned > 0) {
        const prev = breakdownByCampaign.get(camp.id);
        if (prev) {
          prev.submissions += campSubmissions;
          prev.approved += campApproved;
          prev.views += campViews;
          prev.likes += campLikes;
          prev.earned += campEarned;
        } else {
          breakdownByCampaign.set(camp.id, {
            campaign: camp,
            submissions: campSubmissions,
            approved: campApproved,
            views: campViews,
            likes: campLikes,
            earned: campEarned,
          });
        }
      }
    });

    if (earnedAmount === 0 && platformFilter === 'All') {
      transactions.forEach((txn) => {
        if (txn.type === 'Campaign Reward' && txn.status === 'Completed') {
          const txnTime = Date.parse(txn.createdAt) || now.getTime();
          if (cutoffMs === 0 || txnTime >= cutoffMs) {
            earnedAmount += txn.amount;
          }
        }
      });
    }

    const metricTotals: Record<MetricTabKey, number> = {
      Views: totalViews,
      Likes: totalLikes,
      Comments: totalComments,
      Shares: totalShares,
    };

    const rawSeries = bucketKeys.map((k) => dailyData[k][activeMetric]);
    const series =
      seriesMode === 'Daily'
        ? rawSeries
        : rawSeries.reduce<number[]>((acc, val) => {
            const prev = acc.length > 0 ? acc[acc.length - 1] : 0;
            acc.push(prev + val);
            return acc;
          }, []);

    const breakdownRows = Array.from(breakdownByCampaign.values()).sort(
      (a, b) => b.views - a.views || b.earned - a.earned
    );

    return {
      views: totalViews,
      earned: earnedAmount,
      submissions: submissionsCount,
      approved: approvedCount,
      metricTotals,
      series,
      labels: bucketLabels,
      breakdownRows,
    };
  }, [
    activities,
    campaigns,
    socialAccounts,
    transactions,
    platformFilter,
    activeTimeframe.days,
    activeMetric,
    seriesMode,
  ]);

  const chartW = 640;
  const chartH = 210;
  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const maxVal = Math.max(0, ...stats.series);
  const yCeiling = maxVal === 0 ? 100 : Math.ceil((maxVal * 1.15) / 5) * 5;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(yCeiling * ratio));

  const points = stats.series.map((val, idx) => {
    const x =
      stats.series.length > 1
        ? padL + (idx / (stats.series.length - 1)) * innerW
        : padL + innerW / 2;
    const y = padT + innerH - (val / Math.max(1, yCeiling)) * innerH;
    return { x, y, val, label: stats.labels[idx] || '' };
  });

  const linePath =
    points.length > 0
      ? points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const activeHoverPoint =
    hoveredIdx !== null && points[hoveredIdx] ? points[hoveredIdx] : null;

  const displayedMetricTotal = stats.metricTotals[activeMetric];
  const approvalRate =
    stats.submissions > 0 ? Math.round((stats.approved / stats.submissions) * 100) : 0;
  const spotlightCampaign = stats.breakdownRows[0]?.campaign;

  return (
    <div className="space-y-4">
      {/* Page Title + Discover-Style Timeframe Segmented Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F0F0F0]">
          Analytics
        </h1>

        <div
          role="group"
          aria-label="Analytics timeframe"
          className="inline-flex items-center gap-1 p-1 bg-[#080808] border border-[#282828] rounded-full shrink-0"
        >
          {TIMEFRAME_OPTIONS.map((opt) => {
            const active = timeframe === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTimeframe(opt.key)}
                aria-pressed={active}
                className={`min-h-[32px] px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#2060E8] text-[#F0F0F0]'
                    : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Discover-Style Underline Segment Strip: All Platforms | TikTok | Instagram | YouTube | Facebook */}
      <section aria-label="Filter analytics by platform" className="-mx-4 sm:-mx-6 lg:mx-0">
        <div className="flex items-center gap-1 border-b border-[#222222] px-4 sm:px-6 lg:px-0 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setPlatformFilter('All')}
            aria-pressed={platformFilter === 'All'}
            className={`relative min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              platformFilter === 'All' ? 'text-[#F0F0F0]' : 'text-[#8E8E8E] hover:text-[#D4D4D4]'
            }`}
          >
            All Platforms
            {platformFilter === 'All' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-[#2860E8]"
              />
            )}
          </button>

          {PLATFORMS.map((plat) => {
            const active = platformFilter === plat;
            return (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                aria-pressed={active}
                className={`relative min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-[#F0F0F0]' : 'text-[#8E8E8E] hover:text-[#D4D4D4]'
                }`}
              >
                <PlatformMark
                  platform={plat}
                  className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#4DB2FF]' : 'text-[#8E8E8E]'}`}
                />
                <span>{plat}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-[#2860E8]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Discover-Style Ambient Overview Spotlight Card */}
      <section
        aria-label="Creator reach overview"
        className="relative bg-[#080808] border border-white/12 rounded-2xl overflow-hidden"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {spotlightCampaign?.imageUrl ? (
            <img
              src={spotlightCampaign.imageUrl}
              alt=""
              className="w-full h-full object-cover scale-105 blur-md opacity-60 saturate-150"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#2060E8]/35 via-[#080808] to-[#080808]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-[#080808]/62 to-[#080808]/88" />
        </div>

        <div className="relative z-10 p-4 sm:p-5 space-y-4">
          {/* Unboxed Metadata + Primary Reach Headline */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#A8A8A8]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#F0F0F0]">
                  {platformFilter === 'All' ? (
                    <TrendingUp className="w-3.5 h-3.5 text-[#4DB2FF]" />
                  ) : (
                    <PlatformMark platform={platformFilter} className="w-3.5 h-3.5 text-[#4DB2FF]" />
                  )}
                  {platformFilter === 'All' ? 'All Platforms' : platformFilter}
                </span>
                <span aria-hidden="true" className="text-[#686868]">·</span>
                <span>{activeTimeframe.label}</span>
              </div>

              <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                <span className="font-display text-3xl sm:text-4xl font-bold text-[#F0F0F0] tracking-tight tabular-nums">
                  {formatCompactCount(stats.views)}
                </span>
                <span className="text-sm font-medium text-[#A0A0A0]">total views</span>
              </div>
            </div>

            <div className="sm:text-right">
              <span className="block text-[11px] text-[#9A9A9A]">Verified Earned</span>
              <span className="mt-0.5 block font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                {formatCurrency(stats.earned)}
              </span>
            </div>
          </div>

          {/* Clean Hairline 3-Column Metrics Grid (Matching Discover Cards) */}
          <div className="grid grid-cols-3 border-y border-white/[0.09] py-3">
            <div className="pr-3 border-r border-white/[0.09] min-w-0">
              <span className="block text-[11px] text-[#9A9A9A]">Engagement</span>
              <span className="mt-0.5 block font-mono text-[16px] sm:text-[18px] font-bold text-[#F0F0F0] tabular-nums truncate">
                {formatCompactCount(
                  stats.metricTotals.Likes + stats.metricTotals.Comments + stats.metricTotals.Shares
                )}
              </span>
              <span className="mt-0.5 block text-[11px] text-[#8E8E8E] tabular-nums truncate">
                {formatCompactCount(stats.metricTotals.Likes)} likes
              </span>
            </div>

            <div className="px-3 border-r border-white/[0.09] min-w-0">
              <span className="block text-[11px] text-[#9A9A9A]">Clips</span>
              <span className="mt-0.5 block font-mono text-[16px] sm:text-[18px] font-bold text-[#F0F0F0] tabular-nums">
                {stats.submissions}
              </span>
              <span className="mt-0.5 block text-[11px] text-[#8E8E8E] tabular-nums truncate">
                {stats.breakdownRows.length}{' '}
                {stats.breakdownRows.length === 1 ? 'campaign' : 'campaigns'}
              </span>
            </div>

            <div className="pl-3 min-w-0">
              <span className="block text-[11px] text-[#9A9A9A]">Approved</span>
              <span className="mt-0.5 inline-flex items-center gap-1 font-mono text-[16px] sm:text-[18px] font-bold text-[#F0F0F0] tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {stats.approved}
              </span>
              <span className="mt-0.5 block text-[11px] text-[#8E8E8E] tabular-nums truncate">
                {approvalRate}% rate
              </span>
            </div>
          </div>

          {/* Slim Approval Bar + Percentage (Matching Discover Card Footer) */}
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-[#9A9A9A] shrink-0">Approval</span>
            <div className="h-1.5 flex-1 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2060E8] rounded-full transition-all duration-300"
                style={{ width: `${approvalRate > 0 ? Math.max(4, approvalRate) : 0}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-medium text-[#D4D4D4] tabular-nums shrink-0">
              {approvalRate}%
            </span>
          </div>
        </div>
      </section>

      {/* Performance Chart Section (Discover Section Rhythm) */}
      <section className="space-y-2.5 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#F0F0F0] tracking-tight">
              Performance
            </h2>
            <span className="font-mono text-xs sm:text-sm font-semibold text-[#4DB2FF] tabular-nums">
              {activeHoverPoint
                ? `${formatCompactCount(activeHoverPoint.val)} ${activeMetric.toLowerCase()} · ${activeHoverPoint.label}`
                : `${formatCompactCount(displayedMetricTotal)} ${activeMetric.toLowerCase()}`}
            </span>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#080808] border border-[#282828] shrink-0">
            {(['Cumulative', 'Daily'] as SeriesMode[]).map((mode) => {
              const active = seriesMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSeriesMode(mode)}
                  className={`min-h-[28px] px-3 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2060E8] text-[#F0F0F0]'
                      : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-[#080808] border border-white/12 rounded-2xl p-4 sm:p-5 space-y-3">
          {/* Metric Underline Strip */}
          <div
            role="tablist"
            aria-label="Engagement metric"
            className="flex items-center gap-1 border-b border-white/[0.08] overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {METRIC_TABS.map((tab) => {
              const active = activeMetric === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveMetric(tab)}
                  className={`relative min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#F0F0F0]' : 'text-[#8E8E8E] hover:text-[#D4D4D4]'
                  }`}
                >
                  <span>{tab}</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">
                    {formatCompactCount(stats.metricTotals[tab])}
                  </span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#2860E8]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-1">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-44 sm:h-52 overflow-visible select-none"
              role="img"
              aria-label={`${activeMetric} ${seriesMode.toLowerCase()} chart`}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                <linearGradient id="kasboAnalyticsArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2060E8" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#2060E8" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => {
                const y = padT + innerH - (tick / Math.max(1, yCeiling)) * innerH;
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      x2={chartW - padR}
                      y1={y}
                      y2={y}
                      stroke="rgba(255,255,255,0.07)"
                      strokeWidth="1"
                      strokeDasharray={tick === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="#787878"
                      fontSize="10.5"
                      fontFamily="monospace"
                    >
                      {formatCompactCount(tick)}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#kasboAnalyticsArea)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#4DB2FF"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {activeHoverPoint && (
                <g>
                  <line
                    x1={activeHoverPoint.x}
                    x2={activeHoverPoint.x}
                    y1={padT}
                    y2={padT + innerH}
                    stroke="#4DB2FF"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={activeHoverPoint.x}
                    cy={activeHoverPoint.y}
                    r="4.5"
                    fill="#2060E8"
                    stroke="#F0F0F0"
                    strokeWidth="1.5"
                  />
                </g>
              )}

              {points.length > 0 &&
                [0, Math.floor((points.length - 1) / 2), points.length - 1]
                  .filter((idx, i, arr) => arr.indexOf(idx) === i)
                  .map((idx) => (
                    <text
                      key={idx}
                      x={points[idx].x}
                      y={chartH - 6}
                      textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
                      fill="#787878"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {points[idx].label}
                    </text>
                  ))}

              {points.map((pt, idx) => {
                const colW = innerW / Math.max(1, points.length);
                return (
                  <rect
                    key={idx}
                    x={pt.x - colW / 2}
                    y={padT}
                    width={Math.max(8, colW)}
                    height={innerH}
                    fill="transparent"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                  />
                );
              })}
            </svg>
          </div>
        </div>
      </section>

      {/* Campaign Performance Grid (Same Visual Card Style as Discover) */}
      <section aria-label="Campaign performance breakdown" className="space-y-2.5 pt-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#F0F0F0] tracking-tight">
            Campaigns
          </h2>
          <span className="font-mono text-xs text-[#686868] tabular-nums">
            {stats.breakdownRows.length}
          </span>
        </div>

        {stats.breakdownRows.length === 0 ? (
          <div className="bg-[#080808] border border-[#282828] rounded-2xl p-10 text-center flex flex-col items-center">
            <div className="w-11 h-11 rounded-full bg-[#2060E8]/20 border border-[#2860E8]/40 text-[#4DB2FF] flex items-center justify-center mb-3">
              <BarChart3 className="w-5 h-5" />
            </div>
            <p className="font-display text-base font-semibold text-[#F0F0F0]">
              No activity in this range
            </p>
            <p className="mt-1 text-xs sm:text-sm text-[#686868] max-w-xs">
              Switch platform or timeframe above, or join a campaign to track views and payouts.
            </p>
            {onGoToDiscover && (
              <button
                type="button"
                onClick={onGoToDiscover}
                className="mt-4 min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-full transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                Browse Campaigns
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {stats.breakdownRows.map((row) => {
              const sharePct =
                stats.views > 0
                  ? Math.min(100, Math.round((row.views / stats.views) * 100))
                  : row.submissions > 0
                    ? Math.round((row.approved / row.submissions) * 100)
                    : 0;

              return (
                <article
                  key={row.campaign.id}
                  className="group relative bg-[#080808] border border-white/12 hover:border-[#2860E8]/65 rounded-2xl overflow-hidden transition-colors"
                >
                  {/* Ambient Campaign Backdrop (Identical to Discover Cards) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                  >
                    <CampaignImage
                      src={row.campaign.imageUrl}
                      alt=""
                      brandName={row.campaign.brandName}
                      platform={row.campaign.platform}
                      className="w-full h-full object-cover scale-105 blur-[6px] opacity-75 saturate-150 transition-all duration-300 group-hover:opacity-85 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-[#080808]/60 to-[#080808]/88" />
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCampaign?.(row.campaign)}
                    className="relative z-10 w-full p-4 text-left space-y-3 cursor-pointer [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#121212] border border-white/15 shrink-0">
                        <CampaignImage
                          src={row.campaign.imageUrl}
                          alt={row.campaign.brandName}
                          brandName={row.campaign.brandName}
                          platform={row.campaign.platform}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[11px] text-[#A8A8A8] min-w-0">
                          <PlatformMark
                            platform={row.campaign.platform}
                            className="w-3 h-3 text-[#E5E5E5] shrink-0"
                          />
                          <span className="truncate">{row.campaign.brandName}</span>
                        </div>
                        <h3 className="mt-0.5 font-display text-[15px] font-bold text-[#F0F0F0] leading-snug truncate group-hover:text-[#4D85FF] transition-colors">
                          {row.campaign.title}
                        </h3>
                      </div>
                    </div>

                    {/* Clean 2-Column Hairline Metrics (Identical to Discover Cards) */}
                    <div className="grid grid-cols-2 border-y border-white/[0.09] py-2.5">
                      <div className="pr-3 border-r border-white/[0.09] min-w-0">
                        <span className="block text-[11px] text-[#9A9A9A]">Views</span>
                        <span className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-[16px] font-bold text-[#F0F0F0] tabular-nums">
                          <Eye className="w-3.5 h-3.5 text-[#4DB2FF] shrink-0" />
                          {formatCompactCount(row.views)}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#9A9A9A] tabular-nums truncate">
                          {formatCompactCount(row.likes)} likes
                        </span>
                      </div>

                      <div className="pl-3 min-w-0">
                        <span className="block text-[11px] text-[#9A9A9A]">Earned</span>
                        <span className="mt-0.5 block font-mono text-[16px] font-bold text-emerald-400 tabular-nums">
                          {formatCurrency(row.earned)}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#9A9A9A] tabular-nums truncate">
                          {row.approved}/{row.submissions} approved
                        </span>
                      </div>
                    </div>

                    {/* Slim Progress Bar + Share % */}
                    <div className="flex items-center gap-2.5 w-full">
                      <div className="h-1.5 flex-1 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#2060E8] rounded-full transition-all duration-300"
                          style={{ width: `${sharePct > 0 ? Math.max(4, sharePct) : 0}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] font-medium text-[#D4D4D4] tabular-nums shrink-0">
                        {sharePct}%
                      </span>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
