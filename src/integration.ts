import JSZip from "jszip";
import {
  slug,
  atlasLayout,
  type Project,
  type Clip,
  type Frame,
  type Rect,
} from "./model";
import { buildAtlas, blob, canvas, edited } from "./render";
import { drawScene } from "./scene";
const names: Record<string, string> = {
  IDLE: "Idle",
  WALKING: "Running",
  ATTACKING_JAB: "Jab",
  ATTACKING_STRAIGHT: "Straight",
  WINDING_UP: "Special",
  DODGING: "Dodge",
  HIT: "Hit",
  DEAD: "Death",
};
export function gamePath(c: Clip) {
  let char = slug(c.character);
  if (["Protagonista", "playerOne"].includes(c.character))
    return "sprite/player/playerOne" + (names[c.name] ?? slug(c.name)) + ".png";
  return (
    "sprite/" + char + "/" + char + (names[c.name] ?? slug(c.name)) + ".png"
  );
}
export function metadata(c: Clip, path: string, cols: number) {
  const l = atlasLayout(c.frames, cols);
  const activeFrames = c.frames.flatMap((f, i) => (f.attack ? [i] : []));
  const box = (f: Frame, r?: Rect) =>
    r ? { x: r.x - f.px, y: r.y - f.py, width: r.w, height: r.h } : null;
  return {
    character: c.character,
    state: c.name,
    spriteKey: slug(c.character) + "-" + slug(c.name),
    config: {
      path: "/" + path,
      frameCount: c.frames.length,
      columns: l.cols,
      rows: l.rows,
      offsetY: l.offsetY,
      startFrame: 0,
    },
    animation: {
      frames: c.frames.length,
      fps: c.fps,
      speed: 60 / c.fps,
      loop: c.loop,
      activeFrames,
    },
    frames: c.frames.map((f, i) => ({
      index: i,
      pivot: { x: f.px, y: f.py },
      hitbox: box(f, f.hit),
      attack: box(f, f.attack),
    })),
  };
}
export async function exportGame(p: Project, cols: number, phase: number) {
  const z = new JSZip(),
    clips = p.clips.filter((c) => c.frames.length),
    animations = [];
  const used = new Set<string>();
  for (const c of clips) {
    const path = gamePath(c);
    if (used.has(path))
      throw Error("Animações duplicadas: " + c.character + " / " + c.name);
    used.add(path);
    const a = await buildAtlas(c.frames, p.assets, cols);
    z.file("public/" + path, await blob(a.canvas));
    animations.push(metadata(c, path, cols));
  }
  const s = p.scene,
    layerFiles = [];
  for (const l of s.layers) {
    const a = p.assets.find((a) => a.id === l.asset);
    if (!a) continue;
    const path = "scene/layers/" + l.id + ".png";
    const c = await edited(a, { x: 0, y: 0, w: a.w, h: a.h }, l.edit);
    z.file(path, await blob(c));
    layerFiles.push({ ...l, path });
  }
  const bg = [
    "phaseOneBackground.png",
    "PhaseTwoBackground.png",
    "PhaseThreeBackground.png",
    "phaseFourBackground.png",
    "phaseFiveBackground.png",
  ][phase - 1];
  if (s.layers.length) {
    const c = canvas(s.width, s.height);
    await drawScene(p, c.getContext("2d")!, s.width, s.height);
    z.file("public/background/" + bg, await blob(c));
  }
  z.file(
    "spritelab-manifest.json",
    JSON.stringify(
      {
        schema: "spritelab-v0.4",
        animations,
        scene: {
          ...s,
          layers: layerFiles,
          background: s.layers.length ? "/background/" + bg : null,
          referenceSpace: { width: s.width, height: s.height },
          gameSpace: { width: 800, height: 600 },
          collisions: s.collisions.map((r) => ({
            x: (r.x * 800) / s.width,
            y: (r.y * 600) / s.height,
            width: (r.w * 800) / s.width,
            height: (r.h * 600) / s.height,
          })),
          spawns: s.spawns.map((r) => ({
            ...r,
            x: (r.x * 800) / s.width,
            y: (r.y * 600) / s.height,
          })),
        },
      },
      null,
      2,
    ),
  );
  z.file(
    "INTEGRACAO.md",
    "# Sunset Brawler\nCopie public/ para o projeto após backup. O SpriteManager aceita config.path, frameCount, columns, rows, offsetY, startFrame. Atualize manualmente o register e spriteStateMap para cada animação. speed assume 60 ticks/s; ajuste ao loop real. Hitboxes, posições de spawn, parallax e colisões são metadados para integração manual: GameEngine e Entity não carregam o manifesto automaticamente. Background achatado segue o nome da fase selecionada. Nenhum arquivo do jogo foi alterado.",
  );
  return z.generateAsync({ type: "blob" });
}
