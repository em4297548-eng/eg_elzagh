import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "..", ".data");
const STORE_PATH = path.resolve(DATA_DIR, "store.json");

export type PlanTier = string;
export type UserStatus = "active" | "suspended";
export type PayoutMethodType =
  | "bank_iban"
  | "mobile_wallet"
  | "instapay"
  | "paypal";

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

export const DEFAULT_PLANS: PlanDefinition[] = [
  {
    id: "free",
    name: "الباقة المجانية",
    priceUsd: 0,
    priceLabel: "$0 / شهرياً",
    charLimit: 60000,
    clipsLimit: 10,
    maxScenesPerVideo: 20,
    isActive: true,
    isFeatured: false,
    features: [
      "60,000 حرف شهرياً (يدعم قصصاً تتجاوز 2,000 كلمة)",
      "حتى 10 فيديوهات شهرياً و20 مشهداً للفيديو",
      "تصدير HD ليوتيوب وريلز وتيك توك",
      "دعم جميع اللغات واللهجات",
    ],
  },
  {
    id: "pro",
    name: "الباقة الاحترافية (Pro)",
    priceUsd: 19,
    priceLabel: "$19 / شهرياً",
    charLimit: 250000,
    clipsLimit: 80,
    maxScenesPerVideo: 20,
    isActive: true,
    isFeatured: true,
    features: [
      "250,000 حرف شهرياً",
      "حتى 80 فيديو احترافي شهرياً",
      "حتى 20 مشهداً سينمائياً متزامناً للفيديو",
      "ترخيص تجاري لقنوات يوتيوب وتيك توك",
    ],
  },
  {
    id: "business",
    name: "باقة الوكالات والأعمال",
    priceUsd: 49,
    priceLabel: "$49 / شهرياً",
    charLimit: 1000000,
    clipsLimit: 400,
    maxScenesPerVideo: 20,
    isActive: true,
    isFeatured: false,
    features: [
      "1,000,000 حرف شهرياً",
      "حتى 400 فيديو شهرياً",
      "أولوية معالجة الصوت والنص والصور",
      "حقوق بث كاملة لعدة قنوات",
    ],
  },
];

export interface UserRecord {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  role: "user";
  plan: PlanTier;
  charLimit: number;
  charsUsed: number;
  clipsLimit: number;
  clipsUsed: number;
  status: UserStatus;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  acceptedTermsAt?: string;
  createdAt: string;
  lastActiveAt: string;
}

export interface UpgradeRequestRecord {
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

export interface PayoutAccountRecord {
  id: string;
  label: string;
  methodType: PayoutMethodType;
  providerName: string;
  beneficiaryName: string;
  encryptedIdentifier: string;
  maskedIdentifier: string;
  publicReceivingHint: string;
  isDefault: boolean;
  createdAt: string;
}

export interface WithdrawalRecord {
  id: string;
  payoutAccountId: string;
  payoutAccountLabel: string;
  maskedDestination: string;
  amountUsd: number;
  source?: "stripe" | "manual";
  stripePayoutId?: string;
  status: "completed" | "pending" | "in_transit" | "paid" | "failed";
  createdAt: string;
}

export interface SecurityAuditEvent {
  id: string;
  eventType:
    | "login_success"
    | "login_failed"
    | "admin_login"
    | "register"
    | "payout_added"
    | "payout_removed"
    | "withdrawal"
    | "plan_approved"
    | "plan_created"
    | "plan_updated"
    | "plan_deleted"
    | "settings_updated"
    | "credentials_updated"
    | "user_updated"
    | "user_deleted"
    | "stripe_payment_verified"
    | "stripe_subscription_cancelled"
    | "stripe_payout";
  actor: string;
  detail: string;
  ip: string;
  createdAt: string;
}

export interface AdminRecord {
  username: string;
  passwordHash: string;
  claimedAt: string;
}

export interface StoreSettings {
  studioName: string;
  announcementText: string;
  defaultFreeCharLimit: number;
  defaultFreeClipsLimit: number;
  allowGuestCreation: boolean;
  defaultUiLang: "ar" | "en" | "fr" | "es" | "tr";
}

export interface StoreSchema {
  admin: AdminRecord | null;
  plans: PlanDefinition[];
  users: UserRecord[];
  upgradeRequests: UpgradeRequestRecord[];
  payoutAccounts: PayoutAccountRecord[];
  withdrawals: WithdrawalRecord[];
  processedStripeSessionIds: string[];
  auditLog: SecurityAuditEvent[];
  settings: StoreSettings;
}

const DEFAULT_STORE: StoreSchema = {
  admin: null,
  plans: DEFAULT_PLANS,
  users: [],
  upgradeRequests: [],
  payoutAccounts: [],
  withdrawals: [],
  processedStripeSessionIds: [],
  auditLog: [],
  settings: {
    studioName: "مَشْهَد استوديو",
    announcementText: "",
    defaultFreeCharLimit: 60000,
    defaultFreeClipsLimit: 10,
    allowGuestCreation: true,
    defaultUiLang: "ar",
  },
};

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString("hex");

const PAYOUT_KEY = crypto
  .createHash("sha256")
  .update(process.env.PAYOUT_ENCRYPTION_KEY || SESSION_SECRET, "utf8")
  .digest();

let writeQueue: Promise<void> = Promise.resolve();

function ensureStoreExists(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), "utf8");
  }
}

