import type {
  CameraMotion,
  PlatformFormat,
  VideoProject,
  VideoScene,
} from "../types/video";

export interface LoadedMediaEntry {
  kind: "image" | "video";
  element: HTMLImageElement | HTMLVideoElement;
}

export function getResolutionForPlatform(platform: PlatformFormat): {
  width: number;
  height: number;
} {
  if (platform === "youtube_16_9") return { width: 1920, height: 1080 };
  if (platform === "square_1_1") return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

export function getTotalDuration(scenes: VideoScene[]): number {
  return scenes.reduce((acc, s) => acc + Math.max(0.5, s.durationSec), 0);
}

export function getSceneAtTime(
  scenes: VideoScene[],
  timeSec: number
): {
  sceneIndex: number;
  scene: VideoScene | null;
  prevScene: VideoScene | null;
  sceneStartSec: number;
  localTimeSec: number;
  progress: number;
} {
  if (scenes.length === 0) {
    return {
      sceneIndex: -1,
      scene: null,
      prevScene: null,
      sceneStartSec: 0,
      localTimeSec: 0,
      progress: 0,
    };
  }

  let cursor = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(0.5, scenes[i].durationSec);
    if (timeSec < cursor + dur || i === scenes.length - 1) {
      const localTime = Math.max(0, Math.min(dur, timeSec - cursor));
      return {
        sceneIndex: i,
        scene: scenes[i],
        prevScene: i > 0 ? scenes[i - 1] : null,
        sceneStartSec: cursor,
        localTimeSec: localTime,
        progress: Math.max(0, Math.min(1, localTime / dur)),
      };
    }
    cursor += dur;
  }

  const last = scenes[scenes.length - 1];
  return {
    sceneIndex: scenes.length - 1,
    scene: last,
    prevScene: scenes.length > 1 ? scenes[scenes.length - 2] : null,
    sceneStartSec: Math.max(0, cursor - last.durationSec),
    localTimeSec: last.durationSec,
    progress: 1,
  };
}

function isRtlText(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function applyCameraTransform(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  motion: CameraMotion,
  progress: number,
  localTime: number
) {
  // Smooth cinematic ease-in-out curve for Ken Burns / Dolly moves
  const smooth =
    progress < 0.5
      ? 2 * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 2) / 2;

  let scale = 1.07;
  let tx = 0;
  let ty = 0;

  switch (motion) {
    case "zoom-in":
      scale = 1.03 + smooth * 0.15;
      break;
    case "zoom-out":
      scale = 1.18 - smooth * 0.15;
      break;
    case "pan-left":
      scale = 1.13;
      tx = (0.5 - smooth) * width * 0.085;
      break;
    case "pan-right":
      scale = 1.13;
      tx = (smooth - 0.5) * width * 0.085;
      break;
    case "drift":
      scale = 1.1 + Math.sin(progress * Math.PI) * 0.05;
      tx = Math.sin(progress * Math.PI * 2) * width * 0.025;
      ty = Math.cos(progress * Math.PI * 1.5) * height * 0.02;
      break;
  }

  // Subtle physical cinema gimbal breathing & micro-tilt
  const breathX = Math.sin(localTime * 1.15) * width * 0.0035;
  const breathY = Math.cos(localTime * 0.88) * height * 0.0035;
  const microRoll = Math.sin(localTime * 0.65) * 0.0038;

  ctx.translate(width / 2 + tx + breathX, height / 2 + ty + breathY);
  ctx.rotate(microRoll);
  ctx.scale(scale, scale);
  ctx.translate(-width / 2, -height / 2);
}

function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  el: HTMLImageElement | HTMLVideoElement,
  width: number,
  height: number
) {
  const mediaW =
    el instanceof HTMLVideoElement ? el.videoWidth || 1280 : el.naturalWidth || 1280;
  const mediaH =
    el instanceof HTMLVideoElement ? el.videoHeight || 720 : el.naturalHeight || 720;
  if (!mediaW || !mediaH) return;

  const scale = Math.max(width / mediaW, height / mediaH);
  const drawW = mediaW * scale;
  const drawH = mediaH * scale;
  const dx = (width - drawW) / 2;
  const dy = (height - drawH) / 2;
  ctx.drawImage(el, dx, dy, drawW, drawH);
}

