import type {
  CaptionStyle,
  ColorGrade,
  MusicMood,
  PlatformFormat,
} from "../types/video";

export interface PlatformPresetMeta {
  id: PlatformFormat;
  label: string;
  aspectLabel: string;
  width: number;
  height: number;
  previewRatioClass: string;
  useCase: string;
}

export const PLATFORM_PRESETS: PlatformPresetMeta[] = [
  {
    id: "reels_9_16",
    label: "ريلز وتيك توك وشورتس",
    aspectLabel: "9:16",
    width: 1080,
    height: 1920,
    previewRatioClass: "aspect-[9/16]",
    useCase: "TikTok · Reels · YouTube Shorts",
  },
  {
    id: "youtube_16_9",
    label: "يوتيوب سينمائي عريض",
    aspectLabel: "16:9",
    width: 1920,
    height: 1080,
    previewRatioClass: "aspect-video",
    useCase: "YouTube HD · الوثائقيات والقصص",
  },
  {
    id: "square_1_1",
    label: "مربع لمنصات التواصل",
    aspectLabel: "1:1",
    width: 1080,
    height: 1080,
    previewRatioClass: "aspect-square",
    useCase: "Instagram · X · LinkedIn",
  },
];

export interface VisualStylePreset {
  id: string;
  label: string;
  description: string;
  defaultMusic: MusicMood;
  defaultGrade: ColorGrade;
  defaultCaptionStyle: CaptionStyle;
}

export const VISUAL_STYLE_PRESETS: VisualStylePreset[] = [
  {
    id: "cinematic_documentary",
    label: "وثائقي سينمائي",
    description: "إضاءة دافئة، حركة كاميرا رصينة، وعناوين وثائقية أنيقة",
    defaultMusic: "cinematic-epic",
    defaultGrade: "cinema-warm",
    defaultCaptionStyle: "youtube-lower",
  },
  {
    id: "viral_reels",
    label: "سريع وجذاب (ريلز وتيك توك)",
    description: "إيقاع متسارع، ترجمة كلمية بارزة، وألوان عالية التباين",
    defaultMusic: "upbeat-pulse",
    defaultGrade: "social-vibrant",
    defaultCaptionStyle: "tiktok-pop",
  },
  {
    id: "mystery_thriller",
    label: "غموض وتشويق",
    description: "أجواء ليلية عميقة، تباين حاد، وموسيقى توتر سينمائية",
    defaultMusic: "mystery-ambient",
    defaultGrade: "noir-contrast",
    defaultCaptionStyle: "cinematic-center",
  },
  {
    id: "calm_storytelling",
    label: "قصصي هادئ وتأملي",
    description: "تدرجات غروب هادئة، انتقالات ناعمة، وإيقاع مريح",
    defaultMusic: "lofi-warm",
    defaultGrade: "clean-natural",
    defaultCaptionStyle: "youtube-lower",
  },
];

export const MUSIC_MOOD_OPTIONS: { id: MusicMood; label: string }[] = [
  { id: "cinematic-epic", label: "سينمائي ملحمي" },
  { id: "mystery-ambient", label: "غموض وتشويق" },
  { id: "lofi-warm", label: "لو-فاي دافئ" },
  { id: "upbeat-pulse", label: "إيقاع عصري سريع" },
  { id: "none", label: "بدون موسيقى" },
];

export const CAPTION_STYLE_OPTIONS: { id: CaptionStyle; label: string }[] = [
  { id: "tiktok-pop", label: "تيك توك ديناميكي (كلمة بكلمة)" },
  { id: "youtube-lower", label: "شريط وثائقي سفلي" },
  { id: "cinematic-center", label: "عناوين سينمائية وسطى" },
  { id: "none", label: "إخفاء الترجمة" },
];

export const COLOR_GRADE_OPTIONS: { id: ColorGrade; label: string }[] = [
  { id: "cinema-warm", label: "سينمائي دافئ" },
  { id: "noir-contrast", label: "تباين ليلي عميق" },
  { id: "social-vibrant", label: "إشراق السوشيال" },
  { id: "clean-natural", label: "طبيعي متوازن" },
];

export interface StoryStarterTemplate {
  id: string;
  title: string;
  category: string;
  platform: PlatformFormat;
  stylePreset: string;
  story: string;
}

export const STORY_STARTER_TEMPLATES: StoryStarterTemplate[] = [
  {
    id: "lost-city",
    title: "لغز المدينة المدفونة تحت الرمال",
    category: "وثائقي غموض",
    platform: "youtube_16_9",
    stylePreset: "mystery_thriller",
    story:
      "في قلب الصحراء العربية الكبرى، حيث لا تسمع سوى صفير الرياح، اختفت حضارة كاملة قبل ثلاثة آلاف عام دون أن تترك أثراً واحداً على الخرائط. لقرون طويلة، ظن المؤرخون أن مدينة إرم ذات العماد مجرد أسطورة تُروى حول النار. لكن في شتاء عام ١٩٩٢، التقطت أقمار ناسا الصناعية خطوطاً غريبة مدفونة تحت مئة متر من الكثبان المتحركة. كانت تلك طرق قوافل قديمة تتجه جميعها نحو نقطة واحدة، بوابة حجرية ضخمة تحرس سراً لم يُكشف بالكامل حتى يومنا هذا.",
  },
  {
    id: "focus-habit",
    title: "قاعدة الدقائق الخمس التي ستغير يومك",
    category: "ريلز تطوير الذات",
    platform: "reels_9_16",
    stylePreset: "viral_reels",
    story:
      "هل تساءلت يوماً لماذا تنجز في ساعة واحدة أحياناً ما تعجز عنه في أسبوع كامل؟ السر لا يكمن في قوة الإرادة، بل في طريقة خداع عقلك خلال أول خمس دقائق. عندما تبدأ أي مهمة صعبة، يفرز دماغك إشارات مقاومة تجعلك تؤجل العمل. لكن بمجرد أن تلتزم بخمس دقائق فقط دون هاتف أو مشتتات، يدخل عقلك تلقائياً في حالة التركيز العميق. جرب هذه القاعدة غداً صباحاً، وستلاحظ الفرق من اليوم الأول.",
  },
  {
    id: "ocean-signal",
    title: "الصوت الغامض في أعمق نقطة بالمحيط",
    category: "علوم وفضاء",
    platform: "reels_9_16",
    stylePreset: "cinematic_documentary",
    story:
      "في عمق أحد عشر كيلومتراً تحت سطح المحيط الهادئ، حيث ينعدم الضوء تماماً ويسود صمت مطبق، سجلت أجهزة الاستشعار الصوتية نبضة غريبة تتكرر كل أربع دقائق. لم يكن صوت حوت، ولا زلزالاً بحرياً. العلماء أمضوا سنوات في تحليل الترددات، ليكتشفوا أن المحيط يخفي ينابيع حرارية عملاقة تتنفس من قلب الأرض، وتصنع بيئة حية كاملة لا تعتمد على ضوء الشمس إطلاقاً.",
  },
];
