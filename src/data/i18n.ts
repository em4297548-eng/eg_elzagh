export type UiLang = "ar" | "en" | "fr" | "es" | "tr";

export interface UiLanguageOption {
  id: UiLang;
  label: string;
  nativeName: string;
  dir: "rtl" | "ltr";
}

export const UI_LANGUAGES: UiLanguageOption[] = [
  { id: "ar", label: "العربية", nativeName: "العربية", dir: "rtl" },
  { id: "en", label: "English", nativeName: "English", dir: "ltr" },
  { id: "fr", label: "Français", nativeName: "Français", dir: "ltr" },
  { id: "es", label: "Español", nativeName: "Español", dir: "ltr" },
  { id: "tr", label: "Türkçe", nativeName: "Türkçe", dir: "ltr" },
];

export interface UiCopy {
  navCreate: string;
  navImages: string;
  navEditor: string;
  navLibrary: string;
  navPlans: string;
  navAdmin: string;
  loginBtn: string;
  registerBtn: string;
  logoutBtn: string;
  exportBtn: string;
  heroTitle: string;
  heroSubtitle: string;
  tabStory: string;
  tabAudio: string;
  storyLabel: string;
  storyPlaceholder: string;
  templatesLabel: string;
  langAndDialect: string;
  dialectLabel: string;
  voiceLabel: string;
  toneLabel: string;
  ttsQualityLabel: string;
  ttsFast: string;
  ttsDeep: string;
  audioSectionTitle: string;
  audioSectionSub: string;
  uploadAudioTitle: string;
  uploadAudioSub: string;
  recordTitle: string;
  recordSub: string;
  stopRecord: string;
  platformTitle: string;
  visualStyleTitle: string;
  sceneCountLabel: string;
  generateBtn: string;
  generatingBtn: string;
  loginToGenerate: string;
  continueWithoutVoice: string;
  wordsCount: string;
  secondsShort: string;
  guestBanner: string;
  ownerBadge: string;
  videosQuota: string;
  charsQuota: string;
  footerLeft: string;
  footerRight: string;
  plansTitle: string;
  plansSubtitle: string;
  currentPlanBadge: string;
  subscribeBtn: string;
  freeOnSignup: string;
  unlimitedBalance: string;
}

