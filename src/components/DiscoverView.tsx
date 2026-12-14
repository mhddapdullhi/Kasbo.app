import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ArrowRight,
  Clock,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  Bell,
  ListFilter,
  LayoutGrid,
  LayoutList,
  Music,
  Scissors,
  Sparkles,
  Video,
} from 'lucide-react';
import type {
  Campaign,
  CampaignLabel,
  CreatorActivity,
  SocialAccount,
  SocialPlatform,
} from '../shared/types';
import { CampaignImage, PlatformMark, StatusText, formatCurrency } from './PlatformIcon';
import { CampaignCard } from './CampaignCard';
import type { DiscoverFilterState } from './QuickSearchModal';

interface DiscoverViewProps {
  campaigns: Campaign[];
  activities: CreatorActivity[];
  socialAccounts: SocialAccount[];
  availableBalance: number;
  unreadCount: number;
  sharedFilters?: DiscoverFilterState;
  onChangeSharedFilters?: (next: DiscoverFilterState) => void;
  onOpenNotifications: () => void;
  onOpenSearch?: () => void;
  onJoinCampaign?: (campaignId: string) => Promise<void>;
  onOpenCampaign: (campaign: Campaign) => void;
}

type PlatformFilter = 'All' | SocialPlatform;
type LabelFilter = 'All' | CampaignLabel;
type BudgetFilter = 'All' | 'under_5k' | '5k_100k' | '100k_plus';
type SortOption = 'newest' | 'oldest' | 'reward_desc' | 'budget_desc' | 'creators_desc' | 'deadline_asc';

const SEARCH_HISTORY_KEY = 'cadence.discover.searchHistory.v1';
const MAX_SEARCH_HISTORY = 6;
const MIN_HISTORY_QUERY_LENGTH = 2;

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'reward_desc', label: 'Highest payout' },
  { value: 'budget_desc', label: 'Highest budget' },
  { value: 'creators_desc', label: 'Most creators' },
  { value: 'deadline_asc', label: 'Soonest deadline' },
  { value: 'oldest', label: 'Oldest' },
];

const BUDGET_OPTIONS: { value: Exclude<BudgetFilter, 'All'>; label: string }[] = [
  { value: 'under_5k', label: 'Under $5K' },
  { value: '5k_100k', label: '$5K–$100K' },
  { value: '100k_plus', label: '$100K+' },
];

const PLATFORM_OPTIONS: SocialPlatform[] = ['TikTok', 'Instagram', 'YouTube', 'Facebook'];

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

function formatHeroTimeLeft(deadlineIso: string): string {
  const targetMs = /^\d{4}-\d{2}-\d{2}$/.test(deadlineIso)
    ? Date.parse(`${deadlineIso}T23:59:59`)
    : Date.parse(deadlineIso);
  if (!Number.isFinite(targetMs)) return 'Active';
  const daysLeft = Math.max(0, Math.ceil((targetMs - Date.now()) / 86_400_000));
  if (daysLeft === 0) return 'Ends today';
  return `${daysLeft}d`;
}

function isDeadlineExpired(deadlineIso: string): boolean {
  if (!deadlineIso) return false;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(deadlineIso)
    ? Date.parse(`${deadlineIso}T23:59:59`)
    : Date.parse(deadlineIso);
  if (Number.isNaN(parsed)) return false;
  return parsed < Date.now();
}

function loadSearchHistory(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const valid: string[] = [];
    for (const entry of parsed) {
      if (typeof entry !== 'string') continue;
      const trimmed = entry.trim();
      if (trimmed.length < MIN_HISTORY_QUERY_LENGTH) continue;
      const lower = trimmed.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      valid.push(trimmed);
      if (valid.length >= MAX_SEARCH_HISTORY) break;
    }
    return valid;
  } catch {
    return [];
  }
}

