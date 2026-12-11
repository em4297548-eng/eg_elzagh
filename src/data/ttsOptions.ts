export interface DialectOption {
  id: string;
  label: string;
  instruction: string;
  sampleText: string;
}

export interface LanguageOption {
  id: string;
  label: string;
  dir: "rtl" | "ltr";
  dialects: DialectOption[];
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    id: "ar",
    label: "العربية",
    dir: "rtl",
    dialects: [
      {
        id: "ar-msa",
        label: "العربية الفصحى",
        instruction:
          "Speak in clear Modern Standard Arabic (العربية الفصحى) with accurate pronunciation and articulation",
        sampleText:
          "مرحباً بكم في استوديو تحويل النص إلى صوت. اكتب أي نص هنا لتستمع إليه بوضوح تام.",
      },
      {
        id: "ar-eg",
        label: "المصرية",
        instruction:
          "Speak in natural Egyptian Arabic dialect (العامية المصرية) with authentic Cairo pronunciation and rhythm",
        sampleText:
          "أهلاً بيك! اكتب هنا أي كلام عايز تسمعه باللهجة المصرية، وهيتحول لصوت واضح في ثواني.",
      },
      {
        id: "ar-sa",
        label: "السعودية / الخليجية",
        instruction:
          "Speak in natural Saudi Gulf Arabic dialect (اللهجة السعودية الخليجية) with authentic pronunciation and cadence",
        sampleText:
          "يا هلا والله! اكتب النص اللي تبيه هنا، وراح يطلع لك مقطع صوتي باللهجة الخليجية بكل وضوح.",
      },
      {
        id: "ar-lev",
        label: "الشامية",
        instruction:
          "Speak in natural Levantine Arabic dialect (اللهجة الشامية) with warm authentic pronunciation",
        sampleText:
          "أهلاً وسهلاً! حط الكلمات اللي بدك ياها هون، واختار النبرة المناسبة لتسمعها فوراً.",
      },
      {
        id: "ar-ma",
        label: "المغربية (الدارجة)",
        instruction:
          "Speak in natural Moroccan Arabic dialect (الدارجة المغربية) with authentic pronunciation and cadence",
        sampleText:
          "مرحبا بيك! كتب هنا النص لي بغيتي بالدارجة المغربية وغادي تسمعو بصوت واضح ومقاد.",
      },
    ],
  },
  {
    id: "en",
    label: "الإنجليزية (English)",
    dir: "ltr",
    dialects: [
      {
        id: "en-us",
        label: "الأمريكية (American)",
        instruction:
          "Speak in natural General American English accent with crisp articulation",
        sampleText:
          "Welcome to the voice studio. Type or paste any text here to generate a natural spoken audio clip.",
      },
      {
        id: "en-uk",
        label: "البريطانية (British)",
        instruction:
          "Speak in natural British English (Received Pronunciation) with refined clarity",
        sampleText:
          "Good day! Enter any script here and select your preferred tone to produce a clear British voiceover.",
      },
      {
        id: "en-au",
        label: "الأسترالية (Australian)",
        instruction:
          "Speak in natural Australian English accent with relaxed, friendly cadence",
        sampleText:
          "Hey there! Pop your words into the box and generate a clean Australian English voice track.",
      },
    ],
  },
  {
    id: "fr",
    label: "الفرنسية (Français)",
    dir: "ltr",
    dialects: [
      {
        id: "fr-fr",
        label: "الفرنسية القياسية (France)",
        instruction:
          "Speak in natural Metropolitan French with clear Parisian pronunciation",
        sampleText:
          "Bonjour ! Saisissez votre texte ici pour générer une voix off claire et naturelle en français.",
      },
      {
        id: "fr-ca",
        label: "الفرنسية الكندية (Québec)",
        instruction:
          "Speak in natural Quebecois Canadian French accent with warm conversational tone",
        sampleText:
          "Bonjour ! Écrivez votre texte ici pour obtenir un enregistrement audio clair avec l'accent québécois.",
      },
    ],
  },
  {
    id: "es",
    label: "الإسبانية (Español)",
    dir: "ltr",
    dialects: [
      {
        id: "es-es",
        label: "الإسبانية الأوروبية (España)",
        instruction:
          "Speak in natural Castilian Spanish (Spain) with clear articulation",
        sampleText:
          "¡Hola! Escribe cualquier texto aquí para convertirlo al instante en un audio claro y natural.",
      },
      {
        id: "es-mx",
        label: "أمريكا اللاتينية (Latinoamérica)",
        instruction:
          "Speak in natural Latin American Spanish (Mexican neutral accent)",
        sampleText:
          "¡Hola! Pon tus palabras aquí y genera un audio con pronunciación natural de Latinoamérica.",
      },
    ],
  },
  {
    id: "de",
    label: "الألمانية (Deutsch)",
    dir: "ltr",
    dialects: [
      {
        id: "de-de",
        label: "الألمانية القياسية (Standard)",
        instruction:
          "Speak in clear Standard German (Hochdeutsch) with natural pacing",
        sampleText:
          "Hallo! Geben Sie hier Ihren Text ein, um sofort eine klare deutsche Sprachausgabe zu erzeugen.",
      },
    ],
  },
  {
    id: "tr",
    label: "التركية (Türkçe)",
    dir: "ltr",
    dialects: [
      {
        id: "tr-tr",
        label: "التركية القياسية (İstanbul)",
        instruction:
          "Speak in clear standard Istanbul Turkish with natural intonation",
        sampleText:
          "Merhaba! Metninizi buraya yazın ve saniyeler içinde net bir ses kaydı oluşturun.",
      },
    ],
  },
  {
    id: "it",
    label: "الإيطالية (Italiano)",
    dir: "ltr",
    dialects: [
      {
        id: "it-it",
        label: "الإيطالية القياسية (Standard)",
        instruction:
          "Speak in expressive standard Italian with clear melodic cadence",
        sampleText:
          "Ciao! Inserisci qui il tuo testo per generare subito una traccia audio chiara e naturale.",
      },
    ],
  },
  {
    id: "ja",
    label: "اليابانية (日本語)",
    dir: "ltr",
    dialects: [
      {
        id: "ja-jp",
        label: "اليابانية القياسية (Tokyo)",
        instruction:
          "Speak in clear standard Tokyo Japanese with natural pitch accent",
        sampleText:
          "こんにちは。ここにテキストを入力すると、自然な日本語の音声を生成できます。",
      },
    ],
  },
];

