import React, { useState } from "react";
import {
  Check,
  ArrowUpRight,
  CreditCard,
  ExternalLink,
  ShieldCheck,
  X,
} from "lucide-react";
import { UI_COPY, type UiLang } from "../data/i18n";
import type {
  AccountProfile,
  PlanDefinition,
  PlanTier,
  ReceivingChannel,
} from "../types/studio";

interface PlansSectionProps {
  plans: PlanDefinition[];
  receivingChannels: ReceivingChannel[];
  stripeEnabled: boolean;
  account: AccountProfile | null;
  token: string | null;
  uiLang: UiLang;
  externalFeedback?: string | null;
  externalError?: string | null;
  onRequireAuth: () => void;
  onAccountUpdated: (account: AccountProfile) => void;
}

const PLAN_LABELS: Record<
  UiLang,
  {
    charsLimit: string;
    videosLimit: string;
    scenesPerVideo: string;
    registerToSub: string;
    cardStripe: string;
    manualTransfer: string;
    checkoutTitle: string;
    valueLabel: string;
    stripeDescReady: string;
    stripeDescPending: string;
    proceedPay: string;
    preparingPay: string;
    openStripePage: string;
    confirmStripePay: string;
    verifyingPay: string;
    approvedChannels: string;
    beneficiary: string;
    manualNote: string;
    txnRefLabel: string;
    extraNoteLabel: string;
    sendRequest: string;
    sending: string;
    managePortal: string;
    openPortal: string;
    loadingPortal: string;
  }
