import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Film, X } from "lucide-react";
import {
  exportProjectToVideo,
  type ExportResult,
} from "../engine/videoExporter";
import type { VideoProject } from "../types/video";

interface ExportAndPublishModalProps {
  project: VideoProject;
  onClose: () => void;
}

export function ExportAndPublishModal({
  project,
  onClose,
}: ExportAndPublishModalProps) {
  const [status, setStatus] = useState<"idle" | "rendering" | "done" | "error">(
    "idle"
  );
  const [progressPct, setProgressPct] = useState<number>(0);
  const [stageLabel, setStageLabel] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("rendering");

    exportProjectToVideo({
      project,
      abortSignal: controller.signal,
      onProgress: (pct, label) => {
        setProgressPct(pct);
        setStageLabel(label);
      },
    })
      .then((res) => {
        setResult(res);
        setVideoUrl(URL.createObjectURL(res.blob));
        setStatus("done");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setErrorMsg(
          err instanceof Error ? err.message : "تعذّر تصدير الفيديو."
        );
        setStatus("error");
      });

    return () => {
      controller.abort();
    };
  }, [project]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const safeFileSlug =
    project.projectTitle
      .replace(/[^\p{L}\p{N}_-]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "mashhad_video";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#131722] border border-[#262D40] rounded-xl overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-[#262D40] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Film className="w-5 h-5 text-[#F59E0B]" />
            <h2
              id="export-modal-title"
              className="font-display text-lg font-bold text-[#F8FAFC]"
            >
              تصدير الفيديو وحزمة النشر
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            aria-label="إغلاق"
            className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1A1F2E] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {status === "rendering" && (
            <div className="space-y-4 py-6">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-[#F8FAFC]">
                  {stageLabel || "جاري تصيير الفيديو..."}
                </span>
                <span className="font-mono tabular-nums text-[#F59E0B] font-bold">
                  {progressPct}%
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#0B0D12] border border-[#262D40] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#F59E0B] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-xs text-[#94A3B8]">
                يتم الآن دمج الإطارات عالية الدقة مع التعليق الصوتي والترجمة
                والموسيقى في ملف فيديو واحد مباشرة على جهازك. يرجى إبقاء النافذة
                مفتوحة حتى يكتمل التصدير.
              </p>
            </div>
          )}

          {status === "error" && (
            <div className="p-4 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 text-sm text-[#FCA5A5] space-y-3">
              <p>{errorMsg}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#1A1F2E] text-[#F8FAFC] text-xs font-semibold cursor-pointer"
              >
                العودة إلى المونتاج
              </button>
            </div>
          )}

          {status === "done" && videoUrl && result && (
            <div className="space-y-6">
              <div className="bg-[#0B0D12] border border-[#262D40] rounded-xl overflow-hidden flex items-center justify-center p-3">
                <video
                  src={videoUrl}
                  controls
                  playsInline
                  className="max-h-[320px] rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs text-[#94A3B8] font-mono tabular-nums">
                  <span>الصيغة: {result.ext.toUpperCase()}</span>
                  <span className="mx-2" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    الحجم: {(result.blob.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>

                <a
                  href={videoUrl}
                  download={`${safeFileSlug}.${result.ext}`}
                  className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-sm font-bold hover:bg-[#D97706] transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل الفيديو ({result.ext.toUpperCase()})</span>
                </a>
              </div>

              {/* Ready-to-publish Metadata */}
              <div className="pt-4 border-t border-[#262D40] space-y-4">
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  بيانات النشر الجاهزة ليوتيوب وريلز وتيك توك
                </h3>

                <div className="p-3.5 rounded-lg border border-[#262D40] bg-[#0B0D12] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#94A3B8]">
                      العنوان المقترح
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy("title", project.youtubeTitle)}
                      className="inline-flex items-center gap-1 text-xs text-[#F59E0B] hover:underline cursor-pointer"
                    >
                      {copiedField === "title" ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedField === "title" ? "تم النسخ" : "نسخ"}</span>
                    </button>
                  </div>
                  <p className="text-xs text-[#F8FAFC] font-medium">
                    {project.youtubeTitle}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg border border-[#262D40] bg-[#0B0D12] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#94A3B8]">
                      الوصف والهاشتاغات
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          "desc",
                          `${project.youtubeDescription}\n\n${project.hashtags.join(" ")}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs text-[#F59E0B] hover:underline cursor-pointer"
                    >
                      {copiedField === "desc" ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedField === "desc" ? "تم النسخ" : "نسخ"}</span>
                    </button>
                  </div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {project.youtubeDescription}
                  </p>
                  {project.hashtags.length > 0 && (
                    <p className="text-xs text-[#F59E0B] font-mono">
                      {project.hashtags.join(" ")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
