import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { BarChart3, Bell, Compass, ListChecks, Wallet } from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import {
  addPaymentMethodInFirestore,
  adminApproveCampaignInFirestore,
  adminReviewActivityInFirestore,
  adminUpdateBrandStatusInFirestore,
  adminUpdatePayoutStatusInFirestore,
  computeWalletSummary,
  connectSocialAccountInFirestore,
  createCampaignInFirestore,
  createDefaultSocialAccounts,
  disconnectSocialAccountInFirestore,
  isBootstrappedAdminUser,
  joinCampaignInFirestore,
  markAllNotificationsReadInFirestore,
  markNotificationReadInFirestore,
  migrateMarketplaceIfNeeded,
  registerUserProfile,
  removePaymentMethodInFirestore,
  requestWithdrawalInFirestore,
  setDefaultPaymentMethodInFirestore,
  submitDeliverableInFirestore,
  submitSupportTicketInFirestore,
  subscribeToActivities,
  subscribeToAdminCollections,
  subscribeToCampaigns,
  subscribeToNotifications,
  subscribeToPaymentMethods,
  subscribeToSocialAccounts,
  subscribeToSupportTickets,
  subscribeToTransactions,
  subscribeToUserProfile,
  updateUserProfileInFirestore,
} from './services/firestoreMarketplace';
import {
  LEGACY_ACTIVITIES,
  LEGACY_CREATOR_ID,
  LEGACY_NOTIFICATIONS,
  LEGACY_PAYMENT_METHODS,
  LEGACY_PROFILE,
  LEGACY_SUPPORT_TICKETS,
  LEGACY_TRANSACTIONS,
  SEED_CAMPAIGNS,
} from './shared/seedMarketplace';
import type {
  BrandRegistration,
  Campaign,
  CampaignStatus,
  CreatorActivity,
  CreatorProfile,
  CreatorRegistration,
  NavSection,
  NotificationItem,
  PaymentMethod,
  PayoutRequest,
  SocialAccount,
  SocialPlatform,
  SupportTicket,
  VideoSubmission,
  WalletTransaction,
} from './shared/types';
import { AuthOnboardingScreen } from './components/AuthOnboardingScreen';
import { CadenceLogoMark, KasboWordmarkLockup } from './components/CadenceLogo';
import { DiscoverView } from './components/DiscoverView';
import { MyActivityView, type ActivityCampaignFilter } from './components/MyActivityView';
import { AnalyticsView } from './components/AnalyticsView';
import { WalletView } from './components/WalletView';
import { ProfileView, type ProfileTabKey } from './components/ProfileView';
import { CampaignDetailModal } from './components/CampaignDetailModal';
import { BrandPortalDrawer } from './components/BrandPortalDrawer';
import { NotificationCenter } from './components/NotificationCenter';
import { DesignMockupsModal } from './components/DesignMockupsModal';
import { ConnectSocialModal } from './components/ConnectSocialModal';
import { QuickSearchModal, type DiscoverFilterState } from './components/QuickSearchModal';

const ENTERED_APP_KEY = 'cadence_entered_app_v1';
const GUEST_ACTIVITIES_KEY = 'cadence_guest_activities_v1';

function loadLocalGuestActivities(): CreatorActivity[] {
  try {
    const raw = window.localStorage.getItem(GUEST_ACTIVITIES_KEY);
    if (!raw) return LEGACY_ACTIVITIES;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as CreatorActivity[];
    }
    return LEGACY_ACTIVITIES;
  } catch {
    return LEGACY_ACTIVITIES;
  }
}

