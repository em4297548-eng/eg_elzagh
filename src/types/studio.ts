export type PlanTier = string;
export type UserStatus = "active" | "suspended";
export type PayoutMethodType = "bank_iban" | "mobile_wallet" | "instapay" | "paypal";

export interface AccountProfile {
  id: string;
  username: string;
  displayName: string;
  role: "user" | "admin";
  plan: PlanTier;
  charLimit: number;
  charsUsed: number;
  clipsLimit: number;
  clipsUsed: number;
  status: UserStatus;
  hasStripeSubscription?: boolean;
  acceptedTermsAt?: string;
  createdAt?: string;
  lastActiveAt?: string;
}

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  priceUsd: number;
  priceLabel: string;
  charLimit: number;
  clipsLimit: number;
  maxScenesPerVideo: number;
  isActive: boolean;
  isFeatured?: boolean;
  features: string[];
}

export interface ReceivingChannel {
  id: string;
  label: string;
  providerName: string;
  beneficiaryName: string;
  receivingHint: string;
}

export interface UpgradeRequestItem {
  id: string;
  userId: string;
  username: string;
  requestedPlan: PlanTier;
  amountUsd: number;
  paymentChannel?: string;
  transactionRef?: string;
  note: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  resolvedAt?: string;
}

export interface PayoutAccountSummary {
  id: string;
  label: string;
  methodType: PayoutMethodType;
  providerName: string;
  beneficiaryName: string;
  maskedIdentifier: string;
  publicReceivingHint: string;
  isDefault: boolean;
  createdAt: string;
}

export interface WithdrawalItem {
  id: string;
  payoutAccountId: string;
  payoutAccountLabel: string;
  maskedDestination: string;
  amountUsd: number;
  source?: "stripe" | "manual";
  stripePayoutId?: string;
  status: string;
  createdAt: string;
}

export interface StripeBalanceData {
  configured: boolean;
  availableUsd?: number;
  pendingUsd?: number;
  externalBanks?: {
    id: string;
    object?: string;
    bankName: string;
    last4: string;
    currency: string;
  }[];
  recentPayouts?: {
    id: string;
    amountUsd: number;
    currency: string;
    status: string;
    arrivalDate: string;
    createdAt: string;
  }[];
  error?: string;
}

export interface SecurityAuditEvent {
  id: string;
  eventType: string;
  actor: string;
  detail: string;
  ip: string;
  createdAt: string;
}

export interface StoreSettings {
  studioName: string;
  announcementText: string;
  defaultFreeCharLimit: number;
  defaultFreeClipsLimit: number;
  allowGuestCreation: boolean;
  defaultUiLang: "ar" | "en" | "fr" | "es" | "tr";
}

export interface AdminOverviewData {
  users: AccountProfile[];
  plans: PlanDefinition[];
  upgradeRequests: UpgradeRequestItem[];
  payoutAccounts: PayoutAccountSummary[];
  withdrawals: WithdrawalItem[];
  auditLog: SecurityAuditEvent[];
  settings: StoreSettings;
  stripeEnabled?: boolean;
  stats: {
    totalUsers: number;
    activePaidUsers: number;
    totalCharsUsed: number;
    totalClipsUsed: number;
    pendingRequests: number;
    grossRevenueUsd: number;
    withdrawnUsd: number;
    availableBalanceUsd: number;
  };
}
