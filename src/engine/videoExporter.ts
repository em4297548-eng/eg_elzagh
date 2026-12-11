import type { VideoProject } from "../types/video";
import {
  getResolutionForPlatform,
  getTotalDuration,
  renderVideoFrame,
  type LoadedMediaEntry,
} from "./cinemaRenderer";
import { startProceduralMusic } from "./musicSynth";

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function preloadProjectMedia(
  project: VideoProject
): Promise<Map<string, LoadedMediaEntry>> {
  const map = new Map<string, LoadedMediaEntry>();

  await Promise.all(
    project.scenes.map(async (scene) => {
      if (!scene.mediaDataUrl || map.has(scene.mediaDataUrl)) return;
      if (scene.mediaKind === "video") {
        const video = document.createElement("video");
        video.src = scene.mediaDataUrl;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        await new Promise<void>((resolve) => {
          video.onloadeddata = () => resolve();
          video.onerror = () => resolve();
        });
        map.set(scene.mediaDataUrl, { kind: "video", element: video });
      } else {
        const img = new Image();
        img.src = scene.mediaDataUrl;
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
        map.set(scene.mediaDataUrl, { kind: "image", element: img });
      }
    })
  );

  return map;
}

function pickSupportedRecorderMime(): { mimeType: string; ext: "mp4" | "webm" } {
  const candidates: { mimeType: string; ext: "mp4" | "webm" }[] = [
    { mimeType: "video/mp4;codecs=avc1,mp4a.40.2", ext: "mp4" },
    { mimeType: "video/mp4", ext: "mp4" },
    { mimeType: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mimeType: "video/webm", ext: "webm" },
  ];
  for (const c of candidates) {
    if (
      typeof MediaRecorder !== "undefined" &&
      MediaRecorder.isTypeSupported(c.mimeType)
    ) {
      return c;
    }
  }
  return { mimeType: "video/webm", ext: "webm" };
}

export interface ExportResult {
  blob: Blob;
  ext: "mp4" | "webm";
  mimeType: string;
}

export async function exportProjectToVideo(params: {
  project: VideoProject;
  onProgress: (percent: number, stageLabel: string) => void;
  abortSignal?: AbortSignal;
}): Promise<ExportResult> {
  const { project, onProgress, abortSignal } = params;
  await document.fonts.ready;

  onProgress(3, "جاري تجهيز المشاهد والخطوط والوسائط...");
  const mediaCache = await preloadProjectMedia(project);

  const { width, height } = getResolutionForPlatform(project.platform);
  const totalDuration = Math.max(2, getTotalDuration(project.scenes));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تهيئة محرك الرسوميات لتصدير الفيديو.");
  }

  // Build mixed WebAudio pipeline
  const audioCtx = new AudioContext();
  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }
  const dest = audioCtx.createMediaStreamDestination();
  const narrationGain = audioCtx.createGain();
  narrationGain.gain.value = project.narrationVolume;

  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  narrationGain.connect(analyser);
  analyser.connect(dest);

  // Decode scene/master audio buffers
  onProgress(10, "جاري مزامنة المسارات الصوتية والموسيقى...");
  const scheduledSources: AudioBufferSourceNode[] = [];

  if (project.sourceMode === "audio" && project.masterAudioBase64) {
    const raw = base64ToUint8Array(project.masterAudioBase64);
    const decoded = await audioCtx.decodeAudioData(raw.buffer.slice(0) as ArrayBuffer);
    const src = audioCtx.createBufferSource();
    src.buffer = decoded;
    src.connect(narrationGain);
    scheduledSources.push(src);
  } else {
    let cursor = 0;
    for (const scene of project.scenes) {
      if (scene.audioBase64) {
        try {
          const raw = base64ToUint8Array(scene.audioBase64);
          const decoded = await audioCtx.decodeAudioData(
            raw.buffer.slice(0) as ArrayBuffer
          );
          const src = audioCtx.createBufferSource();
          src.buffer = decoded;
          src.connect(narrationGain);
          src.start(audioCtx.currentTime + 0.1 + cursor);
          scheduledSources.push(src);
        } catch {
          // Skip invalid audio chunk gracefully
        }
      }
      cursor += Math.max(0.5, scene.durationSec);
    }
  }

  // Start procedural music bed
  const musicCtrl = startProceduralMusic(
    audioCtx,
    dest,
    project.musicMood,
    project.musicVolume
  );

  // Combine canvas video stream + mixed audio stream
  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = pickSupportedRecorderMime();
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: project.platform === "youtube_16_9" ? 6_000_000 : 4_800_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  // Start master audio if Audio mode
  if (project.sourceMode === "audio" && scheduledSources[0]) {
    scheduledSources[0].start(audioCtx.currentTime + 0.1);
  }

  // Play any uploaded scene videos
  mediaCache.forEach((entry) => {
    if (entry.kind === "video" && entry.element instanceof HTMLVideoElement) {
      entry.element.currentTime = 0;
      entry.element.play().catch(() => undefined);
    }
  });

  const freqData = new Uint8Array(analyser.frequencyBinCount);

  return new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    let startTimestamp = 0;
    let finished = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      musicCtrl.stop();
      scheduledSources.forEach((s) => {
        try {
          s.stop();
        } catch {
          // ignore
        }
      });
      mediaCache.forEach((entry) => {
        if (entry.kind === "video" && entry.element instanceof HTMLVideoElement) {
          entry.element.pause();
        }
      });
      audioCtx.close().catch(() => undefined);
    };

    if (abortSignal) {
      abortSignal.addEventListener("abort", () => {
        if (finished) return;
        finished = true;
        try {
          recorder.stop();
        } catch {
          // ignore
        }
        cleanup();
        reject(new Error("تم إلغاء عملية التصدير."));
      });
    }

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      cleanup();
      onProgress(100, "اكتمل تصدير الفيديو!");
      resolve({
        blob: new Blob(chunks, { type: mimeType }),
        ext,
        mimeType,
      });
    };

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error("حدث خطأ أثناء ترميز ملف الفيديو."));
    };

    recorder.start(250);

    const renderLoop = (ts: number) => {
      if (finished) return;
      if (!startTimestamp) startTimestamp = ts;
      const elapsedSec = (ts - startTimestamp) / 1000;

      analyser.getByteFrequencyData(freqData);
      const avgLevel =
        freqData.reduce((a, b) => a + b, 0) / Math.max(1, freqData.length * 255);

      renderVideoFrame({
        ctx,
        project,
        timeSec: Math.min(totalDuration, elapsedSec),
        width,
        height,
        audioLevel: avgLevel,
        mediaCache,
        isExport: true,
      });

      const pct = Math.min(98, Math.round(12 + (elapsedSec / totalDuration) * 86));
      onProgress(
        pct,
        `جاري تصيير الإطارات والصوت (${elapsedSec.toFixed(1)}ث / ${totalDuration.toFixed(1)}ث)`
      );

      if (elapsedSec >= totalDuration) {
        setTimeout(() => {
          if (!finished && recorder.state !== "inactive") {
            recorder.stop();
          }
        }, 120);
        return;
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
  });
}
