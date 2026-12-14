export type NavSection = 'discover' | 'activity' | 'analytics' | 'wallet' | 'profile';

export type UserRole = 'creator' | 'brand' | 'admin';

export type SocialPlatform = 'TikTok' | 'Instagram' | 'YouTube' | 'Facebook';

export type ActivityStatus =
  | 'Active'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Completed';

export type CampaignLabel = 'Music' | 'Logo' | 'Clipping' | 'UGC';

export type CampaignStatus = 'Active' | 'Pending Approval' | 'Paused' | 'Completed';

export interface CampaignMediaItem {
  id: string;
  type: 'image' | 'video';
  url: string;
  posterUrl?: string;
  caption?: string;
}

export interface Campaign {
  id: string;
  createdBy?: string;
  status?: CampaignStatus;
  brandName: string;
  brandCategory: string;
  contentLabel?: CampaignLabel;
  title: string;
  imageUrl?: string;
  mediaGallery?: CampaignMediaItem[];
  accentTone: string;
  contentRequirement: string;
  fullBrief: string;
  rules: string[];
  deliverablesRequired: number;
  deliverableFormat: string;
  rewardAmount: number;
  deadline: string;
  platform: SocialPlatform;
  verificationRequired: boolean;
  minFollowers: number;
  totalSlots: number;
  filledSlots: number;
  totalBudget?: number;
  paidOutAmount?: number;
  rateLabel?: string;
  createdAt: string;
}

export interface DeliverableSubmission {
  id: string;
  title: string;
  mediaUrl: string;
  platformHandle: string;
  caption: string;
  format: 'Video' | 'Reel' | 'Short' | 'Post';
  submittedAt: string;
  status: 'Submitted' | 'Under Review' | 'Approved' | 'Rejected';
  reviewNotes?: string;
}

export interface CreatorActivity {
  id: string;
  creatorId?: string;
  creatorName?: string;
  creatorHandle?: string;
  campaignId: string;
  status: ActivityStatus;
  joinedAt: string;
  submittedAt?: string;
  lastUpdatedAt: string;
  deliverables: DeliverableSubmission[];
  rewardAmount: number;
  brandFeedback?: string;
}

export interface VideoSubmission {
  id: string;
  activityId: string;
  campaignId: string;
  campaignTitle?: string;
  brandName?: string;
  platform: SocialPlatform;
  creatorId: string;
  creatorName?: string;
  creatorHandle?: string;
  title: string;
  mediaUrl: string;
  platformHandle?: string;
  caption: string;
  format: 'Video' | 'Reel' | 'Short' | 'Post';
  status: 'Submitted' | 'Under Review' | 'Approved' | 'Rejected';
  reviewNotes?: string;
  rewardAmount?: number;
  submittedAt: string;
}

export interface WalletTransaction {
  id: string;
  creatorId?: string;
  creatorName?: string;
  type: 'Campaign Reward' | 'Withdrawal';
  title: string;
  counterparty: string;
  status: 'Pending' | 'Processing' | 'Completed' | 'Failed';
  amount: number;
  fee: number;
  netAmount: number;
  referenceCode: string;
  paymentMethodId?: string;
  gateway?: string;
  createdAt: string;
  campaignId?: string;
  activityId?: string;
}

export interface PayoutRequest {
  id: string;
  creatorId: string;
  creatorName?: string;
  creatorEmail?: string;
  transactionId: string;
  paymentMethodId?: string;
  gateway: PaymentMethod['gateway'];
  maskedAccount?: string;
  amount: number;
  fee: number;
  netAmount: number;
  referenceCode: string;
  status: 'Pending' | 'Processing' | 'Completed' | 'Failed';
  createdAt: string;
}

export interface PaymentMethod {
  id: string;
  creatorId?: string;
  gateway:
    | 'Stripe Express'
    | 'Bank ACH'
    | 'Instant Debit'
    | 'PayPal'
    | 'EVC Plus'
    | 'ZAAD'
    | 'Sahal'
    | 'eDahab';
  label: string;
  maskedAccount: string;
  institution: string;
  isDefault: boolean;
  verified: boolean;
  payoutSpeed: string;
  feeLabel: string;
  addedAt: string;
}

export interface SocialAccount {
  id?: string;
  creatorId?: string;
  platform: SocialPlatform;
  connected: boolean;
  verified: boolean;
  handle: string;
  profileUrl: string;
  followers: number;
  engagementRate: string;
  verifiedAt?: string;
}

export interface NotificationPrefs {
  campaignInvites: boolean;
  submissionStatus: boolean;
  brandFeedback: boolean;
  walletPayouts: boolean;
}

export interface CreatorProfile {
  uid?: string;
  role?: UserRole;
  accountStatus?: 'active' | 'pending' | 'suspended';
  name: string;
  handle: string;
  email: string;
  bio: string;
  location: string;
  avatarUrl: string;
  niche: string;
  companyName?: string;
  website?: string;
  brandCategory?: string;
  levelName: string;
  levelNumber: number;
  completedCampaignsCount: number;
  nextLevelTarget: number;
  kycVerified: boolean;
  taxFormSubmitted: boolean;
  twoFactorEnabled: boolean;
  autoWithdrawThreshold: number;
  currency: 'USD';
  language?: string;
  showOnPublicLeaderboards?: boolean;
  notificationPrefs: NotificationPrefs;
}

export interface CreatorRegistration {
  uid: string;
  name: string;
  handle: string;
  email: string;
  niche?: string;
  location?: string;
  status: 'active' | 'pending' | 'suspended';
  createdAt: string;
}

export interface BrandRegistration {
  uid: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  brandCategory?: string;
  website?: string;
  status: 'pending' | 'active' | 'rejected';
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId?: string;
  title: string;
  message: string;
  kind: 'campaign' | 'review' | 'wallet' | 'social';
  targetTab: NavSection;
  targetId?: string;
  read: boolean;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  creatorId?: string;
  subject: string;
  category: string;
  message: string;
  status: 'Open' | 'Resolved';
  createdAt: string;
}

export interface WalletSummary {
  totalEarnings: number;
  availableBalance: number;
  pendingRewards: number;
  completedRewards: number;
  completedCount: number;
}

export interface MarketplaceState {
  campaigns: Campaign[];
  activities: CreatorActivity[];
  transactions: WalletTransaction[];
  paymentMethods: PaymentMethod[];
  socialAccounts: SocialAccount[];
  profile: CreatorProfile;
  notifications: NotificationItem[];
  supportTickets: SupportTicket[];
  walletSummary: WalletSummary;
  savedCampaignIds: string[];
}
