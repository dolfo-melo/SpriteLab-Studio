import {
  atlasLayout,
  keyPixels,
  type Asset,
  type Frame,
  type Edit,
  type Rect,
} from "./model";
import { removeEdgeBackground } from "./smart";
const images = new Map<string, Promise<HTMLImageElement>>();
export function image(a: Asset) {
  let p = images.get(a.id);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(Error("Imagem inválida"));
      i.src = a.data;
    });
    images.set(a.id, p);
    if (images.size > 12) images.delete(images.keys().next().value!);
  }
  return p;
}
export const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
export async function imported(file: File): Promise<Asset> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type))
    throw Error("Use PNG, JPG ou WebP.");
  if (file.size > 25 * 1024 * 1024) throw Error("Arquivo acima de 25 MB.");
  const data = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const a = { id: crypto.randomUUID(), name: file.name, data, w: 0, h: 0 };
  const i = await image(a);
  if (i.width > 8192 || i.height > 8192 || i.width * i.height > 24000000)
    throw Error("Imagem grande demais (limite: 24 MP / 8192 px).");
  return { ...a, w: i.width, h: i.height };
}
export async function edited(a: Asset, crop: Rect, e: Edit) {
  const i = await image(a),
    c = canvas(crop.w, crop.h),
    g = c.getContext("2d", { willReadFrequently: e.tolerance > 0 || (e.edgeBackground ?? 0) > 0 })!;
  g.drawImage(i, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height);
  if (e.tolerance > 0 || (e.edgeBackground ?? 0) > 0) {
    const d = g.getImageData(0, 0, c.width, c.height);
    if (e.edgeBackground) removeEdgeBackground(d.data, c.width, c.height, e.edgeBackground);
    keyPixels(d.data, e.key, e.tolerance);
    g.putImageData(d, 0, 0);
  }
  const o = canvas(c.width, c.height),
    ctx = o.getContext("2d")!;
  ctx.globalAlpha = e.opacity / 100;
  ctx.filter =
    "brightness(" +
    e.brightness +
    "%) saturate(" +
    e.saturation +
    "%) hue-rotate(" +
    e.hue +
    "deg)";
  if (e.flip) {
    ctx.translate(o.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(c, 0, 0);
  return o;
}
const frameCache = new Map<string, Promise<HTMLCanvasElement>>();
export function renderFrame(f: Frame, assets: Asset[]) {
  const a = assets.find((a) => a.id === f.asset);
  if (!a) return Promise.reject(Error("Imagem não encontrada"));
  const key = JSON.stringify([f.asset, f.crop, f.edit]);
  let p = frameCache.get(key);
  if (!p) {
    p = edited(a, f.crop, f.edit);
    frameCache.set(key, p);
    if (frameCache.size > 24)
      frameCache.delete(frameCache.keys().next().value!);
  }
  return p;
}
export async function buildAtlas(
  frames: Frame[],
  assets: Asset[],
  cols: number,
) {
  const l = atlasLayout(frames, cols),
    c = canvas(l.w * l.cols, l.h * l.rows),
    g = c.getContext("2d")!;
  for (let i = 0; i < frames.length; i++) {
    const p = l.positions[i];
    g.drawImage(
      await renderFrame(frames[i], assets),
      Math.round(p.x),
      Math.round(p.y),
    );
  }
  return { canvas: c, layout: l };
}
export function blob(c: HTMLCanvasElement, type = "image/png"): Promise<Blob> {
  return new Promise((res, rej) =>
    c.toBlob(
      (b) => (b ? res(b) : rej(Error("Não foi possível exportar"))),
      type,
      0.92,
    ),
  );
}
export async function download(b: Blob, name: string) {
  const f = new File([b], name, { type: b.type });
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f], title: name });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(b),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const json = (o: unknown) =>
  new Blob([JSON.stringify(o, null, 2)], { type: "application/json" });

// Fixed-cell rendering shared by preview, individual PNG and atlas export.
import {
  CELL,
  fixedAtlas,
  normalizedGeometry,
  type Geometry,
} from "./spriteProfile";
import type { Clip } from "./model";
const boundsCache = new WeakMap<HTMLCanvasElement, Rect>();
function alphaBounds(c: HTMLCanvasElement): Rect {
  const cached = boundsCache.get(c);
  if (cached) return cached;
  const d = c
    .getContext("2d", { willReadFrequently: true })!
    .getImageData(0, 0, c.width, c.height).data;
  let l = c.width,
    t = c.height,
    r = -1,
    b = -1;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3] > 32) {
        l = Math.min(l, x);
        t = Math.min(t, y);
        r = Math.max(r, x);
        b = Math.max(b, y);
      }
  const rect =
    r < l
      ? { x: 0, y: 0, w: c.width, h: c.height }
      : { x: l, y: t, w: r - l + 1, h: b - t + 1 };
  boundsCache.set(c, rect);
  return rect;
}
const geometryCache = new WeakMap<Clip, Promise<Geometry[]>>();
export function clipGeometry(clip: Clip, assets: Asset[]) {
  let result = geometryCache.get(clip);
  if (!result) {
    result = (async () => {
      const bounds: Rect[] = [];
      for (const f of clip.frames)
        bounds.push(alphaBounds(await renderFrame(f, assets)));
      return normalizedGeometry(clip, bounds);
    })();
    geometryCache.set(clip, result);
  }
  return result;
}
export async function renderGameFrame(clip: Clip, f: Frame, assets: Asset[]) {
  const idx = clip.frames.findIndex((v) => v.id === f.id);
  const geom = (await clipGeometry(clip, assets))[idx];
  if (!geom) throw Error("Frame não encontrado");
  const original = await renderFrame(f, assets),
    c = canvas(CELL, CELL),
    g = c.getContext("2d")!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(
    original,
    geom.x,
    geom.y,
    original.width * geom.scale,
    original.height * geom.scale,
  );
  return { canvas: c, geometry: geom };
}
export async function buildGameAtlas(
  clip: Clip,
  assets: Asset[],
  cols?: number,
) {
  const l = fixedAtlas(clip, cols),
    c = canvas(l.w * l.cols, l.h * l.rows),
    g = c.getContext("2d")!;
  for (let i = 0; i < clip.frames.length; i++) {
    const f = await renderGameFrame(clip, clip.frames[i], assets);
    const p = l.positions[i];
    g.drawImage(f.canvas, p.x, p.y);
  }
  return { canvas: c, layout: l, geometry: await clipGeometry(clip, assets) };
}