> = {
  ar: {
    charsLimit: "حد الأحرف",
    videosLimit: "حد الفيديوهات",
    scenesPerVideo: "مشاهد / فيديو",
    registerToSub: "سجّل للاشتراك",
    cardStripe: "الدفع بالبطاقة (Stripe)",
    manualTransfer: "تحويل يدوي / محلي",
    checkoutTitle: "الاشتراك",
    valueLabel: "القيمة",
    stripeDescReady:
      "تُخصم قيمة الاشتراك بالبطاقة البنكية وتُفعّل الباقة تلقائياً بمجرد إتمام الدفع عبر Stripe.",
    stripeDescPending:
      "بوابة Stripe جاهزة للتفعيل: يلزم إضافة STRIPE_SECRET_KEY في Settings > Secrets.",
    proceedPay: "المتابعة للدفع",
    preparingPay: "جاري تجهيز صفحة الدفع...",
    openStripePage: "1. فتح صفحة الدفع الآمن في Stripe",
    confirmStripePay: "2. تأكيد إتمام الدفع وتفعيل الباقة",
    verifyingPay: "جاري التحقق من الدفع...",
    approvedChannels: "وسائل التحويل المعتمدة للدفع:",
    beneficiary: "المستفيد",
    manualNote: "أرسل طلب الترقية وسيتم مراجعته وتفعيل الباقة من قِبل المالك.",
    txnRefLabel: "رقم مرجع التحويل / العملية (اختياري)",
    extraNoteLabel: "ملاحظة إضافية",
    sendRequest: "تأكيد وإرسال طلب الاشتراك",
    sending: "جاري إرسال الطلب...",
    managePortal: "إدارة الاشتراك والفواتير",
    openPortal: "فتح بوابة الفواتير",
    loadingPortal: "جاري التجهيز...",
  },
  en: {
    charsLimit: "Character Limit",
    videosLimit: "Videos / Month",
    scenesPerVideo: "Scenes / Video",
    registerToSub: "Sign Up to Subscribe",
    cardStripe: "Card Payment (Stripe)",
    manualTransfer: "Manual / Local Transfer",
    checkoutTitle: "Subscribe",
    valueLabel: "Price",
    stripeDescReady:
      "Your subscription activates automatically once payment completes via encrypted Stripe Checkout.",
    stripeDescPending:
      "Stripe card checkout requires STRIPE_SECRET_KEY in Settings > Secrets.",
    proceedPay: "Proceed to Payment",
    preparingPay: "Preparing checkout...",
    openStripePage: "1. Open Stripe Secure Checkout",
    confirmStripePay: "2. Verify Payment & Activate Plan",
    verifyingPay: "Verifying payment...",
    approvedChannels: "Approved payment channels:",
    beneficiary: "Beneficiary",
    manualNote: "Submit your upgrade request and the studio owner will review and activate your plan.",
    txnRefLabel: "Transaction Reference (optional)",
    extraNoteLabel: "Additional Note",
    sendRequest: "Submit Subscription Request",
    sending: "Submitting...",
    managePortal: "Manage Billing",
    openPortal: "Open Billing Portal",
    loadingPortal: "Loading...",
  },
  fr: {
    charsLimit: "Limite de caractères",
    videosLimit: "Vidéos / Mois",
    scenesPerVideo: "Scènes / Vidéo",
    registerToSub: "S'inscrire pour souscrire",
    cardStripe: "Carte Bancaire (Stripe)",
    manualTransfer: "Virement Manuel",
    checkoutTitle: "Abonnement",
    valueLabel: "Tarif",
    stripeDescReady:
      "Votre offre est activée automatiquement après paiement sécurisé via Stripe.",
    stripeDescPending: "Configurez STRIPE_SECRET_KEY dans Settings > Secrets.",
    proceedPay: "Payer maintenant",
    preparingPay: "Préparation...",
    openStripePage: "1. Ouvrir Stripe Checkout",
    confirmStripePay: "2. Confirmer le paiement",
    verifyingPay: "Vérification...",
    approvedChannels: "Canaux de paiement approuvés :",
    beneficiary: "Bénéficiaire",
    manualNote: "Envoyez votre demande ; le propriétaire activera votre offre.",
    txnRefLabel: "Référence de transaction (optionnel)",
    extraNoteLabel: "Note complémentaire",
    sendRequest: "Envoyer la demande",
    sending: "Envoi...",
    managePortal: "Gérer l'abonnement",
    openPortal: "Ouvrir le portail",
    loadingPortal: "Chargement...",
  },
  es: {
    charsLimit: "Límite de caracteres",
    videosLimit: "Videos / Mes",
    scenesPerVideo: "Escenas / Video",
    registerToSub: "Regístrate para suscribirte",
    cardStripe: "Tarjeta (Stripe)",
    manualTransfer: "Transferencia Manual",
    checkoutTitle: "Suscripción",
    valueLabel: "Precio",
    stripeDescReady: "Tu plan se activa automáticamente tras el pago en Stripe.",
    stripeDescPending: "Requiere STRIPE_SECRET_KEY en Settings > Secrets.",
    proceedPay: "Continuar al pago",
    preparingPay: "Preparando...",
    openStripePage: "1. Abrir página de pago Stripe",
    confirmStripePay: "2. Verificar pago y activar",
    verifyingPay: "Verificando...",
    approvedChannels: "Canales de pago aprobados:",
    beneficiary: "Beneficiario",
    manualNote: "Envía tu solicitud y el propietario activará tu plan.",
    txnRefLabel: "Referencia de transferencia (opcional)",
    extraNoteLabel: "Nota adicional",
    sendRequest: "Enviar solicitud",
    sending: "Enviando...",
    managePortal: "Gestionar facturación",
    openPortal: "Abrir portal",
    loadingPortal: "Cargando...",
  },
  tr: {
    charsLimit: "Karakter Limiti",
    videosLimit: "Video / Ay",
    scenesPerVideo: "Sahne / Video",
    registerToSub: "Abone Olmak İçin Kaydol",
    cardStripe: "Kart ile Ödeme (Stripe)",
    manualTransfer: "Manuel Havale",
    checkoutTitle: "Abonelik",
    valueLabel: "Ücret",
    stripeDescReady: "Ödeme tamamlandığında paketiniz otomatik olarak etkinleşir.",
    stripeDescPending: "Settings > Secrets içinde STRIPE_SECRET_KEY gereklidir.",
    proceedPay: "Ödemeye Geç",
    preparingPay: "Hazırlanıyor...",
    openStripePage: "1. Stripe Ödeme Sayfasını Aç",
    confirmStripePay: "2. Ödemeyi Doğrula ve Etkinleştir",
    verifyingPay: "Doğrulanıyor...",
    approvedChannels: "Onaylı ödeme kanalları:",
    beneficiary: "Alıcı",
    manualNote: "Talebinizi gönderin; yönetici paketinizi onaylayıp aktif edecektir.",
    txnRefLabel: "İşlem Referansı (isteğe bağlı)",
    extraNoteLabel: "Ek Not",
    sendRequest: "Abonelik Talebi Gönder",
    sending: "Gönderiliyor...",
    managePortal: "Faturalandırmayı Yönet",
    openPortal: "Portalı Aç",
    loadingPortal: "Yükleniyor...",
  },
};

