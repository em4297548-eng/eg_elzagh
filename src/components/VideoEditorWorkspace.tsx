import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  Copy,
  Film,
  ImagePlus,
  Layers,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import type { UiLang } from "../data/i18n";
import {
  CAPTION_STYLE_OPTIONS,
  COLOR_GRADE_OPTIONS,
  MUSIC_MOOD_OPTIONS,
  PLATFORM_PRESETS,
} from "../data/studioPresets";
import { LANGUAGE_OPTIONS, TONE_OPTIONS } from "../data/ttsOptions";
import {
  getSceneAtTime,
  getTotalDuration,
  renderVideoFrame,
  type LoadedMediaEntry,
} from "../engine/cinemaRenderer";
import { startProceduralMusic, type MusicController } from "../engine/musicSynth";
import {
  base64ToUint8Array,
  preloadProjectMedia,
} from "../engine/videoExporter";
import type { AccountProfile } from "../types/studio";
import type {
  CameraMotion,
  ParticleEffect,
  PlatformFormat,
  SceneAtmosphere,
  SceneTransition,
  VideoProject,
  VideoScene,
  VisualSubject,
} from "../types/video";

interface VideoEditorWorkspaceProps {
  uiLang?: UiLang;
  token?: string | null;
  project: VideoProject;
  onChangeProject: (updated: VideoProject) => void;
  onSaveProject: () => Promise<void>;
  onOpenExport: () => void;
  onBackToCreate: () => void;
  onAccountUpdated?: (account: AccountProfile) => void;
  onRequireAuth?: () => void;
}

const EDITOR_COPY: Record<
  UiLang,
  {
    newProject: string;
    save: string;
    saved: string;
    exportHd: string;
    play: string;
    stop: string;
    tabScene: string;
    tabLook: string;
    tabPublish: string;
    sceneLabel: string;
    headlineLabel: string;
    narrationLabel: string;
    regenVoice: string;
    recordingVoice: string;
    bgMediaLabel: string;
    replaceMedia: string;
    remove: string;
    uploadSceneAudio: string;
    subjectLabel: string;
    motionLabel: string;
    transitionLabel: string;
    atmosphereLabel: string;
    particlesLabel: string;
    durationLabel: string;
    secShort: string;
    timelineTitle: string;
    totalLabel: string;
    customMedia: string;
  }
> = {
  ar: {
    newProject: "مشروع جديد",
    save: "حفظ المشروع",
    saved: "تم الحفظ",
    exportHd: "تصدير الفيديو (HD)",
    play: "تشغيل المعاينة",
    stop: "إيقاف",
    tabScene: "المشهد",
    tabLook: "الترجمة والصوت",
    tabPublish: "النشر",
    sceneLabel: "المشهد",
    headlineLabel: "العنوان الظاهر على الشاشة",
    narrationLabel: "نص التعليق والترجمة للمشهد",
    regenVoice: "تحديث الصوت للنص",
    recordingVoice: "جاري التسجيل...",
    bgMediaLabel: "خلفية المشهد (مولّدة بالذكاء أو ملف من جهازك)",
    replaceMedia: "استبدال بصورة أو فيديو",
    remove: "إزالة",
    uploadSceneAudio: "رفع صوت مخصص للمشهد",
    subjectLabel: "العنصر البصري (حسب السياق)",
    motionLabel: "حركة الكاميرا",
    transitionLabel: "الانتقال للدخول",
    atmosphereLabel: "أجواء المشهد",
    particlesLabel: "مؤثرات الجسيمات",
    durationLabel: "مدة المشهد",
    secShort: "ثانية",
    timelineTitle: "الخط الزمني للمشاهد والمسارات",
    totalLabel: "الإجمالي",
    customMedia: "وسائط مخصصة",
  },
  en: {
    newProject: "New Project",
    save: "Save Project",
    saved: "Saved",
    exportHd: "Export Video (HD)",
    play: "Play Preview",
    stop: "Pause",
    tabScene: "Scene",
    tabLook: "Look & Audio",
    tabPublish: "Publish",
    sceneLabel: "Scene",
    headlineLabel: "On-Screen Headline",
    narrationLabel: "Narration & Caption Script",
    regenVoice: "Regenerate Voice",
    recordingVoice: "Synthesizing...",
    bgMediaLabel: "Scene Background (AI Directed or Custom Upload)",
    replaceMedia: "Upload Image or Video",
    remove: "Remove",
    uploadSceneAudio: "Upload Custom Audio for Scene",
    subjectLabel: "Visual Subject (Context)",
    motionLabel: "Camera Motion",
    transitionLabel: "Entry Transition",
    atmosphereLabel: "Scene Atmosphere",
    particlesLabel: "Particles",
    durationLabel: "Scene Duration",
    secShort: "s",
    timelineTitle: "Multi-Track Storyboard Timeline",
    totalLabel: "Total",
    customMedia: "Custom Media",
  },
  fr: {
    newProject: "Nouveau Projet",
    save: "Enregistrer",
    saved: "Enregistré",
    exportHd: "Exporter (HD)",
    play: "Lire Aperçu",
    stop: "Pause",
    tabScene: "Scène",
    tabLook: "Style & Audio",
    tabPublish: "Publier",
    sceneLabel: "Scène",
    headlineLabel: "Titre à l'écran",
    narrationLabel: "Narration & Sous-titres",
    regenVoice: "Régénérer la voix",
    recordingVoice: "Synthèse...",
    bgMediaLabel: "Arrière-plan (IA ou fichier local)",
    replaceMedia: "Importer image ou vidéo",
    remove: "Supprimer",
    uploadSceneAudio: "Importer audio pour la scène",
    subjectLabel: "Sujet visuel (Contexte)",
    motionLabel: "Mouvement caméra",
    transitionLabel: "Transition",
    atmosphereLabel: "Atmosphère",
    particlesLabel: "Particules",
    durationLabel: "Durée",
    secShort: "s",
    timelineTitle: "Chronologie des scènes",
    totalLabel: "Total",
    customMedia: "Média personnalisé",
  },
  es: {
    newProject: "Nuevo Proyecto",
    save: "Guardar",
    saved: "Guardado",
    exportHd: "Exportar (HD)",
    play: "Reproducir",
    stop: "Pausar",
    tabScene: "Escena",
    tabLook: "Estilo y Audio",
    tabPublish: "Publicar",
    sceneLabel: "Escena",
    headlineLabel: "Título en pantalla",
    narrationLabel: "Narración y Subtítulos",
    regenVoice: "Regenerar Voz",
    recordingVoice: "Generando...",
    bgMediaLabel: "Fondo (IA o archivo propio)",
    replaceMedia: "Subir imagen o video",
    remove: "Quitar",
    uploadSceneAudio: "Subir audio para esta escena",
    subjectLabel: "Sujeto visual (Contexto)",
    motionLabel: "Movimiento cámara",
    transitionLabel: "Transición",
    atmosphereLabel: "Atmósfera",
    particlesLabel: "Partículas",
    durationLabel: "Duración",
    secShort: "s",
    timelineTitle: "Línea de tiempo",
    totalLabel: "Total",
    customMedia: "Media propia",
  },
  tr: {
    newProject: "Yeni Proje",
    save: "Kaydet",
    saved: "Kaydedildi",
    exportHd: "Videoyu Dışa Aktar",
    play: "Önizlemeyi Oynat",
    stop: "Duraklat",
    tabScene: "Sahne",
    tabLook: "Görünüm & Ses",
    tabPublish: "Yayınla",
    sceneLabel: "Sahne",
    headlineLabel: "Ekran Başlığı",
    narrationLabel: "Anlatım ve Altyazı",
    regenVoice: "Sesi Yeniden Üret",
    recordingVoice: "Üretiliyor...",
    bgMediaLabel: "Sahne Arka Planı (YZ veya Dosya)",
    replaceMedia: "Görsel veya Video Yükle",
    remove: "Kaldır",
    uploadSceneAudio: "Sahne için Özel Ses Yükle",
    subjectLabel: "Görsel Özne (Bağlam)",
    motionLabel: "Kamera Hareketi",
    transitionLabel: "Geçiş Efekti",
    atmosphereLabel: "Sahne Atmosferi",
    particlesLabel: "Parçacıklar",
    durationLabel: "Sahne Süresi",
    secShort: "sn",
    timelineTitle: "Sahne Zaman Çizelgesi",
    totalLabel: "Toplam",
    customMedia: "Özel Medya",
  },
};