const AR: UiCopy = {
  navCreate: "إنشاء فيديو",
  navImages: "استوديو الصور",
  navEditor: "استوديو المونتاج",
  navLibrary: "المشاريع",
  navPlans: "الباقات",
  navAdmin: "لوحة المالك",
  loginBtn: "تسجيل الدخول",
  registerBtn: "حساب جديد",
  logoutBtn: "خروج",
  exportBtn: "تصدير الفيديو",
  heroTitle: "اصنع فيديو احترافي من قصة مكتوبة أو مقطع صوتي",
  heroSubtitle:
    "اكتب قصتك بأي لغة أو ارفع تسجيلك الصوتي، وسيُخرج الذكاء الاصطناعي مشاهد متطابقة مع السياق، مع تعليق صوتي وترجمة حركية وتصدير جاهز ليوتيوب وريلز وتيك توك.",
  tabStory: "من قصة مكتوبة",
  tabAudio: "من صوت أو تسجيل",
  storyLabel: "١. اكتب القصة أو السيناريو الكامل",
  storyPlaceholder:
    "اكتب قصتك هنا بأي لغة... سيتم تحليل السياق وبناء مشاهد احترافية متزامنة مع تعليق صوتي وترجمة حركية.",
  templatesLabel: "قوالب جاهزة للتجربة السريعة:",
  langAndDialect: "لغة التعليق الصوتي",
  dialectLabel: "اللهجة / اللكنة",
  voiceLabel: "المعلّق الصوتي",
  toneLabel: "أسلوب الإلقاء",
  ttsQualityLabel: "جودة محرك التعليق الصوتي",
  ttsFast: "سريع ومتزن",
  ttsDeep: "سرد تعبيري عميق",
  audioSectionTitle: "١. ارفع ملفاً صوتياً أو سجّل بصوتك مباشرة",
  audioSectionSub:
    "سيتم تفريغ الصوت وتحليل السياق وتوليد مشاهد بصرية متزامنة مع ترجمة حركية متطابقة مع كلامك.",
  uploadAudioTitle: "رفع ملف صوتي",
  uploadAudioSub: "MP3, WAV, M4A, WEBM (حتى 16MB)",
  recordTitle: "تسجيل صوتي مباشر",
  recordSub: "سجّل قصتك أو البودكاست الآن",
  stopRecord: "اضغط لإيقاف التسجيل والاعتماد",
  platformTitle: "٢. منصة النشر وأبعاد الفيديو",
  visualStyleTitle: "٣. الهوية البصرية والإخراج",
  sceneCountLabel: "عدد المشاهد",
  generateBtn: "إنتاج الفيديو والانتقال للمونتاج",
  generatingBtn: "جاري إنتاج المشاهد بالذكاء الاصطناعي...",
  loginToGenerate: "سجّل دخولك لإنتاج الفيديو",
  continueWithoutVoice: "المتابعة إلى المونتاج بالمشاهد والموسيقى (بدون تعليق آلي)",
  wordsCount: "كلمة",
  secondsShort: "ث",
  guestBanner:
    "أنشئ حساباً مجانياً أو سجّل دخولك لحفظ رصيدك وتوليد الفيديوهات بالذكاء الاصطناعي.",
  ownerBadge: "حساب المالك (تحكم كامل)",
  videosQuota: "الفيديوهات",
  charsQuota: "الأحرف",
  footerLeft: "استوديو صناعة الفيديو بالذكاء الاصطناعي",
  footerRight: "تصدير مباشر عالي الدقة ليوتيوب وريلز وتيك توك",
  plansTitle: "الباقات والاشتراكات",
  plansSubtitle:
    "اختر الباقة المناسبة لحجم إنتاجك مع إمكانية الترقية الفورية أو تعديل الباقات من لوحة المالك.",
  currentPlanBadge: "باقتك الحالية",
  subscribeBtn: "الاشتراك في هذه الباقة",
  freeOnSignup: "تُمنح تلقائياً عند التسجيل",
  unlimitedBalance: "صلاحيات غير محدودة للمالك",
};

const EN: UiCopy = {
  navCreate: "Create Video",
  navImages: "AI Image Studio",
  navEditor: "Editor Studio",
  navLibrary: "Projects",
  navPlans: "Plans",
  navAdmin: "Owner Console",
  loginBtn: "Sign In",
  registerBtn: "Create Account",
  logoutBtn: "Sign Out",
  exportBtn: "Export Video",
  heroTitle: "Create Pro Videos from Written Stories or Audio",
  heroSubtitle:
    "Write a story in any language or upload voice audio. AI directs context-aware visual scenes, studio voiceover, kinetic captions, and HD export for YouTube, Reels & TikTok.",
  tabStory: "From Written Story",
  tabAudio: "From Audio / Mic",
  storyLabel: "1. Write Your Story or Script",
  storyPlaceholder:
    "Write your story in any language... AI will analyze the context and direct synchronized scenes, voiceover, and kinetic captions.",
  templatesLabel: "Quick starter templates:",
  langAndDialect: "Voiceover Language",
  dialectLabel: "Dialect / Accent",
  voiceLabel: "Voice Actor",
  toneLabel: "Delivery Tone",
  ttsQualityLabel: "Voice Engine Mode",
  ttsFast: "Fast & Balanced",
  ttsDeep: "Deep Expressive",
  audioSectionTitle: "1. Upload Audio or Record Live",
  audioSectionSub:
    "Audio is transcribed and analyzed to generate context-matched visual scenes and synced kinetic captions.",
  uploadAudioTitle: "Upload Audio File",
  uploadAudioSub: "MP3, WAV, M4A, WEBM (up to 16MB)",
  recordTitle: "Live Mic Recording",
  recordSub: "Record your story or podcast now",
  stopRecord: "Click to stop and apply recording",
  platformTitle: "2. Target Platform & Aspect Ratio",
  visualStyleTitle: "3. Visual Identity & Direction",
  sceneCountLabel: "Scene Count",
  generateBtn: "Generate Scenes & Open Editor",
  generatingBtn: "Directing AI scenes & voice...",
  loginToGenerate: "Sign in to Generate Video",
  continueWithoutVoice: "Continue to Editor with Visuals & Music (No AI Voice)",
  wordsCount: "words",
  secondsShort: "s",
  guestBanner:
    "Create a free account or sign in to track your quota and generate AI videos.",
  ownerBadge: "Owner Account (Full Control)",
  videosQuota: "Videos",
  charsQuota: "Characters",
  footerLeft: "AI Video Production Studio",
  footerRight: "Direct HD rendering for YouTube, Reels & TikTok",
  plansTitle: "Subscription Plans & Quotas",
  plansSubtitle:
    "Choose the plan that fits your production volume. Plans and limits can be customized anytime by the Owner.",
  currentPlanBadge: "Current Plan",
  subscribeBtn: "Subscribe to Plan",
  freeOnSignup: "Included automatically on sign up",
  unlimitedBalance: "Unlimited Owner Privileges",
};

