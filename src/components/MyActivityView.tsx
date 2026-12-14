import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clapperboard,
  Compass,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  Music,
  Scissors,
  Sparkles,
  Video,
} from 'lucide-react';
import type {
  ActivityStatus,
  Campaign,
  CampaignLabel,
  CreatorActivity,
  DeliverableSubmission,
  SocialAccount,
  SocialPlatform,
} from '../shared/types';
import { PlatformMark } from './PlatformIcon';
import { CampaignCard } from './CampaignCard';

export type ActivityCampaignFilter = 'All' | 'Active' | 'Paid Out';

interface MyActivityViewProps {
  campaigns: Campaign[];
  activities: CreatorActivity[];
  socialAccounts: SocialAccount[];
  campaignFilter?: ActivityCampaignFilter;
  onChangeCampaignFilter?: (filter: ActivityCampaignFilter) => void;
  onOpenCampaign: (campaign: Campaign) => void;
  onGoToDiscover: () => void;
  onGoToWallet: () => void;
  onOpenBrandPortal: () => void;
}

type ActivityTab = 'campaigns' | 'submissions';
type CampaignFilter = ActivityCampaignFilter;
type SubmissionFilter = 'All' | 'Approved' | 'Pending' | 'Rejected';

type LabelFilter = 'All' | CampaignLabel;

const LABEL_OPTIONS: { value: CampaignLabel; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: 'Music', icon: Music },
  { value: 'Logo', icon: Sparkles },
  { value: 'Clipping', icon: Scissors },
  { value: 'UGC', icon: Video },
];

function getCampaignLabel(campaign: Campaign): CampaignLabel {
  if (campaign.contentLabel) return campaign.contentLabel;
  const hay = `${campaign.brandCategory} ${campaign.title} ${campaign.contentRequirement}`.toLowerCase();
  if (hay.includes('music') || hay.includes('audio')) return 'Music';
  if (hay.includes('logo') || hay.includes('brand') || hay.includes('design')) return 'Logo';
  if (hay.includes('clip') || hay.includes('short')) return 'Clipping';
  return 'UGC';
}

interface SubmissionEntry {
  deliverable: DeliverableSubmission;
  activity: CreatorActivity;
  campaign: Campaign;
  submissionStatus: 'Approved' | 'Pending' | 'Rejected';
  videoUrl: string;
  viewsLabel: string;
  likesLabel: string;
  commentsLabel: string;
  isUnder1K: boolean;
}

function getCampaignBucket(status: ActivityStatus): 'Active' | 'Paid Out' {
  switch (status) {
    case 'Approved':
    case 'Completed':
      return 'Paid Out';
    case 'Active':
    case 'Submitted':
    case 'Under Review':
    case 'Rejected':
    default:
      return 'Active';
  }
}

function getSubmissionStatus(
  deliverableStatus: DeliverableSubmission['status'],
  activityStatus: ActivityStatus
): 'Approved' | 'Pending' | 'Rejected' {
  if (
    deliverableStatus === 'Approved' ||
    activityStatus === 'Approved' ||
    activityStatus === 'Completed'
  ) {
    return 'Approved';
  }
  if (deliverableStatus === 'Rejected' || activityStatus === 'Rejected') {
    return 'Rejected';
  }
  return 'Pending';
}

function resolvePlatformVideoUrl(
  mediaUrl: string | undefined,
  platform: SocialPlatform,
  handle: string
): string {
  const trimmed = (mediaUrl ?? '').trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const cleanHandle = handle.replace(/^@/, '').trim() || 'creator';
  switch (platform) {
    case 'TikTok':
      return `https://www.tiktok.com/@${cleanHandle}`;
    case 'Instagram':
      return `https://www.instagram.com/${cleanHandle}/reels/`;
    case 'YouTube':
      return `https://www.youtube.com/@${cleanHandle}/shorts`;
    case 'Facebook':
      return `https://www.facebook.com/${cleanHandle}/videos`;
  }
}

