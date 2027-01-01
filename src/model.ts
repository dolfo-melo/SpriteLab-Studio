export type Rect = { x: number; y: number; w: number; h: number };
export type Asset = {
  id: string;
  name: string;
  data: string;
  w: number;
  h: number;
};
export type Edit = {
  key: string;
  tolerance: number;
  edgeBackground?: number;
  brightness: number;
  saturation: number;
  opacity: number;
  hue: number;
  flip: boolean;
};
export type Frame = {
  id: string;
  asset: string;
  crop: Rect;
  px: number;
  py: number;
  edit: Edit;
  scalePercent?: number;
  offsetX?: number;
  offsetY?: number;
  hit?: Rect;
  attack?: Rect;
};
export type Layer = {
  id: string;
  asset: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  visible: boolean;
  edit: Edit;
};
export type Clip = {
  id: string;
  name: string;
  character: string;
  fps: number;
  loop: boolean;
  frames: Frame[];
  fitMode?: "shared" | "individual" | "original";
  targetHeight?: number;
};
export type Scene = {
  name: string;
  width: number;
  height: number;
  layers: Layer[];
  spawns: { x: number; y: number; type: string }[];
  collisions: Rect[];
  characterX: number;
  characterY: number;
};
export type Project = {
  assets: Asset[];
  clips: Clip[];
  active: string;
  scene: Scene;
  prompts: string[];
};
export const id = () => crypto.randomUUID();
export const editDefaults = (): Edit => ({
  key: "#ffffff",
  tolerance: 0,
  brightness: 100,
  saturation: 100,
  opacity: 100,
  hue: 0,
  flip: false,
});
export const newClip = (character = "Protagonista", name = "IDLE"): Clip => ({
  id: id(),
  character,
  name,
  fps: 24,
  loop: ["IDLE", "WALKING", "WALK"].includes(name),
  frames: [],
});
export function initial(): Project {
  const c = newClip();
  return {
    assets: [],
    clips: [c],
    active: c.id,
    scene: {
      name: "Aramar",
      width: 1280,
      height: 720,
      layers: [],
      spawns: [],
      collisions: [],
      characterX: 640,
      characterY: 620,
    },
    prompts: [],
  };
}
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export function normalizeRect(r: Rect, w: number, h: number): Rect {
  const x = clamp(Math.floor(r.x), 0, w - 1),
    y = clamp(Math.floor(r.y), 0, h - 1);
  return {
    x,
    y,
    w: clamp(Math.floor(r.w), 1, w - x),
    h: clamp(Math.floor(r.h), 1, h - y),
  };
}
export function frameFrom(a: Asset, crop: Rect): Frame {
  let r = normalizeRect(crop, a.w, a.h);
  return {
    id: id(),
    asset: a.id,
    crop: r,
    px: r.w / 2,
    py: r.h,
    edit: editDefaults(),
  };
}
// Rectangles in reading order; margins are symmetric, gaps are between cells.
export function sheetRects(a: Pick<Asset, "w" | "h">, cols: number, rows: number, mx = 0, my = 0, gx = 0, gy = 0): Rect[] {
  if (![cols, rows, mx, my, gx, gy].every(Number.isInteger) || cols < 1 || rows < 1 || cols > 64 || rows > 64 || cols * rows > 256 || Math.min(mx, my, gx, gy) < 0)
    throw Error("Grade inválida (até 256 células).");
  const w = a.w - 2 * mx - (cols - 1) * gx;
  const h = a.h - 2 * my - (rows - 1) * gy;
  if (w < cols || h < rows) throw Error("Reduza margens, espaços ou quantidade de células.");
  return Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols, y = Math.floor(i / cols);
    const l = Math.floor(x * w / cols), t = Math.floor(y * h / rows);
    return { x: mx + l + x * gx, y: my + t + y * gy,
      w: Math.floor((x + 1) * w / cols) - l, h: Math.floor((y + 1) * h / rows) - t };
  });
}
export function grid(a: Asset, cols: number, rows: number) {
  cols = clamp(Math.floor(cols), 1, Math.min(64, a.w));
  rows = clamp(Math.floor(rows), 1, Math.min(64, a.h));
  if (cols * rows > 256) throw Error("Máximo de 256 frames por recorte.");
  let out: Frame[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      let l = Math.floor((x * a.w) / cols),
        t = Math.floor((y * a.h) / rows);
      out.push(
        frameFrom(a, {
          x: l,
          y: t,
          w: Math.floor(((x + 1) * a.w) / cols) - l,
          h: Math.floor(((y + 1) * a.h) / rows) - t,
        }),
      );
    }
  return out;
}
export function atlasLayout(frames: Frame[], requestedCols: number) {
  if (!frames.length) throw Error("Adicione frames.");
  const half = Math.ceil(
    Math.max(...frames.map((f) => Math.max(f.px, f.crop.w - f.px))),
  );
  const bottom = Math.ceil(Math.max(...frames.map((f) => f.crop.h - f.py)));
  const top = Math.ceil(Math.max(...frames.map((f) => f.py)));
  const w = Math.max(1, half * 2),
    h = Math.max(1, top + bottom),
    cols = clamp(Math.floor(requestedCols), 1, frames.length),
    rows = Math.ceil(frames.length / cols);
  if (w * cols > 8192 || h * rows > 8192 || w * h * cols * rows > 24000000)
    throw Error("Spritesheet grande demais. Reduza frames ou altere colunas.");
  return {
    w,
    h,
    cols,
    rows,
    offsetY: bottom,
    positions: frames.map((f, i) => ({
      x: (i % cols) * w + half - f.px,
      y: Math.floor(i / cols) * h + top - f.py,
    })),
  };
}
export function keyPixels(
  data: Uint8ClampedArray,
  hex: string,
  tolerance: number,
) {
  if (tolerance <= 0) return;
  const n = parseInt(hex.slice(1), 16),
    r = n >> 16,
    g = (n >> 8) & 255,
    b = n & 255;
  for (let i = 0; i < data.length; i += 4) {
    if (
      Math.max(
        Math.abs(data[i] - r),
        Math.abs(data[i + 1] - g),
        Math.abs(data[i + 2] - b),
      ) <= tolerance
    )
      data[i + 3] = 0;
  }
}
export function move<T>(a: T[], i: number, delta: number) {
  const j = i + delta;
  if (j < 0 || j >= a.length) return a;
  const b = [...a];
  [b[i], b[j]] = [b[j], b[i]];
  return b;
}
export const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-|-$/g, "") || "asset";