const FR: UiCopy = {
  navCreate: "Créer Vidéo",
  navImages: "Studio Images IA",
  navEditor: "Studio Montage",
  navLibrary: "Projets",
  navPlans: "Offres",
  navAdmin: "Console Propriétaire",
  loginBtn: "Connexion",
  registerBtn: "Créer un compte",
  logoutBtn: "Déconnexion",
  exportBtn: "Exporter Vidéo",
  heroTitle: "Créez des vidéos pro à partir d'une histoire ou d'un audio",
  heroSubtitle:
    "Rédigez votre histoire dans n'importe quelle langue ou importez un audio. L'IA réalise des scènes adaptées au contexte, la voix off, les sous-titres animés et l'export HD pour YouTube, Reels et TikTok.",
  tabStory: "Depuis une histoire",
  tabAudio: "Depuis un audio / micro",
  storyLabel: "1. Rédigez votre histoire ou script",
  storyPlaceholder:
    "Écrivez votre histoire ici... L'IA analysera le contexte pour créer des scènes synchronisées, une voix off et des sous-titres dynamiques.",
  templatesLabel: "Modèles rapides :",
  langAndDialect: "Langue de la voix",
  dialectLabel: "Dialecte / Accent",
  voiceLabel: "Voix off",
  toneLabel: "Ton de narration",
  ttsQualityLabel: "Moteur vocal",
  ttsFast: "Rapide & Équilibré",
  ttsDeep: "Expressif Avancé",
  audioSectionTitle: "1. Importer un audio ou enregistrer",
  audioSectionSub:
    "Votre audio est transcrit et transformé en scènes visuelles synchronisées avec sous-titres dynamiques.",
  uploadAudioTitle: "Importer un fichier audio",
  uploadAudioSub: "MP3, WAV, M4A, WEBM (max 16 Mo)",
  recordTitle: "Enregistrement micro",
  recordSub: "Enregistrez votre voix maintenant",
  stopRecord: "Cliquer pour arrêter et valider",
  platformTitle: "2. Format & Plateforme",
  visualStyleTitle: "3. Direction Artistique",
  sceneCountLabel: "Nombre de scènes",
  generateBtn: "Générer et ouvrir le montage",
  generatingBtn: "Création des scènes par IA...",
  loginToGenerate: "Connectez-vous pour générer",
  continueWithoutVoice: "Continuer vers le montage sans voix IA",
  wordsCount: "mots",
  secondsShort: "s",
  guestBanner:
    "Créez un compte gratuit ou connectez-vous pour générer vos vidéos et suivre votre quota.",
  ownerBadge: "Compte Propriétaire (Contrôle total)",
  videosQuota: "Vidéos",
  charsQuota: "Caractères",
  footerLeft: "Studio de production vidéo IA",
  footerRight: "Export HD direct pour YouTube, Reels et TikTok",
  plansTitle: "Offres & Abonnements",
  plansSubtitle:
    "Choisissez l'offre adaptée à votre rythme de création. Entièrement personnalisable par le propriétaire.",
  currentPlanBadge: "Offre actuelle",
  subscribeBtn: "Choisir cette offre",
  freeOnSignup: "Attribuée gratuitement à l'inscription",
  unlimitedBalance: "Privilèges illimités du propriétaire",
};

