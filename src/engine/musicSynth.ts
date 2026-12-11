import type { MusicMood } from "../types/video";

export interface MusicController {
  setVolume: (vol: number) => void;
  stop: () => void;
}

const CHORD_PROGRESSIONS: Record<Exclude<MusicMood, "none">, number[][]> = {
  "cinematic-epic": [
    [130.81, 196.0, 261.63, 311.13], // Cm
    [103.83, 155.56, 207.65, 261.63], // Ab
    [116.54, 174.61, 233.08, 293.66], // Bb
    [98.0, 146.83, 196.0, 246.94], // G
  ],
  "mystery-ambient": [
    [110.0, 164.81, 220.0, 261.63], // Am
    [116.54, 174.61, 220.0, 277.18], // Bbmaj7#11
    [98.0, 146.83, 207.65, 246.94], // Gm/G
    [110.0, 164.81, 233.08, 293.66],
  ],
  "lofi-warm": [
    [146.83, 220.0, 261.63, 329.63], // Dm7
    [196.0, 246.94, 293.66, 349.23], // G7
    [130.81, 196.0, 246.94, 329.63], // Cmaj7
    [110.0, 164.81, 220.0, 261.63], // Am7
  ],
  "upbeat-pulse": [
    [146.83, 220.0, 293.66, 349.23],
    [174.61, 261.63, 349.23, 440.0],
    [130.81, 196.0, 261.63, 329.63],
    [196.0, 293.66, 392.0, 493.88],
  ],
};

export function startProceduralMusic(
  ctx: AudioContext,
  destination: AudioNode,
  mood: MusicMood,
  initialVolume: number
): MusicController {
  if (mood === "none") {
    return { setVolume: () => {}, stop: () => {} };
  }

  const masterGain = ctx.createGain();
  masterGain.gain.value = Math.max(0, Math.min(1, initialVolume * 0.28));

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = mood === "upbeat-pulse" ? 1600 : 880;
  filter.connect(masterGain);
  masterGain.connect(destination);

  const chords = CHORD_PROGRESSIONS[mood];
  const stepDurationMs = mood === "upbeat-pulse" ? 1600 : 2800;
  let stepIndex = 0;
  let stopped = false;

  const playChord = () => {
    if (stopped || ctx.state === "closed") return;
    const now = ctx.currentTime;
    const dur = stepDurationMs / 1000;
    const chord = chords[stepIndex % chords.length];

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);

      const peak = idx === 0 ? 0.35 : 0.18;
      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(peak, now + 0.35);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.3);

      osc.connect(noteGain);
      noteGain.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.35);
    });

    // Subtle rhythmic pulse for upbeat reels
    if (mood === "upbeat-pulse") {
      for (let b = 0; b < 4; b++) {
        const beatTime = now + b * (dur / 4);
        const pulseOsc = ctx.createOscillator();
        const pulseGain = ctx.createGain();
        pulseOsc.type = "sine";
        pulseOsc.frequency.setValueAtTime(95, beatTime);
        pulseOsc.frequency.exponentialRampToValueAtTime(42, beatTime + 0.12);
        pulseGain.gain.setValueAtTime(0.4, beatTime);
        pulseGain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.16);
        pulseOsc.connect(pulseGain);
        pulseGain.connect(masterGain);
        pulseOsc.start(beatTime);
        pulseOsc.stop(beatTime + 0.18);
      }
    }

    stepIndex++;
  };

  playChord();
  const intervalId = window.setInterval(playChord, stepDurationMs);

  return {
    setVolume: (vol: number) => {
      if (ctx.state !== "closed") {
        masterGain.gain.setTargetAtTime(
          Math.max(0, Math.min(1, vol * 0.28)),
          ctx.currentTime,
          0.08
        );
      }
    },
    stop: () => {
      stopped = true;
      window.clearInterval(intervalId);
      try {
        masterGain.disconnect();
      } catch {
        // Ignore disconnect errors if already torn down
      }
    },
  };
}
