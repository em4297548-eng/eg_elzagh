import "dotenv/config";
import crypto from "crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import Stripe from "stripe";
import {
  appendAuditEvent,
  encryptSensitiveValue,
  findPlanById,
  hashPassword,
  maskIdentifier,
  mutateStore,
  readStore,
  sanitizePayoutAccountForAdmin,
  sanitizeUserPublic,
  signSessionToken,
  timingSafeStringEqual,
  verifyPassword,
  verifySessionToken,
  type PayoutMethodType,
  type SessionPayload,
  type StoreSchema,
} from "./server/store.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_VOICES = new Set(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]);
const ALLOWED_TTS_MODELS = new Set([
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
]);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const stripeClient = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

interface AuthedRequest extends Request {
  auth?: SessionPayload;
}

// Sliding-window rate limiter for auth and sensitive endpoints
const rateBucket = new Map<string, number[]>();
function authRateLimiter(maxHits = 20, windowMs = 15 * 60 * 1000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || "unknown";
    const now = Date.now();
    const arr = (rateBucket.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (arr.length >= maxHits) {
      res.status(429).json({
        error: "تم تجاوز الحد المسموح من المحاولات. يرجى الانتظار بضع دقائق.",
      });
      return;
    }
    arr.push(now);
    rateBucket.set(ip, arr);
    next();
  };
}

function getEnvAdminCredentials(): { username: string; password: string } | null {
  const u = process.env.ADMIN_USERNAME?.trim();
  const p = process.env.ADMIN_PASSWORD;
  if (u && p) return { username: u, password: p };
  return null;
}

function isAnyAdminConfigured(store: StoreSchema): boolean {
  return Boolean(getEnvAdminCredentials() || store.admin);
}

function verifyAdminCredentials(
  store: StoreSchema,
  username: string,
  password: string
): boolean {
  if (store.admin) {
    return (
      timingSafeStringEqual(username.trim(), store.admin.username) &&
      verifyPassword(password, store.admin.passwordHash)
    );
  }
  const envCreds = getEnvAdminCredentials();
  if (envCreds) {
    return (
      timingSafeStringEqual(username.trim(), envCreds.username) &&
      timingSafeStringEqual(password, envCreds.password)
    );
  }
  return false;
}

function getAdminAccountProfile() {
  const store = readStore();
  const username =
    store.admin?.username || getEnvAdminCredentials()?.username || "owner";
  return {
    id: "admin",
    username,
    displayName: "مالك الاستوديو",
    role: "admin" as const,
    plan: "business",
    charLimit: 999_999_999,
    charsUsed: 0,
    clipsLimit: 999_999,
    clipsUsed: 0,
    status: "active" as const,
  };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "يرجى تسجيل الدخول أولاً." });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجدداً." });
    return;
  }
  if (payload.role === "user") {
    const store = readStore();
    const user = store.users.find((u) => u.id === payload.sub);
    if (!user) {
      res.status(401).json({ error: "الحساب غير موجود." });
      return;
    }
    if (user.status === "suspended") {
      res.status(403).json({ error: "تم تعليق هذا الحساب من قِبل الإدارة." });
      return;
    }
  }
  req.auth = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.auth?.role !== "admin") {
      res.status(403).json({ error: "هذا الإجراء متاح لحساب المالك فقط." });
      return;
    }
    next();
  });
}

function checkVideoAccessAndQuota(
  req: Request,
  estimatedChars: number
):
  | { ok: true; auth: SessionPayload | null }
  | { ok: false; status: number; code: string; error: string } {
  const store = readStore();
  const token = extractBearerToken(req);
  if (!token) {
    if (!store.settings.allowGuestCreation) {
      return {
        ok: false,
        status: 401,
        code: "AUTH_REQUIRED",
        error: "يتطلب توليد الفيديوهات تسجيل الدخول أو إنشاء حساب مجاني أولاً.",
      };
    }
    return { ok: true, auth: null };
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    return {
      ok: false,
      status: 401,
      code: "SESSION_EXPIRED",
      error: "انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجدداً.",
    };
  }

  if (payload.role === "admin") {
    return { ok: true, auth: payload };
  }

  const user = store.users.find((u) => u.id === payload.sub);
  if (!user) {
    return {
      ok: false,
      status: 401,
      code: "USER_NOT_FOUND",
      error: "الحساب غير موجود.",
    };
  }
  if (user.status === "suspended") {
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_SUSPENDED",
      error: "تم تعليق هذا الحساب من قِبل الإدارة.",
    };
  }
  if (user.clipsUsed >= user.clipsLimit) {
    return {
      ok: false,
      status: 403,
      code: "QUOTA_LIMIT_REACHED",
      error: "استنفدت الحد المسموح من الفيديوهات في باقتك الحالية. يمكنك الترقية من صفحة الباقات.",
    };
  }
  if (estimatedChars > 0 && user.charsUsed + estimatedChars > user.charLimit) {
    return {
      ok: false,
      status: 403,
      code: "CHAR_LIMIT_REACHED",
      error: "رصيد الأحرف المتاح في باقتك لا يكفي لهذا النص. يمكنك الترقية لباقة أعلى.",
    };
  }

  return { ok: true, auth: payload };
}

async function consumeVideoQuota(
  auth: SessionPayload | null,
  charCount: number,
  incrementClip: boolean
) {
  if (!auth || auth.role !== "user") return null;
  return mutateStore((store) => {
    const user = store.users.find((u) => u.id === auth.sub);
    if (!user) return null;
    if (incrementClip) user.clipsUsed += 1;
    if (charCount > 0) user.charsUsed += charCount;
    user.lastActiveAt = new Date().toISOString();
    return sanitizeUserPublic(user);
  });
}

function getAppBaseUrl(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const origin = req.headers.origin;
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/+$/, "");
  }
  const proto = req.protocol || "https";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

function getPublicReceivingChannels(store: StoreSchema) {
  return store.payoutAccounts
    .filter((a) => a.publicReceivingHint.trim().length > 0)
    .map((a) => ({
      id: a.id,
      label: a.label,
      providerName: a.providerName,
      beneficiaryName: a.beneficiaryName,
      receivingHint: a.publicReceivingHint,
    }));
}

const STORYBOARD_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    projectTitle: { type: Type.STRING },
    hookLine: { type: Type.STRING },
    youtubeTitle: { type: Type.STRING },
    youtubeDescription: { type: Type.STRING },
    hashtags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    musicMood: {
      type: Type.STRING,
      description:
        "One of: cinematic-epic, mystery-ambient, lofi-warm, upbeat-pulse, none",
    },
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          chapterLabel: {
            type: Type.STRING,
            description: "Short 1-2 word semantic chapter badge e.g. البداية / التحوّل / الذروة / Discovery / Climax",
          },
          narration: { type: Type.STRING },
          overlayHeadline: { type: Type.STRING },
          kineticKeywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "1 to 3 key dramatic words from narration to visually highlight in subtitles",
          },
          durationSec: { type: Type.NUMBER },
          atmosphere: {
            type: Type.STRING,
            description:
              "One of: cosmos, desert, city-night, ocean, mountains, forest, studio-minimal, cyber-grid, architecture, sunset-horizon",
          },
          particleEffect: {
            type: Type.STRING,
            description:
              "One of: embers, stardust, rain, bokeh, grid-pulse, none",
          },
          cameraMotion: {
            type: Type.STRING,
            description: "One of: zoom-in, zoom-out, pan-left, pan-right, drift",
          },
          transition: {
            type: Type.STRING,
            description: "One of: crossfade, slide, flash, cut",
          },
          motif: {
            type: Type.STRING,
            description:
              "One of: sun-orb, crescent, skyline, dunes, peaks, waves, pillars, orbit, forest-canopy, abstract-rings",
          },
          visualSubject: {
            type: Type.STRING,
            description:
              "Semantic centerpiece illustration matching the exact narration meaning. One of: spacecraft, ancient-arch, city-skyline, ocean-depths, brain-network, desert-caravan, clockwork-time, mountain-summit, forest-path, financial-chart, microphone-studio, lightning-storm, open-book, sun-eclipse, abstract",
          },
          visualCue: { type: Type.STRING },
          palette: {
            type: Type.OBJECT,
            properties: {
              bgTop: { type: Type.STRING },
              bgBottom: { type: Type.STRING },
              accent: { type: Type.STRING },
              glow: { type: Type.STRING },
            },
            required: ["bgTop", "bgBottom", "accent", "glow"],
          },
        },
        required: [
          "title",
          "chapterLabel",
          "narration",
          "overlayHeadline",
          "kineticKeywords",
          "durationSec",
          "atmosphere",
          "particleEffect",
          "cameraMotion",
          "transition",
          "motif",
          "visualSubject",
          "visualCue",
          "palette",
        ],
      },
    },
  },
  required: [
    "projectTitle",
    "hookLine",
    "youtubeTitle",
    "youtubeDescription",
    "hashtags",
    "musicMood",
    "scenes",
  ],
};

function sanitizeEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  if (typeof value === "string" && allowed.includes(value as T)) {
    return value as T;
  }
  return fallback;
}

function sanitizeHex(value: unknown, fallback: string): string {
  if (typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function normalizeStoryboardPayload(
  raw: Record<string, unknown>,
  targetDuration?: number
) {
  const atmospheres = [
    "cosmos",
    "desert",
    "city-night",
    "ocean",
    "mountains",
    "forest",
    "studio-minimal",
    "cyber-grid",
    "architecture",
    "sunset-horizon",
  ] as const;
  const particles = [
    "embers",
    "stardust",
    "rain",
    "bokeh",
    "grid-pulse",
    "none",
  ] as const;
  const motions = ["zoom-in", "zoom-out", "pan-left", "pan-right", "drift"] as const;
  const transitions = ["crossfade", "slide", "flash", "cut"] as const;
  const motifs = [
    "sun-orb",
    "crescent",
    "skyline",
    "dunes",
    "peaks",
    "waves",
    "pillars",
    "orbit",
    "forest-canopy",
    "abstract-rings",
  ] as const;
  const visualSubjects = [
    "spacecraft",
    "ancient-arch",
    "city-skyline",
    "ocean-depths",
    "brain-network",
    "desert-caravan",
    "clockwork-time",
    "mountain-summit",
    "forest-path",
    "financial-chart",
    "microphone-studio",
    "lightning-storm",
    "open-book",
    "sun-eclipse",
    "abstract",
  ] as const;
  const moods = [
    "cinematic-epic",
    "mystery-ambient",
    "lofi-warm",
    "upbeat-pulse",
    "none",
  ] as const;

  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  const scenes = rawScenes.map((s: Record<string, unknown>, index: number) => {
    const pal = (s.palette as Record<string, unknown>) || {};
    const keywords = Array.isArray(s.kineticKeywords)
      ? s.kineticKeywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 4)
      : [];

    return {
      id: `scene-${Date.now()}-${index + 1}`,
      index,
      title: String(s.title || `Scene ${index + 1}`),
      chapterLabel: String(s.chapterLabel || "").trim(),
      narration: String(s.narration || "").trim(),
      overlayHeadline: String(s.overlayHeadline || "").trim(),
      kineticKeywords: keywords,
      durationSec: Math.max(2, Math.min(90, Number(s.durationSec) || 6)),
      atmosphere: sanitizeEnum(s.atmosphere, atmospheres, "cosmos"),
      particleEffect: sanitizeEnum(s.particleEffect, particles, "stardust"),
      cameraMotion: sanitizeEnum(
        s.cameraMotion,
        motions,
        motions[index % motions.length]
      ),
      transition: sanitizeEnum(s.transition, transitions, "crossfade"),
      motif: sanitizeEnum(s.motif, motifs, motifs[index % motifs.length]),
      visualSubject: sanitizeEnum(s.visualSubject, visualSubjects, "abstract"),
      visualCue: String(s.visualCue || ""),
      palette: {
        bgTop: sanitizeHex(pal.bgTop, "#0B1020"),
        bgBottom: sanitizeHex(pal.bgBottom, "#1E293B"),
        accent: sanitizeHex(pal.accent, "#F59E0B"),
        glow: sanitizeHex(pal.glow, "#38BDF8"),
      },
    };
  });

  if (targetDuration && targetDuration > 1 && scenes.length > 0) {
    const sum = scenes.reduce((acc, sc) => acc + sc.durationSec, 0) || 1;
    let accumulated = 0;
    for (let i = 0; i < scenes.length; i++) {
      if (i === scenes.length - 1) {
        scenes[i].durationSec = Math.max(
          1.5,
          Number((targetDuration - accumulated).toFixed(2))
        );
      } else {
        const scaled = Number(
          Math.max(1.5, (scenes[i].durationSec / sum) * targetDuration).toFixed(2)
        );
        scenes[i].durationSec = scaled;
        accumulated += scaled;
      }
    }
  }

  return {
    projectTitle: String(raw.projectTitle || "New Video Project"),
    hookLine: String(raw.hookLine || ""),
    youtubeTitle: String(raw.youtubeTitle || raw.projectTitle || "New Video"),
    youtubeDescription: String(raw.youtubeDescription || ""),
    hashtags: Array.isArray(raw.hashtags)
      ? raw.hashtags.map((h) => String(h).trim()).filter(Boolean).slice(0, 10)
      : [],
    musicMood: sanitizeEnum(raw.musicMood, moods, "cinematic-epic"),
    scenes,
  };
}

const SCENE_ART_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    artworks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          svgContent: {
            type: Type.STRING,
            description:
              "Rich inner SVG vector markup (<defs>, <linearGradient>, <radialGradient>, <g>, <path>, <polygon>, <circle>, <ellipse>, <rect>) matching the viewBox dimensions, depicting the exact story scene visually with ZERO <text> tags.",
          },
        },
        required: ["index", "svgContent"],
      },
    },
  },
  required: ["artworks"],
};