function saveSearchHistory(history: string[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (history.length === 0) {
      window.localStorage.removeItem(SEARCH_HISTORY_KEY);
    } else {
      window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history));
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function DiscoverView({
  campaigns,
  activities,
  socialAccounts,
  availableBalance,
  unreadCount,
  sharedFilters,
  onChangeSharedFilters,
  onOpenNotifications,
  onOpenSearch,
  onJoinCampaign,
  onOpenCampaign,
}: DiscoverViewProps) {
  const [localSearch, setLocalSearch] = useState('');
  const [searchHistory, setSearchHistory] = useState<string[]>(() => loadSearchHistory());
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [localCategoryFilter, setLocalCategoryFilter] = useState<LabelFilter>('All');
  const [localPlatformFilter, setLocalPlatformFilter] = useState<PlatformFilter>('All');
  const [localBudgetFilter, setLocalBudgetFilter] = useState<BudgetFilter>('All');
  const [localSortBy, setLocalSortBy] = useState<SortOption>('newest');

  const search = sharedFilters ? sharedFilters.search : localSearch;
  const categoryFilter = sharedFilters ? sharedFilters.category : localCategoryFilter;
  const platformFilter = sharedFilters ? sharedFilters.platform : localPlatformFilter;
  const budgetFilter = sharedFilters ? sharedFilters.budget : localBudgetFilter;
  const sortBy = sharedFilters ? sharedFilters.sortBy : localSortBy;

  const setSearch = (val: string) => {
    if (sharedFilters && onChangeSharedFilters) {
      onChangeSharedFilters({ ...sharedFilters, search: val });
    } else {
      setLocalSearch(val);
    }
  };
  const setCategoryFilter = (val: LabelFilter) => {
    if (sharedFilters && onChangeSharedFilters) {
      onChangeSharedFilters({ ...sharedFilters, category: val });
    } else {
      setLocalCategoryFilter(val);
    }
  };
  const setPlatformFilter = (val: PlatformFilter) => {
    if (sharedFilters && onChangeSharedFilters) {
      onChangeSharedFilters({ ...sharedFilters, platform: val });
    } else {
      setLocalPlatformFilter(val);
    }
  };
  const setBudgetFilter = (val: BudgetFilter) => {
    if (sharedFilters && onChangeSharedFilters) {
      onChangeSharedFilters({ ...sharedFilters, budget: val });
    } else {
      setLocalBudgetFilter(val);
    }
  };
  const setSortBy = (val: SortOption) => {
    if (sharedFilters && onChangeSharedFilters) {
      onChangeSharedFilters({ ...sharedFilters, sortBy: val });
    } else {
      setLocalSortBy(val);
    }
  };

  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState<LabelFilter>('All');
  const [draftPlatform, setDraftPlatform] = useState<PlatformFilter>('All');
  const [draftBudget, setDraftBudget] = useState<BudgetFilter>('All');
  const [draftSort, setDraftSort] = useState<SortOption>('newest');
  const [draftFeedView, setDraftFeedView] = useState<'list' | 'card'>('card');

  const [joiningCampaignId, setJoiningCampaignId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [localFeedView, setLocalFeedView] = useState<'list' | 'card'>('card');

  const feedView = sharedFilters ? sharedFilters.feedView : localFeedView;
  const setFeedView = (val: 'list' | 'card') => {
    if (sharedFilters && onChangeSharedFilters) {
      onChangeSharedFilters({ ...sharedFilters, feedView: val });
    } else {
      setLocalFeedView(val);
    }
  };

  const resetAllFilters = () => {
    if (sharedFilters && onChangeSharedFilters) {
      onChangeSharedFilters({
        search: '',
        platform: 'All',
        category: 'All',
        budget: 'All',
        sortBy: 'newest',
        feedView: sharedFilters.feedView,
      });
    } else {
      setLocalSearch('');
      setLocalCategoryFilter('All');
      setLocalPlatformFilter('All');
      setLocalBudgetFilter('All');
      setLocalSortBy('newest');
    }
  };

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const skipNextDebounceRef = useRef(false);
  const featuredTrackRef = useRef<HTMLDivElement | null>(null);
  const activeTrackRef = useRef<HTMLDivElement | null>(null);

  const scrollActiveRail = (direction: -1 | 1) => {
    const el = activeTrackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 304, behavior: 'smooth' });
  };

  const recordSearchTerm = useCallback((rawTerm: string) => {
    const trimmed = rawTerm.trim();
    if (trimmed.length < MIN_HISTORY_QUERY_LENGTH) return;
    setSearchHistory((prev) => {
      const lower = trimmed.toLowerCase();
      const next = [trimmed, ...prev.filter((item) => item.toLowerCase() !== lower)].slice(
        0,
        MAX_SEARCH_HISTORY
      );
      saveSearchHistory(next);
      return next;
    });
  }, []);

  // Debounced search history recording (900ms after typing pauses)
  useEffect(() => {
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }
    const trimmed = search.trim();
    if (trimmed.length < MIN_HISTORY_QUERY_LENGTH) return;

    const timer = window.setTimeout(() => {
      recordSearchTerm(trimmed);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [search, recordSearchTerm]);

  // Dismiss search dropdown on outside click/tap
  useEffect(() => {
    if (!isSearchOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isSearchOpen]);

  // Dismiss Filters modal on Escape
  useEffect(() => {
    if (!isFiltersOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFiltersOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isFiltersOpen]);

  const displayedHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return searchHistory;
    return searchHistory.filter(
      (item) => item.toLowerCase().includes(q) && item.toLowerCase() !== q
    );
  }, [searchHistory, search]);

  const handleSelectHistoryTerm = (term: string) => {
    skipNextDebounceRef.current = true;
    setSearch(term);
    recordSearchTerm(term);
    setIsSearchOpen(false);
  };

  const handleRemoveHistoryTerm = (term: string) => {
    setSearchHistory((prev) => {
      const next = prev.filter((item) => item.toLowerCase() !== term.toLowerCase());
      saveSearchHistory(next);
      return next;
    });
  };

  const handleClearHistory = () => {
    setSearchHistory([]);
    saveSearchHistory([]);
    setIsSearchOpen(false);
  };

  const handleOpenCampaignWithHistory = useCallback(
    (campaign: Campaign) => {
      if (search.trim().length >= MIN_HISTORY_QUERY_LENGTH) {
        recordSearchTerm(search);
      }
      setIsSearchOpen(false);
      onOpenCampaign(campaign);
    },
    [search, recordSearchTerm, onOpenCampaign]
  );

  const activityByCampaignId = useMemo(() => {
    const map = new Map<string, CreatorActivity>();
    activities.forEach((a) => map.set(a.campaignId, a));
    return map;
  }, [activities]);

  const verifiedPlatforms = useMemo(() => {
    return new Set(socialAccounts.filter((s) => s.connected && s.verified).map((s) => s.platform));
  }, [socialAccounts]);

  // All discoverable campaigns (active + completed archive shown at bottom)
  const openCampaigns = useMemo(() => {
    return campaigns.filter((c) => !c.status || c.status === 'Active' || c.status === 'Completed');
  }, [campaigns]);

  // Completed at bottom includes: expired deadline, finished/budget-exhausted, or creator already paid out
  const isCompletedCampaign = useCallback(
    (campaign: Campaign): boolean => {
      if (campaign.status === 'Completed') return true;
      if (campaign.filledSlots >= campaign.totalSlots) return true;
      if (
        typeof campaign.totalBudget === 'number' &&
        typeof campaign.paidOutAmount === 'number' &&
        campaign.totalBudget > 0 &&
        campaign.paidOutAmount >= campaign.totalBudget
      ) {
        return true;
      }
      if (isDeadlineExpired(campaign.deadline)) return true;
      const act = activityByCampaignId.get(campaign.id);
      if (act && (act.status === 'Approved' || act.status === 'Completed')) return true;
      return false;
    },
    [activityByCampaignId]
  );

  // Top Upper Featured Spotlight: newest Active campaigns first
  const heroCampaigns = useMemo(() => {
    const activeOnes = openCampaigns.filter((c) => !isCompletedCampaign(c));
    const pool = activeOnes.length > 0 ? activeOnes : openCampaigns;
    return [...pool]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);
  }, [openCampaigns, isCompletedCampaign]);

  const matchesBudget = (campaign: Campaign, filter: BudgetFilter): boolean => {
    if (filter === 'All') return true;
    const totalBudget = campaign.totalBudget ?? campaign.totalSlots * campaign.rewardAmount;
    if (filter === 'under_5k') return totalBudget < 5000;
    if (filter === '5k_100k') return totalBudget >= 5000 && totalBudget <= 100000;
    return totalBudget > 100000;
  };

  const activeRailCampaigns = useMemo(() => {
    return openCampaigns
      .filter((c) => !isCompletedCampaign(c))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);
  }, [openCampaigns, isCompletedCampaign]);

  const visibleCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return openCampaigns
      .filter((c) => {
        if (categoryFilter !== 'All' && getCampaignLabel(c) !== categoryFilter) return false;
        if (platformFilter !== 'All' && c.platform !== platformFilter) return false;
        if (!matchesBudget(c, budgetFilter)) return false;
        if (q) {
          const label = getCampaignLabel(c);
          const hay = `${c.brandName} ${c.title} ${c.contentRequirement} ${c.brandCategory} ${label} ${c.platform}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aCompleted = isCompletedCampaign(a) ? 1 : 0;
        const bCompleted = isCompletedCampaign(b) ? 1 : 0;
        if (aCompleted !== bCompleted) return aCompleted - bCompleted;

        if (sortBy === 'reward_desc') return b.rewardAmount - a.rewardAmount;
        if (sortBy === 'budget_desc') {
          const budgetA = a.totalBudget ?? a.totalSlots * a.rewardAmount;
          const budgetB = b.totalBudget ?? b.totalSlots * b.rewardAmount;
          return budgetB - budgetA;
        }
        if (sortBy === 'creators_desc') return b.filledSlots - a.filledSlots;
        if (sortBy === 'deadline_asc') return a.deadline.localeCompare(b.deadline);
        if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [openCampaigns, search, categoryFilter, platformFilter, budgetFilter, sortBy, isCompletedCampaign]);

  const activeVisibleCampaigns = useMemo(
    () => visibleCampaigns.filter((c) => !isCompletedCampaign(c)),
    [visibleCampaigns, isCompletedCampaign]
  );

  const completedVisibleCampaigns = useMemo(
    () => visibleCampaigns.filter((c) => isCompletedCampaign(c)),
    [visibleCampaigns, isCompletedCampaign]
  );

  const activeFiltersCount =
    (platformFilter !== 'All' ? 1 : 0) +
    (categoryFilter !== 'All' ? 1 : 0) +
    (budgetFilter !== 'All' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const draftPreviewCount = useMemo(() => {
    const q = search.trim().toLowerCase();
    return openCampaigns.filter((c) => {
      if (draftCategory !== 'All' && getCampaignLabel(c) !== draftCategory) return false;
      if (draftPlatform !== 'All' && c.platform !== draftPlatform) return false;
      if (!matchesBudget(c, draftBudget)) return false;
      if (q) {
        const label = getCampaignLabel(c);
        const hay = `${c.brandName} ${c.title} ${c.contentRequirement} ${c.brandCategory} ${label} ${c.platform}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).length;
  }, [openCampaigns, search, draftCategory, draftPlatform, draftBudget]);

  const openFiltersSheet = () => {
    setDraftCategory(categoryFilter);
    setDraftPlatform(platformFilter);
    setDraftBudget(budgetFilter);
    setDraftSort(sortBy);
    setDraftFeedView(feedView);
    setIsFiltersOpen(true);
  };

  const applyDraftFilters = () => {
    if (sharedFilters && onChangeSharedFilters) {
      onChangeSharedFilters({
        ...sharedFilters,
        category: draftCategory,
        platform: draftPlatform,
        budget: draftBudget,
        sortBy: draftSort,
        feedView: draftFeedView,
      });
    } else {
      setCategoryFilter(draftCategory);
      setPlatformFilter(draftPlatform);
      setBudgetFilter(draftBudget);
      setSortBy(draftSort);
      setFeedView(draftFeedView);
    }
    setIsFiltersOpen(false);
  };

  const clearDraftFilters = () => {
    setDraftCategory('All');
    setDraftPlatform('All');
    setDraftBudget('All');
    setDraftSort('newest');
    setDraftFeedView('card');
  };

  const scrollToHeroIndex = useCallback(
    (index: number) => {
      const container = featuredTrackRef.current;
      if (!container || heroCampaigns.length === 0) return;
      const clamped = Math.max(0, Math.min(heroCampaigns.length - 1, index));
      const child = container.children[clamped] as HTMLElement | undefined;
      if (child) {
        container.scrollTo({ left: child.offsetLeft, behavior: 'smooth' });
      }
    },
    [heroCampaigns.length]
  );

  const handleHeroJoin = async (campaign: Campaign) => {
    setJoinError(null);
    const existingActivity = activityByCampaignId.get(campaign.id);

    if (existingActivity || !onJoinCampaign) {
      onOpenCampaign(campaign);
      return;
    }

    setJoiningCampaignId(campaign.id);
    try {
      await onJoinCampaign(campaign.id);
      onOpenCampaign(campaign);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to join campaign.');
    } finally {
      setJoiningCampaignId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* TOP HERO CAMPAIGN SHOWCASE (Full-bleed edge-to-edge, no top nav bar) */}
      {heroCampaigns.length > 0 && (
        <section
          aria-label="Discover campaigns spotlight"
          className="relative -mx-4 sm:-mx-6 lg:-mx-8 -mt-5 lg:-mt-6"
        >
          {/* Top-Right Separate Balance Pill + Search + Notification Controls */}
          <div className="lg:hidden absolute top-3 right-4 sm:right-6 z-20 flex items-center gap-1.5">
            <div
              aria-label={`Wallet balance ${new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD',
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }).format(availableBalance)}`}
              className="h-9 inline-flex items-center justify-center px-2.5 rounded-full bg-[#080808]/85 backdrop-blur-md border border-[#282828] text-xs font-mono font-semibold text-[#F0F0F0] tabular-nums select-none pointer-events-none"
            >
              <span>
                {new Intl.NumberFormat('en-US', {
                  style: 'currency',
                  currency: 'USD',
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }).format(availableBalance)}
              </span>
            </div>

            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search and filter campaigns"
                className="relative w-9 h-9 flex items-center justify-center rounded-full bg-[#080808]/80 backdrop-blur-md border border-[#282828] hover:border-[#2860E8] text-[#F0F0F0] transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
                {activeFiltersCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#2060E8] text-[9px] font-mono font-bold text-[#F0F0F0] flex items-center justify-center tabular-nums">
                    {activeFiltersCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Open notifications"
              className="relative w-9 h-9 flex items-center justify-center rounded-full bg-[#080808]/80 backdrop-blur-md border border-[#282828] hover:border-[#2860E8] text-[#F0F0F0] transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2060E8] text-[10px] font-mono font-semibold text-[#F0F0F0] flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          {joinError && (
            <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-3.5 rounded-xl bg-red-950/60 border border-red-800/70 text-xs text-red-200">
              {joinError}
            </div>
          )}

          <div
            ref={featuredTrackRef}
            className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth bg-[#080808] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {heroCampaigns.map((campaign, idx) => {
              const activity = activityByCampaignId.get(campaign.id);
              const isPlatformVerified = verifiedPlatforms.has(campaign.platform);
              const needsVerification =
                campaign.verificationRequired && !isPlatformVerified && !activity;
              const rateText =
                campaign.rateLabel ??
                `${formatCurrency(Math.round(campaign.rewardAmount / Math.max(1, campaign.deliverablesRequired)))} / asset`;
              const isJoining = joiningCampaignId === campaign.id;

              return (
                <article
                  key={campaign.id}
                  className="relative w-full shrink-0 snap-start min-h-[205px] sm:min-h-[235px] lg:min-h-[255px] flex flex-col justify-end overflow-hidden bg-[#080808]"
                >
                  {/* Background Campaign Image + Measured Scrim fading into #101010 canvas */}
                  <CampaignImage
                    src={campaign.imageUrl}
                    alt={`${campaign.brandName} — ${campaign.title}`}
                    brandName={campaign.brandName}
                    platform={campaign.platform}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#101010] via-[#101010]/70 to-[#080808]/60"
                  />

                  {/* Foreground Content */}
                  <div className="relative z-10 px-4 sm:px-6 lg:px-8 pt-13 lg:pt-6 pb-3 flex flex-col gap-2">
                    {/* Clean Featured Indicator + Platform Icon + Label Tag + Compact Time Remaining */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2060E8]/25 border border-[#4DB2FF]/40 text-[10px] font-semibold text-[#8BB2FF]">
                        <Sparkles className="w-2.5 h-2.5 text-[#4DB2FF]" />
                        Featured
                      </span>

                      <span
                        className="inline-flex items-center justify-center text-[#F0F0F0]"
                        title={campaign.platform}
                      >
                        <PlatformMark platform={campaign.platform} className="w-3.5 h-3.5" />
                      </span>

                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#080808]/65 backdrop-blur-md border border-white/25 text-[11px] font-medium text-[#F0F0F0]">
                        {getCampaignLabel(campaign)}
                      </span>

                      <span className="font-mono text-[11px] text-[#A0A0A0] tabular-nums">
                        {formatHeroTimeLeft(campaign.deadline)}
                      </span>

                      {activity && <StatusText status={activity.status} />}
                    </div>

                    {/* Campaign Title */}
                    <h1
                      onClick={() => handleOpenCampaignWithHistory(campaign)}
                      className="font-display text-lg sm:text-2xl font-bold text-[#F0F0F0] leading-snug tracking-tight max-w-2xl line-clamp-2 [text-wrap:balance] cursor-pointer hover:text-[#2860E8] transition-colors"
                    >
                      {campaign.title}
                    </h1>

                    {/* Clean Rate / Payout Block */}
                    {(() => {
                      const slashIdx = rateText.indexOf('/');
                      const rawAmount =
                        slashIdx === -1 ? rateText : rateText.slice(0, slashIdx).trim();
                      const rawUnit = slashIdx === -1 ? '' : rateText.slice(slashIdx + 1).trim();
                      const parsedNum = Number.parseFloat(rawAmount.replace(/[^0-9.]/g, ''));
                      const unitKey = rawUnit.toLowerCase();

                      let displayAmount = rawAmount;
                      let displayUnit = rawUnit;
                      let per1MLabel = `${formatCurrency(campaign.rewardAmount)} total`;

                      if (!Number.isNaN(parsedNum) && parsedNum > 0) {
                        if (unitKey === '1k') {
                          displayUnit = '1K';
                          per1MLabel = `${formatCurrency(Math.round(parsedNum * 1000))} per 1M`;
                        } else if (unitKey === '100k') {
                          displayUnit = '100K';
                          per1MLabel = `${formatCurrency(Math.round(parsedNum * 10))} per 1M`;
                        } else if (unitKey === '1m') {
                          displayUnit = '1M';
                          per1MLabel = `${formatCurrency(Math.round(parsedNum))} per 1M`;
                        } else {
                          const per100k =
                            parsedNum >= 50
                              ? Math.max(5, Math.round(parsedNum / 10))
                              : Math.max(1, Math.round(parsedNum));
                          displayAmount = formatCurrency(per100k);
                          displayUnit = '100K';
                          per1MLabel = `${formatCurrency(per100k * 10)} per 1M`;
                        }
                      }

                      return (
                        <div className="flex flex-col">
                          <span className="inline-flex items-baseline gap-1 tabular-nums whitespace-nowrap">
                            <span className="text-[17px] sm:text-[19px] font-bold text-[#F0F0F0] leading-tight tracking-tight">
                              {displayAmount}
                            </span>
                            {displayUnit ? (
                              <span className="text-[11px] font-normal text-[#B0B0B0]">
                                / {displayUnit}
                              </span>
                            ) : null}
                          </span>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A8A8A8] tabular-nums">
                            <span>{per1MLabel}</span>
                            {needsVerification && (
                              <>
                                <span aria-hidden="true" className="text-[#686868]">·</span>
                                <span>Verify {campaign.platform}</span>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Bottom Action Row: Join Campaign + Circular < > Controls */}
                    <div className="pt-0.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={isJoining}
                        onClick={() => handleHeroJoin(campaign)}
                        className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-full transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                      >
                        {activity ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            View Submission
                          </>
                        ) : isJoining ? (
                          'Joining...'
                        ) : (
                          <>
                            Join Campaign
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => scrollToHeroIndex(idx - 1)}
                          disabled={idx <= 0}
                          aria-label="Previous campaign"
                          className="h-9 w-9 flex items-center justify-center rounded-full bg-[#080808]/75 border border-[#282828] text-[#F0F0F0] hover:bg-[#2060E8] hover:border-[#2060E8] disabled:opacity-40 disabled:hover:bg-[#080808]/75 disabled:hover:border-[#282828] transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollToHeroIndex(idx + 1)}
                          disabled={idx >= heroCampaigns.length - 1}
                          aria-label="Next campaign"
                          className="h-9 w-9 flex items-center justify-center rounded-full bg-[#080808]/75 border border-[#282828] text-[#F0F0F0] hover:bg-[#2060E8] hover:border-[#2060E8] disabled:opacity-40 disabled:hover:bg-[#080808]/75 disabled:hover:border-[#282828] transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Desktop Search Bar + Filters Pill Button (Unified into Bottom-Right Search Nav on Mobile) */}
      <section className="hidden lg:block">
        <div className="flex items-center gap-2.5">
          <div ref={searchContainerRef} className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#686868] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onFocus={() => setIsSearchOpen(true)}
              onChange={(e) => {
                setSearch(e.target.value);
                setIsSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  recordSearchTerm(search);
                  setIsSearchOpen(false);
                } else if (e.key === 'Escape') {
                  setIsSearchOpen(false);
                  searchInputRef.current?.blur();
                }
              }}
              placeholder="Search campaigns..."
              aria-label="Search campaigns"
              aria-expanded={isSearchOpen && displayedHistory.length > 0}
              aria-controls="discover-search-history"
              className="w-full min-h-[46px] pl-11 pr-4 py-2.5 text-sm bg-[#080808] border border-[#282828] rounded-full text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:ring-2 focus:ring-[#2860E8]/30 focus:border-[#2860E8] transition-colors"
            />

            {isSearchOpen && displayedHistory.length > 0 && (
              <div
                id="discover-search-history"
                role="region"
                aria-label="Recent campaign searches"
                onMouseDown={(e) => e.preventDefault()}
                className="absolute left-0 right-0 top-full mt-2 z-30 bg-[#080808] border border-[#282828] rounded-xl shadow-xl shadow-black/50 overflow-hidden"
              >
                <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-[#282828]">
                  <span className="text-xs font-medium text-[#686868]">Recent searches</span>
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="min-h-[44px] px-2 -mr-1 text-xs font-medium text-[#2860E8] hover:text-[#2060E8] transition-colors cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>

                <ul className="divide-y divide-[#282828]">
                  {displayedHistory.map((term) => (
                    <li key={term} className="flex items-center">
                      <button
                        type="button"
                        onClick={() => handleSelectHistoryTerm(term)}
                        className="flex-1 min-h-[44px] flex items-center gap-2.5 px-3.5 py-2 text-left text-sm text-[#F0F0F0] hover:bg-[#101010] transition-colors min-w-0 cursor-pointer"
                      >
                        <span className="w-7 h-7 rounded-full bg-[#282828] flex items-center justify-center shrink-0">
                          <Clock className="w-3.5 h-3.5 text-[#F0F0F0]" />
                        </span>
                        <span className="truncate">{term}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveHistoryTerm(term)}
                        aria-label={`Remove ${term} from recent searches`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#686868] hover:text-[#F0F0F0] hover:bg-[#101010] transition-colors shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={openFiltersSheet}
            aria-expanded={isFiltersOpen}
            aria-haspopup="dialog"
            className={`min-h-[46px] inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeFiltersCount > 0
                ? 'bg-[#080808] text-[#F0F0F0] border-[#2860E8]'
                : 'bg-[#080808] text-[#F0F0F0] border-[#282828] hover:border-[#2860E8]'
            }`}
          >
            <ListFilter className="w-4 h-4 text-[#F0F0F0] shrink-0" />
            <span>Filters</span>
            {activeFiltersCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#2060E8] text-[10px] font-mono font-bold text-[#F0F0F0] inline-flex items-center justify-center tabular-nums">
                {activeFiltersCount}
              </span>
            )}
            <ChevronDown className="w-3.5 h-3.5 text-[#686868] shrink-0" />
          </button>
        </div>
      </section>

      {/* Single-Line Category Segment Strip (Never wraps mid-word) */}
      <section aria-label="Campaign categories" className="-mx-4 sm:-mx-6 lg:mx-0">
        <div className="flex items-center gap-1 border-b border-[#222222] px-4 sm:px-6 lg:px-0 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(['All', 'Music', 'Clipping', 'Logo', 'UGC'] as const).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                aria-pressed={active}
                className={`relative min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-[#F0F0F0]' : 'text-[#8E8E8E] hover:text-[#D4D4D4]'
                }`}
              >
                {cat}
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

      {/* Active Campaigns Horizontal Peek-Card Rail */}
      {!search.trim() && activeFiltersCount === 0 && activeRailCampaigns.length > 0 && (
        <section aria-label="Active campaigns" className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#F0F0F0] tracking-tight">
              Active
            </h2>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollActiveRail(-1)}
                aria-label="Scroll active campaigns left"
                className="w-8 h-8 rounded-full bg-[#080808] border border-[#282828] hover:border-[#2860E8] text-[#F0F0F0] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollActiveRail(1)}
                aria-label="Scroll active campaigns right"
                className="w-8 h-8 rounded-full bg-[#080808] border border-[#282828] hover:border-[#2860E8] text-[#F0F0F0] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={activeTrackRef}
            className="-mx-4 sm:-mx-6 lg:mx-0 px-4 sm:px-6 lg:px-0 flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-6 lg:scroll-pl-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {activeRailCampaigns.map((campaign) => (
              <div
                key={`active_${campaign.id}`}
                className="w-[78vw] max-w-[292px] sm:w-[292px] shrink-0 snap-start"
              >
                <CampaignCard
                  campaign={campaign}
                  variant="whop"
                  activity={activityByCampaignId.get(campaign.id)}
                  isPlatformVerified={verifiedPlatforms.has(campaign.platform)}
                  onViewCampaign={handleOpenCampaignWithHistory}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* For You / Filtered Feed Header */}
      <section className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#F0F0F0] tracking-tight whitespace-nowrap">
            {search.trim() || activeFiltersCount > 0 ? 'Results' : 'For You'}
          </h2>

          {(search || activeFiltersCount > 0) && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-medium text-[#2860E8] hover:text-[#4D85FF] whitespace-nowrap cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Active Campaign Feed (Compact List View or Card View) */}
      {visibleCampaigns.length === 0 ? (
        <div className="bg-[#080808] border border-[#282828] rounded-2xl p-10 text-center">
          <p className="font-display text-base font-semibold text-[#F0F0F0]">No matching campaigns</p>
          <p className="mt-1 text-sm text-[#686868]">
            Adjust your label, platform, budget, or search terms to view open brand opportunities.
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="mt-4 min-h-[44px] px-5 py-2 text-xs font-medium text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          {activeVisibleCampaigns.length > 0 &&
            (feedView === 'list' ? (
              <div className="space-y-2.5">
                {activeVisibleCampaigns.map((campaign) => (
                  <CampaignCard
                    key={campaign.id}
                    campaign={campaign}
                    variant="compact"
                    activity={activityByCampaignId.get(campaign.id)}
                    isPlatformVerified={verifiedPlatforms.has(campaign.platform)}
                    onViewCampaign={handleOpenCampaignWithHistory}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {activeVisibleCampaigns.map((campaign) => (
                  <CampaignCard
                    key={campaign.id}
                    campaign={campaign}
                    variant="whop"
                    activity={activityByCampaignId.get(campaign.id)}
                    isPlatformVerified={verifiedPlatforms.has(campaign.platform)}
                    onViewCampaign={handleOpenCampaignWithHistory}
                  />
                ))}
              </div>
            ))}

          {/* Completed Campaigns Section (Always placed at the bottom) */}
          {completedVisibleCampaigns.length > 0 && (
            <section aria-label="Completed campaigns" className="space-y-2.5 pt-3">
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#8E8E8E] tracking-tight whitespace-nowrap">
                  Completed
                </h2>
                <p className="text-xs text-[#686868] tabular-nums whitespace-nowrap">
                  <span className="font-mono font-semibold text-[#8E8E8E]">
                    {completedVisibleCampaigns.length}
                  </span>
                </p>
              </div>

              {feedView === 'list' ? (
                <div className="space-y-2.5 opacity-85">
                  {completedVisibleCampaigns.map((campaign) => (
                    <CampaignCard
                      key={campaign.id}
                      campaign={campaign}
                      variant="compact"
                      activity={activityByCampaignId.get(campaign.id)}
                      isPlatformVerified={verifiedPlatforms.has(campaign.platform)}
                      onViewCampaign={handleOpenCampaignWithHistory}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 opacity-90">
                  {completedVisibleCampaigns.map((campaign) => (
                    <CampaignCard
                      key={campaign.id}
                      campaign={campaign}
                      variant="whop"
                      activity={activityByCampaignId.get(campaign.id)}
                      isPlatformVerified={verifiedPlatforms.has(campaign.platform)}
                      onViewCampaign={handleOpenCampaignWithHistory}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Whop-Style Filters Bottom Sheet / Modal */}
      {isFiltersOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Campaign filters"
          onClick={() => setIsFiltersOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Mobile grab handle */}
            <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-[#282828]" />
            </div>

            {/* Header: Filters + Clear all */}
            <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-3 shrink-0">
              <h2 className="font-display text-xl font-bold text-[#F0F0F0]">Filters</h2>
              <button
                type="button"
                onClick={clearDraftFilters}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-full bg-[#101010] border border-[#282828] hover:border-[#2860E8] text-xs font-medium text-[#F0F0F0] transition-colors cursor-pointer"
              >
                <span className="w-4 h-4 rounded-full bg-[#282828] flex items-center justify-center text-[#686868]">
                  <X className="w-2.5 h-2.5" />
                </span>
                <span>Clear all</span>
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="px-5 py-3 space-y-6 overflow-y-auto">
              {/* VIEW (List / Cards) */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
                  View
                </span>
                <div
                  role="group"
                  aria-label="Campaign layout"
                  className="inline-flex items-center gap-1 p-1 bg-[#101010] border border-[#282828] rounded-full shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setDraftFeedView('list')}
                    aria-pressed={draftFeedView === 'list'}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      draftFeedView === 'list'
                        ? 'bg-[#2060E8] text-[#F0F0F0]'
                        : 'text-[#686868] hover:text-[#F0F0F0]'
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftFeedView('card')}
                    aria-pressed={draftFeedView === 'card'}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      draftFeedView === 'card'
                        ? 'bg-[#2060E8] text-[#F0F0F0]'
                        : 'text-[#686868] hover:text-[#F0F0F0]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Cards</span>
                  </button>
                </div>
              </div>

              {/* PLATFORM */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
                  Platform
                </span>
                <div className="flex items-center gap-2">
                  {PLATFORM_OPTIONS.map((plat) => {
                    const selected = draftPlatform === plat;
                    return (
                      <button
                        key={plat}
                        type="button"
                        onClick={() => setDraftPlatform((prev) => (prev === plat ? 'All' : plat))}
                        aria-label={`Filter by ${plat}`}
                        aria-pressed={selected}
                        className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#2060E8] text-[#F0F0F0] ring-2 ring-[#2860E8]/50 scale-105'
                            : 'bg-[#F0F0F0] text-[#080808] opacity-90 hover:opacity-100'
                        }`}
                      >
                        <PlatformMark platform={plat} className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* BUDGET */}
              <div className="space-y-2.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
                  Budget
                </span>
                <div className="flex flex-wrap gap-2">
                  {BUDGET_OPTIONS.map((opt) => {
                    const selected = draftBudget === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setDraftBudget((prev) => (prev === opt.value ? 'All' : opt.value))
                        }
                        aria-pressed={selected}
                        className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#2060E8] text-[#F0F0F0] border-[#2060E8]'
                            : 'bg-[#101010] text-[#F0F0F0] border-[#282828] hover:border-[#2860E8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* LABEL (Music, Logo, Clipping, UGC) */}
              <div className="space-y-2.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
                  Label
                </span>
                <div className="flex flex-wrap gap-2">
                  {LABEL_OPTIONS.map((opt) => {
                    const selected = draftCategory === opt.value;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setDraftCategory((prev) => (prev === opt.value ? 'All' : opt.value))
                        }
                        aria-pressed={selected}
                        className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#2060E8] text-[#F0F0F0] border-[#2060E8]'
                            : 'bg-[#101010] text-[#F0F0F0] border-[#282828] hover:border-[#2860E8]'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            selected ? 'text-[#F0F0F0]' : 'text-[#686868]'
                          }`}
                        />
                        <span>{opt.value}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SORT */}
              <div className="space-y-2.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
                  Sort
                </span>
                <div className="flex flex-wrap gap-2">
                  {SORT_OPTIONS.map((opt) => {
                    const selected = draftSort === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDraftSort(opt.value)}
                        aria-pressed={selected}
                        className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#2060E8] text-[#F0F0F0] border-[#2060E8]'
                            : 'bg-[#101010] text-[#F0F0F0] border-[#282828] hover:border-[#2860E8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer CTA */}
            <div className="p-5 pt-3 border-t border-[#282828] shrink-0">
              <button
                type="button"
                onClick={applyDraftFilters}
                className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-full transition-colors cursor-pointer"
              >
                Show {draftPreviewCount} {draftPreviewCount === 1 ? 'campaign' : 'campaigns'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
