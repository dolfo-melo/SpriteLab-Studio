import { useState } from "react";
import {
  id,
  editDefaults,
  move,
  type Project,
  type Asset,
  type Frame,
  type Layer,
  type Scene,
} from "./model";
import {
  edited,
  renderFrame,
  renderGameFrame,
  canvas,
  blob,
  download,
} from "./render";
import { Num, Slider, Edits, Surface, type Change } from "./main";
import { gameProfile } from "./spriteProfile";
const layerCache = new Map<string, Promise<HTMLCanvasElement>>();
function layerImage(a: Asset, l: Layer) {
  const key = JSON.stringify([a.id, l.edit]);
  let v = layerCache.get(key);
  if (!v) {
    v = edited(a, { x: 0, y: 0, w: a.w, h: a.h }, l.edit);
    layerCache.set(key, v);
    if (layerCache.size > 8) layerCache.delete(layerCache.keys().next().value!);
  }
  return v;
}
export async function drawScene(
  p: Project,
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  camera = 0,
  frame?: Frame,
) {
  let s = p.scene;
  g.save();
  g.scale(w / s.width, h / s.height);
  g.fillStyle = "#151b25";
  g.fillRect(0, 0, s.width, s.height);
  for (const l of s.layers) {
    if (!l.visible) continue;
    const a = p.assets.find((a) => a.id === l.asset);
    if (!a) continue;
    g.drawImage(await layerImage(a, l), l.x - camera * l.depth, l.y, l.w, l.h);
  }
  if (frame) {
    const clip = p.clips.find((c) => c.frames.some((f) => f.id === frame.id));
    if (clip) {
      const c = (await renderGameFrame(clip, frame, p.assets)).canvas,
        profile = gameProfile(clip.character);
      const sx = (profile.scale * s.width) / 800,
        sy = (profile.scale * s.height) / 600;
      g.drawImage(
        c,
        s.characterX - 64 * sx,
        s.characterY - (128 - profile.offsetY) * sy,
        128 * sx,
        128 * sy,
      );
    }
  }
  g.restore();
}
export function SceneEditor({
  p,
  change,
  asset,
  frame,
  mode,
  run,
}: {
  p: Project;
  change: Change;
  asset?: Asset;
  frame?: Frame;
  mode: string;
  run: (fn: () => Promise<void>) => void;
}) {
  const [layerId, setLayer] = useState(""),
    [camera, setCamera] = useState(0),
    [showCharacter, setCharacter] = useState(true),
    [tool, setTool] = useState("character"),
    [spawnType, setSpawnType] = useState("capanga");
  const s = p.scene,
    l = s.layers.find((l) => l.id === layerId) ?? s.layers.at(-1),
    i = l ? s.layers.indexOf(l) : -1;
  const update = (f: (s: Scene) => Scene) =>
    change((q) => ({ ...q, scene: f(q.scene) }));
  const updateLayer = (f: (l: Layer) => Layer) =>
    update((s) => ({
      ...s,
      layers: s.layers.map((a) => (a.id === l?.id ? f(a) : a)),
    }));
  const add = () => {
    if (!asset) return;
    const k: Layer = {
      id: id(),
      asset: asset.id,
      name: asset.name,
      x: 0,
      y: 0,
      w: s.width,
      h: Math.round((s.width * asset.h) / asset.w),
      depth: 1,
      visible: true,
      edit: editDefaults(),
    };
    update((s) => ({ ...s, layers: [...s.layers, k] }));
    setLayer(k.id);
  };
  return (
    <>
      <div className="sectionhead">
        <div>
          <h1>
            {mode === "Cenários" ? "Background Workshop" : "Scene Composer"}
          </h1>
          <p>
            Camadas não destrutivas · {s.width} × {s.height}
          </p>
        </div>
        <span className="tag">V0.2</span>
      </div>
      <div className="editor-grid scene-grid">
        <div className="editor-preview">
          <div className="stage">
            <Surface
              ratio={s.width / s.height}
              draw={async (g, w, h) => {
                await drawScene(
                  p,
                  g,
                  w,
                  h,
                  camera,
                  mode === "Composição" && showCharacter ? frame : undefined,
                );
                if (mode === "Composição") {
                  g.save();
                  g.scale(w / s.width, h / s.height);
                  g.lineWidth = 3;
                  g.strokeStyle = "#f3b461";
                  for (const r of s.collisions) {
                    g.fillStyle = "#f3b46133";
                    g.fillRect(r.x, r.y, r.w, r.h);
                    g.strokeRect(r.x, r.y, r.w, r.h);
                  }
                  for (const a of s.spawns) {
                    g.fillStyle = "#65e3b1";
                    g.beginPath();
                    g.arc(a.x, a.y, 9, 0, Math.PI * 2);
                    g.fill();
                    g.font = "18px sans-serif";
                    g.fillText(a.type, a.x + 12, a.y);
                  }
                  g.restore();
                }
              }}
              onPoint={
                mode === "Composição"
                  ? (x, y) =>
                      update((s) => {
                        let px = Math.round(x * s.width),
                          py = Math.round(y * s.height);
                        return tool === "spawn"
                          ? {
                              ...s,
                              spawns: [
                                ...s.spawns,
                                { x: px, y: py, type: spawnType },
                              ],
                            }
                          : tool === "collision"
                            ? {
                                ...s,
                                collisions: [
                                  ...s.collisions,
                                  {
                                    x: px,
                                    y: py,
                                    w: Math.min(120, s.width - px),
                                    h: Math.min(80, s.height - py),
                                  },
                                ],
                              }
                            : { ...s, characterX: px, characterY: py };
                      })
                  : undefined
              }
            />
          </div>
          <Slider
            label="Câmera / Parallax"
            value={camera}
            max={s.width}
            onChange={setCamera}
          />
        </div>
        <div className="editor-tools">
          {mode === "Cenários" && (
            <>
              <h2>Configuração do background</h2>
              <div className="fields">
                <label>
                  Nome do cenário
                  <input
                    value={s.name}
                    onChange={(e) =>
                      update((s) => ({ ...s, name: e.target.value }))
                    }
                  />
                </label>
                <Num
                  label="Largura"
                  min={64}
                  max={4096}
                  value={s.width}
                  onChange={(width) => update((s) => ({ ...s, width }))}
                />
                <Num
                  label="Altura"
                  min={64}
                  max={2160}
                  value={s.height}
                  onChange={(height) => update((s) => ({ ...s, height }))}
                />
              </div>
              <div className="toolbar">
                <button disabled={!asset} className="primary" onClick={add}>
                  ＋ Camada da imagem selecionada
                </button>
              </div>
            </>
          )}
          {mode === "Composição" && (
            <label className="check">
              <input
                type="checkbox"
                checked={showCharacter}
                onChange={(e) => setCharacter(e.target.checked)}
              />{" "}
              Personagem selecionado (toque para posicionar)
            </label>
          )}
          {mode === "Composição" && (
            <>
              <h2>Marcadores de jogo</h2>
              <div className="fields">
                <label>
                  Ferramenta de toque
                  <select
                    value={tool}
                    onChange={(e) => setTool(e.target.value)}
                  >
                    <option value="character">Posicionar personagem</option>
                    <option value="spawn">Adicionar spawn</option>
                    <option value="collision">Adicionar colisão</option>
                  </select>
                </label>
                <label>
                  Tipo de inimigo
                  <input
                    value={spawnType}
                    onChange={(e) => setSpawnType(e.target.value)}
                  />
                </label>
              </div>
              {s.spawns.map((a, j) => (
                <div className="strip" key={j}>
                  <span>{a.type}</span>
                  <Num
                    label="X"
                    value={a.x}
                    max={s.width}
                    onChange={(x) =>
                      update((s) => ({
                        ...s,
                        spawns: s.spawns.map((v, i) =>
                          i === j ? { ...v, x } : v,
                        ),
                      }))
                    }
                  />
                  <Num
                    label="Y"
                    value={a.y}
                    max={s.height}
                    onChange={(y) =>
                      update((s) => ({
                        ...s,
                        spawns: s.spawns.map((v, i) =>
                          i === j ? { ...v, y } : v,
                        ),
                      }))
                    }
                  />
                  <button
                    onClick={() =>
                      update((s) => ({
                        ...s,
                        spawns: s.spawns.filter((_, i) => i !== j),
                      }))
                    }
                  >
                    Excluir
                  </button>
                </div>
              ))}
              {s.collisions.map((a, j) => (
                <div className="strip" key={j}>
                  <span>Colisão {j + 1}</span>
                  {(["x", "y", "w", "h"] as const).map((k) => (
                    <Num
                      key={k}
                      label={k.toUpperCase()}
                      min={k === "w" || k === "h" ? 1 : 0}
                      value={a[k]}
                      onChange={(v) =>
                        update((s) => ({
                          ...s,
                          collisions: s.collisions.map((r, i) =>
                            i === j ? { ...r, [k]: v } : r,
                          ),
                        }))
                      }
                    />
                  ))}
                  <button
                    onClick={() =>
                      update((s) => ({
                        ...s,
                        collisions: s.collisions.filter((_, i) => i !== j),
                      }))
                    }
                  >
                    Excluir
                  </button>
                </div>
              ))}
            </>
          )}
          {mode === "Cenários" && (
            <>
              <h2>Camadas</h2>
              <div className="layerlist">
                {s.layers.map((a, j) => (
                  <div
                    key={a.id}
                    className={a.id === l?.id ? "layer selected" : "layer"}
                  >
                    <button onClick={() => setLayer(a.id)}>
                      {j + 1}. {a.name}
                    </button>
                    <button
                      onClick={() =>
                        update((s) => ({
                          ...s,
                          layers: s.layers.map((k) =>
                            k.id === a.id ? { ...k, visible: !k.visible } : k,
                          ),
                        }))
                      }
                    >
                      {a.visible ? "Ocultar" : "Mostrar"}
                    </button>
                  </div>
                ))}
              </div>
              {l && (
                <>
                  <div className="toolbar">
                    <button
                      onClick={() =>
                        update((s) => ({ ...s, layers: move(s.layers, i, -1) }))
                      }
                    >
                      ↓ Atrás
                    </button>
                    <button
                      onClick={() =>
                        update((s) => ({ ...s, layers: move(s.layers, i, 1) }))
                      }
                    >
                      ↑ Frente
                    </button>
                    <button
                      onClick={() =>
                        update((s) => ({
                          ...s,
                          layers: s.layers.filter((a) => a.id !== l.id),
                        }))
                      }
                    >
                      Excluir camada
                    </button>
                  </div>
                  <div className="fields">
                    {(["x", "y", "w", "h"] as const).map((k) => (
                      <Num
                        key={k}
                        label={k.toUpperCase()}
                        min={k === "w" || k === "h" ? 1 : -8192}
                        value={l[k]}
                        onChange={(v) => updateLayer((l) => ({ ...l, [k]: v }))}
                      />
                    ))}
                  </div>
                  <Slider
                    label="Profundidade %"
                    value={Math.round(l.depth * 100)}
                    max={100}
                    onChange={(v) =>
                      updateLayer((l) => ({ ...l, depth: v / 100 }))
                    }
                  />
                  <Edits
                    edit={l.edit}
                    change={(edit) => updateLayer((l) => ({ ...l, edit }))}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