const ES: UiCopy = {
  navCreate: "Crear Video",
  navImages: "Estudio Imágenes",
  navEditor: "Estudio Editor",
  navLibrary: "Proyectos",
  navPlans: "Planes",
  navAdmin: "Panel Propietario",
  loginBtn: "Iniciar Sesión",
  registerBtn: "Crear Cuenta",
  logoutBtn: "Salir",
  exportBtn: "Exportar Video",
  heroTitle: "Crea videos profesionales desde historias o audio",
  heroSubtitle:
    "Escribe una historia en cualquier idioma o sube tu audio. La IA dirige escenas acordes al contexto, locución, subtítulos dinámicos y exportación HD para YouTube, Reels y TikTok.",
  tabStory: "Desde Historia Escrita",
  tabAudio: "Desde Audio / Micrófono",
  storyLabel: "1. Escribe tu historia o guion",
  storyPlaceholder:
    "Escribe tu historia aquí... La IA analizará el contexto y creará escenas sincronizadas, locución y subtítulos.",
  templatesLabel: "Plantillas rápidas:",
  langAndDialect: "Idioma de locución",
  dialectLabel: "Dialecto / Acento",
  voiceLabel: "Locutor",
  toneLabel: "Estilo de voz",
  ttsQualityLabel: "Motor de voz",
  ttsFast: "Rápido y Equilibrado",
  ttsDeep: "Expresivo Avanzado",
  audioSectionTitle: "1. Sube un audio o graba en vivo",
  audioSectionSub:
    "Transcribimos y sincronizamos escenas visuales con subtítulos cinéticos al ritmo de tu voz.",
  uploadAudioTitle: "Subir archivo de audio",
  uploadAudioSub: "MP3, WAV, M4A, WEBM (máx 16MB)",
  recordTitle: "Grabar con micrófono",
  recordSub: "Graba tu historia o podcast ahora",
  stopRecord: "Pulsa para detener y usar",
  platformTitle: "2. Plataforma y Formato",
  visualStyleTitle: "3. Identidad Visual",
  sceneCountLabel: "Número de escenas",
  generateBtn: "Generar escenas y abrir editor",
  generatingBtn: "Generando escenas con IA...",
  loginToGenerate: "Inicia sesión para generar",
  continueWithoutVoice: "Continuar al editor sin voz de IA",
  wordsCount: "palabras",
  secondsShort: "s",
  guestBanner:
    "Crea una cuenta gratuita o inicia sesión para generar videos y gestionar tu cuota.",
  ownerBadge: "Cuenta Propietario (Control Total)",
  videosQuota: "Videos",
  charsQuota: "Caracteres",
  footerLeft: "Estudio de Producción de Video IA",
  footerRight: "Exportación HD para YouTube, Reels y TikTok",
  plansTitle: "Planes y Suscripciones",
  plansSubtitle:
    "Elige el plan ideal para tu contenido. El propietario puede crear y editar planes en cualquier momento.",
  currentPlanBadge: "Plan actual",
  subscribeBtn: "Suscribirse al plan",
  freeOnSignup: "Incluido gratis al registrarse",
  unlimitedBalance: "Privilegios ilimitados de propietario",
};