export const PlansSection: React.FC<PlansSectionProps> = ({
  plans,
  receivingChannels,
  stripeEnabled,
  account,
  token,
  uiLang,
  externalFeedback,
  externalError,
  onRequireAuth,
  onAccountUpdated,
}) => {
  const copy = UI_COPY[uiLang] || UI_COPY.ar;
  const pl = PLAN_LABELS[uiLang] || PLAN_LABELS.ar;

  const [checkoutPlan, setCheckoutPlan] = useState<PlanDefinition | null>(null);
  const [paymentMode, setPaymentMode] = useState<"stripe" | "manual">(
    stripeEnabled ? "stripe" : "manual"
  );

  const [stripeBusy, setStripeBusy] = useState(false);
  const [stripeSessionId, setStripeSessionId] = useState<string | null>(null);
  const [stripeCheckoutUrl, setStripeCheckoutUrl] = useState<string | null>(null);
  const [verifyingStripe, setVerifyingStripe] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalUrl, setPortalUrl] = useState<string | null>(null);

  const [selectedChannel, setSelectedChannel] = useState<string>("");
  const [transactionRef, setTransactionRef] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openCheckout = (plan: PlanDefinition) => {
    if (!account || !token) {
      onRequireAuth();
      return;
    }
    setCheckoutPlan(plan);
    setPaymentMode(stripeEnabled ? "stripe" : "manual");
    setStripeSessionId(null);
    setStripeCheckoutUrl(null);
    setSelectedChannel(receivingChannels[0]?.label || "");
    setTransactionRef("");
    setNote("");
    setError(null);
  };

  const handleCreateStripeCheckout = async () => {
    if (!checkoutPlan || !token || !account) return;
    setStripeBusy(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await fetch("/api/stripe/create-checkout-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planId: checkoutPlan.id as PlanTier }),
      });
      const data = await res.json();
      if (!res.ok || !data.checkoutUrl) {
        throw new Error(data.error || "Failed to initialize Stripe Checkout.");
      }
      setStripeCheckoutUrl(data.checkoutUrl);
      setStripeSessionId(data.sessionId || null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Payment error.");
    } finally {
      setStripeBusy(false);
    }
  };

  const handleVerifyStripeSession = async () => {
    if (!stripeSessionId || !token) return;
    setVerifyingStripe(true);
    setError(null);

    try {
      const res = await fetch("/api/stripe/verify-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ sessionId: stripeSessionId }),
      });
      const data = await res.json();
      if (!res.ok || !data.account) {
        throw new Error(data.error || "Payment not completed yet.");
      }
      onAccountUpdated(data.account);
      setCheckoutPlan(null);
      setStripeCheckoutUrl(null);
      setStripeSessionId(null);
      setFeedback("تم تأكيد الدفع الإلكتروني وتفعيل الباقة الجديدة بنجاح.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Verification error.");
    } finally {
      setVerifyingStripe(false);
    }
  };

  const handleOpenCustomerPortal = async () => {
    if (!token) return;
    setPortalBusy(true);
    setError(null);
    setPortalUrl(null);
    try {
      const res = await fetch("/api/stripe/customer-portal", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok || !data.portalUrl) {
        throw new Error(data.error || "Unable to open billing portal.");
      }
      setPortalUrl(data.portalUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Portal error.");
    } finally {
      setPortalBusy(false);
    }
  };

  const handleConfirmUpgradeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlan || !token || !account) return;

    setSubmitting(true);
    setFeedback(null);
    setError(null);

    try {
      const res = await fetch("/api/subscription/request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          requestedPlan: checkoutPlan.id as PlanTier,
          paymentChannel: selectedChannel,
          transactionRef,
          note: note || `Upgrade request from ${account.username}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send request.");
      }
      setCheckoutPlan(null);
      setFeedback("تم إرسال طلب الترقية بنجاح للمراجعة والتفعيل.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const shownFeedback = feedback || externalFeedback;
  const shownError = error || externalError;

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="border-b border-[#262D40] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F8FAFC]">
            {copy.plansTitle}
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">{copy.plansSubtitle}</p>
        </div>

        {account?.hasStripeSubscription && stripeEnabled && (
          <div className="flex items-center gap-2 shrink-0">
            {portalUrl ? (
              <a
                href={portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] whitespace-nowrap"
              >
                <span>{pl.openPortal}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleOpenCustomerPortal}
                disabled={portalBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-[#262D40] bg-[#131722] text-xs font-semibold text-[#F8FAFC] hover:border-[#F59E0B] whitespace-nowrap cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{portalBusy ? pl.loadingPortal : pl.managePortal}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {shownFeedback && (
        <div className="p-4 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/40 text-sm text-[#86EFAC]">
          {shownFeedback}
        </div>
      )}
      {shownError && (
        <div className="p-4 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 text-sm text-[#FCA5A5]">
          {shownError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {plans.map((plan) => {
          const isCurrent = account?.plan === plan.id && account?.role !== "admin";
          return (
            <div
              key={plan.id}
              className={`rounded-xl border p-6 flex flex-col justify-between gap-6 transition-colors ${
                plan.isFeatured || isCurrent
                  ? "bg-[#1A1F2E] border-[#F59E0B]"
                  : "bg-[#131722] border-[#262D40]"
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                    {plan.name}
                  </h3>
                  <span className="font-mono tabular-nums text-sm font-semibold text-[#F59E0B]">
                    {plan.priceLabel}
                  </span>
                </div>

                <div className="py-3 border-y border-[#262D40] grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <p className="text-[#94A3B8]">{pl.charsLimit}</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#F8FAFC] mt-0.5">
                      {plan.charLimit.toLocaleString("en-US")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#94A3B8]">{pl.videosLimit}</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#F8FAFC] mt-0.5">
                      {plan.clipsLimit.toLocaleString("en-US")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#94A3B8]">{pl.scenesPerVideo}</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#F8FAFC] mt-0.5">
                      {plan.maxScenesPerVideo || 10}
                    </p>
                  </div>
                </div>

                <ul className="space-y-2 text-xs text-[#CBD5E1]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {account?.role === "admin" ? (
                <div className="text-xs text-[#94A3B8] text-center py-2">
                  {copy.unlimitedBalance}
                </div>
              ) : isCurrent ? (
                <div className="w-full text-center py-2.5 rounded-lg bg-[#F59E0B]/15 text-[#F59E0B] text-xs font-semibold">
                  {copy.currentPlanBadge}
                </div>
              ) : plan.priceUsd <= 0 ? (
                <div className="w-full text-center py-2.5 rounded-lg border border-[#262D40] text-[#94A3B8] text-xs">
                  {copy.freeOnSignup}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openCheckout(plan)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] transition-colors cursor-pointer"
                >
                  <span>{account ? copy.subscribeBtn : pl.registerToSub}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Subscription Checkout Modal */}
      {checkoutPlan && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#131722] border border-[#262D40] rounded-xl p-6 w-full max-w-lg space-y-5 max-h-[90vh] overflow-y-auto text-[#F1F5F9]">
            <div className="flex items-start justify-between gap-4 border-b border-[#262D40] pb-4">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#F59E0B]" />
                <div>
                  <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                    {pl.checkoutTitle} — {checkoutPlan.name}
                  </h3>
                  <p className="text-xs text-[#94A3B8] font-mono tabular-nums mt-0.5">
                    {pl.valueLabel}: {checkoutPlan.priceLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                aria-label="Close"
                className="p-2 rounded-lg text-[#94A3B8] hover:bg-[#1A1F2E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0D12] border border-[#262D40] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setPaymentMode("stripe");
                  setError(null);
                }}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  paymentMode === "stripe"
                    ? "bg-[#F59E0B] text-[#0B0D12]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                {pl.cardStripe}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentMode("manual");
                  setError(null);
                }}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  paymentMode === "manual"
                    ? "bg-[#F59E0B] text-[#0B0D12]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                {pl.manualTransfer}
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            {paymentMode === "stripe" ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-[#0B0D12] border border-[#262D40] space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[#F8FAFC]">
                    <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                    <span>Stripe Secure Payment</span>
                  </div>
                  <p className="text-[#94A3B8] leading-relaxed">
                    {stripeEnabled ? pl.stripeDescReady : pl.stripeDescPending}
                  </p>
                </div>

                {!stripeCheckoutUrl ? (
                  <button
                    type="button"
                    onClick={handleCreateStripeCheckout}
                    disabled={stripeBusy || !stripeEnabled}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[44px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] disabled:opacity-50 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {stripeBusy
                        ? pl.preparingPay
                        : `${pl.proceedPay} (${checkoutPlan.priceLabel})`}
                    </span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    <a
                      href={stripeCheckoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[44px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706]"
                    >
                      <span>{pl.openStripePage}</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>

                    {stripeSessionId && (
                      <button
                        type="button"
                        onClick={handleVerifyStripeSession}
                        disabled={verifyingStripe}
                        className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[44px] rounded-lg bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D] disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {verifyingStripe
                            ? pl.verifyingPay
                            : pl.confirmStripePay}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {receivingChannels.length > 0 ? (
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[#F8FAFC]">
                      {pl.approvedChannels}
                    </p>
                    <div className="space-y-2">
                      {receivingChannels.map((ch) => (
                        <label
                          key={ch.id}
                          className={`block p-3 rounded-lg border cursor-pointer transition-colors ${
                            selectedChannel === ch.label
                              ? "bg-[#1A1F2E] border-[#F59E0B]"
                              : "bg-[#0B0D12] border-[#262D40]"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="paymentChannel"
                              value={ch.label}
                              checked={selectedChannel === ch.label}
                              onChange={(e) =>
                                setSelectedChannel(e.target.value)
                              }
                              className="accent-[#F59E0B]"
                            />
                            <span className="text-xs font-semibold text-[#F8FAFC]">
                              {ch.label} ({ch.providerName})
                            </span>
                          </div>
                          <p className="text-xs text-[#94A3B8] mt-1">
                            {pl.beneficiary}: {ch.beneficiaryName} ·{" "}
                            {ch.receivingHint}
                          </p>
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-lg bg-[#0B0D12] border border-[#262D40] text-xs text-[#94A3B8]">
                    {pl.manualNote}
                  </div>
                )}

                <form
                  onSubmit={handleConfirmUpgradeRequest}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#CBD5E1]">
                      {pl.txnRefLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="TXN-984512"
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#CBD5E1]">
                      {pl.extraNoteLabel}
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="..."
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? pl.sending : pl.sendRequest}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
