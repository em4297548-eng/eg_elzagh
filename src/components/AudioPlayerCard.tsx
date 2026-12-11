import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  AlertCircle,
  Loader2,
} from "lucide-react";

export interface GeneratedTake {
  id: string;
  title: string;
  spokenText: string;
  wasTranslated: boolean;
  textDir: "rtl" | "ltr";
  languageLabel: string;
  dialectLabel: string;
  toneLabel: string;
  audioUrl: string;
  durationSeconds: number;
  byteLength: number;
  voiceName: string;
  model: string;
  createdAt: string;
}

interface AudioPlayerCardProps {
  take: GeneratedTake | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.25] as const;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AudioPlayerCard: React.FC<AudioPlayerCardProps> = ({
  take,
  isLoading,
  error,
  onRetry,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);

  const waveformBars = useMemo(() => {
    const bars: number[] = [];
    const seedSource = take?.id || "voice-studio-wave";
    let seed = 0;
    for (let i = 0; i < seedSource.length; i++) {
      seed = (seed * 31 + seedSource.charCodeAt(i)) % 997;
    }
    for (let i = 0; i < 64; i++) {
      const wave =
        Math.sin(i * 0.28 + seed * 0.1) * 0.35 +
        Math.cos(i * 0.65) * 0.2 +
        0.45;
      bars.push(Math.max(0.18, Math.min(1, wave)));
    }
    return bars;
  }, [take?.id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(take?.durationSeconds || 0);
    audio.playbackRate = playbackRate;
    audio.muted = isMuted;
  }, [take?.audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
  }, [isMuted]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const skipBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    const maxDur = duration || audio.duration || 0;
    const next = Math.max(0, Math.min(maxDur, audio.currentTime + delta));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleBarSeek = (index: number) => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    const maxDur = duration || audio.duration || 0;
    if (!maxDur) return;
    const ratio = (index + 0.5) / waveformBars.length;
    const nextTime = ratio * maxDur;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleDownload = () => {
    if (!take) return;
    const link = document.createElement("a");
    link.href = take.audioUrl;
    link.download = `voice-${take.voiceName.toLowerCase()}-${take.id}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const effectiveDuration = duration || take?.durationSeconds || 0;
  const progressRatio =
    effectiveDuration > 0 ? Math.min(1, currentTime / effectiveDuration) : 0;

  return (
    <section
      id="player"
      aria-label="المشغل الصوتي"
      className="bg-[#F2EDE4] border border-[#E5DFD3] rounded-xl p-6 md:p-7"
    >
      {take && (
        <audio
          ref={audioRef}
          src={take.audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => setIsPlaying(false)}
          onPause={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5DFD3]">
        <div className="space-y-1 min-w-0">
          <p className="text-xs text-[#57534E]">
            {take
              ? `${take.languageLabel} · ${take.dialectLabel} · ${take.toneLabel}`
              : "المشغل الصوتي · صيغة WAV غير مضغوطة (24 kHz)"}
          </p>
          <h2 className="font-serif text-xl md:text-2xl font-bold text-[#1C1917] truncate">
            {take ? take.title : "جاهز لتوليد المقطع الصوتي"}
          </h2>
        </div>

        {take && !isLoading && (
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تحميل WAV</span>
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="py-10 flex flex-col items-center justify-center text-center gap-3">
          <Loader2 className="w-7 h-7 text-[#1E3A8A] animate-spin" />
          <p className="text-sm font-semibold text-[#1C1917]">
            جاري تحويل النص إلى صوت...
          </p>
          <p className="text-xs text-[#57534E]">
            يتم الآن تجهيز الملف الصوتي باللغة واللهجة المختارة
          </p>
        </div>
      ) : error ? (
        <div className="mt-5 p-4 rounded-lg bg-[#FBF9F5] border border-[#9A3412]/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#9A3412] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#1C1917]">
                تعذّر توليد المقطع الصوتي
              </p>
              <p className="text-xs text-[#57534E] mt-1">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 min-h-[40px] rounded-lg bg-[#9A3412] text-white text-xs font-medium hover:bg-[#7C2D12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : !take ? (
        <div className="py-8 text-center text-sm text-[#57534E]">
          ضع كلماتك في مربع النص أدناه، اختر اللغة واللهجة المناسبة، ثم اضغط على «توليد الصوت».
        </div>
      ) : (
        <div className="pt-5 space-y-5">
          <div dir="ltr" className="space-y-2.5">
            <div
              role="slider"
              aria-label="شريط التقدم الصوتي"
              aria-valuemin={0}
              aria-valuemax={Math.round(effectiveDuration)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") skipBy(5);
                if (e.key === "ArrowLeft") skipBy(-5);
              }}
              className="flex items-end gap-[3px] h-14 px-2 py-2 bg-[#FBF9F5] border border-[#E5DFD3] rounded-lg cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
            >
              {waveformBars.map((height, idx) => {
                const barProgress = idx / waveformBars.length;
                const isActive = barProgress <= progressRatio;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`الانتقال إلى ${Math.round(barProgress * 100)}%`}
                    onClick={() => handleBarSeek(idx)}
                    style={{ height: `${Math.round(height * 100)}%` }}
                    className={`flex-1 rounded-xs transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#1E3A8A]"
                        : "bg-[#D6CEBE] hover:bg-[#A8A29E]"
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#57534E]">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(effectiveDuration)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "إيقاف مؤقت" : "تشغيل المقطع"}
                className="w-11 h-11 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] transition-colors shrink-0 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 -mr-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => skipBy(-5)}
                aria-label="رجوع 5 ثوانٍ"
                className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] text-xs font-medium text-[#1C1917] hover:bg-[#EBE6DF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">-5s</span>
              </button>

              <button
                type="button"
                onClick={() => skipBy(5)}
                aria-label="تقديم 5 ثوانٍ"
                className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] text-xs font-medium text-[#1C1917] hover:bg-[#EBE6DF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">+5s</span>
              </button>

              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                aria-label={isMuted ? "إلغاء كتم الصوت" : "كتم الصوت"}
                className={`p-2.5 min-h-[40px] min-w-[40px] rounded-lg border transition-colors cursor-pointer ${
                  isMuted
                    ? "border-[#9A3412]/40 bg-[#9A3412]/10 text-[#9A3412]"
                    : "border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE6DF]"
                }`}
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div
                className="inline-flex items-center gap-1 p-1 bg-[#EBE6DF] rounded-lg"
                role="group"
                aria-label="سرعة التشغيل"
              >
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setPlaybackRate(rate)}
                    className={`px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      playbackRate === rate
                        ? "bg-[#FBF9F5] text-[#1C1917] font-semibold shadow-xs"
                        : "text-[#57534E] hover:text-[#1C1917]"
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs text-[#57534E] font-mono tabular-nums">
                <span>الصوت: {take.voiceName}</span>
                <span aria-hidden="true">·</span>
                <span>{formatFileSize(take.byteLength)}</span>
                <span aria-hidden="true">·</span>
                <span>{take.createdAt}</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5DFD3] space-y-1.5">
            <p className="text-xs font-medium text-[#57534E]">
              {take.wasTranslated
                ? `النص المترجم والمنطوق (${take.languageLabel} — ${take.dialectLabel}):`
                : `النص المنطوق (${take.languageLabel} — ${take.dialectLabel}):`}
            </p>
            <p
              dir={take.textDir}
              className="text-sm text-[#1C1917] leading-relaxed bg-[#FBF9F5] border border-[#E5DFD3] rounded-lg p-3.5"
            >
              {take.spokenText}
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