const TR: UiCopy = {
  navCreate: "Video Oluştur",
  navImages: "YZ Görsel Stüdyosu",
  navEditor: "Montaj Stüdyosu",
  navLibrary: "Projeler",
  navPlans: "Paketler",
  navAdmin: "Yönetici Paneli",
  loginBtn: "Giriş Yap",
  registerBtn: "Hesap Oluştur",
  logoutBtn: "Çıkış",
  exportBtn: "Videoyu Dışa Aktar",
  heroTitle: "Yazılı Hikayelerden veya Sesten Profesyonel Video Üretin",
  heroSubtitle:
    "Herhangi bir dilde hikaye yazın veya ses yükleyin. Yapay zeka bağlama uygun sahneler, seslendirme, hareketli altyazılar ve YouTube, Reels, TikTok için HD dışa aktarım hazırlar.",
  tabStory: "Yazılı Hikayeden",
  tabAudio: "Ses veya Mikrofondan",
  storyLabel: "1. Hikayenizi veya Senaryoyu Yazın",
  storyPlaceholder:
    "Hikayenizi yazın... Yapay zeka bağlamı analiz edip uyumlu sahneler, seslendirme ve altyazılar oluşturacaktır.",
  templatesLabel: "Hızlı başlangıç şablonları:",
  langAndDialect: "Seslendirme Dili",
  dialectLabel: "Lehçe / Aksan",
  voiceLabel: "Seslendirmen",
  toneLabel: "Anlatım Tonu",
  ttsQualityLabel: "Ses Motoru",
  ttsFast: "Hızlı ve Dengeli",
  ttsDeep: "Derin ve İfadeli",
  audioSectionTitle: "1. Ses Yükleyin veya Canlı Kaydedin",
  audioSectionSub:
    "Sesiniz yazıya dökülür ve konuşmanızla senkronize görsel sahnelere ve hareketli altyazılara dönüştürülür.",
  uploadAudioTitle: "Ses Dosyası Yükle",
  uploadAudioSub: "MP3, WAV, M4A, WEBM (en fazla 16MB)",
  recordTitle: "Canlı Mikrofon Kaydı",
  recordSub: "Hikayenizi şimdi kaydedin",
  stopRecord: "Durdurmak için tıklayın",
  platformTitle: "2. Platform ve Video Boyutu",
  visualStyleTitle: "3. Görsel Stil ve Yönetmenlik",
  sceneCountLabel: "Sahne Sayısı",
  generateBtn: "Sahneleri Üret ve Editöre Geç",
  generatingBtn: "Yapay zeka sahneleri üretiyor...",
  loginToGenerate: "Video Üretmek İçin Giriş Yapın",
  continueWithoutVoice: "Yapay Zeka Sesi Olmadan Editöre Geç",
  wordsCount: "kelime",
  secondsShort: "sn",
  guestBanner:
    "Video üretmek ve kotanızı takip etmek için ücretsiz hesap oluşturun veya giriş yapın.",
  ownerBadge: "Sahip Hesabı (Tam Yetki)",
  videosQuota: "Videolar",
  charsQuota: "Karakter",
  footerLeft: "Yapay Zeka Video Prodüksiyon Stüdyosu",
  footerRight: "YouTube, Reels ve TikTok için doğrudan HD çıktı",
  plansTitle: "Paketler ve Abonelikler",
  plansSubtitle:
    "Üretim hacminize uygun paketi seçin. Tüm paketler yönetici tarafından düzenlenebilir.",
  currentPlanBadge: "Mevcut Paket",
  subscribeBtn: "Pakete Abone Ol",
  freeOnSignup: "Kayıtta otomatik tanımlanır",
  unlimitedBalance: "Sınırsız Yönetici Yetkisi",
};

export const UI_COPY: Record<UiLang, UiCopy> = {
  ar: AR,
  en: EN,
  fr: FR,
  es: ES,
  tr: TR,
};