const IMAGE_STUDIO_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    enhancedPrompt: {
      type: Type.STRING,
      description:
        "Detailed cinematic art-direction prompt describing lens, lighting, spatial composition, foreground/midground/background coordinates, and atmosphere.",
    },
    palette: {
      type: Type.OBJECT,
      properties: {
        bgTop: { type: Type.STRING },
        bgBottom: { type: Type.STRING },
        accent: { type: Type.STRING },
        glow: { type: Type.STRING },
      },
      required: ["bgTop", "bgBottom", "accent", "glow"],
    },
    svgContent: {
      type: Type.STRING,
      description:
        "Extremely detailed, cinema-grade inner SVG markup (<defs>, <linearGradient>, <radialGradient>, <filter>, <g>, <path>, <polygon>, <ellipse>, <circle>, <rect>) matching the exact viewBox dimensions. ZERO <text> tags.",
    },
  },
  required: ["enhancedPrompt", "palette", "svgContent"],
};

function getArtCanvasDimensions(platform: string): { width: number; height: number } {
  if (platform === "youtube_16_9") return { width: 1280, height: 720 };
  if (platform === "square_1_1") return { width: 900, height: 900 };
  return { width: 720, height: 1280 };
}

function getImageStudioDimensions(aspectRatio: string): { width: number; height: number } {
  if (aspectRatio === "9:16") return { width: 720, height: 1280 };
  if (aspectRatio === "1:1") return { width: 960, height: 960 };
  if (aspectRatio === "21:9") return { width: 1440, height: 616 };
  return { width: 1280, height: 720 };
}

function buildFallbackSceneVector(
  w: number,
  h: number,
  palette: { bgTop: string; bgBottom: string; accent: string; glow: string },
  subject = "abstract",
  atmosphere = "cosmos"
): string {
  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.42);
  const unit = Math.min(w, h);
  let centerLayer = `
    <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.2)}" fill="url(#fbAccent)" fill-opacity="0.22" />
    <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.14)}" fill="none" stroke="${palette.accent}" stroke-width="3" stroke-opacity="0.72" />
  `;

  if (subject === "ancient-arch" || atmosphere === "architecture") {
    centerLayer = `
      <path d="M${Math.round(w * 0.3)} ${Math.round(h * 0.85)} L${Math.round(w * 0.3)} ${Math.round(h * 0.36)} C ${Math.round(w * 0.3)} ${Math.round(h * 0.16)}, ${Math.round(w * 0.7)} ${Math.round(h * 0.16)}, ${Math.round(w * 0.7)} ${Math.round(h * 0.36)} L${Math.round(w * 0.7)} ${Math.round(h * 0.85)}" fill="none" stroke="url(#fbAccent)" stroke-width="14" stroke-opacity="0.88" />
      <ellipse cx="${cx}" cy="${Math.round(h * 0.52)}" rx="${Math.round(unit * 0.14)}" ry="${Math.round(unit * 0.22)}" fill="url(#fbGlow)" fill-opacity="0.42" />
    `;
  } else if (subject === "ocean-depths" || atmosphere === "ocean") {
    centerLayer = `
      <path d="M0 ${Math.round(h * 0.58)} C ${Math.round(w * 0.25)} ${Math.round(h * 0.48)}, ${Math.round(w * 0.55)} ${Math.round(h * 0.64)}, ${w} ${Math.round(h * 0.54)} L ${w} ${h} L 0 ${h} Z" fill="${palette.glow}" fill-opacity="0.22" />
      <path d="M${Math.round(w * 0.28)} ${Math.round(h * 0.46)} C ${Math.round(w * 0.38)} ${Math.round(h * 0.38)}, ${Math.round(w * 0.54)} ${Math.round(h * 0.39)}, ${Math.round(w * 0.62)} ${Math.round(h * 0.46)} C ${Math.round(w * 0.54)} ${Math.round(h * 0.52)}, ${Math.round(w * 0.38)} ${Math.round(h * 0.52)}, ${Math.round(w * 0.28)} ${Math.round(h * 0.46)} Z" fill="url(#fbAccent)" fill-opacity="0.85" />
    `;
  } else if (subject === "city-skyline" || atmosphere === "city-night") {
    centerLayer = `
      <path d="M${Math.round(w * 0.08)} ${h} L${Math.round(w * 0.08)} ${Math.round(h * 0.42)} L${Math.round(w * 0.21)} ${Math.round(h * 0.4)} L${Math.round(w * 0.21)} ${h} Z" fill="#090D16" stroke="${palette.glow}" stroke-opacity="0.35" />
      <path d="M${Math.round(w * 0.26)} ${h} L${Math.round(w * 0.26)} ${Math.round(h * 0.24)} L${Math.round(w * 0.35)} ${Math.round(h * 0.19)} L${Math.round(w * 0.43)} ${Math.round(h * 0.24)} L${Math.round(w * 0.43)} ${h} Z" fill="#0B1220" stroke="${palette.accent}" stroke-opacity="0.52" />
      <path d="M${Math.round(w * 0.5)} ${h} L${Math.round(w * 0.5)} ${Math.round(h * 0.31)} L${Math.round(w * 0.66)} ${Math.round(h * 0.31)} L${Math.round(w * 0.66)} ${h} Z" fill="#090D16" stroke="${palette.glow}" stroke-opacity="0.4" />
      <path d="M${Math.round(w * 0.72)} ${h} L${Math.round(w * 0.72)} ${Math.round(h * 0.4)} L${Math.round(w * 0.88)} ${Math.round(h * 0.42)} L${Math.round(w * 0.88)} ${h} Z" fill="#090D16" stroke="${palette.accent}" stroke-opacity="0.35" />
    `;
  } else if (subject === "spacecraft" || atmosphere === "cosmos") {
    centerLayer = `
      <circle cx="${Math.round(w * 0.74)}" cy="${Math.round(h * 0.28)}" r="${Math.round(unit * 0.13)}" fill="url(#fbAccent)" fill-opacity="0.88" />
      <ellipse cx="${Math.round(w * 0.74)}" cy="${Math.round(h * 0.28)}" rx="${Math.round(unit * 0.24)}" ry="${Math.round(unit * 0.055)}" fill="none" stroke="${palette.glow}" stroke-width="2" stroke-opacity="0.55" transform="rotate(-18 ${Math.round(w * 0.74)} ${Math.round(h * 0.28)})" />
      <path d="M${Math.round(cx - unit * 0.18)} ${Math.round(cy + unit * 0.06)} C ${Math.round(cx - unit * 0.06)} ${Math.round(cy - unit * 0.05)}, ${Math.round(cx + unit * 0.08)} ${Math.round(cy - unit * 0.07)}, ${Math.round(cx + unit * 0.18)} ${Math.round(cy - unit * 0.03)} C ${Math.round(cx + unit * 0.08)} ${Math.round(cy + unit * 0.03)}, ${Math.round(cx - unit * 0.04)} ${Math.round(cy + unit * 0.08)}, ${Math.round(cx - unit * 0.18)} ${Math.round(cy + unit * 0.06)} Z" fill="#E2E8F0" />
    `;
  } else if (subject === "mountain-summit" || atmosphere === "mountains") {
    centerLayer = `
      <path d="M0 ${h} L${Math.round(w * 0.26)} ${Math.round(h * 0.44)} L${Math.round(w * 0.56)} ${h} Z" fill="#111827" fill-opacity="0.9" />
      <path d="M${Math.round(w * 0.34)} ${h} L${Math.round(w * 0.68)} ${Math.round(h * 0.3)} L${w} ${h} Z" fill="#070B14" fill-opacity="0.95" />
      <path d="M${Math.round(w * 0.68)} ${Math.round(h * 0.3)} L${Math.round(w * 0.78)} ${Math.round(h * 0.46)} L${Math.round(w * 0.62)} ${Math.round(h * 0.44)} Z" fill="${palette.accent}" fill-opacity="0.3" />
    `;
  } else if (subject === "desert-caravan" || atmosphere === "desert") {
    centerLayer = `
      <circle cx="${Math.round(w * 0.72)}" cy="${Math.round(h * 0.32)}" r="${Math.round(unit * 0.11)}" fill="url(#fbAccent)" fill-opacity="0.82" />
      <path d="M0 ${Math.round(h * 0.66)} C ${Math.round(w * 0.24)} ${Math.round(h * 0.54)}, ${Math.round(w * 0.5)} ${Math.round(h * 0.68)}, ${Math.round(w * 0.74)} ${Math.round(h * 0.58)} C ${Math.round(w * 0.88)} ${Math.round(h * 0.53)}, ${w} ${Math.round(h * 0.6)}, ${w} ${Math.round(h * 0.6)} L ${w} ${h} L 0 ${h} Z" fill="${palette.accent}" fill-opacity="0.26" />
    `;
  } else if (subject === "forest-path" || atmosphere === "forest") {
    centerLayer = `
      <path d="M${Math.round(w * 0.14)} ${h} C ${Math.round(w * 0.18)} ${Math.round(h * 0.64)}, ${Math.round(w * 0.21)} ${Math.round(h * 0.42)}, ${Math.round(w * 0.24)} ${Math.round(h * 0.36)} C ${Math.round(w * 0.26)} ${Math.round(h * 0.55)}, ${Math.round(w * 0.28)} ${Math.round(h * 0.72)}, ${Math.round(w * 0.32)} ${h} Z" fill="#071310" />
      <path d="M${Math.round(w * 0.68)} ${h} C ${Math.round(w * 0.72)} ${Math.round(h * 0.64)}, ${Math.round(w * 0.75)} ${Math.round(h * 0.42)}, ${Math.round(w * 0.78)} ${Math.round(h * 0.36)} C ${Math.round(w * 0.81)} ${Math.round(h * 0.55)}, ${Math.round(w * 0.84)} ${Math.round(h * 0.72)}, ${Math.round(w * 0.88)} ${h} Z" fill="#071310" />
      <ellipse cx="${cx}" cy="${Math.round(h * 0.62)}" rx="${Math.round(w * 0.12)}" ry="${Math.round(h * 0.26)}" fill="url(#fbGlow)" fill-opacity="0.34" />
    `;
  } else if (subject === "brain-network" || atmosphere === "cyber-grid") {
    centerLayer = `
      <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.19)}" fill="none" stroke="${palette.glow}" stroke-width="2.5" stroke-dasharray="10 6" />
      <path d="M${Math.round(w * 0.24)} ${cy} C ${Math.round(w * 0.38)} ${Math.round(cy - unit * 0.12)}, ${Math.round(w * 0.62)} ${Math.round(cy + unit * 0.12)}, ${Math.round(w * 0.76)} ${cy}" fill="none" stroke="${palette.accent}" stroke-opacity="0.6" stroke-width="2.5" />
      <circle cx="${Math.round(w * 0.35)}" cy="${Math.round(h * 0.36)}" r="8" fill="${palette.accent}" />
      <circle cx="${Math.round(w * 0.65)}" cy="${Math.round(h * 0.48)}" r="8" fill="${palette.glow}" />
    `;
  } else if (subject === "lightning-storm") {
    centerLayer = `
      <path d="M${cx} ${Math.round(h * 0.14)} L${Math.round(cx - unit * 0.05)} ${Math.round(h * 0.38)} L${Math.round(cx + unit * 0.04)} ${Math.round(h * 0.4)} L${Math.round(cx - unit * 0.03)} ${Math.round(h * 0.68)}" fill="none" stroke="#FEF9C3" stroke-width="4" filter="url(#fbSoft)" />
    `;
  } else if (subject === "sun-eclipse" || atmosphere === "sunset-horizon") {
    centerLayer = `
      <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.17)}" fill="url(#fbAccent)" fill-opacity="0.55" />
      <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.11)}" fill="#06080E" stroke="${palette.glow}" stroke-width="2.5" />
    `;
  } else if (subject === "clockwork-time" || subject === "financial-chart" || subject === "open-book" || subject === "microphone-studio") {
    centerLayer = `
      <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.17)}" fill="none" stroke="url(#fbAccent)" stroke-width="4" stroke-opacity="0.82" />
      <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.1)}" fill="none" stroke="${palette.glow}" stroke-width="2" stroke-dasharray="8 5" />
    `;
  }

  return `
    <defs>
      <linearGradient id="fbBg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${palette.bgTop}" />
        <stop offset="100%" stop-color="${palette.bgBottom}" />
      </linearGradient>
      <linearGradient id="fbAccent" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${palette.accent}" />
        <stop offset="100%" stop-color="${palette.glow}" />
      </linearGradient>
      <radialGradient id="fbGlow" cx="50%" cy="42%" r="48%">
        <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.58" />
        <stop offset="55%" stop-color="${palette.accent}" stop-opacity="0.22" />
        <stop offset="100%" stop-color="${palette.bgBottom}" stop-opacity="0" />
      </radialGradient>
      <filter id="fbSoft" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#fbBg)" />
    <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.38)}" fill="url(#fbGlow)" />
    ${centerLayer}
    <path d="M0 ${Math.round(h * 0.78)} C ${Math.round(w * 0.28)} ${Math.round(h * 0.67)}, ${Math.round(w * 0.62)} ${Math.round(h * 0.78)}, ${w} ${Math.round(h * 0.72)} L ${w} ${h} L 0 ${h} Z" fill="${palette.bgBottom}" fill-opacity="0.92" />
  `;
}

