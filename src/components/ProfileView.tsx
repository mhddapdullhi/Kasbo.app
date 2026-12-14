import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Shield,
  X,
} from 'lucide-react';
import type {
  CreatorProfile,
  PaymentMethod,
  SocialAccount,
  SocialPlatform,
  SupportTicket,
} from '../shared/types';
import { PlatformMark } from './PlatformIcon';

export type ProfileTabKey =
  | 'profile'
  | 'accounts'
  | 'socials'
  | 'notifications';

interface ProfileViewProps {
  profile: CreatorProfile;
  socialAccounts: SocialAccount[];
  paymentMethods: PaymentMethod[];
  supportTickets: SupportTicket[];
  activeSubTab: ProfileTabKey;
  onChangeSubTab: (tab: ProfileTabKey) => void;
  onUpdateProfile: (patch: Partial<CreatorProfile>) => Promise<void>;
  onConnectSocial: (
    platform: SocialPlatform,
    payload: { handle: string; profileUrl: string; followers: number }
  ) => Promise<void>;
  onDisconnectSocial: (platform: SocialPlatform) => Promise<void>;
  onAddPaymentMethod: (payload: {
    gateway: PaymentMethod['gateway'];
    label: string;
    accountLast4: string;
    institution: string;
  }) => Promise<void>;
  onSetDefaultPaymentMethod: (id: string) => Promise<void>;
  onRemovePaymentMethod: (id: string) => Promise<void>;
  onSubmitSupportTicket: (payload: { subject: string; category: string; message: string }) => Promise<void>;
  onOpenDesignGallery: () => void;
  isGuest?: boolean;
  onSignIn?: () => void;
  onSignOut?: () => void;
}

const LANGUAGES = ['English', 'Somali', 'Arabic', 'Spanish', 'French'];

