import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  BookOpen,
  Film,
  Mic,
  Sparkles,
  Square,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import { UI_COPY, type UiLang } from "../data/i18n";
import {
  LANGUAGE_OPTIONS,
  TONE_OPTIONS,
  VOICE_OPTIONS,
  type VoiceOption,
} from "../data/ttsOptions";
import {
  PLATFORM_PRESETS,
  STORY_STARTER_TEMPLATES,
  VISUAL_STYLE_PRESETS,
} from "../data/studioPresets";
import type { AccountProfile } from "../types/studio";
import type {
  PlatformFormat,
  VideoProject,
  VideoScene,
} from "../types/video";

interface CreationStudioViewProps {
  uiLang: UiLang;
  token: string | null;
  account: AccountProfile | null;
  allowGuestCreation: boolean;
  onRequireAuth: (mode?: "login" | "register") => void;
  onOpenPlans: () => void;
  onAccountUpdated: (account: AccountProfile) => void;
  onProjectCreated: (project: VideoProject) => void;
}

function fileToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function detectAudioDuration(blob: Blob): Promise<number> {
  const url = URL.createObjectURL(blob);
  try {
    const audio = document.createElement("audio");
    audio.src = url;
    const dur = await new Promise<number>((resolve) => {
      audio.onloadedmetadata = () => {
        resolve(Number.isFinite(audio.duration) ? audio.duration : 15);
      };
      audio.onerror = () => resolve(15);
    });
    return Math.max(2, Number(dur.toFixed(2)));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function CreationStudioView({
  uiLang,
  token,
  account,
  allowGuestCreation,
  onRequireAuth,
  onOpenPlans,
  onAccountUpdated,
  onProjectCreated,
}: CreationStudioViewProps) {
  const copy = UI_COPY[uiLang] || UI_COPY.ar;

  const [sourceMode, setSourceMode] = useState<"story" | "audio">("story");
  const [platform, setPlatform] = useState<PlatformFormat>("reels_9_16");
  const [stylePreset, setStylePreset] = useState<string>("viral_reels");
  const [sceneCount, setSceneCount] = useState<number>(5);

  // Story mode state
  const [storyIdea, setStoryIdea] = useState<string>("");
  const [storyLengthMode, setStoryLengthMode] = useState<"epic" | "short">("epic");
  const [isWritingStory, setIsWritingStory] = useState<boolean>(false);
  const [storyWriteError, setStoryWriteError] = useState<string | null>(null);
  const [storyText, setStoryText] = useState<string>(
    STORY_STARTER_TEMPLATES[1].story
  );
  const [languageId, setLanguageId] = useState<string>("ar");
  const [dialectId, setDialectId] = useState<string>("ar-msa");
  const [voiceName, setVoiceName] = useState<VoiceOption["id"]>("Charon");
  const [toneId, setToneId] = useState<string>("documentary");
  const [ttsModel, setTtsModel] = useState<
    "gemini-3.8-flash-lite-tts" | "gemini-3.8-flash-tts"
  >("gemini-3.8-flash-lite-tts");

  // Audio mode state
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioFileName, setAudioFileName] = useState<string>("");
  const [audioDurationSec, setAudioDurationSec] = useState<number>(0);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);

  // Microphone recording state
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSec, setRecordingSec] = useState<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Generation progress
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progressLabel, setProgressLabel] = useState<string>("");
  const [progressPct, setProgressPct] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [needsUpgrade, setNeedsUpgrade] = useState<boolean>(false);
  const [draftWithoutVoice, setDraftWithoutVoice] =
    useState<VideoProject | null>(null);

  useEffect(() => {
    return () => {
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    };
  }, [audioPreviewUrl]);

  const currentLang = useMemo(
    () =>
      LANGUAGE_OPTIONS.find((l) => l.id === languageId) || LANGUAGE_OPTIONS[0],
    [languageId]
  );

  const currentDialect = useMemo(
    () =>
      currentLang.dialects.find((d) => d.id === dialectId) ||
      currentLang.dialects[0],
    [currentLang, dialectId]
  );

  const currentTone = useMemo(
    () => TONE_OPTIONS.find((t) => t.id === toneId) || TONE_OPTIONS[0],
    [toneId]
  );

  const currentStyleMeta = useMemo(
    () =>
      VISUAL_STYLE_PRESETS.find((s) => s.id === stylePreset) ||
      VISUAL_STYLE_PRESETS[0],
    [stylePreset]
  );

  const handleSelectAudioFile = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      setError("يرجى اختيار ملف صوتي صالح (MP3, WAV, M4A, OGG, WEBM).");
      return;
    }
    if (file.size > 16 * 1024 * 1024) {
      setError("الحد الأقصى لحجم الملف الصوتي هو 16 ميجابايت.");
      return;
    }
    setError(null);
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    const url = URL.createObjectURL(file);
    const dur = await detectAudioDuration(file);
    setAudioBlob(file);
    setAudioFileName(file.name);
    setAudioDurationSec(dur);
    setAudioPreviewUrl(url);
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = recorder.mimeType || "audio/webm";
        const blob = new Blob(recordChunksRef.current, { type: mime });
        if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
        const url = URL.createObjectURL(blob);
        const dur = await detectAudioDuration(blob);
        setAudioBlob(blob);
        setAudioFileName("live_studio_recording.webm");
        setAudioDurationSec(dur);
        setAudioPreviewUrl(url);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setIsRecording(true);
      setRecordingSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setError("Microphone permission denied or unavailable.");
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const buildHeaders = () => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };

  const handleWriteStoryWithAI = async () => {
    setError(null);
    setStoryWriteError(null);
    if (!token && !allowGuestCreation) {
      onRequireAuth("login");
      return;
    }
    const effectiveIdea = storyIdea.trim() || storyText.trim().slice(0, 260);
    if (effectiveIdea.length < 4) {
      setStoryWriteError(
        uiLang === "ar"
          ? "اكتب فكرة مختصرة أو موضوعاً للقصة ليقوم الذكاء الاصطناعي بتأليفها."
          : "Enter a short story idea or topic first."
      );
      return;
    }
    setIsWritingStory(true);
    try {
      const res = await fetch("/api/video/write-story", {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({
          idea: effectiveIdea,
          languageLabel: currentLang.label,
          dialectLabel: currentDialect.label,
          platform,
          lengthMode: storyLengthMode,
          sceneCount:
            storyLengthMode === "epic" ? Math.max(12, sceneCount) : sceneCount,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onRequireAuth("login");
        throw new Error(data.error || copy.loginToGenerate);
      }
      if (!res.ok || !data.storyText) {
        throw new Error(data.error || "تعذّر تأليف القصة بالذكاء الاصطناعي.");
      }
      setStoryText(data.storyText);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء تأليف القصة بالذكاء الاصطناعي.";
      setStoryWriteError(msg);
      setError(msg);
    } finally {
      setIsWritingStory(false);
    }
  };

  const attachAiSceneArtworks = async (
    scenes: VideoScene[],
    targetPlatform: PlatformFormat,
    targetStyle: string
  ) => {
    try {
      const artRes = await fetch("/api/video/generate-scenes-art", {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({
          scenes: scenes.map((s) => ({
            title: s.title,
            narration: s.narration,
            visualCue: s.visualCue,
            visualSubject: s.visualSubject,
            atmosphere: s.atmosphere,
            palette: s.palette,
          })),
          platform: targetPlatform,
          stylePreset: targetStyle,
        }),
      });
      if (!artRes.ok) return;
      const artData = await artRes.json().catch(() => ({}));
      if (Array.isArray(artData.images)) {
        scenes.forEach((sc, idx) => {
          const url = artData.images[idx];
          if (typeof url === "string" && url.startsWith("data:image/")) {
            sc.mediaDataUrl = url;
            sc.mediaKind = "image";
            sc.mediaName = `AI Scene ${idx + 1}`;
          }
        });
      }
    } catch {
      // Non-fatal: procedural canvas visuals remain active
    }
  };

  const handleCreateVideo = async () => {
    setError(null);
    setNeedsUpgrade(false);
    setDraftWithoutVoice(null);

    if (!token && !allowGuestCreation) {
      onRequireAuth("login");
      return;
    }

    if (sourceMode === "story") {
      if (storyText.trim().length < 20) {
        setError("يرجى كتابة قصة أو نص لا يقل عن 20 حرفاً لصناعة فيديو متكامل.");
        return;
      }
    } else {
      if (!audioBlob) {
        setError("يرجى رفع ملف صوتي أو تسجيل صوتك عبر الميكروفون أولاً.");
        return;
      }
    }

    setIsGenerating(true);
    setProgressPct(8);

    try {
      if (sourceMode === "story") {
        setProgressLabel(copy.generatingBtn);
        const boardRes = await fetch("/api/video/story-to-storyboard", {
          method: "POST",
          headers: buildHeaders(),
          body: JSON.stringify({
            storyText: storyText.trim(),
            platform,
            stylePreset,
            languageLabel: currentLang.label,
            dialectLabel: currentDialect.label,
            dialectInstruction: currentDialect.instruction,
            sceneCount,
          }),
        });
        const boardData = await boardRes.json().catch(() => ({}));
        if (boardRes.status === 401) {
          onRequireAuth("login");
          throw new Error(boardData.error || copy.loginToGenerate);
        }
        if (boardData.code === "QUOTA_LIMIT_REACHED" || boardData.code === "CHAR_LIMIT_REACHED") {
          setNeedsUpgrade(true);
        }
        if (!boardRes.ok || !boardData.storyboard) {
          throw new Error(boardData.error || "تعذّر إنشاء السيناريو والمشاهد.");
        }

        if (boardData.account) {
          onAccountUpdated(boardData.account);
        }

        const sb = boardData.storyboard;
        const scenes: VideoScene[] = sb.scenes;

        setProgressPct(40);
        setProgressLabel(
          uiLang === "ar"
            ? "جاري رسم وتوليد صور المشاهد بالذكاء الاصطناعي..."
            : "Generating AI illustrations for every story scene..."
        );
        await attachAiSceneArtworks(scenes, platform, stylePreset);

        const baseProject: VideoProject = {
          id: `proj-${Date.now()}`,
          sourceMode: "story",
          platform,
          stylePreset,
          projectTitle: sb.projectTitle,
          hookLine: sb.hookLine,
          youtubeTitle: sb.youtubeTitle,
          youtubeDescription: sb.youtubeDescription,
          hashtags: sb.hashtags || [],
          musicMood: sb.musicMood || currentStyleMeta.defaultMusic,
          captionStyle: currentStyleMeta.defaultCaptionStyle,
          colorGrade: currentStyleMeta.defaultGrade,
          captionAccentColor: "#F59E0B",
          captionFontScale: 1,
          showWaveformVisualizer: false,
          showSafeZones: platform === "reels_9_16",
          narrationVolume: 1,
          musicVolume: 0.45,
          languageId,
          dialectId,
          voiceName,
          toneId,
          ttsModel,
          sourceStoryText: storyText.trim(),
          scenes,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        setProgressPct(70);
        setProgressLabel(copy.generatingBtn);

        const ttsRes = await fetch("/api/video/tts-story", {
          method: "POST",
          headers: buildHeaders(),
          body: JSON.stringify({
            narrations: scenes.map((s) => s.narration),
            voiceName,
            model: ttsModel,
            dialectInstruction: currentDialect.instruction,
            toneInstruction: currentTone.instruction,
          }),
        });
        const ttsData = await ttsRes.json().catch(() => ({}));
        if (!ttsRes.ok || !Array.isArray(ttsData.clips)) {
          setDraftWithoutVoice(baseProject);
          throw new Error(
            ttsData.error || "تعذّر توليد التعليق الصوتي للقصة."
          );
        }

        scenes.forEach((sc, idx) => {
          const clip = ttsData.clips[idx];
          if (clip?.audioBase64) {
            sc.audioBase64 = clip.audioBase64;
            sc.audioMimeType = clip.mimeType || "audio/wav";
            sc.durationSec = Math.max(
              2,
              Number((clip.durationSeconds + 0.25).toFixed(2))
            );
          }
        });

        setProgressPct(100);
        onProjectCreated({ ...baseProject, scenes });
      } else if (audioBlob) {
        setProgressLabel(copy.generatingBtn);
        setProgressPct(22);

        const audioBase64 = await fileToBase64(audioBlob);
        const res = await fetch("/api/video/audio-to-storyboard", {
          method: "POST",
          headers: buildHeaders(),
          body: JSON.stringify({
            audioBase64,
            mimeType: audioBlob.type || "audio/webm",
            durationSeconds: audioDurationSec,
            platform,
            stylePreset,
            sceneCount,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          onRequireAuth("login");
          throw new Error(data.error || copy.loginToGenerate);
        }
        if (data.code === "QUOTA_LIMIT_REACHED" || data.code === "CHAR_LIMIT_REACHED") {
          setNeedsUpgrade(true);
        }
        if (!res.ok || !data.storyboard) {
          throw new Error(data.error || "تعذّر تحويل الصوت إلى فيديو.");
        }

        if (data.account) {
          onAccountUpdated(data.account);
        }

        const sb = data.storyboard;
        const audioScenes: VideoScene[] = sb.scenes;

        setProgressPct(65);
        setProgressLabel(
          uiLang === "ar"
            ? "جاري رسم وتوليد صور المشاهد المتزامنة بالذكاء الاصطناعي..."
            : "Generating AI illustrations synced to your voice..."
        );
        await attachAiSceneArtworks(audioScenes, platform, stylePreset);

        setProgressPct(95);

        const project: VideoProject = {
          id: `proj-${Date.now()}`,
          sourceMode: "audio",
          platform,
          stylePreset,
          projectTitle: sb.projectTitle,
          hookLine: sb.hookLine,
          youtubeTitle: sb.youtubeTitle,
          youtubeDescription: sb.youtubeDescription,
          hashtags: sb.hashtags || [],
          musicMood: sb.musicMood || currentStyleMeta.defaultMusic,
          captionStyle: currentStyleMeta.defaultCaptionStyle,
          colorGrade: currentStyleMeta.defaultGrade,
          captionAccentColor: "#F59E0B",
          captionFontScale: 1,
          showWaveformVisualizer: true,
          showSafeZones: platform === "reels_9_16",
          narrationVolume: 1,
          musicVolume: 0.35,
          languageId,
          dialectId,
          voiceName,
          toneId,
          ttsModel,
          sourceStoryText: data.transcript || "",
          masterAudioBase64: audioBase64,
          masterAudioMimeType: audioBlob.type || "audio/webm",
          masterAudioDurationSec: audioDurationSec,
          scenes: audioScenes,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        setProgressPct(100);
        onProjectCreated(project);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء بناء الفيديو."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      {/* Studio Heading */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#262D40] pb-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-3xl md:text-4xl font-bold text-[#F8FAFC] text-balance">
            {copy.heroTitle}
          </h1>
          <p className="text-sm md:text-base text-[#94A3B8] leading-relaxed">
            {copy.heroSubtitle}
          </p>
        </div>

        {/* Mode Switcher */}
        <div
          className="inline-grid grid-cols-2 p-1 bg-[#131722] border border-[#262D40] rounded-lg shrink-0"
          role="tablist"
          aria-label="Video Source"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === "story"}
            onClick={() => {
              setSourceMode("story");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sourceMode === "story"
                ? "bg-[#F59E0B] text-[#0B0D12]"
                : "text-[#94A3B8] hover:text-[#F1F5F9]"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>{copy.tabStory}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === "audio"}
            onClick={() => {
              setSourceMode("audio");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sourceMode === "audio"
                ? "bg-[#F59E0B] text-[#0B0D12]"
                : "text-[#94A3B8] hover:text-[#F1F5F9]"
            }`}
          >
            <AudioLines className="w-4 h-4" />
            <span>{copy.tabAudio}</span>
          </button>
        </div>
      </section>

      {/* Account / Guest Context Strip */}
      {!account && (
        <div className="p-4 rounded-xl bg-[#131722] border border-[#262D40] flex flex-wrap items-center justify-between gap-4 text-xs">
          <span className="text-[#CBD5E1]">{copy.guestBanner}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRequireAuth("login")}
              className="px-3.5 py-1.5 rounded-lg border border-[#262D40] text-[#F8FAFC] hover:border-[#F59E0B] font-semibold cursor-pointer"
            >
              {copy.loginBtn}
            </button>
            <button
              type="button"
              onClick={() => onRequireAuth("register")}
              className="px-3.5 py-1.5 rounded-lg bg-[#F59E0B] text-[#0B0D12] font-bold hover:bg-[#D97706] cursor-pointer"
            >
              {copy.registerBtn}
            </button>
          </div>
        </div>
      )}

      {/* Main 12-Col Studio Form */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Input Column (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {sourceMode === "story" ? (
            <div className="bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="story-textarea"
                  className="text-sm font-semibold text-[#F8FAFC]"
                >
                  {copy.storyLabel}
                </label>
                <span className="text-xs font-mono tabular-nums text-[#94A3B8]">
                  {storyText.trim() ? storyText.trim().split(/\s+/).length : 0}{" "}
                  {copy.wordsCount}
                </span>
              </div>

              {/* AI Story Idea -> Full Story Generator */}
              <div className="rounded-lg border border-[#262D40] bg-[#0B0D12] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="ai-story-idea"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#F59E0B]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {uiLang === "ar"
                        ? "تأليف القصة بالذكاء الاصطناعي من فكرة مختصرة"
                        : uiLang === "fr"
                          ? "Rédiger l'histoire complète avec l'IA"
                          : uiLang === "es"
                            ? "Escribir la historia completa con IA"
                            : uiLang === "tr"
                              ? "YZ ile Hikayeyi Sıfırdan Yaz"
                              : "Generate Full Story with AI from a Short Idea"}
                    </span>
                  </label>
                  <div className="inline-grid grid-cols-2 p-0.5 bg-[#131722] border border-[#262D40] rounded-md text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setStoryLengthMode("epic");
                        if (sceneCount < 12) setSceneCount(14);
                      }}
                      className={`px-2.5 py-1 rounded-xs font-semibold transition-colors cursor-pointer ${
                        storyLengthMode === "epic"
                          ? "bg-[#F59E0B] text-[#0B0D12]"
                          : "text-[#94A3B8] hover:text-[#F1F5F9]"
                      }`}
                    >
                      {uiLang === "ar" ? "ملحمية (+2000 كلمة)" : "Epic (2,000+ words)"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStoryLengthMode("short")}
                      className={`px-2.5 py-1 rounded-xs font-semibold transition-colors cursor-pointer ${
                        storyLengthMode === "short"
                          ? "bg-[#F59E0B] text-[#0B0D12]"
                          : "text-[#94A3B8] hover:text-[#F1F5F9]"
                      }`}
                    >
                      {uiLang === "ar" ? "قصيرة (ريلز)" : "Short Reels"}
                    </button>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="ai-story-idea"
                    type="text"
                    dir="auto"
                    value={storyIdea}
                    onChange={(e) => {
                      setStoryIdea(e.target.value);
                      if (storyWriteError) setStoryWriteError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !isWritingStory) {
                        e.preventDefault();
                        handleWriteStoryWithAI();
                      }
                    }}
                    placeholder={
                      uiLang === "ar"
                        ? "مثال: قصة رحلة رائد فضاء يكتشف مدينة قديمة تحت رمال المريخ..."
                        : "e.g. A lone explorer discovers an ancient city beneath the desert sands..."
                    }
                    className="flex-1 rounded-lg border border-[#262D40] bg-[#131722] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F59E0B]"
                  />
                  <button
                    type="button"
                    onClick={handleWriteStoryWithAI}
                    disabled={isWritingStory}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[36px] rounded-lg bg-[#1A1F2E] border border-[#F59E0B]/50 text-xs font-bold text-[#F59E0B] hover:bg-[#F59E0B] hover:text-[#0B0D12] transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Wand2 className={`w-3.5 h-3.5 ${isWritingStory ? "animate-spin" : ""}`} />
                    <span>
                      {isWritingStory
                        ? storyLengthMode === "epic"
                          ? uiLang === "ar"
                            ? "جاري كتابة +2000 كلمة..."
                            : "Writing..."
                          : uiLang === "ar"
                            ? "جاري كتابة القصة..."
                            : "Writing..."
                        : uiLang === "ar"
                          ? "توليد القصة بالذكاء"
                          : "Write Story"}
                    </span>
                  </button>
                </div>
                {storyWriteError && (
                  <p
                    role="alert"
                    className="text-xs text-[#FCA5A5] bg-[#DC2626]/10 border border-[#DC2626]/30 rounded-lg px-3 py-2"
                  >
                    {storyWriteError}
                  </p>
                )}
              </div>

              {/* Starter Story Templates */}
              <div className="space-y-2">
                <span className="block text-xs text-[#94A3B8]">
                  {copy.templatesLabel}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {STORY_STARTER_TEMPLATES.map((tpl) => {
                    const active = storyText.trim() === tpl.story.trim();
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setStoryText(tpl.story);
                          setPlatform(tpl.platform);
                          setStylePreset(tpl.stylePreset);
                        }}
                        className={`text-start p-3 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#1A1F2E] border-[#F59E0B]"
                            : "bg-[#0B0D12]/60 border-[#262D40] hover:border-[#3B4664]"
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                          {tpl.title}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] mt-1">
                          {tpl.category}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <textarea
                id="story-textarea"
                dir="auto"
                rows={8}
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                placeholder={copy.storyPlaceholder}
                className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] p-4 text-sm md:text-base leading-relaxed text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#F59E0B] resize-y"
              />

              {/* Voiceover Settings */}
              <div className="pt-4 border-t border-[#262D40] grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label
                    htmlFor="lang-select"
                    className="block text-xs font-medium text-[#94A3B8]"
                  >
                    {copy.langAndDialect}
                  </label>
                  <select
                    id="lang-select"
                    value={languageId}
                    onChange={(e) => {
                      const nextLang =
                        LANGUAGE_OPTIONS.find((l) => l.id === e.target.value) ||
                        LANGUAGE_OPTIONS[0];
                      setLanguageId(nextLang.id);
                      setDialectId(nextLang.dialects[0].id);
                    }}
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2.5 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
                  >
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="dialect-select"
                    className="block text-xs font-medium text-[#94A3B8]"
                  >
                    {copy.dialectLabel}
                  </label>
                  <select
                    id="dialect-select"
                    value={currentDialect.id}
                    onChange={(e) => setDialectId(e.target.value)}
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2.5 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
                  >
                    {currentLang.dialects.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="voice-select"
                    className="block text-xs font-medium text-[#94A3B8]"
                  >
                    {copy.voiceLabel}
                  </label>
                  <select
                    id="voice-select"
                    value={voiceName}
                    onChange={(e) =>
                      setVoiceName(e.target.value as VoiceOption["id"])
                    }
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2.5 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.description}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="tone-select"
                    className="block text-xs font-medium text-[#94A3B8]"
                  >
                    {copy.toneLabel}
                  </label>
                  <select
                    id="tone-select"
                    value={toneId}
                    onChange={(e) => setToneId(e.target.value)}
                    className="w-full rounded-lg border border-[#262D40] bg-[#0B0D12] px-3 py-2.5 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
                  >
                    {TONE_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-[#94A3B8]">
                  {copy.ttsQualityLabel}
                </span>
                <div className="inline-grid grid-cols-2 p-1 bg-[#0B0D12] border border-[#262D40] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTtsModel("gemini-3.8-flash-lite-tts")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      ttsModel === "gemini-3.8-flash-lite-tts"
                        ? "bg-[#1A1F2E] text-[#F8FAFC]"
                        : "text-[#94A3B8]"
                    }`}
                  >
                    {copy.ttsFast}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTtsModel("gemini-3.8-flash-tts")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      ttsModel === "gemini-3.8-flash-tts"
                        ? "bg-[#1A1F2E] text-[#F8FAFC]"
                        : "text-[#94A3B8]"
                    }`}
                  >
                    {copy.ttsDeep}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-6">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  {copy.audioSectionTitle}
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  {copy.audioSectionSub}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col items-center justify-center gap-3 p-6 rounded-xl border border-dashed border-[#3B4664] bg-[#0B0D12]/70 hover:border-[#F59E0B] transition-colors cursor-pointer text-center min-h-[170px]">
                  <Upload className="w-7 h-7 text-[#F59E0B]" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#F8FAFC]">
                      {copy.uploadAudioTitle}
                    </p>
                    <p className="text-xs text-[#94A3B8]">
                      {copy.uploadAudioSub}
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="audio/*"
                    className="sr-only"
                    onChange={(e) =>
                      handleSelectAudioFile(e.target.files?.[0] || null)
                    }
                  />
                </label>

                <div className="flex flex-col items-center justify-center gap-3 p-6 rounded-xl border border-[#262D40] bg-[#0B0D12]/70 text-center min-h-[170px]">
                  {!isRecording ? (
                    <>
                      <button
                        type="button"
                        onClick={startRecording}
                        className="w-12 h-12 rounded-full bg-[#F59E0B] text-[#0B0D12] flex items-center justify-center hover:bg-[#D97706] transition-colors cursor-pointer"
                        aria-label={copy.recordTitle}
                      >
                        <Mic className="w-5 h-5" />
                      </button>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#F8FAFC]">
                          {copy.recordTitle}
                        </p>
                        <p className="text-xs text-[#94A3B8]">
                          {copy.recordSub}
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="w-12 h-12 rounded-full bg-[#DC2626] text-white flex items-center justify-center hover:bg-[#B91C1C] transition-colors cursor-pointer"
                        aria-label={copy.stopRecord}
                      >
                        <Square className="w-5 h-5" />
                      </button>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#FCA5A5] font-mono tabular-nums">
                          REC · 00:{String(recordingSec).padStart(2, "0")}
                        </p>
                        <p className="text-xs text-[#94A3B8]">
                          {copy.stopRecord}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {audioPreviewUrl && (
                <div className="p-4 rounded-lg border border-[#262D40] bg-[#0B0D12] space-y-3">
                  <div className="flex items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Volume2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
                      <span className="font-semibold text-[#F8FAFC] truncate">
                        {audioFileName}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-[#94A3B8] shrink-0">
                      المدة: {audioDurationSec.toFixed(1)} ثانية
                    </span>
                  </div>
                  <audio
                    controls
                    src={audioPreviewUrl}
                    className="w-full h-10"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Format, Visual Style & Render Action Column (5 cols) */}
        <div className="lg:col-span-5 bg-[#131722] border border-[#262D40] rounded-xl p-6 space-y-6">
          {/* Platform Aspect Ratio Selector */}
          <div className="space-y-3">
            <span className="block text-sm font-semibold text-[#F8FAFC]">
              {copy.platformTitle}
            </span>
            <div className="space-y-2">
              {PLATFORM_PRESETS.map((preset) => {
                const active = preset.id === platform;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPlatform(preset.id)}
                    className={`w-full text-start p-3.5 rounded-lg border transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                      active
                        ? "bg-[#1A1F2E] border-[#F59E0B]"
                        : "bg-[#0B0D12]/60 border-[#262D40] hover:border-[#3B4664]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F8FAFC]">
                        {preset.label}
                      </p>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        {preset.useCase}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-mono tabular-nums text-[#F59E0B]">
                        {preset.aspectLabel}
                      </span>
                      <div
                        className={`border border-[#64748B] rounded-xs ${
                          preset.id === "reels_9_16"
                            ? "w-4 h-7"
                            : preset.id === "youtube_16_9"
                              ? "w-8 h-5"
                              : "w-5 h-5"
                        } ${active ? "border-[#F59E0B] bg-[#F59E0B]/15" : ""}`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visual Style Preset */}
          <div className="space-y-3 pt-4 border-t border-[#262D40]">
            <span className="block text-sm font-semibold text-[#F8FAFC]">
              {copy.visualStyleTitle}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {VISUAL_STYLE_PRESETS.map((st) => {
                const active = st.id === stylePreset;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStylePreset(st.id)}
                    className={`text-start p-3 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#1A1F2E] border-[#F59E0B]"
                        : "bg-[#0B0D12]/60 border-[#262D40] hover:border-[#3B4664]"
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#F8FAFC]">
                      {st.label}
                    </p>
                    <p className="text-[11px] text-[#94A3B8] mt-1 leading-snug">
                      {st.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scene Count (up to 20 scenes for epic 2000+ word stories) */}
          <div className="pt-4 border-t border-[#262D40] space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-[#94A3B8]">
                {copy.sceneCountLabel}
              </span>
              <span className="text-xs font-mono tabular-nums text-[#F59E0B] font-bold">
                {sceneCount}
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={20}
              step={1}
              value={sceneCount}
              onChange={(e) => setSceneCount(Number(e.target.value))}
              className="w-full accent-[#F59E0B] cursor-pointer"
              aria-label={copy.sceneCountLabel}
            />
            <div className="grid grid-cols-5 p-1 bg-[#0B0D12] border border-[#262D40] rounded-lg">
              {[4, 8, 12, 16, 20].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setSceneCount(count)}
                  className={`py-1.5 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                    sceneCount === count
                      ? "bg-[#1A1F2E] text-[#F59E0B] font-semibold"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 text-xs text-[#FCA5A5] leading-relaxed space-y-3"
            >
              <p>{error}</p>
              {needsUpgrade && (
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="w-full px-3 py-2 rounded-lg bg-[#F59E0B] text-[#0B0D12] font-bold hover:bg-[#D97706] transition-colors cursor-pointer"
                >
                  {copy.navPlans}
                </button>
              )}
              {draftWithoutVoice && (
                <button
                  type="button"
                  onClick={() => onProjectCreated(draftWithoutVoice)}
                  className="w-full px-3 py-2 rounded-lg bg-[#1A1F2E] border border-[#F59E0B]/60 text-[#FDE68A] font-semibold hover:bg-[#262D40] transition-colors cursor-pointer"
                >
                  {copy.continueWithoutVoice}
                </button>
              )}
            </div>
          )}

          {isGenerating && (
            <div className="space-y-2 p-3.5 rounded-lg border border-[#262D40] bg-[#0B0D12]">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#F8FAFC] font-medium truncate">
                  {progressLabel}
                </span>
                <span className="font-mono tabular-nums text-[#F59E0B] shrink-0">
                  {progressPct}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#1A1F2E] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#F59E0B] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={isGenerating || isRecording}
            onClick={handleCreateVideo}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 min-h-[46px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-sm font-bold hover:bg-[#D97706] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Film className="w-4 h-4 animate-spin" />
                <span>{copy.generatingBtn}</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                <span>{copy.generateBtn}</span>
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