export interface VoiceOption {
  id: "Charon" | "Fenrir" | "Kore" | "Puck" | "Zephyr";
  label: string;
  description: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: "Charon",
    label: "شارون — عميق ورصين",
    description: "نبرة وقورة مناسبة للوثائقيات والسرد",
  },
  {
    id: "Kore",
    label: "كوري — واضح ومتزن",
    description: "مخارج حروف دقيقة للشرح والمحتوى التعليمي",
  },
  {
    id: "Fenrir",
    label: "فنرير — قوي ومؤثر",
    description: "حضور درامي وحازم يلفت الانتباه",
  },
  {
    id: "Puck",
    label: "باك — حيوي وسريع",
    description: "إيقاع نشط مناسب للمقاطع القصيرة",
  },
  {
    id: "Zephyr",
    label: "زفير — هادئ ودافئ",
    description: "أداء مريح ولطيف للقصص والخواطر",
  },
];

export interface ToneOption {
  id: string;
  label: string;
  instruction: string;
}

export const TONE_OPTIONS: ToneOption[] = [
  {
    id: "natural",
    label: "طبيعي وواضح",
    instruction: "Natural, warm, conversational delivery with clear pacing",
  },
  {
    id: "documentary",
    label: "وثائقي رصين",
    instruction: "Authoritative documentary narrator with measured pauses",
  },
  {
    id: "energetic",
    label: "حماسي وسريع",
    instruction: "Energetic, upbeat, engaging creator pacing",
  },
  {
    id: "calm",
    label: "هادئ ومتأمل",
    instruction: "Calm, gentle, unhurried storytelling tone",
  },
  {
    id: "news",
    label: "إخباري رسمي",
    instruction: "Crisp, formal broadcast news anchor delivery",
  },
];