async function resizeAvatarDataUrl(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported image format.'));
    el.src = rawUrl;
  });

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;

  const minSide = Math.min(img.width, img.height);
  const sx = Math.max(0, (img.width - minSide) / 2);
  const sy = Math.max(0, (img.height - minSide) / 2);
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function ProfileView({
  profile,
  socialAccounts,
  activeSubTab,
  onChangeSubTab,
  onUpdateProfile,
  onConnectSocial,
  onDisconnectSocial,
  isGuest = false,
  onSignIn,
  onSignOut,
}: ProfileViewProps) {
  const normalizedTab: 'profile' | 'accounts' | 'notifications' =
    activeSubTab === 'socials' || activeSubTab === 'accounts'
      ? 'accounts'
      : activeSubTab === 'notifications'
        ? 'notifications'
        : 'profile';

  const [bio, setBio] = useState(profile.bio ?? '');
  const [language, setLanguage] = useState(profile.language ?? 'English');
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [showLeaderboard, setShowLeaderboard] = useState(profile.showOnPublicLeaderboards ?? true);

  const [savingProfile, setSavingProfile] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Social account connect modal state
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [connectingPlatform, setConnectingPlatform] = useState<SocialPlatform>('TikTok');
  const [socialHandleInput, setSocialHandleInput] = useState('@mayalin.creates');
  const [socialFollowersInput, setSocialFollowersInput] = useState('24500');
  const [savingSocial, setSavingSocial] = useState(false);
  const [disconnectingPlatform, setDisconnectingPlatform] = useState<SocialPlatform | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setBio(profile.bio ?? '');
    setLanguage(profile.language ?? 'English');
    setAvatarUrl(profile.avatarUrl);
    setShowLeaderboard(profile.showOnPublicLeaderboards ?? true);
  }, [profile.bio, profile.language, profile.avatarUrl, profile.showOnPublicLeaderboards]);

  const usernameDisplay = profile.handle.replace(/^@/, '') || profile.name.toLowerCase().replace(/\s+/g, '');
  const isProfileDirty =
    bio !== (profile.bio ?? '') ||
    language !== (profile.language ?? 'English') ||
    avatarUrl !== profile.avatarUrl;

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    if (file.size > 100 * 1024 * 1024) {
      setErrorMsg('Please choose an image smaller than 100MB.');
      return;
    }
    try {
      const resized = await resizeAvatarDataUrl(file);
      setAvatarUrl(resized);
      await onUpdateProfile({ avatarUrl: resized });
      setStatusMsg('Profile photo updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onUpdateProfile({
        bio: bio.slice(0, 300),
        language,
        avatarUrl,
      });
      setStatusMsg('Changes saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleLeaderboard = async () => {
    const next = !showLeaderboard;
    setShowLeaderboard(next);
    setErrorMsg(null);
    try {
      await onUpdateProfile({ showOnPublicLeaderboards: next });
    } catch (err) {
      setShowLeaderboard(!next);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update leaderboard visibility.');
    }
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectingPlatform) return;
    setSavingSocial(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const clean = socialHandleInput.trim().replace(/^@/, '');
      if (!clean) {
        throw new Error('Please enter a valid handle or channel name.');
      }
      const baseMap: Record<SocialPlatform, string> = {
        TikTok: `https://tiktok.com/@${clean}`,
        Instagram: `https://instagram.com/${clean}`,
        YouTube: `https://youtube.com/@${clean}`,
        Facebook: `https://facebook.com/${clean}`,
      };
      await onConnectSocial(connectingPlatform, {
        handle:
          connectingPlatform === 'YouTube' || connectingPlatform === 'Facebook'
            ? socialHandleInput.trim()
            : `@${clean}`,
        profileUrl: baseMap[connectingPlatform],
        followers: Math.max(500, Number(socialFollowersInput) || 15000),
      });
      setStatusMsg(`${connectingPlatform} account connected.`);
      setShowAddAccountModal(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to connect account.');
    } finally {
      setSavingSocial(false);
    }
  };

  const handleDisconnect = async (platform: SocialPlatform) => {
    setDisconnectingPlatform(platform);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onDisconnectSocial(platform);
      setStatusMsg(`${platform} account disconnected.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to disconnect account.');
    } finally {
      setDisconnectingPlatform(null);
    }
  };

  const connectedAccounts = socialAccounts.filter((s) => s.connected);

  const openAddAccountModal = (preferredPlatform?: SocialPlatform) => {
    const firstUnlinked = socialAccounts.find((s) => !s.connected)?.platform ?? 'TikTok';
    const nextPlatform = preferredPlatform ?? firstUnlinked;
    setErrorMsg(null);
    setStatusMsg(null);
    setConnectingPlatform(nextPlatform);
    setSocialHandleInput(
      nextPlatform === 'YouTube' || nextPlatform === 'Facebook' ? profile.name : profile.handle
    );
    setSocialFollowersInput('24500');
    setShowAddAccountModal(true);
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F0F0F0]">
            Settings
          </h1>
          {profile.role && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#101010] border border-[#282828] text-[11px] font-medium uppercase tracking-wider text-[#8E8E8E]">
              {profile.role}
            </span>
          )}
        </div>

        {isGuest && onSignIn ? (
          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#2060E8] hover:bg-[#2860E8] text-xs font-semibold text-[#F0F0F0] transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sync Account</span>
          </button>
        ) : (
          onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#080808] border border-[#282828] hover:border-red-500/60 text-xs font-medium text-[#8E8E8E] hover:text-red-300 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          )
        )}
      </div>

      {/* 3-Tab Pill Segment Control: Profile | Accounts | Notifications */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="inline-flex items-center p-1 rounded-full bg-[#080808] border border-[#282828] max-w-full overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {(
          [
            { key: 'profile', label: 'Profile' },
            { key: 'accounts', label: 'Accounts' },
            { key: 'notifications', label: 'Notifications' },
          ] as const
        ).map((tab) => {
          const active = normalizedTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStatusMsg(null);
                setErrorMsg(null);
                onChangeSubTab(tab.key);
              }}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 sm:px-5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#282828] text-[#F0F0F0]'
                  : 'text-[#686868] hover:text-[#F0F0F0]'
              }`}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inline Feedback Banners */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-red-950/60 border border-red-800/70 text-xs sm:text-sm text-red-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/50 border border-emerald-800/60 text-xs sm:text-sm text-emerald-200 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* TAB 1: PROFILE */}
      {normalizedTab === 'profile' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveProfile}
            className="bg-[#080808] border border-[#282828] rounded-3xl p-5 sm:p-6 space-y-5"
          >
            {/* Avatar + Username + Upload photo */}
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <img
                  src={avatarUrl}
                  alt={profile.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-18 sm:h-18 rounded-full object-cover border border-[#282828] bg-[#101010]"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Edit profile photo"
                  className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#F0F0F0] text-[#080808] border-2 border-[#080808] flex items-center justify-center shadow hover:scale-105 transition-transform cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="min-w-0 space-y-1.5">
                <p className="font-display text-base font-semibold text-[#F0F0F0] truncate">
                  {usernameDisplay}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[34px] px-4 py-1.5 rounded-full bg-[#101010] border border-[#282828] hover:border-[#2860E8] text-xs font-medium text-[#F0F0F0] transition-colors cursor-pointer"
                  >
                    Upload photo
                  </button>
                </div>
                <p className="text-[11px] text-[#686868]">Any image, up to 100MB</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />
              </div>
            </div>

            {/* Username (Locked / Synced) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#686868]">Username</label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  readOnly
                  value={usernameDisplay}
                  aria-label="Username"
                  className="w-full min-h-[46px] pl-4 pr-10 py-2.5 text-sm bg-[#101010] border border-[#282828] rounded-2xl text-[#686868] focus:outline-none cursor-default"
                />
                <Lock className="w-4 h-4 text-[#686868] absolute right-3.5 pointer-events-none" />
              </div>
              <p className="text-[11px] text-[#686868]">Synced from your Cadence account</p>
            </div>

            {/* Email (Locked) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#686868]">Email</label>
              <div className="relative flex items-center">
                <input
                  type="email"
                  readOnly
                  value={profile.email}
                  aria-label="Email"
                  className="w-full min-h-[46px] pl-4 pr-10 py-2.5 text-sm bg-[#101010] border border-[#282828] rounded-2xl text-[#686868] focus:outline-none cursor-default"
                />
                <Lock className="w-4 h-4 text-[#686868] absolute right-3.5 pointer-events-none" />
              </div>
            </div>

            {/* Bio with 0/300 counter */}
            <div className="space-y-1.5">
              <label htmlFor="profile-bio" className="block text-xs font-medium text-[#686868]">
                Bio
              </label>
              <div className="relative">
                <textarea
                  id="profile-bio"
                  rows={4}
                  maxLength={300}
                  value={bio}
                  onChange={(e) => setBio(e.target.value.slice(0, 300))}
                  placeholder="Tell brands about your editing style and audience..."
                  className="w-full px-4 py-3 pb-7 text-sm bg-[#101010] border border-[#282828] rounded-2xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8] resize-none"
                />
                <span className="absolute right-3.5 bottom-2.5 font-mono text-[11px] text-[#686868] tabular-nums pointer-events-none">
                  {bio.length}/300
                </span>
              </div>
            </div>

            {/* Language Select */}
            <div className="space-y-1.5">
              <label htmlFor="profile-language" className="block text-xs font-medium text-[#686868]">
                Language
              </label>
              <div className="relative">
                <select
                  id="profile-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full min-h-[46px] appearance-none pl-4 pr-10 py-2.5 text-sm bg-[#101010] border border-[#282828] rounded-2xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8] cursor-pointer"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#686868] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Footer: Delete my account + Save changes */}
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="text-xs font-medium text-[#686868] hover:text-red-400 underline underline-offset-4 transition-colors cursor-pointer"
              >
                Delete my account
              </button>

              <button
                type="submit"
                disabled={savingProfile || !isProfileDirty}
                className={`min-h-[42px] px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors ${
                  isProfileDirty
                    ? 'bg-[#2060E8] hover:bg-[#2860E8] text-[#F0F0F0] cursor-pointer'
                    : 'bg-[#101010] border border-[#282828] text-[#686868] cursor-not-allowed'
                }`}
              >
                {savingProfile ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>

          {/* Show me on public leaderboards Card */}
          <div className="bg-[#080808] border border-[#282828] rounded-3xl p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-semibold text-[#F0F0F0]">
                Show me on public leaderboards
              </p>
              <p className="mt-1 text-xs text-[#686868] leading-relaxed">
                Your name, photo and earnings can appear on leaderboards anyone can see. Turn this
                off to show only your rank.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={showLeaderboard}
              aria-label="Show me on public leaderboards"
              onClick={handleToggleLeaderboard}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                showLeaderboard ? 'bg-[#2060E8]' : 'bg-[#282828]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-[#F0F0F0] transition-transform ${
                  showLeaderboard ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: ACCOUNTS (Social Accounts) */}
      {normalizedTab === 'accounts' && (
        <div className="space-y-5 pt-1">
          {/* Centered Social Accounts Header + Full-Width Add Account CTA */}
          <div className="text-center space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F0F0F0]">
              Social Accounts
            </h2>
            <p className="text-sm text-[#8E8E8E]">
              Connect and verify your accounts
            </p>
          </div>

          <button
            type="button"
            onClick={() => openAddAccountModal()}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#2060E8] hover:bg-[#2860E8] text-sm font-semibold text-[#F0F0F0] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.25]" />
            <span>Add Account</span>
          </button>

          {connectedAccounts.length === 0 ? (
            <section className="bg-[#080808] border border-[#282828] rounded-2xl px-6 py-10 sm:py-12 text-center flex flex-col items-center">
              <div className="w-14 h-14 rounded-full bg-[#1C1A19] border border-[#282828] flex items-center justify-center text-[#8E8E8E] mb-4">
                <Shield className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#F0F0F0]">
                No Accounts Connected
              </h3>
              <p className="mt-1.5 max-w-xs text-xs sm:text-sm text-[#8E8E8E] leading-relaxed">
                Connect your social media accounts to start earning from your content.
              </p>
              <button
                type="button"
                onClick={() => openAddAccountModal()}
                className="mt-6 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2060E8] hover:bg-[#2860E8] text-sm font-semibold text-[#F0F0F0] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.25]" />
                <span>Add Your First Account</span>
              </button>
            </section>
          ) : (
            <section className="space-y-2.5">
              {connectedAccounts.map((acc) => {
                const isDisconnecting = disconnectingPlatform === acc.platform;
                return (
                  <div
                    key={acc.platform}
                    className="rounded-2xl bg-[#080808] border border-[#282828] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#101010] border border-[#282828] flex items-center justify-center text-[#F0F0F0] shrink-0">
                        <PlatformMark platform={acc.platform} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[#F0F0F0]">{acc.platform}</p>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            Verified
                          </span>
                        </div>
                        <p className="text-xs text-[#686868] truncate tabular-nums">
                          {acc.handle} · {acc.followers.toLocaleString()} followers
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={acc.profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${acc.platform} channel`}
                        className="w-9 h-9 rounded-full bg-[#101010] border border-[#282828] hover:border-[#2860E8] flex items-center justify-center text-[#F0F0F0] transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        disabled={isDisconnecting}
                        onClick={() => handleDisconnect(acc.platform)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-medium text-red-300 bg-red-950/40 border border-red-900/50 hover:bg-red-950/70 transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {isDisconnecting ? 'Removing...' : 'Disconnect'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}

      {/* TAB 3: NOTIFICATIONS (Emails section, excluding Support chat replies) */}
      {normalizedTab === 'notifications' && (
        <div className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F0F0F0]">Emails</h2>
            <p className="mt-1 text-xs sm:text-sm text-[#686868] leading-relaxed">
              Choose which emails you get. Sign-in codes and payment emails always send.
            </p>
          </div>

          <div className="space-y-3">
            {(
              [
                {
                  key: 'submissionStatus',
                  title: 'Clip reviews',
                  desc: 'When a brand approves or rejects one of your clips.',
                },
                {
                  key: 'walletPayouts',
                  title: 'Payout credits',
                  desc: 'When campaign rewards settle or withdrawals finish processing.',
                },
                {
                  key: 'campaignInvites',
                  title: 'New campaigns',
                  desc: 'When new brand campaigns match your linked social accounts.',
                },
              ] as const
            ).map((item) => {
              const enabled = profile.notificationPrefs[item.key];
              return (
                <div
                  key={item.key}
                  className="bg-[#080808] border border-[#282828] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-semibold text-[#F0F0F0]">{item.title}</p>
                    <p className="mt-0.5 text-xs text-[#686868] leading-relaxed">{item.desc}</p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={item.title}
                    onClick={() =>
                      onUpdateProfile({
                        notificationPrefs: {
                          ...profile.notificationPrefs,
                          [item.key]: !enabled,
                        },
                      })
                    }
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      enabled ? 'bg-[#2060E8]' : 'bg-[#282828]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-[#F0F0F0] transition-transform ${
                        enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add Social Account Modal */}
      {showAddAccountModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Connect social account"
          onClick={() => setShowAddAccountModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-3xl w-full max-w-md p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F0F0F0]">
                  Add Social Account
                </h3>
                <p className="text-xs text-[#686868] mt-0.5">
                  Choose a platform and verify your creator handle.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddAccountModal(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-[#101010] border border-[#282828] flex items-center justify-center text-[#686868] hover:text-[#F0F0F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {socialAccounts.map((acc) => {
                const selected = connectingPlatform === acc.platform;
                return (
                  <button
                    key={acc.platform}
                    type="button"
                    onClick={() => {
                      setConnectingPlatform(acc.platform);
                      setSocialHandleInput(
                        acc.connected
                          ? acc.handle
                          : acc.platform === 'YouTube' || acc.platform === 'Facebook'
                            ? profile.name
                            : profile.handle
                      );
                      setSocialFollowersInput(
                        acc.connected && acc.followers > 0 ? String(acc.followers) : '24500'
                      );
                    }}
                    className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#101010] border-[#2860E8] text-[#F0F0F0]'
                        : 'bg-[#101010] border-[#282828] text-[#8E8E8E] hover:text-[#F0F0F0]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <PlatformMark platform={acc.platform} className="w-4 h-4 shrink-0" />
                      <span className="text-xs font-semibold truncate">{acc.platform}</span>
                    </span>
                    {acc.connected && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleConnectSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#686868] mb-1">
                  {connectingPlatform} Handle
                </label>
                <input
                  type="text"
                  required
                  value={socialHandleInput}
                  onChange={(e) => setSocialHandleInput(e.target.value)}
                  placeholder="@yourhandle"
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686868] mb-1">
                  Followers
                </label>
                <input
                  type="number"
                  min={500}
                  required
                  value={socialFollowersInput}
                  onChange={(e) => setSocialFollowersInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] tabular-nums focus:outline-none focus:border-[#2860E8]"
                />
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddAccountModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#101010] border border-[#282828] text-xs font-medium text-[#F0F0F0] hover:border-[#686868] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSocial}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#2060E8] hover:bg-[#2860E8] text-xs sm:text-sm font-semibold text-[#F0F0F0] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {savingSocial ? 'Connecting...' : `Connect ${connectingPlatform}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Sheet */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete account confirmation"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-[#F0F0F0]">Delete account?</h3>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                aria-label="Close confirmation"
                className="w-8 h-8 rounded-full bg-[#101010] border border-[#282828] flex items-center justify-center text-[#686868] hover:text-[#F0F0F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#686868] leading-relaxed">
              Account deletion clears your creator profile and disconnects linked platforms. Withdraw
              any available balance before requesting permanent removal.
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setStatusMsg('Account deletion request is paused while you have an active workspace.');
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-full bg-red-600/80 hover:bg-red-600 text-xs sm:text-sm font-semibold text-[#F0F0F0] transition-colors cursor-pointer"
              >
                Request account deletion
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#101010] border border-[#282828] text-xs sm:text-sm font-medium text-[#F0F0F0] hover:border-[#2860E8] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