export function readStore(): StoreSchema {
  ensureStoreExists();
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    const plans =
      Array.isArray(parsed.plans) && parsed.plans.length > 0
        ? parsed.plans
        : structuredClone(DEFAULT_PLANS);

    return {
      admin: parsed.admin ?? null,
      plans,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      upgradeRequests: Array.isArray(parsed.upgradeRequests)
        ? parsed.upgradeRequests
        : [],
      payoutAccounts: Array.isArray(parsed.payoutAccounts)
        ? parsed.payoutAccounts
        : [],
      withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
      processedStripeSessionIds: Array.isArray(
        parsed.processedStripeSessionIds
      )
        ? parsed.processedStripeSessionIds
        : [],
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      settings: {
        studioName:
          parsed.settings?.studioName || DEFAULT_STORE.settings.studioName,
        announcementText: parsed.settings?.announcementText ?? "",
        defaultFreeCharLimit:
          parsed.settings?.defaultFreeCharLimit ??
          DEFAULT_STORE.settings.defaultFreeCharLimit,
        defaultFreeClipsLimit:
          parsed.settings?.defaultFreeClipsLimit ??
          DEFAULT_STORE.settings.defaultFreeClipsLimit,
        allowGuestCreation:
          parsed.settings?.allowGuestCreation ??
          DEFAULT_STORE.settings.allowGuestCreation,
        defaultUiLang:
          parsed.settings?.defaultUiLang ||
          DEFAULT_STORE.settings.defaultUiLang,
      },
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function mutateStore<T>(fn: (store: StoreSchema) => T): Promise<T> {
  const next = writeQueue.then(() => {
    const store = readStore();
    const result = fn(store);
    ensureStoreExists();
    const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf8");
    fs.renameSync(tmpPath, STORE_PATH);
    return result;
  });
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function findPlanById(store: StoreSchema, planId: string): PlanDefinition | undefined {
  return store.plans.find((p) => p.id === planId);
}

export function appendAuditEvent(
  store: StoreSchema,
  event: Omit<SecurityAuditEvent, "id" | "createdAt">
): void {
  store.auditLog.unshift({
    id: crypto.randomUUID(),
    ...event,
    createdAt: new Date().toISOString(),
  });
  if (store.auditLog.length > 100) {
    store.auditLog = store.auditLog.slice(0, 100);
  }
}

export function encryptSensitiveValue(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", PAYOUT_KEY, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function maskIdentifier(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 4) return "••••";
  if (clean.includes("@")) {
    const [local, domain] = clean.split("@");
    const visible = local.slice(0, 2);
    return `${visible}••••@${domain}`;
  }
  const last4 = clean.slice(-4);
  return `•••• •••• ${last4}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SessionPayload {
  sub: string;
  username: string;
  role: "user" | "admin";
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const body = Buffer.from(JSON.stringify(fullPayload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(body)
    .digest("base64url");

  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    if (
      (parsed.role !== "user" && parsed.role !== "admin") ||
      typeof parsed.sub !== "string"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeUserPublic(user: UserRecord) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    plan: user.plan,
    charLimit: user.charLimit,
    charsUsed: user.charsUsed,
    clipsLimit: user.clipsLimit,
    clipsUsed: user.clipsUsed,
    status: user.status,
    hasStripeSubscription: Boolean(user.stripeSubscriptionId),
    acceptedTermsAt: user.acceptedTermsAt,
    createdAt: user.createdAt,
    lastActiveAt: user.lastActiveAt,
  };
}

export function sanitizePayoutAccountForAdmin(acc: PayoutAccountRecord) {
  return {
    id: acc.id,
    label: acc.label,
    methodType: acc.methodType,
    providerName: acc.providerName,
    beneficiaryName: acc.beneficiaryName,
    maskedIdentifier: acc.maskedIdentifier,
    publicReceivingHint: acc.publicReceivingHint,
    isDefault: acc.isDefault,
    createdAt: acc.createdAt,
  };
}
