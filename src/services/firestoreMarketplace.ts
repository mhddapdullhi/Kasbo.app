import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  LEGACY_ACTIVITIES,
  LEGACY_CREATOR_ID,
  LEGACY_PAYMENT_METHODS,
  LEGACY_PROFILE,
  LEGACY_SUPPORT_TICKETS,
  LEGACY_TRANSACTIONS,
  SEED_CAMPAIGNS,
} from '../shared/seedMarketplace';
import type {
  BrandRegistration,
  Campaign,
  CampaignStatus,
  CreatorActivity,
  CreatorProfile,
  CreatorRegistration,
  DeliverableSubmission,
  NotificationItem,
  PaymentMethod,
  PayoutRequest,
  SocialAccount,
  SocialPlatform,
  SupportTicket,
  UserRole,
  VideoSubmission,
  WalletSummary,
  WalletTransaction,
} from '../shared/types';

const PLATFORMS: SocialPlatform[] = ['TikTok', 'Instagram', 'YouTube', 'Facebook'];

function randomId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  return `${prefix}_${rand}`;
}

export function isBootstrappedAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

function toIso(value: unknown, fallback = new Date().toISOString()): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return fallback;
}

function isValidHttpUrl(input: string): boolean {
  try {
    const parsed = new URL(input);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function createDefaultSocialAccounts(creatorId: string): SocialAccount[] {
  return PLATFORMS.map((platform) => ({
    id: `${creatorId}_${platform}`,
    creatorId,
    platform,
    connected: false,
    verified: false,
    handle: '',
    profileUrl: '',
    followers: 0,
    engagementRate: '0%',
  }));
}

export function computeWalletSummary(
  transactions: WalletTransaction[],
  activities: CreatorActivity[]
): WalletSummary {
  const completedRewardTxns = transactions.filter(
    (t) => t.type === 'Campaign Reward' && t.status === 'Completed'
  );
  const completedRewards = completedRewardTxns.reduce((sum, t) => sum + t.amount, 0);

  const withdrawalsTotal = transactions
    .filter(
      (t) =>
        t.type === 'Withdrawal' &&
        (t.status === 'Completed' || t.status === 'Processing' || t.status === 'Pending')
    )
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const pendingRewards = activities
    .filter((a) => a.status === 'Submitted' || a.status === 'Under Review')
    .reduce((sum, a) => sum + a.rewardAmount, 0);

  const availableBalance = Math.max(0, Number((completedRewards - withdrawalsTotal).toFixed(2)));

  return {
    totalEarnings: Number(completedRewards.toFixed(2)),
    availableBalance,
    pendingRewards: Number(pendingRewards.toFixed(2)),
    completedRewards: Number(completedRewards.toFixed(2)),
    completedCount: completedRewardTxns.length,
  };
}

export async function fetchUserProfile(uid: string): Promise<CreatorProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserProfile(snap.id, snap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: CreatorProfile | null, savedCampaignIds: string[]) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null, []);
        return;
      }
      const data = snap.data();
      const saved = Array.isArray(data.savedCampaignIds)
        ? data.savedCampaignIds.filter((s): s is string => typeof s === 'string')
        : [];
      onData(mapUserProfile(snap.id, data), saved);
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

function mapUserProfile(uid: string, raw: Record<string, unknown>): CreatorProfile {
  const prefsRaw = (raw.notificationPrefs as Record<string, unknown>) || {};
  return {
    uid,
    role: (raw.role as UserRole) || 'creator',
    accountStatus: (raw.status as 'active' | 'pending' | 'suspended') || 'active',
    name: String(raw.name || 'Creator'),
    handle: String(raw.handle || '@creator'),
    email: String(raw.email || ''),
    bio: String(raw.bio || ''),
    location: String(raw.location || ''),
    avatarUrl: String(
      raw.avatarUrl || '/src/assets/images/creator_avatar_portrait_1795806636912.jpg'
    ),
    niche: String(raw.niche || 'Short-Form Video & UGC'),
    companyName: typeof raw.companyName === 'string' ? raw.companyName : undefined,
    website: typeof raw.website === 'string' ? raw.website : undefined,
    brandCategory: typeof raw.brandCategory === 'string' ? raw.brandCategory : undefined,
    levelName: String(raw.levelName || 'Level 1 · Verified Creator'),
    levelNumber: Number(raw.levelNumber || 1),
    completedCampaignsCount: Number(raw.completedCampaignsCount || 0),
    nextLevelTarget: Number(raw.nextLevelTarget || 5),
    kycVerified: Boolean(raw.kycVerified ?? true),
    taxFormSubmitted: Boolean(raw.taxFormSubmitted ?? false),
    twoFactorEnabled: Boolean(raw.twoFactorEnabled ?? true),
    autoWithdrawThreshold: Number(raw.autoWithdrawThreshold ?? 500),
    currency: 'USD',
    language: typeof raw.language === 'string' ? raw.language : 'English',
    showOnPublicLeaderboards:
      typeof raw.showOnPublicLeaderboards === 'boolean' ? raw.showOnPublicLeaderboards : true,
    notificationPrefs: {
      campaignInvites: Boolean(prefsRaw.campaignInvites ?? true),
      submissionStatus: Boolean(prefsRaw.submissionStatus ?? true),
      brandFeedback: Boolean(prefsRaw.brandFeedback ?? true),
      walletPayouts: Boolean(prefsRaw.walletPayouts ?? true),
    },
  };
}

