import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  Campaign,
  CampaignMediaItem,
  CreatorActivity,
  SocialAccount,
  SocialPlatform,
} from '../shared/types';
import { CampaignImage, PlatformMark, StatusText, formatCurrency, formatDate } from './PlatformIcon';

interface CampaignDetailModalProps {
  campaign: Campaign;
  activity?: CreatorActivity;
  socialAccounts: SocialAccount[];
  onClose: () => void;
  onJoinCampaign: (campaignId: string) => Promise<void>;
  onSubmitDeliverable: (
    activityId: string,
    payload: { title: string; mediaUrl: string; caption: string; format: 'Video' | 'Reel' | 'Short' | 'Post' }
  ) => Promise<void>;
  onQuickVerifySocial: (
    platform: SocialPlatform,
    payload: { handle: string; profileUrl: string; followers: number }
  ) => Promise<void>;
  onOpenBrandPortal: () => void;
  onGoToWallet: () => void;
  onGoToActivity?: () => void;
  isAdmin?: boolean;
}

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString('en-US');
}

function formatLaunchAge(iso: string): string {
  const createdMs = Date.parse(iso);
  if (!Number.isFinite(createdMs)) return 'Active';
  const days = Math.max(0, Math.floor((Date.now() - createdMs) / 86_400_000));
  if (days === 0) return 'Today';
  if (days === 1) return '1d ago';
  if (days < 30) return `${days}d ago`;
  const months = Math.max(1, Math.floor(days / 30));
  return `${months}mo ago`;
}

const PEEK_VISIBLE_HEIGHT = 124;

function RankShieldBadge({ rank, unlocked }: { rank: number; unlocked: boolean }) {
  const palette = unlocked
    ? rank === 1
      ? {
          fill: '#3B2D10',
          stroke: '#FBBF24',
          band: '#523C14',
          text: '#FDE68A',
          star: '#FBBF24',
        }
      : rank === 2
        ? {
            fill: '#1E242E',
            stroke: '#CBD5E1',
            band: '#2D3644',
            text: '#E2E8F0',
            star: '#CBD5E1',
          }
        : {
            fill: '#2E1E16',
            stroke: '#FB923C',
            band: '#432A1D',
            text: '#FED7AA',
            star: '#FB923C',
          }
    : {
        fill: '#242424',
        stroke: '#3A3A3A',
        band: '#1B1B1B',
        text: '#585858',
        star: '#0F0F0F',
      };

  const rotateDeg = rank === 1 ? '-10' : rank === 2 ? '-8' : '0';

  return (
    <svg
      viewBox="0 0 64 72"
      className="w-12 h-14 select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
      style={{ transform: `rotate(${rotateDeg}deg)` }}
      aria-hidden="true"
    >
      <path
        d="M32 4 L56 16 V42 C56 54 44 63 32 68 C20 63 8 54 8 42 V16 Z"
        fill={palette.fill}
        stroke={palette.stroke}
        strokeWidth="1.5"
      />
      <path
        d="M11 45 L53 33 V42 C53 52 42 60 32 65 C22 60 11 52 11 45 Z"
        fill={palette.band}
      />
      <text
        x="32"
        y="37"
        textAnchor="middle"
        fill={palette.text}
        fontSize="24"
        fontWeight="600"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {rank}
      </text>
      <circle cx="29" cy="52" r="2.2" fill={palette.star} />
      <circle cx="38" cy="49" r="2.2" fill={palette.star} />
    </svg>
  );
}

