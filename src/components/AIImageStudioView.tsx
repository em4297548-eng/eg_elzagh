import { useState } from "react";
import {
  Camera,
  Download,
  Film,
  Image as ImageIcon,
  Info,
  Sparkles,
  Sun,
  Wand2,
} from "lucide-react";
import type { UiLang } from "../data/i18n";

interface AIImageStudioViewProps {
  uiLang: UiLang;
  token: string | null;
  allowGuestCreation: boolean;
  hasActiveProject: boolean;
  onRequireAuth: (mode?: "login" | "register") => void;
  onInsertIntoVideo: (
    imageDataUrl: string,
    promptTitle: string,
    aspectRatio: ImageAspectRatio
  ) => void;
}

export type ImageAspectRatio = "16:9" | "9:16" | "1:1" | "21:9";

interface GeneratedImageRecord {
  id: string;
  prompt: string;
  enhancedPrompt: string;
  aspectRatio: ImageAspectRatio;
  lens: string;
  lighting: string;
  colorGrade: string;
  width: number;
  height: number;
  pngDataUrl: string;
  createdAt: string;
}

const ASPECT_OPTIONS: {
  id: ImageAspectRatio;
  labelAr: string;
  labelEn: string;
  width: number;
  height: number;
}[] = [
  { id: "16:9", labelAr: "يوتيوب (16:9)", labelEn: "YouTube (16:9)", width: 1280, height: 720 },
  { id: "9:16", labelAr: "ريلز / تيك توك (9:16)", labelEn: "Reels / TikTok (9:16)", width: 720, height: 1280 },
  { id: "1:1", labelAr: "مربع (1:1)", labelEn: "Square (1:1)", width: 960, height: 960 },
  { id: "21:9", labelAr: "سينمائي عريض (21:9)", labelEn: "Anamorphic (21:9)", width: 1440, height: 616 },
];

const LENS_OPTIONS = [
  { id: "anamorphic-35mm", labelAr: "عدسة سينمائية 35mm", labelEn: "Anamorphic 35mm" },
  { id: "wide-24mm", labelAr: "لقطة واسعة ملحمية 24mm", labelEn: "Wide Establishing 24mm" },
  { id: "portrait-85mm", labelAr: "بورتريه سينمائي 85mm", labelEn: "Cinema Portrait 85mm" },
  { id: "aerial-drone", labelAr: "تصوير جوي درون", labelEn: "Aerial Drone Shot" },
  { id: "low-angle", labelAr: "زاوية منخفضة درامية", labelEn: "Dramatic Low Angle" },
  { id: "macro", labelAr: "لقطة ماكرو دقيقة", labelEn: "Macro Close-Up" },
];

const LIGHTING_OPTIONS = [
  { id: "golden-hour", labelAr: "الساعة الذهبية الدافئة", labelEn: "Golden Hour Sun" },
  { id: "volumetric-rays", labelAr: "أشعة ضوئية حجمية", labelEn: "Volumetric God Rays" },
  { id: "neon-cyber", labelAr: "نيون ليلي سايبربانك", labelEn: "Neon Cyber Night" },
  { id: "moonlight-noir", labelAr: "ضوء قمر غامض", labelEn: "Moonlight Noir" },
  { id: "storm-lightning", labelAr: "عاصفة وبروق", labelEn: "Storm & Lightning" },
  { id: "candle-warm", labelAr: "إضاءة دافئة تراثية", labelEn: "Warm Torchlight" },
];

const STYLE_OPTIONS = [
  { id: "cinematic-concept", labelAr: "لوحة فنية سينمائية", labelEn: "Cinema Concept Art" },
  { id: "historical-oil", labelAr: "رسم تاريخي ملحمي", labelEn: "Epic Historical" },
  { id: "sci-fi-epic", labelAr: "خيال علمي مستقبلي", labelEn: "Sci-Fi Worldbuilding" },
  { id: "film-noir", labelAr: "غموض سينمائي داكن", labelEn: "Dark Cinema Noir" },
  { id: "anime-cinema", labelAr: "أنمي سينمائي فاخر", labelEn: "Studio Anime Film" },
];

const GRADE_OPTIONS = [
  { id: "cinema-warm", labelAr: "ذهبي سينمائي", labelEn: "Cinema Warm" },
  { id: "noir-contrast", labelAr: "نوار تباين عالٍ", labelEn: "Noir Contrast" },
  { id: "social-vibrant", labelAr: "ألوان مشبعة", labelEn: "Social Vibrant" },
  { id: "clean-natural", labelAr: "ألوان طبيعية", labelEn: "Clean Natural" },
];

