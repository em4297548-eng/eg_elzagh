export type PlatformFormat = "youtube_16_9" | "reels_9_16" | "square_1_1";

export type CameraMotion =
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "drift";

export type SceneTransition = "crossfade" | "slide" | "flash" | "cut";

export type SceneAtmosphere =
  | "cosmos"
  | "desert"
  | "city-night"
  | "ocean"
  | "mountains"
  | "forest"
  | "studio-minimal"
  | "cyber-grid"
  | "architecture"
  | "sunset-horizon";

export type ParticleEffect =
  | "embers"
  | "stardust"
  | "rain"
  | "bokeh"
  | "grid-pulse"
  | "none";

export type SceneMotif =
  | "sun-orb"
  | "crescent"
  | "skyline"
  | "dunes"
  | "peaks"
  | "waves"
  | "pillars"
  | "orbit"
  | "forest-canopy"
  | "abstract-rings";

export type VisualSubject =
  | "spacecraft"
  | "ancient-arch"
  | "city-skyline"
  | "ocean-depths"
  | "brain-network"
  | "desert-caravan"
  | "clockwork-time"
  | "mountain-summit"
  | "forest-path"
  | "financial-chart"
  | "microphone-studio"
  | "lightning-storm"
  | "open-book"
  | "sun-eclipse"
  | "abstract";

export type MusicMood =
  | "cinematic-epic"
  | "mystery-ambient"
  | "lofi-warm"
  | "upbeat-pulse"
  | "none";

export type CaptionStyle =
  | "tiktok-pop"
  | "youtube-lower"
  | "cinematic-center"
  | "none";

export type ColorGrade =
  | "cinema-warm"
  | "noir-contrast"
  | "social-vibrant"
  | "clean-natural";

export interface ScenePalette {
  bgTop: string;
  bgBottom: string;
  accent: string;
  glow: string;
}

export interface VideoScene {
  id: string;
  index: number;
  title: string;
  chapterLabel?: string;
  narration: string;
  overlayHeadline: string;
  kineticKeywords?: string[];
  durationSec: number;
  atmosphere: SceneAtmosphere;
  particleEffect: ParticleEffect;
  cameraMotion: CameraMotion;
  transition: SceneTransition;
  motif: SceneMotif;
  visualSubject?: VisualSubject;
  palette: ScenePalette;
  visualCue: string;
  // Audio attached to this scene (in Story mode each scene has its own generated WAV)
  audioBase64?: string;
  audioMimeType?: string;
  // Optional user-uploaded image or video override
  mediaDataUrl?: string;
  mediaKind?: "image" | "video";
  mediaName?: string;
}

export interface VideoProject {
  id: string;
  sourceMode: "story" | "audio";
  platform: PlatformFormat;
  stylePreset: string;
  projectTitle: string;
  hookLine: string;
  youtubeTitle: string;
  youtubeDescription: string;
  hashtags: string[];
  musicMood: MusicMood;
  captionStyle: CaptionStyle;
  colorGrade: ColorGrade;
  captionAccentColor: string;
  captionFontScale: number;
  showWaveformVisualizer: boolean;
  showSafeZones: boolean;
  narrationVolume: number;
  musicVolume: number;
  // Language/Voice config (Story mode)
  languageId: string;
  dialectId: string;
  voiceName: "Charon" | "Fenrir" | "Kore" | "Puck" | "Zephyr";
  toneId: string;
  ttsModel: "gemini-3.8-flash-lite-tts" | "gemini-3.8-flash-tts";
  sourceStoryText: string;
  // Master audio (Audio mode: original uploaded or recorded audio)
  masterAudioBase64?: string;
  masterAudioMimeType?: string;
  masterAudioDurationSec?: number;
  scenes: VideoScene[];
  createdAt: string;
  updatedAt: string;
}
