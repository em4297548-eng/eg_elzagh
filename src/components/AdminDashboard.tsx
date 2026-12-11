import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  Check,
  X,
  RotateCcw,
  Save,
  Landmark,
  Lock,
  Trash2,
  ArrowDownToLine,
  Shield,
  CreditCard,
  Plus,
  Settings,
  Users,
  Layers,
  KeyRound,
} from "lucide-react";
import type { UiLang } from "../data/i18n";
import type {
  AccountProfile,
  AdminOverviewData,
  PayoutMethodType,
  PlanDefinition,
  StripeBalanceData,
} from "../types/studio";

interface AdminDashboardProps {
  token: string;
  uiLang: UiLang;
  onConfigUpdated?: () => void;
  onOwnerTokenUpdated?: (token: string, account: AccountProfile) => void;
}

const METHOD_LABELS: Record<PayoutMethodType, string> = {
  bank_iban: "حساب بنكي / IBAN",
  instapay: "إنستا باي (InstaPay)",
  mobile_wallet: "محفظة إلكترونية",
  paypal: "باي بال (PayPal)",
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  uiLang,
  onConfigUpdated,
  onOwnerTokenUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<
    "plans" | "users" | "settings" | "finance"
  >("plans");
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Global Platform Settings State
  const [studioName, setStudioName] = useState("");
  const [announcementText, setAnnouncementText] = useState("");
  const [defaultCharLimit, setDefaultCharLimit] = useState<number>(15000);
  const [defaultClipsLimit, setDefaultClipsLimit] = useState<number>(10);
  const [allowGuestCreation, setAllowGuestCreation] = useState<boolean>(true);
  const [defaultUiLang, setDefaultUiLang] = useState<UiLang>("ar");
  const [savingSettings, setSavingSettings] = useState(false);

  // Owner Credentials Change State
  const [credCurrentPassword, setCredCurrentPassword] = useState("");
  const [credNewUsername, setCredNewUsername] = useState("");
  const [credNewPassword, setCredNewPassword] = useState("");
  const [savingCreds, setSavingCreds] = useState(false);

  // Create New Plan Form
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanId, setNewPlanId] = useState("");
  const [newPlanPrice, setNewPlanPrice] = useState("29");
  const [newPlanPriceLabel, setNewPlanPriceLabel] = useState("");
  const [newPlanChars, setNewPlanChars] = useState("250000");
  const [newPlanClips, setNewPlanClips] = useState("150");
  const [newPlanScenes, setNewPlanScenes] = useState("10");
  const [newPlanFeatures, setNewPlanFeatures] = useState(
    "250,000 حرف شهرياً\n150 فيديو احترافي\nترخيص تجاري كامل"
  );
  const [creatingPlan, setCreatingPlan] = useState(false);

  // Plan Draft Edits
  const [planDrafts, setPlanDrafts] = useState<
    Record<
      string,
      {
        name: string;
        priceUsd: string;
        priceLabel: string;
        charLimit: string;
        clipsLimit: string;
        maxScenesPerVideo: string;
        isActive: boolean;
        isFeatured: boolean;
        featuresText: string;
      }
    >
  >({});
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);

  // Users Management
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [draftLimits, setDraftLimits] = useState<
    Record<string, { charLimit: string; clipsLimit: string }>
  >({});

  // Upgrade Requests & Finance
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [payoutLabel, setPayoutLabel] = useState("");
  const [payoutMethod, setPayoutMethod] =
    useState<PayoutMethodType>("instapay");
  const [payoutProvider, setPayoutProvider] = useState("");
  const [payoutBeneficiary, setPayoutBeneficiary] = useState("");
  const [payoutIdentifier, setPayoutIdentifier] = useState("");
  const [payoutPublicHint, setPayoutPublicHint] = useState("");
  const [payoutPassword, setPayoutPassword] = useState("");
  const [addingPayout, setAddingPayout] = useState(false);

  const [withdrawAccountId, setWithdrawAccountId] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawPassword, setWithdrawPassword] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

  const [stripeBalance, setStripeBalance] =
    useState<StripeBalanceData | null>(null);
  const [stripePayoutAmount, setStripePayoutAmount] = useState("");
  const [stripePayoutPassword, setStripePayoutPassword] = useState("");
  const [sendingStripePayout, setSendingStripePayout] = useState(false);

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deletePassword, setDeletePassword] = useState("");

  const isAr = uiLang === "ar";

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to load owner console.");
      }
      const overview = json as AdminOverviewData;
      setData(overview);
      setStudioName(overview.settings.studioName);
      setAnnouncementText(overview.settings.announcementText || "");
      setDefaultCharLimit(overview.settings.defaultFreeCharLimit);
      setDefaultClipsLimit(overview.settings.defaultFreeClipsLimit);
      setAllowGuestCreation(overview.settings.allowGuestCreation);
      setDefaultUiLang(overview.settings.defaultUiLang);

      const pDrafts: typeof planDrafts = {};
      overview.plans.forEach((p: PlanDefinition) => {
        pDrafts[p.id] = {
          name: p.name,
          priceUsd: String(p.priceUsd),
          priceLabel: p.priceLabel,
          charLimit: String(p.charLimit),
          clipsLimit: String(p.clipsLimit),
          maxScenesPerVideo: String(p.maxScenesPerVideo || 10),
          isActive: p.isActive,
          isFeatured: Boolean(p.isFeatured),
          featuresText: p.features.join("\n"),
        };
      });
      setPlanDrafts(pDrafts);

      if (overview.payoutAccounts.length > 0 && !withdrawAccountId) {
        const def =
          overview.payoutAccounts.find((a) => a.isDefault) ||
          overview.payoutAccounts[0];
        setWithdrawAccountId(def.id);
      }

      const drafts: Record<string, { charLimit: string; clipsLimit: string }> =
        {};
      overview.users.forEach((u) => {
        drafts[u.id] = {
          charLimit: String(u.charLimit),
          clipsLimit: String(u.clipsLimit),
        };
      });
      setDraftLimits(drafts);

      const sbRes = await fetch("/api/admin/stripe-balance", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const sbJson = (await sbRes.json()) as StripeBalanceData;
      setStripeBalance(sbJson);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Server connection error.");
    } finally {
      setLoading(false);
    }
  }, [token, withdrawAccountId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setCreatingPlan(true);
    try {
      const priceUsd = Number(newPlanPrice) || 0;
      const res = await fetch("/api/admin/plans", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: newPlanId.trim() || undefined,
          name: newPlanName.trim(),
          priceUsd,
          priceLabel: newPlanPriceLabel.trim() || `$${priceUsd} / شهر`,
          charLimit: Number(newPlanChars) || 50000,
          clipsLimit: Number(newPlanClips) || 30,
          maxScenesPerVideo: Number(newPlanScenes) || 10,
          isActive: true,
          features: newPlanFeatures
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create plan.");
      setNewPlanName("");
      setNewPlanId("");
      setNewPlanPriceLabel("");
      setSuccessMsg(
        isAr
          ? `تم إنشاء الباقة الجديدة "${json.plan.name}" بنجاح وهي متاحة الآن للمستخدمين.`
          : `Created plan "${json.plan.name}" successfully.`
      );
      await loadOverview();
      onConfigUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create plan.");
    } finally {
      setCreatingPlan(false);
    }
  };

  const handleSavePlan = async (planId: string) => {
    const draft = planDrafts[planId];
    if (!draft) return;
    setBusyPlanId(planId);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/plans/${planId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: draft.name,
          priceUsd: Number(draft.priceUsd) || 0,
          priceLabel: draft.priceLabel,
          charLimit: Number(draft.charLimit) || 1000,
          clipsLimit: Number(draft.clipsLimit) || 1,
          maxScenesPerVideo: Number(draft.maxScenesPerVideo) || 10,
          isActive: draft.isActive,
          isFeatured: draft.isFeatured,
          features: draft.featuresText
            .split("\n")
            .map((f) => f.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update plan.");
      setSuccessMsg(
        isAr ? `تم حفظ تعديلات الباقة "${draft.name}".` : `Saved plan "${draft.name}".`
      );
      await loadOverview();
      onConfigUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyPlanId(null);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    setBusyPlanId(planId);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/plans/${planId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete plan.");
      setSuccessMsg(isAr ? "تم حذف الباقة بنجاح." : "Plan deleted.");
      await loadOverview();
      onConfigUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyPlanId(null);
    }
  };

  const saveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          studioName,
          announcementText,
          defaultFreeCharLimit: Number(defaultCharLimit),
          defaultFreeClipsLimit: Number(defaultClipsLimit),
          allowGuestCreation,
          defaultUiLang,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings.");
      setSuccessMsg(
        isAr ? "تم تحديث الإعدادات العامة للمنصة بنجاح." : "Platform settings saved."
      );
      await loadOverview();
      onConfigUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUpdateCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCreds(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/admin/credentials", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: credCurrentPassword,
          newUsername: credNewUsername.trim() || undefined,
          newPassword: credNewPassword || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update credentials.");
      setCredCurrentPassword("");
      setCredNewUsername("");
      setCredNewPassword("");
      setSuccessMsg(
        isAr ? "تم تحديث بيانات دخول المالك بنجاح." : "Owner credentials updated."
      );
      if (json.token && json.account) {
        onOwnerTokenUpdated?.(json.token, json.account);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSavingCreds(false);
    }
  };

  const updateUser = async (
    userId: string,
    patch: Record<string, unknown>
  ) => {
    setBusyUserId(userId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to update user.");
      }
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update user.");
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setBusyUserId(userId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to delete user.");
      }
      setSuccessMsg(isAr ? "تم حذف الحساب بنجاح." : "User deleted.");
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete user.");
    } finally {
      setBusyUserId(null);
    }
  };

  const resolveRequest = async (
    reqId: string,
    action: "approve" | "reject"
  ) => {
    setBusyReqId(reqId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/requests/${reqId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to process request.");
      }
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusyReqId(null);
    }
  };

  const handleStripePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSendingStripePayout(true);
    try {
      const res = await fetch("/api/admin/stripe-payout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amountUsd: Number(stripePayoutAmount),
          currentPassword: stripePayoutPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Stripe payout failed.");
      setStripePayoutAmount("");
      setStripePayoutPassword("");
      setSuccessMsg(`Stripe Payout sent (${json.payout?.stripePayoutId || ""}).`);
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Stripe payout failed.");
    } finally {
      setSendingStripePayout(false);
    }
  };

  const handleAddPayoutAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setAddingPayout(true);
    try {
      const res = await fetch("/api/admin/payout-accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          label: payoutLabel,
          methodType: payoutMethod,
          providerName: payoutProvider,
          beneficiaryName: payoutBeneficiary,
          accountIdentifier: payoutIdentifier,
          publicReceivingHint: payoutPublicHint,
          currentPassword: payoutPassword,
          isDefault: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add account.");
      setPayoutLabel("");
      setPayoutProvider("");
      setPayoutBeneficiary("");
      setPayoutIdentifier("");
      setPayoutPublicHint("");
      setPayoutPassword("");
      setSuccessMsg("AES-256-GCM encrypted payout account saved.");
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Add failed.");
    } finally {
      setAddingPayout(false);
    }
  };

  const handleDeletePayoutAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTargetId) return;
    setError(null);
    try {
      const res = await fetch(`/api/admin/payout-accounts/${deleteTargetId}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword: deletePassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed.");
      setDeleteTargetId(null);
      setDeletePassword("");
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWithdrawing(true);
    try {
      const res = await fetch("/api/admin/withdraw", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          payoutAccountId: withdrawAccountId,
          amountUsd: Number(withdrawAmount),
          currentPassword: withdrawPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Withdrawal failed.");
      setWithdrawAmount("");
      setWithdrawPassword("");
      setSuccessMsg("Withdrawal recorded.");
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Withdrawal failed.");
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#262D40] pb-5">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F8FAFC]">
            {isAr
              ? "لوحة المالك والتحكم الشامل"
              : "Owner Control Center"}
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            {isAr
              ? "صلاحيات كاملة لتعديل إعدادات المنصة، إنشاء وتعديل الباقات، إدارة المستخدمين، والتحصيل المالي."
              : "Full privileges to edit studio settings, create & manage dynamic plans, users, and payouts."}
          </p>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg border border-[#262D40] bg-[#131722] text-xs font-semibold text-[#F8FAFC] hover:border-[#F59E0B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{isAr ? "تحديث البيانات" : "Refresh"}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-4 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/40 text-xs text-[#86EFAC]">
          {successMsg}
        </div>
      )}

      {data && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#131722] border border-[#262D40] rounded-xl p-5">
              <p className="text-xs text-[#94A3B8]">
                {isAr ? "إجمالي المستخدمين" : "Total Users"}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#F8FAFC] mt-1">
                {data.stats.totalUsers}
              </p>
            </div>
            <div className="bg-[#131722] border border-[#262D40] rounded-xl p-5">
              <p className="text-xs text-[#94A3B8]">
                {isAr ? "الباقات النشطة" : "Active Plans"}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#F59E0B] mt-1">
                {data.plans.filter((p) => p.isActive).length}
              </p>
            </div>
            <div className="bg-[#131722] border border-[#262D40] rounded-xl p-5">
              <p className="text-xs text-[#94A3B8]">
                {isAr ? "الفيديوهات المُنتَجة" : "Videos Generated"}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#38BDF8] mt-1">
                {data.stats.totalClipsUsed}
              </p>
            </div>
            <div className="bg-[#131722] border border-[#262D40] rounded-xl p-5">
              <p className="text-xs text-[#94A3B8]">
                {isAr ? "إيرادات الاشتراكات" : "Revenue"}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#16A34A] mt-1">
                ${data.stats.grossRevenueUsd}
              </p>
            </div>
          </div>

          {/* Admin Section Tabs */}
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#131722] border border-[#262D40] rounded-xl"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "plans"}
              onClick={() => setActiveTab("plans")}
              className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "plans"
                  ? "bg-[#F59E0B] text-[#0B0D12]"
                  : "text-[#94A3B8] hover:text-white"
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>{isAr ? "إنشاء وتعديل الباقات" : "Plans Builder"}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "users"}
              onClick={() => setActiveTab("users")}
              className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "users"
                  ? "bg-[#F59E0B] text-[#0B0D12]"
                  : "text-[#94A3B8] hover:text-white"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{isAr ? "المستخدمون والحصص" : "Users & Quotas"}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "settings"}
              onClick={() => setActiveTab("settings")}
              className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "settings"
                  ? "bg-[#F59E0B] text-[#0B0D12]"
                  : "text-[#94A3B8] hover:text-white"
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>{isAr ? "إعدادات المنصة والحساب" : "Settings & Access"}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "finance"}
              onClick={() => setActiveTab("finance")}
              className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "finance"
                  ? "bg-[#F59E0B] text-[#0B0D12]"
                  : "text-[#94A3B8] hover:text-white"
              }`}
            >
              <Landmark className="w-4 h-4" />
              <span>{isAr ? "المالية وطلبات الترقية" : "Finance & Audit"}</span>
            </button>
          </div>

          {/* TAB 1: DYNAMIC PLANS MANAGER */}
          {activeTab === "plans" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Create New Plan */}
              <form
                onSubmit={handleCreatePlan}
                className="lg:col-span-5 bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center gap-2 border-b border-[#262D40] pb-3">
                  <Plus className="w-4 h-4 text-[#F59E0B]" />
                  <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                    {isAr ? "إنشاء باقة اشتراك جديدة" : "Create New Plan"}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "اسم الباقة" : "Plan Name"}
                    </label>
                    <input
                      type="text"
                      required
                      value={newPlanName}
                      onChange={(e) => setNewPlanName(e.target.value)}
                      placeholder={isAr ? "باقة صُنّاع المحتوى" : "Creator Plus"}
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "المعرّف (إنجليزي اختياري)" : "Slug ID (optional)"}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={newPlanId}
                      onChange={(e) => setNewPlanId(e.target.value)}
                      placeholder="creator-plus"
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "السعر ($ USD)" : "Price (USD)"}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={newPlanPrice}
                      onChange={(e) => setNewPlanPrice(e.target.value)}
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "نص السعر الظاهر" : "Display Price Label"}
                    </label>
                    <input
                      type="text"
                      value={newPlanPriceLabel}
                      onChange={(e) => setNewPlanPriceLabel(e.target.value)}
                      placeholder="$29 / شهرياً"
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "حد الأحرف" : "Chars"}
                    </label>
                    <input
                      type="number"
                      min={500}
                      required
                      value={newPlanChars}
                      onChange={(e) => setNewPlanChars(e.target.value)}
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "حد الفيديوهات" : "Videos"}
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newPlanClips}
                      onChange={(e) => setNewPlanClips(e.target.value)}
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "أقصى مشاهد" : "Max Scenes"}
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={12}
                      required
                      value={newPlanScenes}
                      onChange={(e) => setNewPlanScenes(e.target.value)}
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    {isAr
                      ? "مميزات الباقة (سطر لكل ميزة)"
                      : "Plan Features (one per line)"}
                  </label>
                  <textarea
                    rows={3}
                    value={newPlanFeatures}
                    onChange={(e) => setNewPlanFeatures(e.target.value)}
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] p-3 text-xs text-[#F8FAFC]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creatingPlan}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[42px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {creatingPlan
                      ? isAr
                        ? "جاري الإنشاء..."
                        : "Creating..."
                      : isAr
                        ? "إنشاء الباقة ونشرها فوراً"
                        : "Create & Publish Plan"}
                  </span>
                </button>
              </form>

              {/* Edit Existing Plans */}
              <div className="lg:col-span-7 space-y-4">
                {data.plans.map((p) => {
                  const d = planDrafts[p.id];
                  if (!d) return null;
                  const busy = busyPlanId === p.id;
                  return (
                    <div
                      key={p.id}
                      className="bg-[#131722] border border-[#262D40] rounded-xl p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262D40] pb-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[#F59E0B]">
                            #{p.id}
                          </span>
                          <span className="text-sm font-bold text-[#F8FAFC]">
                            {p.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 text-xs text-[#CBD5E1] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={d.isActive}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...d, isActive: e.target.checked },
                                }))
                              }
                              className="accent-[#F59E0B]"
                            />
                            <span>{isAr ? "مفعّلة" : "Active"}</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-xs text-[#CBD5E1] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={d.isFeatured}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...d, isFeatured: e.target.checked },
                                }))
                              }
                              className="accent-[#F59E0B]"
                            />
                            <span>{isAr ? "مميزة" : "Featured"}</span>
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block text-[#94A3B8] mb-1">
                            {isAr ? "الاسم" : "Name"}
                          </label>
                          <input
                            type="text"
                            value={d.name}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...d, name: e.target.value },
                              }))
                            }
                            className="w-full rounded border border-[#262D40] bg-[#0B0D12] px-2.5 py-1.5 text-[#F8FAFC]"
                          />
                        </div>
                        <div>
                          <label className="block text-[#94A3B8] mb-1">
                            {isAr ? "السعر ($)" : "USD"}
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={d.priceUsd}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...d, priceUsd: e.target.value },
                              }))
                            }
                            className="w-full rounded border border-[#262D40] bg-[#0B0D12] px-2.5 py-1.5 font-mono text-[#F8FAFC]"
                          />
                        </div>
                        <div>
                          <label className="block text-[#94A3B8] mb-1">
                            {isAr ? "نص السعر" : "Label"}
                          </label>
                          <input
                            type="text"
                            value={d.priceLabel}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...d, priceLabel: e.target.value },
                              }))
                            }
                            className="w-full rounded border border-[#262D40] bg-[#0B0D12] px-2.5 py-1.5 text-[#F8FAFC]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block text-[#94A3B8] mb-1">
                            {isAr ? "الأحرف" : "Chars"}
                          </label>
                          <input
                            type="number"
                            min={100}
                            value={d.charLimit}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...d, charLimit: e.target.value },
                              }))
                            }
                            className="w-full rounded border border-[#262D40] bg-[#0B0D12] px-2.5 py-1.5 font-mono text-[#F8FAFC]"
                          />
                        </div>
                        <div>
                          <label className="block text-[#94A3B8] mb-1">
                            {isAr ? "الفيديوهات" : "Videos"}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={d.clipsLimit}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...d, clipsLimit: e.target.value },
                              }))
                            }
                            className="w-full rounded border border-[#262D40] bg-[#0B0D12] px-2.5 py-1.5 font-mono text-[#F8FAFC]"
                          />
                        </div>
                        <div>
                          <label className="block text-[#94A3B8] mb-1">
                            {isAr ? "المشاهد" : "Scenes"}
                          </label>
                          <input
                            type="number"
                            min={3}
                            max={12}
                            value={d.maxScenesPerVideo}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [p.id]: {
                                  ...d,
                                  maxScenesPerVideo: e.target.value,
                                },
                              }))
                            }
                            className="w-full rounded border border-[#262D40] bg-[#0B0D12] px-2.5 py-1.5 font-mono text-[#F8FAFC]"
                          />
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={d.featuresText}
                        onChange={(e) =>
                          setPlanDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...d, featuresText: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-[#262D40] bg-[#0B0D12] p-2.5 text-xs text-[#CBD5E1]"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSavePlan(p.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] disabled:opacity-50 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isAr ? "حفظ الباقة" : "Save Plan"}</span>
                        </button>

                        {p.id !== "free" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeletePlan(p.id)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DC2626]/40 text-xs text-[#FCA5A5] hover:bg-[#DC2626]/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isAr ? "حذف" : "Delete"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: USERS MANAGEMENT */}
          {activeTab === "users" && (
            <div className="bg-[#131722] border border-[#262D40] rounded-xl overflow-hidden">
              <div className="p-5 md:p-6 border-b border-[#262D40] flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                  {isAr
                    ? "المستخدمون والحصص المخصصة"
                    : "Users & Custom Quotas"}
                </h3>
                <span className="font-mono text-xs text-[#94A3B8]">
                  {data.users.length}
                </span>
              </div>

              {data.users.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#94A3B8]">
                  {isAr
                    ? "لا يوجد مستخدمون مسجّلون بعد."
                    : "No registered users yet."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#0B0D12] text-[#94A3B8] border-b border-[#262D40]">
                      <tr>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? "الحساب" : "Account"}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? "الباقة" : "Plan"}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? "الأحرف / الحد" : "Chars / Limit"}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? "الفيديوهات / الحد" : "Videos / Limit"}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? "الحالة" : "Status"}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? "إجراءات" : "Actions"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#262D40]">
                      {data.users.map((user: AccountProfile) => {
                        const draft = draftLimits[user.id] || {
                          charLimit: String(user.charLimit),
                          clipsLimit: String(user.clipsLimit),
                        };
                        const isBusy = busyUserId === user.id;

                        return (
                          <tr key={user.id} className="hover:bg-[#1A1F2E]/50">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#F8FAFC]">
                                {user.username}
                              </p>
                              <p className="text-[#94A3B8]">
                                {user.displayName}
                              </p>
                            </td>

                            <td className="py-3 px-4">
                              <select
                                aria-label={`Plan for ${user.username}`}
                                value={user.plan}
                                disabled={isBusy}
                                onChange={(e) =>
                                  updateUser(user.id, {
                                    plan: e.target.value,
                                    applyPlanDefaults: true,
                                  })
                                }
                                className="rounded-md border border-[#262D40] bg-[#0B0D12] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                              >
                                {data.plans.map((pl) => (
                                  <option key={pl.id} value={pl.id}>
                                    {pl.name}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 font-mono tabular-nums">
                                <span className="text-[#94A3B8]">
                                  {user.charsUsed.toLocaleString("en-US")} /
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  value={draft.charLimit}
                                  onChange={(e) =>
                                    setDraftLimits((prev) => ({
                                      ...prev,
                                      [user.id]: {
                                        ...draft,
                                        charLimit: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-24 rounded border border-[#262D40] bg-[#0B0D12] px-2 py-1 text-xs text-[#F8FAFC]"
                                />
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 font-mono tabular-nums">
                                <span className="text-[#94A3B8]">
                                  {user.clipsUsed} /
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  value={draft.clipsLimit}
                                  onChange={(e) =>
                                    setDraftLimits((prev) => ({
                                      ...prev,
                                      [user.id]: {
                                        ...draft,
                                        clipsLimit: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-16 rounded border border-[#262D40] bg-[#0B0D12] px-2 py-1 text-xs text-[#F8FAFC]"
                                />
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <span
                                className={
                                  user.status === "active"
                                    ? "text-[#86EFAC] font-semibold"
                                    : "text-[#FCA5A5] font-semibold"
                                }
                              >
                                {user.status === "active"
                                  ? isAr
                                    ? "نشط"
                                    : "Active"
                                  : isAr
                                    ? "مجمّد"
                                    : "Suspended"}
                              </span>
                            </td>

                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    updateUser(user.id, {
                                      charLimit: Number(draft.charLimit),
                                      clipsLimit: Number(draft.clipsLimit),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#F59E0B] text-[#0B0D12] font-bold hover:bg-[#D97706] cursor-pointer"
                                >
                                  <Save className="w-3 h-3" />
                                  <span>{isAr ? "حفظ" : "Save"}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    updateUser(user.id, { resetUsage: true })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#262D40] bg-[#0B0D12] text-[#F8FAFC] hover:border-[#F59E0B] cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{isAr ? "تصفير" : "Reset"}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    updateUser(user.id, {
                                      status:
                                        user.status === "active"
                                          ? "suspended"
                                          : "active",
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded border border-[#262D40] bg-[#0B0D12] text-[#FDE68A] hover:border-[#F59E0B] cursor-pointer"
                                >
                                  {user.status === "active"
                                    ? isAr
                                      ? "تجميد"
                                      : "Suspend"
                                    : isAr
                                      ? "تفعيل"
                                      : "Activate"}
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteUser(user.id)}
                                  className="p-1.5 rounded border border-[#DC2626]/40 text-[#FCA5A5] hover:bg-[#DC2626]/10 cursor-pointer"
                                  title="Delete User"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: GLOBAL SETTINGS & OWNER CREDENTIALS */}
          {activeTab === "settings" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={saveGlobalSettings}
                className="lg:col-span-7 bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-5"
              >
                <div className="flex items-center gap-2 border-b border-[#262D40] pb-3">
                  <Settings className="w-4 h-4 text-[#F59E0B]" />
                  <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                    {isAr
                      ? "تخصيص المنصة والصلاحيات العامة"
                      : "Global Studio & Quota Settings"}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "اسم الاستوديو / الموقع" : "Studio Name"}
                    </label>
                    <input
                      type="text"
                      required
                      value={studioName}
                      onChange={(e) => setStudioName(e.target.value)}
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr ? "اللغة الافتراضية للموقع" : "Default UI Language"}
                    </label>
                    <select
                      value={defaultUiLang}
                      onChange={(e) =>
                        setDefaultUiLang(e.target.value as UiLang)
                      }
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    >
                      <option value="ar">العربية</option>
                      <option value="en">English</option>
                      <option value="fr">Français</option>
                      <option value="es">Español</option>
                      <option value="tr">Türkçe</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    {isAr
                      ? "شريط الإعلان العلوي (اتركه فارغاً لإخفائه)"
                      : "Top Announcement Banner (optional)"}
                  </label>
                  <input
                    type="text"
                    value={announcementText}
                    onChange={(e) => setAnnouncementText(e.target.value)}
                    placeholder={
                      isAr
                        ? "مثال: خصم 30% على الباقة الاحترافية هذا الأسبوع"
                        : "e.g. New context-aware AI video engine live!"
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr
                        ? "حد الأحرف الافتراضي للحسابات الجديدة"
                        : "Default Free Char Limit"}
                    </label>
                    <input
                      type="number"
                      min={100}
                      value={defaultCharLimit}
                      onChange={(e) =>
                        setDefaultCharLimit(Number(e.target.value))
                      }
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {isAr
                        ? "حد الفيديوهات للحسابات الجديدة"
                        : "Default Free Videos Limit"}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={defaultClipsLimit}
                      onChange={(e) =>
                        setDefaultClipsLimit(Number(e.target.value))
                      }
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between p-3.5 rounded-lg bg-[#0B0D12] border border-[#262D40] text-xs cursor-pointer">
                  <span className="text-[#E2E8F0]">
                    {isAr
                      ? "السماح للزوار بتوليد فيديوهات قبل تسجيل الدخول"
                      : "Allow guest video generation without sign-in"}
                  </span>
                  <input
                    type="checkbox"
                    checked={allowGuestCreation}
                    onChange={(e) => setAllowGuestCreation(e.target.checked)}
                    className="w-4 h-4 accent-[#F59E0B]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="w-full py-2.5 min-h-[42px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] disabled:opacity-50 cursor-pointer"
                >
                  {savingSettings
                    ? isAr
                      ? "جاري الحفظ..."
                      : "Saving..."
                    : isAr
                      ? "حفظ الإعدادات وتطبيقها فوراً"
                      : "Save & Apply Settings"}
                </button>
              </form>

              {/* Change Owner Login Credentials */}
              <form
                onSubmit={handleUpdateCredentials}
                className="lg:col-span-5 bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center gap-2 border-b border-[#262D40] pb-3">
                  <KeyRound className="w-4 h-4 text-[#F59E0B]" />
                  <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                    {isAr
                      ? "تغيير بيانات دخول المالك"
                      : "Owner Login Credentials"}
                  </h3>
                </div>

                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    {isAr
                      ? "كلمة المرور الحالية (للتأكيد)"
                      : "Current Password"}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    required
                    value={credCurrentPassword}
                    onChange={(e) => setCredCurrentPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    {isAr
                      ? "اسم المستخدم الجديد (اتركه فارغاً للإبقاء)"
                      : "New Username (optional)"}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={credNewUsername}
                    onChange={(e) => setCredNewUsername(e.target.value)}
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    {isAr
                      ? "كلمة المرور الجديدة (اتركها فارغة للإبقاء)"
                      : "New Password (optional)"}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={credNewPassword}
                    onChange={(e) => setCredNewPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingCreds}
                  className="w-full py-2.5 min-h-[42px] rounded-lg border border-[#F59E0B] bg-[#1A1F2E] text-[#F59E0B] text-xs font-bold hover:bg-[#F59E0B] hover:text-[#0B0D12] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {savingCreds
                    ? isAr
                      ? "جاري التحديث..."
                      : "Updating..."
                    : isAr
                      ? "تحديث بيانات المالك"
                      : "Update Owner Credentials"}
                </button>
              </form>
            </div>
          )}

          {/* TAB 4: FINANCE, STRIPE, PAYOUTS & AUDIT */}
          {activeTab === "finance" && (
            <div className="space-y-6">
              {/* Stripe Live Balance */}
              <div className="bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-5">
                <div className="flex items-center justify-between gap-2 border-b border-[#262D40] pb-3">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#F59E0B]" />
                    <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                      Stripe Live Payouts
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-[#F59E0B]">
                    {stripeBalance?.configured
                      ? "Configured"
                      : "Awaiting STRIPE_SECRET_KEY"}
                  </span>
                </div>

                {!stripeBalance?.configured ? (
                  <p className="text-xs text-[#94A3B8]">
                    {isAr
                      ? "لتفعيل التحصيل بالبطاقات أضف STRIPE_SECRET_KEY في Settings > Secrets."
                      : "Add STRIPE_SECRET_KEY in Settings > Secrets to enable live card payouts."}
                  </p>
                ) : stripeBalance.error ? (
                  <p className="text-xs text-[#FCA5A5]">{stripeBalance.error}</p>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-6 grid grid-cols-2 gap-3">
                      <div className="p-4 rounded-lg bg-[#0B0D12] border border-[#262D40]">
                        <p className="text-xs text-[#94A3B8]">Available</p>
                        <p className="font-mono text-xl font-bold text-[#16A34A] mt-1">
                          ${stripeBalance.availableUsd ?? 0}
                        </p>
                      </div>
                      <div className="p-4 rounded-lg bg-[#0B0D12] border border-[#262D40]">
                        <p className="text-xs text-[#94A3B8]">Pending</p>
                        <p className="font-mono text-xl font-bold text-[#F59E0B] mt-1">
                          ${stripeBalance.pendingUsd ?? 0}
                        </p>
                      </div>
                    </div>
                    <form
                      onSubmit={handleStripePayout}
                      className="lg:col-span-6 flex flex-wrap gap-2 items-end"
                    >
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        required
                        value={stripePayoutAmount}
                        onChange={(e) => setStripePayoutAmount(e.target.value)}
                        placeholder="USD"
                        className="w-28 rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                      />
                      <input
                        type="password"
                        dir="ltr"
                        required
                        value={stripePayoutPassword}
                        onChange={(e) =>
                          setStripePayoutPassword(e.target.value)
                        }
                        placeholder="Password"
                        className="flex-1 rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                      />
                      <button
                        type="submit"
                        disabled={sendingStripePayout}
                        className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-bold cursor-pointer"
                      >
                        Payout
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {/* Payout Accounts & Withdrawals */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleAddPayoutAccount}
                  className="lg:col-span-6 bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-[#262D40] pb-3">
                    <div className="flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-[#F59E0B]" />
                      <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                        {isAr ? "إضافة حساب استلام مشفّر" : "Add Encrypted Payout Account"}
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-[#16A34A]">
                      AES-256-GCM
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={payoutLabel}
                      onChange={(e) => setPayoutLabel(e.target.value)}
                      placeholder={isAr ? "تسمية الحساب" : "Account Label"}
                      className="rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    />
                    <select
                      value={payoutMethod}
                      onChange={(e) =>
                        setPayoutMethod(e.target.value as PayoutMethodType)
                      }
                      className="rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    >
                      <option value="instapay">InstaPay</option>
                      <option value="bank_iban">Bank / IBAN</option>
                      <option value="mobile_wallet">Mobile Wallet</option>
                      <option value="paypal">PayPal</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={payoutProvider}
                      onChange={(e) => setPayoutProvider(e.target.value)}
                      placeholder="Provider (CIB / Vodafone)"
                      className="rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    />
                    <input
                      type="text"
                      required
                      value={payoutBeneficiary}
                      onChange={(e) => setPayoutBeneficiary(e.target.value)}
                      placeholder="Beneficiary Name"
                      className="rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    />
                  </div>

                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={payoutIdentifier}
                    onChange={(e) => setPayoutIdentifier(e.target.value)}
                    placeholder="IBAN / Wallet / PayPal"
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                  />

                  <input
                    type="text"
                    value={payoutPublicHint}
                    onChange={(e) => setPayoutPublicHint(e.target.value)}
                    placeholder={
                      isAr
                        ? "تعليمات الدفع الظاهرة للمشتركين (اختياري)"
                        : "Public transfer hint (optional)"
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  />

                  <div className="flex gap-2">
                    <input
                      type="password"
                      dir="ltr"
                      required
                      value={payoutPassword}
                      onChange={(e) => setPayoutPassword(e.target.value)}
                      placeholder={isAr ? "كلمة مرور المالك" : "Owner Password"}
                      className="flex-1 rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                    />
                    <button
                      type="submit"
                      disabled={addingPayout}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{isAr ? "تشفير وحفظ" : "Encrypt & Save"}</span>
                    </button>
                  </div>
                </form>

                <div className="lg:col-span-6 space-y-5">
                  <div className="bg-[#131722] border border-[#262D40] rounded-xl p-5 space-y-3">
                    <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                      {isAr ? "حسابات السحب" : "Saved Payout Accounts"} (
                      {data.payoutAccounts.length})
                    </h3>
                    {data.payoutAccounts.length === 0 ? (
                      <p className="text-xs text-[#94A3B8]">
                        {isAr ? "لا توجد حسابات بعد." : "No accounts yet."}
                      </p>
                    ) : (
                      <div className="divide-y divide-[#262D40]">
                        {data.payoutAccounts.map((acc) => (
                          <div
                            key={acc.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#F8FAFC]">
                                {acc.label} · {METHOD_LABELS[acc.methodType]}
                              </p>
                              <p dir="ltr" className="font-mono text-[#94A3B8]">
                                {acc.maskedIdentifier}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setDeleteTargetId(acc.id)}
                              className="p-1.5 text-[#FCA5A5] hover:bg-[#DC2626]/10 rounded cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {deleteTargetId && (
                      <form
                        onSubmit={handleDeletePayoutAccount}
                        className="flex gap-2 pt-2 border-t border-[#262D40]"
                      >
                        <input
                          type="password"
                          dir="ltr"
                          required
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          placeholder="Password"
                          className="flex-1 rounded border border-[#262D40] bg-[#0B0D12] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
                        >
                          {isAr ? "حذف" : "Delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTargetId(null)}
                          className="px-3 py-1.5 rounded border border-[#262D40] text-xs text-[#94A3B8] cursor-pointer"
                        >
                          {isAr ? "إلغاء" : "Cancel"}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Manual Withdrawal */}
                  <form
                    onSubmit={handleWithdraw}
                    className="bg-[#131722] border border-[#262D40] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ArrowDownToLine className="w-4 h-4 text-[#16A34A]" />
                        <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                          {isAr ? "سحب الأرباح" : "Withdraw Profits"}
                        </h3>
                      </div>
                      <span className="font-mono text-xs text-[#86EFAC]">
                        ${data.stats.availableBalanceUsd}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        required
                        value={withdrawAccountId}
                        onChange={(e) => setWithdrawAccountId(e.target.value)}
                        className="rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                      >
                        <option value="">Select...</option>
                        {data.payoutAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        required
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        placeholder="USD"
                        className="rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        dir="ltr"
                        required
                        value={withdrawPassword}
                        onChange={(e) => setWithdrawPassword(e.target.value)}
                        placeholder={isAr ? "كلمة المرور" : "Password"}
                        className="flex-1 rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                      />
                      <button
                        type="submit"
                        disabled={
                          withdrawing || data.payoutAccounts.length === 0
                        }
                        className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {isAr ? "سحب" : "Withdraw"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Upgrade Requests & Audit Log */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                    {isAr ? "طلبات الاشتراك والترقية" : "Upgrade Requests"}
                  </h3>
                  {data.upgradeRequests.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">
                      {isAr ? "لا توجد طلبات حالياً." : "No requests yet."}
                    </p>
                  ) : (
                    <div className="divide-y divide-[#262D40]">
                      {data.upgradeRequests.map((req) => (
                        <div
                          key={req.id}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#F8FAFC]">
                              {req.username} → {req.requestedPlan} ($
                              {req.amountUsd})
                            </p>
                            <p className="text-[#94A3B8]">
                              {req.status}
                              {req.transactionRef ? ` · ${req.transactionRef}` : ""}
                            </p>
                          </div>
                          {req.status === "pending" && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={busyReqId === req.id}
                                onClick={() => resolveRequest(req.id, "approve")}
                                className="px-2.5 py-1.5 rounded bg-[#16A34A] text-white font-semibold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busyReqId === req.id}
                                onClick={() => resolveRequest(req.id, "reject")}
                                className="px-2.5 py-1.5 rounded bg-[#DC2626] text-white font-semibold cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#F59E0B]" />
                    <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                      {isAr ? "سجل الأمان والتدقيق" : "Security Audit Log"}
                    </h3>
                  </div>
                  <div className="divide-y divide-[#262D40] max-h-64 overflow-y-auto text-xs">
                    {data.auditLog.slice(0, 15).map((ev) => (
                      <div
                        key={ev.id}
                        className="py-2 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-[#F8FAFC] truncate">{ev.detail}</p>
                          <p className="text-[#94A3B8] font-mono text-[11px]">
                            {ev.actor} · {ev.ip}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-[#64748B] shrink-0">
                          {new Date(ev.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