const PROMPT_PRESETS = [
  {
    titleAr: "مدينة تحت رمال المريخ",
    titleEn: "Ancient City on Mars",
    prompt:
      "رائد فضاء يقف على حافة جرف صخري أحمر عند الغروب، يكتشف معبداً مضيئاً بنقوش ذهبية مدفوناً تحت كثبان المريخ مع عاصفة غبار بعيدة في الأفق",
  },
  {
    titleAr: "مكتبة بغداد العريقة",
    titleEn: "Grand Library of Light",
    prompt:
      "قاعة ضخمة من الأقواس الحجرية الذهبية وأشعة شمس تخترق النوافذ المرتفعة لتنير مخطوطات قديمة وإسطرلاباً نحاسياً على طاولة خشبية",
  },
  {
    titleAr: "سفينة وسط عاصفة المحيط",
    titleEn: "Ocean Storm Odyssey",
    prompt:
      "سفينة خشبية قديمة تشق أمواج المحيط الهائج ليلاً تحت سماء ملبدة بالغيوم وبرق يضيء المنارة الحجرية على الجزيرة البعيدة",
  },
  {
    titleAr: "عالم المستقبل والذكاء",
    titleEn: "Cyber Metropolis",
    prompt:
      "ناطحات سحاب شاهقة مغلفة بالضباب والمطر في مدينة مستقبلية ليلاً، جسور ضوئية معلقة وانعكاسات نيون ذهبية وزرقاء على الشارع المبلل",
  },
];

async function renderMediaWithCinemaPostFX(params: {
  sourceUrl: string;
  width: number;
  height: number;
  palette: { bgTop: string; bgBottom: string; accent: string; glow: string };
  colorGrade: string;
  applyVolumetricFx: boolean;
}): Promise<string> {
  const { sourceUrl, width, height, palette, colorGrade, applyVolumetricFx } = params;
  const img = new Image();
  img.src = sourceUrl;
  const loaded = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return sourceUrl;

  if (loaded && img.naturalWidth > 0 && img.naturalHeight > 0) {
    // Cover-crop seamlessly to selected aspect ratio
    const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const dstRatio = width / Math.max(1, height);
    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;
    if (srcRatio > dstRatio) {
      drawW = height * srcRatio;
      offsetX = (width - drawW) / 2;
    } else {
      drawH = width / Math.max(0.01, srcRatio);
      offsetY = (height - drawH) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, palette.bgTop || "#0B1020");
    bg.addColorStop(1, palette.bgBottom || "#1E293B");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }

  if (applyVolumetricFx) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 3; i++) {
      const startX = width * (0.16 + i * 0.25);
      const beamW = width * (0.12 + i * 0.03);
      const ray = ctx.createLinearGradient(
        startX,
        0,
        startX + width * 0.22,
        height * 0.85
      );
      ray.addColorStop(0, `${palette.glow}20`);
      ray.addColorStop(0.5, `${palette.accent}10`);
      ray.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      ctx.lineTo(startX + beamW, 0);
      ctx.lineTo(startX + beamW + width * 0.28, height);
      ctx.lineTo(startX + width * 0.14, height);
      ctx.closePath();
      ctx.fill();
    }

    const flareY = height * 0.35;
    const flare = ctx.createLinearGradient(width * 0.1, flareY, width * 0.9, flareY);
    flare.addColorStop(0, "rgba(0,0,0,0)");
    flare.addColorStop(0.45, `${palette.glow}26`);
    flare.addColorStop(0.5, "rgba(255,250,235,0.20)");
    flare.addColorStop(0.55, `${palette.accent}26`);
    flare.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = flare;
    ctx.fillRect(width * 0.1, flareY - 2, width * 0.8, 4);
    ctx.restore();
  }

  // Color grade pass
  if (colorGrade === "cinema-warm") {
    ctx.fillStyle = "rgba(180, 100, 30, 0.08)";
    ctx.fillRect(0, 0, width, height);
  } else if (colorGrade === "noir-contrast") {
    ctx.fillStyle = "rgba(8, 15, 34, 0.18)";
    ctx.fillRect(0, 0, width, height);
  } else if (colorGrade === "social-vibrant") {
    ctx.fillStyle = "rgba(245, 158, 11, 0.06)";
    ctx.fillRect(0, 0, width, height);
  }

  if (applyVolumetricFx) {
    ctx.save();
    ctx.globalCompositeOperation = "overlay";
    for (let i = 0; i < 180; i++) {
      const rx = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const ry = Math.abs(Math.sin(i * 78.233) * 19341.123) % 1;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.055)";
      ctx.fillRect(rx * width, ry * height, 2, 2);
    }
    ctx.restore();

    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.32,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.78
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(4,6,11,0.48)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  return canvas.toDataURL("image/png");
}