export async function registerUserProfile(
  firebaseUser: User,
  payload: {
    role: 'creator' | 'brand' | 'admin';
    name: string;
    handle: string;
    niche?: string;
    location?: string;
    bio?: string;
    companyName?: string;
    brandCategory?: string;
    website?: string;
  }
): Promise<void> {
  const uid = firebaseUser.uid;
  const isAdmin = isBootstrappedAdminUser(firebaseUser);
  const resolvedRole: UserRole =
    payload.role === 'admin' && isAdmin
      ? 'admin'
      : payload.role === 'brand'
        ? 'brand'
        : 'creator';

  const cleanHandle = payload.handle.trim().startsWith('@')
    ? payload.handle.trim().slice(0, 60)
    : `@${payload.handle.trim().replace(/\s+/g, '').toLowerCase().slice(0, 58)}`;
  const email = firebaseUser.email || '';
  const avatarUrl =
    firebaseUser.photoURL || '/src/assets/images/creator_avatar_portrait_1795806636912.jpg';

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const userDoc: Record<string, unknown> = {
    uid,
    role: resolvedRole,
    status: resolvedRole === 'brand' && !isAdmin ? 'pending' : 'active',
    name: payload.name.trim().slice(0, 100) || firebaseUser.displayName || 'Creator',
    handle: cleanHandle || `@${uid.slice(0, 8)}`,
    email,
    bio: (payload.bio || '').trim().slice(0, 300),
    location: (payload.location || 'Global').trim().slice(0, 80),
    avatarUrl,
    niche: (payload.niche || 'Short-Form Video & UGC').trim().slice(0, 80),
    language: 'English',
    showOnPublicLeaderboards: true,
    levelName: resolvedRole === 'admin' ? 'Platform Admin' : 'Level 1 · Verified Creator',
    levelNumber: 1,
    completedCampaignsCount: 0,
    nextLevelTarget: 5,
    kycVerified: true,
    taxFormSubmitted: false,
    twoFactorEnabled: true,
    autoWithdrawThreshold: 500,
    currency: 'USD',
    notificationPrefs: {
      campaignInvites: true,
      submissionStatus: true,
      brandFeedback: true,
      walletPayouts: true,
    },
    savedCampaignIds: [],
    createdAt: now,
    updatedAt: now,
  };

  if (resolvedRole === 'brand') {
    userDoc.companyName = (payload.companyName || payload.name).trim().slice(0, 120);
    userDoc.brandCategory = (payload.brandCategory || 'Consumer Brand').trim().slice(0, 80);
    if (payload.website?.trim()) {
      userDoc.website = payload.website.trim().slice(0, 300);
    }
  }

  batch.set(doc(db, 'users', uid), userDoc);

  if (resolvedRole === 'creator' || resolvedRole === 'admin') {
    batch.set(doc(db, 'creators', uid), {
      uid,
      name: userDoc.name,
      handle: userDoc.handle,
      email,
      niche: userDoc.niche,
      location: userDoc.location,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (resolvedRole === 'brand') {
    batch.set(doc(db, 'brands', uid), {
      uid,
      companyName: userDoc.companyName || userDoc.name,
      contactName: userDoc.name,
      contactEmail: email,
      brandCategory: userDoc.brandCategory || 'Consumer Brand',
      website: payload.website?.trim().slice(0, 300) || '',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
  }

  const welcomeId = randomId('ntf');
  batch.set(doc(db, 'notifications', welcomeId), {
    id: welcomeId,
    userId: uid,
    title:
      resolvedRole === 'brand'
        ? 'Brand registration submitted'
        : 'Welcome to Cadence Creator Studio',
    message:
      resolvedRole === 'brand'
        ? 'Your brand account is synced with the Admin Dashboard for approval.'
        : 'Your creator profile is live. Link a social channel and join open campaigns.',
    kind: 'campaign',
    targetTab: resolvedRole === 'brand' ? 'discover' : 'profile',
    read: false,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

/**
 * Safely migrates marketplace.json seed records into Firestore ONLY if missing.
 * Never overwrites existing documents created by Admin Dashboard or users.
 */
export async function migrateMarketplaceIfNeeded(adminUser: User): Promise<number> {
  if (!isBootstrappedAdminUser(adminUser)) return 0;

  let createdCount = 0;

  try {
    // Ensure admin registry entry exists
    const adminRef = doc(db, 'admins', adminUser.uid);
    const adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists()) {
      await setDoc(adminRef, {
        uid: adminUser.uid,
        email: adminUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
      });
    }

    const markerRef = doc(db, 'meta', 'marketplace_migration_v1');
    const markerSnap = await getDoc(markerRef);
    if (markerSnap.exists()) {
      return 0;
    }

    // 1. Campaigns from marketplace.json (only write missing doc IDs)
    for (const cmp of SEED_CAMPAIGNS) {
      const ref = doc(db, 'campaigns', cmp.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...cmp,
          createdBy: adminUser.uid,
          status: cmp.status || 'Active',
          createdAt: cmp.createdAt,
          updatedAt: serverTimestamp(),
        });
        createdCount += 1;
      }
    }

    // 2. Legacy creator profile from marketplace.json
    const legacyUserRef = doc(db, 'users', LEGACY_CREATOR_ID);
    if (!(await getDoc(legacyUserRef)).exists()) {
      await setDoc(legacyUserRef, {
        uid: LEGACY_CREATOR_ID,
        role: 'creator',
        status: 'active',
        name: LEGACY_PROFILE.name,
        handle: LEGACY_PROFILE.handle,
        email: LEGACY_PROFILE.email,
        bio: LEGACY_PROFILE.bio,
        location: LEGACY_PROFILE.location,
        avatarUrl: LEGACY_PROFILE.avatarUrl,
        niche: LEGACY_PROFILE.niche,
        levelName: LEGACY_PROFILE.levelName,
        levelNumber: LEGACY_PROFILE.levelNumber,
        completedCampaignsCount: LEGACY_PROFILE.completedCampaignsCount,
        nextLevelTarget: LEGACY_PROFILE.nextLevelTarget,
        kycVerified: LEGACY_PROFILE.kycVerified,
        taxFormSubmitted: LEGACY_PROFILE.taxFormSubmitted,
        twoFactorEnabled: LEGACY_PROFILE.twoFactorEnabled,
        autoWithdrawThreshold: LEGACY_PROFILE.autoWithdrawThreshold,
        currency: 'USD',
        language: LEGACY_PROFILE.language || 'English',
        showOnPublicLeaderboards: true,
        notificationPrefs: LEGACY_PROFILE.notificationPrefs,
        savedCampaignIds: ['cmp_aura_serum'],
        createdAt: '2026-10-15T09:00:00Z',
        updatedAt: serverTimestamp(),
      });
      createdCount += 1;
    }

    const legacyCreatorRef = doc(db, 'creators', LEGACY_CREATOR_ID);
    if (!(await getDoc(legacyCreatorRef)).exists()) {
      await setDoc(legacyCreatorRef, {
        uid: LEGACY_CREATOR_ID,
        name: LEGACY_PROFILE.name,
        handle: LEGACY_PROFILE.handle,
        email: LEGACY_PROFILE.email,
        niche: LEGACY_PROFILE.niche,
        location: LEGACY_PROFILE.location,
        status: 'active',
        createdAt: '2026-10-15T09:00:00Z',
        updatedAt: serverTimestamp(),
      });
      createdCount += 1;
    }

    // 3. Legacy activities & mirrored submissions
    for (const act of LEGACY_ACTIVITIES) {
      const actRef = doc(db, 'activities', act.id);
      if (!(await getDoc(actRef)).exists()) {
        await setDoc(actRef, {
          ...act,
          createdAt: act.joinedAt,
          updatedAt: serverTimestamp(),
        });
        createdCount += 1;
      }

      const cmp = SEED_CAMPAIGNS.find((c) => c.id === act.campaignId);
      for (const del of act.deliverables) {
        const subRef = doc(db, 'submissions', del.id);
        if (!(await getDoc(subRef)).exists()) {
          await setDoc(subRef, {
            id: del.id,
            activityId: act.id,
            campaignId: act.campaignId,
            campaignTitle: cmp?.title || '',
            brandName: cmp?.brandName || '',
            platform: cmp?.platform || 'TikTok',
            creatorId: LEGACY_CREATOR_ID,
            creatorName: LEGACY_PROFILE.name,
            creatorHandle: LEGACY_PROFILE.handle,
            title: del.title,
            mediaUrl: del.mediaUrl,
            platformHandle: del.platformHandle,
            caption: del.caption,
            format: del.format,
            status: del.status,
            reviewNotes: del.reviewNotes || '',
            rewardAmount: act.rewardAmount,
            submittedAt: del.submittedAt,
            createdAt: del.submittedAt,
            updatedAt: serverTimestamp(),
          });
          createdCount += 1;
        }
      }
    }

    // 4. Legacy transactions & withdrawal payout record
    for (const txn of LEGACY_TRANSACTIONS) {
      const txnRef = doc(db, 'transactions', txn.id);
      if (!(await getDoc(txnRef)).exists()) {
        await setDoc(txnRef, {
          ...txn,
          createdAt: txn.createdAt,
          updatedAt: serverTimestamp(),
        });
        createdCount += 1;
      }
      if (txn.type === 'Withdrawal') {
        const payoutId = `pay_${txn.id}`;
        const payRef = doc(db, 'payouts', payoutId);
        if (!(await getDoc(payRef)).exists()) {
          await setDoc(payRef, {
            id: payoutId,
            creatorId: LEGACY_CREATOR_ID,
            creatorName: LEGACY_PROFILE.name,
            creatorEmail: LEGACY_PROFILE.email,
            transactionId: txn.id,
            paymentMethodId: txn.paymentMethodId || 'pm_stripe_mercury',
            gateway: 'Stripe Express',
            maskedAccount: '•••• 4829',
            amount: Math.abs(txn.amount),
            fee: txn.fee,
            netAmount: txn.netAmount,
            referenceCode: txn.referenceCode,
            status: txn.status,
            createdAt: txn.createdAt,
            updatedAt: serverTimestamp(),
          });
          createdCount += 1;
        }
      }
    }

    // 5. Legacy payment methods
    for (const pm of LEGACY_PAYMENT_METHODS) {
      const pmRef = doc(db, 'paymentMethods', pm.id);
      if (!(await getDoc(pmRef)).exists()) {
        await setDoc(pmRef, {
          ...pm,
          createdAt: pm.addedAt,
          updatedAt: serverTimestamp(),
        });
        createdCount += 1;
      }
    }

    // 6. Legacy support ticket
    for (const tkt of LEGACY_SUPPORT_TICKETS) {
      const tktRef = doc(db, 'supportTickets', tkt.id);
      if (!(await getDoc(tktRef)).exists()) {
        await setDoc(tktRef, {
          ...tkt,
          createdAt: tkt.createdAt,
          updatedAt: serverTimestamp(),
        });
        createdCount += 1;
      }
    }

    await setDoc(markerRef, {
      migratedAt: serverTimestamp(),
      migratedBy: adminUser.uid,
      source: 'marketplace.json',
    });

    return createdCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'meta/marketplace_migration_v1');
  }
}

function mapCampaign(id: string, data: Record<string, unknown>): Campaign {
  const totalSlots = Number(data.totalSlots || 20);
  const filledSlots = Number(data.filledSlots || 0);
  const rewardAmount = Number(data.rewardAmount || 0);
  const deliverablesRequired = Number(data.deliverablesRequired || 1);
  const totalBudget =
    typeof data.totalBudget === 'number' ? data.totalBudget : totalSlots * rewardAmount;
  const paidOutAmount =
    typeof data.paidOutAmount === 'number'
      ? data.paidOutAmount
      : Math.round(Math.min(totalBudget, Math.floor(filledSlots * 0.5) * rewardAmount));
  const rateLabel =
    typeof data.rateLabel === 'string' && data.rateLabel
      ? data.rateLabel
      : `$${Math.round(rewardAmount / Math.max(1, deliverablesRequired))} / asset`;

  return {
    id: String(data.id || id),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
    status: (data.status as CampaignStatus) || 'Active',
    brandName: String(data.brandName || 'Brand Partner'),
    brandCategory: String(data.brandCategory || 'Brand Drop'),
    contentLabel: data.contentLabel as Campaign['contentLabel'],
    title: String(data.title || 'Untitled Campaign'),
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
    mediaGallery: Array.isArray(data.mediaGallery)
      ? data.mediaGallery
          .filter(
            (m): m is { id?: unknown; type?: unknown; url: string; posterUrl?: unknown; caption?: unknown } =>
              Boolean(m && typeof m === 'object' && typeof (m as { url?: unknown }).url === 'string')
          )
          .slice(0, 3)
          .map((m, idx) => ({
            id: typeof m.id === 'string' ? m.id : `media_${idx + 1}`,
            type: m.type === 'video' ? 'video' : 'image',
            url: m.url,
            posterUrl: typeof m.posterUrl === 'string' ? m.posterUrl : undefined,
            caption: typeof m.caption === 'string' ? m.caption : undefined,
          }))
      : undefined,
    accentTone: String(data.accentTone || '#1D4ED8'),
    contentRequirement: String(data.contentRequirement || ''),
    fullBrief: String(data.fullBrief || data.contentRequirement || ''),
    rules: Array.isArray(data.rules)
      ? data.rules.filter((r): r is string => typeof r === 'string')
      : [],
    deliverablesRequired,
    deliverableFormat: String(data.deliverableFormat || `${String(data.platform || 'TikTok')} Video`),
    rewardAmount,
    deadline: String(data.deadline || '2026-12-30'),
    platform: (data.platform as SocialPlatform) || 'TikTok',
    verificationRequired: Boolean(data.verificationRequired),
    minFollowers: Number(data.minFollowers || 0),
    totalSlots,
    filledSlots,
    totalBudget,
    paidOutAmount,
    rateLabel,
    createdAt: toIso(data.createdAt),
  };
}

export function subscribeToCampaigns(
  isAdmin: boolean,
  onData: (campaigns: Campaign[]) => void
): Unsubscribe {
  const path = 'campaigns';
  const q = isAdmin
    ? collection(db, 'campaigns')
    : query(
        collection(db, 'campaigns'),
        where('status', 'in', ['Active', 'active', 'Completed', 'completed', 'open', 'Open'])
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapCampaign(d.id, d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeToActivities(
  uid: string,
  isAdmin: boolean,
  onData: (activities: CreatorActivity[]) => void
): Unsubscribe {
  const path = 'activities';
  const q = isAdmin
    ? collection(db, 'activities')
    : query(collection(db, 'activities'), where('creatorId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: CreatorActivity[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          const deliverables = Array.isArray(data.deliverables)
            ? (data.deliverables as DeliverableSubmission[])
            : [];
          return {
            id: String(data.id || d.id),
            creatorId: typeof data.creatorId === 'string' ? data.creatorId : undefined,
            creatorName: typeof data.creatorName === 'string' ? data.creatorName : undefined,
            creatorHandle: typeof data.creatorHandle === 'string' ? data.creatorHandle : undefined,
            campaignId: String(data.campaignId || ''),
            status: (data.status as CreatorActivity['status']) || 'Active',
            joinedAt: toIso(data.joinedAt),
            submittedAt: data.submittedAt ? toIso(data.submittedAt) : undefined,
            lastUpdatedAt: toIso(data.lastUpdatedAt),
            deliverables,
            rewardAmount: Number(data.rewardAmount || 0),
            brandFeedback: typeof data.brandFeedback === 'string' ? data.brandFeedback : undefined,
          };
        })
        .sort((a, b) => Date.parse(b.lastUpdatedAt) - Date.parse(a.lastUpdatedAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeToTransactions(
  uid: string,
  isAdmin: boolean,
  onData: (txns: WalletTransaction[]) => void
): Unsubscribe {
  const path = 'transactions';
  const q = isAdmin
    ? collection(db, 'transactions')
    : query(collection(db, 'transactions'), where('creatorId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: WalletTransaction[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            creatorId: typeof data.creatorId === 'string' ? data.creatorId : undefined,
            creatorName: typeof data.creatorName === 'string' ? data.creatorName : undefined,
            type: (data.type as WalletTransaction['type']) || 'Campaign Reward',
            title: String(data.title || ''),
            counterparty: String(data.counterparty || ''),
            status: (data.status as WalletTransaction['status']) || 'Pending',
            amount: Number(data.amount || 0),
            fee: Number(data.fee || 0),
            netAmount: Number(data.netAmount || 0),
            referenceCode: String(data.referenceCode || ''),
            paymentMethodId:
              typeof data.paymentMethodId === 'string' ? data.paymentMethodId : undefined,
            gateway: typeof data.gateway === 'string' ? data.gateway : undefined,
            campaignId: typeof data.campaignId === 'string' ? data.campaignId : undefined,
            activityId: typeof data.activityId === 'string' ? data.activityId : undefined,
            createdAt: toIso(data.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeToPaymentMethods(
  uid: string,
  onData: (methods: PaymentMethod[]) => void
): Unsubscribe {
  const path = 'paymentMethods';
  const q = query(collection(db, 'paymentMethods'), where('creatorId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PaymentMethod[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            creatorId: typeof data.creatorId === 'string' ? data.creatorId : undefined,
            gateway: data.gateway as PaymentMethod['gateway'],
            label: String(data.label || ''),
            maskedAccount: String(data.maskedAccount || ''),
            institution: String(data.institution || ''),
            isDefault: Boolean(data.isDefault),
            verified: Boolean(data.verified ?? true),
            payoutSpeed: String(data.payoutSpeed || '1–2 business days'),
            feeLabel: String(data.feeLabel || '$0.00 fee'),
            addedAt: toIso(data.addedAt || data.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeToSocialAccounts(
  uid: string,
  onData: (accounts: SocialAccount[]) => void
): Unsubscribe {
  const path = 'socialAccounts';
  const q = query(collection(db, 'socialAccounts'), where('creatorId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const defaults = createDefaultSocialAccounts(uid);
      const byPlatform = new Map<SocialPlatform, SocialAccount>();
      defaults.forEach((acc) => byPlatform.set(acc.platform, acc));

      snapshot.docs.forEach((d) => {
        const data = d.data();
        const platform = data.platform as SocialPlatform;
        if (PLATFORMS.includes(platform)) {
          byPlatform.set(platform, {
            id: String(data.id || d.id),
            creatorId: String(data.creatorId || uid),
            platform,
            connected: Boolean(data.connected),
            verified: Boolean(data.verified),
            handle: String(data.handle || ''),
            profileUrl: String(data.profileUrl || ''),
            followers: Number(data.followers || 0),
            engagementRate: String(data.engagementRate || '0%'),
            verifiedAt: data.verifiedAt ? toIso(data.verifiedAt) : undefined,
          });
        }
      });

      onData(PLATFORMS.map((p) => byPlatform.get(p)!));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeToNotifications(
  uid: string,
  onData: (items: NotificationItem[], newest?: NotificationItem) => void
): Unsubscribe {
  const path = 'notifications';
  const q = query(collection(db, 'notifications'), where('userId', '==', uid));
  let initialized = false;
  const knownIds = new Set<string>();

  return onSnapshot(
    q,
    (snapshot) => {
      let newest: NotificationItem | undefined;
      const list: NotificationItem[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          const item: NotificationItem = {
            id: String(data.id || d.id),
            userId: String(data.userId || uid),
            title: String(data.title || ''),
            message: String(data.message || ''),
            kind: (data.kind as NotificationItem['kind']) || 'campaign',
            targetTab: (data.targetTab as NotificationItem['targetTab']) || 'discover',
            targetId: typeof data.targetId === 'string' ? data.targetId : undefined,
            read: Boolean(data.read),
            createdAt: toIso(data.createdAt),
          };
          if (initialized && !knownIds.has(item.id) && !item.read) {
            newest = item;
          }
          knownIds.add(item.id);
          return item;
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

      initialized = true;
      onData(list, newest);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeToSupportTickets(
  uid: string,
  isAdmin: boolean,
  onData: (tickets: SupportTicket[]) => void
): Unsubscribe {
  const path = 'supportTickets';
  const q = isAdmin
    ? collection(db, 'supportTickets')
    : query(collection(db, 'supportTickets'), where('creatorId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: SupportTicket[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            creatorId: typeof data.creatorId === 'string' ? data.creatorId : undefined,
            subject: String(data.subject || ''),
            category: String(data.category || 'General'),
            message: String(data.message || ''),
            status: (data.status as SupportTicket['status']) || 'Open',
            createdAt: toIso(data.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeToAdminCollections(
  isAdmin: boolean,
  callbacks: {
    onPayouts: (payouts: PayoutRequest[]) => void;
    onCreators: (creators: CreatorRegistration[]) => void;
    onBrands: (brands: BrandRegistration[]) => void;
    onSubmissions: (submissions: VideoSubmission[]) => void;
  }
): Unsubscribe[] {
  if (!isAdmin) return [];

  const unsubPayouts = onSnapshot(
    collection(db, 'payouts'),
    (snap) => {
      const list: PayoutRequest[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            creatorId: String(data.creatorId || ''),
            creatorName: typeof data.creatorName === 'string' ? data.creatorName : undefined,
            creatorEmail: typeof data.creatorEmail === 'string' ? data.creatorEmail : undefined,
            transactionId: String(data.transactionId || ''),
            paymentMethodId:
              typeof data.paymentMethodId === 'string' ? data.paymentMethodId : undefined,
            gateway: (data.gateway as PaymentMethod['gateway']) || 'Stripe Express',
            maskedAccount: typeof data.maskedAccount === 'string' ? data.maskedAccount : undefined,
            amount: Number(data.amount || 0),
            fee: Number(data.fee || 0),
            netAmount: Number(data.netAmount || 0),
            referenceCode: String(data.referenceCode || ''),
            status: (data.status as PayoutRequest['status']) || 'Pending',
            createdAt: toIso(data.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      callbacks.onPayouts(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'payouts')
  );

  const unsubCreators = onSnapshot(
    collection(db, 'creators'),
    (snap) => {
      const list: CreatorRegistration[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            name: String(data.name || ''),
            handle: String(data.handle || ''),
            email: String(data.email || ''),
            niche: typeof data.niche === 'string' ? data.niche : undefined,
            location: typeof data.location === 'string' ? data.location : undefined,
            status: (data.status as CreatorRegistration['status']) || 'active',
            createdAt: toIso(data.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      callbacks.onCreators(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'creators')
  );

  const unsubBrands = onSnapshot(
    collection(db, 'brands'),
    (snap) => {
      const list: BrandRegistration[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            companyName: String(data.companyName || ''),
            contactName: String(data.contactName || ''),
            contactEmail: String(data.contactEmail || ''),
            brandCategory: typeof data.brandCategory === 'string' ? data.brandCategory : undefined,
            website: typeof data.website === 'string' ? data.website : undefined,
            status: (data.status as BrandRegistration['status']) || 'pending',
            createdAt: toIso(data.createdAt),
          };
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      callbacks.onBrands(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'brands')
  );

  const unsubSubmissions = onSnapshot(
    collection(db, 'submissions'),
    (snap) => {
      const list: VideoSubmission[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            activityId: String(data.activityId || ''),
            campaignId: String(data.campaignId || ''),
            campaignTitle: typeof data.campaignTitle === 'string' ? data.campaignTitle : undefined,
            brandName: typeof data.brandName === 'string' ? data.brandName : undefined,
            platform: (data.platform as SocialPlatform) || 'TikTok',
            creatorId: String(data.creatorId || ''),
            creatorName: typeof data.creatorName === 'string' ? data.creatorName : undefined,
            creatorHandle: typeof data.creatorHandle === 'string' ? data.creatorHandle : undefined,
            title: String(data.title || ''),
            mediaUrl: String(data.mediaUrl || ''),
            platformHandle:
              typeof data.platformHandle === 'string' ? data.platformHandle : undefined,
            caption: String(data.caption || ''),
            format: (data.format as VideoSubmission['format']) || 'Video',
            status: (data.status as VideoSubmission['status']) || 'Submitted',
            reviewNotes: typeof data.reviewNotes === 'string' ? data.reviewNotes : undefined,
            rewardAmount: typeof data.rewardAmount === 'number' ? data.rewardAmount : undefined,
            submittedAt: toIso(data.submittedAt),
          };
        })
        .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
      callbacks.onSubmissions(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'submissions')
  );

  return [unsubPayouts, unsubCreators, unsubBrands, unsubSubmissions];
}

export async function joinCampaignInFirestore(
  uid: string,
  profile: CreatorProfile,
  campaign: Campaign,
  existingActivities: CreatorActivity[]
): Promise<void> {
  const already = existingActivities.find(
    (a) => a.campaignId === campaign.id && (a.creatorId ?? uid) === uid
  );
  if (already) {
    throw new Error('You have already joined this campaign.');
  }
  if (campaign.filledSlots >= campaign.totalSlots) {
    throw new Error('All creator slots for this campaign are filled.');
  }

  const activityId = `${uid.slice(0, 12)}_${campaign.id}`.replace(/[^a-zA-Z0-9_\-]/g, '_');
  const ntfId = randomId('ntf');
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'activities', activityId), {
    id: activityId,
    creatorId: uid,
    creatorName: profile.name.slice(0, 100),
    creatorHandle: profile.handle.slice(0, 80),
    campaignId: campaign.id,
    status: 'Active',
    joinedAt: now,
    lastUpdatedAt: now,
    deliverables: [],
    rewardAmount: campaign.rewardAmount,
    createdAt: now,
    updatedAt: now,
  });

  batch.update(doc(db, 'campaigns', campaign.id), {
    filledSlots: campaign.filledSlots + 1,
    updatedAt: now,
  });

  batch.set(doc(db, 'notifications', ntfId), {
    id: ntfId,
    userId: uid,
    title: `Joined ${campaign.brandName}`,
    message: `Create and submit ${campaign.deliverablesRequired} deliverable${
      campaign.deliverablesRequired > 1 ? 's' : ''
    } before ${campaign.deadline} to earn $${campaign.rewardAmount}.`,
    kind: 'campaign',
    targetTab: 'activity',
    targetId: activityId,
    read: false,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `activities/${activityId}`);
  }
}

export async function submitDeliverableInFirestore(
  uid: string,
  profile: CreatorProfile,
  activity: CreatorActivity,
  campaign: Campaign,
  socialAccounts: SocialAccount[],
  existingTransactions: WalletTransaction[],
  payload: {
    title: string;
    mediaUrl: string;
    caption: string;
    format: 'Video' | 'Reel' | 'Short' | 'Post';
  }
): Promise<void> {
  if (!isValidHttpUrl(payload.mediaUrl.trim())) {
    throw new Error('Please provide a valid http:// or https:// content or video link.');
  }
  if (!payload.caption.trim()) {
    throw new Error('Please include submission notes or post caption.');
  }

  const social = socialAccounts.find((s) => s.platform === campaign.platform);
  if (!social || !social.connected) {
    throw new Error(
      `Your ${campaign.platform} account is not linked. Link your account before submitting clips.`
    );
  }

  const nowIso = new Date().toISOString();
  const nowServer = serverTimestamp();
  const subId = randomId('del');
  const platformHandle = social.handle || profile.handle;

  const newDeliverable: DeliverableSubmission = {
    id: subId,
    title: payload.title.trim()
      ? payload.title.trim().slice(0, 100)
      : `Deliverable ${activity.deliverables.length + 1} · ${campaign.title}`,
    mediaUrl: payload.mediaUrl.trim().slice(0, 400),
    platformHandle,
    caption: payload.caption.trim().slice(0, 500),
    format: payload.format,
    submittedAt: nowIso,
    status: 'Submitted',
  };

  const nextDeliverables =
    activity.status === 'Rejected'
      ? [newDeliverable]
      : [...activity.deliverables, newDeliverable];

  const remaining = campaign.deliverablesRequired - nextDeliverables.length;
  const nextStatus: CreatorActivity['status'] = remaining <= 0 ? 'Submitted' : 'Active';

  const batch = writeBatch(db);
  batch.update(doc(db, 'activities', activity.id), {
    deliverables: nextDeliverables,
    status: nextStatus,
    submittedAt: nowServer,
    lastUpdatedAt: nowServer,
    updatedAt: nowServer,
  });

  // Real-time flat submission document for Admin Dashboard
  batch.set(doc(db, 'submissions', subId), {
    id: subId,
    activityId: activity.id,
    campaignId: campaign.id,
    campaignTitle: campaign.title.slice(0, 160),
    brandName: campaign.brandName.slice(0, 100),
    platform: campaign.platform,
    creatorId: uid,
    creatorName: profile.name.slice(0, 100),
    creatorHandle: profile.handle.slice(0, 80),
    title: newDeliverable.title,
    mediaUrl: newDeliverable.mediaUrl,
    platformHandle,
    caption: newDeliverable.caption,
    format: newDeliverable.format,
    status: 'Submitted',
    rewardAmount: campaign.rewardAmount,
    submittedAt: nowServer,
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  if (remaining <= 0) {
    const existingPending = existingTransactions.find(
      (t) =>
        t.campaignId === campaign.id &&
        (t.creatorId ?? uid) === uid &&
        t.type === 'Campaign Reward' &&
        t.status === 'Pending'
    );
    if (!existingPending) {
      const txnId = randomId('txn');
      batch.set(doc(db, 'transactions', txnId), {
        id: txnId,
        creatorId: uid,
        creatorName: profile.name.slice(0, 100),
        type: 'Campaign Reward',
        title: campaign.title.slice(0, 160),
        counterparty: campaign.brandName.slice(0, 120),
        status: 'Pending',
        amount: campaign.rewardAmount,
        fee: 0,
        netAmount: campaign.rewardAmount,
        referenceCode: `PND-${Math.floor(10000 + Math.random() * 90000)}`,
        campaignId: campaign.id,
        activityId: activity.id,
        createdAt: nowServer,
        updatedAt: nowServer,
      });
    }
  }

  const ntfId = randomId('ntf');
  batch.set(doc(db, 'notifications', ntfId), {
    id: ntfId,
    userId: uid,
    title:
      remaining <= 0
        ? `Content submitted to ${campaign.brandName}`
        : `Deliverable ${nextDeliverables.length}/${campaign.deliverablesRequired} uploaded`,
    message:
      remaining <= 0
        ? `All ${campaign.deliverablesRequired} deliverable(s) received and queued for Admin Review.`
        : `Upload ${remaining} more deliverable${remaining > 1 ? 's' : ''} for ${campaign.brandName} to enter review.`,
    kind: remaining <= 0 ? 'review' : 'campaign',
    targetTab: 'activity',
    targetId: activity.id,
    read: false,
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `activities/${activity.id}`);
  }
}

export async function adminReviewActivityInFirestore(
  activity: CreatorActivity,
  campaign: Campaign,
  action: 'start_review' | 'approve' | 'reject' | 'complete',
  feedback?: string
): Promise<void> {
  const creatorId = activity.creatorId || LEGACY_CREATOR_ID;
  const cleanFeedback = typeof feedback === 'string' ? feedback.trim().slice(0, 400) : '';
  const nowServer = serverTimestamp();

  const batch = writeBatch(db);
  const subQuerySnap = await getDocs(
    query(collection(db, 'submissions'), where('activityId', '==', activity.id))
  );

  if (action === 'start_review') {
    const updatedDels = activity.deliverables.map((d) =>
      d.status === 'Submitted' ? { ...d, status: 'Under Review' as const } : d
    );
    batch.update(doc(db, 'activities', activity.id), {
      status: 'Under Review',
      deliverables: updatedDels,
      lastUpdatedAt: nowServer,
      updatedAt: nowServer,
    });
    subQuerySnap.docs.forEach((d) => {
      if (d.data().status === 'Submitted') {
        batch.update(d.ref, { status: 'Under Review', updatedAt: nowServer });
      }
    });
    const ntfId = randomId('ntf');
    batch.set(doc(db, 'notifications', ntfId), {
      id: ntfId,
      userId: creatorId,
      title: `${campaign.brandName} began reviewing your submission`,
      message: `"${campaign.title}" is now Under Review by Admin.`,
      kind: 'review',
      targetTab: 'activity',
      targetId: activity.id,
      read: false,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  } else if (action === 'approve') {
    const resolvedFeedback =
      cleanFeedback || 'Approved by Admin. Full campaign reward credited to your Wallet.';
    const updatedDels = activity.deliverables.map((d) => ({
      ...d,
      status: 'Approved' as const,
      reviewNotes: cleanFeedback || d.reviewNotes || 'Approved by Admin.',
    }));
    batch.update(doc(db, 'activities', activity.id), {
      status: 'Approved',
      brandFeedback: resolvedFeedback,
      deliverables: updatedDels,
      lastUpdatedAt: nowServer,
      updatedAt: nowServer,
    });
    subQuerySnap.docs.forEach((d) => {
      batch.update(d.ref, {
        status: 'Approved',
        reviewNotes: resolvedFeedback,
        updatedAt: nowServer,
      });
    });

    const txnsSnap = await getDocs(
      query(collection(db, 'transactions'), where('creatorId', '==', creatorId))
    );
    const alreadyPaid = txnsSnap.docs.some(
      (t) =>
        t.data().campaignId === campaign.id &&
        t.data().type === 'Campaign Reward' &&
        t.data().status === 'Completed'
    );
    if (!alreadyPaid) {
      const pendingDoc = txnsSnap.docs.find(
        (t) =>
          t.data().campaignId === campaign.id &&
          t.data().type === 'Campaign Reward' &&
          t.data().status === 'Pending'
      );
      if (pendingDoc) {
        batch.update(pendingDoc.ref, {
          status: 'Completed',
          referenceCode: `RWD-${Math.floor(10000 + Math.random() * 90000)}`,
          updatedAt: nowServer,
        });
      } else {
        const txnId = randomId('txn');
        batch.set(doc(db, 'transactions', txnId), {
          id: txnId,
          creatorId,
          creatorName: activity.creatorName || 'Creator',
          type: 'Campaign Reward',
          title: campaign.title.slice(0, 160),
          counterparty: campaign.brandName.slice(0, 120),
          status: 'Completed',
          amount: campaign.rewardAmount,
          fee: 0,
          netAmount: campaign.rewardAmount,
          referenceCode: `RWD-${Math.floor(10000 + Math.random() * 90000)}`,
          campaignId: campaign.id,
          activityId: activity.id,
          createdAt: nowServer,
          updatedAt: nowServer,
        });
      }
    }

    const ntfId = randomId('ntf');
    batch.set(doc(db, 'notifications', ntfId), {
      id: ntfId,
      userId: creatorId,
      title: `Approved · $${campaign.rewardAmount.toFixed(2)} added to Wallet`,
      message: `${campaign.brandName} approved your content for "${campaign.title}". Funds are ready to withdraw.`,
      kind: 'wallet',
      targetTab: 'wallet',
      targetId: activity.id,
      read: false,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  } else if (action === 'complete') {
    batch.update(doc(db, 'activities', activity.id), {
      status: 'Completed',
      lastUpdatedAt: nowServer,
      updatedAt: nowServer,
    });
    const ntfId = randomId('ntf');
    batch.set(doc(db, 'notifications', ntfId), {
      id: ntfId,
      userId: creatorId,
      title: 'Campaign marked Completed',
      message: `"${campaign.title}" with ${campaign.brandName} is settled and archived in Completed.`,
      kind: 'review',
      targetTab: 'activity',
      targetId: activity.id,
      read: false,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  } else if (action === 'reject') {
    const resolvedFeedback =
      cleanFeedback ||
      'Admin requested a revision: ensure product label is clearly framed in the opening 3 seconds and resubmit.';
    const updatedDels = activity.deliverables.map((d) => ({
      ...d,
      status: 'Rejected' as const,
      reviewNotes: resolvedFeedback,
    }));
    batch.update(doc(db, 'activities', activity.id), {
      status: 'Rejected',
      brandFeedback: resolvedFeedback,
      deliverables: updatedDels,
      lastUpdatedAt: nowServer,
      updatedAt: nowServer,
    });
    subQuerySnap.docs.forEach((d) => {
      batch.update(d.ref, {
        status: 'Rejected',
        reviewNotes: resolvedFeedback,
        updatedAt: nowServer,
      });
    });

    const txnsSnap = await getDocs(
      query(collection(db, 'transactions'), where('creatorId', '==', creatorId))
    );
    txnsSnap.docs.forEach((t) => {
      if (
        t.data().campaignId === campaign.id &&
        t.data().type === 'Campaign Reward' &&
        t.data().status === 'Pending'
      ) {
        batch.delete(t.ref);
      }
    });

    const ntfId = randomId('ntf');
    batch.set(doc(db, 'notifications', ntfId), {
      id: ntfId,
      userId: creatorId,
      title: `Revision requested by ${campaign.brandName}`,
      message: resolvedFeedback,
      kind: 'review',
      targetTab: 'activity',
      targetId: activity.id,
      read: false,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `activities/${activity.id}`);
  }
}

export async function createCampaignInFirestore(
  uid: string,
  isAdmin: boolean,
  payload: {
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
  }
): Promise<void> {
  const id = randomId('cmp');
  const numericReward = Math.round(Number(payload.rewardAmount) || 400);
  const totalSlots = 20;
  const deliverablesRequired = Math.max(1, Math.min(10, Number(payload.deliverablesRequired) || 1));
  const now = serverTimestamp();

  const campaignDoc = {
    id,
    createdBy: uid,
    status: isAdmin ? 'Active' : 'Pending Approval',
    brandName: payload.brandName.trim().slice(0, 100),
    brandCategory: payload.brandCategory.trim().slice(0, 80) || 'Brand Drop',
    title: payload.title.trim().slice(0, 160),
    accentTone: '#1D4ED8',
    contentRequirement: payload.contentRequirement.trim().slice(0, 400),
    fullBrief: payload.contentRequirement.trim().slice(0, 1200),
    rules:
      payload.rules.length > 0
        ? payload.rules.slice(0, 20).map((r) => r.trim().slice(0, 200))
        : ['Follow brand brief accurately', 'Include clear product framing', 'Submit original HD content'],
    deliverablesRequired,
    deliverableFormat: `${payload.platform} Video`,
    rewardAmount: numericReward,
    deadline: payload.deadline || '2026-12-30',
    platform: payload.platform,
    verificationRequired: Boolean(payload.verificationRequired),
    minFollowers: 1000,
    totalSlots,
    filledSlots: 0,
    totalBudget: totalSlots * numericReward,
    paidOutAmount: 0,
    rateLabel: `$${Math.round(numericReward / deliverablesRequired)} / asset`,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'campaigns', id), campaignDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `campaigns/${id}`);
  }
}

export async function adminApproveCampaignInFirestore(
  campaignId: string,
  status: CampaignStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'campaigns', campaignId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `campaigns/${campaignId}`);
  }
}

export async function requestWithdrawalInFirestore(
  uid: string,
  profile: CreatorProfile,
  summary: WalletSummary,
  activities: CreatorActivity[],
  paymentMethods: PaymentMethod[],
  payload: { amount: number; paymentMethodId: string }
): Promise<WalletTransaction> {
  const numAmount = Number(payload.amount);
  const totalClipViews = activities.reduce((sum, act) => {
    return (
      sum +
      act.deliverables.reduce((dSum, del) => {
        let hash = 0;
        for (let i = 0; i < del.id.length; i += 1) {
          hash = (hash * 31 + del.id.charCodeAt(i)) % 100000;
        }
        const isApproved =
          del.status === 'Approved' || act.status === 'Approved' || act.status === 'Completed';
        const isRejected = del.status === 'Rejected' || act.status === 'Rejected';
        const views = isApproved
          ? 28000 + (hash % 84000)
          : isRejected
            ? 4200 + (hash % 14000)
            : 8500 + (hash % 29000);
        return dSum + views;
      }, 0)
    );
  }, 0);

  if (totalClipViews < 10000) {
    throw new Error('Campaigns require 10k+ views across all clips before payout approval.');
  }
  if (!Number.isFinite(numAmount) || numAmount < 10 || summary.availableBalance < 10) {
    throw new Error('You need at least $10.00 in verified earnings to withdraw.');
  }
  if (numAmount > summary.availableBalance) {
    throw new Error('Withdrawal amount exceeds your available balance.');
  }

  const method = paymentMethods.find((m) => m.id === payload.paymentMethodId);
  if (!method || !method.verified) {
    throw new Error('Please select a verified payout method.');
  }

  const fee = method.gateway === 'Instant Debit' ? Number((numAmount * 0.015).toFixed(2)) : 0;
  const netAmount = Number((numAmount - fee).toFixed(2));
  const ref = `WD-${Math.floor(10000 + Math.random() * 90000)}`;
  const txnId = randomId('txn');
  const payoutId = randomId('pay');
  const nowServer = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'transactions', txnId), {
    id: txnId,
    creatorId: uid,
    creatorName: profile.name.slice(0, 100),
    type: 'Withdrawal',
    title: `Payout to ${method.label}`.slice(0, 160),
    counterparty: `${method.gateway} · ${method.maskedAccount}`.slice(0, 120),
    status: 'Pending',
    amount: -Number(numAmount.toFixed(2)),
    fee,
    netAmount,
    referenceCode: ref,
    paymentMethodId: method.id,
    gateway: method.gateway,
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  batch.set(doc(db, 'payouts', payoutId), {
    id: payoutId,
    creatorId: uid,
    creatorName: profile.name.slice(0, 100),
    creatorEmail: profile.email.slice(0, 160),
    transactionId: txnId,
    paymentMethodId: method.id,
    gateway: method.gateway,
    maskedAccount: method.maskedAccount,
    amount: Number(numAmount.toFixed(2)),
    fee,
    netAmount,
    referenceCode: ref,
    status: 'Pending',
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  const ntfId = randomId('ntf');
  batch.set(doc(db, 'notifications', ntfId), {
    id: ntfId,
    userId: uid,
    title: `Withdrawal requested · $${netAmount.toFixed(2)}`,
    message: `Queued for Admin approval via ${method.gateway} (${method.maskedAccount}) · Ref ${ref}.`,
    kind: 'wallet',
    targetTab: 'wallet',
    read: false,
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payouts/${payoutId}`);
  }

  return {
    id: txnId,
    creatorId: uid,
    creatorName: profile.name,
    type: 'Withdrawal',
    title: `Payout to ${method.label}`,
    counterparty: `${method.gateway} · ${method.maskedAccount}`,
    status: 'Pending',
    amount: -Number(numAmount.toFixed(2)),
    fee,
    netAmount,
    referenceCode: ref,
    paymentMethodId: method.id,
    gateway: method.gateway,
    createdAt: new Date().toISOString(),
  };
}

export async function adminUpdatePayoutStatusInFirestore(
  payout: PayoutRequest,
  status: 'Completed' | 'Failed'
): Promise<void> {
  const nowServer = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'payouts', payout.id), {
    status,
    updatedAt: nowServer,
  });
  if (payout.transactionId) {
    batch.update(doc(db, 'transactions', payout.transactionId), {
      status,
      updatedAt: nowServer,
    });
  }
  const ntfId = randomId('ntf');
  batch.set(doc(db, 'notifications', ntfId), {
    id: ntfId,
    userId: payout.creatorId,
    title:
      status === 'Completed'
        ? `Payout approved · $${payout.netAmount.toFixed(2)}`
        : `Payout rejected · ${payout.referenceCode}`,
    message:
      status === 'Completed'
        ? `Your withdrawal via ${payout.gateway} (${payout.maskedAccount || ''}) is completed.`
        : `Your withdrawal request ${payout.referenceCode} was declined and returned to balance.`,
    kind: 'wallet',
    targetTab: 'wallet',
    read: false,
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payouts/${payout.id}`);
  }
}

export async function adminUpdateBrandStatusInFirestore(
  brandId: string,
  status: 'active' | 'rejected'
): Promise<void> {
  const nowServer = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'brands', brandId), {
    status,
    updatedAt: nowServer,
  });
  batch.update(doc(db, 'users', brandId), {
    status: status === 'active' ? 'active' : 'suspended',
    updatedAt: nowServer,
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `brands/${brandId}`);
  }
}

export async function addPaymentMethodInFirestore(
  uid: string,
  existingMethods: PaymentMethod[],
  payload: {
    gateway: PaymentMethod['gateway'];
    label: string;
    accountLast4: string;
    institution: string;
  }
): Promise<void> {
  const digits = String(payload.accountLast4 ?? '').replace(/\D/g, '').slice(-4);
  if (digits.length < 4) {
    throw new Error('Provide a valid mobile number or the last 4 digits.');
  }

  const isInstantDebit = payload.gateway === 'Instant Debit';
  const isSomaliaMobile =
    payload.gateway === 'EVC Plus' ||
    payload.gateway === 'ZAAD' ||
    payload.gateway === 'Sahal' ||
    payload.gateway === 'eDahab';

  const id = randomId('pm');
  const nowServer = serverTimestamp();

  const methodDoc = {
    id,
    creatorId: uid,
    gateway: payload.gateway,
    label: payload.label.trim().slice(0, 80),
    maskedAccount: `•••• ${digits}`,
    institution: payload.institution.trim().slice(0, 80),
    isDefault: existingMethods.length === 0,
    verified: true,
    payoutSpeed: isSomaliaMobile
      ? 'Instant mobile payout'
      : isInstantDebit
        ? 'Instant (< 30 min)'
        : '1–2 business days',
    feeLabel: isInstantDebit ? '1.5% instant fee' : '$0.00 fee',
    addedAt: nowServer,
    createdAt: nowServer,
    updatedAt: nowServer,
  };

  try {
    await setDoc(doc(db, 'paymentMethods', id), methodDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `paymentMethods/${id}`);
  }
}

export async function setDefaultPaymentMethodInFirestore(
  methods: PaymentMethod[],
  targetId: string
): Promise<void> {
  const batch = writeBatch(db);
  const nowServer = serverTimestamp();
  methods.forEach((m) => {
    batch.update(doc(db, 'paymentMethods', m.id), {
      isDefault: m.id === targetId,
      updatedAt: nowServer,
    });
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `paymentMethods/${targetId}`);
  }
}

export async function removePaymentMethodInFirestore(
  methods: PaymentMethod[],
  targetId: string
): Promise<void> {
  if (methods.length <= 1) {
    throw new Error('At least one verified payout method must remain linked.');
  }
  const remaining = methods.filter((m) => m.id !== targetId);
  try {
    await deleteDoc(doc(db, 'paymentMethods', targetId));
    if (!remaining.some((m) => m.isDefault) && remaining[0]) {
      await updateDoc(doc(db, 'paymentMethods', remaining[0].id), {
        isDefault: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `paymentMethods/${targetId}`);
  }
}

export async function connectSocialAccountInFirestore(
  uid: string,
  platform: SocialPlatform,
  payload: { handle: string; profileUrl: string; followers: number }
): Promise<void> {
  const cleanHandle =
    payload.handle.trim().startsWith('@') || platform === 'YouTube' || platform === 'Facebook'
      ? payload.handle.trim().slice(0, 60)
      : `@${payload.handle.trim().slice(0, 59)}`;

  const defaultBase: Record<SocialPlatform, string> = {
    TikTok: 'https://tiktok.com/',
    Instagram: 'https://instagram.com/',
    YouTube: 'https://youtube.com/',
    Facebook: 'https://facebook.com/',
  };
  const resolvedUrl =
    payload.profileUrl.trim() || `${defaultBase[platform]}${cleanHandle.replace(/^@/, '')}`;
  if (!isValidHttpUrl(resolvedUrl)) {
    throw new Error('Invalid profile URL.');
  }

  const docId = `${uid}_${platform}`;
  const ref = doc(db, 'socialAccounts', docId);
  const nowServer = serverTimestamp();

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        connected: true,
        verified: true,
        handle: cleanHandle,
        profileUrl: resolvedUrl,
        followers: Math.max(500, Math.min(10000000, Number(payload.followers) || 18500)),
        engagementRate: '4.9%',
        verifiedAt: nowServer,
        updatedAt: nowServer,
      });
    } else {
      await setDoc(ref, {
        id: docId,
        creatorId: uid,
        platform,
        connected: true,
        verified: true,
        handle: cleanHandle,
        profileUrl: resolvedUrl,
        followers: Math.max(500, Math.min(10000000, Number(payload.followers) || 18500)),
        engagementRate: '4.9%',
        verifiedAt: nowServer,
        createdAt: nowServer,
        updatedAt: nowServer,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `socialAccounts/${docId}`);
  }
}

export async function disconnectSocialAccountInFirestore(
  uid: string,
  platform: SocialPlatform
): Promise<void> {
  const docId = `${uid}_${platform}`;
  const ref = doc(db, 'socialAccounts', docId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        connected: false,
        verified: false,
        handle: '',
        profileUrl: '',
        followers: 0,
        engagementRate: '0%',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `socialAccounts/${docId}`);
  }
}

export async function updateUserProfileInFirestore(
  uid: string,
  patch: Partial<CreatorProfile>
): Promise<void> {
  const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.name === 'string' && patch.name.trim()) allowed.name = patch.name.trim().slice(0, 80);
  if (typeof patch.handle === 'string' && patch.handle.trim()) allowed.handle = patch.handle.trim().slice(0, 60);
  if (typeof patch.bio === 'string') allowed.bio = patch.bio.trim().slice(0, 320);
  if (typeof patch.location === 'string') allowed.location = patch.location.trim().slice(0, 80);
  if (typeof patch.niche === 'string') allowed.niche = patch.niche.trim().slice(0, 80);
  if (typeof patch.language === 'string' && patch.language.trim()) allowed.language = patch.language.trim().slice(0, 40);
  if (typeof patch.showOnPublicLeaderboards === 'boolean') {
    allowed.showOnPublicLeaderboards = patch.showOnPublicLeaderboards;
  }
  if (
    typeof patch.avatarUrl === 'string' &&
    (isValidHttpUrl(patch.avatarUrl) || patch.avatarUrl.startsWith('data:image/')) &&
    patch.avatarUrl.length <= 350000
  ) {
    allowed.avatarUrl = patch.avatarUrl;
  }
  if (typeof patch.twoFactorEnabled === 'boolean') allowed.twoFactorEnabled = patch.twoFactorEnabled;
  if (typeof patch.autoWithdrawThreshold === 'number' && patch.autoWithdrawThreshold >= 0) {
    allowed.autoWithdrawThreshold = Math.min(10000, Math.round(patch.autoWithdrawThreshold));
  }
  if (patch.notificationPrefs && typeof patch.notificationPrefs === 'object') {
    allowed.notificationPrefs = {
      campaignInvites: Boolean(patch.notificationPrefs.campaignInvites),
      submissionStatus: Boolean(patch.notificationPrefs.submissionStatus),
      brandFeedback: Boolean(patch.notificationPrefs.brandFeedback),
      walletPayouts: Boolean(patch.notificationPrefs.walletPayouts),
    };
  }

  try {
    await updateDoc(doc(db, 'users', uid), allowed);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function toggleSavedCampaignInFirestore(
  uid: string,
  currentSavedIds: string[],
  campaignId: string
): Promise<string[]> {
  const exists = currentSavedIds.includes(campaignId);
  const nextIds = exists
    ? currentSavedIds.filter((id) => id !== campaignId)
    : [...currentSavedIds, campaignId];
  try {
    await updateDoc(doc(db, 'users', uid), {
      savedCampaignIds: nextIds,
      updatedAt: serverTimestamp(),
    });
    return nextIds;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function submitSupportTicketInFirestore(
  uid: string,
  payload: { subject: string; category: string; message: string }
): Promise<void> {
  const id = randomId('tkt');
  const nowServer = serverTimestamp();
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      id,
      creatorId: uid,
      subject: payload.subject.trim().slice(0, 140),
      category: payload.category.trim().slice(0, 80) || 'General',
      message: payload.message.trim().slice(0, 1200),
      status: 'Open',
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function markNotificationReadInFirestore(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function markAllNotificationsReadInFirestore(
  notifications: NotificationItem[]
): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  const nowServer = serverTimestamp();
  unread.forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), {
      read: true,
      updatedAt: nowServer,
    });
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}
