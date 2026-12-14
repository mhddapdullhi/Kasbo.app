import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  LayoutGrid,
  LayoutList,
  ListFilter,
  Music,
  Scissors,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { Campaign, CampaignLabel, SocialPlatform } from '../shared/types';
import { CampaignImage, PlatformMark, formatCurrency } from './PlatformIcon';

export type SearchPlatformFilter = 'All' | SocialPlatform;
export type SearchLabelFilter = 'All' | CampaignLabel;
export type SearchBudgetFilter = 'All' | 'under_5k' | '5k_100k' | '100k_plus';
export type SearchSortOption =
  | 'newest'
  | 'oldest'
  | 'reward_desc'
  | 'budget_desc'
  | 'creators_desc'
  | 'deadline_asc';

export interface DiscoverFilterState {
  search: string;
  platform: SearchPlatformFilter;
  category: SearchLabelFilter;
  budget: SearchBudgetFilter;
  sortBy: SearchSortOption;
  feedView: 'list' | 'card';
}

const PLATFORM_OPTIONS: SocialPlatform[] = ['TikTok', 'Instagram', 'YouTube', 'Facebook'];

const LABEL_OPTIONS: {
  value: CampaignLabel;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'Music', icon: Music },
  { value: 'Logo', icon: Sparkles },
  { value: 'Clipping', icon: Scissors },
  { value: 'UGC', icon: Video },
];

const BUDGET_OPTIONS: { value: Exclude<SearchBudgetFilter, 'All'>; label: string }[] = [
  { value: 'under_5k', label: 'Under $5K' },
  { value: '5k_100k', label: '$5K–$100K' },
  { value: '100k_plus', label: '$100K+' },
];

const SORT_OPTIONS: { value: SearchSortOption; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'reward_desc', label: 'Highest payout' },
  { value: 'budget_desc', label: 'Highest budget' },
  { value: 'creators_desc', label: 'Most creators' },
  { value: 'deadline_asc', label: 'Soonest deadline' },
  { value: 'oldest', label: 'Oldest' },
];

function getCampaignLabel(campaign: Campaign): CampaignLabel {
  if (campaign.contentLabel) return campaign.contentLabel;
  const hay = `${campaign.brandCategory} ${campaign.title} ${campaign.contentRequirement}`.toLowerCase();
  if (hay.includes('music') || hay.includes('audio')) return 'Music';
  if (hay.includes('logo') || hay.includes('brand') || hay.includes('design')) return 'Logo';
  if (hay.includes('clip') || hay.includes('short')) return 'Clipping';
  return 'UGC';
}

function matchesBudget(campaign: Campaign, filter: SearchBudgetFilter): boolean {
  if (filter === 'All') return true;
  const totalBudget = campaign.totalBudget ?? campaign.totalSlots * campaign.rewardAmount;
  if (filter === 'under_5k') return totalBudget < 5000;
  if (filter === '5k_100k') return totalBudget >= 5000 && totalBudget <= 100000;
  return totalBudget > 100000;
}

interface QuickSearchModalProps {
  open: boolean;
  campaigns: Campaign[];
  filters: DiscoverFilterState;
  onChangeFilters: (next: DiscoverFilterState) => void;
  onClose: () => void;
  onSelectCampaign: (campaignId: string) => void;
  onApplyToDiscover: () => void;
}