function formatCompactMetric(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

function computeClipTrackingMetrics(
  id: string,
  status: 'Approved' | 'Pending' | 'Rejected'
): { viewsLabel: string; likesLabel: string; commentsLabel: string; isUnder1K: boolean } {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) % 100000;
  }

  const views =
    status === 'Approved'
      ? 28000 + (hash % 184000)
      : status === 'Pending'
        ? hash % 3 === 0
          ? 420 + (hash % 520)
          : 8500 + (hash % 64000)
        : 310 + (hash % 2400);

  const likes = Math.max(8, Math.round(views * (0.055 + ((hash % 25) / 1000))));
  const comments = Math.max(2, Math.round(likes * (0.025 + ((hash % 20) / 1000))));

  return {
    viewsLabel: formatCompactMetric(views),
    likesLabel: formatCompactMetric(likes),
    commentsLabel: formatCompactMetric(comments),
    isUnder1K: views < 1000,
  };
}

export function MyActivityView({
  campaigns,
  activities,
  socialAccounts,
  campaignFilter: controlledCampaignFilter,
  onChangeCampaignFilter,
  onOpenCampaign,
  onGoToDiscover,
}: MyActivityViewProps) {
  const [activeTab, setActiveTab] = useState<ActivityTab>('campaigns');
  const [localCampaignFilter, setLocalCampaignFilter] = useState<CampaignFilter>('Active');
  const campaignFilter = controlledCampaignFilter ?? localCampaignFilter;
  const setCampaignFilter = onChangeCampaignFilter ?? setLocalCampaignFilter;
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionFilter>('All');
  const [selectedLabelFilter, setSelectedLabelFilter] = useState<LabelFilter>('All');

  const [campaignMenuOpen, setCampaignMenuOpen] = useState(false);

  const campaignMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!campaignMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (campaignMenuRef.current && !campaignMenuRef.current.contains(e.target as Node)) {
        setCampaignMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCampaignMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [campaignMenuOpen]);

  const verifiedPlatforms = useMemo(() => {
    return new Set(socialAccounts.filter((s) => s.connected && s.verified).map((s) => s.platform));
  }, [socialAccounts]);

  const campaignById = useMemo(() => {
    const map = new Map<string, Campaign>();
    campaigns.forEach((c) => map.set(c.id, c));
    return map;
  }, [campaigns]);

  const allSubmissions = useMemo<SubmissionEntry[]>(() => {
    const entries: SubmissionEntry[] = [];
    activities.forEach((activity) => {
      const campaign = campaignById.get(activity.campaignId);
      if (!campaign) return;
      activity.deliverables.forEach((deliverable) => {
        const submissionStatus = getSubmissionStatus(deliverable.status, activity.status);
        const metrics = computeClipTrackingMetrics(deliverable.id, submissionStatus);
        entries.push({
          deliverable,
          activity,
          campaign,
          submissionStatus,
          videoUrl: resolvePlatformVideoUrl(
            deliverable.mediaUrl,
            campaign.platform,
            deliverable.platformHandle
          ),
          ...metrics,
        });
      });
    });
    return entries.sort((a, b) => {
      const timeA = Date.parse(a.deliverable.submittedAt) || 0;
      const timeB = Date.parse(b.deliverable.submittedAt) || 0;
      return timeB - timeA;
    });
  }, [activities, campaignById]);

  const campaignCounts = useMemo(() => {
    const scoped = activities.filter((a) => {
      const camp = campaignById.get(a.campaignId);
      if (!camp) return false;
      if (selectedLabelFilter !== 'All' && getCampaignLabel(camp) !== selectedLabelFilter) {
        return false;
      }
      return true;
    });
    const counts: Record<CampaignFilter, number> = {
      All: scoped.length,
      Active: 0,
      'Paid Out': 0,
    };
    scoped.forEach((a) => {
      const bucket = getCampaignBucket(a.status);
      if (bucket === 'Active' || bucket === 'Paid Out') {
        counts[bucket] += 1;
      }
    });
    return counts;
  }, [activities, campaignById, selectedLabelFilter]);

  const submissionCounts = useMemo(() => {
    const scoped =
      selectedLabelFilter === 'All'
        ? allSubmissions
        : allSubmissions.filter((entry) => getCampaignLabel(entry.campaign) === selectedLabelFilter);
    const counts: Record<SubmissionFilter, number> = {
      All: scoped.length,
      Approved: 0,
      Pending: 0,
      Rejected: 0,
    };
    scoped.forEach((entry) => {
      counts[entry.submissionStatus] += 1;
    });
    return counts;
  }, [allSubmissions, selectedLabelFilter]);

  const filteredActivities = useMemo(() => {
    return activities
      .filter((activity) => {
        const camp = campaignById.get(activity.campaignId);
        if (!camp) return false;
        if (selectedLabelFilter !== 'All' && getCampaignLabel(camp) !== selectedLabelFilter) {
          return false;
        }
        if (campaignFilter !== 'All' && getCampaignBucket(activity.status) !== campaignFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const timeA = Date.parse(a.lastUpdatedAt || a.submittedAt || a.joinedAt) || 0;
        const timeB = Date.parse(b.lastUpdatedAt || b.submittedAt || b.joinedAt) || 0;
        return timeB - timeA;
      });
  }, [activities, campaignById, campaignFilter, selectedLabelFilter]);

  const filteredSubmissions = useMemo(() => {
    return allSubmissions.filter((entry) => {
      if (
        selectedLabelFilter !== 'All' &&
        getCampaignLabel(entry.campaign) !== selectedLabelFilter
      ) {
        return false;
      }
      if (submissionFilter !== 'All' && entry.submissionStatus !== submissionFilter) {
        return false;
      }
      return true;
    });
  }, [allSubmissions, selectedLabelFilter, submissionFilter]);

  const selectedLabelText =
    selectedLabelFilter === 'All' ? 'All Campaigns' : selectedLabelFilter;

  const submissionEmptyCopy: Record<SubmissionFilter, { title: string; subtitle: string }> = {
    All: {
      title: 'No submissions yet',
      subtitle: 'Approved clips count towards your earnings. Submit more to earn more.',
    },
    Approved: {
      title: 'No approved clips yet',
      subtitle: 'Approved clips count towards your earnings. Submit more to earn more.',
    },
    Pending: {
      title: 'No pending submissions',
      subtitle: 'Clips currently waiting on brand review will show up here.',
    },
    Rejected: {
      title: 'No rejected submissions',
      subtitle: 'Any deliverables that need revisions or missed brief rules appear here.',
    },
  };

  return (
    <div className="space-y-4">
      {/* Header + Category Filter Dropdown in Top-Right */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F0F0F0]">
          My Activity
        </h1>

        <div ref={campaignMenuRef} className="relative min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setCampaignMenuOpen((prev) => !prev)}
            aria-expanded={campaignMenuOpen}
            aria-haspopup="listbox"
            aria-label="Filter campaigns by category"
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#080808] border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap max-w-full cursor-pointer ${
              campaignMenuOpen || selectedLabelFilter !== 'All'
                ? 'border-[#2860E8] text-[#F0F0F0]'
                : 'border-[#282828] hover:border-[#2860E8] text-[#F0F0F0]'
            }`}
          >
            <span className="max-w-[160px] sm:max-w-[200px] truncate">
              {selectedLabelText}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#686868] shrink-0 transition-transform ${
                campaignMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {campaignMenuOpen && (
            <div
              role="listbox"
              aria-label="Filter activity by category"
              className="absolute right-0 top-full mt-2 z-30 min-w-[190px] bg-[#080808] border border-[#282828] rounded-2xl p-1.5 shadow-2xl shadow-black/80"
            >
              <button
                type="button"
                role="option"
                aria-selected={selectedLabelFilter === 'All'}
                onClick={() => {
                  setSelectedLabelFilter('All');
                  setCampaignMenuOpen(false);
                }}
                className={`w-full min-h-[38px] flex items-center justify-between gap-3 px-3 py-2 text-xs sm:text-sm rounded-xl transition-colors cursor-pointer ${
                  selectedLabelFilter === 'All'
                    ? 'bg-[#282828] text-[#F0F0F0] font-medium'
                    : 'text-[#F0F0F0]/85 hover:bg-[#101010]'
                }`}
              >
                <span>All Campaigns</span>
                {selectedLabelFilter === 'All' && (
                  <Check className="w-4 h-4 text-[#2860E8] shrink-0" />
                )}
              </button>

              {LABEL_OPTIONS.map((opt) => {
                const selected = selectedLabelFilter === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      setSelectedLabelFilter(opt.value);
                      setCampaignMenuOpen(false);
                    }}
                    className={`w-full min-h-[38px] flex items-center justify-between gap-3 px-3 py-2 text-xs sm:text-sm rounded-xl transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#282828] text-[#F0F0F0] font-medium'
                        : 'text-[#F0F0F0]/85 hover:bg-[#101010]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 text-[#8E8E8E]" />
                      <span>{opt.value}</span>
                    </span>
                    {selected && <Check className="w-4 h-4 text-[#2860E8] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Full-Width 2-Tab Segmented Switcher (Campaigns | Submissions) */}
      <div
        role="tablist"
        aria-label="My activity sections"
        className="w-full bg-[#080808] border border-[#282828] rounded-2xl p-1 grid grid-cols-2 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'campaigns'}
          onClick={() => setActiveTab('campaigns')}
          className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'campaigns'
              ? 'bg-[#2060E8] text-[#F0F0F0] shadow-sm'
              : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
          }`}
        >
          <span>Campaigns</span>
          <span
            className={`font-mono text-[11px] tabular-nums ${
              activeTab === 'campaigns' ? 'text-white/80' : 'text-[#686868]'
            }`}
          >
            {activities.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'submissions'}
          onClick={() => setActiveTab('submissions')}
          className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'submissions'
              ? 'bg-[#2060E8] text-[#F0F0F0] shadow-sm'
              : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
          }`}
        >
          <span>Submissions</span>
          <span
            className={`font-mono text-[11px] tabular-nums ${
              activeTab === 'submissions' ? 'text-white/80' : 'text-[#686868]'
            }`}
          >
            {allSubmissions.length}
          </span>
        </button>
      </div>

      {/* Discover-Style Underline Status Strip (No Sort Button) */}
      <section aria-label="Status filters" className="-mx-4 sm:-mx-6 lg:mx-0">
        {activeTab === 'submissions' ? (
          <div
            role="tablist"
            aria-label="Filter submissions by status"
            className="flex items-center gap-1 border-b border-[#222222] px-4 sm:px-6 lg:px-0 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {(['All', 'Approved', 'Pending', 'Rejected'] as SubmissionFilter[]).map((tab) => {
              const selected = submissionFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSubmissionFilter(tab)}
                  className={`relative min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selected ? 'text-[#F0F0F0]' : 'text-[#8E8E8E] hover:text-[#D4D4D4]'
                  }`}
                >
                  <span>{tab}</span>
                  <span className="font-mono text-[11px] opacity-65 tabular-nums">
                    {submissionCounts[tab]}
                  </span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-[#2860E8]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div
            role="tablist"
            aria-label="Filter campaigns by status"
            className="flex items-center gap-1 border-b border-[#222222] px-4 sm:px-6 lg:px-0 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {(['All', 'Active', 'Paid Out'] as CampaignFilter[]).map((tab) => {
              const selected = campaignFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setCampaignFilter(tab)}
                  className={`relative min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selected ? 'text-[#F0F0F0]' : 'text-[#8E8E8E] hover:text-[#D4D4D4]'
                  }`}
                >
                  <span>{tab}</span>
                  <span className="font-mono text-[11px] opacity-65 tabular-nums">
                    {campaignCounts[tab]}
                  </span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-[#2860E8]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* TAB 1: COMPACT SUBMISSION CARDS */}
      {activeTab === 'submissions' && (
        <div>
          {filteredSubmissions.length === 0 ? (
            <div className="py-14 px-6 text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-[#2060E8]/20 border border-[#2860E8]/40 text-[#4DB2FF] flex items-center justify-center mb-3.5">
                <Clapperboard className="w-5 h-5" />
              </div>
              <p className="font-display text-base font-semibold text-[#F0F0F0]">
                {submissionEmptyCopy[submissionFilter].title}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-[#686868] max-w-xs leading-relaxed">
                {submissionEmptyCopy[submissionFilter].subtitle}
              </p>
              {allSubmissions.length === 0 && (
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
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
              {filteredSubmissions.map(
                ({
                  deliverable,
                  campaign,
                  submissionStatus,
                  videoUrl,
                  viewsLabel,
                  likesLabel,
                  commentsLabel,
                  isUnder1K,
                }) => {
                  const isTracking = submissionStatus !== 'Rejected';
                  const statusBadgeClass =
                    submissionStatus === 'Approved'
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : submissionStatus === 'Rejected'
                        ? 'bg-red-500/15 border-red-500/35 text-red-300'
                        : 'bg-amber-500/15 border-amber-500/35 text-amber-300';

                  return (
                    <article
                      key={deliverable.id}
                      className="group bg-[#0B0B0B] border border-white/12 hover:border-[#2860E8]/60 rounded-2xl overflow-hidden flex flex-col transition-colors"
                    >
                      {/* Top Dotted Tracking Stage (Opens Video Link) */}
                      <a
                        href={videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${deliverable.title} on ${campaign.platform}`}
                        className="relative h-40 sm:h-44 flex flex-col items-center justify-center p-3 overflow-hidden bg-[#0E0E0E] [background-image:radial-gradient(rgba(255,255,255,0.1)_1px,transparent_1px)] [background-size:10px_10px] cursor-pointer"
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/35"
                        />

                        {/* Top-left Tracking + Status Pills */}
                        <div className="absolute top-2.5 left-2.5 right-8 z-10 flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#181818]/90 border border-white/10 text-[10px] sm:text-[11px] font-medium text-[#F0F0F0] whitespace-nowrap">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isTracking ? 'bg-emerald-400' : 'bg-red-400'
                              }`}
                            />
                            <span>{isTracking ? 'Tracking' : 'Not tracking'}</span>
                          </span>

                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] sm:text-[11px] font-semibold whitespace-nowrap ${statusBadgeClass}`}
                          >
                            {submissionStatus}
                          </span>

                          {isTracking && isUnder1K && submissionStatus === 'Pending' && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#181818]/90 border border-white/10 text-[10px] font-medium text-[#D4D4D4] whitespace-nowrap">
                              Under 1K
                            </span>
                          )}
                        </div>

                        <span className="absolute top-2.5 right-2.5 z-10 text-[#686868] group-hover:text-[#F0F0F0] transition-colors">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </span>

                        {/* Centered Platform Mark + Post on Platform */}
                        <div className="relative z-10 mt-4 flex flex-col items-center text-center">
                          <span className="w-11 h-11 rounded-full bg-[#181818] border border-white/12 flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:scale-105">
                            <PlatformMark
                              platform={campaign.platform}
                              className="w-5 h-5 text-[#F0F0F0]"
                            />
                          </span>
                          <span className="mt-2 text-[11px] sm:text-xs font-medium text-[#8E8E8E]">
                            Post on {campaign.platform}
                          </span>
                        </div>
                      </a>

                      {/* Creator Handle + Clip Title (Opens Campaign Brief) */}
                      <button
                        type="button"
                        onClick={() => onOpenCampaign(campaign)}
                        className="w-full px-3 py-2.5 border-t border-white/[0.08] text-left space-y-1 hover:bg-white/[0.02] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-4 h-4 rounded-full bg-[#181818] border border-white/10 flex items-center justify-center shrink-0">
                            <PlatformMark
                              platform={campaign.platform}
                              className="w-2.5 h-2.5 text-[#F0F0F0]"
                            />
                          </span>
                          <span className="text-xs font-semibold text-[#F0F0F0] truncate">
                            {deliverable.platformHandle || campaign.brandName}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9A9A9A] truncate">{deliverable.title}</p>
                      </button>

                      {/* Bottom 3-Column Metrics Grid: Views | Likes | Comments */}
                      <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08]">
                        <div className="px-2.5 py-2.5 min-w-0">
                          <p className="font-mono text-xs sm:text-[13px] font-bold text-[#F0F0F0] tabular-nums truncate">
                            {viewsLabel}
                          </p>
                          <Eye
                            className="w-3.5 h-3.5 text-[#7A7A7A] mt-1"
                            aria-label="Views"
                          />
                        </div>

                        <div className="px-2.5 py-2.5 min-w-0">
                          <p className="font-mono text-xs sm:text-[13px] font-bold text-[#F0F0F0] tabular-nums truncate">
                            {likesLabel}
                          </p>
                          <Heart
                            className="w-3.5 h-3.5 text-[#7A7A7A] mt-1"
                            aria-label="Likes"
                          />
                        </div>

                        <div className="px-2.5 py-2.5 min-w-0">
                          <p className="font-mono text-xs sm:text-[13px] font-bold text-[#F0F0F0] tabular-nums truncate">
                            {commentsLabel}
                          </p>
                          <MessageCircle
                            className="w-3.5 h-3.5 text-[#7A7A7A] mt-1"
                            aria-label="Comments"
                          />
                        </div>
                      </div>
                    </article>
                  );
                }
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMPACT CAMPAIGNS LIST */}
      {activeTab === 'campaigns' && (
        <div>
          {filteredActivities.length === 0 ? (
            <div className="py-14 px-6 text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-[#2060E8]/20 border border-[#2860E8]/40 text-[#4DB2FF] flex items-center justify-center mb-3.5">
                <Clapperboard className="w-5 h-5" />
              </div>
              <p className="font-display text-base font-semibold text-[#F0F0F0]">
                {activities.length === 0
                  ? 'No campaigns joined yet'
                  : `No ${campaignFilter.toLowerCase()} campaigns`}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-[#686868] max-w-xs leading-relaxed">
                {activities.length === 0
                  ? 'Browse Discover to join a brand brief and start submitting content.'
                  : 'Switch status filters or discover new brand campaigns.'}
              </p>
              <button
                type="button"
                onClick={onGoToDiscover}
                className="mt-4 min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-full transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                Browse Campaigns
              </button>
            </div>
          ) : (
            <div className="space-y-5 pt-1">
              {(['Active', 'Paid Out'] as const).map((bucket) => {
                const groupItems = filteredActivities.filter(
                  (activity) => getCampaignBucket(activity.status) === bucket
                );
                if (groupItems.length === 0) return null;

                const isCompletedGroup = bucket === 'Paid Out';
                const sectionHeading = bucket === 'Active' ? 'Active' : 'Completed';

                return (
                  <section key={bucket} className="space-y-2.5">
                    <div className="flex items-baseline gap-2.5">
                      <h2
                        className={`font-display text-base sm:text-lg font-bold tracking-tight whitespace-nowrap ${
                          isCompletedGroup ? 'text-[#8E8E8E]' : 'text-[#F0F0F0]'
                        }`}
                      >
                        {sectionHeading}
                      </h2>
                      <span className="font-mono text-xs font-semibold text-[#686868] tabular-nums">
                        {groupItems.length}
                      </span>
                    </div>

                    <div
                      className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 ${
                        isCompletedGroup ? 'opacity-90' : ''
                      }`}
                    >
                      {groupItems.map((activity) => {
                        const campaign = campaignById.get(activity.campaignId);
                        if (!campaign) return null;

                        return (
                          <CampaignCard
                            key={activity.id}
                            campaign={campaign}
                            variant="whop"
                            activity={activity}
                            isPlatformVerified={verifiedPlatforms.has(campaign.platform)}
                            onViewCampaign={onOpenCampaign}
                          />
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
