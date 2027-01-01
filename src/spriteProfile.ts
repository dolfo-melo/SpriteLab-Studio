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
export function gameTiming(c: Pick<Clip, "character" | "name">) {
  const profile = gameProfile(c.character),
    speed: Record<string, number> = {
      IDLE: 2,
      WALKING: 1.5,
      ATTACKING_JAB: 1.2,
      ATTACKING_STRAIGHT: 1.2,
      WINDING_UP: 2,
      DODGING: 1.5,
      HIT: 2,
      DEAD: 4,
    };
  if (profile.name === "Capanga 1")
    Object.assign(speed, {
      IDLE: 3,
      WALKING: 2.5,
      ATTACKING_JAB: 1.2,
      ATTACKING_STRAIGHT: 1,
      WINDING_UP: 1.5,
      DODGING: 1.8,
      HIT: 2,
      DEAD: 3,
    });
  if (profile.name === "Boss 1")
    Object.assign(speed, {
      IDLE: 4,
      WALKING: 1.5,
      ATTACKING_JAB: 1.5,
      ATTACKING_STRAIGHT: 1.5,
      WINDING_UP: 2,
      DODGING: 1.5,
      HIT: 2,
      DEAD: 4,
    });
  if (profile.frames === 10)
    Object.assign(speed, {
      IDLE: 10,
      WALKING: 6,
      ATTACKING_JAB: 4,
      ATTACKING_STRAIGHT: 5,
      WINDING_UP: 8,
      DODGING: 5,
      HIT: 10,
      DEAD: 12,
    });
  // Engine advances animation using accumulated 60 Hz-normalized ticks.
  return {
    fps: Math.round(60 / (speed[c.name] || 2)),
    loop: ![
      "ATTACKING_JAB",
      "ATTACKING_STRAIGHT",
      "HIT",
      "DEAD",
      "DODGING",
    ].includes(c.name),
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