const VISUAL_SUBJECT_OPTIONS: { id: VisualSubject; label: string }[] = [
  { id: "abstract", label: "تجريدي سينمائي / Abstract" },
  { id: "spacecraft", label: "فضاء ومركبة / Spacecraft" },
  { id: "brain-network", label: "ذكاء وشبكة عصبية / AI Network" },
  { id: "financial-chart", label: "اقتصاد وبيانات / Financial Chart" },
  { id: "clockwork-time", label: "تروس وزمن / Clockwork & Time" },
  { id: "ancient-arch", label: "تراث وبوابة تاريخية / Ancient Arch" },
  { id: "city-skyline", label: "أفق مدينة / City Skyline" },
  { id: "ocean-depths", label: "أعماق المحيط / Ocean Depths" },
  { id: "desert-caravan", label: "صحراء وقافلة / Desert Caravan" },
  { id: "mountain-summit", label: "قمة جبلية / Mountain Summit" },
  { id: "forest-path", label: "مسار غابة / Forest Path" },
  { id: "microphone-studio", label: "استوديو وبودكاست / Studio Mic" },
  { id: "lightning-storm", label: "عاصفة وبرق / Lightning Storm" },
  { id: "open-book", label: "كتاب ومعرفة / Open Book" },
  { id: "sun-eclipse", label: "كسوف وشروق / Solar Eclipse" },
];

const ATMOSPHERE_OPTIONS: { id: SceneAtmosphere; label: string }[] = [
  { id: "cosmos", label: "فضاء ونجوم / Cosmos" },
  { id: "desert", label: "صحراء وكثبان / Desert" },
  { id: "city-night", label: "مدينة ليلية / City Night" },
  { id: "ocean", label: "محيط وأمواج / Ocean" },
  { id: "mountains", label: "جبال وضباب / Mountains" },
  { id: "forest", label: "غابة وطبيعة / Forest" },
  { id: "architecture", label: "عمارة وأعمدة / Architecture" },
  { id: "cyber-grid", label: "شبكة تقنية / Cyber Grid" },
  { id: "sunset-horizon", label: "أفق الغروب / Sunset" },
  { id: "studio-minimal", label: "استوديو داكن / Minimal Studio" },
];

const PARTICLE_OPTIONS: { id: ParticleEffect; label: string }[] = [
  { id: "stardust", label: "غبار ضوئي / Stardust" },
  { id: "embers", label: "شرار دافئ / Embers" },
  { id: "bokeh", label: "إضاءة بوكيه / Bokeh" },
  { id: "rain", label: "مطر خفيف / Rain" },
  { id: "grid-pulse", label: "نبض شبكي / Grid Pulse" },
  { id: "none", label: "بدون مؤثرات / None" },
];