function drawProceduralAtmosphere(
  ctx: CanvasRenderingContext2D,
  scene: VideoScene,
  width: number,
  height: number,
  localTime: number,
  progress: number
) {
  const { bgTop, bgBottom, accent, glow } = scene.palette;

  // 1. Sky / Studio Base Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, bgTop);
  skyGrad.addColorStop(1, bgBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Volumetric Ambient Glow Orb
  const glowX =
    width *
    (scene.cameraMotion === "pan-left"
      ? 0.56 - progress * 0.12
      : scene.cameraMotion === "pan-right"
        ? 0.44 + progress * 0.12
        : 0.5);
  const glowY = height * (scene.atmosphere === "sunset-horizon" ? 0.56 : 0.36);
  const rad = Math.max(width, height) * 0.55;
  const orbGrad = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, rad);
  orbGrad.addColorStop(0, `${glow}55`);
  orbGrad.addColorStop(0.42, `${accent}26`);
  orbGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = orbGrad;
  ctx.fillRect(0, 0, width, height);

  // 3. Atmosphere & Motif Artwork
  ctx.save();
  const horizonY = height * 0.66;

  // Stars for night/cosmos/desert/mountains
  if (
    scene.atmosphere === "cosmos" ||
    scene.atmosphere === "city-night" ||
    scene.atmosphere === "mountains" ||
    scene.atmosphere === "desert"
  ) {
    const starCount = scene.atmosphere === "cosmos" ? 95 : 45;
    for (let i = 0; i < starCount; i++) {
      const sx = seededRand(i * 3 + scene.index * 97) * width;
      const sy = seededRand(i * 7 + scene.index * 31) * (height * 0.68);
      const sr = (seededRand(i * 11) * 1.8 + 0.6) * (width / 1080);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(localTime * 1.6 + i));
      ctx.fillStyle = `rgba(255, 255, 255, ${twinkle.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Motif Centerpiece
  if (scene.motif === "sun-orb" || scene.atmosphere === "sunset-horizon") {
    const sunR = Math.min(width, height) * 0.15;
    const sunGrad = ctx.createRadialGradient(
      glowX,
      glowY,
      sunR * 0.1,
      glowX,
      glowY,
      sunR
    );
    sunGrad.addColorStop(0, "#FFFBEB");
    sunGrad.addColorStop(0.45, accent);
    sunGrad.addColorStop(1, `${accent}00`);
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(glowX, glowY, sunR, 0, Math.PI * 2);
    ctx.fill();
  } else if (scene.motif === "crescent") {
    const r = Math.min(width, height) * 0.11;
    ctx.fillStyle = "#FEF3C7";
    ctx.beginPath();
    ctx.arc(glowX, glowY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bgTop;
    ctx.beginPath();
    ctx.arc(glowX + r * 0.36, glowY - r * 0.18, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
  } else if (scene.motif === "orbit" || scene.motif === "abstract-rings") {
    const ringBase = Math.min(width, height) * 0.22;
    ctx.strokeStyle = `${accent}66`;
    ctx.lineWidth = Math.max(2, width * 0.003);
    for (let r = 0; r < 3; r++) {
      ctx.save();
      ctx.translate(glowX, glowY);
      ctx.rotate(localTime * (0.12 + r * 0.05) + r * 0.7);
      ctx.scale(1.3, 0.55);
      ctx.beginPath();
      ctx.arc(0, 0, ringBase * (0.75 + r * 0.32), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Context-Aware Semantic Subject Centerpiece
  drawVisualSubjectLayer(ctx, scene, width, height, localTime, progress, glowX, glowY);

  // Cyber Grid Perspective Floor
  if (scene.atmosphere === "cyber-grid" || scene.particleEffect === "grid-pulse") {
    ctx.strokeStyle = `${glow}44`;
    ctx.lineWidth = Math.max(1, width * 0.0015);
    const gridTop = height * 0.58;
    const cols = 14;
    for (let i = -cols; i <= cols; i++) {
      ctx.beginPath();
      ctx.moveTo(width / 2 + i * (width * 0.03), gridTop);
      ctx.lineTo(width / 2 + i * (width * 0.24), height);
      ctx.stroke();
    }
    for (let r = 0; r < 8; r++) {
      const t = ((r / 8 + localTime * 0.18) % 1);
      const y = gridTop + Math.pow(t, 1.8) * (height - gridTop);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  // Terrain / Architecture Layers
  if (scene.motif === "dunes" || scene.atmosphere === "desert") {
    for (let layer = 0; layer < 3; layer++) {
      const baseY = horizonY + layer * (height * 0.09);
      ctx.fillStyle =
        layer === 0
          ? `${accent}38`
          : layer === 1
            ? "rgba(18, 12, 8, 0.65)"
            : "rgba(8, 6, 5, 0.9)";
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += width / 16) {
        const wave =
          Math.sin(x * 0.004 + layer * 1.9 + progress * 0.6) * (height * 0.055);
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    }
  } else if (scene.motif === "peaks" || scene.atmosphere === "mountains") {
    for (let layer = 0; layer < 3; layer++) {
      const baseY = horizonY - (2 - layer) * (height * 0.07);
      ctx.fillStyle =
        layer === 0
          ? `${glow}2A`
          : layer === 1
            ? "rgba(15, 23, 42, 0.72)"
            : "rgba(6, 9, 17, 0.92)";
      ctx.beginPath();
      ctx.moveTo(0, height);
      const steps = 7 + layer * 2;
      for (let i = 0; i <= steps; i++) {
        const px = (i / steps) * width;
        const peakOffset =
          (i % 2 === 0 ? -1 : 0.4) *
          (height * (0.08 + seededRand(i + layer * 17 + scene.index) * 0.08));
        ctx.lineTo(px, baseY + peakOffset);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    }
  } else if (scene.motif === "waves" || scene.atmosphere === "ocean") {
    for (let layer = 0; layer < 4; layer++) {
      const baseY = horizonY + layer * (height * 0.075);
      ctx.fillStyle =
        layer === 0
          ? `${glow}33`
          : `rgba(4, 15, 32, ${(0.45 + layer * 0.16).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 24) {
        const y =
          baseY +
          Math.sin(x * 0.008 + localTime * (1.2 + layer * 0.35) + layer) *
            (height * 0.022);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    }
  } else if (scene.motif === "skyline" || scene.atmosphere === "city-night") {
    const bCount = 18;
    const bw = width / bCount;
    for (let i = 0; i < bCount; i++) {
      const bh =
        height * (0.16 + seededRand(i * 5 + scene.index * 13) * 0.28);
      const bx = i * bw;
      const by = height - bh;
      ctx.fillStyle = "rgba(8, 12, 22, 0.88)";
      ctx.fillRect(bx - 1, by, bw + 2, bh);
      const cols = 3;
      const rows = Math.floor(bh / (height * 0.028));
      for (let r = 1; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (seededRand(i * 31 + r * 17 + c * 7) > 0.62) {
            ctx.fillStyle =
              seededRand(r + c) > 0.5 ? `${accent}AA` : `${glow}88`;
            ctx.fillRect(
              bx + bw * (0.18 + c * 0.25),
              by + r * (height * 0.026),
              bw * 0.12,
              height * 0.01
            );
          }
        }
      }
    }
  } else if (scene.motif === "pillars" || scene.atmosphere === "architecture") {
    const colCount = 6;
    const spacing = width / (colCount + 1);
    ctx.fillStyle = "rgba(7, 10, 18, 0.72)";
    for (let i = 1; i <= colCount; i++) {
      const cx = i * spacing;
      const cw = width * 0.045;
      ctx.fillRect(cx - cw / 2, height * 0.22, cw, height * 0.78);
    }
    const beamGrad = ctx.createLinearGradient(0, 0, width * 0.8, height);
    beamGrad.addColorStop(0, `${accent}2E`);
    beamGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.15, 0);
    ctx.lineTo(width * 0.45, 0);
    ctx.lineTo(width * 0.9, height);
    ctx.lineTo(width * 0.4, height);
    ctx.closePath();
    ctx.fill();
  } else if (scene.motif === "forest-canopy" || scene.atmosphere === "forest") {
    const trees = 20;
    ctx.fillStyle = "rgba(5, 14, 12, 0.88)";
    for (let i = 0; i < trees; i++) {
      const tx = (i / (trees - 1)) * width;
      const th = height * (0.2 + seededRand(i * 9 + scene.index) * 0.22);
      const tw = width * 0.07;
      ctx.beginPath();
      ctx.moveTo(tx, height - th);
      ctx.lineTo(tx - tw, height);
      ctx.lineTo(tx + tw, height);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawVisualSubjectLayer(
  ctx: CanvasRenderingContext2D,
  scene: VideoScene,
  width: number,
  height: number,
  localTime: number,
  progress: number,
  cx: number,
  cy: number
) {
  const subject = scene.visualSubject || "abstract";
  const unit = Math.min(width, height);
  const { accent, glow } = scene.palette;

  ctx.save();

  if (subject === "spacecraft") {
    // Trajectory arc + glowing spacecraft silhouette
    ctx.strokeStyle = `${glow}66`;
    ctx.lineWidth = Math.max(2, unit * 0.003);
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.85, unit * 0.52, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.setLineDash([]);

    const sx = width * (0.3 + progress * 0.4);
    const sy = height * (0.45 - Math.sin(progress * Math.PI) * 0.15);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.35 + progress * 0.25);
    // Engine plume
    const plume = ctx.createLinearGradient(-unit * 0.14, 0, 0, 0);
    plume.addColorStop(0, "rgba(0,0,0,0)");
    plume.addColorStop(1, accent);
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.moveTo(-unit * 0.15, 0);
    ctx.lineTo(0, -unit * 0.016);
    ctx.lineTo(0, unit * 0.016);
    ctx.closePath();
    ctx.fill();
    // Hull
    ctx.fillStyle = "#F8FAFC";
    ctx.beginPath();
    ctx.moveTo(unit * 0.06, 0);
    ctx.lineTo(-unit * 0.02, -unit * 0.025);
    ctx.lineTo(-unit * 0.01, 0);
    ctx.lineTo(-unit * 0.02, unit * 0.025);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (subject === "brain-network") {
    const nodes: { x: number; y: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + localTime * 0.1;
      const rad = unit * (0.1 + (i % 3) * 0.065);
      nodes.push({
        x: cx + Math.cos(ang) * rad * 1.25,
        y: cy + Math.sin(ang) * rad * 0.9,
      });
    }
    ctx.strokeStyle = `${glow}55`;
    ctx.lineWidth = Math.max(1.2, unit * 0.002);
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        if (Math.hypot(dx, dy) < unit * 0.21) {
          ctx.beginPath();
          ctx.moveTo(nodes[i].x, nodes[i].y);
          ctx.lineTo(nodes[j].x, nodes[j].y);
          ctx.stroke();
        }
      }
    }
    nodes.forEach((n, idx) => {
      const pulse = 0.7 + 0.3 * Math.sin(localTime * 3 + idx);
      ctx.fillStyle = idx % 3 === 0 ? accent : glow;
      ctx.beginPath();
      ctx.arc(n.x, n.y, unit * 0.01 * pulse, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (subject === "financial-chart") {
    const chartW = width * 0.62;
    const chartH = height * 0.24;
    const startX = (width - chartW) / 2;
    const baseY = height * 0.56;
    const pts = [0.15, 0.28, 0.22, 0.48, 0.42, 0.68, 0.61, 0.92];
    const visiblePts = Math.max(2, Math.ceil(progress * pts.length));

    ctx.strokeStyle = `${accent}`;
    ctx.lineWidth = Math.max(3, unit * 0.005);
    ctx.beginPath();
    for (let i = 0; i < visiblePts; i++) {
      const px = startX + (i / (pts.length - 1)) * chartW;
      const py = baseY - pts[i] * chartH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Glowing bars underneath
    for (let i = 0; i < visiblePts; i++) {
      const px = startX + (i / (pts.length - 1)) * chartW;
      const py = baseY - pts[i] * chartH;
      ctx.fillStyle = `${glow}33`;
      ctx.fillRect(px - unit * 0.012, py, unit * 0.024, baseY - py);
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(px, py, unit * 0.008, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (subject === "clockwork-time") {
    const r = unit * 0.16;
    ctx.strokeStyle = `${accent}AA`;
    ctx.lineWidth = Math.max(2, unit * 0.004);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let t = 0; t < 12; t++) {
      const a = (t / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85);
      ctx.lineTo(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96);
      ctx.stroke();
    }
    const secAng = localTime * 1.4 - Math.PI / 2;
    const minAng = localTime * 0.25 - Math.PI / 2;
    ctx.strokeStyle = "#F8FAFC";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(minAng) * r * 0.6, cy + Math.sin(minAng) * r * 0.6);
    ctx.stroke();
    ctx.strokeStyle = glow;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(secAng) * r * 0.78, cy + Math.sin(secAng) * r * 0.78);
    ctx.stroke();
  } else if (subject === "lightning-storm") {
    const flash = Math.sin(localTime * 11) > 0.86 ? 0.9 : 0.35;
    ctx.strokeStyle = `rgba(254, 249, 195, ${flash})`;
    ctx.lineWidth = Math.max(3, unit * 0.005);
    ctx.beginPath();
    let lx = cx;
    let ly = height * 0.15;
    ctx.moveTo(lx, ly);
    for (let step = 1; step <= 6; step++) {
      lx += (step % 2 === 0 ? 1 : -1) * unit * 0.045;
      ly += height * 0.065;
      ctx.lineTo(lx, ly);
    }
    ctx.stroke();
  } else if (subject === "microphone-studio") {
    const mw = unit * 0.07;
    const mh = unit * 0.12;
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(2.5, unit * 0.004);
    drawRoundedRectPath(ctx, cx - mw / 2, cy - mh / 2, mw, mh, mw / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + mh * 0.12, mw * 0.82, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy + mh * 0.12 + mw * 0.82);
    ctx.lineTo(cx, cy + mh * 0.9);
    ctx.stroke();
    // Sound ripples
    for (let r = 1; r <= 3; r++) {
      const ripple = ((localTime * 0.7 + r * 0.33) % 1);
      ctx.strokeStyle = `${glow}${Math.round((1 - ripple) * 140)
        .toString(16)
        .padStart(2, "0")}`;
      ctx.beginPath();
      ctx.arc(cx, cy, unit * (0.09 + ripple * 0.16), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (subject === "open-book") {
    const bw = unit * 0.24;
    const bh = unit * 0.14;
    ctx.strokeStyle = `${accent}CC`;
    ctx.lineWidth = Math.max(2, unit * 0.0035);
    ctx.beginPath();
    ctx.moveTo(cx, cy + bh * 0.45);
    ctx.quadraticCurveTo(cx - bw * 0.45, cy + bh * 0.25, cx - bw * 0.85, cy + bh * 0.4);
    ctx.lineTo(cx - bw * 0.85, cy - bh * 0.45);
    ctx.quadraticCurveTo(cx - bw * 0.45, cy - bh * 0.6, cx, cy - bh * 0.4);
    ctx.quadraticCurveTo(cx + bw * 0.45, cy - bh * 0.6, cx + bw * 0.85, cy - bh * 0.45);
    ctx.lineTo(cx + bw * 0.85, cy + bh * 0.4);
    ctx.quadraticCurveTo(cx + bw * 0.45, cy + bh * 0.25, cx, cy + bh * 0.45);
    ctx.stroke();
  } else if (subject === "sun-eclipse") {
    const r = unit * 0.13;
    const corona = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.65);
    corona.addColorStop(0, accent);
    corona.addColorStop(0.45, `${glow}66`);
    corona.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#05070B";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
  } else if (subject === "desert-caravan") {
    // Silhouetted travelers moving gently along horizon
    const yBase = height * 0.66;
    ctx.fillStyle = "rgba(10, 6, 4, 0.92)";
    for (let i = 0; i < 3; i++) {
      const px = width * (0.28 + i * 0.11 + progress * 0.12);
      const bob = Math.sin(localTime * 3 + i) * 2;
      ctx.beginPath();
      ctx.arc(px, yBase - unit * 0.03 + bob, unit * 0.015, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px - unit * 0.008, yBase - unit * 0.02 + bob, unit * 0.016, unit * 0.032);
    }
  } else if (subject === "ancient-arch") {
    const archW = unit * 0.26;
    const archH = unit * 0.3;
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = Math.max(3, unit * 0.006);
    ctx.beginPath();
    ctx.moveTo(cx - archW / 2, height * 0.72);
    ctx.lineTo(cx - archW / 2, cy);
    ctx.arc(cx, cy, archW / 2, Math.PI, 0);
    ctx.lineTo(cx + archW / 2, height * 0.72);
    ctx.stroke();
  }

  ctx.restore();
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  scene: VideoScene,
  width: number,
  height: number,
  localTime: number
) {
  if (scene.particleEffect === "none") return;

  ctx.save();
  const count =
    scene.particleEffect === "rain"
      ? 70
      : scene.particleEffect === "bokeh"
        ? 18
        : 36;

  for (let i = 0; i < count; i++) {
    const seedX = seededRand(i * 13 + 3);
    const seedY = seededRand(i * 29 + 7);
    const speed = 0.06 + seededRand(i * 41) * 0.12;

    if (scene.particleEffect === "embers") {
      const px =
        ((seedX + Math.sin(localTime * 1.1 + i) * 0.04) % 1) * width;
      const py = ((1 - ((seedY + localTime * speed) % 1)) * height);
      const r = (1.5 + seededRand(i * 7) * 3.5) * (width / 1080);
      ctx.fillStyle = `${scene.palette.accent}CC`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (scene.particleEffect === "stardust") {
      const px = ((seedX + localTime * speed * 0.25) % 1) * width;
      const py = ((seedY + Math.cos(localTime * 0.7 + i) * 0.02) % 1) * height;
      const r = (1 + seededRand(i * 19) * 2.4) * (width / 1080);
      const alpha = 0.25 + 0.55 * Math.abs(Math.sin(localTime * 1.4 + i));
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (scene.particleEffect === "rain") {
      const px = seedX * width;
      const py = ((seedY + localTime * (0.75 + speed)) % 1) * height;
      ctx.strokeStyle = "rgba(203, 213, 225, 0.28)";
      ctx.lineWidth = Math.max(1, width * 0.0014);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - width * 0.006, py + height * 0.032);
      ctx.stroke();
    } else if (scene.particleEffect === "bokeh") {
      const px =
        ((seedX + Math.sin(localTime * 0.35 + i) * 0.03) % 1) * width;
      const py =
        ((seedY + Math.cos(localTime * 0.3 + i) * 0.03) % 1) * height;
      const r = (18 + seededRand(i * 23) * 44) * (width / 1080);
      ctx.fillStyle = `${i % 2 === 0 ? scene.palette.glow : scene.palette.accent}1E`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawSceneVisualLayer(
  ctx: CanvasRenderingContext2D,
  scene: VideoScene,
  width: number,
  height: number,
  localTime: number,
  progress: number,
  mediaCache: Map<string, LoadedMediaEntry>
) {
  ctx.save();
  applyCameraTransform(ctx, width, height, scene.cameraMotion, progress, localTime);

  const mediaEntry = scene.mediaDataUrl
    ? mediaCache.get(scene.mediaDataUrl)
    : undefined;

  if (mediaEntry) {
    drawCoverMedia(ctx, mediaEntry.element, width, height);
    // Subtle readability gradient over user media
    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, "rgba(6,8,14,0.45)");
    scrim.addColorStop(0.45, "rgba(6,8,14,0.12)");
    scrim.addColorStop(1, "rgba(6,8,14,0.72)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  } else {
    drawProceduralAtmosphere(ctx, scene, width, height, localTime, progress);
  }

  ctx.restore();

  // Particles stay crisp on screen plane
  drawParticles(ctx, scene, width, height, localTime);
}

function applyColorGradeAndVignette(
  ctx: CanvasRenderingContext2D,
  project: VideoProject,
  width: number,
  height: number
) {
  if (project.colorGrade === "cinema-warm") {
    ctx.fillStyle = "rgba(180, 100, 30, 0.08)";
    ctx.fillRect(0, 0, width, height);
  } else if (project.colorGrade === "noir-contrast") {
    ctx.fillStyle = "rgba(8, 15, 34, 0.16)";
    ctx.fillRect(0, 0, width, height);
  } else if (project.colorGrade === "social-vibrant") {
    ctx.fillStyle = "rgba(245, 158, 11, 0.05)";
    ctx.fillRect(0, 0, width, height);
  }

  // Editorial Vignette
  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.28,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.78
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4,6,11,0.58)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

function drawCinematographyPostFX(
  ctx: CanvasRenderingContext2D,
  project: VideoProject,
  scene: VideoScene,
  width: number,
  height: number,
  localTime: number,
  audioLevel: number
) {
  ctx.save();

  // 1. Volumetric Diagonal Light Shafts (God Rays)
  ctx.globalCompositeOperation = "screen";
  const shaftOffset = Math.sin(localTime * 0.45) * width * 0.06;
  for (let i = 0; i < 3; i++) {
    const startX = width * (0.14 + i * 0.26) + shaftOffset;
    const beamW = width * (0.12 + i * 0.03);
    const rayGrad = ctx.createLinearGradient(startX, 0, startX + width * 0.24, height * 0.85);
    rayGrad.addColorStop(0, `${scene.palette.glow}20`);
    rayGrad.addColorStop(0.55, `${scene.palette.accent}10`);
    rayGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    ctx.lineTo(startX + beamW, 0);
    ctx.lineTo(startX + beamW + width * 0.3, height);
    ctx.lineTo(startX + width * 0.14, height);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Anamorphic Horizontal Lens Flare Streak (subtle & reactive)
  const flareY = height * 0.34;
  const flareOpacity = Math.min(0.45, 0.16 + audioLevel * 0.28);
  const flareGrad = ctx.createLinearGradient(width * 0.08, flareY, width * 0.92, flareY);
  flareGrad.addColorStop(0, "rgba(0,0,0,0)");
  flareGrad.addColorStop(0.35, `${scene.palette.glow}22`);
  flareGrad.addColorStop(0.5, `rgba(255, 250, 235, ${flareOpacity.toFixed(2)})`);
  flareGrad.addColorStop(0.65, `${scene.palette.accent}22`);
  flareGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = flareGrad;
  ctx.fillRect(width * 0.08, flareY - Math.max(1.5, height * 0.002), width * 0.84, Math.max(3, height * 0.004));

  // 3. Organic 35mm Cinema Film Grain
  ctx.globalCompositeOperation = "overlay";
  const frameBucket = Math.floor(localTime * 18);
  const grainCount = 90;
  for (let g = 0; g < grainCount; g++) {
    const gx = seededRand(g * 17 + frameBucket * 13) * width;
    const gy = seededRand(g * 29 + frameBucket * 7) * height;
    const size = Math.max(1.2, width * 0.0014);
    ctx.fillStyle = g % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.07)";
    ctx.fillRect(gx, gy, size, size);
  }

  ctx.restore();

  // 4. Anamorphic Cinema Letterbox Bars for Widescreen Documentary
  if (
    project.platform === "youtube_16_9" &&
    project.stylePreset === "cinematic_documentary"
  ) {
    const barH = Math.round(height * 0.058);
    ctx.fillStyle = "#040508";
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawTypographyOverlays(
  ctx: CanvasRenderingContext2D,
  project: VideoProject,
  scene: VideoScene,
  width: number,
  height: number,
  localTime: number,
  progress: number,
  audioLevel: number
) {
  const isVertical = project.platform === "reels_9_16";
  const baseUnit = Math.min(width, height);

  // 1. Optional Audio-Reactive Waveform Visualizer
  if (project.showWaveformVisualizer) {
    const bars = 28;
    const barW = Math.max(4, baseUnit * 0.008);
    const gap = Math.max(4, baseUnit * 0.009);
    const totalW = bars * barW + (bars - 1) * gap;
    const startX = (width - totalW) / 2;
    const waveY = isVertical ? height * 0.62 : height * 0.72;
    const maxBarH = baseUnit * 0.085;

    ctx.save();
    for (let i = 0; i < bars; i++) {
      const distFromCenter = 1 - Math.abs(i - bars / 2) / (bars / 2);
      const harmonic =
        0.25 +
        0.75 *
          Math.abs(
            Math.sin(localTime * 6.5 + i * 0.55) *
              Math.cos(localTime * 3.1 - i * 0.3)
          );
      const amp = Math.max(0.14, (audioLevel * 0.85 + 0.25) * harmonic * distFromCenter);
      const bh = amp * maxBarH;
      ctx.fillStyle = `${project.captionAccentColor}D9`;
      drawRoundedRectPath(
        ctx,
        startX + i * (barW + gap),
        waveY - bh / 2,
        barW,
        bh,
        barW / 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Scene Headline Overlay (Top editorial kicker)
  if (scene.overlayHeadline.trim()) {
    const enterAlpha = easeOutCubic(Math.min(1, localTime / 0.45));
    const slideOffset = (1 - enterAlpha) * (baseUnit * 0.025);
    const headline = scene.overlayHeadline.trim();
    const rtl = isRtlText(headline);

    ctx.save();
    ctx.globalAlpha = enterAlpha;
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const fontSize = Math.round(
      baseUnit * (isVertical ? 0.044 : 0.036)
    );
    ctx.font = `700 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;

    const topY = isVertical
      ? height * 0.16 + slideOffset
      : height * 0.12 + slideOffset;
    const maxW = width * 0.82;
    const lines = wrapTextLines(ctx, headline, maxW).slice(0, 2);

      // Subtle chapter label above accent bar
    if (scene.chapterLabel) {
      const chapSize = Math.round(baseUnit * 0.02);
      ctx.font = `600 ${chapSize}px "IBM Plex Sans Arabic", sans-serif`;
      ctx.fillStyle = project.captionAccentColor;
      ctx.fillText(scene.chapterLabel, width / 2, topY - fontSize * 1.25);
    }

    // Subtle accent bar above headline
    const barWidth = Math.round(baseUnit * 0.08);
    ctx.fillStyle = project.captionAccentColor;
    drawRoundedRectPath(
      ctx,
      width / 2 - barWidth / 2,
      topY - fontSize * 0.82,
      barWidth,
      Math.max(4, fontSize * 0.11),
      4
    );
    ctx.fill();

    ctx.font = `700 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#F8FAFC";
    lines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, topY + idx * (fontSize * 1.32));
    });
    ctx.restore();
  }

  // 3. Kinetic Captions / Subtitles
  if (project.captionStyle !== "none" && scene.narration.trim()) {
    const words = scene.narration.trim().split(/\s+/).filter(Boolean);
    const rtl = isRtlText(scene.narration);
    const kwSet = new Set(
      (scene.kineticKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean)
    );

    ctx.save();
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (project.captionStyle === "tiktok-pop") {
      // Split into punchy 3-word phrases synced to progress
      const chunkSize = isVertical ? 3 : 5;
      const chunks: string[][] = [];
      for (let i = 0; i < words.length; i += chunkSize) {
        chunks.push(words.slice(i, i + chunkSize));
      }
      const activeChunkIdx = Math.min(
        chunks.length - 1,
        Math.floor(progress * chunks.length)
      );
      const activeWords = chunks[activeChunkIdx] || words;
      const chunkLocalProgress =
        (progress * chunks.length) - activeChunkIdx;
      const activeWordInChunk = Math.min(
        activeWords.length - 1,
        Math.floor(chunkLocalProgress * activeWords.length)
      );

      const fontSize = Math.round(
        baseUnit * (isVertical ? 0.052 : 0.044) * project.captionFontScale
      );
      ctx.font = `800 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;

      const phraseText = activeWords.join(" ");
      const measuredW = Math.min(width * 0.86, ctx.measureText(phraseText).width + fontSize * 1.4);
      const boxH = fontSize * 1.65;
      const centerY = isVertical ? height * 0.72 : height * 0.82;

      // Crisp dark contrast plate
      ctx.fillStyle = "rgba(8, 10, 16, 0.78)";
      drawRoundedRectPath(
        ctx,
        width / 2 - measuredW / 2,
        centerY - boxH / 2,
        measuredW,
        boxH,
        fontSize * 0.35
      );
      ctx.fill();

      const hasKeyword = activeWords.some((w) =>
        kwSet.has(w.replace(/[.,!؟،:"]/g, "").toLowerCase())
      );

      ctx.lineWidth = Math.max(4, fontSize * 0.14);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
      ctx.strokeText(phraseText, width / 2, centerY);

      ctx.fillStyle =
        hasKeyword || activeWordInChunk % 2 === 1
          ? project.captionAccentColor
          : "#FFFFFF";
      ctx.fillText(phraseText, width / 2, centerY);
    } else if (project.captionStyle === "youtube-lower") {
      const chunkSize = isVertical ? 6 : 10;
      const chunks: string[] = [];
      for (let i = 0; i < words.length; i += chunkSize) {
        chunks.push(words.slice(i, i + chunkSize).join(" "));
      }
      const idx = Math.min(chunks.length - 1, Math.floor(progress * chunks.length));
      const activeLine = chunks[idx] || scene.narration;

      const fontSize = Math.round(
        baseUnit * (isVertical ? 0.038 : 0.032) * project.captionFontScale
      );
      ctx.font = `600 ${fontSize}px "IBM Plex Sans Arabic", sans-serif`;
      const wrapped = wrapTextLines(ctx, activeLine, width * 0.8).slice(0, 2);
      const lineHeight = fontSize * 1.42;
      const plateH = wrapped.length * lineHeight + fontSize * 0.75;
      const plateW = Math.min(
        width * 0.88,
        Math.max(...wrapped.map((l) => ctx.measureText(l).width)) + fontSize * 1.5
      );
      const baseY = isVertical ? height * 0.74 : height * 0.85;

      ctx.fillStyle = "rgba(11, 13, 18, 0.84)";
      drawRoundedRectPath(
        ctx,
        width / 2 - plateW / 2,
        baseY - plateH / 2,
        plateW,
        plateH,
        fontSize * 0.3
      );
      ctx.fill();

      ctx.strokeStyle = `${project.captionAccentColor}66`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#F8FAFC";
      wrapped.forEach((line, lIdx) => {
        const ly =
          baseY - ((wrapped.length - 1) * lineHeight) / 2 + lIdx * lineHeight;
        ctx.fillText(line, width / 2, ly);
      });
    } else if (project.captionStyle === "cinematic-center") {
      const chunkSize = isVertical ? 5 : 8;
      const chunks: string[] = [];
      for (let i = 0; i < words.length; i += chunkSize) {
        chunks.push(words.slice(i, i + chunkSize).join(" "));
      }
      const idx = Math.min(chunks.length - 1, Math.floor(progress * chunks.length));
      const activeLine = chunks[idx] || scene.narration;

      const fontSize = Math.round(
        baseUnit * (isVertical ? 0.044 : 0.038) * project.captionFontScale
      );
      ctx.font = `700 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      const wrapped = wrapTextLines(ctx, activeLine, width * 0.78).slice(0, 3);
      const lineHeight = fontSize * 1.4;
      const centerY = height * 0.52;

      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 22;
      ctx.fillStyle = "#FFFFFF";
      wrapped.forEach((line, lIdx) => {
        const ly =
          centerY - ((wrapped.length - 1) * lineHeight) / 2 + lIdx * lineHeight;
        ctx.fillText(line, width / 2, ly);
      });
    }

    ctx.restore();
  }
}

function drawSafeZonesOverlay(
  ctx: CanvasRenderingContext2D,
  platform: PlatformFormat,
  width: number,
  height: number
) {
  if (platform !== "reels_9_16") return;
  ctx.save();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.55)";
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 2;

  // Safe inner box avoiding top header & bottom TikTok/Reels description + right action buttons
  const padLeft = width * 0.06;
  const padRight = width * 0.16;
  const padTop = height * 0.12;
  const padBottom = height * 0.22;

  ctx.strokeRect(
    padLeft,
    padTop,
    width - padLeft - padRight,
    height - padTop - padBottom
  );
  ctx.restore();
}

export function renderVideoFrame(params: {
  ctx: CanvasRenderingContext2D;
  project: VideoProject;
  timeSec: number;
  width: number;
  height: number;
  audioLevel?: number;
  mediaCache: Map<string, LoadedMediaEntry>;
  isExport?: boolean;
}) {
  const {
    ctx,
    project,
    timeSec,
    width,
    height,
    audioLevel = 0.35,
    mediaCache,
    isExport = false,
  } = params;

  ctx.clearRect(0, 0, width, height);

  const { scene, prevScene, localTimeSec, progress } = getSceneAtTime(
    project.scenes,
    timeSec
  );

  if (!scene) {
    ctx.fillStyle = "#0B0D12";
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const transitionDur = 0.45;
  const inTransition =
    Boolean(prevScene) &&
    scene.transition !== "cut" &&
    localTimeSec < transitionDur;

  if (inTransition && prevScene) {
    const t = Math.max(0, Math.min(1, localTimeSec / transitionDur));
    if (scene.transition === "crossfade") {
      drawSceneVisualLayer(
        ctx,
        prevScene,
        width,
        height,
        prevScene.durationSec,
        1,
        mediaCache
      );
      ctx.save();
      ctx.globalAlpha = easeOutCubic(t);
      drawSceneVisualLayer(
        ctx,
        scene,
        width,
        height,
        localTimeSec,
        progress,
        mediaCache
      );
      ctx.restore();
    } else if (scene.transition === "slide") {
      const eased = easeOutCubic(t);
      drawSceneVisualLayer(
        ctx,
        prevScene,
        width,
        height,
        prevScene.durationSec,
        1,
        mediaCache
      );
      ctx.save();
      ctx.translate((1 - eased) * width, 0);
      drawSceneVisualLayer(
        ctx,
        scene,
        width,
        height,
        localTimeSec,
        progress,
        mediaCache
      );
      ctx.restore();
    } else if (scene.transition === "flash") {
      drawSceneVisualLayer(
        ctx,
        scene,
        width,
        height,
        localTimeSec,
        progress,
        mediaCache
      );
      ctx.save();
      ctx.fillStyle = `rgba(255, 250, 235, ${((1 - t) * 0.72).toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  } else {
    drawSceneVisualLayer(
      ctx,
      scene,
      width,
      height,
      localTimeSec,
      progress,
      mediaCache
    );
  }

  applyColorGradeAndVignette(ctx, project, width, height);
  drawCinematographyPostFX(ctx, project, scene, width, height, localTimeSec, audioLevel);
  drawTypographyOverlays(
    ctx,
    project,
    scene,
    width,
    height,
    localTimeSec,
    progress,
    audioLevel
  );

  if (!isExport && project.showSafeZones) {
    drawSafeZonesOverlay(ctx, project.platform, width, height);
  }
}
