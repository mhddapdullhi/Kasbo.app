import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  PlusCircle,
  ShieldCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BrandRegistration,
  Campaign,
  CampaignStatus,
  CreatorActivity,
  CreatorRegistration,
  PayoutRequest,
  SocialPlatform,
} from '../shared/types';
import { PlatformMark, StatusText, formatCurrency, formatDate } from './PlatformIcon';

interface BrandPortalDrawerProps {
  isAdmin: boolean;
  isBrand: boolean;
  campaigns: Campaign[];
  activities: CreatorActivity[];
  payouts: PayoutRequest[];
  creators: CreatorRegistration[];
  brands: BrandRegistration[];
  onClose: () => void;
  onReviewAction: (
    activityId: string,
    action: 'start_review' | 'approve' | 'reject' | 'complete',
    feedback?: string
  ) => Promise<void>;
  onCreateCampaign: (payload: {
    brandName: string;
    brandCategory: string;
    title: string;
    platform: SocialPlatform;
    rewardAmount: number;
    deliverablesRequired: number;
    deadline: string;
    verificationRequired: boolean;
    contentRequirement: string;
    rules: string[];
  }) => Promise<void>;
  onApproveCampaign: (campaignId: string, status: CampaignStatus) => Promise<void>;
  onUpdatePayoutStatus: (payout: PayoutRequest, status: 'Completed' | 'Failed') => Promise<void>;
  onUpdateBrandStatus: (brandId: string, status: 'active' | 'rejected') => Promise<void>;
}