const MOTION_OPTIONS: { id: CameraMotion; label: string }[] = [
  { id: "zoom-in", label: "تقريب تدريجي / Zoom In" },
  { id: "zoom-out", label: "تبعيد تدريجي / Zoom Out" },
  { id: "pan-right", label: "تحريك لليمين / Pan Right" },
  { id: "pan-left", label: "تحريك لليسار / Pan Left" },
  { id: "drift", label: "حركة حرة / Drift" },
];

const TRANSITION_OPTIONS: { id: SceneTransition; label: string }[] = [
  { id: "crossfade", label: "تلاشي ناعم / Crossfade" },
  { id: "slide", label: "انزلاق أفقي / Slide" },
  { id: "flash", label: "ومضة ضوئية / Flash" },
  { id: "cut", label: "قطع مباشر / Cut" },
];

const CAPTION_ACCENT_COLORS = [
  "#F59E0B",
  "#38BDF8",
  "#10B981",
  "#F43F5E",
  "#FFFFFF",
];

function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function VideoEditorWorkspace({
  uiLang = "ar",
  token = null,
  project,
  onChangeProject,
  onSaveProject,
  onOpenExport,
  onBackToCreate,
  onAccountUpdated,
  onRequireAuth,
}: VideoEditorWorkspaceProps) {
  const t = EDITOR_COPY[uiLang] || EDITOR_COPY.ar;
  const [inspectorTab, setInspectorTab] = useState<
    "scene" | "look" | "publish"
  >("scene");
  const [selectedSceneIndex, setSelectedSceneIndex] = useState<number>(0);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveDone, setSaveDone] = useState<boolean>(false);
  const [regenVoiceLoading, setRegenVoiceLoading] = useState<boolean>(false);
  const [regenArtLoading, setRegenArtLoading] = useState<boolean>(false);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaCacheRef = useRef<Map<string, LoadedMediaEntry>>(new Map());
  const playbackRef = useRef<{
    rafId: number;
    audioCtx: AudioContext | null;
    musicCtrl: MusicController | null;
    sources: AudioBufferSourceNode[];
    analyser: AnalyserNode | null;
    startedAtWallMs: number;
    startedAtProjectSec: number;
  }>({
    rafId: 0,
    audioCtx: null,
    musicCtrl: null,
    sources: [],
    analyser: null,
    startedAtWallMs: 0,
    startedAtProjectSec: 0,
  });

  const totalDuration = useMemo(
    () => getTotalDuration(project.scenes),
    [project.scenes]
  );

  const activeScene =
    project.scenes[selectedSceneIndex] || project.scenes[0] || null;

  const previewDimensions = useMemo(() => {
    if (project.platform === "youtube_16_9") {
      return { width: 1280, height: 720 };
    }
    if (project.platform === "square_1_1") {
      return { width: 900, height: 900 };
    }
    return { width: 720, height: 1280 };
  }, [project.platform]);

  // Preload uploaded media whenever scenes change
  useEffect(() => {
    let cancelled = false;
    preloadProjectMedia(project).then((cache) => {
      if (!cancelled) {
        mediaCacheRef.current = cache;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (canvas && ctx) {
          renderVideoFrame({
            ctx,
            project,
            timeSec: currentTimeSec,
            width: previewDimensions.width,
            height: previewDimensions.height,
            mediaCache: cache,
          });
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [project, currentTimeSec, previewDimensions]);

  const stopPlayback = useCallback(() => {
    const pb = playbackRef.current;
    if (pb.rafId) cancelAnimationFrame(pb.rafId);
    pb.rafId = 0;
    pb.musicCtrl?.stop();
    pb.musicCtrl = null;
    pb.sources.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore
      }
    });
    pb.sources = [];
    if (pb.audioCtx) {
      pb.audioCtx.close().catch(() => undefined);
      pb.audioCtx = null;
    }
    pb.analyser = null;
    mediaCacheRef.current.forEach((entry) => {
      if (entry.kind === "video" && entry.element instanceof HTMLVideoElement) {
        entry.element.pause();
      }
    });
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, [stopPlayback]);

  // Render static frame when scrubbing or editing while paused
  useEffect(() => {
    if (isPlaying) return;
    let mounted = true;
    document.fonts.ready.then(() => {
      if (!mounted) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      renderVideoFrame({
        ctx,
        project,
        timeSec: currentTimeSec,
        width: previewDimensions.width,
        height: previewDimensions.height,
        audioLevel: 0.32,
        mediaCache: mediaCacheRef.current,
      });
    });
    return () => {
      mounted = false;
    };
  }, [project, currentTimeSec, isPlaying, previewDimensions]);

  const startPlayback = useCallback(
    async (fromSec: number) => {
      stopPlayback();
      await document.fonts.ready;

      const startAt = fromSec >= totalDuration - 0.05 ? 0 : fromSec;
      setCurrentTimeSec(startAt);
      setIsPlaying(true);

      const audioCtx = new AudioContext();
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }

      const narrationGain = audioCtx.createGain();
      narrationGain.gain.value = project.narrationVolume;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      narrationGain.connect(analyser);
      analyser.connect(audioCtx.destination);

      const sources: AudioBufferSourceNode[] = [];

      if (project.sourceMode === "audio" && project.masterAudioBase64) {
        try {
          const raw = base64ToUint8Array(project.masterAudioBase64);
          const decoded = await audioCtx.decodeAudioData(
            raw.buffer.slice(0) as ArrayBuffer
          );
          const src = audioCtx.createBufferSource();
          src.buffer = decoded;
          src.connect(narrationGain);
          src.start(audioCtx.currentTime, startAt);
          sources.push(src);
        } catch {
          // ignore
        }
      } else {
        let cursor = 0;
        for (const sc of project.scenes) {
          const dur = Math.max(0.5, sc.durationSec);
          if (sc.audioBase64 && cursor + dur > startAt) {
            try {
              const raw = base64ToUint8Array(sc.audioBase64);
              const decoded = await audioCtx.decodeAudioData(
                raw.buffer.slice(0) as ArrayBuffer
              );
              const src = audioCtx.createBufferSource();
              src.buffer = decoded;
              src.connect(narrationGain);
              if (cursor >= startAt) {
                src.start(audioCtx.currentTime + (cursor - startAt));
              } else {
                const offset = startAt - cursor;
                if (offset < decoded.duration) {
                  src.start(audioCtx.currentTime, offset);
                }
              }
              sources.push(src);
            } catch {
              // ignore
            }
          }
          cursor += dur;
        }
      }

      const musicCtrl = startProceduralMusic(
        audioCtx,
        audioCtx.destination,
        project.musicMood,
        project.musicVolume
      );

      mediaCacheRef.current.forEach((entry) => {
        if (entry.kind === "video" && entry.element instanceof HTMLVideoElement) {
          entry.element.play().catch(() => undefined);
        }
      });

      const pb = playbackRef.current;
      pb.audioCtx = audioCtx;
      pb.musicCtrl = musicCtrl;
      pb.sources = sources;
      pb.analyser = analyser;
      pb.startedAtWallMs = performance.now();
      pb.startedAtProjectSec = startAt;

      const freqData = new Uint8Array(analyser.frequencyBinCount);

      const tick = (nowMs: number) => {
        const elapsed = (nowMs - pb.startedAtWallMs) / 1000;
        const pos = pb.startedAtProjectSec + elapsed;

        if (pos >= totalDuration) {
          setCurrentTimeSec(totalDuration);
          stopPlayback();
          return;
        }

        setCurrentTimeSec(pos);
        const { sceneIndex } = getSceneAtTime(project.scenes, pos);
        if (sceneIndex >= 0) {
          setSelectedSceneIndex(sceneIndex);
        }

        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (canvas && ctx) {
          analyser.getByteFrequencyData(freqData);
          const avg =
            freqData.reduce((a, b) => a + b, 0) /
            Math.max(1, freqData.length * 255);

          renderVideoFrame({
            ctx,
            project,
            timeSec: pos,
            width: previewDimensions.width,
            height: previewDimensions.height,
            audioLevel: avg,
            mediaCache: mediaCacheRef.current,
          });
        }

        pb.rafId = requestAnimationFrame(tick);
      };

      pb.rafId = requestAnimationFrame(tick);
    },
    [project, totalDuration, previewDimensions, stopPlayback]
  );

  const jumpToScene = (idx: number) => {
    stopPlayback();
    let t = 0;
    for (let i = 0; i < idx && i < project.scenes.length; i++) {
      t += Math.max(0.5, project.scenes[i].durationSec);
    }
    setSelectedSceneIndex(idx);
    setCurrentTimeSec(t + 0.05);
  };

  const updateActiveScene = (patch: Partial<VideoScene>) => {
    if (!activeScene) return;
    const nextScenes = project.scenes.map((sc, i) =>
      i === selectedSceneIndex ? { ...sc, ...patch } : sc
    );
    onChangeProject({ ...project, scenes: nextScenes });
  };

  const handleUploadSceneMedia = (file: File | null) => {
    if (!file || !activeScene) return;
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) {
      setSceneError("يرجى اختيار صورة (PNG/JPG/WEBP) أو فيديو قصير (MP4/WEBM).");
      return;
    }
    setSceneError(null);
    const reader = new FileReader();
    reader.onload = () => {
      updateActiveScene({
        mediaDataUrl: String(reader.result || ""),
        mediaKind: isVideo ? "video" : "image",
        mediaName: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSceneAudio = (file: File | null) => {
    if (!file || !activeScene) return;
    if (!file.type.startsWith("audio/")) {
      setSceneError("يرجى اختيار ملف صوتي صالح (MP3/WAV/M4A/WEBM).");
      return;
    }
    setSceneError(null);
    const objectUrl = URL.createObjectURL(file);
    const audioEl = document.createElement("audio");
    audioEl.src = objectUrl;
    audioEl.onloadedmetadata = () => {
      const detectedDur = Number.isFinite(audioEl.duration)
        ? Math.max(2, Number((audioEl.duration + 0.25).toFixed(2)))
        : activeScene.durationSec;
      URL.revokeObjectURL(objectUrl);

      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || "");
        const commaIdx = res.indexOf(",");
        const base64 = commaIdx >= 0 ? res.slice(commaIdx + 1) : res;
        updateActiveScene({
          audioBase64: base64,
          audioMimeType: file.type || "audio/mpeg",
          durationSec: detectedDur,
        });
      };
      reader.readAsDataURL(file);
    };
    audioEl.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setSceneError("تعذّر قراءة مدة الملف الصوتي.");
    };
  };

  const handleRegenerateSceneArt = async () => {
    if (!activeScene) return;
    setRegenArtLoading(true);
    setSceneError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/video/generate-scene-art", {
        method: "POST",
        headers,
        body: JSON.stringify({
          platform: project.platform,
          stylePreset: project.stylePreset,
          scene: {
            title: activeScene.title,
            narration: activeScene.narration,
            visualCue: activeScene.visualCue,
            visualSubject: activeScene.visualSubject,
            atmosphere: activeScene.atmosphere,
            palette: activeScene.palette,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onRequireAuth?.();
        throw new Error(data.error || "يرجى تسجيل الدخول للمتابعة.");
      }
      if (!res.ok || !data.mediaDataUrl) {
        throw new Error(data.error || "تعذّر توليد صورة المشهد بالذكاء.");
      }
      updateActiveScene({
        mediaDataUrl: data.mediaDataUrl,
        mediaKind: "image",
        mediaName: `AI Scene ${selectedSceneIndex + 1}`,
      });
    } catch (err: unknown) {
      setSceneError(
        err instanceof Error ? err.message : "تعذّر تحديث صورة المشهد."
      );
    } finally {
      setRegenArtLoading(false);
    }
  };

  const handleRegenerateSceneVoice = async () => {
    if (!activeScene || !activeScene.narration.trim()) return;
    setRegenVoiceLoading(true);
    setSceneError(null);
    try {
      const lang =
        LANGUAGE_OPTIONS.find((l) => l.id === project.languageId) ||
        LANGUAGE_OPTIONS[0];
      const dialect =
        lang.dialects.find((d) => d.id === project.dialectId) ||
        lang.dialects[0];
      const tone =
        TONE_OPTIONS.find((tOpt) => tOpt.id === project.toneId) || TONE_OPTIONS[0];

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch("/api/video/tts-scene", {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: activeScene.narration.trim(),
          voiceName: project.voiceName,
          model: project.ttsModel,
          dialectInstruction: dialect.instruction,
          toneInstruction: tone.instruction,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onRequireAuth?.();
        throw new Error(data.error || "يرجى تسجيل الدخول للمتابعة.");
      }
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "تعذّر إعادة توليد صوت المشهد.");
      }

      if (data.account && onAccountUpdated) {
        onAccountUpdated(data.account);
      }

      updateActiveScene({
        audioBase64: data.audioBase64,
        audioMimeType: data.mimeType || "audio/wav",
        durationSec: Math.max(
          2,
          Number((data.durationSeconds + 0.35).toFixed(2))
        ),
      });
    } catch (err: unknown) {
      setSceneError(
        err instanceof Error ? err.message : "تعذّر تحديث الصوت للمشهد."
      );
    } finally {
      setRegenVoiceLoading(false);
    }
  };

  const handleAddScene = () => {
    const last = project.scenes[project.scenes.length - 1];
    const newScene: VideoScene = {
      id: `scene-${Date.now()}`,
      index: project.scenes.length,
      title: `المشهد ${project.scenes.length + 1}`,
      narration: "أضف نص السرد والترجمة لهذا المشهد الجديد.",
      overlayHeadline: "فصل جديد من القصة",
      durationSec: 5,
      atmosphere: last?.atmosphere || "cosmos",
      particleEffect: last?.particleEffect || "stardust",
      cameraMotion: "zoom-in",
      transition: "crossfade",
      motif: "abstract-rings",
      palette: last?.palette || {
        bgTop: "#0B1020",
        bgBottom: "#1E293B",
        accent: "#F59E0B",
        glow: "#38BDF8",
      },
      visualCue: "",
    };
    const nextScenes = [...project.scenes, newScene];
    onChangeProject({ ...project, scenes: nextScenes });
    setSelectedSceneIndex(nextScenes.length - 1);
  };

  const handleDeleteActiveScene = () => {
    if (project.scenes.length <= 1) return;
    const nextScenes = project.scenes
      .filter((_, idx) => idx !== selectedSceneIndex)
      .map((s, idx) => ({ ...s, index: idx }));
    onChangeProject({ ...project, scenes: nextScenes });
    setSelectedSceneIndex(Math.max(0, selectedSceneIndex - 1));
  };

  const handleMoveScene = (dir: -1 | 1) => {
    const target = selectedSceneIndex + dir;
    if (target < 0 || target >= project.scenes.length) return;
    const copy = [...project.scenes];
    const [moved] = copy.splice(selectedSceneIndex, 1);
    copy.splice(target, 0, moved);
    onChangeProject({
      ...project,
      scenes: copy.map((s, i) => ({ ...s, index: i })),
    });
    setSelectedSceneIndex(target);
  };

  const handleSave = async () => {
    setIsSaving(true);
    await onSaveProject();
    setIsSaving(false);
    setSaveDone(true);
    setTimeout(() => setSaveDone(false), 1800);
  };

  const handleCopy = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-5 space-y-5">
      {/* Studio Sub-Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#131722] border border-[#262D40] rounded-xl px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              onBackToCreate();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#262D40] bg-[#0B0D12] text-xs font-medium text-[#CBD5E1] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>{t.newProject}</span>
          </button>
          <span className="text-[#334155]" aria-hidden="true">
            /
          </span>
          <input
            type="text"
            dir="auto"
            value={project.projectTitle}
            onChange={(e) =>
              onChangeProject({ ...project, projectTitle: e.target.value })
            }
            aria-label={t.headlineLabel}
            className="bg-transparent text-sm font-display font-bold text-[#F8FAFC] focus:outline-none border-b border-transparent focus:border-[#F59E0B] min-w-[160px] max-w-[300px] truncate"
          />
          <span className="hidden sm:inline text-xs font-mono tabular-nums text-[#94A3B8]">
            {
              PLATFORM_PRESETS.find((p) => p.id === project.platform)
                ?.aspectLabel
            }{" "}
            · {totalDuration.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-[#262D40] bg-[#0B0D12] text-xs font-semibold text-[#F8FAFC] hover:border-[#3B4664] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saveDone ? (
              <Check className="w-4 h-4 text-[#16A34A]" />
            ) : (
              <Save className="w-4 h-4 text-[#94A3B8]" />
            )}
            <span>{saveDone ? t.saved : t.save}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopPlayback();
              onOpenExport();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Film className="w-4 h-4" />
            <span>{t.exportHd}</span>
          </button>
        </div>
      </div>

      {/* Main 12-Col NLE Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Preview Stage (7 cols) */}
        <div className="lg:col-span-7 bg-[#131722] border border-[#262D40] rounded-xl p-4 md:p-5 flex flex-col justify-between gap-4">
          <div className="flex-1 flex items-center justify-center bg-[#07090D] border border-[#1E2433] rounded-lg p-4 min-h-[380px] md:min-h-[480px]">
            <canvas
              ref={canvasRef}
              width={previewDimensions.width}
              height={previewDimensions.height}
              className="max-h-[470px] max-w-full rounded-md shadow-2xl object-contain"
              style={{
                aspectRatio: `${previewDimensions.width} / ${previewDimensions.height}`,
              }}
            />
          </div>

          {/* Scrub Bar & Transport Controls */}
          <div className="space-y-3">
            <input
              type="range"
              min={0}
              max={Math.max(0.5, totalDuration)}
              step={0.05}
              value={Math.min(totalDuration, currentTimeSec)}
              onChange={(e) => {
                stopPlayback();
                const t = Number(e.target.value);
                setCurrentTimeSec(t);
                const { sceneIndex } = getSceneAtTime(project.scenes, t);
                if (sceneIndex >= 0) setSelectedSceneIndex(sceneIndex);
              }}
              aria-label="شريط التمرير الزمني"
              className="w-full accent-[#F59E0B] cursor-pointer"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    isPlaying
                      ? stopPlayback()
                      : startPlayback(currentTimeSec)
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] transition-colors cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>{t.stop}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>{t.play}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopPlayback();
                    setCurrentTimeSec(0);
                    setSelectedSceneIndex(0);
                  }}
                  aria-label="إعادة من البداية"
                  className="p-2 min-h-[40px] min-w-[40px] rounded-lg border border-[#262D40] bg-[#0B0D12] text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#CBD5E1]">
                <span>{formatTimecode(currentTimeSec)}</span>
                <span className="text-[#475569]">/</span>
                <span className="text-[#94A3B8]">
                  {formatTimecode(totalDuration)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right/Left Inspector Panel (5 cols) */}
        <div className="lg:col-span-5 bg-[#131722] border border-[#262D40] rounded-xl flex flex-col overflow-hidden">
          {/* Inspector Tabs */}
          <div
            className="grid grid-cols-3 border-b border-[#262D40] bg-[#0B0D12]/60 p-1 gap-1"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "scene"}
              onClick={() => setInspectorTab("scene")}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                inspectorTab === "scene"
                  ? "bg-[#1A1F2E] text-[#F59E0B]"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{t.tabScene}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "look"}
              onClick={() => setInspectorTab("look")}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                inspectorTab === "look"
                  ? "bg-[#1A1F2E] text-[#F59E0B]"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{t.tabLook}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "publish"}
              onClick={() => setInspectorTab("publish")}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                inspectorTab === "publish"
                  ? "bg-[#1A1F2E] text-[#F59E0B]"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{t.tabPublish}</span>
            </button>
          </div>

          {/* Inspector Body */}
          <div className="p-5 space-y-5 overflow-y-auto max-h-[560px]">
            {inspectorTab === "scene" && activeScene && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F8FAFC] font-mono tabular-nums">
                    {t.sceneLabel} {selectedSceneIndex + 1} / {project.scenes.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMoveScene(-1)}
                      disabled={selectedSceneIndex === 0}
                      title="تقديم المشهد"
                      className="p-1.5 rounded border border-[#262D40] text-[#94A3B8] hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveScene(1)}
                      disabled={selectedSceneIndex === project.scenes.length - 1}
                      title="تأخير المشهد"
                      className="p-1.5 rounded border border-[#262D40] text-[#94A3B8] hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleAddScene}
                      title="إضافة مشهد جديد"
                      className="p-1.5 rounded border border-[#262D40] text-[#F59E0B] hover:bg-[#1A1F2E] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteActiveScene}
                      disabled={project.scenes.length <= 1}
                      title="حذف المشهد"
                      className="p-1.5 rounded border border-[#262D40] text-[#94A3B8] hover:text-[#FCA5A5] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Scene Headline */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#94A3B8]">
                    {t.headlineLabel}
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={activeScene.overlayHeadline}
                    onChange={(e) =>
                      updateActiveScene({ overlayHeadline: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                {/* Scene Narration / Captions */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#94A3B8]">
                      {t.narrationLabel}
                    </label>
                    {project.sourceMode === "story" && (
                      <button
                        type="button"
                        onClick={handleRegenerateSceneVoice}
                        disabled={regenVoiceLoading}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F59E0B] hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        <Mic className="w-3 h-3" />
                        <span>
                          {regenVoiceLoading ? t.recordingVoice : t.regenVoice}
                        </span>
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    dir="auto"
                    value={activeScene.narration}
                    onChange={(e) =>
                      updateActiveScene({ narration: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] p-3 text-xs leading-relaxed text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B] resize-y"
                  />
                </div>

                {sceneError && (
                  <p className="text-xs text-[#FCA5A5]">{sceneError}</p>
                )}

                {/* Custom Image / Video / Audio Upload Override */}
                <div className="space-y-2 pt-2 border-t border-[#262D40]">
                  <span className="block text-xs font-medium text-[#94A3B8]">
                    {t.bgMediaLabel}
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[#262D40] bg-[#0B0D12] text-xs text-[#E2E8F0] hover:border-[#F59E0B] transition-colors cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[#F59E0B]" />
                      <span className="truncate">
                        {activeScene.mediaName
                          ? activeScene.mediaName
                          : t.replaceMedia}
                      </span>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="sr-only"
                        onChange={(e) =>
                          handleUploadSceneMedia(e.target.files?.[0] || null)
                        }
                      />
                    </label>
                    {activeScene.mediaDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveScene({
                            mediaDataUrl: undefined,
                            mediaKind: undefined,
                            mediaName: undefined,
                          })
                        }
                        className="px-3 py-2 min-h-[38px] rounded-lg border border-[#262D40] text-xs text-[#FCA5A5] hover:bg-[#1A1F2E] cursor-pointer"
                      >
                        {t.remove}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleRegenerateSceneArt}
                    disabled={regenArtLoading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border border-[#F59E0B]/40 bg-[#1A1F2E] text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B] hover:text-[#0B0D12] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {regenArtLoading
                        ? uiLang === "ar"
                          ? "جاري رسم المشهد بالذكاء..."
                          : "Drawing AI Scene..."
                        : uiLang === "ar"
                          ? "توليد / تحديث صورة المشهد بالذكاء الاصطناعي"
                          : "Generate / Regenerate AI Scene Art"}
                    </span>
                  </button>

                  {project.sourceMode === "story" && (
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border border-[#262D40] bg-[#0B0D12] text-xs text-[#CBD5E1] hover:border-[#F59E0B] transition-colors cursor-pointer">
                      <AudioLines className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>{t.uploadSceneAudio}</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="sr-only"
                        onChange={(e) =>
                          handleUploadSceneAudio(e.target.files?.[0] || null)
                        }
                      />
                    </label>
                  )}
                </div>

                {/* Context Visual Subject + Motion, Transition, Atmosphere, Particles */}
                <div className="space-y-3 pt-2 border-t border-[#262D40]">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] text-[#94A3B8]">
                      {t.subjectLabel}
                    </label>
                    <select
                      value={activeScene.visualSubject || "abstract"}
                      onChange={(e) =>
                        updateActiveScene({
                          visualSubject: e.target.value as VisualSubject,
                        })
                      }
                      className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-2.5 py-2 text-xs text-[#F1F5F9]"
                    >
                      {VISUAL_SUBJECT_OPTIONS.map((vs) => (
                        <option key={vs.id} value={vs.id}>
                          {vs.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-[#94A3B8]">
                        {t.motionLabel}
                      </label>
                      <select
                        value={activeScene.cameraMotion}
                        onChange={(e) =>
                          updateActiveScene({
                            cameraMotion: e.target.value as CameraMotion,
                          })
                        }
                        className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-2.5 py-2 text-xs text-[#F1F5F9]"
                      >
                        {MOTION_OPTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-[#94A3B8]">
                        {t.transitionLabel}
                      </label>
                      <select
                        value={activeScene.transition}
                        onChange={(e) =>
                          updateActiveScene({
                            transition: e.target.value as SceneTransition,
                          })
                        }
                        className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-2.5 py-2 text-xs text-[#F1F5F9]"
                      >
                        {TRANSITION_OPTIONS.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-[#94A3B8]">
                        {t.atmosphereLabel}
                      </label>
                      <select
                        value={activeScene.atmosphere}
                        onChange={(e) =>
                          updateActiveScene({
                            atmosphere: e.target.value as SceneAtmosphere,
                          })
                        }
                        className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-2.5 py-2 text-xs text-[#F1F5F9]"
                      >
                        {ATMOSPHERE_OPTIONS.map((at) => (
                          <option key={at.id} value={at.id}>
                            {at.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-[#94A3B8]">
                        {t.particlesLabel}
                      </label>
                      <select
                        value={activeScene.particleEffect}
                        onChange={(e) =>
                          updateActiveScene({
                            particleEffect: e.target.value as ParticleEffect,
                          })
                        }
                        className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-2.5 py-2 text-xs text-[#F1F5F9]"
                      >
                        {PARTICLE_OPTIONS.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Duration Slider */}
                <div className="space-y-1.5 pt-2 border-t border-[#262D40]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#94A3B8]">{t.durationLabel}</span>
                    <span className="font-mono tabular-nums text-[#F59E0B]">
                      {activeScene.durationSec.toFixed(1)} {t.secShort}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={25}
                    step={0.5}
                    value={activeScene.durationSec}
                    onChange={(e) =>
                      updateActiveScene({ durationSec: Number(e.target.value) })
                    }
                    className="w-full accent-[#F59E0B] cursor-pointer"
                  />
                </div>
              </>
            )}

            {inspectorTab === "look" && (
              <>
                {/* Live Format Switcher */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#94A3B8]">
                    أبعاد التصدير (يوتيوب / ريلز / مربع)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {PLATFORM_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          stopPlayback();
                          onChangeProject({
                            ...project,
                            platform: p.id as PlatformFormat,
                            showSafeZones: p.id === "reels_9_16",
                          });
                        }}
                        className={`py-2 px-2 rounded-lg border text-xs font-mono tabular-nums cursor-pointer ${
                          project.platform === p.id
                            ? "bg-[#1A1F2E] border-[#F59E0B] text-[#F59E0B]"
                            : "bg-[#0B0D12] border-[#262D40] text-[#CBD5E1]"
                        }`}
                      >
                        {p.aspectLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Caption Style */}
                <div className="space-y-2 pt-3 border-t border-[#262D40]">
                  <label className="block text-xs font-medium text-[#94A3B8]">
                    نمط الترجمة الحركية (Captions)
                  </label>
                  <select
                    value={project.captionStyle}
                    onChange={(e) =>
                      onChangeProject({
                        ...project,
                        captionStyle: e.target.value as VideoProject["captionStyle"],
                      })
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  >
                    {CAPTION_STYLE_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Accent Color & Scale */}
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#94A3B8]">لون التمييز</span>
                  <div className="flex items-center gap-2">
                    {CAPTION_ACCENT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          onChangeProject({ ...project, captionAccentColor: hex })
                        }
                        aria-label={`اختيار اللون ${hex}`}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                          project.captionAccentColor === hex
                            ? "border-white scale-110"
                            : "border-transparent"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Color Grade */}
                <div className="space-y-2 pt-3 border-t border-[#262D40]">
                  <label className="block text-xs font-medium text-[#94A3B8]">
                    تدرج الألوان السينمائي (Color Grading)
                  </label>
                  <select
                    value={project.colorGrade}
                    onChange={(e) =>
                      onChangeProject({
                        ...project,
                        colorGrade: e.target.value as VideoProject["colorGrade"],
                      })
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  >
                    {COLOR_GRADE_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Toggles: Waveform & Safe Zones */}
                <div className="space-y-2.5 pt-3 border-t border-[#262D40]">
                  <label className="flex items-center justify-between text-xs text-[#E2E8F0] cursor-pointer">
                    <span>إظهار موجات الصوت التفاعلية</span>
                    <input
                      type="checkbox"
                      checked={project.showWaveformVisualizer}
                      onChange={(e) =>
                        onChangeProject({
                          ...project,
                          showWaveformVisualizer: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-[#F59E0B]"
                    />
                  </label>

                  {project.platform === "reels_9_16" && (
                    <label className="flex items-center justify-between text-xs text-[#E2E8F0] cursor-pointer">
                      <span>دليل المنطقة الآمنة لـ TikTok / Reels (معاينة فقط)</span>
                      <input
                        type="checkbox"
                        checked={project.showSafeZones}
                        onChange={(e) =>
                          onChangeProject({
                            ...project,
                            showSafeZones: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#F59E0B]"
                      />
                    </label>
                  )}
                </div>

                {/* Music & Volume Mixer */}
                <div className="space-y-3 pt-3 border-t border-[#262D40]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                    <Volume2 className="w-4 h-4 text-[#F59E0B]" />
                    <span>مازج الصوت والموسيقى الخلفية</span>
                  </div>

                  <select
                    value={project.musicMood}
                    onChange={(e) =>
                      onChangeProject({
                        ...project,
                        musicMood: e.target.value as VideoProject["musicMood"],
                      })
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  >
                    {MUSIC_MOOD_OPTIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#94A3B8]">
                      <span>مستوى صوت الراوي / الصوت الأصلي</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(project.narrationVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.2}
                      step={0.05}
                      value={project.narrationVolume}
                      onChange={(e) =>
                        onChangeProject({
                          ...project,
                          narrationVolume: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#F59E0B]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#94A3B8]">
                      <span>مستوى الموسيقى الخلفية</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(project.musicVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={project.musicVolume}
                      onChange={(e) =>
                        onChangeProject({
                          ...project,
                          musicVolume: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#F59E0B]"
                    />
                  </div>
                </div>
              </>
            )}

            {inspectorTab === "publish" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[#94A3B8]">
                      عنوان يوتيوب / ريلز المقترح
                    </label>
                    <button
                      type="button"
                      onClick={() => handleCopy("ytTitle", project.youtubeTitle)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#F59E0B] cursor-pointer"
                    >
                      {copiedKey === "ytTitle" ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === "ytTitle" ? "نُسخ" : "نسخ"}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    dir="auto"
                    value={project.youtubeTitle}
                    onChange={(e) =>
                      onChangeProject({ ...project, youtubeTitle: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs text-[#F8FAFC]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[#94A3B8]">
                      الوصف التسويقي
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          "ytDesc",
                          `${project.youtubeDescription}\n\n${project.hashtags.join(" ")}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-[#F59E0B] cursor-pointer"
                    >
                      {copiedKey === "ytDesc" ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === "ytDesc" ? "نُسخ" : "نسخ الكل"}</span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    dir="auto"
                    value={project.youtubeDescription}
                    onChange={(e) =>
                      onChangeProject({
                        ...project,
                        youtubeDescription: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] p-3 text-xs leading-relaxed text-[#F8FAFC]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#94A3B8]">
                    الوسوم (Hashtags)
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={project.hashtags.join(" ")}
                    onChange={(e) =>
                      onChangeProject({
                        ...project,
                        hashtags: e.target.value
                          .split(/\s+/)
                          .map((h) => h.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2 text-xs font-mono text-[#F59E0B]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Multi-Track Storyboard Timeline */}
      <section className="bg-[#131722] border border-[#262D40] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#F8FAFC]">
            {t.timelineTitle} ({project.scenes.length})
          </span>
          <span className="font-mono tabular-nums text-[#94A3B8]">
            {t.totalLabel}: {totalDuration.toFixed(1)} {t.secShort}
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {project.scenes.map((scene, idx) => {
            const isSelected = idx === selectedSceneIndex;
            const widthPct = Math.max(
              140,
              Math.round((scene.durationSec / Math.max(1, totalDuration)) * 900)
            );

            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => jumpToScene(idx)}
                style={{ minWidth: `${widthPct}px` }}
                className={`text-start rounded-lg border p-3 transition-colors flex flex-col justify-between gap-2 cursor-pointer shrink-0 ${
                  isSelected
                    ? "bg-[#1A1F2E] border-[#F59E0B]"
                    : "bg-[#0B0D12] border-[#262D40] hover:border-[#3B4664]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono tabular-nums text-[#F59E0B] font-semibold">
                    #{idx + 1} · {scene.durationSec.toFixed(1)}s
                  </span>
                  <span className="text-[#94A3B8] truncate">
                    {scene.mediaDataUrl
                      ? t.customMedia
                      : scene.visualSubject || scene.atmosphere}
                  </span>
                </div>

                <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                  {scene.overlayHeadline || scene.title}
                </p>

                <div
                  className="h-1.5 w-full rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${scene.palette.accent}, ${scene.palette.glow})`,
                  }}
                />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
