let ctx: AudioContext | null = null;

/** Short synthesised tones, so there are no audio files to load. */
export function playSound(kind: "good" | "bad" | "done") {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const notes = { good: [660, 880], bad: [220, 175], done: [523, 659, 784] }[kind];
    notes.forEach((f, i) => {
      const t = ctx!.currentTime + i * 0.09;
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = kind === "bad" ? "triangle" : "sine";
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  } catch {
    // Audio is unavailable or blocked: training continues silently.
  }
}