export function CampaignDetailModal({
  campaign,
  activity,
  socialAccounts,
  onClose,
  onJoinCampaign,
  onSubmitDeliverable,
  onQuickVerifySocial,
  onOpenBrandPortal,
  onGoToWallet,
  onGoToActivity,
  isAdmin = false,
}: CampaignDetailModalProps) {
  const socialAccount = socialAccounts.find((s) => s.platform === campaign.platform);
  const isCampaignAccountLinked = Boolean(socialAccount?.connected);

  const [joining, setJoining] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);
  const [showFullBrief, setShowFullBrief] = useState(false);
  const [detailTab, setDetailTab] = useState<'overview' | 'rules' | 'top-clippers'>('overview');
  const [activeRefKit, setActiveRefKit] = useState<string | null>(null);

  // Story media viewer & pull-down sheet state
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [videoError, setVideoError] = useState(false);
  const [sheetMode, setSheetMode] = useState<'open' | 'peek'>('open');
  const [sheetHeight, setSheetHeight] = useState(500);
  const [isDragging, setIsDragging] = useState(false);
  const [dragDeltaY, setDragDeltaY] = useState(0);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [linkModalStep, setLinkModalStep] = useState<'unlinked' | 'choose-platform' | 'connect-form' | null>(null);
  const [selectedLinkPlatform, setSelectedLinkPlatform] = useState<SocialPlatform>(campaign.platform);
  const [verifyHandle, setVerifyHandle] = useState('@mayalin.creates');
  const [verifyFollowers, setVerifyFollowers] = useState('24500');

  const defaultFormat: 'Video' | 'Reel' | 'Short' | 'Post' =
    campaign.platform === 'Instagram'
      ? 'Reel'
      : campaign.platform === 'YouTube'
        ? 'Short'
        : campaign.platform === 'Facebook'
          ? 'Post'
          : 'Video';

  const [delTitle, setDelTitle] = useState('');
  const [delUrl, setDelUrl] = useState('');
  const [delCaption, setDelCaption] = useState('');
  const [delFormat, setDelFormat] = useState<'Video' | 'Reel' | 'Short' | 'Post'>(defaultFormat);

  // Build 1-3 story media slides for this campaign
  const mediaSlides = useMemo<CampaignMediaItem[]>(() => {
    const curated = (campaign.mediaGallery ?? [])
      .filter((item) => item && typeof item.url === 'string' && item.url.trim().length > 0)
      .slice(0, 3);
    if (curated.length > 0) {
      return curated;
    }
    const fallbackUrl = campaign.imageUrl ?? '';
    return [
      {
        id: `${campaign.id}_slide_1`,
        type: 'image',
        url: fallbackUrl,
        caption: `${campaign.brandName} · ${campaign.deliverableFormat}`,
      },
      {
        id: `${campaign.id}_slide_2`,
        type: 'image',
        url: fallbackUrl,
        caption: campaign.contentRequirement,
      },
    ];
  }, [campaign.id, campaign.mediaGallery, campaign.imageUrl, campaign.brandName, campaign.deliverableFormat, campaign.contentRequirement]);

  useEffect(() => {
    setActiveSlideIdx(0);
    setSheetMode('open');
    setVideoError(false);
    setDragDeltaY(0);
    setIsDragging(false);
  }, [campaign.id]);

  useEffect(() => {
    setVideoError(false);
  }, [activeSlideIdx]);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const updateHeight = () => {
      setSheetHeight(el.clientHeight || 500);
    };
    updateHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeSlide = mediaSlides[Math.min(activeSlideIdx, Math.max(0, mediaSlides.length - 1))];
  const peekTranslateY = Math.max(160, sheetHeight - PEEK_VISIBLE_HEIGHT);
  const baseTranslateY = sheetMode === 'peek' ? peekTranslateY : 0;
  const currentTranslateY = Math.max(0, Math.min(peekTranslateY, baseTranslateY + dragDeltaY));

  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore drags starting on explicit header action buttons
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartYRef.current = e.clientY;
    dragPointerIdRef.current = e.pointerId;
    setIsDragging(true);
    setDragDeltaY(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture failures on synthetic events
    }
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    setDragDeltaY(delta);
  };

  const finishSheetDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    if (dragPointerIdRef.current !== null) {
      try {
        e.currentTarget.releasePointerCapture(dragPointerIdRef.current);
      } catch {
        // Ignore release errors
      }
      dragPointerIdRef.current = null;
    }
    setIsDragging(false);
    setDragDeltaY(0);

    if (delta > 42) {
      setSheetMode('peek');
    } else if (delta < -42) {
      setSheetMode('open');
    } else if (Math.abs(delta) < 6) {
      setSheetMode((prev) => (prev === 'open' ? 'peek' : 'open'));
    }
  };

  const submittedCount = activity?.deliverables.length ?? 0;
  const remainingCount = Math.max(0, campaign.deliverablesRequired - submittedCount);
  const canSubmitMore =
    Boolean(activity) && (activity?.status === 'Active' || activity?.status === 'Rejected');
  const slotsLeft = Math.max(0, campaign.totalSlots - campaign.filledSlots);

  const totalBudget = campaign.totalBudget ?? campaign.totalSlots * campaign.rewardAmount;
  const paidOutAmount =
    campaign.paidOutAmount ??
    Math.round(Math.min(totalBudget, Math.floor(campaign.filledSlots * 0.5) * campaign.rewardAmount));
  const remainingBudget = Math.max(0, totalBudget - paidOutAmount);
  const paidOutPct = Math.min(100, Math.round((paidOutAmount / Math.max(1, totalBudget)) * 100));

  const rateText =
    campaign.rateLabel ??
    `${formatCurrency(Math.round(campaign.rewardAmount / Math.max(1, campaign.deliverablesRequired)))} / asset`;
  const minPayout = Math.max(3, Math.round(campaign.rewardAmount * 0.1));

  // Campaign leaderboard & running-total chart data (deterministic per campaign)
  const campaignAnalytics = useMemo(() => {
    const seed = hashSeed(campaign.id + campaign.brandName);
    const baseCreators = [
      ['Maya Lin', 'Devon Brooks', 'Sora Takahashi'],
      ['Kofi Mensah', 'Elena Vance', 'Tariq Ali'],
      ['Nora Chen', 'Liam Ortega', 'Amina Farah'],
    ][seed % 3];

    const topEarners = [
      {
        rank: 1,
        name: baseCreators[0],
        earned: Math.max(campaign.rewardAmount, Math.round(paidOutAmount * 0.34)),
        badgeClass: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
      },
      {
        rank: 2,
        name: baseCreators[1],
        earned: Math.max(Math.round(campaign.rewardAmount * 0.65), Math.round(paidOutAmount * 0.21)),
        badgeClass: 'bg-slate-300/15 text-slate-200 border-slate-300/35',
      },
      {
        rank: 3,
        name: baseCreators[2],
        earned: Math.max(Math.round(campaign.rewardAmount * 0.3), Math.round(paidOutAmount * 0.11)),
        badgeClass: 'bg-orange-400/15 text-orange-300 border-orange-400/35',
      },
    ];

    const approvedClips = Math.max(12, campaign.filledSlots * 4 + (seed % 18));
    const totalViews = approvedClips * (8500 + (seed % 7000));

    const steps = 16;
    const viewsSeries: number[] = [];
    const clipsSeries: number[] = [];
    for (let i = 0; i < steps; i += 1) {
      const progress = i / (steps - 1);
      const curve = Math.pow(progress, 1.45) + (i > 3 && i < steps - 1 ? Math.sin(i * 1.1) * 0.035 : 0);
      const clamped = Math.max(0, Math.min(1, i === steps - 1 ? 1 : curve));
      viewsSeries.push(Math.round(totalViews * clamped));
      clipsSeries.push(Math.round(approvedClips * clamped));
    }

    const dates = ['Oct 29', 'Nov 6', 'Nov 14', 'Nov 22', 'Nov 28'];

    const baseApproved = approvedClips;
    const basePending = (seed % 4) + 1;
    const baseRejected = Math.max(1, Math.round(baseApproved * 0.15));

    const userApproved =
      activity?.deliverables.filter((d) => d.status === 'Approved').length ?? 0;
    const userPending =
      activity?.deliverables.filter(
        (d) => d.status === 'Submitted' || d.status === 'Under Review'
      ).length ?? 0;
    const userRejected =
      activity?.deliverables.filter((d) => d.status === 'Rejected').length ?? 0;

    const approvedCount = baseApproved + userApproved;
    const pendingCount = basePending + userPending;
    const rejectedCount = baseRejected + userRejected;
    const submittedVideosTotal = approvedCount + pendingCount + rejectedCount;

    return {
      topEarners,
      approvedClips,
      totalViews,
      viewsSeries,
      clipsSeries,
      dates,
      moderation: {
        submittedVideosTotal,
        approvedCount,
        pendingCount,
        rejectedCount,
      },
    };
  }, [
    campaign.id,
    campaign.brandName,
    campaign.filledSlots,
    campaign.rewardAmount,
    paidOutAmount,
    activity?.deliverables,
  ]);

  const referenceItems = useMemo(
    () => [
      {
        id: 'all-content',
        label: 'ALL CONTENT',
        summary: `Approved B-roll, raw vertical clips, and brand overlays for ${campaign.brandName}.`,
      },
      {
        id: 'guidelines',
        label: `${campaign.brandName} Guidelines`,
        summary: `Hook pacing, safe text margins, and mandatory ${campaign.platform} framing rules.`,
      },
      {
        id: 'examples',
        label: `${campaign.brandName} Clip Examples`,
        summary: `Top-performing ${campaign.deliverableFormat.toLowerCase()} references from verified creators.`,
      },
    ],
    [campaign.brandName, campaign.platform, campaign.deliverableFormat]
  );

  const handleJoin = async () => {
    setError(null);
    setJoining(true);
    try {
      await onJoinCampaign(campaign.id);
      setSuccessNote('Joined! Added to My Activity (Active). Tap "Submit Content" when your video is ready.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join campaign.');
    } finally {
      setJoining(false);
    }
  };

  const openSubmitFlow = () => {
    setError(null);
    setSheetMode('open');
    if (!isCampaignAccountLinked) {
      setSelectedLinkPlatform(campaign.platform);
      setLinkModalStep('unlinked');
    } else {
      setShowSubmitModal(true);
    }
  };

  const handleLinkPlatformSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setVerifying(true);
    try {
      const clean = verifyHandle.trim().replace(/^@/, '');
      const baseMap: Record<SocialPlatform, string> = {
        TikTok: `https://tiktok.com/@${clean}`,
        Instagram: `https://instagram.com/${clean}`,
        YouTube: `https://youtube.com/@${clean}`,
        Facebook: `https://facebook.com/${clean}`,
      };
      await onQuickVerifySocial(selectedLinkPlatform, {
        handle:
          selectedLinkPlatform === 'YouTube' || selectedLinkPlatform === 'Facebook'
            ? verifyHandle.trim()
            : `@${clean}`,
        profileUrl: baseMap[selectedLinkPlatform],
        followers: Number(verifyFollowers) || 15000,
      });
      if (selectedLinkPlatform === campaign.platform) {
        setLinkModalStep(null);
        setShowSubmitModal(true);
        setSuccessNote(`${selectedLinkPlatform} account linked. You can now submit your clip.`);
      } else {
        setLinkModalStep('choose-platform');
        setSuccessNote(`${selectedLinkPlatform} account linked.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to link account.');
    } finally {
      setVerifying(false);
    }
  };

  const handleDeliverableSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activity) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSubmitDeliverable(activity.id, {
        title: delTitle.trim() || `Deliverable ${submittedCount + 1} · ${campaign.title}`,
        mediaUrl: delUrl.trim(),
        caption: delCaption.trim(),
        format: delFormat,
      });
      setDelTitle('');
      setDelUrl('');
      setDelCaption('');
      setShowSubmitModal(false);
      setSuccessNote('Clip submitted and sent into the review pipeline.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillSampleLink = () => {
    const slug = campaign.brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const urlMap: Record<SocialPlatform, string> = {
      TikTok: `https://tiktok.com/@mayalin.creates/video/${slug}-cut-${submittedCount + 1}`,
      Instagram: `https://instagram.com/reel/${slug}-reel-${submittedCount + 1}`,
      YouTube: `https://youtube.com/watch?v=${slug}-${submittedCount + 1}`,
      Facebook: `https://facebook.com/mayalin.creates/videos/${slug}-${submittedCount + 1}`,
    };
    setDelTitle(`Deliverable ${submittedCount + 1} · ${campaign.brandName} Cut`);
    setDelUrl(urlMap[campaign.platform]);
    setDelCaption(
      `Published ${campaign.platform} deliverable following all brief framing and callout guidelines for ${campaign.brandName}.`
    );
  };

  // Chart geometry
  const activeSeries = campaignAnalytics.viewsSeries;
  const chartW = 540;
  const chartH = 170;
  const padX = 10;
  const padT = 16;
  const padB = 12;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padT - padB;
  const maxVal = Math.max(1, ...activeSeries);

  const chartPoints = activeSeries.map((val, idx) => ({
    x: padX + (idx / Math.max(1, activeSeries.length - 1)) * innerW,
    y: padT + innerH - (val / maxVal) * innerH,
  }));

  const linePath = chartPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';
  const lastPoint = chartPoints[chartPoints.length - 1];

  const handleNextSlide = () => {
    setActiveSlideIdx((prev) => (prev + 1) % mediaSlides.length);
  };

  const handlePrevSlide = () => {
    setActiveSlideIdx((prev) => (prev - 1 + mediaSlides.length) % mediaSlides.length);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-[#050505] border border-[#282828] rounded-t-3xl sm:rounded-3xl w-full max-w-2xl h-[94dvh] sm:h-[88vh] max-h-[860px] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* 1. Interactive 1-3 Media Story Stage (Fills entire area above bottom CTA bar) */}
        <div className="relative flex-1 min-h-0 overflow-hidden bg-[#050505] select-none">
          {/* Active Slide Visual */}
          {activeSlide.type === 'video' && !videoError ? (
            <video
              key={activeSlide.id}
              src={activeSlide.url}
              poster={activeSlide.posterUrl || campaign.imageUrl}
              autoPlay
              loop
              muted={isMuted}
              playsInline
              onError={() => setVideoError(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <CampaignImage
              src={activeSlide.url}
              alt={activeSlide.caption || campaign.title}
              brandName={campaign.brandName}
              platform={campaign.platform}
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}

          {/* Measured Dark Gradient Scrim for Legibility */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/10 to-black/85 pointer-events-none"
          />

          {/* Tap Left / Center / Right Stage Zones */}
          <div className="absolute inset-0 z-10 flex">
            {mediaSlides.length > 1 && (
              <button
                type="button"
                onClick={handlePrevSlide}
                aria-label="Previous campaign media"
                className="w-1/4 h-full cursor-pointer focus:outline-none"
              />
            )}
            <button
              type="button"
              onClick={() => setSheetMode((prev) => (prev === 'open' ? 'peek' : 'open'))}
              aria-label={sheetMode === 'open' ? 'Pull sheet down to view full media' : 'Expand campaign details'}
              className="flex-1 h-full cursor-pointer focus:outline-none"
            />
            {mediaSlides.length > 1 && (
              <button
                type="button"
                onClick={handleNextSlide}
                aria-label="Next campaign media"
                className="w-1/4 h-full cursor-pointer focus:outline-none"
              />
            )}
          </div>

          {/* Top Floating Story Header: Back | Trophy / Mute / Close + Segmented Bars */}
          <div className="relative z-20 px-4 pt-3.5 space-y-2.5 pointer-events-none">
            <div className="flex items-center justify-between gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to campaigns"
                className="w-10 h-10 rounded-full bg-[#080808]/75 backdrop-blur-md border border-white/15 hover:border-[#2860E8] flex items-center justify-center text-[#F0F0F0] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              {activeSlide.type === 'video' && !videoError && (
                <button
                  type="button"
                  onClick={() => setIsMuted((prev) => !prev)}
                  aria-label={isMuted ? 'Unmute preview video' : 'Mute preview video'}
                  className="w-10 h-10 rounded-full bg-[#080808]/75 backdrop-blur-md border border-white/15 hover:border-[#2860E8] flex items-center justify-center text-[#F0F0F0] transition-colors cursor-pointer"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}
            </div>

            {/* 1-3 Segmented Story Progress Bars */}
            {mediaSlides.length > 1 && (
              <div
                className="grid gap-1.5 pointer-events-auto"
                style={{ gridTemplateColumns: `repeat(${mediaSlides.length}, minmax(0, 1fr))` }}
                role="tablist"
                aria-label="Campaign media slides"
              >
                {mediaSlides.map((slide, idx) => {
                  const isCurrent = idx === activeSlideIdx;
                  const isSeen = idx < activeSlideIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`View slide ${idx + 1} of ${mediaSlides.length}`}
                      onClick={() => setActiveSlideIdx(idx)}
                      className="py-2 -my-1.5 cursor-pointer focus:outline-none"
                    >
                      <span
                        className={`block h-1 w-full rounded-full transition-colors ${
                          isCurrent
                            ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.55)]'
                            : isSeen
                              ? 'bg-white/80'
                              : 'bg-white/30 hover:bg-white/50'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Visible Left/Right Slide Steppers & Caption Strip when Sheet is Pulled Down */}
          {sheetMode === 'peek' && (
            <>
              {mediaSlides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label="Previous slide"
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#080808]/70 backdrop-blur-md border border-white/15 hover:border-[#2860E8] flex items-center justify-center text-[#F0F0F0] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label="Next slide"
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#080808]/70 backdrop-blur-md border border-white/15 hover:border-[#2860E8] flex items-center justify-center text-[#F0F0F0] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              <div
                className="absolute inset-x-4 z-20 flex items-center justify-between gap-2 pointer-events-none"
                style={{ bottom: `${PEEK_VISIBLE_HEIGHT + 14}px` }}
              >
                <div className="min-w-0 px-3 py-1.5 rounded-full bg-[#080808]/80 backdrop-blur-md border border-white/15 text-xs text-[#F0F0F0] flex items-center gap-2">
                  <span className="font-mono font-semibold text-[#6094FF] tabular-nums shrink-0">
                    {activeSlideIdx + 1}/{mediaSlides.length}
                  </span>
                  {activeSlide.caption && (
                    <span className="truncate text-[#D4D4D4]">{activeSlide.caption}</span>
                  )}
                </div>

                <span
                  aria-label={`${campaign.filledSlots} clippers`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#080808]/80 backdrop-blur-md border border-white/15 font-mono text-xs font-semibold text-[#F0F0F0] tabular-nums shrink-0"
                >
                  <Users className="w-3.5 h-3.5 text-[#D4D4D4]" />
                  <span>{campaign.filledSlots}</span>
                </span>
              </div>
            </>
          )}

          {/* 2. Draggable Pull-Down Bottom Sheet */}
          <div
            ref={sheetRef}
            style={{
              transform: `translate3d(0, ${currentTranslateY}px, 0)`,
              transition: isDragging ? 'none' : 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="absolute inset-x-0 top-[20%] sm:top-[22%] bottom-0 z-20 bg-[#080808] border-t border-white/15 rounded-t-3xl shadow-[0_-16px_48px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
          >
            {/* Dedicated Drag Handle + Compact Campaign Identity Header (Pull down/up zone) */}
            <div
              onPointerDown={handleSheetPointerDown}
              onPointerMove={handleSheetPointerMove}
              onPointerUp={finishSheetDrag}
              onPointerCancel={finishSheetDrag}
              className="touch-none select-none px-5 sm:px-7 pt-2.5 pb-3 border-b border-[#181818] shrink-0 cursor-grab active:cursor-grabbing"
            >
              {/* Centered Drag Pill + Collapse/Expand Button */}
              <div className="relative flex items-center justify-center pb-2.5">
                <div className="w-11 h-1.5 rounded-full bg-white/30" />
                <button
                  type="button"
                  onClick={() => setSheetMode((prev) => (prev === 'open' ? 'peek' : 'open'))}
                  aria-label={sheetMode === 'open' ? 'Pull sheet down' : 'Expand campaign details'}
                  className="absolute right-0 -top-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#121212] border border-[#282828] hover:border-[#2860E8] text-[11px] font-medium text-[#A0A0A0] hover:text-[#F0F0F0] transition-colors cursor-pointer"
                >
                  <span>{sheetMode === 'open' ? 'Media' : 'Details'}</span>
                  {sheetMode === 'open' ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* Compact Thumbnail + Brand/Age + Title + Platform + Eye Joined Row */}
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#101010] border border-[#282828] shrink-0">
                  <CampaignImage
                    src={campaign.imageUrl}
                    alt={campaign.brandName}
                    brandName={campaign.brandName}
                    platform={campaign.platform}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs text-[#8E8E8E] min-w-0">
                    <span className="font-semibold text-[#2860E8] truncate">{campaign.brandName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{campaign.contentLabel || campaign.brandCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0 tabular-nums">{formatLaunchAge(campaign.createdAt)}</span>
                  </div>

                  <h2
                    id="campaign-modal-title"
                    className="mt-0.5 font-display text-base sm:text-xl font-bold text-[#F0F0F0] leading-snug truncate"
                  >
                    {campaign.title}
                  </h2>

                  <div className="mt-1 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#121212] border border-[#282828] text-[11px] font-medium text-[#D4D4D4]">
                      <PlatformMark platform={campaign.platform} className="w-3 h-3" />
                      <span>{campaign.platform}</span>
                    </span>

                    <span
                      aria-label={`${campaign.filledSlots} clippers`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#121212] border border-[#282828] font-mono text-[11px] font-semibold text-[#F0F0F0] tabular-nums"
                    >
                      <Users className="w-3.5 h-3.5 text-[#D4D4D4]" />
                      <span>{campaign.filledSlots}</span>
                    </span>

                    {activity ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Joined</span>
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] font-semibold text-[#6094FF] tabular-nums">
                        {slotsLeft} spots left
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Scrollable Detail Sheet Body */}
            <div
              className={`flex-1 overflow-y-auto overscroll-contain px-5 sm:px-7 pt-5 pb-8 space-y-6 transition-opacity duration-200 ${
                sheetMode === 'peek' ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              {/* Alerts */}
              {error && (
                <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/70 text-xs sm:text-sm text-red-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              {successNote && (
                <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-800/70 text-xs sm:text-sm text-emerald-200 flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                    <span>{successNote}</span>
                  </div>
                  {onGoToActivity && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoToActivity();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-semibold text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>My Activity</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Rate + Budget Progress + Brief Summary */}
              <div className="space-y-4">
                {/* RATE */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
                      Rate
                    </span>
                    {activity && <StatusText status={activity.status} />}
                  </div>
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="font-mono text-3xl font-bold text-[#F0F0F0] tabular-nums tracking-tight">
                      {formatCurrency(campaign.rewardAmount)}
                    </span>
                    <span className="text-sm text-[#8E8E8E] tabular-nums">
                      {rateText}
                    </span>
                  </div>
                </div>

                {/* BUDGET */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
                      Budget
                    </span>
                    <span className="font-mono text-[#A0A0A0] tabular-nums">
                      <span className="font-semibold text-[#F0F0F0]">{formatCurrency(remainingBudget)}</span>{' '}
                      left of {formatCurrency(totalBudget)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#1C1C1C] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2060E8] rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(6, paidOutPct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#686868] tabular-nums">
                    <span>{formatCurrency(paidOutAmount)} paid out</span>
                    <span>{slotsLeft} spots left</span>
                  </div>
                </div>

                {/* Brief Summary */}
                <div className="pt-1 text-sm text-[#B8B8B8] leading-relaxed space-y-1.5">
                  <p>{campaign.contentRequirement}</p>
                  <p className={showFullBrief ? 'text-[#8E8E8E]' : 'text-[#8E8E8E] line-clamp-2'}>
                    {campaign.fullBrief}
                  </p>
                  {campaign.fullBrief.length > 90 && (
                    <button
                      type="button"
                      onClick={() => setShowFullBrief((v) => !v)}
                      className="text-xs font-medium text-[#2860E8] hover:text-[#6094FF] cursor-pointer"
                    >
                      {showFullBrief ? 'Show less' : 'Read full brief'}
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Hairline-Divided Requirements Section */}
              <section className="pt-2 border-t border-[#1C1C1C] space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-full bg-[#141414] border border-[#282828] flex items-center justify-center text-[#F0F0F0] shrink-0">
                    <FileText className="w-4 h-4" />
                  </span>
                  <h3 className="font-display text-base font-semibold text-[#F0F0F0]">
                    Requirements
                  </h3>
                </div>

                <dl className="divide-y divide-[#181818] text-xs sm:text-sm">
                  <div className="py-2.5 grid grid-cols-[112px_1fr] sm:grid-cols-[140px_1fr] gap-3 items-baseline">
                    <dt className="text-[#686868]">Platform</dt>
                    <dd className="text-[#F0F0F0] font-medium flex items-center gap-1.5 flex-wrap">
                      <PlatformMark platform={campaign.platform} className="w-3.5 h-3.5 shrink-0" />
                      <span>{campaign.platform}</span>
                      <span className="text-[#8E8E8E] font-normal">
                        · {campaign.verificationRequired ? `${formatCompact(campaign.minFollowers)}+ followers` : 'Open to all'}
                      </span>
                    </dd>
                  </div>

                  <div className="py-2.5 grid grid-cols-[112px_1fr] sm:grid-cols-[140px_1fr] gap-3 items-baseline">
                    <dt className="text-[#686868]">Deliverables</dt>
                    <dd className="text-[#F0F0F0] font-medium">
                      {campaign.deliverablesRequired} {campaign.deliverablesRequired === 1 ? 'clip' : 'clips'}{' '}
                      <span className="text-[#8E8E8E] font-normal">· {campaign.deliverableFormat}</span>
                    </dd>
                  </div>

                  <div className="py-2.5 grid grid-cols-[112px_1fr] sm:grid-cols-[140px_1fr] gap-3 items-baseline">
                    <dt className="text-[#686868]">Approval</dt>
                    <dd className="text-[#F0F0F0] font-medium">
                      {campaign.verificationRequired ? 'Brand review' : 'Standard review'}{' '}
                      <span className="text-[#8E8E8E] font-normal tabular-nums">
                        · min payout {formatCurrency(minPayout)}
                      </span>
                    </dd>
                  </div>

                  <div className="py-2.5 grid grid-cols-[112px_1fr] sm:grid-cols-[140px_1fr] gap-3 items-baseline">
                    <dt className="text-[#686868]">Deadline</dt>
                    <dd className="font-mono text-[#F0F0F0] font-medium tabular-nums">
                      {formatDate(campaign.deadline)}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 3-Tab Switcher: Overview | Rules | Top clippers */}
              <div
                role="tablist"
                aria-label="Campaign detail sections"
                className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#101010] border border-[#282828]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'overview'}
                  onClick={() => setDetailTab('overview')}
                  className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    detailTab === 'overview'
                      ? 'bg-[#2060E8] text-[#F0F0F0]'
                      : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>Overview</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'rules'}
                  onClick={() => setDetailTab('rules')}
                  className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    detailTab === 'rules'
                      ? 'bg-[#2060E8] text-[#F0F0F0]'
                      : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Rules</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'top-clippers'}
                  onClick={() => setDetailTab('top-clippers')}
                  className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    detailTab === 'top-clippers'
                      ? 'bg-[#2060E8] text-[#F0F0F0]'
                      : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5 shrink-0" />
                  <span>Top clippers</span>
                </button>
              </div>

              {detailTab === 'overview' && (
                <div className="space-y-6">

                  {/* Joined Submission / Review Section */}
                  {activity && (
                    <div className="space-y-4">
                      {activity.brandFeedback && (
                        <div
                          className={`p-4 rounded-2xl border text-sm ${
                            activity.status === 'Rejected'
                              ? 'bg-red-950/40 border-red-800/60 text-red-200'
                              : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
                          }`}
                        >
                          <p className="font-semibold">Brand Review Feedback</p>
                          <p className="mt-1 text-xs sm:text-sm">{activity.brandFeedback}</p>
                        </div>
                      )}

                      {activity.deliverables.length > 0 && (
                        <div>
                          <h3 className="font-display text-sm font-semibold text-[#F0F0F0]">
                            Submitted Clips ({activity.deliverables.length} / {campaign.deliverablesRequired})
                          </h3>
                          <div className="mt-2.5 divide-y divide-[#282828] border border-[#282828] rounded-2xl bg-[#101010]">
                            {activity.deliverables.map((del) => (
                              <div
                                key={del.id}
                                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 text-xs text-[#686868]">
                                    <span className="font-medium text-[#F0F0F0]">{del.format}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{del.platformHandle}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">{formatDate(del.submittedAt)}</span>
                                  </div>
                                  <p className="mt-1 text-sm font-medium text-[#F0F0F0] truncate">{del.title}</p>
                                  <p className="mt-0.5 text-xs text-[#686868] line-clamp-1">{del.caption}</p>
                                </div>
                                <a
                                  href={del.mediaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[40px] inline-flex items-center gap-1 text-xs font-medium text-[#2860E8] hover:text-[#6094FF] shrink-0"
                                >
                                  View Link
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {!canSubmitMore && (
                        <div className="bg-[#101010] border border-[#282828] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-start gap-3">
                            {activity.status === 'Approved' || activity.status === 'Completed' ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <p className="font-display text-sm font-semibold text-[#F0F0F0]">
                                {activity.status === 'Submitted' && 'Submission queued for Brand Intake'}
                                {activity.status === 'Under Review' && 'Submission is currently Under Review by the Brand'}
                                {activity.status === 'Approved' && `Approved — ${formatCurrency(campaign.rewardAmount)} credited to Wallet`}
                                {activity.status === 'Completed' && `Campaign Completed — ${formatCurrency(campaign.rewardAmount)} settled`}
                              </p>
                              <p className="mt-0.5 text-xs text-[#686868]">
                                {activity.status === 'Submitted' || activity.status === 'Under Review'
                                  ? 'Real-time notifications will alert you when the brand approves or requests revisions.'
                                  : 'Your reward has been added to your Available Balance for withdrawal.'}
                              </p>
                            </div>
                          </div>

                          {activity.status === 'Submitted' || activity.status === 'Under Review' ? (
                            isAdmin ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenBrandPortal();
                                }}
                                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-[#F0F0F0] bg-[#282828] border border-[#282828] hover:border-[#2860E8] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Review in Admin Desk
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <span className="min-h-[40px] inline-flex items-center justify-center px-3.5 py-2 text-xs font-medium text-amber-300 bg-amber-950/30 border border-amber-800/40 rounded-xl whitespace-nowrap shrink-0">
                                Awaiting Admin Review
                              </span>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onGoToWallet();
                              }}
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Open Wallet
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Combined Campaign Performance Chart & Admin Moderation Overview */}
                  <section className="bg-[#101010] border border-[#282828] rounded-2xl p-4 sm:p-5 space-y-5">
                    <div className="space-y-3">
                      <div>
                        <p className="flex items-baseline gap-2">
                          <span className="font-mono text-2xl font-bold text-[#F0F0F0] tabular-nums">
                            {formatCompact(campaignAnalytics.totalViews)}
                          </span>
                          <span className="text-sm font-medium text-[#686868]">views</span>
                        </p>
                        <p className="mt-0.5 text-xs text-[#686868]">
                          Views across every approved clip, running total by day.
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#686868] mb-1">
                          {campaignAnalytics.dates.map((d) => (
                            <span key={d}>{d}</span>
                          ))}
                        </div>

                        <svg
                          viewBox={`0 0 ${chartW} ${chartH}`}
                          className="w-full h-36 overflow-visible select-none"
                          role="img"
                          aria-label="Campaign running total performance chart"
                        >
                          <defs>
                            <linearGradient id="campaignDetailGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#2060E8" stopOpacity="0.32" />
                              <stop offset="100%" stopColor="#2060E8" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>

                          {Array.from({ length: 28 }).map((_, idx) => {
                            const x = padX + (idx / 27) * innerW;
                            return (
                              <line
                                key={idx}
                                x1={x}
                                x2={x}
                                y1={padT}
                                y2={padT + innerH}
                                stroke="#282828"
                                strokeWidth="1"
                                strokeOpacity="0.45"
                              />
                            );
                          })}

                          {areaPath && <path d={areaPath} fill="url(#campaignDetailGradient)" />}
                          {linePath && (
                            <path
                              d={linePath}
                              fill="none"
                              stroke="#2060E8"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                          {lastPoint && (
                            <circle
                              cx={lastPoint.x}
                              cy={lastPoint.y}
                              r="5"
                              fill="#2860E8"
                              stroke="#F0F0F0"
                              strokeWidth="1.5"
                            />
                          )}
                        </svg>
                      </div>
                    </div>

                    {/* Admin Review Moderation Breakdown */}
                    <div className="border-t border-[#282828] pt-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-display text-sm sm:text-base font-semibold text-[#F0F0F0]">
                          Campaign Overview
                        </h3>
                        <span className="text-xs text-[#686868]">Admin review status</span>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-xs text-[#8E8E8E]">Submitted Videos</p>
                          <p className="mt-0.5 font-mono text-2xl sm:text-3xl font-bold text-[#F0F0F0] tabular-nums">
                            {campaignAnalytics.moderation.submittedVideosTotal}
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-center min-w-[76px]">
                            <p className="text-[11px] font-medium text-emerald-300">Approved</p>
                            <p className="mt-0.5 font-mono text-base sm:text-lg font-bold text-emerald-400 tabular-nums">
                              {campaignAnalytics.moderation.approvedCount}
                            </p>
                          </div>

                          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-center min-w-[76px]">
                            <p className="text-[11px] font-medium text-amber-300">Pending</p>
                            <p className="mt-0.5 font-mono text-base sm:text-lg font-bold text-amber-400 tabular-nums">
                              {campaignAnalytics.moderation.pendingCount}
                            </p>
                          </div>

                          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-center min-w-[76px]">
                            <p className="text-[11px] font-medium text-red-300">Rejected</p>
                            <p className="mt-0.5 font-mono text-base sm:text-lg font-bold text-red-400 tabular-nums">
                              {campaignAnalytics.moderation.rejectedCount}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {detailTab === 'rules' && (
                <div className="space-y-5">
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-[#F0F0F0]">
                        Campaign rules &amp; deliverables
                      </h3>
                      <span className="text-xs text-[#686868]">{campaign.deliverableFormat}</span>
                    </div>

                    <ul className="space-y-2.5">
                      {campaign.rules.map((rule, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-[#D4D4D4] leading-relaxed">
                          <span className="w-5 h-5 rounded-full bg-[#2060E8]/15 text-[#2860E8] flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="w-3 h-3" />
                          </span>
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="bg-[#101010] border border-[#282828] rounded-2xl p-4 sm:p-5 space-y-2.5 text-xs sm:text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#8E8E8E]">Required platform</span>
                      <span className="font-medium text-[#F0F0F0]">
                        {campaign.verificationRequired
                          ? `Linked ${campaign.platform} (${campaign.minFollowers.toLocaleString()}+ followers)`
                          : `Any ${campaign.platform} creator`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#8E8E8E]">Deliverable format</span>
                      <span className="font-medium text-[#F0F0F0]">{campaign.deliverableFormat}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#8E8E8E]">Submission deadline</span>
                      <span className="font-mono font-medium text-[#F0F0F0] tabular-nums">
                        {formatDate(campaign.deadline)}
                      </span>
                    </div>
                  </section>

                  {/* Reference Materials */}
                  <section className="bg-[#101010] border border-[#282828] rounded-2xl overflow-hidden">
                    <div className="px-4 sm:px-5 py-3.5 border-b border-[#282828] flex items-center gap-2 text-xs font-medium text-[#8E8E8E]">
                      <FolderOpen className="w-4 h-4 text-[#2860E8]" />
                      <span>Reference materials</span>
                    </div>

                    <div className="divide-y divide-[#282828]">
                      {referenceItems.map((item) => {
                        const open = activeRefKit === item.id;
                        return (
                          <div key={item.id}>
                            <button
                              type="button"
                              onClick={() => setActiveRefKit((prev) => (prev === item.id ? null : item.id))}
                              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#161616] transition-colors cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-3 min-w-0">
                                <span className="w-7 h-7 rounded-lg bg-[#2060E8]/15 border border-[#2060E8]/30 flex items-center justify-center shrink-0">
                                  <FileText className="w-3.5 h-3.5 text-[#2860E8]" />
                                </span>
                                <span className="text-sm font-medium text-[#F0F0F0] truncate">
                                  {item.label}
                                </span>
                              </span>
                              <ExternalLink className="w-4 h-4 text-[#686868] shrink-0" />
                            </button>
                            {open && (
                              <div className="px-4 sm:px-5 pb-3.5 text-xs text-[#8E8E8E] leading-relaxed">
                                {item.summary}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}

              {detailTab === 'top-clippers' && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold text-[#F0F0F0]">
                      Top clippers
                    </h3>
                    <p className="text-xs sm:text-sm text-[#8E8E8E]">
                      {activity
                        ? `${campaign.filledSlots} creators are earning here.`
                        : `${campaign.filledSlots} creators are earning here. Join to see who.`}
                    </p>
                  </div>

                  <div className="bg-[#101010] border border-[#282828] rounded-2xl grid grid-cols-3 divide-x divide-[#282828] overflow-hidden">
                    {campaignAnalytics.topEarners.map((creator) => (
                      <div
                        key={creator.rank}
                        className="py-5 px-3 sm:px-4 flex flex-col items-center text-center gap-2.5"
                      >
                        <RankShieldBadge rank={creator.rank} unlocked={Boolean(activity)} />
                        {activity ? (
                          <>
                            <p className="text-xs font-medium text-[#F0F0F0] truncate max-w-full">
                              {creator.name}
                            </p>
                            <span className="font-mono text-[11px] font-semibold text-emerald-400 tabular-nums">
                              {formatCurrency(creator.earned)}
                            </span>
                          </>
                        ) : (
                          <>
                            <p className="text-xs font-medium text-[#8E8E8E]">Hidden</p>
                            <Lock className="w-3.5 h-3.5 text-[#E5E5E5]" aria-hidden="true" />
                          </>
                        )}
                      </div>
                    ))}
                  </div>

                  {activity && (
                    <div className="bg-[#101010] border border-[#282828] rounded-2xl divide-y divide-[#282828]">
                      {campaignAnalytics.topEarners.map((creator) => (
                        <div
                          key={`row-${creator.rank}`}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 text-xs font-mono font-semibold text-[#686868] tabular-nums">
                              #{creator.rank}
                            </span>
                            <span className="text-sm font-medium text-[#F0F0F0] truncate">
                              {creator.name}
                            </span>
                          </div>
                          <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums shrink-0">
                            {formatCurrency(creator.earned)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3. Fixed Bottom CTA Dock: [ Join Campaign -> / Submit Content ] */}
        <div className="relative z-30 h-[76px] bg-[#080808]/95 backdrop-blur-md border-t border-[#282828] px-4 sm:px-6 flex items-center gap-3 shrink-0">
          {!activity ? (
            <button
              type="button"
              onClick={handleJoin}
              disabled={joining}
              className="flex-1 min-h-[48px] px-5 py-3 text-sm font-semibold text-[#080808] bg-[#F0F0F0] hover:bg-white rounded-full transition-colors flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>
                {joining ? 'Joining...' : `Join Campaign — ${formatCurrency(campaign.rewardAmount)}`}
              </span>
              {!joining && <ArrowRight className="w-4 h-4" />}
            </button>
          ) : canSubmitMore ? (
            <button
              type="button"
              onClick={openSubmitFlow}
              className="flex-1 min-h-[48px] px-5 py-3 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-full transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                Submit Content{remainingCount > 1 ? ` (${remainingCount} left)` : ''}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : activity.status === 'Approved' || activity.status === 'Completed' ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToWallet();
              }}
              className="flex-1 min-h-[48px] px-5 py-3 text-sm font-semibold text-[#F0F0F0] bg-emerald-600 hover:bg-emerald-500 rounded-full transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <span>Open Wallet — {formatCurrency(campaign.rewardAmount)}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : isAdmin ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBrandPortal();
              }}
              className="flex-1 min-h-[48px] px-5 py-3 text-sm font-semibold text-[#F0F0F0] bg-[#161616] border border-[#282828] hover:border-[#2860E8] rounded-full transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <span>{activity.status} — Open Admin Desk</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex-1 min-h-[48px] px-5 py-3 text-sm font-semibold text-amber-300 bg-[#161616] border border-[#282828] rounded-full flex items-center justify-center gap-2 whitespace-nowrap">
              <Clock className="w-4 h-4" />
              <span>{activity.status} — Awaiting Approval</span>
            </div>
          )}
        </div>
      </div>

      {/* Account Not Linked / Choose a Platform / Connect Account Flow */}
      {linkModalStep && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            linkModalStep === 'unlinked'
              ? 'Your account is not linked'
              : linkModalStep === 'choose-platform'
                ? 'Choose a platform'
                : `Link ${selectedLinkPlatform}`
          }
          onClick={(e) => {
            e.stopPropagation();
            setLinkModalStep(null);
          }}
        >
          {linkModalStep === 'unlinked' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-3xl w-full max-w-md p-6 pb-7 space-y-5 shadow-2xl"
            >
              <div className="sm:hidden flex justify-center -mt-2">
                <div className="w-10 h-1 rounded-full bg-[#282828]" />
              </div>

              <div className="flex flex-col items-center text-center pt-2 space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-[#2060E8]/12 border border-[#2060E8]/30 flex items-center justify-center text-[#2060E8]">
                  <Link2 className="w-7 h-7" />
                </div>

                <h3 className="font-display text-xl font-bold text-[#F0F0F0]">
                  Your account is not linked
                </h3>

                <p className="text-sm text-[#686868] max-w-xs leading-relaxed">
                  Link your accounts to submit videos to campaigns.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setLinkModalStep('choose-platform');
                  }}
                  className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-full transition-colors cursor-pointer"
                >
                  Link account
                </button>
                <button
                  type="button"
                  onClick={() => setLinkModalStep(null)}
                  className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-[#F0F0F0] bg-[#101010] hover:bg-[#282828]/80 border border-[#282828] rounded-full transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {linkModalStep === 'choose-platform' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-3xl w-full max-w-md p-5 sm:p-6 space-y-4 shadow-2xl"
            >
              <div className="relative flex items-center justify-center py-1">
                <h3 className="font-display text-base sm:text-lg font-semibold text-[#F0F0F0]">
                  Choose a platform
                </h3>
                <button
                  type="button"
                  onClick={() => setLinkModalStep(null)}
                  aria-label="Close choose a platform"
                  className="absolute right-0 w-8 h-8 rounded-full bg-[#101010] border border-[#282828] hover:border-[#2860E8] flex items-center justify-center text-[#686868] hover:text-[#F0F0F0] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                {(['TikTok', 'Instagram', 'YouTube', 'Facebook'] as SocialPlatform[]).map((plat) => {
                  const existing = socialAccounts.find((s) => s.platform === plat);
                  const isConnected = Boolean(existing?.connected);
                  const isRequiredForCampaign = plat === campaign.platform;
                  return (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSelectedLinkPlatform(plat);
                        setVerifyHandle(existing?.handle || '@mayalin.creates');
                        setVerifyFollowers(String(existing?.followers || 24500));
                        setLinkModalStep('connect-form');
                      }}
                      className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#101010] border border-[#282828] hover:border-[#2860E8] transition-colors text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-3.5 min-w-0">
                        <span className="w-10 h-10 rounded-full bg-[#080808] border border-[#282828] flex items-center justify-center text-[#F0F0F0] shrink-0">
                          <PlatformMark platform={plat} className="w-4 h-4" />
                        </span>
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-[#F0F0F0]">{plat}</span>
                          {isConnected ? (
                            <span className="text-[11px] font-medium text-emerald-400">
                              Connected
                            </span>
                          ) : isRequiredForCampaign ? (
                            <span className="text-[11px] font-medium text-[#2860E8]">
                              Required
                            </span>
                          ) : null}
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#686868] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {linkModalStep === 'connect-form' && (
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleLinkPlatformSubmit}
              className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-3xl w-full max-w-md p-5 sm:p-6 space-y-4 shadow-2xl"
            >
              <div className="relative flex items-center justify-center py-1">
                <button
                  type="button"
                  onClick={() => setLinkModalStep('choose-platform')}
                  aria-label="Back to choose a platform"
                  className="absolute left-0 w-8 h-8 rounded-full bg-[#101010] border border-[#282828] hover:border-[#2860E8] flex items-center justify-center text-[#686868] hover:text-[#F0F0F0] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="inline-flex items-center gap-2">
                  <PlatformMark platform={selectedLinkPlatform} className="w-4 h-4 text-[#F0F0F0]" />
                  <h3 className="font-display text-base sm:text-lg font-semibold text-[#F0F0F0]">
                    Link {selectedLinkPlatform}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkModalStep(null)}
                  aria-label="Close link account"
                  className="absolute right-0 w-8 h-8 rounded-full bg-[#101010] border border-[#282828] hover:border-[#2860E8] flex items-center justify-center text-[#686868] hover:text-[#F0F0F0] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-800/70 text-xs text-red-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#686868] mb-1">
                  {selectedLinkPlatform} Handle or Channel
                </label>
                <input
                  type="text"
                  required
                  value={verifyHandle}
                  onChange={(e) => setVerifyHandle(e.target.value)}
                  placeholder="@yourhandle"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686868] mb-1">
                  Follower Count
                </label>
                <input
                  type="number"
                  min={500}
                  required
                  value={verifyFollowers}
                  onChange={(e) => setVerifyFollowers(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] font-mono tabular-nums focus:outline-none focus:border-[#2860E8]"
                />
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-full transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {verifying ? 'Linking...' : `Link ${selectedLinkPlatform}`}
                </button>
                <button
                  type="button"
                  onClick={() => setLinkModalStep('choose-platform')}
                  className="w-full min-h-[44px] px-5 py-2.5 text-xs font-medium text-[#686868] hover:text-[#F0F0F0] transition-colors cursor-pointer"
                >
                  Choose another platform
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Dedicated Submit Clip Modal */}
      {showSubmitModal && activity && canSubmitMore && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Submit clip form"
          onClick={(e) => {
            e.stopPropagation();
            setShowSubmitModal(false);
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleDeliverableSubmit}
            className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <div className="w-10 h-1.5 rounded-full bg-[#282828]" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base sm:text-lg font-semibold text-[#F0F0F0]">
                  {activity.status === 'Rejected'
                    ? 'Resubmit Revised Clip'
                    : `Submit Clip (${remainingCount} remaining)`}
                </h3>
                <p className="text-xs text-[#686868] mt-0.5">
                  Paste your published {campaign.platform} link after following the campaign brief.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                aria-label="Close submit clip modal"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full bg-[#101010] border border-[#282828] hover:border-[#2860E8] text-[#F0F0F0] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-800/70 text-xs text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={fillSampleLink}
                className="text-xs font-medium text-[#2860E8] hover:text-[#2060E8] cursor-pointer"
              >
                Fill sample {campaign.platform} URL
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#686868] mb-1">
                  Deliverable Title
                </label>
                <input
                  type="text"
                  value={delTitle}
                  onChange={(e) => setDelTitle(e.target.value)}
                  placeholder={`e.g. ${campaign.brandName} ${campaign.platform} Cut`}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#686868] mb-1">
                  Content Format
                </label>
                <select
                  value={delFormat}
                  onChange={(e) => setDelFormat(e.target.value as 'Video' | 'Reel' | 'Short' | 'Post')}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8] cursor-pointer"
                >
                  <option value="Video">Video</option>
                  <option value="Reel">Reel</option>
                  <option value="Short">Short</option>
                  <option value="Post">Post</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#686868] mb-1">
                Video or Social Post URL
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-[#686868] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  required
                  value={delUrl}
                  onChange={(e) => setDelUrl(e.target.value)}
                  placeholder={`https://${campaign.platform.toLowerCase()}.com/...`}
                  className="w-full min-h-[44px] pl-10 pr-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#686868] mb-1">
                Creator Notes &amp; Post Caption
              </label>
              <textarea
                rows={3}
                required
                value={delCaption}
                onChange={(e) => setDelCaption(e.target.value)}
                placeholder="Summarize how you covered the talking points and include your post caption..."
                className="w-full px-3 py-2.5 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-[#686868] hover:text-[#F0F0F0] rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting...' : 'Submit clip'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