function safeParseModelJson<T>(rawText: string | undefined, fallback: T): T {
  const cleaned = String(rawText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function sanitizeSvgToDataUrl(
  rawInput: string,
  width: number,
  height: number,
  palette: { bgTop: string; bgBottom: string; accent: string; glow: string },
  subjectHint?: string,
  atmosphereHint?: string
): string {
  let inner = String(rawInput || "").trim();
  const svgMatch = inner.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  if (svgMatch) {
    inner = svgMatch[1];
  }

  // Strip unsafe, comment, or canvas-tainting elements & external references
  inner = inner
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<text[\s\S]*?<\/text>/gi, "")
    .replace(/<tspan[\s\S]*?<\/tspan>/gi, "")
    .replace(/<image\b[^>]*\/?>/gi, "")
    .replace(/<\/?svg\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:xlink:)?href\s*=\s*(?:"https?:[^"]*"|'https?:[^']*')/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;");

  const openDefs = (inner.match(/<defs\b/gi) || []).length;
  const closeDefs = (inner.match(/<\/defs>/gi) || []).length;
  const openG = (inner.match(/<g\b(?![^>]*\/>)/gi) || []).length;
  const closeG = (inner.match(/<\/g>/gi) || []).length;
  const hasBalancedStructure = openDefs === closeDefs && openG === closeG;

  const hasShapes = /<(path|circle|rect|polygon|ellipse|polyline|line)\b/i.test(
    inner
  );
  const safeBody =
    hasShapes && hasBalancedStructure
      ? inner
      : buildFallbackSceneVector(width, height, palette, subjectHint, atmosphereHint);

  const safeBgTop = /^#[0-9a-fA-F]{6}$/.test(palette.bgTop)
    ? palette.bgTop
    : "#0B1020";

  const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${safeBgTop}" />${safeBody}</svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(fullSvg, "utf8").toString("base64")}`;
}

function splitTextForTts(input: string, maxChars = 1600): string[] {
  const normalized = input.replace(/\r\n/g, "\n").trim();
  if (normalized.length <= maxChars) return [normalized];
  const sentences = normalized
    .split(/(?<=[.!؟\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current.trim());
        current = "";
      }
      for (let i = 0; i < sentence.length; i += maxChars) {
        chunks.push(sentence.slice(i, i + maxChars).trim());
      }
      continue;
    }
    if ((current ? current.length + 1 : 0) + sentence.length > maxChars) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length > 0 ? chunks : [normalized];
}

function findWavDataOffset(buf: Buffer): { dataOffset: number; dataSize: number } {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF") {
    return { dataOffset: 44, dataSize: Math.max(0, buf.length - 44) };
  }
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString("ascii", offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === "data") {
      return { dataOffset: offset + 8, dataSize: chunkSize };
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return { dataOffset: 44, dataSize: Math.max(0, buf.length - 44) };
}

function concatenateWavBuffers(wavBuffers: Buffer[]): Buffer {
  if (wavBuffers.length === 1) return wavBuffers[0];
  const first = wavBuffers[0];
  const { dataOffset: firstDataOffset } = findWavDataOffset(first);
  const header = Buffer.from(first.subarray(0, firstDataOffset));
  const pcmSegments: Buffer[] = [first.subarray(firstDataOffset)];
  for (let i = 1; i < wavBuffers.length; i++) {
    const { dataOffset } = findWavDataOffset(wavBuffers[i]);
    pcmSegments.push(wavBuffers[i].subarray(dataOffset));
  }
  const combinedPcm = Buffer.concat(pcmSegments);
  const combined = Buffer.concat([header, combinedPcm]);
  if (
    combined.length >= firstDataOffset &&
    combined.toString("ascii", 0, 4) === "RIFF"
  ) {
    combined.writeUInt32LE(combined.length - 8, 4);
    combined.writeUInt32LE(combinedPcm.length, firstDataOffset - 4);
  }
  return combined;
}

function estimateWavDurationSeconds(wavBuffer: Buffer): number {
  if (wavBuffer.length < 44 || wavBuffer.toString("ascii", 0, 4) !== "RIFF") {
    return 0;
  }
  const byteRate = wavBuffer.readUInt32LE(28);
  const { dataSize } = findWavDataOffset(wavBuffer);
  if (!byteRate) return 0;
  return Number((dataSize / byteRate).toFixed(2));
}

function createWavFromPcm(pcm: Buffer, templateWav: Buffer): Buffer {
  const { dataOffset } = findWavDataOffset(templateWav);
  const header = Buffer.from(templateWav.subarray(0, dataOffset));
  const out = Buffer.concat([header, pcm]);
  if (out.length >= dataOffset && out.toString("ascii", 0, 4) === "RIFF") {
    out.writeUInt32LE(out.length - 8, 4);
    out.writeUInt32LE(pcm.length, dataOffset - 4);
  }
  return out;
}

function sliceWavBufferByNarrations(
  wavBuffer: Buffer,
  narrations: string[]
): { audioBase64: string; mimeType: string; durationSeconds: number }[] {
  if (narrations.length <= 1) {
    return [
      {
        audioBase64: wavBuffer.toString("base64"),
        mimeType: "audio/wav",
        durationSeconds: Math.max(1.5, estimateWavDurationSeconds(wavBuffer)),
      },
    ];
  }

  const { dataOffset } = findWavDataOffset(wavBuffer);
  const pcm = wavBuffer.subarray(dataOffset);
  const sampleRate =
    wavBuffer.length >= 28 ? wavBuffer.readUInt32LE(24) || 24000 : 24000;
  const bytesPerSample = 2;
  const totalSamples = Math.floor(pcm.length / bytesPerSample);
  const weights = narrations.map((n) => Math.max(8, n.trim().length));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  const cutSamples: number[] = [0];
  let accumWeight = 0;
  const searchRadius = Math.floor(sampleRate * 1.1);
  const windowSamples = Math.max(240, Math.floor(sampleRate * 0.03));

  for (let i = 0; i < weights.length - 1; i++) {
    accumWeight += weights[i];
    const targetSample = Math.floor((accumWeight / totalWeight) * totalSamples);
    const prevCut = cutSamples[cutSamples.length - 1];
    const minSearch = Math.max(
      prevCut + Math.floor(sampleRate * 0.8),
      targetSample - searchRadius
    );
    const maxSearch = Math.min(
      totalSamples - Math.floor(sampleRate * 0.8),
      targetSample + searchRadius
    );

    let bestCut = Math.max(prevCut, Math.min(totalSamples, targetSample));
    if (maxSearch > minSearch + windowSamples) {
      let lowestEnergy = Number.POSITIVE_INFINITY;
      for (
        let s = minSearch;
        s <= maxSearch - windowSamples;
        s += Math.floor(windowSamples / 2)
      ) {
        let energy = 0;
        for (let k = 0; k < windowSamples; k += 4) {
          energy += Math.abs(pcm.readInt16LE((s + k) * 2));
        }
        if (energy < lowestEnergy) {
          lowestEnergy = energy;
          bestCut = s + Math.floor(windowSamples / 2);
        }
      }
    }
    cutSamples.push(bestCut);
  }
  cutSamples.push(totalSamples);

  const clips: { audioBase64: string; mimeType: string; durationSeconds: number }[] = [];
  for (let i = 0; i < narrations.length; i++) {
    const startByte = cutSamples[i] * 2;
    const endByte = Math.max(startByte + 2, cutSamples[i + 1] * 2);
    const slicePcm = pcm.subarray(startByte, endByte);
    const clipWav = createWavFromPcm(slicePcm, wavBuffer);
    clips.push({
      audioBase64: clipWav.toString("base64"),
      mimeType: "audio/wav",
      durationSeconds: Math.max(1.5, estimateWavDurationSeconds(clipWav)),
    });
  }
  return clips;
}

function isQuotaError(error: unknown): boolean {
  const err = error as { status?: number; message?: string };
  if (err?.status === 429) return true;
  const msg = String(err?.message || "");
  return msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota");
}

async function generateWavChunk(params: {
  text: string;
  voiceName: string;
  style: string;
  model: string;
}): Promise<Buffer> {
  const runOnce = async (modelName: string) => {
    const response = await ttsAi.models.generateContent({
      model: modelName,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: params.text,
              speechMetadata: {
                style: params.style,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: params.voiceName,
            },
          },
        },
      },
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    const audioPart = parts.find((part) => part.inlineData?.data);
    const base64Audio = audioPart?.inlineData?.data;
    if (!base64Audio) {
      throw new Error("لم يُرجِع محرك الصوت بيانات صوتية صالحة.");
    }
    return Buffer.from(base64Audio, "base64");
  };

  try {
    return await runOnce(params.model);
  } catch (err) {
    if (isQuotaError(err)) {
      const fallbackModel =
        params.model === "gemini-3.8-flash-lite-tts"
          ? "gemini-3.8-flash-tts"
          : "gemini-3.8-flash-lite-tts";
      return await runOnce(fallbackModel);
    }
    throw err;
  }
}

function isTransientError(error: unknown): boolean {
  const err = error as { status?: number; message?: string };
  if (err?.status === 503 || err?.status === 500 || err?.status === 429) {
    return true;
  }
  const msg = String(err?.message || "");
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("RESOURCE_EXHAUSTED")
  );
}

const modelCooldownUntil = new Map<string, number>();

async function generateTextWithRetryAndFallback(params: {
  contents: string;
  systemInstruction: string;
  responseMimeType?: string;
  responseSchema?: Record<string, unknown>;
  thinkingLevel?: ThinkingLevel;
}) {
  const buildConfig = (level: ThinkingLevel) => ({
    systemInstruction: params.systemInstruction,
    ...(params.responseMimeType ? { responseMimeType: params.responseMimeType } : {}),
    ...(params.responseSchema ? { responseSchema: params.responseSchema } : {}),
    thinkingConfig: { thinkingLevel: level },
  });

  const now = Date.now();
  const primaryBlocked = (modelCooldownUntil.get("gemini-4-hydrogen") || 0) > now;
  const fallbackBlocked = (modelCooldownUntil.get("gemini-3.5-flash-lite") || 0) > now;

  const sequence: { model: string; level: ThinkingLevel; waitMs: number }[] = [];
  if (!primaryBlocked) {
    sequence.push({
      model: "gemini-4-hydrogen",
      level: params.thinkingLevel ?? ThinkingLevel.MEDIUM,
      waitMs: 0,
    });
  }
  if (!fallbackBlocked) {
    sequence.push({
      model: "gemini-3.5-flash-lite",
      level: ThinkingLevel.MINIMAL,
      waitMs: primaryBlocked ? 0 : 300,
    });
  }
  if (sequence.length === 0) {
    sequence.push({
      model: "gemini-4-hydrogen",
      level: params.thinkingLevel ?? ThinkingLevel.MEDIUM,
      waitMs: 0,
    });
  }

  let lastErr: unknown;
  for (const step of sequence) {
    if (step.waitMs > 0) {
      await new Promise((r) => setTimeout(r, step.waitMs));
    }
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({
          model: step.model,
          contents: params.contents,
          config: buildConfig(step.level),
        });
      } catch (err) {
        lastErr = err;
        if (isQuotaError(err)) {
          modelCooldownUntil.set(step.model, Date.now() + 25_000);
          break;
        }
        if (!isTransientError(err)) throw err;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, attempt * 950));
        }
      }
    }
  }
  throw lastErr;
}