function saveLocalGuestActivities(items: CreatorActivity[]): void {
  try {
    window.localStorage.setItem(GUEST_ACTIVITIES_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage restrictions
  }
}

function withGuestJoinedSlots(base: Campaign[], acts: CreatorActivity[]): Campaign[] {
  const guestJoinedIds = new Set(
    acts.filter((a) => a.id.startsWith('act_guest_')).map((a) => a.campaignId)
  );
  if (guestJoinedIds.size === 0) return base;
  return base.map((c) =>
    guestJoinedIds.has(c.id) ? { ...c, filledSlots: Math.min(c.totalSlots, c.filledSlots + 1) } : c
  );
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [enteredApp, setEnteredApp] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ENTERED_APP_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [activityFilter, setActivityFilter] = useState<ActivityCampaignFilter>('Active');

  const [campaigns, setCampaigns] = useState<Campaign[]>(() =>
    withGuestJoinedSlots(SEED_CAMPAIGNS, loadLocalGuestActivities())
  );
  const [activities, setActivities] = useState<CreatorActivity[]>(() => loadLocalGuestActivities());
  const [transactions, setTransactions] = useState<WalletTransaction[]>(LEGACY_TRANSACTIONS);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>(LEGACY_PAYMENT_METHODS);
  const [socialAccounts, setSocialAccounts] = useState<SocialAccount[]>(() =>
    createDefaultSocialAccounts(LEGACY_CREATOR_ID)
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>(LEGACY_NOTIFICATIONS);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>(LEGACY_SUPPORT_TICKETS);

  // Admin collections
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [creators, setCreators] = useState<CreatorRegistration[]>([]);
  const [brands, setBrands] = useState<BrandRegistration[]>([]);
  const [_submissions, setSubmissions] = useState<VideoSubmission[]>([]);

  const [activeNav, setActiveNav] = useState<NavSection>('discover');
  const [profileSubTab, setProfileSubTab] = useState<ProfileTabKey>('profile');

  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [showBrandPortal, setShowBrandPortal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showDesignGallery, setShowDesignGallery] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [discoverFilters, setDiscoverFilters] = useState<DiscoverFilterState>({
    search: '',
    platform: 'All',
    category: 'All',
    budget: 'All',
    sortBy: 'newest',
    feedView: 'card',
  });
  const [connectPromptDismissed, setConnectPromptDismissed] = useState(false);
  const [liveToast, setLiveToast] = useState<NotificationItem | null>(null);

  const [autoSigningIn, setAutoSigningIn] = useState(false);
  const [autoRegisterError, setAutoRegisterError] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const migrationStartedRef = useRef<string | null>(null);
  const autoRegisterUidRef = useRef<string | null>(null);

  const showToast = useCallback((item: NotificationItem) => {
    setLiveToast(item);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setLiveToast(null);
    }, 5500);
  }, []);

  // 1. Firebase Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setEnteredApp(true);
        try {
          window.localStorage.setItem(ENTERED_APP_KEY, '1');
        } catch {
          // Ignore storage restrictions
        }
      } else {
        autoRegisterUidRef.current = null;
        setAutoRegisterError(null);
        setAutoSigningIn(false);
        setProfile(LEGACY_PROFILE);
        setProfileLoaded(true);
        const localActs = loadLocalGuestActivities();
        setCampaigns(withGuestJoinedSlots(SEED_CAMPAIGNS, localActs));
        setActivities(localActs);
        setTransactions(LEGACY_TRANSACTIONS);
        setPaymentMethods(LEGACY_PAYMENT_METHODS);
        setSocialAccounts(createDefaultSocialAccounts(LEGACY_CREATOR_ID));
        setNotifications(LEGACY_NOTIFICATIONS);
        setSupportTickets(LEGACY_SUPPORT_TICKETS);
        setPayouts([]);
        setCreators([]);
        setBrands([]);
        setSubmissions([]);
      }
    });
    return () => unsub();
  }, []);

  // 2. Subscribe to current user's profile doc in Firestore
  useEffect(() => {
    if (!firebaseUser) return;
    setProfileLoaded(false);
    const unsub = subscribeToUserProfile(firebaseUser.uid, (nextProfile) => {
      setProfile(nextProfile);
      setProfileLoaded(true);
      if (nextProfile) {
        setAutoRegisterError(null);
        setAutoSigningIn(false);
      }
    });
    return () => unsub();
  }, [firebaseUser]);

  const runAutoRegister = useCallback(async (user: User) => {
    setAutoSigningIn(true);
    setAutoRegisterError(null);

    const pendingRole: 'creator' | 'admin' = isBootstrappedAdminUser(user) ? 'admin' : 'creator';
    const emailLocal = user.email?.split('@')[0] || user.uid.slice(0, 8);
    const derivedName = user.displayName?.trim() || emailLocal || 'Cadence Creator';
    const cleanHandleBase = emailLocal.replace(/[^a-zA-Z0-9._]/g, '') || 'creator';

    try {
      await registerUserProfile(user, {
        role: pendingRole,
        name: derivedName,
        handle: `@${cleanHandleBase}`,
        niche: 'Short-Form Video & UGC',
        location: 'Global',
      });
    } catch (err) {
      setAutoRegisterError(
        err instanceof Error ? err.message : 'Unable to finish signing in. Please try again.'
      );
      setAutoSigningIn(false);
    }
  }, []);

  // Automatically create Firestore user & creator profile after Google sign-in
  useEffect(() => {
    if (!firebaseUser || !profileLoaded || profile) return;
    if (autoRegisterUidRef.current === firebaseUser.uid) return;
    autoRegisterUidRef.current = firebaseUser.uid;
    void runAutoRegister(firebaseUser);
  }, [firebaseUser, profileLoaded, profile, runAutoRegister]);

  const isAdmin = Boolean(
    firebaseUser && (profile?.role === 'admin' || isBootstrappedAdminUser(firebaseUser))
  );
  const isBrand = Boolean(firebaseUser && profile?.role === 'brand');

  // 3. One-time safe non-destructive migration from marketplace.json seed when Admin signs in
  useEffect(() => {
    if (!firebaseUser || !isBootstrappedAdminUser(firebaseUser)) return;
    if (migrationStartedRef.current === firebaseUser.uid) return;
    migrationStartedRef.current = firebaseUser.uid;
    void migrateMarketplaceIfNeeded(firebaseUser).catch((err) => {
      console.error('Marketplace migration warning:', err);
    });
  }, [firebaseUser]);

  // 4. Real-time Firestore subscriptions scoped strictly by user role & uid
  useEffect(() => {
    if (!firebaseUser || !profile) return;

    const uid = firebaseUser.uid;
    setSocialAccounts(createDefaultSocialAccounts(uid));

    const unsubs = [
      subscribeToCampaigns(isAdmin, setCampaigns),
      subscribeToActivities(uid, isAdmin, setActivities),
      subscribeToTransactions(uid, isAdmin, setTransactions),
      subscribeToPaymentMethods(uid, setPaymentMethods),
      subscribeToSocialAccounts(uid, setSocialAccounts),
      subscribeToNotifications(uid, (items, newest) => {
        setNotifications(items);
        if (newest) showToast(newest);
      }),
      subscribeToSupportTickets(uid, isAdmin, setSupportTickets),
      ...subscribeToAdminCollections(isAdmin, {
        onPayouts: setPayouts,
        onCreators: setCreators,
        onBrands: setBrands,
        onSubmissions: setSubmissions,
      }),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, profile?.uid, isAdmin, showToast]);

  const creatorScopedActivities = useMemo(() => {
    if (!firebaseUser || !isAdmin) return activities;
    return activities.filter((a) => !a.creatorId || a.creatorId === firebaseUser.uid);
  }, [activities, firebaseUser, isAdmin]);

  const creatorScopedTransactions = useMemo(() => {
    if (!firebaseUser || !isAdmin) return transactions;
    return transactions.filter((t) => !t.creatorId || t.creatorId === firebaseUser.uid);
  }, [transactions, firebaseUser, isAdmin]);

  const walletSummary = useMemo(
    () => computeWalletSummary(creatorScopedTransactions, creatorScopedActivities),
    [creatorScopedTransactions, creatorScopedActivities]
  );

  const activeProfile = profile ?? LEGACY_PROFILE;

  // Action handlers: live Firestore when signed in, local creator studio state when browsing directly
  const handleJoinCampaign = async (campaignId: string) => {
    const cmp = campaigns.find((c) => c.id === campaignId);
    if (!cmp) throw new Error('Campaign not found.');
    if (!firebaseUser) {
      if (creatorScopedActivities.some((a) => a.campaignId === campaignId)) {
        throw new Error('You have already joined this campaign.');
      }
      const nowIso = new Date().toISOString();
      const nextAct: CreatorActivity = {
        id: `act_guest_${Date.now()}`,
        creatorId: LEGACY_CREATOR_ID,
        creatorName: activeProfile.name,
        creatorHandle: activeProfile.handle,
        campaignId: cmp.id,
        status: 'Active',
        joinedAt: nowIso,
        lastUpdatedAt: nowIso,
        deliverables: [],
        rewardAmount: cmp.rewardAmount,
      };
      setActivities((prev) => {
        const next = [nextAct, ...prev];
        saveLocalGuestActivities(next);
        return next;
      });
      setCampaigns((prev) =>
        prev.map((c) => (c.id === cmp.id ? { ...c, filledSlots: c.filledSlots + 1 } : c))
      );
      setActivityFilter('Active');
      return;
    }
    const joiningProfile = profile ?? activeProfile;
    await joinCampaignInFirestore(firebaseUser.uid, joiningProfile, cmp, creatorScopedActivities);
    setActivityFilter('Active');
  };

  const handleSubmitDeliverable = async (
    activityId: string,
    payload: { title: string; mediaUrl: string; caption: string; format: 'Video' | 'Reel' | 'Short' | 'Post' }
  ) => {
    const act = creatorScopedActivities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found.');
    const cmp = campaigns.find((c) => c.id === act.campaignId);
    if (!cmp) throw new Error('Campaign not found.');

    if (!firebaseUser) {
      const nowIso = new Date().toISOString();
      const newDel = {
        id: `del_${Date.now()}`,
        title: payload.title.trim() || `Deliverable ${act.deliverables.length + 1} · ${cmp.title}`,
        mediaUrl: payload.mediaUrl.trim(),
        platformHandle: activeProfile.handle,
        caption: payload.caption.trim(),
        format: payload.format,
        submittedAt: nowIso,
        status: 'Submitted' as const,
      };
      const nextDeliverables =
        act.status === 'Rejected' ? [newDel] : [...act.deliverables, newDel];
      const nextStatus: CreatorActivity['status'] =
        nextDeliverables.length >= cmp.deliverablesRequired ? 'Submitted' : 'Active';
      setActivities((prev) => {
        const next = prev.map((a) =>
          a.id === act.id
            ? {
                ...a,
                deliverables: nextDeliverables,
                status: nextStatus,
                submittedAt: nowIso,
                lastUpdatedAt: nowIso,
              }
            : a
        );
        saveLocalGuestActivities(next);
        return next;
      });
      return;
    }
    if (!profile) return;
    await submitDeliverableInFirestore(
      firebaseUser.uid,
      profile,
      act,
      cmp,
      socialAccounts,
      creatorScopedTransactions,
      payload
    );
  };

  const handleConnectSocial = async (
    platform: SocialPlatform,
    payload: { handle: string; profileUrl: string; followers: number }
  ) => {
    if (!firebaseUser) {
      setSocialAccounts((prev) =>
        prev.map((acc) =>
          acc.platform === platform
            ? {
                ...acc,
                connected: true,
                verified: true,
                handle: payload.handle,
                profileUrl: payload.profileUrl,
                followers: payload.followers,
                verifiedAt: new Date().toISOString(),
              }
            : acc
        )
      );
      return;
    }
    await connectSocialAccountInFirestore(firebaseUser.uid, platform, payload);
  };

  const handleDisconnectSocial = async (platform: SocialPlatform) => {
    if (!firebaseUser) {
      setSocialAccounts((prev) =>
        prev.map((acc) =>
          acc.platform === platform
            ? { ...acc, connected: false, verified: false, handle: '', profileUrl: '', followers: 0 }
            : acc
        )
      );
      return;
    }
    await disconnectSocialAccountInFirestore(firebaseUser.uid, platform);
  };

  const handleWithdraw = async (payload: { amount: number; paymentMethodId: string }) => {
    if (!firebaseUser) {
      const method = paymentMethods.find((m) => m.id === payload.paymentMethodId);
      if (!method) throw new Error('Please select a verified payout method.');
      const fee = method.gateway === 'Instant Debit' ? Number((payload.amount * 0.015).toFixed(2)) : 0;
      const netAmount = Number((payload.amount - fee).toFixed(2));
      const txn: WalletTransaction = {
        id: `txn_wd_${Date.now()}`,
        creatorId: LEGACY_CREATOR_ID,
        creatorName: activeProfile.name,
        type: 'Withdrawal',
        title: `Payout to ${method.label}`,
        counterparty: `${method.gateway} · ${method.maskedAccount}`,
        status: 'Pending',
        amount: -Number(payload.amount.toFixed(2)),
        fee,
        netAmount,
        referenceCode: `WD-${Math.floor(10000 + Math.random() * 90000)}`,
        paymentMethodId: method.id,
        gateway: method.gateway,
        createdAt: new Date().toISOString(),
      };
      setTransactions((prev) => [txn, ...prev]);
      return txn;
    }
    if (!profile) {
      throw new Error('Profile not ready.');
    }
    return requestWithdrawalInFirestore(
      firebaseUser.uid,
      profile,
      walletSummary,
      creatorScopedActivities,
      paymentMethods,
      payload
    );
  };

  const handleAddPaymentMethod = async (payload: {
    gateway: PaymentMethod['gateway'];
    label: string;
    accountLast4: string;
    institution: string;
  }) => {
    if (!firebaseUser) {
      const newMethod: PaymentMethod = {
        id: `pm_${Date.now()}`,
        creatorId: LEGACY_CREATOR_ID,
        gateway: payload.gateway,
        label: payload.label,
        maskedAccount: `•••• ${payload.accountLast4}`,
        institution: payload.institution,
        isDefault: paymentMethods.length === 0,
        verified: true,
        payoutSpeed: payload.gateway === 'Instant Debit' ? 'Instant (< 30 min)' : 'Instant / Same Day',
        feeLabel: payload.gateway === 'Instant Debit' ? '1.5% instant fee' : '$0.00 fee',
        addedAt: new Date().toISOString(),
      };
      setPaymentMethods((prev) => [newMethod, ...prev]);
      return;
    }
    await addPaymentMethodInFirestore(firebaseUser.uid, paymentMethods, payload);
  };

  const handleSetDefaultPaymentMethod = async (id: string) => {
    if (!firebaseUser) {
      setPaymentMethods((prev) => prev.map((m) => ({ ...m, isDefault: m.id === id })));
      return;
    }
    await setDefaultPaymentMethodInFirestore(paymentMethods, id);
  };

  const handleRemovePaymentMethod = async (id: string) => {
    if (!firebaseUser) {
      setPaymentMethods((prev) => prev.filter((m) => m.id !== id));
      return;
    }
    await removePaymentMethodInFirestore(paymentMethods, id);
  };

  const handleUpdateProfile = async (patch: Partial<CreatorProfile>) => {
    if (!firebaseUser) {
      setProfile((prev) => ({ ...(prev ?? LEGACY_PROFILE), ...patch }));
      return;
    }
    await updateUserProfileInFirestore(firebaseUser.uid, patch);
  };

  const handleSubmitSupportTicket = async (payload: {
    subject: string;
    category: string;
    message: string;
  }) => {
    if (!firebaseUser) {
      setSupportTickets((prev) => [
        {
          id: `tkt_${Date.now()}`,
          creatorId: LEGACY_CREATOR_ID,
          subject: payload.subject,
          category: payload.category,
          message: payload.message,
          status: 'Open',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return;
    }
    await submitSupportTicketInFirestore(firebaseUser.uid, payload);
  };

  const handleReviewAction = async (
    activityId: string,
    action: 'start_review' | 'approve' | 'reject' | 'complete',
    feedback?: string
  ) => {
    if (!isAdmin) throw new Error('Only Admin can approve or reject submissions.');
    const act = activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Submission not found.');
    const cmp = campaigns.find((c) => c.id === act.campaignId);
    if (!cmp) throw new Error('Campaign not found.');
    await adminReviewActivityInFirestore(act, cmp, action, feedback);
  };

  const handleCreateCampaign = async (payload: {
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
  }) => {
    if (!firebaseUser) return;
    if (!isAdmin && !isBrand) {
      throw new Error('Only Admins or registered Brands can submit campaigns.');
    }
    await createCampaignInFirestore(firebaseUser.uid, isAdmin, payload);
  };

  const handleApproveCampaign = async (campaignId: string, status: CampaignStatus) => {
    if (!isAdmin) throw new Error('Only Admin can approve campaigns.');
    await adminApproveCampaignInFirestore(campaignId, status);
  };

  const handleUpdatePayoutStatus = async (payout: PayoutRequest, status: 'Completed' | 'Failed') => {
    if (!isAdmin) throw new Error('Only Admin can approve payouts.');
    await adminUpdatePayoutStatusInFirestore(payout, status);
  };

  const handleUpdateBrandStatus = async (brandId: string, status: 'active' | 'rejected') => {
    if (!isAdmin) throw new Error('Only Admin can approve brand accounts.');
    await adminUpdateBrandStatusInFirestore(brandId, status);
  };

  const handleMarkAllRead = async () => {
    if (!firebaseUser) {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      return;
    }
    await markAllNotificationsReadInFirestore(notifications);
  };

  const handleSelectNotification = (item: NotificationItem) => {
    if (!item.read) {
      if (!firebaseUser) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
        );
      } else {
        markNotificationReadInFirestore(item.id).catch(() => {});
      }
    }
    if (item.targetTab === 'profile') {
      openProfile();
    } else {
      selectPrimaryNav(item.targetTab);
    }
  };

  const enterAppDirectly = () => {
    setEnteredApp(true);
    try {
      window.localStorage.setItem(ENTERED_APP_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
  };

  const handleSignOut = async () => {
    setEnteredApp(false);
    try {
      window.localStorage.removeItem(ENTERED_APP_KEY);
    } catch {
      // Ignore storage restrictions
    }
    await signOutUser();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#101010] text-[#F0F0F0] flex flex-col items-center justify-center gap-3 p-6">
        <CadenceLogoMark size={40} />
        <div className="text-sm text-[#686868]">Connecting to kasbo...</div>
      </div>
    );
  }

  if (!firebaseUser && !enteredApp) {
    return <AuthOnboardingScreen firebaseUser={null} onEnterApp={enterAppDirectly} />;
  }

  if (firebaseUser && !profileLoaded) {
    return (
      <div className="min-h-screen bg-[#101010] text-[#F0F0F0] flex flex-col items-center justify-center gap-3 p-6">
        <CadenceLogoMark size={40} />
        <div className="text-sm text-[#686868]">Loading kasbo...</div>
      </div>
    );
  }

  if (firebaseUser && !profile) {
    return (
      <AuthOnboardingScreen
        firebaseUser={firebaseUser}
        autoSigningIn={autoSigningIn}
        registerError={autoRegisterError}
        onRetryRegister={() => {
          void runAutoRegister(firebaseUser);
        }}
      />
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const hasUnlinkedSocials = socialAccounts.some((s) => !s.connected);
  const showConnectPrompt =
    !connectPromptDismissed && activeNav === 'discover' && hasUnlinkedSocials && !isBrand;
  const selectedCampaign: Campaign | undefined = campaigns.find((c) => c.id === selectedCampaignId);
  const selectedActivity = selectedCampaign
    ? creatorScopedActivities.find((a) => a.campaignId === selectedCampaign.id)
    : undefined;

  const profileInitials =
    activeProfile.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'CR';

  const pendingActivityCount = creatorScopedActivities.filter(
    (a) => a.status === 'Active' || a.status === 'Submitted' || a.status === 'Under Review'
  ).length;

  const navItems: {
    key: NavSection;
    label: string;
    badge?: number;
    renderIcon: (active: boolean, isSidebar?: boolean) => React.ReactNode;
  }[] = [
    {
      key: 'discover',
      label: 'Discover',
      renderIcon: (active, isSidebar) => (
        <Compass
          className={`w-5 h-5 ${active ? (isSidebar ? 'text-[#F0F0F0]' : 'text-[#2860E8]') : ''}`}
          strokeWidth={active ? 2.25 : 1.75}
        />
      ),
    },
    {
      key: 'activity',
      label: 'My Activity',
      badge: pendingActivityCount,
      renderIcon: (active, isSidebar) => (
        <ListChecks
          className={`w-5 h-5 ${active ? (isSidebar ? 'text-[#F0F0F0]' : 'text-[#2860E8]') : ''}`}
          strokeWidth={active ? 2.25 : 1.75}
        />
      ),
    },
    {
      key: 'analytics',
      label: 'Analytics',
      renderIcon: (active, isSidebar) => (
        <BarChart3
          className={`w-5 h-5 ${active ? (isSidebar ? 'text-[#F0F0F0]' : 'text-[#2860E8]') : ''}`}
          strokeWidth={active ? 2.25 : 1.75}
        />
      ),
    },
    {
      key: 'wallet',
      label: 'Wallet',
      renderIcon: (active, isSidebar) => (
        <Wallet
          className={`w-5 h-5 ${active ? (isSidebar ? 'text-[#F0F0F0]' : 'text-[#2860E8]') : ''}`}
          strokeWidth={active ? 2.25 : 1.75}
        />
      ),
    },
    {
      key: 'profile',
      label: 'Profile',
      renderIcon: (active, isSidebar) => (
        <span
          className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold tracking-tight transition-colors ${
            active
              ? isSidebar
                ? 'bg-[#F0F0F0] text-[#2060E8]'
                : 'bg-[#2060E8] text-[#F0F0F0] ring-2 ring-[#2860E8]/40'
              : 'bg-[#282828] text-[#F0F0F0] border border-[#686868]/40'
          }`}
        >
          {profileInitials}
        </span>
      ),
    },
  ];

  const sectionLabels: Record<NavSection, string> = {
    discover: 'Discover',
    activity: 'My Activity',
    analytics: 'Analytics',
    wallet: 'Wallet',
    profile: 'Profile',
  };

  const selectPrimaryNav = (tab: NavSection) => {
    setActiveNav(tab);
  };

  const openProfile = (subTab?: ProfileTabKey) => {
    if (subTab) {
      setProfileSubTab(subTab);
    }
    setActiveNav('profile');
  };

  // Discover displays Active campaigns (or Completed if viewed in activity; keep Active/Completed consistent with DiscoverView)
  const discoverCampaigns = isAdmin
    ? campaigns
    : campaigns.filter((c) => !c.status || c.status === 'Active' || c.status === 'Completed');

  return (
    <div className="min-h-screen bg-[#101010] text-[#F0F0F0] flex">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#080808] border-r border-[#282828] z-30">
        <div className="h-16 px-6 flex items-center border-b border-[#282828]">
          <KasboWordmarkLockup markSize={28} textClassName="text-xl" />
        </div>

        <nav aria-label="Main navigation" className="flex-1 p-4 space-y-1.5">
          {navItems.map((item) => {
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => selectPrimaryNav(item.key)}
                className={`w-full min-h-[46px] flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#2060E8] hover:bg-[#2860E8] text-[#F0F0F0]'
                    : 'text-[#686868] hover:text-[#F0F0F0] hover:bg-[#101010]'
                }`}
              >
                {item.renderIcon(active, true)}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#282828]">
          <button
            type="button"
            onClick={() => openProfile('profile')}
            className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-colors text-left cursor-pointer ${
              activeNav === 'profile' ? 'bg-[#101010] border border-[#2860E8]/60' : 'hover:bg-[#101010]'
            }`}
          >
            <img
              src={activeProfile.avatarUrl}
              alt={activeProfile.name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-[#282828] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#F0F0F0] truncate">{activeProfile.name}</p>
              <p className="text-xs text-[#686868] truncate">{activeProfile.levelName}</p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Desktop Top Header Bar */}
        <header className="hidden lg:flex sticky top-0 z-30 h-16 bg-[#101010]/95 backdrop-blur-md border-b border-[#282828] px-8 items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm text-[#686868]">
              kasbo <span className="mx-1.5 text-[#282828]">/</span>{' '}
              <span className="font-medium text-[#F0F0F0]">{sectionLabels[activeNav]}</span>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => selectPrimaryNav('wallet')}
              aria-label="Open wallet balance"
              className="inline-flex min-h-[40px] items-center justify-center px-4 py-1.5 text-xs font-mono font-semibold text-[#F0F0F0] bg-[#080808] border border-[#282828] hover:border-[#2860E8] rounded-full tabular-nums whitespace-nowrap transition-colors cursor-pointer"
            >
              <span>
                {new Intl.NumberFormat('en-US', {
                  style: 'currency',
                  currency: 'USD',
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }).format(walletSummary.availableBalance)}
              </span>
            </button>

            {(isAdmin || isBrand) && (
              <button
                type="button"
                onClick={() => setShowBrandPortal(true)}
                className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-[#F0F0F0] bg-[#080808] border border-[#282828] hover:border-[#2860E8] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAdmin ? 'Admin Desk' : 'Brand Desk'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNotifications(true)}
              aria-label="Open notifications"
              className="relative min-h-[42px] min-w-[42px] flex items-center justify-center text-[#F0F0F0] bg-[#282828] border border-[#282828] hover:border-[#2860E8] rounded-full transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2060E8] text-[10px] font-mono font-semibold text-[#F0F0F0] flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openProfile('profile')}
              aria-label="Open profile"
              className={`w-10 h-10 rounded-full overflow-hidden border transition-colors shrink-0 cursor-pointer ${
                activeNav === 'profile'
                  ? 'border-[#2860E8] ring-2 ring-[#2060E8]/40'
                  : 'border-[#282828] hover:border-[#2860E8]'
              }`}
            >
              <img
                src={activeProfile.avatarUrl}
                alt={activeProfile.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-5 lg:pt-6 pb-24 lg:pb-12 max-w-7xl w-full mx-auto">
          {activeNav === 'discover' && (
            <DiscoverView
              campaigns={discoverCampaigns}
              activities={creatorScopedActivities}
              socialAccounts={socialAccounts}
              availableBalance={walletSummary.availableBalance}
              unreadCount={unreadCount}
              sharedFilters={discoverFilters}
              onChangeSharedFilters={setDiscoverFilters}
              onOpenNotifications={() => setShowNotifications(true)}
              onOpenSearch={() => setShowQuickSearch(true)}
              onJoinCampaign={handleJoinCampaign}
              onOpenCampaign={(campaign) => setSelectedCampaignId(campaign.id)}
            />
          )}

          {activeNav === 'activity' && (
            <MyActivityView
              campaigns={campaigns}
              activities={creatorScopedActivities}
              socialAccounts={socialAccounts}
              campaignFilter={activityFilter}
              onChangeCampaignFilter={setActivityFilter}
              onOpenCampaign={(campaign) => setSelectedCampaignId(campaign.id)}
              onGoToDiscover={() => selectPrimaryNav('discover')}
              onGoToWallet={() => selectPrimaryNav('wallet')}
              onOpenBrandPortal={() => {
                if (isAdmin || isBrand) setShowBrandPortal(true);
              }}
            />
          )}

          {activeNav === 'analytics' && (
            <AnalyticsView
              campaigns={campaigns}
              activities={creatorScopedActivities}
              socialAccounts={socialAccounts}
              transactions={creatorScopedTransactions}
              onOpenCampaign={(campaign) => setSelectedCampaignId(campaign.id)}
              onGoToDiscover={() => selectPrimaryNav('discover')}
            />
          )}

          {activeNav === 'wallet' && (
            <WalletView
              summary={walletSummary}
              transactions={creatorScopedTransactions}
              paymentMethods={paymentMethods}
              activities={creatorScopedActivities}
              campaigns={campaigns}
              onWithdraw={handleWithdraw}
              onAddPaymentMethod={handleAddPaymentMethod}
              onGoToActivity={() => selectPrimaryNav('activity')}
            />
          )}

          {activeNav === 'profile' && (
            <ProfileView
              profile={activeProfile}
              socialAccounts={socialAccounts}
              paymentMethods={paymentMethods}
              supportTickets={supportTickets}
              activeSubTab={profileSubTab}
              onChangeSubTab={setProfileSubTab}
              onUpdateProfile={handleUpdateProfile}
              onConnectSocial={handleConnectSocial}
              onDisconnectSocial={handleDisconnectSocial}
              onAddPaymentMethod={handleAddPaymentMethod}
              onSetDefaultPaymentMethod={handleSetDefaultPaymentMethod}
              onRemovePaymentMethod={handleRemovePaymentMethod}
              onSubmitSupportTicket={handleSubmitSupportTicket}
              onOpenDesignGallery={() => setShowDesignGallery(true)}
              isGuest={!firebaseUser}
              onSignIn={() => void signInWithGoogle()}
              onSignOut={() => void handleSignOut()}
            />
          )}
        </main>
      </div>

      {/* Mobile Docked Edge-to-Edge Bottom Navigation (No label truncation) */}
      <nav
        aria-label="Mobile main navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080808]/95 backdrop-blur-md border-t border-[#282828] px-1.5 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => selectPrimaryNav(item.key)}
                aria-current={active ? 'page' : undefined}
                className={`h-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer px-1 ${
                  active ? 'text-[#F0F0F0]' : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center h-6">
                  {item.renderIcon(active)}
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#2060E8] text-[9px] font-mono font-bold text-[#F0F0F0] flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="whitespace-nowrap leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick Search + Filters Sheet (Triggered from Bottom-Right Search Nav Button) */}
      <QuickSearchModal
        open={showQuickSearch}
        campaigns={discoverCampaigns}
        filters={discoverFilters}
        onChangeFilters={setDiscoverFilters}
        onClose={() => setShowQuickSearch(false)}
        onSelectCampaign={(id) => {
          setShowQuickSearch(false);
          setSelectedCampaignId(id);
        }}
        onApplyToDiscover={() => {
          setShowQuickSearch(false);
          selectPrimaryNav('discover');
        }}
      />

      {/* Modals & Drawers */}
      {selectedCampaign && (
        <CampaignDetailModal
          campaign={selectedCampaign}
          activity={selectedActivity}
          socialAccounts={socialAccounts}
          isAdmin={isAdmin}
          onClose={() => setSelectedCampaignId(null)}
          onJoinCampaign={handleJoinCampaign}
          onSubmitDeliverable={handleSubmitDeliverable}
          onQuickVerifySocial={handleConnectSocial}
          onOpenBrandPortal={() => {
            if (isAdmin || isBrand) setShowBrandPortal(true);
          }}
          onGoToWallet={() => selectPrimaryNav('wallet')}
          onGoToActivity={() => {
            setActivityFilter('Active');
            selectPrimaryNav('activity');
          }}
        />
      )}

      {showBrandPortal && (isAdmin || isBrand) && (
        <BrandPortalDrawer
          isAdmin={isAdmin}
          isBrand={isBrand}
          campaigns={campaigns}
          activities={activities}
          payouts={payouts}
          creators={creators}
          brands={brands}
          onClose={() => setShowBrandPortal(false)}
          onReviewAction={handleReviewAction}
          onCreateCampaign={handleCreateCampaign}
          onApproveCampaign={handleApproveCampaign}
          onUpdatePayoutStatus={handleUpdatePayoutStatus}
          onUpdateBrandStatus={handleUpdateBrandStatus}
        />
      )}

      {showDesignGallery && (
        <DesignMockupsModal onClose={() => setShowDesignGallery(false)} />
      )}

      <NotificationCenter
        notifications={notifications}
        open={showNotifications}
        onClose={() => setShowNotifications(false)}
        onMarkAllRead={handleMarkAllRead}
        onSelectNotification={handleSelectNotification}
        liveToast={liveToast}
        onDismissToast={() => setLiveToast(null)}
      />

      <ConnectSocialModal
        open={showConnectPrompt}
        onGoToAccounts={() => {
          setConnectPromptDismissed(true);
          openProfile('socials');
        }}
        onDismiss={() => setConnectPromptDismissed(true)}
      />
    </div>
  );
}
