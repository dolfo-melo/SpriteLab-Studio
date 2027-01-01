import type { Clip, Frame, Rect } from "./model";
export const CELL = 128;
export type FitMode = "shared" | "individual" | "original";
export type SpriteProfile = {
  name: string;
  scale: number;
  offsetY: number;
  frames: number;
  targetHeight: number;
};
export function gameProfile(character: string): SpriteProfile {
  const key = character.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/bosstwo|boss2|chefe2/.test(key))
    return {
      name: "Boss 2",
      scale: 2,
      offsetY: 0,
      frames: 10,
      targetHeight: 124,
    };
  if (/bossone|boss1|chefe1/.test(key))
    return {
      name: "Boss 1",
      scale: 1.5,
      offsetY: 0,
      frames: 20,
      targetHeight: 126,
    };
  if (/enemietwo|enemy2|capanga2/.test(key))
    return {
      name: "Capanga 2",
      scale: 1.2,
      offsetY: 0,
      frames: 10,
      targetHeight: 124,
    };
  if (/enemieone|enemy1|capanga/.test(key))
    return {
      name: "Capanga 1",
      scale: 1.2,
      offsetY: 0,
      frames: 20,
      targetHeight: 126,
    };
  return {
    name: "Protagonista / padrão",
    scale: 1.2,
    offsetY: 3,
    frames: 20,
    targetHeight: 126,
  };
}
export const TARGET_FPS = 24;
export function gameTiming(c: Pick<Clip, "character" | "name">) {
  const profile = gameProfile(c.character);
  // Design recommendations at 24 FPS, not the legacy game sheet sizes.
  const counts: Record<string, number> = {
    IDLE: 24,
    WALKING: 12,
    WALK: 12,
    ATTACKING_JAB: 8,
    ATTACKING_STRAIGHT: 10,
    WINDING_UP: 24,
    DODGING: 10,
    HIT: 6,
    DEAD: 20,
  };
  const isBoss = profile.name.startsWith("Boss");
  if (isBoss) Object.assign(counts, {
    WALKING: 16, ATTACKING_JAB: 12, ATTACKING_STRAIGHT: 16,
    WINDING_UP: 32, DODGING: 12, HIT: 8, DEAD: 32,
  });
  const hints: Record<string, string> = {
    IDLE: "Respiração, balanço e retorno suave à pose inicial.",
    WALK: "Passadas naturais em ritmo de caminhada.",
    WALKING: "Ciclo completo de passos, sem repetir a primeira pose no final.",
    ATTACKING_JAB: "Antecipação curta, impacto rápido e recuperação.",
    ATTACKING_STRAIGHT: "Preparação, extensão do braço e retorno à guarda.",
    WINDING_UP: "Preparação, ação especial e recuperação.",
    DODGING: "Início rápido, deslocamento e retorno ao equilíbrio.",
    HIT: "Reação curta ao impacto e recuperação.",
    DEAD: "Perda de equilíbrio, queda e repouso final.",
  };
  const suggestedFrames = counts[c.name] ?? 12;
  return {
    fps: TARGET_FPS,
    suggestedFrames,
    duration: suggestedFrames / TARGET_FPS,
    loop: ["IDLE", "WALKING", "WALK"].includes(c.name),
    hint: hints[c.name] ?? "Ajuste a duração conforme a ação.",
    profile,
  };
}
export type Geometry = { scale: number; x: number; y: number; bounds: Rect };
export function normalizedGeometry(clip: Clip, bounds: Rect[]): Geometry[] {
  const profile = gameProfile(clip.character),
    target = clip.targetHeight ?? profile.targetHeight;
  const mode =
    clip.fitMode ??
    (clip.frames.every((f) => f.crop.w === CELL && f.crop.h === CELL)
      ? "original"
      : "shared");
  const shared = Math.min(
    target / Math.max(1, ...bounds.map((b) => b.h)),
    CELL / Math.max(1, ...bounds.map((b) => b.w)),
  );
  return clip.frames.map((f, i) => {
    const b = bounds[i] ?? { x: 0, y: 0, w: f.crop.w, h: f.crop.h };
    const s =
      ((mode === "original"
        ? 1
        : mode === "individual"
          ? Math.min(target / Math.max(1, b.h), CELL / Math.max(1, b.w))
          : shared) *
        (f.scalePercent ?? 100)) /
      100;
    const custom = f.px !== f.crop.w / 2 || f.py !== f.crop.h;
    const px = mode === "original" || custom ? f.px : b.x + b.w / 2;
    const py = mode === "original" || custom ? f.py : b.y + b.h;
    return {
      scale: s,
      x: CELL / 2 - px * s + (f.offsetX ?? 0),
      y: CELL - py * s + (f.offsetY ?? 0),
      bounds: b,
    };
  });
}
export function fixedAtlas(clip: Clip, requestedCols?: number) {
  if (!clip.frames.length) throw Error("Adicione frames.");
  const cols = Math.max(
    1,
    Math.min(
      clip.frames.length,
      Math.floor(requestedCols ?? clip.frames.length),
      64,
    ),
  );
  const rows = Math.ceil(clip.frames.length / cols);
  if (rows * CELL > 8192 || cols * rows * CELL * CELL > 24000000)
    throw Error("Spritesheet grande demais.");
  return {
    w: CELL,
    h: CELL,
    cols,
    rows,
    offsetY: gameProfile(clip.character).offsetY,
    positions: clip.frames.map((_, i) => ({
      x: (i % cols) * CELL,
      y: Math.floor(i / cols) * CELL,
    })),
  };
}