function extractGeminiError(
  error: unknown,
  fallback: string,
  context: "tts" | "image" | "text" = "tts"
) {
  const err = error as { status?: number; message?: string };
  let status =
    typeof err?.status === "number" && err.status >= 400 ? err.status : 500;
  const rawMsg = String(err?.message || "");

  if (isQuotaError(error)) {
    const quotaMessage =
      context === "image"
        ? "تم استنفاد الحد المجاني اليومي لتوليد الصور الذكية على الخادم حالياً. يمكنك المحاولة لاحقاً، أو تفعيل مفتاح API مدفوع في إعدادات المنصة."
        : context === "text"
          ? "تم الوصول إلى الحد الأقصى المجاني لطلبات الكتابة والسيناريو حالياً. يرجى المحاولة بعد قليل، أو المتابعة بأقسامك الحالية."
          : "تم استنفاد الحد المجاني اليومي لنموذج التعليق الصوتي (10 طلبات يومياً في الباقة المجانية). يمكنك المتابعة للمونتاج ورفع تعليقك الصوتي أو تسجيله يدوياً.";
    return {
      status: 429,
      code: "QUOTA_EXCEEDED",
      message: quotaMessage,
    };
  }

  if (isTransientError(error)) {
    return {
      status: status === 500 ? 503 : status,
      code: "SERVICE_BUSY",
      message:
        "خادم الذكاء الاصطناعي يشهد ضغطاً مؤقتاً الآن. يرجى المحاولة مرة أخرى بعد بضع ثوانٍ.",
    };
  }

  let cleanMsg = rawMsg;
  try {
    if (rawMsg.trim().startsWith("{")) {
      const parsed = JSON.parse(rawMsg);
      if (parsed?.error?.message) {
        cleanMsg = String(parsed.error.message);
      }
    }
  } catch {
    // keep rawMsg
  }

  return { status, code: "API_ERROR", message: cleanMsg || fallback };
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);

  // Stripe webhook requires raw body BEFORE express.json()
  app.post(
    "/api/stripe/webhook",
    express.raw({ type: "application/json" }),
    async (req: Request, res: Response) => {
      if (!stripeClient) {
        res.status(400).send("Stripe not configured");
        return;
      }
      const sig = req.headers["stripe-signature"];
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
      let event: Stripe.Event;

      try {
        if (webhookSecret && typeof sig === "string") {
          event = stripeClient.webhooks.constructEvent(
            req.body as Buffer,
            sig,
            webhookSecret
          );
        } else {
          event = JSON.parse((req.body as Buffer).toString("utf8")) as Stripe.Event;
        }
      } catch {
        res.status(400).send("Invalid Stripe signature");
        return;
      }

      if (event.type === "checkout.session.completed") {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.userId;
        const planId = session.metadata?.planId;
        if (userId && planId) {
          await mutateStore((store) => {
            if (store.processedStripeSessionIds.includes(session.id)) return;
            const user = store.users.find((u) => u.id === userId);
            const plan = findPlanById(store, planId);
            if (!user || !plan) return;
            store.processedStripeSessionIds.push(session.id);
            user.plan = plan.id;
            user.charLimit = plan.charLimit;
            user.clipsLimit = plan.clipsLimit;
            user.charsUsed = 0;
            user.clipsUsed = 0;
            if (typeof session.customer === "string") {
              user.stripeCustomerId = session.customer;
            }
            if (typeof session.subscription === "string") {
              user.stripeSubscriptionId = session.subscription;
            }
            appendAuditEvent(store, {
              eventType: "stripe_payment_verified",
              actor: user.username,
              detail: `تفعيل اشتراك ${plan.name} عبر Stripe Webhook`,
              ip: "stripe",
            });
          });
        }
      }

      res.json({ received: true });
    }
  );

  app.use(express.json({ limit: "35mb" }));

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Public Studio config & active plans
  app.get("/api/studio/config", (_req: Request, res: Response) => {
    const store = readStore();
    res.json({
      studioName: store.settings.studioName,
      announcementText: store.settings.announcementText,
      allowGuestCreation: store.settings.allowGuestCreation,
      defaultUiLang: store.settings.defaultUiLang,
      plans: store.plans.filter((p) => p.isActive),
      receivingChannels: getPublicReceivingChannels(store),
      stripeEnabled: Boolean(stripeClient),
    });
  });

  app.get("/api/plans", (_req: Request, res: Response) => {
    const store = readStore();
    res.json({
      plans: store.plans.filter((p) => p.isActive),
      receivingChannels: getPublicReceivingChannels(store),
      stripeEnabled: Boolean(stripeClient),
      settings: store.settings,
    });
  });

  // Owner setup status & one-time bootstrap (only if no owner exists yet)
  app.get("/api/admin/status", (_req: Request, res: Response) => {
    const store = readStore();
    res.json({
      needsBootstrap: !isAnyAdminConfigured(store),
      envManaged: Boolean(!store.admin && getEnvAdminCredentials()),
    });
  });

  app.post(
    "/api/admin/bootstrap",
    authRateLimiter(8, 15 * 60 * 1000),
    async (req: Request, res: Response) => {
      const store = readStore();
      if (isAnyAdminConfigured(store)) {
        res.status(409).json({
          error: "حساب المالك مهيأ بالفعل. استخدم تسجيل الدخول.",
        });
        return;
      }
      const username =
        typeof req.body?.username === "string" ? req.body.username.trim() : "";
      const password =
        typeof req.body?.password === "string" ? req.body.password : "";

      if (username.length < 3 || password.length < 6) {
        res.status(400).json({
          error: "اسم المستخدم (3 أحرف+) وكلمة المرور (6 أحرف+) مطلوبان.",
        });
        return;
      }

      const passwordHash = hashPassword(password);
      await mutateStore((draft) => {
        draft.admin = {
          username,
          passwordHash,
          claimedAt: new Date().toISOString(),
        };
        appendAuditEvent(draft, {
          eventType: "admin_login",
          actor: username,
          detail: "تمت التهيئة الأولية لحساب المالك",
          ip: req.ip || "unknown",
        });
      });

      const token = signSessionToken({
        sub: "admin",
        username,
        role: "admin",
      });
      res.json({ token, account: getAdminAccountProfile() });
    }
  );

  // User Registration
  app.post(
    "/api/auth/register",
    authRateLimiter(15, 15 * 60 * 1000),
    async (req: Request, res: Response) => {
      const username =
        typeof req.body?.username === "string" ? req.body.username.trim() : "";
      const displayName =
        typeof req.body?.displayName === "string"
          ? req.body.displayName.trim()
          : "";
      const password =
        typeof req.body?.password === "string" ? req.body.password : "";
      const acceptedTerms = Boolean(req.body?.acceptedTerms);

      if (!acceptedTerms) {
        res.status(400).json({ error: "يجب الموافقة على شروط الاستخدام وحقوق النشر." });
        return;
      }
      if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
        res.status(400).json({
          error: "اسم المستخدم يجب أن يكون بالإنجليزية (3 إلى 32 حرفاً).",
        });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({
          error: "كلمة المرور يجب أن تكون 6 أحرف على الأقل.",
        });
        return;
      }

      const store = readStore();
      if (
        (store.admin && store.admin.username.toLowerCase() === username.toLowerCase()) ||
        getEnvAdminCredentials()?.username.toLowerCase() === username.toLowerCase()
      ) {
        res.status(409).json({ error: "اسم المستخدم غير متاح." });
        return;
      }

      if (
        store.users.some(
          (u) => u.username.toLowerCase() === username.toLowerCase()
        )
      ) {
        res.status(409).json({ error: "اسم المستخدم مسجّل بالفعل." });
        return;
      }

      const passwordHash = hashPassword(password);
      const created = await mutateStore((draft) => {
        const freePlan = findPlanById(draft, "free");
        const now = new Date().toISOString();
        const user = {
          id: crypto.randomUUID(),
          username,
          displayName: displayName || username,
          passwordHash,
          role: "user" as const,
          plan: freePlan?.id || "free",
          charLimit:
            draft.settings.defaultFreeCharLimit || freePlan?.charLimit || 60000,
          charsUsed: 0,
          clipsLimit:
            draft.settings.defaultFreeClipsLimit || freePlan?.clipsLimit || 10,
          clipsUsed: 0,
          status: "active" as const,
          acceptedTermsAt: now,
          createdAt: now,
          lastActiveAt: now,
        };
        draft.users.push(user);
        appendAuditEvent(draft, {
          eventType: "register",
          actor: username,
          detail: "إنشاء حساب مستخدم جديد",
          ip: req.ip || "unknown",
        });
        return sanitizeUserPublic(user);
      });

      const token = signSessionToken({
        sub: created.id,
        username: created.username,
        role: "user",
      });
      res.status(201).json({ token, account: created });
    }
  );

  // Unified Sign In (Owner mm10 OR Regular User)
  app.post(
    "/api/auth/login",
    authRateLimiter(25, 15 * 60 * 1000),
    async (req: Request, res: Response) => {
      const username =
        typeof req.body?.username === "string" ? req.body.username.trim() : "";
      const password =
        typeof req.body?.password === "string" ? req.body.password : "";

      if (!username || !password) {
        res.status(400).json({ error: "اسم المستخدم وكلمة المرور مطلوبان." });
        return;
      }

      const store = readStore();
      if (verifyAdminCredentials(store, username, password)) {
        await mutateStore((draft) => {
          appendAuditEvent(draft, {
            eventType: "admin_login",
            actor: username,
            detail: "تسجيل دخول المالك (تحكم كامل)",
            ip: req.ip || "unknown",
          });
        });
        const token = signSessionToken({
          sub: "admin",
          username,
          role: "admin",
        });
        res.json({ token, account: getAdminAccountProfile() });
        return;
      }

      const user = store.users.find(
        (u) => u.username.toLowerCase() === username.toLowerCase()
      );
      if (!user || !verifyPassword(password, user.passwordHash)) {
        await mutateStore((draft) => {
          appendAuditEvent(draft, {
            eventType: "login_failed",
            actor: username,
            detail: "محاولة دخول فاشلة",
            ip: req.ip || "unknown",
          });
        });
        res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." });
        return;
      }

      if (user.status === "suspended") {
        res.status(403).json({ error: "تم تعليق هذا الحساب من قِبل المالك." });
        return;
      }

      const account = await mutateStore((draft) => {
        const target = draft.users.find((u) => u.id === user.id)!;
        target.lastActiveAt = new Date().toISOString();
        appendAuditEvent(draft, {
          eventType: "login_success",
          actor: target.username,
          detail: "تسجيل دخول مستخدم",
          ip: req.ip || "unknown",
        });
        return sanitizeUserPublic(target);
      });

      const token = signSessionToken({
        sub: account.id,
        username: account.username,
        role: "user",
      });
      res.json({ token, account });
    }
  );

  app.get("/api/auth/me", requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.auth?.role === "admin") {
      res.json({ account: getAdminAccountProfile() });
      return;
    }
    const store = readStore();
    const user = store.users.find((u) => u.id === req.auth?.sub);
    if (!user) {
      res.status(404).json({ error: "الحساب غير موجود." });
      return;
    }
    res.json({ account: sanitizeUserPublic(user) });
  });

  // Manual Subscription Request
  app.post(
    "/api/subscription/request",
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      if (req.auth?.role === "admin") {
        res.status(400).json({ error: "حساب المالك يمتلك صلاحيات غير محدودة." });
        return;
      }
      const requestedPlan = String(req.body?.requestedPlan || "").trim();
      const paymentChannel =
        typeof req.body?.paymentChannel === "string"
          ? req.body.paymentChannel.trim().slice(0, 100)
          : "";
      const transactionRef =
        typeof req.body?.transactionRef === "string"
          ? req.body.transactionRef.trim().slice(0, 120)
          : "";
      const note =
        typeof req.body?.note === "string"
          ? req.body.note.trim().slice(0, 300)
          : "";

      const store = readStore();
      const plan = findPlanById(store, requestedPlan);
      if (!plan || !plan.isActive || plan.priceUsd <= 0) {
        res.status(400).json({ error: "الباقة المطلوبة غير متاحة للترقية." });
        return;
      }

      const requestItem = await mutateStore((draft) => {
        const user = draft.users.find((u) => u.id === req.auth!.sub);
        if (!user) throw new Error("الحساب غير موجود.");
        const item = {
          id: crypto.randomUUID(),
          userId: user.id,
          username: user.username,
          requestedPlan: plan.id,
          amountUsd: plan.priceUsd,
          paymentChannel,
          transactionRef,
          note,
          status: "pending" as const,
          createdAt: new Date().toISOString(),
        };
        draft.upgradeRequests.unshift(item);
        return item;
      });

      res.status(201).json({ request: requestItem });
    }
  );

  // Stripe Checkout
  app.post(
    "/api/stripe/create-checkout-session",
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      if (!stripeClient) {
        res.status(400).json({ error: "بوابة Stripe غير مفعّلة بعد." });
        return;
      }
      if (req.auth?.role === "admin") {
        res.status(400).json({ error: "حساب المالك غير محدود." });
        return;
      }
      const planId = String(req.body?.planId || "").trim();
      const store = readStore();
      const plan = findPlanById(store, planId);
      if (!plan || !plan.isActive || plan.priceUsd <= 0) {
        res.status(400).json({ error: "الباقة المختارة غير متاحة للدفع." });
        return;
      }

      const baseUrl = getAppBaseUrl(req);
      const session = await stripeClient.checkout.sessions.create({
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: `${store.settings.studioName} — ${plan.name}`,
              },
              unit_amount: Math.round(plan.priceUsd * 100),
            },
            quantity: 1,
          },
        ],
        metadata: {
          userId: req.auth!.sub,
          planId: plan.id,
        },
        success_url: `${baseUrl}/?stripe_session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/?stripe_cancelled=1`,
      });

      res.json({ checkoutUrl: session.url, sessionId: session.id });
    }
  );

  app.post(
    "/api/stripe/verify-session",
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      if (!stripeClient) {
        res.status(400).json({ error: "بوابة Stripe غير مفعّلة." });
        return;
      }
      const sessionId =
        typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
      if (!sessionId) {
        res.status(400).json({ error: "معرف جلسة الدفع مفقود." });
        return;
      }
      const session = await stripeClient.checkout.sessions.retrieve(sessionId);
      if (session.payment_status !== "paid") {
        res.status(402).json({ error: "لم يكتمل الدفع بعد." });
        return;
      }

      const planId = session.metadata?.planId || "";
      const account = await mutateStore((store) => {
        const user = store.users.find((u) => u.id === req.auth!.sub);
        const plan = findPlanById(store, planId);
        if (!user || !plan) return null;
        if (!store.processedStripeSessionIds.includes(session.id)) {
          store.processedStripeSessionIds.push(session.id);
          user.plan = plan.id;
          user.charLimit = plan.charLimit;
          user.clipsLimit = plan.clipsLimit;
          user.charsUsed = 0;
          user.clipsUsed = 0;
          if (typeof session.customer === "string") {
            user.stripeCustomerId = session.customer;
          }
          appendAuditEvent(store, {
            eventType: "stripe_payment_verified",
            actor: user.username,
            detail: `تفعيل باقة ${plan.name} ($${plan.priceUsd})`,
            ip: req.ip || "unknown",
          });
        }
        return sanitizeUserPublic(user);
      });

      if (!account) {
        res.status(404).json({ error: "تعذّر العثور على الحساب أو الباقة." });
        return;
      }
      res.json({ account });
    }
  );

  app.post(
    "/api/stripe/customer-portal",
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      if (!stripeClient) {
        res.status(400).json({ error: "Stripe غير مهيأ." });
        return;
      }
      const store = readStore();
      const user = store.users.find((u) => u.id === req.auth!.sub);
      if (!user?.stripeCustomerId) {
        res.status(400).json({ error: "لا يوجد اشتراك Stripe مرتبط بهذا الحساب." });
        return;
      }
      const portal = await stripeClient.billingPortal.sessions.create({
        customer: user.stripeCustomerId,
        return_url: getAppBaseUrl(req),
      });
      res.json({ portalUrl: portal.url });
    }
  );

  // ======================== OWNER / ADMIN CONSOLE APIs ========================

  app.get("/api/admin/overview", requireAdmin, (_req: AuthedRequest, res: Response) => {
    const store = readStore();
    const totalCharsUsed = store.users.reduce((s, u) => s + u.charsUsed, 0);
    const totalClipsUsed = store.users.reduce((s, u) => s + u.clipsUsed, 0);
    const activePaidUsers = store.users.filter((u) => u.plan !== "free").length;
    const pendingRequests = store.upgradeRequests.filter(
      (r) => r.status === "pending"
    ).length;

    const approvedRevenue = store.upgradeRequests
      .filter((r) => r.status === "approved")
      .reduce((s, r) => s + (r.amountUsd || 0), 0);
    const withdrawnUsd = store.withdrawals.reduce(
      (s, w) => s + (w.amountUsd || 0),
      0
    );

    res.json({
      users: store.users.map(sanitizeUserPublic),
      plans: store.plans,
      upgradeRequests: store.upgradeRequests,
      payoutAccounts: store.payoutAccounts.map(sanitizePayoutAccountForAdmin),
      withdrawals: store.withdrawals,
      auditLog: store.auditLog,
      settings: store.settings,
      stripeEnabled: Boolean(stripeClient),
      stats: {
        totalUsers: store.users.length,
        activePaidUsers,
        totalCharsUsed,
        totalClipsUsed,
        pendingRequests,
        grossRevenueUsd: Number(approvedRevenue.toFixed(2)),
        withdrawnUsd: Number(withdrawnUsd.toFixed(2)),
        availableBalanceUsd: Number(Math.max(0, approvedRevenue - withdrawnUsd).toFixed(2)),
      },
    });
  });

  // Dynamic Plan Creation
  app.post("/api/admin/plans", requireAdmin, async (req: AuthedRequest, res: Response) => {
    const rawId =
      typeof req.body?.id === "string"
        ? req.body.id
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, "-")
        : "";
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const priceUsd = Math.max(0, Number(req.body?.priceUsd) || 0);
    const priceLabel =
      typeof req.body?.priceLabel === "string" && req.body.priceLabel.trim()
        ? req.body.priceLabel.trim()
        : `$${priceUsd} / month`;
    const charLimit = Math.max(500, Number(req.body?.charLimit) || 50000);
    const clipsLimit = Math.max(1, Number(req.body?.clipsLimit) || 30);
    const maxScenesPerVideo = Math.max(
      3,
      Math.min(20, Number(req.body?.maxScenesPerVideo) || 12)
    );
    const isActive = req.body?.isActive !== false;
    const isFeatured = Boolean(req.body?.isFeatured);
    const features = Array.isArray(req.body?.features)
      ? req.body.features.map((f: unknown) => String(f).trim()).filter(Boolean)
      : [];

    if (!name) {
      res.status(400).json({ error: "اسم الباقة مطلوب." });
      return;
    }

    const planId = rawId || `plan-${Date.now()}`;
    const store = readStore();
    if (store.plans.some((p) => p.id === planId)) {
      res.status(409).json({ error: "يوجد باقة بنفس المعرّف بالفعل." });
      return;
    }

    const created = await mutateStore((draft) => {
      const plan = {
        id: planId,
        name,
        priceUsd,
        priceLabel,
        charLimit,
        clipsLimit,
        maxScenesPerVideo,
        isActive,
        isFeatured,
        features,
      };
      draft.plans.push(plan);
      appendAuditEvent(draft, {
        eventType: "plan_created",
        actor: req.auth!.username,
        detail: `إنشاء باقة جديدة: ${name} ($${priceUsd})`,
        ip: req.ip || "unknown",
      });
      return plan;
    });

    res.status(201).json({ plan: created });
  });

  // Dynamic Plan Edit
  app.patch(
    "/api/admin/plans/:id",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const planId = String(req.params.id || "");
      const updated = await mutateStore((draft) => {
        const plan = findPlanById(draft, planId);
        if (!plan) return null;

        if (typeof req.body?.name === "string" && req.body.name.trim()) {
          plan.name = req.body.name.trim();
        }
        if (typeof req.body?.priceUsd === "number" && req.body.priceUsd >= 0) {
          plan.priceUsd = req.body.priceUsd;
        }
        if (
          typeof req.body?.priceLabel === "string" &&
          req.body.priceLabel.trim()
        ) {
          plan.priceLabel = req.body.priceLabel.trim();
        }
        if (typeof req.body?.charLimit === "number" && req.body.charLimit >= 100) {
          plan.charLimit = req.body.charLimit;
        }
        if (typeof req.body?.clipsLimit === "number" && req.body.clipsLimit >= 1) {
          plan.clipsLimit = req.body.clipsLimit;
        }
        if (typeof req.body?.maxScenesPerVideo === "number") {
          plan.maxScenesPerVideo = Math.max(
            3,
            Math.min(20, req.body.maxScenesPerVideo)
          );
        }
        if (typeof req.body?.isActive === "boolean") {
          plan.isActive = req.body.isActive;
        }
        if (typeof req.body?.isFeatured === "boolean") {
          plan.isFeatured = req.body.isFeatured;
        }
        if (Array.isArray(req.body?.features)) {
          plan.features = req.body.features
            .map((f: unknown) => String(f).trim())
            .filter(Boolean);
        }

        appendAuditEvent(draft, {
          eventType: "plan_updated",
          actor: req.auth!.username,
          detail: `تعديل الباقة: ${plan.name}`,
          ip: req.ip || "unknown",
        });
        return plan;
      });

      if (!updated) {
        res.status(404).json({ error: "الباقة غير موجودة." });
        return;
      }
      res.json({ plan: updated });
    }
  );

  // Dynamic Plan Delete
  app.delete(
    "/api/admin/plans/:id",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const planId = String(req.params.id || "");
      if (planId === "free") {
        res.status(400).json({ error: "لا يمكن حذف الباقة المجانية الأساسية، يمكنك تعديلها فقط." });
        return;
      }
      const deleted = await mutateStore((draft) => {
        const idx = draft.plans.findIndex((p) => p.id === planId);
        if (idx === -1) return false;
        const [removed] = draft.plans.splice(idx, 1);
        appendAuditEvent(draft, {
          eventType: "plan_deleted",
          actor: req.auth!.username,
          detail: `حذف الباقة: ${removed.name}`,
          ip: req.ip || "unknown",
        });
        return true;
      });

      if (!deleted) {
        res.status(404).json({ error: "الباقة غير موجودة." });
        return;
      }
      res.json({ ok: true });
    }
  );

  // Global Platform Settings Update (Owner edits everything)
  app.patch(
    "/api/admin/settings",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const settings = await mutateStore((draft) => {
        if (
          typeof req.body?.studioName === "string" &&
          req.body.studioName.trim()
        ) {
          draft.settings.studioName = req.body.studioName.trim().slice(0, 80);
        }
        if (typeof req.body?.announcementText === "string") {
          draft.settings.announcementText = req.body.announcementText
            .trim()
            .slice(0, 240);
        }
        if (
          typeof req.body?.defaultFreeCharLimit === "number" &&
          req.body.defaultFreeCharLimit >= 100
        ) {
          draft.settings.defaultFreeCharLimit = req.body.defaultFreeCharLimit;
        }
        if (
          typeof req.body?.defaultFreeClipsLimit === "number" &&
          req.body.defaultFreeClipsLimit >= 1
        ) {
          draft.settings.defaultFreeClipsLimit = req.body.defaultFreeClipsLimit;
        }
        if (typeof req.body?.allowGuestCreation === "boolean") {
          draft.settings.allowGuestCreation = req.body.allowGuestCreation;
        }
        if (
          ["ar", "en", "fr", "es", "tr"].includes(String(req.body?.defaultUiLang))
        ) {
          draft.settings.defaultUiLang = req.body.defaultUiLang;
        }
        appendAuditEvent(draft, {
          eventType: "settings_updated",
          actor: req.auth!.username,
          detail: "تحديث الإعدادات العامة للمنصة",
          ip: req.ip || "unknown",
        });
        return draft.settings;
      });
      res.json({ settings });
    }
  );

  // Update Owner Username / Password
  app.post(
    "/api/admin/credentials",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const currentPassword =
        typeof req.body?.currentPassword === "string"
          ? req.body.currentPassword
          : "";
      const newUsername =
        typeof req.body?.newUsername === "string"
          ? req.body.newUsername.trim()
          : "";
      const newPassword =
        typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

      const store = readStore();
      if (!verifyAdminCredentials(store, req.auth!.username, currentPassword)) {
        res.status(403).json({ error: "كلمة المرور الحالية غير صحيحة." });
        return;
      }
      if (newUsername && newUsername.length < 3) {
        res.status(400).json({ error: "اسم المستخدم يجب أن يكون 3 أحرف على الأقل." });
        return;
      }
      if (newPassword && newPassword.length < 6) {
        res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل." });
        return;
      }

      const nextUsername =
        newUsername || store.admin?.username || req.auth!.username;
      const nextHash = newPassword
        ? hashPassword(newPassword)
        : store.admin?.passwordHash || hashPassword(currentPassword);

      await mutateStore((draft) => {
        draft.admin = {
          username: nextUsername,
          passwordHash: nextHash,
          claimedAt: draft.admin?.claimedAt || new Date().toISOString(),
        };
        appendAuditEvent(draft, {
          eventType: "credentials_updated",
          actor: req.auth!.username,
          detail: `تحديث بيانات دخول المالك (${nextUsername})`,
          ip: req.ip || "unknown",
        });
      });

      const nextToken = signSessionToken({
        sub: "admin",
        username: nextUsername,
        role: "admin",
      });
      res.json({ token: nextToken, account: getAdminAccountProfile() });
    }
  );

  // Update User Plan / Quotas / Status
  app.patch(
    "/api/admin/users/:id",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const userId = String(req.params.id || "");
      const updated = await mutateStore((draft) => {
        const user = draft.users.find((u) => u.id === userId);
        if (!user) return null;

        if (typeof req.body?.plan === "string") {
          const planDef = findPlanById(draft, req.body.plan);
          if (planDef) {
            user.plan = planDef.id;
            if (req.body?.applyPlanDefaults) {
              user.charLimit = planDef.charLimit;
              user.clipsLimit = planDef.clipsLimit;
            }
          }
        }
        if (typeof req.body?.charLimit === "number" && req.body.charLimit >= 0) {
          user.charLimit = req.body.charLimit;
        }
        if (typeof req.body?.clipsLimit === "number" && req.body.clipsLimit >= 0) {
          user.clipsLimit = req.body.clipsLimit;
        }
        if (req.body?.resetUsage) {
          user.charsUsed = 0;
          user.clipsUsed = 0;
        }
        if (req.body?.status === "active" || req.body?.status === "suspended") {
          user.status = req.body.status;
        }

        appendAuditEvent(draft, {
          eventType: "user_updated",
          actor: req.auth!.username,
          detail: `تعديل حساب ${user.username} (${user.plan})`,
          ip: req.ip || "unknown",
        });
        return sanitizeUserPublic(user);
      });

      if (!updated) {
        res.status(404).json({ error: "المستخدم غير موجود." });
        return;
      }
      res.json({ user: updated });
    }
  );

  app.delete(
    "/api/admin/users/:id",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const userId = String(req.params.id || "");
      const ok = await mutateStore((draft) => {
        const idx = draft.users.findIndex((u) => u.id === userId);
        if (idx === -1) return false;
        const [removed] = draft.users.splice(idx, 1);
        appendAuditEvent(draft, {
          eventType: "user_deleted",
          actor: req.auth!.username,
          detail: `حذف حساب المستخدم ${removed.username}`,
          ip: req.ip || "unknown",
        });
        return true;
      });
      if (!ok) {
        res.status(404).json({ error: "المستخدم غير موجود." });
        return;
      }
      res.json({ ok: true });
    }
  );

  app.post(
    "/api/admin/requests/:id",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const reqId = String(req.params.id || "");
      const action = req.body?.action;
      if (action !== "approve" && action !== "reject") {
        res.status(400).json({ error: "إجراء غير صالح." });
        return;
      }

      const item = await mutateStore((draft) => {
        const r = draft.upgradeRequests.find((x) => x.id === reqId);
        if (!r || r.status !== "pending") return null;
        r.status = action === "approve" ? "approved" : "rejected";
        r.resolvedAt = new Date().toISOString();

        if (action === "approve") {
          const user = draft.users.find((u) => u.id === r.userId);
          const plan = findPlanById(draft, r.requestedPlan);
          if (user && plan) {
            user.plan = plan.id;
            user.charLimit = plan.charLimit;
            user.clipsLimit = plan.clipsLimit;
            user.charsUsed = 0;
            user.clipsUsed = 0;
          }
          appendAuditEvent(draft, {
            eventType: "plan_approved",
            actor: req.auth!.username,
            detail: `الموافقة على ترقية ${r.username} إلى ${r.requestedPlan}`,
            ip: req.ip || "unknown",
          });
        }
        return r;
      });

      if (!item) {
        res.status(404).json({ error: "الطلب غير موجود أو تمت معالجته مسبقاً." });
        return;
      }
      res.json({ request: item });
    }
  );

  // Payout accounts & Withdrawals (AES-256-GCM encrypted)
  app.post(
    "/api/admin/payout-accounts",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const currentPassword = String(req.body?.currentPassword || "");
      const store = readStore();
      if (!verifyAdminCredentials(store, req.auth!.username, currentPassword)) {
        res.status(403).json({ error: "كلمة المرور غير صحيحة." });
        return;
      }

      const label = String(req.body?.label || "").trim();
      const methodType = String(req.body?.methodType || "instapay") as PayoutMethodType;
      const providerName = String(req.body?.providerName || "").trim();
      const beneficiaryName = String(req.body?.beneficiaryName || "").trim();
      const accountIdentifier = String(req.body?.accountIdentifier || "").trim();
      const publicReceivingHint = String(req.body?.publicReceivingHint || "").trim();

      if (!label || !providerName || !beneficiaryName || !accountIdentifier) {
        res.status(400).json({ error: "يرجى إكمال جميع بيانات حساب السحب." });
        return;
      }

      const acc = await mutateStore((draft) => {
        if (req.body?.isDefault) {
          draft.payoutAccounts.forEach((p) => {
            p.isDefault = false;
          });
        }
        const created = {
          id: crypto.randomUUID(),
          label,
          methodType,
          providerName,
          beneficiaryName,
          encryptedIdentifier: encryptSensitiveValue(accountIdentifier),
          maskedIdentifier: maskIdentifier(accountIdentifier),
          publicReceivingHint,
          isDefault: Boolean(req.body?.isDefault || draft.payoutAccounts.length === 0),
          createdAt: new Date().toISOString(),
        };
        draft.payoutAccounts.push(created);
        appendAuditEvent(draft, {
          eventType: "payout_added",
          actor: req.auth!.username,
          detail: `إضافة حساب سحب مشفّر: ${label}`,
          ip: req.ip || "unknown",
        });
        return sanitizePayoutAccountForAdmin(created);
      });

      res.status(201).json({ payoutAccount: acc });
    }
  );

  app.delete(
    "/api/admin/payout-accounts/:id",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const currentPassword = String(req.body?.currentPassword || "");
      const store = readStore();
      if (!verifyAdminCredentials(store, req.auth!.username, currentPassword)) {
        res.status(403).json({ error: "كلمة المرور غير صحيحة." });
        return;
      }
      const id = String(req.params.id || "");
      const deleted = await mutateStore((draft) => {
        const idx = draft.payoutAccounts.findIndex((p) => p.id === id);
        if (idx === -1) return false;
        const [removed] = draft.payoutAccounts.splice(idx, 1);
        appendAuditEvent(draft, {
          eventType: "payout_removed",
          actor: req.auth!.username,
          detail: `حذف حساب السحب: ${removed.label}`,
          ip: req.ip || "unknown",
        });
        return true;
      });
      if (!deleted) {
        res.status(404).json({ error: "الحساب غير موجود." });
        return;
      }
      res.json({ ok: true });
    }
  );

  app.post(
    "/api/admin/withdraw",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const currentPassword = String(req.body?.currentPassword || "");
      const store = readStore();
      if (!verifyAdminCredentials(store, req.auth!.username, currentPassword)) {
        res.status(403).json({ error: "كلمة المرور غير صحيحة." });
        return;
      }
      const payoutAccountId = String(req.body?.payoutAccountId || "");
      const amountUsd = Number(req.body?.amountUsd) || 0;
      if (amountUsd <= 0) {
        res.status(400).json({ error: "المبلغ غير صالح." });
        return;
      }
      const acc = store.payoutAccounts.find((p) => p.id === payoutAccountId);
      if (!acc) {
        res.status(404).json({ error: "حساب السحب غير موجود." });
        return;
      }

      const w = await mutateStore((draft) => {
        const record = {
          id: crypto.randomUUID(),
          payoutAccountId: acc.id,
          payoutAccountLabel: acc.label,
          maskedDestination: acc.maskedIdentifier,
          amountUsd,
          source: "manual" as const,
          status: "completed" as const,
          createdAt: new Date().toISOString(),
        };
        draft.withdrawals.unshift(record);
        appendAuditEvent(draft, {
          eventType: "withdrawal",
          actor: req.auth!.username,
          detail: `سحب $${amountUsd} إلى ${acc.label}`,
          ip: req.ip || "unknown",
        });
        return record;
      });
      res.status(201).json({ withdrawal: w });
    }
  );

  app.get(
    "/api/admin/stripe-balance",
    requireAdmin,
    async (_req: AuthedRequest, res: Response) => {
      if (!stripeClient) {
        res.json({ configured: false });
        return;
      }
      try {
        const [bal, payouts] = await Promise.all([
          stripeClient.balance.retrieve(),
          stripeClient.payouts.list({ limit: 5 }),
        ]);
        const usdAvail =
          (bal.available.find((a) => a.currency === "usd")?.amount || 0) / 100;
        const usdPend =
          (bal.pending.find((a) => a.currency === "usd")?.amount || 0) / 100;
        res.json({
          configured: true,
          availableUsd: usdAvail,
          pendingUsd: usdPend,
          externalBanks: [],
          recentPayouts: payouts.data.map((p) => ({
            id: p.id,
            amountUsd: p.amount / 100,
            currency: p.currency,
            status: p.status,
            arrivalDate: new Date(p.arrival_date * 1000).toISOString(),
            createdAt: new Date(p.created * 1000).toISOString(),
          })),
        });
      } catch (err: unknown) {
        res.json({
          configured: true,
          error: err instanceof Error ? err.message : "Stripe error",
        });
      }
    }
  );

  app.post(
    "/api/admin/stripe-payout",
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      if (!stripeClient) {
        res.status(400).json({ error: "Stripe غير مهيأ." });
        return;
      }
      const currentPassword = String(req.body?.currentPassword || "");
      const store = readStore();
      if (!verifyAdminCredentials(store, req.auth!.username, currentPassword)) {
        res.status(403).json({ error: "كلمة المرور غير صحيحة." });
        return;
      }
      const amountUsd = Number(req.body?.amountUsd) || 0;
      if (amountUsd < 1) {
        res.status(400).json({ error: "الحد الأدنى للتحويل هو $1." });
        return;
      }
      try {
        const payout = await stripeClient.payouts.create({
          amount: Math.round(amountUsd * 100),
          currency: "usd",
        });
        await mutateStore((draft) => {
          draft.withdrawals.unshift({
            id: crypto.randomUUID(),
            payoutAccountId: "stripe-bank",
            payoutAccountLabel: "Stripe Bank Payout",
            maskedDestination: "Bank",
            amountUsd,
            source: "stripe",
            stripePayoutId: payout.id,
            status: "in_transit",
            createdAt: new Date().toISOString(),
          });
          appendAuditEvent(draft, {
            eventType: "stripe_payout",
            actor: req.auth!.username,
            detail: `تحويل بنكي عبر Stripe ($${amountUsd})`,
            ip: req.ip || "unknown",
          });
        });
        res.json({ payout: { stripePayoutId: payout.id } });
      } catch (err: unknown) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "تعذّر تنفيذ التحويل.",
        });
      }
    }
  );

  // ======================== AI VIDEO GENERATION APIs ========================

  // 1. Written Story -> Deeply Context-Aware Directed Storyboard JSON
  app.post("/api/video/story-to-storyboard", async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم. يرجى التحقق من Settings > Secrets.",
        });
        return;
      }

      const storyText =
        typeof req.body?.storyText === "string" ? req.body.storyText.trim() : "";
      if (!storyText) {
        res.status(400).json({ error: "يرجى كتابة القصة أو النص أولاً." });
        return;
      }
      if (storyText.length > 60000) {
        res.status(400).json({ error: "الحد الأقصى للقصة هو 60,000 حرف." });
        return;
      }

      const gate = checkVideoAccessAndQuota(req, storyText.length);
      if (!gate.ok) {
        res.status(gate.status).json({ error: gate.error, code: gate.code });
        return;
      }

      const platform = String(req.body?.platform || "reels_9_16");
      const stylePreset = String(req.body?.stylePreset || "cinematic_documentary");
      const languageLabel = String(req.body?.languageLabel || "العربية");
      const dialectLabel = String(req.body?.dialectLabel || "العربية الفصحى");
      const dialectInstruction = String(req.body?.dialectInstruction || "");
      const sceneCount = Math.max(3, Math.min(20, Number(req.body?.sceneCount) || 6));

      const platformContext =
        platform === "reels_9_16"
          ? "Vertical 9:16 TikTok / Instagram Reels / YouTube Shorts — punchy hook in scene 1, fast visual rhythm, dynamic framing."
          : platform === "square_1_1"
            ? "Square 1:1 Social Feed video — clear focal framing and balanced pacing."
            : "Widescreen 16:9 YouTube cinematic storytelling — immersive pacing and rich documentary narration.";

      const systemInstruction = [
        "You are an Academy-Award-caliber Film Director, Cinematographer, Screenwriter, and Concept Art Director.",
        `Target video format: ${platformContext}`,
        `Visual style preset: ${stylePreset}.`,
        `Target narration language & dialect: ${languageLabel} (${dialectLabel}). ${dialectInstruction}`,
        `Divide and adapt the user's story chronologically into EXACTLY ${sceneCount} tightly synchronized, context-driven scenes covering the entire arc from opening to finale.`,
        "SCENE COORDINATES & VISUAL ACCURACY DIRECTIVE (CRITICAL):",
        "- Every scene's `visualCue` MUST specify exact spatial coordinates & cinematic composition directly grounded in that paragraph's action: exact location/setting, specific characters (posture, position in frame left/center/right, silhouette or attire), key objects/props, time of day, weather/lighting direction (e.g. 'low golden sun behind eastern dunes casting long shadows left'), and shot type (e.g. 'extreme wide establishing shot', 'dramatic low-angle close-up', 'aerial tracking shot').",
        "- Never repeat generic backgrounds; advance the physical location, time, lighting, and dramatic action chronologically as the story unfolds.",
        "- Choose `visualSubject` carefully from the allowed enum to match the spoken subject:",
        "  * space/planets/astronomy/future -> `spacecraft` + atmosphere `cosmos`",
        "  * AI/technology/brain/data/coding/ideas -> `brain-network` + atmosphere `cyber-grid`",
        "  * money/business/growth/economy/crypto -> `financial-chart` + atmosphere `city-night` or `cyber-grid`",
        "  * desert/sand/history/journey/caravan -> `desert-caravan` + atmosphere `desert`",
        "  * time/clocks/age/countdown/deadlines -> `clockwork-time` + atmosphere `architecture`",
        "  * danger/crisis/power/shock/energy -> `lightning-storm` + atmosphere `city-night` or `mountains`",
        "  * ocean/water/depth/mystery/calm -> `ocean-depths` + atmosphere `ocean`",
        "  * mountain/challenge/goal/victory -> `mountain-summit` + atmosphere `mountains`",
        "  * nature/life/growth/peace/forest -> `forest-path` + atmosphere `forest`",
        "  * cities/modern life/night/traffic -> `city-skyline` + atmosphere `city-night`",
        "  * podcast/interview/voice/speaking -> `microphone-studio` + atmosphere `studio-minimal`",
        "  * knowledge/study/storytelling/wisdom -> `open-book` + atmosphere `architecture`",
        "  * dawn/hope/revelation/cosmos -> `sun-eclipse` + atmosphere `sunset-horizon`",
        "  * ancient civilization/heritage/temples -> `ancient-arch` + atmosphere `architecture`",
        "- Never repeat the exact same visualSubject + atmosphere across two consecutive scenes.",
        "- Preserve substantial narrative richness in `narration` in the exact requested target language & dialect (3-6 rich sentences per scene for long epic stories; 1-3 punchy sentences for short reels) so important events from the input text are not lost.",
        "- Fill `kineticKeywords` with 1 to 3 exact dramatic words copied verbatim from `narration`.",
        "- Fill `chapterLabel` with a crisp 1-2 word semantic beat label in the narration language.",
        "- Write `overlayHeadline` (2-5 impactful words) and high-contrast cinematic `palette` hex colors.",
        "- Produce `projectTitle`, `hookLine`, `youtubeTitle`, `youtubeDescription`, `hashtags`, and `musicMood`.",
      ].join("\n");

      const response = await generateTextWithRetryAndFallback({
        contents: storyText,
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: STORYBOARD_SCHEMA,
        thinkingLevel: ThinkingLevel.MEDIUM,
      });

      const parsed = safeParseModelJson<Record<string, unknown>>(response.text, {});
      const storyboard = normalizeStoryboardPayload(parsed);

      if (storyboard.scenes.length === 0) {
        throw new Error("تعذّر تقسيم القصة إلى مشاهد. حاول كتابة قصة أطول قليلاً.");
      }

      const updatedAccount = await consumeVideoQuota(
        gate.auth,
        storyText.length,
        true
      );

      res.json({ storyboard, account: updatedAccount });
    } catch (error: unknown) {
      console.error("story-to-storyboard failed:", error);
      const { status, code, message } = extractGeminiError(
        error,
        "تعذّر تحويل القصة إلى سيناريو ومشاهد.",
        "text"
      );
      res.status(status).json({ error: message, code });
    }
  });

  // 2. Uploaded / Recorded Audio -> Transcribe -> Synced Context-Aware Storyboard
  app.post("/api/video/audio-to-storyboard", async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم.",
        });
        return;
      }

      const gate = checkVideoAccessAndQuota(req, 500);
      if (!gate.ok) {
        res.status(gate.status).json({ error: gate.error, code: gate.code });
        return;
      }

      const audioBase64 =
        typeof req.body?.audioBase64 === "string" ? req.body.audioBase64.trim() : "";
      const mimeType =
        typeof req.body?.mimeType === "string" && req.body.mimeType.startsWith("audio/")
          ? req.body.mimeType
          : "audio/webm";
      const durationSeconds = Math.max(
        2,
        Math.min(600, Number(req.body?.durationSeconds) || 20)
      );
      const platform = String(req.body?.platform || "reels_9_16");
      const stylePreset = String(req.body?.stylePreset || "viral_reels");
      const requestedScenes = Math.max(
        3,
        Math.min(20, Number(req.body?.sceneCount) || Math.min(10, Math.max(3, Math.round(durationSeconds / 5))))
      );

      if (!audioBase64) {
        res.status(400).json({ error: "لم يتم استلام بيانات الملف الصوتي." });
        return;
      }

      const transcribeRes = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: "Transcribe this audio accurately verbatim in its original spoken language. Preserve natural punctuation and sentence breaks.",
            },
          ],
        },
      });

      const transcript = (transcribeRes.text ?? "").trim();
      if (!transcript) {
        res.status(422).json({
          error: "لم يتمكن المحرك من استخراج كلام واضح من المقطع الصوتي. تأكد من وضوح الصوت.",
        });
        return;
      }

      const systemInstruction = [
        "You are an elite Film Director & Motion Designer creating synchronized, deeply context-aware visual scenes for an existing voice recording.",
        `Total exact audio duration: ${durationSeconds.toFixed(2)} seconds.`,
        `Target format: ${platform}. Visual style: ${stylePreset}.`,
        `Divide the transcript chronologically into ${requestedScenes} visual scenes.`,
        "CRITICAL RULES:",
        "1. Keep `narration` as the EXACT verbatim segment of the transcript spoken during that scene.",
        `2. Scene \`durationSec\` sum should approximate ${durationSeconds.toFixed(2)}s proportionally to word count.`,
        "3. Select `visualSubject`, `atmosphere`, `motif`, `particleEffect`, `cameraMotion`, `transition`, and `palette` so each scene visually depicts the exact meaning of the spoken words at that moment.",
        "4. Populate `kineticKeywords` with 1-3 impactful verbatim words from that scene's `narration`, and `chapterLabel` with a 1-2 word semantic tag.",
        "5. Generate `projectTitle`, `hookLine`, `youtubeTitle`, `youtubeDescription`, `hashtags`, and `musicMood` in the transcript language.",
      ].join("\n");

      const boardRes = await generateTextWithRetryAndFallback({
        contents: `Transcript:\n${transcript}`,
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: STORYBOARD_SCHEMA,
        thinkingLevel: ThinkingLevel.MEDIUM,
      });

      const parsed = safeParseModelJson<Record<string, unknown>>(boardRes.text, {});
      const storyboard = normalizeStoryboardPayload(parsed, durationSeconds);

      const updatedAccount = await consumeVideoQuota(
        gate.auth,
        transcript.length,
        true
      );

      res.json({ transcript, storyboard, account: updatedAccount });
    } catch (error: unknown) {
      console.error("audio-to-storyboard failed:", error);
      const { status, code, message } = extractGeminiError(
        error,
        "تعذّر تحليل المقطع الصوتي وبناء مشاهد الفيديو.",
        "text"
      );
      res.status(status).json({ error: message, code });
    }
  });

  // 3. Batch Story TTS (single API call)
  app.post("/api/video/tts-story", async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم." });
        return;
      }

      const gate = checkVideoAccessAndQuota(req, 0);
      if (!gate.ok) {
        res.status(gate.status).json({ error: gate.error, code: gate.code });
        return;
      }

      const rawNarrations = Array.isArray(req.body?.narrations)
        ? req.body.narrations.map((n: unknown) => String(n || "").trim())
        : [];
      const narrations = rawNarrations.filter(Boolean);

      if (narrations.length === 0) {
        res.status(400).json({ error: "لا توجد نصوص لتوليد الصوت." });
        return;
      }

      const voiceName = ALLOWED_VOICES.has(req.body?.voiceName)
        ? req.body.voiceName
        : "Charon";
      const model = ALLOWED_TTS_MODELS.has(req.body?.model)
        ? req.body.model
        : "gemini-3.8-flash-lite-tts";
      const dialectInstruction =
        typeof req.body?.dialectInstruction === "string"
          ? req.body.dialectInstruction.trim().slice(0, 180)
          : "";
      const toneInstruction =
        typeof req.body?.toneInstruction === "string"
          ? req.body.toneInstruction.trim().slice(0, 180)
          : "";

      const composedStyle =
        [dialectInstruction, toneInstruction]
          .filter(Boolean)
          .join(". ")
          .slice(0, 320) ||
        "Clear, expressive professional narrator with natural pauses between paragraphs";

      const joinedText = narrations.join(" ... \n\n");
      const segments = splitTextForTts(joinedText, 1800);
      const wavBuffers: Buffer[] = [];
      for (const seg of segments) {
        wavBuffers.push(
          await generateWavChunk({
            text: seg,
            voiceName,
            style: composedStyle,
            model,
          })
        );
      }

      const masterWav = concatenateWavBuffers(wavBuffers);
      const clips = sliceWavBufferByNarrations(masterWav, narrations);

      res.json({ clips });
    } catch (error: unknown) {
      console.error("tts-story failed:", error);
      const { status, code, message } = extractGeminiError(
        error,
        "تعذّر توليد التعليق الصوتي للقصة."
      );
      res.status(status).json({ error: message, code });
    }
  });

  // 4. Single Scene TTS Regeneration
  app.post("/api/video/tts-scene", async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم." });
        return;
      }

      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (!text) {
        res.status(400).json({ error: "نص المشهد فارغ." });
        return;
      }

      const gate = checkVideoAccessAndQuota(req, text.length);
      if (!gate.ok) {
        res.status(gate.status).json({ error: gate.error, code: gate.code });
        return;
      }

      const voiceName = ALLOWED_VOICES.has(req.body?.voiceName)
        ? req.body.voiceName
        : "Charon";
      const model = ALLOWED_TTS_MODELS.has(req.body?.model)
        ? req.body.model
        : "gemini-3.8-flash-lite-tts";
      const dialectInstruction =
        typeof req.body?.dialectInstruction === "string"
          ? req.body.dialectInstruction.trim().slice(0, 180)
          : "";
      const toneInstruction =
        typeof req.body?.toneInstruction === "string"
          ? req.body.toneInstruction.trim().slice(0, 180)
          : "";

      const composedStyle =
        [dialectInstruction, toneInstruction]
          .filter(Boolean)
          .join(". ")
          .slice(0, 320) ||
        "Clear, expressive professional narrator with natural pacing";

      const segments = splitTextForTts(text, 1600);
      const wavBuffers: Buffer[] = [];
      for (const seg of segments) {
        wavBuffers.push(
          await generateWavChunk({
            text: seg,
            voiceName,
            style: composedStyle,
            model,
          })
        );
      }

      const finalWav = concatenateWavBuffers(wavBuffers);
      const durationSeconds = Math.max(1.5, estimateWavDurationSeconds(finalWav));

      const updatedAccount = await consumeVideoQuota(
        gate.auth,
        text.length,
        false
      );

      res.json({
        audioBase64: finalWav.toString("base64"),
        mimeType: "audio/wav",
        durationSeconds,
        account: updatedAccount,
      });
    } catch (error: unknown) {
      console.error("tts-scene failed:", error);
      const { status, code, message } = extractGeminiError(
        error,
        "تعذّر توليد التعليق الصوتي للمشهد."
      );
      res.status(status).json({ error: message, code });
    }
  });

  // 5. AI Story Idea -> Full Engaging Story Script (Epic 2,000+ Words or Short Reels)
  app.post("/api/video/write-story", async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم." });
        return;
      }

      const gate = checkVideoAccessAndQuota(req, 0);
      if (!gate.ok) {
        res.status(gate.status).json({ error: gate.error, code: gate.code });
        return;
      }

      const idea = typeof req.body?.idea === "string" ? req.body.idea.trim() : "";
      if (idea.length < 4) {
        res.status(400).json({ error: "يرجى كتابة فكرة أو عنوان قصير للقصة." });
        return;
      }

      const languageLabel = String(req.body?.languageLabel || "العربية");
      const dialectLabel = String(req.body?.dialectLabel || "العربية الفصحى");
      const platform = String(req.body?.platform || "reels_9_16");
      const lengthMode = req.body?.lengthMode === "short" ? "short" : "epic";
      const sceneCount = Math.max(
        3,
        Math.min(20, Number(req.body?.sceneCount) || (lengthMode === "epic" ? 12 : 5))
      );

      const countWords = (txt: string) =>
        txt.trim().split(/\s+/).filter(Boolean).length;

      if (lengthMode === "short") {
        const response = await generateTextWithRetryAndFallback({
          contents: `Story Idea / Topic:\n${idea}`,
          systemInstruction: [
            "You are a master Storyteller and Screenwriter.",
            `Write a tight, gripping story in ${languageLabel} (${dialectLabel}).`,
            platform === "youtube_16_9"
              ? "Style: vivid cinematic narrative with strong visual landmarks."
              : "Style: fast-paced viral TikTok/Reels narrative with an irresistible opening hook.",
            `Structure the story into ${sceneCount} crisp paragraphs so each paragraph translates into a distinct visual scene.`,
            "Return ONLY the story text itself without titles, scene numbers, or markdown bullets.",
          ].join("\n"),
          thinkingLevel: ThinkingLevel.LOW,
        });

        const storyText = (response.text ?? "").trim();
        if (!storyText) {
          throw new Error("تعذّر توليد نص القصة.");
        }
        res.json({ storyText, wordCount: countWords(storyText) });
        return;
      }

      // Epic mode: >= 2,000 words with rich spatial & sensory coordinates per paragraph
      const initialRes = await generateTextWithRetryAndFallback({
        contents: `Story Idea / Topic:\n${idea}`,
        systemInstruction: [
          "You are an acclaimed Novelist and Cinematic Screenwriter.",
          `Write an epic, deeply immersive, complete long-form story in ${languageLabel} (${dialectLabel}).`,
          "CRITICAL WORD COUNT REQUIREMENT: The story MUST exceed 2,200 words (aim for 2,300 to 2,800 words total). Write deeply developed chapters and rich narrative paragraphs — never summarize or rush to the ending.",
          `Organize the story cleanly into ${Math.max(12, sceneCount)} rich narrative paragraphs/chapters separated by blank lines so each paragraph can be filmed as a cinematic scene.`,
          "VISUAL COORDINATES REQUIREMENT: Every single paragraph must vividly describe the physical setting, exact time of day, weather/atmosphere, lighting, characters' positions/movements, and key objects so an illustrator can paint each scene accurately.",
          "Return ONLY the pure story prose without chapter numbers, bullet lists, or markdown headings.",
        ].join("\n"),
        thinkingLevel: ThinkingLevel.LOW,
      });

      let storyText = (initialRes.text ?? "").trim();
      if (!storyText) {
        throw new Error("تعذّر توليد نص القصة.");
      }

      // Guarantee >= 2,000 words with up to 2 continuation passes without discarding initial story on transient error
      let pass = 0;
      while (countWords(storyText) < 2050 && pass < 2) {
        pass += 1;
        const currentWords = countWords(storyText);
        const remainingTarget = Math.max(900, 2350 - currentWords);
        const tailContext = storyText.slice(-1800);

        try {
          const contRes = await generateTextWithRetryAndFallback({
            contents: [
              `Original Story Idea: ${idea}`,
              `Target Language & Dialect: ${languageLabel} (${dialectLabel})`,
              `Current Word Count: ${currentWords} words. You MUST write at least ${remainingTarget} MORE words continuing the story smoothly.`,
              "STORY SO FAR (ending excerpt):",
              tailContext,
            ].join("\n\n"),
            systemInstruction: [
              "Continue the exact story seamlessly from where the excerpt stopped, expanding the middle conflict, sensory world-building, dialogue, turning points, and an unforgettable cinematic climax/resolution.",
              "Include vivid spatial coordinates (location, lighting, weather, characters, objects) in every new paragraph.",
              "Do NOT repeat sentences already written, do NOT add headers/notes/markdown — output ONLY the continuation paragraphs in the same language and voice.",
            ].join("\n"),
            thinkingLevel: ThinkingLevel.LOW,
          });

          const addition = (contRes.text ?? "").trim();
          if (!addition) break;
          storyText = `${storyText}\n\n${addition}`;
        } catch (contErr) {
          console.warn("write-story continuation pass skipped:", contErr);
          break;
        }
      }

      res.json({ storyText, wordCount: countWords(storyText) });
    } catch (error: unknown) {
      console.error("write-story failed:", error);
      const { status, code, message } = extractGeminiError(
        error,
        "تعذّر تأليف القصة بالذكاء الاصطناعي.",
        "text"
      );
      res.status(status).json({ error: message, code });
    }
  });

  // 6. Batch AI Story Scene Illustrations (Parallel batches of 2 scenes for high-detail event-accurate art)
  app.post("/api/video/generate-scenes-art", async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم." });
        return;
      }

      const gate = checkVideoAccessAndQuota(req, 0);
      if (!gate.ok) {
        res.status(gate.status).json({ error: gate.error, code: gate.code });
        return;
      }

      const rawScenes = (Array.isArray(req.body?.scenes)
        ? req.body.scenes
        : []) as Record<string, unknown>[];
      if (rawScenes.length === 0) {
        res.status(400).json({ error: "لا توجد مشاهد لتوليد صورها." });
        return;
      }

      const platform = String(req.body?.platform || "reels_9_16");
      const stylePreset = String(req.body?.stylePreset || "cinematic_documentary");
      const { width, height } = getArtCanvasDimensions(platform);

      const scenesSummary = rawScenes.slice(0, 20).map((s, idx) => ({
        index: idx,
        title: String(s.title || ""),
        narration: String(s.narration || "").slice(0, 420),
        visualCue: String(s.visualCue || "").slice(0, 360),
        visualSubject: String(s.visualSubject || "abstract"),
        atmosphere: String(s.atmosphere || "cosmos"),
        palette: (s.palette as {
          bgTop?: string;
          bgBottom?: string;
          accent?: string;
          glow?: string;
        }) || {
          bgTop: "#0B1020",
          bgBottom: "#1E293B",
          accent: "#F59E0B",
          glow: "#38BDF8",
        },
      }));

      // Batch 3 scenes per request (<= 7 requests even for 20 scenes) with concurrency=2 to respect Free Tier RPM limits
      const batches: typeof scenesSummary[] = [];
      for (let i = 0; i < scenesSummary.length; i += 3) {
        batches.push(scenesSummary.slice(i, i + 3));
      }

      const artworksMap = new Map<number, string>();
      const concurrency = 2;
      let cursor = 0;

      const worker = async (workerIdx: number) => {
        if (workerIdx > 0) {
          await new Promise((r) => setTimeout(r, 450));
        }
        while (cursor < batches.length) {
          const batch = batches[cursor++];
          const prompt = [
            `Canvas dimensions: width=${width}, height=${height} (viewBox="0 0 ${width} ${height}").`,
            `Art direction style preset: ${stylePreset}.`,
            "Paint a story-accurate, richly shaded cinematic vector illustration (`svgContent`) for EACH scene below matching the exact Narration and Visual Cue coordinates.",
            "STRICT VISUAL QUALITY RULES (CRITICAL):",
            "- NEVER draw stick figures, crude `<rect>`/`<polygon>` bodies with stick arms, or flat single-color trapezoids.",
            "- Build characters and vehicles with smooth anatomical cubic Bezier `<path>` curves (`C`/`S`), multi-stop 3D shading `<linearGradient>`/`<radialGradient>`, rim highlights, and dark cast shadows on the terrain.",
            "- Return `index` matching each scene's `index` and `svgContent` (~1600-2800 chars per scene, omit outer `<svg>` tag) with unique `<defs>` IDs per scene (`sky_0`, `rim_0`, `turb_0`).",
            "- Include layered atmospheric clouds/horizon terrain, focal hero figures/structures from `visualCue`, and foreground depth.",
            "- STRICTLY NO `<text>`, `<tspan>`, `<image>`, `<foreignObject>`, `<script>`, or external URLs.",
            "",
            "SCENES:",
            JSON.stringify(batch),
          ].join("\n");

          try {
            const artRes = await generateTextWithRetryAndFallback({
              contents: prompt,
              systemInstruction:
                "You are an elite Film Concept Artist & Vector Illustrator translating exact story coordinates, events, characters, and volumetric lighting into richly shaded, anatomically refined multi-layered SVG artwork without stick figures.",
              responseMimeType: "application/json",
              responseSchema: SCENE_ART_SCHEMA,
              thinkingLevel: ThinkingLevel.LOW,
            });
            const parsed = safeParseModelJson<{
              artworks?: { index?: number; svgContent?: string }[];
            }>(artRes.text, {});
            const list = Array.isArray(parsed.artworks) ? parsed.artworks : [];
            batch.forEach((sc, localIdx) => {
              const found =
                list.find((a) => Number(a.index) === sc.index) || list[localIdx];
              if (found?.svgContent) {
                artworksMap.set(sc.index, found.svgContent);
              }
            });
          } catch {
            // Gracefully fall back to context-specific vector engine when Free Tier RPM quota is temporarily saturated
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, batches.length) }, (_, idx) =>
          worker(idx)
        )
      );

      const images = scenesSummary.map((sc) => {
        const pal = {
          bgTop: sc.palette.bgTop || "#0B1020",
          bgBottom: sc.palette.bgBottom || "#1E293B",
          accent: sc.palette.accent || "#F59E0B",
          glow: sc.palette.glow || "#38BDF8",
        };
        return sanitizeSvgToDataUrl(
          artworksMap.get(sc.index) || "",
          width,
          height,
          pal,
          sc.visualSubject,
          sc.atmosphere
        );
      });

      res.json({ images });
    } catch (error: unknown) {
      console.error("generate-scenes-art failed:", error);
      const { status, code, message } = extractGeminiError(
        error,
        "تعذّر توليد صور المشاهد بالذكاء الاصطناعي.",
        "image"
      );
      res.status(status).json({ error: message, code });
    }
  });

  // 7. Single Scene AI Art Regeneration
  app.post("/api/video/generate-scene-art", async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم." });
        return;
      }

      const gate = checkVideoAccessAndQuota(req, 0);
      if (!gate.ok) {
        res.status(gate.status).json({ error: gate.error, code: gate.code });
        return;
      }

      const platform = String(req.body?.platform || "reels_9_16");
      const stylePreset = String(req.body?.stylePreset || "cinematic_documentary");
      const { width, height } = getArtCanvasDimensions(platform);

      const scene = req.body?.scene || {};
      const pal = {
        bgTop: String(scene.palette?.bgTop || "#0B1020"),
        bgBottom: String(scene.palette?.bgBottom || "#1E293B"),
        accent: String(scene.palette?.accent || "#F59E0B"),
        glow: String(scene.palette?.glow || "#38BDF8"),
      };

      const prompt = [
        `Canvas dimensions: width=${width}, height=${height} (viewBox="0 0 ${width} ${height}").`,
        `Visual style: ${stylePreset}.`,
        `Title: ${String(scene.title || "")}`,
        `Story narration: ${String(scene.narration || "").slice(0, 480)}`,
        `Visual cue / spatial coordinates: ${String(scene.visualCue || "").slice(0, 360)}`,
        `Subject: ${String(scene.visualSubject || "abstract")}, Atmosphere: ${String(scene.atmosphere || "cosmos")}`,
        `Palette: ${JSON.stringify(pal)}`,
        "Create ONE richly detailed, 4-layer cinematic SVG illustration (`index: 0`, `svgContent`) depicting the exact narrative events, characters, architecture/vehicles, lighting direction, and setting.",
        "BAN primitive stick figures, flat unshaded trapezoids, or single-line limbs: use curved anatomical cubic Bezier `<path>` forms, multi-stop 3D `<linearGradient>`/`<radialGradient>` shading, rim highlights, cast shadows, and subtle `<filter>` atmospheric texture (`feTurbulence` / `feGaussianBlur`). NO `<text>`, NO `<image>`, NO `<script>`.",
      ].join("\n");

      const artRes = await generateTextWithRetryAndFallback({
        contents: prompt,
        systemInstruction:
          "You are a cinematic Production Concept Artist creating richly shaded, anatomically refined multi-layered SVG artwork (never stick figures).",
        responseMimeType: "application/json",
        responseSchema: SCENE_ART_SCHEMA,
        thinkingLevel: ThinkingLevel.MEDIUM,
      });

      const parsed = safeParseModelJson<{
        artworks?: { index?: number; svgContent?: string }[];
      }>(artRes.text, {});
      const first = parsed.artworks?.[0]?.svgContent || "";
      const mediaDataUrl = sanitizeSvgToDataUrl(
        first,
        width,
        height,
        pal,
        String(scene.visualSubject || "abstract"),
        String(scene.atmosphere || "cosmos")
      );

      res.json({ mediaDataUrl });
    } catch (error: unknown) {
      console.error("generate-scene-art failed:", error);
      const { status, code, message } = extractGeminiError(
        error,
        "تعذّر إعادة توليد صورة المشهد بالذكاء الاصطناعي.",
        "image"
      );
      res.status(status).json({ error: message, code });
    }
  });

  // 8. Dedicated AI Image Studio Generation Endpoint
  app.post("/api/images/generate", async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم." });
        return;
      }

      const gate = checkVideoAccessAndQuota(req, 0);
      if (!gate.ok) {
        res.status(gate.status).json({ error: gate.error, code: gate.code });
        return;
      }

      const rawPrompt =
        typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
      if (rawPrompt.length < 4) {
        res.status(400).json({ error: "يرجى كتابة وصف تفصيلي للصورة المطلوب توليدها." });
        return;
      }

      const aspectRatio = String(req.body?.aspectRatio || "16:9");
      const lens = String(req.body?.lens || "anamorphic-35mm");
      const lighting = String(req.body?.lighting || "golden-hour");
      const stylePreset = String(req.body?.stylePreset || "cinematic-concept");
      const { width, height } = getImageStudioDimensions(aspectRatio);

      const prompt = [
        `User Creative Prompt:\n${rawPrompt.slice(0, 1200)}`,
        "",
        `Canvas: width=${width}, height=${height} (viewBox="0 0 ${width} ${height}").`,
        `Aspect Ratio: ${aspectRatio}`,
        `Camera Lens & Framing: ${lens}`,
        `Lighting & Atmosphere: ${lighting}`,
        `Art Style: ${stylePreset}`,
        "",
        "DIRECTOR INSTRUCTIONS (STRICT ANATOMY & 3D LIGHTING):",
        "1. First craft `enhancedPrompt` describing exact shot composition, lens perspective, volumetric lighting, focal character/subject anatomy & pose, architecture/landscape textures, and color grading.",
        "2. Choose a dramatic cinematic 4-color `palette` (`bgTop`, `bgBottom`, `accent`, `glow`).",
        "3. Paint `svgContent` (~3500-6500 chars, omitting outer `<svg>` wrapper) as a deeply detailed, volumetric 3D-shaded vector concept painting:",
        "   - STRICTLY FORBIDDEN: Never draw stick figures, bare `<rect>`/`<polygon>` bodies with stick arms, flat unshaded trapezoids, or childish simple circles. Every human, astronaut, building, rock, or vehicle MUST use articulated smooth cubic Bezier curves (`C`/`S`), multi-stop 3D shading gradients, specular rim lights, ambient bounce light, and realistic ground shadows.",
        "   - For characters (e.g., an astronaut): sculpt multi-panel articulated spacesuit shoulders, curved chest life-support unit, ribbed elbows/knees, boots gripping terrain, backpack thrusters, and a curved metallic helmet with a multi-stop dark glass visor reflecting the horizon sky & distant light source.",
        "   - For architecture/temples/structures: add carved stone ledges, arched recesses, glowing interior shafts, stepped plinths, and weathered rock cliff strata.",
        "   - Use `<defs>` with procedural `<filter>` (`feTurbulence` + `feColorMatrix` / `feGaussianBlur`) for organic rock grain, dust clouds, and atmospheric bloom.",
        "   - Compose 4 true parallax depth planes: Sky/Nebula/Sun -> Distant Atmospheric Ridges/Dust Storm -> Sculpted Midground Architecture & Articulated Hero Figure -> Foreground Dark Framing Rocks & Floating Dust Motes.",
        "4. STRICTLY NO `<text>`, `<tspan>`, `<image>`, `<foreignObject>`, `<script>`, or external URLs.",
      ].join("\n");

      const imgRes = await generateTextWithRetryAndFallback({
        contents: prompt,
        systemInstruction:
          "You are an Academy-Award Production Designer & Concept Painter creating richly sculpted, volumetric 3D-shaded layered SVG concept art. You NEVER draw stick figures or flat primitive polygons.",
        responseMimeType: "application/json",
        responseSchema: IMAGE_STUDIO_SCHEMA,
        thinkingLevel: ThinkingLevel.HIGH,
      });

      const parsed = safeParseModelJson<{
        enhancedPrompt?: string;
        palette?: { bgTop?: string; bgBottom?: string; accent?: string; glow?: string };
        svgContent?: string;
      }>(imgRes.text, {});

      const pal = {
        bgTop: sanitizeHex(parsed.palette?.bgTop, "#0B1020"),
        bgBottom: sanitizeHex(parsed.palette?.bgBottom, "#1E293B"),
        accent: sanitizeHex(parsed.palette?.accent, "#F59E0B"),
        glow: sanitizeHex(parsed.palette?.glow, "#38BDF8"),
      };

      const svgDataUrl = sanitizeSvgToDataUrl(
        parsed.svgContent || "",
        width,
        height,
        pal
      );

      res.json({
        svgDataUrl,
        width,
        height,
        enhancedPrompt: String(parsed.enhancedPrompt || rawPrompt),
        palette: pal,
      });
    } catch (error: unknown) {
      console.error("images/generate failed:", error);
      const { status, code, message } = extractGeminiError(
        error,
        "تعذّر توليد الصورة بالذكاء الاصطناعي.",
        "image"
      );
      res.status(status).json({ error: message, code });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Mashhad Video Studio listening on http://0.0.0.0:${port}`);
  });
}

startServer();