export function BrandPortalDrawer({
  isAdmin,
  isBrand,
  campaigns,
  activities,
  payouts,
  creators,
  brands,
  onClose,
  onReviewAction,
  onCreateCampaign,
  onApproveCampaign,
  onUpdatePayoutStatus,
  onUpdateBrandStatus,
}: BrandPortalDrawerProps) {
  const [tab, setTab] = useState<'review' | 'campaigns' | 'payouts' | 'directory' | 'create'>(
    isAdmin ? 'review' : 'create'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create campaign form
  const [brandName, setBrandName] = useState('');
  const [brandCategory, setBrandCategory] = useState('Creator Gear');
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('TikTok');
  const [rewardAmount, setRewardAmount] = useState('550');
  const [deliverablesRequired, setDeliverablesRequired] = useState('1');
  const [deadline, setDeadline] = useState('2026-12-30');
  const [verificationRequired, setVerificationRequired] = useState(true);
  const [contentRequirement, setContentRequirement] = useState('');
  const [rulesText, setRulesText] = useState(
    'Film in natural studio lighting\nShow product clearly in opening 3 seconds\nInclude brand disclosure tag'
  );
  const [creating, setCreating] = useState(false);

  const reviewable = activities.filter((a) => a.status !== 'Active' || a.deliverables.length > 0);
  const pendingCampaigns = campaigns.filter((c) => c.status === 'Pending Approval');
  const pendingPayouts = payouts.filter((p) => p.status === 'Pending' || p.status === 'Processing');

  const handleAction = async (
    activityId: string,
    action: 'start_review' | 'approve' | 'reject' | 'complete'
  ) => {
    if (!isAdmin) return;
    setBusyId(activityId);
    setNotice(null);
    setErrorMsg(null);
    try {
      await onReviewAction(activityId, action, feedbackMap[activityId]);
      setNotice('Submission review synced to Firestore in real time.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save review decision.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      await onCreateCampaign({
        brandName: brandName.trim(),
        brandCategory: brandCategory.trim(),
        title: title.trim(),
        platform,
        rewardAmount: Number(rewardAmount) || 400,
        deliverablesRequired: Number(deliverablesRequired) || 1,
        deadline,
        verificationRequired,
        contentRequirement: contentRequirement.trim(),
        rules: rulesText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
      });
      setBrandName('');
      setTitle('');
      setContentRequirement('');
      setNotice(
        isAdmin
          ? 'New campaign published live to Discover.'
          : 'Campaign submitted for Admin approval.'
      );
      setTab(isAdmin ? 'campaigns' : 'create');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create campaign.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brand-portal-title"
    >
      <div className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#282828]" />
        </div>

        <div className="sticky top-0 z-10 bg-[#080808]/95 backdrop-blur-md border-b border-[#282828] px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2 id="brand-portal-title" className="font-display text-base font-semibold text-[#F0F0F0]">
              {isAdmin ? 'Admin & Brand Control Desk' : 'Brand Campaign Desk'}
            </h2>
            <p className="text-xs text-[#686868]">
              {isAdmin
                ? 'Approve campaigns, creator video submissions, payouts, and brand registrations'
                : 'Submit new campaigns for Admin approval'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Brand & Admin Desk"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#F0F0F0] bg-[#282828] hover:bg-[#2060E8] rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#101010] border border-[#282828] rounded-xl w-fit">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setTab('review')}
                  className={`min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    tab === 'review' ? 'bg-[#2060E8] text-[#F0F0F0]' : 'text-[#686868] hover:text-[#F0F0F0]'
                  }`}
                >
                  Submissions ({reviewable.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('campaigns')}
                  className={`min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    tab === 'campaigns' ? 'bg-[#2060E8] text-[#F0F0F0]' : 'text-[#686868] hover:text-[#F0F0F0]'
                  }`}
                >
                  Campaigns ({pendingCampaigns.length} pending)
                </button>
                <button
                  type="button"
                  onClick={() => setTab('payouts')}
                  className={`min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    tab === 'payouts' ? 'bg-[#2060E8] text-[#F0F0F0]' : 'text-[#686868] hover:text-[#F0F0F0]'
                  }`}
                >
                  Payouts ({pendingPayouts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('directory')}
                  className={`min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    tab === 'directory' ? 'bg-[#2060E8] text-[#F0F0F0]' : 'text-[#686868] hover:text-[#F0F0F0]'
                  }`}
                >
                  Creators &amp; Brands ({creators.length + brands.length})
                </button>
              </>
            )}

            {(isAdmin || isBrand) && (
              <button
                type="button"
                onClick={() => setTab('create')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  tab === 'create' ? 'bg-[#2060E8] text-[#F0F0F0]' : 'text-[#686868] hover:text-[#F0F0F0]'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Create Campaign
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-800/60 text-xs text-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {notice && (
            <div className="p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-800/60 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {!isAdmin && !isBrand && (
            <div className="p-6 rounded-2xl bg-[#101010] border border-[#282828] text-sm text-[#8E8E8E]">
              Only verified Admins can approve campaigns, video submissions, and payouts.
            </div>
          )}

          {isAdmin && tab === 'review' && (
            <div className="space-y-4">
              {reviewable.length === 0 ? (
                <div className="p-8 text-center bg-[#101010] border border-[#282828] rounded-2xl text-sm text-[#686868]">
                  No creator submissions waiting for review yet.
                </div>
              ) : (
                reviewable.map((act) => {
                  const cmp = campaigns.find((c) => c.id === act.campaignId);
                  if (!cmp) return null;
                  const latestDel = act.deliverables[act.deliverables.length - 1];
                  const isBusy = busyId === act.id;

                  return (
                    <div
                      key={act.id}
                      className="p-5 bg-[#101010] border border-[#282828] rounded-2xl space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#686868]">
                            <span className="font-semibold text-[#F0F0F0]">{cmp.brandName}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-[#F0F0F0]">
                              <PlatformMark platform={cmp.platform} className="w-3.5 h-3.5" />
                              {cmp.platform}
                            </span>
                            {act.creatorName && (
                              <>
                                <span>·</span>
                                <span className="text-[#8E8E8E]">
                                  {act.creatorName} ({act.creatorHandle || ''})
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <StatusText status={act.status} />
                          </div>
                          <h3 className="mt-1 font-display text-base font-semibold text-[#F0F0F0]">{cmp.title}</h3>
                        </div>
                        <span className="font-mono text-base font-semibold text-[#F0F0F0] tabular-nums">
                          {formatCurrency(cmp.rewardAmount)}
                        </span>
                      </div>

                      {latestDel && (
                        <div className="p-3.5 rounded-xl bg-[#080808] border border-[#282828] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-[#F0F0F0] truncate">{latestDel.title}</p>
                            <p className="text-[#686868] mt-0.5 line-clamp-1">{latestDel.caption}</p>
                            <p className="text-[#686868] mt-0.5 font-mono">
                              Submitted {formatDate(latestDel.submittedAt)} · {act.deliverables.length}/{cmp.deliverablesRequired} deliverables
                            </p>
                          </div>
                          <a
                            href={latestDel.mediaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#2860E8] hover:text-[#2060E8] shrink-0"
                          >
                            Inspect Link
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}

                      {(act.status === 'Submitted' || act.status === 'Under Review') && (
                        <div className="space-y-3">
                          <input
                            type="text"
                            value={feedbackMap[act.id] || ''}
                            onChange={(e) =>
                              setFeedbackMap((prev) => ({ ...prev, [act.id]: e.target.value }))
                            }
                            placeholder="Optional reviewer note or revision feedback..."
                            className="w-full min-h-[42px] px-3 py-2 text-xs bg-[#080808] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            {act.status === 'Submitted' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleAction(act.id, 'start_review')}
                                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-200 bg-amber-950/50 border border-amber-800/60 hover:bg-amber-900/50 rounded-xl cursor-pointer"
                              >
                                <Clock className="w-3.5 h-3.5" />
                                Begin Review
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(act.id, 'approve')}
                              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F0F0F0] bg-emerald-600 hover:bg-emerald-500 rounded-xl cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve &amp; Credit Wallet
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(act.id, 'reject')}
                              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-200 bg-red-950/50 border border-red-800/60 hover:bg-red-900/50 rounded-xl cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Request Revision
                            </button>
                          </div>
                        </div>
                      )}

                      {act.status === 'Approved' && (
                        <div className="flex items-center justify-between pt-2">
                          <span className="text-xs text-emerald-400">
                            Reward credited to creator Wallet.
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(act.id, 'complete')}
                            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Mark Completed
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {isAdmin && tab === 'campaigns' && (
            <div className="space-y-3">
              {campaigns.map((cmp) => (
                <div
                  key={cmp.id}
                  className="p-4 bg-[#101010] border border-[#282828] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#686868]">
                      <span className="font-semibold text-[#F0F0F0]">{cmp.brandName}</span>
                      <span>·</span>
                      <span>{cmp.platform}</span>
                      <span>·</span>
                      <span
                        className={
                          cmp.status === 'Active'
                            ? 'text-emerald-400'
                            : cmp.status === 'Pending Approval'
                              ? 'text-amber-400'
                              : 'text-[#8E8E8E]'
                        }
                      >
                        {cmp.status || 'Active'}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#F0F0F0] truncate mt-0.5">{cmp.title}</p>
                    <p className="text-xs text-[#686868] font-mono">
                      {formatCurrency(cmp.rewardAmount)} · {cmp.filledSlots}/{cmp.totalSlots} slots
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {cmp.status !== 'Active' && (
                      <button
                        type="button"
                        disabled={busyId === cmp.id}
                        onClick={async () => {
                          setBusyId(cmp.id);
                          try {
                            await onApproveCampaign(cmp.id, 'Active');
                            setNotice(`Campaign "${cmp.title}" approved & live.`);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-[#F0F0F0] cursor-pointer"
                      >
                        Approve Live
                      </button>
                    )}
                    {cmp.status === 'Active' && (
                      <button
                        type="button"
                        disabled={busyId === cmp.id}
                        onClick={async () => {
                          setBusyId(cmp.id);
                          try {
                            await onApproveCampaign(cmp.id, 'Paused');
                            setNotice(`Campaign "${cmp.title}" paused.`);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#080808] border border-[#282828] hover:border-[#2860E8] text-xs font-medium text-[#F0F0F0] cursor-pointer"
                      >
                        Pause
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {isAdmin && tab === 'payouts' && (
            <div className="space-y-3">
              {payouts.length === 0 ? (
                <div className="p-8 text-center bg-[#101010] border border-[#282828] rounded-2xl text-sm text-[#686868]">
                  No payout withdrawal requests yet.
                </div>
              ) : (
                payouts.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 bg-[#101010] border border-[#282828] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#686868]">
                        <Wallet className="w-3.5 h-3.5 text-[#2860E8]" />
                        <span className="font-semibold text-[#F0F0F0]">
                          {p.creatorName || p.creatorId}
                        </span>
                        <span>·</span>
                        <span>{p.gateway} ({p.maskedAccount || ''})</span>
                      </div>
                      <p className="mt-1 font-mono text-sm font-bold text-[#F0F0F0] tabular-nums">
                        {formatCurrency(p.netAmount)}{' '}
                        <span className="text-xs font-normal text-[#686868]">
                          · Ref {p.referenceCode} · {p.status}
                        </span>
                      </p>
                    </div>

                    {(p.status === 'Pending' || p.status === 'Processing') && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={async () => {
                            setBusyId(p.id);
                            try {
                              await onUpdatePayoutStatus(p, 'Completed');
                              setNotice(`Payout ${p.referenceCode} approved.`);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-[#F0F0F0] cursor-pointer"
                        >
                          Approve Payout
                        </button>
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={async () => {
                            setBusyId(p.id);
                            try {
                              await onUpdatePayoutStatus(p, 'Failed');
                              setNotice(`Payout ${p.referenceCode} declined.`);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-red-950/50 border border-red-800/60 text-xs font-medium text-red-200 cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {isAdmin && tab === 'directory' && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#686868] flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-[#2860E8]" />
                  Registered Brands ({brands.length})
                </h3>
                {brands.length === 0 ? (
                  <p className="text-xs text-[#686868]">No brand registrations yet.</p>
                ) : (
                  brands.map((b) => (
                    <div
                      key={b.uid}
                      className="p-4 bg-[#101010] border border-[#282828] rounded-2xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F0F0F0] truncate">
                          {b.companyName}{' '}
                          <span className="text-xs font-normal text-[#686868]">({b.status})</span>
                        </p>
                        <p className="text-xs text-[#686868] truncate">
                          {b.contactName} · {b.contactEmail}
                        </p>
                      </div>
                      {b.status === 'pending' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onUpdateBrandStatus(b.uid, 'active')}
                            className="min-h-[36px] px-3 py-1 rounded-xl bg-emerald-600 text-xs font-semibold text-[#F0F0F0] cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateBrandStatus(b.uid, 'rejected')}
                            className="min-h-[36px] px-3 py-1 rounded-xl bg-red-950/50 border border-red-800/60 text-xs text-red-200 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#686868] flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-[#2860E8]" />
                  Registered Creators ({creators.length})
                </h3>
                {creators.map((c) => (
                  <div
                    key={c.uid}
                    className="p-4 bg-[#101010] border border-[#282828] rounded-2xl flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F0F0F0] truncate">
                        {c.name} <span className="text-xs font-normal text-[#8E8E8E]">{c.handle}</span>
                      </p>
                      <p className="text-xs text-[#686868] truncate">
                        {c.email} · {c.niche || 'Creator'}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-emerald-400 shrink-0">{c.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(isAdmin || isBrand) && tab === 'create' && (
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#686868] mb-1">Brand Name</label>
                  <input
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="e.g. Polaroid Lab"
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#686868] mb-1">Category</label>
                  <input
                    type="text"
                    value={brandCategory}
                    onChange={(e) => setBrandCategory(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686868] mb-1">Campaign Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Instant Film Creative Workflow Short"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#686868] mb-1">Platform</label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8]"
                  >
                    <option value="TikTok">TikTok</option>
                    <option value="Instagram">Instagram</option>
                    <option value="YouTube">YouTube</option>
                    <option value="Facebook">Facebook</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#686868] mb-1">Reward ($)</label>
                  <input
                    type="number"
                    min={25}
                    required
                    value={rewardAmount}
                    onChange={(e) => setRewardAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#686868] mb-1">Submissions</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    required
                    value={deliverablesRequired}
                    onChange={(e) => setDeliverablesRequired(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#686868] mb-1">Deadline</label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686868] mb-1">Content Requirement</label>
                <textarea
                  rows={2}
                  required
                  value={contentRequirement}
                  onChange={(e) => setContentRequirement(e.target.value)}
                  placeholder="Describe deliverable format, length, and key talking points..."
                  className="w-full px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686868] mb-1">Rules (one per line)</label>
                <textarea
                  rows={3}
                  value={rulesText}
                  onChange={(e) => setRulesText(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#F0F0F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={verificationRequired}
                  onChange={(e) => setVerificationRequired(e.target.checked)}
                  className="accent-[#2060E8]"
                />
                Require verified {platform} account before joining
              </label>

              <button
                type="submit"
                disabled={creating}
                className="w-full min-h-[48px] py-2.5 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors cursor-pointer"
              >
                {creating
                  ? 'Publishing...'
                  : isAdmin
                    ? 'Publish Campaign to Discover'
                    : 'Submit Campaign for Admin Approval'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