export function QuickSearchModal({
  open,
  campaigns,
  filters,
  onChangeFilters,
  onClose,
  onSelectCampaign,
  onApplyToDiscover,
}: QuickSearchModalProps) {
  const [showFiltersPanel, setShowFiltersPanel] = useState(true);

  const activeFiltersCount =
    (filters.platform !== 'All' ? 1 : 0) +
    (filters.category !== 'All' ? 1 : 0) +
    (filters.budget !== 'All' ? 1 : 0) +
    (filters.sortBy !== 'newest' ? 1 : 0);

  const filteredCampaigns = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return campaigns
      .filter((c) => {
        if (filters.category !== 'All' && getCampaignLabel(c) !== filters.category) return false;
        if (filters.platform !== 'All' && c.platform !== filters.platform) return false;
        if (!matchesBudget(c, filters.budget)) return false;
        if (q) {
          const label = getCampaignLabel(c);
          const hay = `${c.brandName} ${c.title} ${c.contentRequirement} ${c.brandCategory} ${label} ${c.platform}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (filters.sortBy === 'reward_desc') return b.rewardAmount - a.rewardAmount;
        if (filters.sortBy === 'budget_desc') {
          const budgetA = a.totalBudget ?? a.totalSlots * a.rewardAmount;
          const budgetB = b.totalBudget ?? b.totalSlots * a.rewardAmount;
          return budgetB - budgetA;
        }
        if (filters.sortBy === 'creators_desc') return b.filledSlots - a.filledSlots;
        if (filters.sortBy === 'deadline_asc') return a.deadline.localeCompare(b.deadline);
        if (filters.sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [campaigns, filters]);

  if (!open) return null;

  const clearAll = () => {
    onChangeFilters({
      search: '',
      platform: 'All',
      category: 'All',
      budget: 'All',
      sortBy: 'newest',
      feedView: filters.feedView,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search and filter campaigns"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#0B0C10]/95 backdrop-blur-xl border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl max-h-[88vh] flex flex-col"
      >
        {/* Mobile grab bar */}
        <div className="sm:hidden -mt-2 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#282828]" />
        </div>

        {/* Search Input + Filters Toggle + Close */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#8E8E8E] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={filters.search}
              onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
              placeholder="Search campaigns, brands..."
              className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-full bg-[#14151B] border border-[#282828] text-sm text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersPanel((prev) => !prev)}
            aria-expanded={showFiltersPanel}
            aria-label="Toggle filters"
            className={`relative h-[46px] px-3.5 shrink-0 rounded-full border inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
              showFiltersPanel || activeFiltersCount > 0
                ? 'bg-[#2060E8]/20 border-[#2860E8] text-[#F0F0F0]'
                : 'bg-[#14151B] border-[#282828] text-[#8E8E8E] hover:text-[#F0F0F0]'
            }`}
          >
            <ListFilter className="w-4 h-4" />
            <span>Filters</span>
            {activeFiltersCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#2060E8] text-[10px] font-mono font-semibold text-[#F0F0F0] inline-flex items-center justify-center tabular-nums">
                {activeFiltersCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-[46px] h-[46px] shrink-0 rounded-full bg-[#14151B] border border-[#282828] flex items-center justify-center text-[#8E8E8E] hover:text-[#F0F0F0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Expandable Unified Filters Panel */}
        {showFiltersPanel && (
          <div className="bg-[#101116] border border-[#282828] rounded-2xl p-3.5 space-y-3.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Campaign layout"
                className="inline-flex items-center gap-1 p-0.5 bg-[#14151B] border border-[#282828] rounded-full"
              >
                <button
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, feedView: 'list' })}
                  aria-pressed={filters.feedView === 'list'}
                  className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                    filters.feedView === 'list'
                      ? 'bg-[#2060E8] text-[#F0F0F0]'
                      : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                  }`}
                >
                  <LayoutList className="w-3 h-3" />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, feedView: 'card' })}
                  aria-pressed={filters.feedView === 'card'}
                  className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                    filters.feedView === 'card'
                      ? 'bg-[#2060E8] text-[#F0F0F0]'
                      : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>Cards</span>
                </button>
              </div>

              {(activeFiltersCount > 0 || filters.search.trim().length > 0) && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-xs font-medium text-[#4D85FF] hover:text-[#F0F0F0] transition-colors cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Platform Row */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#8E8E8E]">Platform</span>
              <div className="flex items-center gap-1.5">
                {PLATFORM_OPTIONS.map((plat) => {
                  const selected = filters.platform === plat;
                  return (
                    <button
                      key={plat}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          platform: selected ? 'All' : plat,
                        })
                      }
                      aria-label={`Filter by ${plat}`}
                      aria-pressed={selected}
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#2060E8] text-[#F0F0F0] ring-2 ring-[#2860E8]/50 scale-105'
                          : 'bg-[#1A1C24] text-[#F0F0F0] border border-[#282828] hover:border-[#2860E8]'
                      }`}
                    >
                      <PlatformMark platform={plat} className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Label Row */}
            <div className="flex flex-wrap gap-1.5">
              {LABEL_OPTIONS.map((opt) => {
                const selected = filters.category === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        category: selected ? 'All' : opt.value,
                      })
                    }
                    aria-pressed={selected}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#2060E8] text-[#F0F0F0] border-[#2060E8]'
                        : 'bg-[#14151B] text-[#F0F0F0] border-[#282828] hover:border-[#2860E8]'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{opt.value}</span>
                  </button>
                );
              })}
            </div>

            {/* Budget + Sort */}
            <div className="flex flex-wrap gap-1.5">
              {BUDGET_OPTIONS.map((opt) => {
                const selected = filters.budget === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        budget: selected ? 'All' : opt.value,
                      })
                    }
                    aria-pressed={selected}
                    className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#2060E8] text-[#F0F0F0] border-[#2060E8]'
                        : 'bg-[#14151B] text-[#8E8E8E] border-[#282828] hover:text-[#F0F0F0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}

              {SORT_OPTIONS.map((opt) => {
                const selected = filters.sortBy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, sortBy: opt.value })}
                    aria-pressed={selected}
                    className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/15 text-[#F0F0F0] border-white/25'
                        : 'bg-[#14151B] text-[#8E8E8E] border-[#282828] hover:text-[#F0F0F0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Live Filtered Results */}
        <div className="overflow-y-auto space-y-2 pr-0.5 flex-1 min-h-0">
          {filteredCampaigns.slice(0, 10).map((cmp) => (
            <button
              key={cmp.id}
              type="button"
              onClick={() => onSelectCampaign(cmp.id)}
              className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-[#101116] hover:bg-[#171922] border border-[#282828] hover:border-[#2860E8]/60 text-left transition-colors cursor-pointer"
            >
              <CampaignImage
                src={cmp.imageUrl}
                alt={cmp.title}
                brandName={cmp.brandName}
                platform={cmp.platform}
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#282828]"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#F0F0F0] truncate">{cmp.title}</p>
                <div className="flex items-center gap-1.5 text-xs text-[#8E8E8E] mt-0.5">
                  <PlatformMark platform={cmp.platform} className="w-3 h-3 shrink-0" />
                  <span className="truncate">{cmp.brandName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#4D85FF] tabular-nums">
                    {formatCurrency(cmp.rewardAmount)}
                  </span>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#686868] shrink-0" />
            </button>
          ))}

          {filteredCampaigns.length === 0 && (
            <p className="text-center text-xs text-[#686868] py-8">
              No campaigns match your selected filters.
            </p>
          )}
        </div>

        {/* Apply to Discover CTA */}
        <button
          type="button"
          onClick={onApplyToDiscover}
          className="w-full min-h-[46px] px-5 py-2.5 rounded-full bg-[#2060E8] hover:bg-[#2860E8] text-xs sm:text-sm font-semibold text-[#F0F0F0] transition-colors shrink-0 cursor-pointer"
        >
          Show {filteredCampaigns.length} {filteredCampaigns.length === 1 ? 'campaign' : 'campaigns'} in Discover
        </button>
      </div>
    </div>
  );
}
