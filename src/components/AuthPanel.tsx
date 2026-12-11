import React, { useEffect, useState } from "react";
import { Lock, UserPlus, X } from "lucide-react";
import type { UiLang } from "../data/i18n";
import type { AccountProfile } from "../types/studio";

interface AuthPanelProps {
  initialMode?: "login" | "register";
  uiLang?: UiLang;
  onSuccess: (token: string, account: AccountProfile) => void;
  onClose?: () => void;
  onOpenCopyright: () => void;
  isModal?: boolean;
}

interface BootstrapStatus {
  needsBootstrap: boolean;
}

const AUTH_TEXT: Record<
  UiLang,
  {
    registerTitle: string;
    loginTitle: string;
    bootstrapTitle: string;
    subtitle: string;
    bootstrapSub: string;
    tabRegister: string;
    tabLogin: string;
    usernameLabel: string;
    displayNameLabel: string;
    displayNamePlaceholder: string;
    passwordLabel: string;
    agreePrefix: string;
    termsLink: string;
    termsError: string;
    submitting: string;
    submitRegister: string;
    submitLogin: string;
    submitBootstrap: string;
    bootstrapLink: string;
  }
> = {
  ar: {
    registerTitle: "إنشاء حساب جديد",
    loginTitle: "تسجيل الدخول",
    bootstrapTitle: "التهيئة الأولية لحساب المالك",
    subtitle: "أنشئ حساباً أو سجّل دخولك لحفظ رصيد إنتاج الفيديو وإدارة مشاريعك.",
    bootstrapSub: "إعداد بيانات مالك المنصة لمرة واحدة وتشفيرها على الخادم.",
    tabRegister: "حساب جديد",
    tabLogin: "تسجيل الدخول",
    usernameLabel: "اسم المستخدم (بالإنجليزية)",
    displayNameLabel: "الاسم الظاهر (اختياري)",
    displayNamePlaceholder: "مثال: محمد",
    passwordLabel: "كلمة المرور",
    agreePrefix: "أوافق على",
    termsLink: "شروط الاستخدام وحقوق النشر والملكية الفكرية",
    termsError: "يرجى الموافقة على شروط الاستخدام وحقوق النشر أولاً.",
    submitting: "جاري التحقق...",
    submitRegister: "إنشاء الحساب والبدء",
    submitLogin: "تسجيل الدخول",
    submitBootstrap: "حفظ وتفعيل الحساب الأساسي",
    bootstrapLink: "التهيئة الأولية لحساب المالك (لأول تشغيل فقط)",
  },
  en: {
    registerTitle: "Create Account",
    loginTitle: "Sign In",
    bootstrapTitle: "Initial Owner Setup",
    subtitle: "Create a free account or sign in to generate AI videos and track quotas.",
    bootstrapSub: "One-time encrypted setup for the studio owner account.",
    tabRegister: "Sign Up",
    tabLogin: "Sign In",
    usernameLabel: "Username (letters, numbers, _ . -)",
    displayNameLabel: "Display Name (optional)",
    displayNamePlaceholder: "e.g. Alex",
    passwordLabel: "Password",
    agreePrefix: "I agree to the",
    termsLink: "Terms of Use & Copyright Policy",
    termsError: "Please accept the terms of use and copyright policy first.",
    submitting: "Verifying...",
    submitRegister: "Create Account & Start",
    submitLogin: "Sign In",
    submitBootstrap: "Save Owner Credentials",
    bootstrapLink: "Initial Owner Account Setup",
  },
  fr: {
    registerTitle: "Créer un compte",
    loginTitle: "Connexion",
    bootstrapTitle: "Configuration Propriétaire",
    subtitle: "Créez un compte gratuit ou connectez-vous pour produire vos vidéos IA.",
    bootstrapSub: "Configuration initiale chiffrée du compte propriétaire.",
    tabRegister: "Inscription",
    tabLogin: "Connexion",
    usernameLabel: "Nom d'utilisateur",
    displayNameLabel: "Nom affiché (optionnel)",
    displayNamePlaceholder: "Ex: Lucas",
    passwordLabel: "Mot de passe",
    agreePrefix: "J'accepte les",
    termsLink: "Conditions d'utilisation et Droits d'auteur",
    termsError: "Veuillez accepter les conditions d'utilisation.",
    submitting: "Vérification...",
    submitRegister: "Créer mon compte",
    submitLogin: "Se connecter",
    submitBootstrap: "Activer le compte propriétaire",
    bootstrapLink: "Configuration initiale du propriétaire",
  },
  es: {
    registerTitle: "Crear Cuenta",
    loginTitle: "Iniciar Sesión",
    bootstrapTitle: "Configuración de Propietario",
    subtitle: "Crea una cuenta gratuita o inicia sesión para producir videos con IA.",
    bootstrapSub: "Configuración cifrada única para el propietario del estudio.",
    tabRegister: "Registrarse",
    tabLogin: "Iniciar Sesión",
    usernameLabel: "Usuario",
    displayNameLabel: "Nombre visible (opcional)",
    displayNamePlaceholder: "Ej: Carlos",
    passwordLabel: "Contraseña",
    agreePrefix: "Acepto los",
    termsLink: "Términos de Uso y Derechos de Autor",
    termsError: "Por favor acepta los términos de uso primero.",
    submitting: "Verificando...",
    submitRegister: "Crear Cuenta",
    submitLogin: "Entrar",
    submitBootstrap: "Guardar Propietario",
    bootstrapLink: "Configuración inicial de propietario",
  },
  tr: {
    registerTitle: "Hesap Oluştur",
    loginTitle: "Giriş Yap",
    bootstrapTitle: "Yönetici Kurulumu",
    subtitle: "Yapay zeka videoları üretmek ve kotanızı takip etmek için giriş yapın.",
    bootstrapSub: "Stüdyo sahibi hesabı için tek seferlik şifreli kurulum.",
    tabRegister: "Kayıt Ol",
    tabLogin: "Giriş Yap",
    usernameLabel: "Kullanıcı Adı",
    displayNameLabel: "Görünen Ad (isteğe bağlı)",
    displayNamePlaceholder: "Örn: Ahmet",
    passwordLabel: "Şifre",
    agreePrefix: "Şunu kabul ediyorum:",
    termsLink: "Kullanım Koşulları ve Telif Politikası",
    termsError: "Lütfen önce kullanım koşullarını kabul edin.",
    submitting: "Doğrulanıyor...",
    submitRegister: "Hesap Oluştur",
    submitLogin: "Giriş Yap",
    submitBootstrap: "Yöneticiyi Etkinleştir",
    bootstrapLink: "İlk Yönetici Kurulumu",
  },
};

