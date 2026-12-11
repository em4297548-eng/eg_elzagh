import React from "react";
import { ShieldCheck, Copyright, X } from "lucide-react";
import type { UiLang } from "../data/i18n";

interface CopyrightModalProps {
  onClose: () => void;
  uiLang?: UiLang;
  studioName?: string;
}

const MODAL_COPY: Record<
  UiLang,
  {
    title: string;
    s1Title: string;
    s1Body: string;
    s2Title: string;
    s2Body: string;
    s3Title: string;
    s3Items: string[];
    rights: string;
    closeBtn: string;
  }
> = {
  ar: {
    title: "حقوق النشر ونظام الأمان والملكية الفكرية",
    s1Title: "1. حقوق الملكية الفكرية وتراخيص الفيديو",
    s1Body:
      "جميع القصص والنصوص والملفات الصوتية التي يرفعها المستخدم تبقى مملوكة له بالكامل. الفيديوهات المُنتَجة على الباقة المجانية مخصصة للاستخدام الشخصي والتعليمي، بينما تمنح الباقات المدفوعة ترخيص استخدام تجاري وبث رقمي كامل على يوتيوب وتيك توك وريلز.",
    s2Title: "2. سياسة الاستخدام الآمن ومنع الانتحال",
    s2Body:
      "يُمنع استخدام المنصة لإنتاج محتوى ينتحل شخصية أشخاص حقيقيين أو ينتهك حقوق الطبع والنشر لطرف ثالث. يحتفظ مالك المنصة بحق تعليق أي حساب مخالف.",
    s3Title: "3. معايير الأمان وحماية الحسابات والمدفوعات",
    s3Items: [
      "تُشفّر جميع كلمات المرور بخوارزمية scrypt مع ملح عشوائي مستقل لكل حساب.",
      "تُشفّر بيانات حسابات استلام الأرباح على الخادم بخوارزمية AES-256-GCM ولا تُعرض إلا مقنّعة.",
      "تخضع بوابة الدخول للحماية ضد محاولات التخمين المتكررة مع سجل تدقيق أمني للعمليات الحساسة.",
    ],
    rights: "جميع الحقوق محفوظة",
    closeBtn: "فهمت ذلك",
  },
  en: {
    title: "Copyright, Safety & Intellectual Property",
    s1Title: "1. Content Ownership & Video Licensing",
    s1Body:
      "All scripts, stories, and audio uploaded by users remain 100% their property. Free-tier exports are for personal/educational use, while paid plans include full commercial broadcasting rights for YouTube, TikTok & Reels.",
    s2Title: "2. Responsible Use & Anti-Impersonation",
    s2Body:
      "Using the studio to impersonate real individuals or infringe third-party copyrights is strictly prohibited. The platform owner reserves the right to suspend violating accounts.",
    s3Title: "3. Account & Payment Security Standards",
    s3Items: [
      "All passwords are salted and hashed server-side using scrypt.",
      "Owner payout account identifiers are encrypted at rest with AES-256-GCM and masked in UI.",
      "Authentication endpoints enforce rate-limiting and audit logging.",
    ],
    rights: "All rights reserved",
    closeBtn: "Got it",
  },
  fr: {
    title: "Droits d'auteur, Sécurité et Propriété Intellectuelle",
    s1Title: "1. Propriété du contenu et licences vidéo",
    s1Body:
      "Vos scripts, histoires et fichiers audio vous appartiennent intégralement. Les offres payantes incluent une licence commerciale complète pour YouTube, TikTok et Reels.",
    s2Title: "2. Utilisation responsable",
    s2Body:
      "L'usurpation d'identité ou la violation des droits d'auteur de tiers est strictement interdite.",
    s3Title: "3. Sécurité des comptes et paiements",
    s3Items: [
      "Mots de passe hachés côté serveur avec scrypt et sel unique.",
      "Comptes de paiement chiffrés avec AES-256-GCM et masqués à l'affichage.",
      "Protection contre les attaques par force brute et journalisation d'audit.",
    ],
    rights: "Tous droits réservés",
    closeBtn: "Compris",
  },
  es: {
    title: "Derechos de Autor, Seguridad y Propiedad Intelectual",
    s1Title: "1. Propiedad y licencias de video",
    s1Body:
      "Tus historias y audios te pertenecen al 100%. Los planes pagos otorgan licencia comercial completa para YouTube, TikTok y Reels.",
    s2Title: "2. Uso seguro y responsable",
    s2Body:
      "Está prohibido suplantar identidades o infringir derechos de autor de terceros.",
    s3Title: "3. Estándares de seguridad",
    s3Items: [
      "Contraseñas protegidas con scrypt y salt único.",
      "Cuentas de retiro cifradas con AES-256-GCM y enmascaradas.",
      "Limitación de intentos de acceso y registro de auditoría.",
    ],
    rights: "Todos los derechos reservados",
    closeBtn: "Entendido",
  },
  tr: {
    title: "Telif Hakları, Güvenlik ve Fikri Mülkiyet",
    s1Title: "1. İçerik Sahipliği ve Video Lisansı",
    s1Body:
      "Yüklediğiniz tüm hikayeler ve sesler tamamen size aittir. Ücretli paketler YouTube, TikTok ve Reels için tam ticari yayın lisansı içerir.",
    s2Title: "2. Güvenli Kullanım Politikası",
    s2Body:
      "Gerçek kişileri taklit etmek veya üçüncü taraf telif haklarını ihlal etmek yasaktır.",
    s3Title: "3. Hesap ve Ödeme Güvenliği",
    s3Items: [
      "Tüm şifreler sunucuda scrypt ile tuzlanarak hashlenir.",
      "Ödeme hesap bilgileri AES-256-GCM ile şifrelenir.",
      "Giriş koruması ve güvenlik denetim kaydı uygulanır.",
    ],
    rights: "Tüm hakları saklıdır",
    closeBtn: "Anladım",
  },
};

export const CopyrightModal: React.FC<CopyrightModalProps> = ({
  onClose,
  uiLang = "ar",
  studioName = "Mashhad Studio",
}) => {
  const c = MODAL_COPY[uiLang] || MODAL_COPY.ar;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#131722] border border-[#262D40] rounded-xl p-6 md:p-8 w-full max-w-2xl max-h-[85vh] overflow-y-auto space-y-6 text-[#F1F5F9]">
        <div className="flex items-start justify-between gap-4 border-b border-[#262D40] pb-4">
          <div className="flex items-center gap-2.5">
            <Copyright className="w-5 h-5 text-[#F59E0B]" />
            <h2 className="font-display text-xl md:text-2xl font-bold text-[#F8FAFC]">
              {c.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#1A1F2E] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-5 text-sm leading-relaxed">
          <div className="space-y-1.5">
            <h3 className="font-semibold text-[#F8FAFC]">{c.s1Title}</h3>
            <p className="text-[#94A3B8]">{c.s1Body}</p>
          </div>

          <div className="space-y-1.5">
            <h3 className="font-semibold text-[#F8FAFC]">{c.s2Title}</h3>
            <p className="text-[#94A3B8]">{c.s2Body}</p>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-[#F8FAFC] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
              <span>{c.s3Title}</span>
            </h3>
            <ul className="list-disc list-inside space-y-1.5 text-[#94A3B8]">
              {c.s3Items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="pt-4 border-t border-[#262D40] flex items-center justify-between gap-4 text-xs text-[#94A3B8]">
          <span>
            © {new Date().getFullYear()} {studioName} · {c.rights}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#F59E0B] text-[#0B0D12] font-bold hover:bg-[#D97706] cursor-pointer"
          >
            {c.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