export function AIImageStudioView({
  uiLang,
  token,
  allowGuestCreation,
  hasActiveProject,
  onRequireAuth,
  onInsertIntoVideo,
}: AIImageStudioViewProps) {
  const isAr = uiLang === "ar";
  const [prompt, setPrompt] = useState<string>(PROMPT_PRESETS[0].prompt);
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>("16:9");
  const [lens, setLens] = useState<string>("anamorphic-35mm");
  const [lighting, setLighting] = useState<string>("golden-hour");
  const [stylePreset, setStylePreset] = useState<string>("cinematic-concept");
  const [colorGrade, setColorGrade] = useState<string>("cinema-warm");
  const [applyCinemaFx, setApplyCinemaFx] = useState<boolean>(true);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GeneratedImageRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeImage =
    gallery.find((g) => g.id === selectedId) || gallery[0] || null;

  const handleGenerate = async () => {
    setError(null);
    if (!token && !allowGuestCreation) {
      onRequireAuth("login");
      return;
    }
    if (prompt.trim().length < 4) {
      setError(
        isAr
          ? "اكتب وصفاً واضحاً للصورة التي تريد توليدها."
          : "Enter a descriptive prompt for the image."
      );
      return;
    }

    setIsGenerating(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch("/api/images/generate", {
        method: "POST",
        headers,
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio,
          lens,
          lighting,
          stylePreset,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onRequireAuth("login");
        throw new Error(data.error || "Sign in required");
      }
      if (!res.ok || !data.svgDataUrl) {
        throw new Error(
          data.error ||
            (isAr ? "تعذّر توليد الصورة بالذكاء الاصطناعي." : "Image generation failed.")
        );
      }

      const pngDataUrl = await renderMediaWithCinemaPostFX({
        sourceUrl: data.svgDataUrl,
        width: Number(data.width) || 1280,
        height: Number(data.height) || 720,
        palette: data.palette || {
          bgTop: "#0B1020",
          bgBottom: "#1E293B",
          accent: "#F59E0B",
          glow: "#38BDF8",
        },
        colorGrade,
        applyVolumetricFx: applyCinemaFx,
      });

      const entry: GeneratedImageRecord = {
        id: `img-${Date.now()}`,
        prompt: prompt.trim(),
        enhancedPrompt: String(data.enhancedPrompt || prompt.trim()),
        aspectRatio,
        lens,
        lighting,
        colorGrade,
        width: Number(data.width) || 1280,
        height: Number(data.height) || 720,
        pngDataUrl,
        createdAt: new Date().toISOString(),
      };

      setGallery((prev) => [entry, ...prev].slice(0, 18));
      setSelectedId(entry.id);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? "حدث خطأ غير متوقع أثناء توليد الصورة."
            : "Unexpected error generating image."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadPng = (item: GeneratedImageRecord) => {
    const a = document.createElement("a");
    a.href = item.pngDataUrl;
    a.download = `mashhad-cinema-${item.aspectRatio.replace(":", "x")}-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#262D40] pb-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-3xl font-bold text-[#F8FAFC]">
            {isAr
              ? "استوديو الصور السينمائية بالذكاء الاصطناعي"
              : "AI Cinema Image Production Studio"}
          </h1>
          <p className="text-sm text-[#94A3B8] leading-relaxed">
            {isAr
              ? "ولّد لوحات فنية سينمائية بالذكاء الاصطناعي مع اختيار العدسة والإضاءة وتدريج الألوان، ثم حمّلها بصيغة PNG أو أدرجها مباشرة في مشروع الفيديو."
              : "Direct multi-layered cinema artwork with camera lens framing, volumetric lighting, and film grading. Export crisp PNGs or send straight into your video timeline."}
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-[#94A3B8]">
          {gallery.length} {isAr ? "صورة في الجلسة" : "renders in session"}
        </div>
      </section>

      {/* Honest Free Tier vs Nano Banana Capability Banner */}
      <div className="flex items-start gap-3 p-4 rounded-xl border border-[#262D40] bg-[#131722] text-xs text-[#CBD5E1] leading-relaxed">
        <Info className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <div>
          {isAr ? (
            <>
              <strong className="text-[#F8FAFC]">تنبيه الدقة الفوتوغرافية (Nano Banana): </strong>
              يعمل التوليد الذكي حالياً على الباقة المجانية عبر محرك الرسوم السينمائية المتجهة (Vector Concept Art)، لأن نماذج توليد الصور الواقعية الفوتوغرافية بتقنية{" "}
              <span className="text-[#F59E0B] font-semibold">Nano Banana</span> تتطلب تفعيل مفتاح API مدفوع في إعدادات المنصة.
            </>
          ) : (
            <>
              <strong className="text-[#F8FAFC]">Photorealistic Nano Banana Notice: </strong>
              Free-tier AI generation outputs stylized layered vector concept art because photorealistic{" "}
              <span className="text-[#F59E0B] font-semibold">Nano Banana</span> image generation requires a paid API key in platform settings.
            </>
          )}
        </div>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Controls (5 cols) */}
        <div className="lg:col-span-5 bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-5">
          <div className="space-y-2">
            <label
              htmlFor="image-studio-prompt"
              className="flex items-center gap-1.5 text-sm font-semibold text-[#F8FAFC]"
            >
              <Sparkles className="w-4 h-4 text-[#F59E0B]" />
              <span>
                {isAr ? "وصف المشهد وإحداثيات الصورة" : "Scene & Framing Prompt"}
              </span>
            </label>
            <textarea
              id="image-studio-prompt"
              dir="auto"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                isAr
                  ? "صف المكان، الشخصيات، الإضاءة، الوقت، زاوية الكاميرا والتفاصيل..."
                  : "Describe setting, characters, lighting direction, lens framing, and details..."
              }
              className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] p-3.5 text-xs md:text-sm leading-relaxed text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F59E0B] resize-y"
            />
          </div>

          {/* Starter Presets */}
          <div className="space-y-2">
            <span className="block text-xs text-[#94A3B8]">
              {isAr ? "أفكار سينمائية سريعة:" : "Quick cinema prompts:"}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {PROMPT_PRESETS.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPrompt(p.prompt)}
                  className="text-start px-3 py-2 rounded-lg border border-[#262D40] bg-[#0B0D12]/60 hover:border-[#F59E0B] text-xs font-medium text-[#CBD5E1] transition-colors truncate cursor-pointer"
                >
                  {isAr ? p.titleAr : p.titleEn}
                </button>
              ))}
            </div>
          </div>

          {/* Aspect Ratio */}
          <div className="space-y-2 pt-3 border-t border-[#262D40]">
            <span className="block text-xs font-medium text-[#94A3B8]">
              {isAr ? "أبعاد الإطار السينمائي" : "Frame Aspect Ratio"}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {ASPECT_OPTIONS.map((ar) => {
                const active = aspectRatio === ar.id;
                return (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => setAspectRatio(ar.id)}
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#1A1F2E] border-[#F59E0B] text-[#F59E0B]"
                        : "bg-[#0B0D12]/70 border-[#262D40] text-[#CBD5E1] hover:border-[#3B4664]"
                    }`}
                  >
                    {isAr ? ar.labelAr : ar.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Camera & Lighting */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#262D40]">
            <div className="space-y-1.5">
              <label
                htmlFor="lens-select"
                className="flex items-center gap-1.5 text-xs text-[#94A3B8]"
              >
                <Camera className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{isAr ? "العدسة وزاوية التصوير" : "Camera Lens"}</span>
              </label>
              <select
                id="lens-select"
                value={lens}
                onChange={(e) => setLens(e.target.value)}
                className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
              >
                {LENS_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {isAr ? o.labelAr : o.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lighting-select"
                className="flex items-center gap-1.5 text-xs text-[#94A3B8]"
              >
                <Sun className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{isAr ? "الإضاءة والأجواء" : "Lighting Mood"}</span>
              </label>
              <select
                id="lighting-select"
                value={lighting}
                onChange={(e) => setLighting(e.target.value)}
                className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
              >
                {LIGHTING_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {isAr ? o.labelAr : o.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="style-select"
                className="block text-xs text-[#94A3B8]"
              >
                {isAr ? "الأسلوب الفني" : "Art Style"}
              </label>
              <select
                id="style-select"
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value)}
                className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
              >
                {STYLE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {isAr ? o.labelAr : o.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="grade-select"
                className="block text-xs text-[#94A3B8]"
              >
                {isAr ? "تدريج الألوان السينمائي" : "Cinema Color Grade"}
              </label>
              <select
                id="grade-select"
                value={colorGrade}
                onChange={(e) => setColorGrade(e.target.value)}
                className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
              >
                {GRADE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {isAr ? o.labelAr : o.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Toggle Cinema Post-FX */}
          <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#262D40] bg-[#0B0D12]/60 text-xs text-[#CBD5E1] cursor-pointer">
            <span>
              {isAr
                ? "إضافة أشعة ضوء حجمية ووهج العدسة 35mm"
                : "Apply volumetric light rays & 35mm lens flare"}
            </span>
            <input
              type="checkbox"
              checked={applyCinemaFx}
              onChange={(e) => setApplyCinemaFx(e.target.checked)}
              className="w-4 h-4 accent-[#F59E0B] cursor-pointer"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 text-xs text-[#FCA5A5] leading-relaxed"
            >
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerate}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[46px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-sm font-bold hover:bg-[#D97706] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Wand2 className={`w-4 h-4 ${isGenerating ? "animate-spin" : ""}`} />
              <span>
                {isGenerating
                  ? isAr
                    ? "جاري رسم وتصيير الصورة..."
                    : "Rendering Cinema Artwork..."
                  : isAr
                    ? "توليد رسم فني سينمائي بالذكاء الاصطناعي"
                    : "Generate AI Concept Artwork"}
              </span>
            </button>
          </div>
        </div>

        {/* Right Canvas & Gallery (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-4">
            {activeImage ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A3B8]">
                  <span className="font-mono tabular-nums">
                    {activeImage.width} × {activeImage.height} · {activeImage.aspectRatio}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPng(activeImage)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#262D40] bg-[#0B0D12] text-[#F8FAFC] hover:border-[#F59E0B] font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
                      <span>{isAr ? "تحميل PNG" : "Download PNG"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onInsertIntoVideo(
                          activeImage.pngDataUrl,
                          activeImage.prompt.slice(0, 60),
                          activeImage.aspectRatio
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F59E0B] text-[#0B0D12] hover:bg-[#D97706] font-bold cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>
                        {hasActiveProject
                          ? isAr
                            ? "إدراج كمشهد في الفيديو"
                            : "Add to Active Video"
                          : isAr
                            ? "إنشاء فيديو من هذه الصورة"
                            : "Open in Video Editor"}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="w-full rounded-lg overflow-hidden bg-[#06080D] border border-[#262D40] flex items-center justify-center max-h-[520px]">
                  <img
                    src={activeImage.pngDataUrl}
                    alt={activeImage.prompt}
                    className="max-w-full max-h-[520px] object-contain"
                  />
                </div>

                <div className="p-3 rounded-lg bg-[#0B0D12] border border-[#262D40] text-xs text-[#CBD5E1] leading-relaxed">
                  <span className="text-[#F59E0B] font-semibold">
                    {isAr ? "الرؤية الإخراجية: " : "Director Note: "}
                  </span>
                  {activeImage.enhancedPrompt}
                </div>
              </>
            ) : (
              <div className="min-h-[420px] flex flex-col items-center justify-center text-center gap-3 text-[#64748B] border border-dashed border-[#262D40] rounded-lg p-8">
                <ImageIcon className="w-10 h-10 text-[#F59E0B]/70" />
                <p className="text-sm font-semibold text-[#CBD5E1]">
                  {isAr
                    ? "اكتب وصف المشهد واضغط توليد لعرض اللوحة السينمائية هنا"
                    : "Describe a scene and click Generate to render cinema artwork"}
                </p>
                <p className="text-xs max-w-md">
                  {isAr
                    ? "يدعم الأبعاد السينمائية (16:9 / 9:16 / 21:9)، الإضاءة الحجمية، وهج العدسات، وتصدير PNG جاهز للفيديو."
                    : "Supports cinema aspect framing, volumetric light rays, anamorphic flare, 35mm film grain, and instant PNG export."}
                </p>
              </div>
            )}
          </div>

          {/* Session Gallery */}
          {gallery.length > 1 && (
            <div className="bg-[#131722] border border-[#262D40] rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-semibold text-[#94A3B8]">
                {isAr ? "معرض الصور في هذه الجلسة" : "Session Render Gallery"}
              </h2>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {gallery.map((item) => {
                  const selected = item.id === activeImage?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`rounded-lg overflow-hidden border transition-colors bg-[#0B0D12] aspect-video cursor-pointer ${
                        selected
                          ? "border-[#F59E0B]"
                          : "border-[#262D40] hover:border-[#3B4664]"
                      }`}
                    >
                      <img
                        src={item.pngDataUrl}
                        alt={item.prompt}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