export const AuthPanel: React.FC<AuthPanelProps> = ({
  initialMode = "login",
  uiLang = "ar",
  onSuccess,
  onClose,
  onOpenCopyright,
  isModal = false,
}) => {
  const [mode, setMode] = useState<"login" | "register" | "bootstrap">(
    initialMode
  );
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  const t = AUTH_TEXT[uiLang] || AUTH_TEXT.ar;

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    fetch("/api/admin/status")
      .then((r) => r.json())
      .then((data: BootstrapStatus) =>
        setNeedsBootstrap(Boolean(data.needsBootstrap))
      )
      .catch(() => setNeedsBootstrap(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "register" && !acceptedTerms) {
      setError(t.termsError);
      return;
    }

    setIsSubmitting(true);

    try {
      let endpoint = "/api/auth/login";
      const payload: Record<string, unknown> = { username, password };

      if (mode === "register") {
        endpoint = "/api/auth/register";
        payload.displayName = displayName;
        payload.acceptedTerms = acceptedTerms;
      } else if (mode === "bootstrap") {
        endpoint = "/api/admin/bootstrap";
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.token || !data.account) {
        throw new Error(data.error || "تعذّر إتمام العملية.");
      }

      onSuccess(data.token, data.account as AccountProfile);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "حدث خطأ غير متوقع.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const content = (
    <div className="bg-[#131722] border border-[#262D40] rounded-xl p-6 md:p-7 w-full max-w-md space-y-6 text-[#F1F5F9] shadow-2xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
            {mode === "register"
              ? t.registerTitle
              : mode === "bootstrap"
                ? t.bootstrapTitle
                : t.loginTitle}
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            {mode === "bootstrap" ? t.bootstrapSub : t.subtitle}
          </p>
        </div>

        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#1A1F2E] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Unified 2-Tab Switcher */}
      <div
        className="grid grid-cols-2 gap-1 p-1 bg-[#0B0D12] border border-[#262D40] rounded-lg"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          onClick={() => {
            setMode("register");
            setError(null);
          }}
          className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            mode === "register"
              ? "bg-[#F59E0B] text-[#0B0D12]"
              : "text-[#94A3B8] hover:text-white"
          }`}
        >
          {t.tabRegister}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login" || mode === "bootstrap"}
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            mode === "login" || mode === "bootstrap"
              ? "bg-[#F59E0B] text-[#0B0D12]"
              : "text-[#94A3B8] hover:text-white"
          }`}
        >
          {t.tabLogin}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="auth-username"
            className="block text-xs font-medium text-[#CBD5E1]"
          >
            {t.usernameLabel}
          </label>
          <input
            id="auth-username"
            type="text"
            dir="ltr"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="username"
            className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F59E0B]"
          />
        </div>

        {mode === "register" && (
          <div className="space-y-1.5">
            <label
              htmlFor="auth-displayname"
              className="block text-xs font-medium text-[#CBD5E1]"
            >
              {t.displayNameLabel}
            </label>
            <input
              id="auth-displayname"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t.displayNamePlaceholder}
              className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="auth-password"
            className="block text-xs font-medium text-[#CBD5E1]"
          >
            {t.passwordLabel}
          </label>
          <input
            id="auth-password"
            type="password"
            dir="ltr"
            required
            autoComplete={
              mode === "register" ? "new-password" : "current-password"
            }
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
            className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F59E0B]"
          />
        </div>

        {mode === "register" && (
          <label className="flex items-start gap-2.5 text-xs text-[#94A3B8] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-[#F59E0B] rounded cursor-pointer shrink-0"
            />
            <span className="leading-relaxed">
              {t.agreePrefix}{" "}
              <button
                type="button"
                onClick={onOpenCopyright}
                className="text-[#F59E0B] font-semibold underline cursor-pointer"
              >
                {t.termsLink}
              </button>
            </span>
          </label>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-sm font-bold hover:bg-[#D97706] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {mode === "register" ? (
            <UserPlus className="w-4 h-4" />
          ) : (
            <Lock className="w-4 h-4" />
          )}
          <span>
            {isSubmitting
              ? t.submitting
              : mode === "register"
                ? t.submitRegister
                : mode === "bootstrap"
                  ? t.submitBootstrap
                  : t.submitLogin}
          </span>
        </button>
      </form>

      {needsBootstrap && mode !== "bootstrap" && (
        <div className="pt-3 border-t border-[#262D40] text-center">
          <button
            type="button"
            onClick={() => {
              setMode("bootstrap");
              setError(null);
            }}
            className="text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] underline cursor-pointer"
          >
            {t.bootstrapLink}
          </button>
        </div>
      )}
    </div>
  );

  if (!isModal) return content;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      {content}
    </div>
  );
};
