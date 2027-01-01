import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import JSZip from "jszip";
import {
  initial,
  id,
  newClip,
  grid,
  frameFrom,
  normalizeRect,
  move,
  slug,
  clamp,
  editDefaults,
  type Project,
  type Frame,
  type Rect,
  type Edit,
  type Clip,
  type Asset,
} from "./model";
import { load, save } from "./storage";
import {
  imported,
  renderFrame,
  buildAtlas,
  blob,
  download,
  json,
  image,
} from "./render";
import "./style.css";
import { SceneEditor } from "./scene";
import { AILab } from "./ai";
import { exportGame } from "./integration";
export type Change = (f: (p: Project) => Project) => void;
const modules = [
  "Sprites",
  "Animação",
  "Cenários",
  "Composição",
  "IA",
] as const;
type Module = (typeof modules)[number];
const states = [
  "IDLE",
  "WALKING",
  "ATTACKING_JAB",
  "ATTACKING_STRAIGHT",
  "WINDING_UP",
  "DODGING",
  "HIT",
  "DEAD",
];
export function Num({
  label,
  value,
  onChange,
  min = 0,
  max = 8192,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(clamp(Number(e.target.value), min, max))}
      />
    </label>
  );
}
export function Slider({
  label,
  value,
  onChange,
  min = 0,
  max = 200,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label className="slider">
      <span>
        {label} <b>{value}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}
export function Edits({
  edit,
  change,
}: {
  edit: Edit;
  change: (v: Edit) => void;
}) {
  const u = (k: keyof Edit, v: number | string | boolean) =>
    change({ ...edit, [k]: v });
  return (
    <div className="controls">
      <label>
        Cor do fundo
        <input
          type="color"
          value={edit.key}
          onChange={(e) => u("key", e.target.value)}
        />
      </label>
      <Slider
        label="Remoção por cor (0 = desligado)"
        value={edit.tolerance}
        max={180}
        onChange={(v) => u("tolerance", v)}
      />
      <Slider
        label="Brilho"
        value={edit.brightness}
        onChange={(v) => u("brightness", v)}
      />
      <Slider
        label="Saturação"
        value={edit.saturation}
        onChange={(v) => u("saturation", v)}
      />
      <Slider
        label="Matiz"
        value={edit.hue}
        max={180}
        min={-180}
        onChange={(v) => u("hue", v)}
      />
      <Slider
        label="Opacidade"
        value={edit.opacity}
        max={100}
        onChange={(v) => u("opacity", v)}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={edit.flip}
          onChange={(e) => u("flip", e.target.checked)}
        />{" "}
        Espelhar horizontalmente
      </label>
      <button onClick={() => change(editDefaults())}>Restaurar imagem</button>
    </div>
  );
}
export function Surface({
  draw,
  ratio = 1,
  onPoint,
}: {
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => Promise<void>;
  ratio?: number;
  onPoint?: (x: number, y: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    const c = ref.current!;
    const tmp = document.createElement("canvas");
    tmp.width = c.width;
    tmp.height = c.height;
    draw(tmp.getContext("2d")!, tmp.width, tmp.height)
      .then(() => {
        if (!cancelled) {
          const g = c.getContext("2d")!;
          g.clearRect(0, 0, c.width, c.height);
          g.drawImage(tmp, 0, 0);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [draw, ratio]);
  return (
    <canvas
      className="surface checker"
      ref={ref}
      width={Math.round(960 * Math.min(1, ratio))}
      height={Math.round(960 / Math.max(1, ratio))}
      onPointerDown={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        onPoint?.(
          (e.clientX - b.left) / b.width,
          (e.clientY - b.top) / b.height,
        );
      }}
    />
  );
}
function fit(w: number, h: number, sw: number, sh: number) {
  let s = Math.min(w / sw, h / sh);
  return { s, x: (w - sw * s) / 2, y: (h - sh * s) / 2 };
}
function SpriteSource({
  a,
  crop,
  setCrop,
}: {
  a: Asset;
  crop: Rect;
  setCrop: (r: Rect) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    start = useRef<{ x: number; y: number } | null>(null);
  const point = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - r.left) / r.width) * a.w, 0, a.w - 1),
      y: clamp(((e.clientY - r.top) / r.height) * a.h, 0, a.h - 1),
    };
  };
  return (
    <div
      className="source checker"
      ref={ref}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = point(e);
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        const p = point(e),
          s = start.current;
        start.current = null;
        setCrop(
          normalizeRect(
            {
              x: Math.min(p.x, s.x),
              y: Math.min(p.y, s.y),
              w: Math.abs(p.x - s.x),
              h: Math.abs(p.y - s.y),
            },
            a.w,
            a.h,
          ),
        );
      }}
    >
      <img draggable={false} src={a.data} />
      <div
        className="crop"
        style={{
          left: (crop.x / a.w) * 100 + "%",
          top: (crop.y / a.h) * 100 + "%",
          width: (crop.w / a.w) * 100 + "%",
          height: (crop.h / a.h) * 100 + "%",
        }}
      />
    </div>
  );
}
function FrameView({
  frame,
  previous,
  assets,
  onPivot,
  boxes = false,
}: {
  frame?: Frame;
  previous?: Frame;
  assets: Asset[];
  onPivot?: (x: number, y: number) => void;
  boxes?: boolean;
}) {
  const geom = useRef({ x: 0, y: 0, s: 1, w: 1, h: 1 });
  return (
    <Surface
      draw={async (g, w, h) => {
        if (!frame) return;
        const f = frame,
          c = await renderFrame(f, assets),
          s = Math.min((w * 0.76) / c.width, (h * 0.76) / c.height),
          x = w / 2 - f.px * s,
          y = h * 0.86 - f.py * s;
        geom.current = { x, y, s, w, h };
        if (previous) {
          const q = await renderFrame(previous, assets);
          g.globalAlpha = 0.28;
          g.drawImage(
            q,
            w / 2 - previous.px * s,
            h * 0.86 - previous.py * s,
            q.width * s,
            q.height * s,
          );
          g.globalAlpha = 1;
        }
        g.drawImage(c, x, y, c.width * s, c.height * s);
        g.strokeStyle = "#f4b45e";
        g.beginPath();
        g.moveTo(0, h * 0.86);
        g.lineTo(w, h * 0.86);
        g.stroke();
        g.beginPath();
        g.arc(w / 2, h * 0.86, 5, 0, Math.PI * 2);
        g.stroke();
        if (boxes) {
          for (const [r, color] of [
            [f.hit, "#59e5ad"],
            [f.attack, "#ff775b"],
          ] as const) {
            if (!r) continue;
            g.strokeStyle = color;
            g.lineWidth = 2;
            g.strokeRect(x + r.x * s, y + r.y * s, r.w * s, r.h * s);
          }
        }
      }}
      onPoint={
        onPivot && frame
          ? (x, y) => {
              const m = geom.current;
              onPivot(
                clamp((x * m.w - m.x) / m.s, 0, frame.crop.w),
                clamp((y * m.h - m.y) / m.s, 0, frame.crop.h),
              );
            }
          : undefined
      }
    />
  );
}
function App() {
  const [p, setP] = useState<Project>(initial),
    [past, setPast] = useState<Project[]>([]),
    [future, setFuture] = useState<Project[]>([]),
    [ready, setReady] = useState(false),
    [status, setStatus] = useState("Abrindo projeto…"),
    [tab, setTab] = useState<Module>("Sprites"),
    [assetId, setAsset] = useState(""),
    [crop, setCrop] = useState<Rect>({ x: 0, y: 0, w: 1, h: 1 }),
    [cols, setCols] = useState(4),
    [rows, setRows] = useState(1),
    [idx, setIdx] = useState(0),
    [playing, setPlaying] = useState(false),
    [onion, setOnion] = useState(true),
    [atlasCols, setAtlasCols] = useState(10),
    [busy, setBusy] = useState(false),
    [phase, setPhase] = useState(1);
  const pRef = useRef(p);
  pRef.current = p;
  useEffect(() => {
    load()
      .then((v) => {
        if (v) setP(v);
        setStatus("Projeto local");
      })
      .catch(() => setStatus("Armazenamento indisponível"))
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      save(p)
        .then(() => setStatus("Salvo neste dispositivo"))
        .catch(() => setStatus("Falha ao salvar — exporte um backup"));
    }, 350);
    return () => clearTimeout(t);
  }, [p, ready]);
  const change: Change = (f) => {
    const old = pRef.current,
      next = f(old);
    pRef.current = next;
    setPast((v) => [...v.slice(-19), old]);
    setFuture([]);
    setP(next);
  };
  const undo = () => {
    if (!past.length) return;
    setFuture((v) => [p, ...v]);
    setP(past.at(-1)!);
    setPast((v) => v.slice(0, -1));
  };
  const redo = () => {
    if (!future.length) return;
    setPast((v) => [...v, p]);
    setP(future[0]);
    setFuture((v) => v.slice(1));
  };
  const clip = p.clips.find((c) => c.id === p.active) ?? p.clips[0],
    frames = clip.frames,
    selected = Math.min(idx, Math.max(0, frames.length - 1)),
    frame = frames[selected],
    asset = p.assets.find((a) => a.id === assetId) ?? p.assets[0];
  const updateClip = (fn: (c: Clip) => Clip) =>
    change((q) => ({
      ...q,
      clips: q.clips.map((c) => (c.id === clip.id ? fn(c) : c)),
    }));
  const updateFrame = (fn: (f: Frame) => Frame) =>
    updateClip((c) => ({
      ...c,
      frames: c.frames.map((f, i) => (i === selected ? fn(f) : f)),
    }));
  const addFrames = (f: Frame[]) => {
    setIdx(frames.length);
    updateClip((c) => ({ ...c, frames: [...c.frames, ...f] }));
    setTab("Animação");
  };
  useEffect(() => {
    setPlaying(false);
    setIdx(0);
  }, [clip.id]);
  useEffect(() => {
    if (asset) setCrop({ x: 0, y: 0, w: asset.w, h: asset.h });
  }, [asset?.id]);
  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const t = setInterval(
      () =>
        setIdx((i) => {
          if (i + 1 >= frames.length) {
            if (!clip.loop) {
              setPlaying(false);
              return frames.length - 1;
            }
            return 0;
          }
          return i + 1;
        }),
      1000 / clip.fps,
    );
    return () => clearInterval(t);
  }, [playing, frames.length, clip.fps, clip.loop]);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const importFiles = (files: FileList) =>
    run(async () => {
      const a: Asset[] = [];
      for (const f of Array.from(files)) a.push(await imported(f));
      change((q) => ({ ...q, assets: [...q.assets, ...a] }));
      setAsset(a[0].id);
    });
  const output = (type: "image/png" | "image/webp") =>
    run(async () => {
      if (!frame) throw Error("Selecione um frame");
      await download(
        await blob(await renderFrame(frame, p.assets), type),
        slug(clip.character) +
          "-" +
          slug(clip.name) +
          "-" +
          (selected + 1) +
          (type === "image/png" ? ".png" : ".webp"),
      );
    });
  const atlas = () =>
    run(async () => {
      const a = await buildAtlas(frames, p.assets, atlasCols),
        name = slug(clip.character) + "-" + slug(clip.name),
        z = new JSZip();
      z.file(name + ".png", await blob(a.canvas));
      z.file(
        name + ".json",
        JSON.stringify({
          image: name + ".png",
          fps: clip.fps,
          loop: clip.loop,
          frameWidth: a.layout.w,
          frameHeight: a.layout.h,
          columns: a.layout.cols,
          rows: a.layout.rows,
          frames: frames.map((f, i) => ({
            index: i,
            x: (i % a.layout.cols) * a.layout.w,
            y: Math.floor(i / a.layout.cols) * a.layout.h,
            pivot: { x: f.px, y: f.py },
          })),
        }),
      );
      await download(await z.generateAsync({ type: "blob" }), name + ".zip");
    });
  return (
    <div className="app">
      <header>
        <div className="brand">
          <span className="logo">SL</span>
          <div>
            <strong>
              SpriteLab<span> Studio</span>
            </strong>
            <small>ARAMAR GAME DEV · ALPHA</small>
          </div>
        </div>
        <div className="headerActions">
          <button
            disabled={!past.length || busy}
            onClick={undo}
            title="Desfazer"
          >
            ↶ <span>Desfazer</span>
          </button>
          <button
            disabled={!future.length || busy}
            onClick={redo}
            title="Refazer"
          >
            ↷ <span>Refazer</span>
          </button>
          <button
            onClick={() =>
              run(() => download(json(p), "spritelab-project.json"))
            }
          >
            Backup
          </button>
        </div>
      </header>
      <nav>
        {modules.map((m, i) => (
          <button
            key={m}
            className={m === tab ? "current" : ""}
            onClick={() => setTab(m)}
          >
            <span>{["◫", "▶", "▧", "▱", "✦"][i]}</span>
            {m}
          </button>
        ))}
      </nav>
      <main>
        <aside className="panel library">
          <h2>
            Biblioteca <span>{p.assets.length}</span>
          </h2>
          <label className="upload">
            ＋ Importar imagens
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              disabled={busy || !ready}
              onChange={(e) => {
                if (e.target.files?.length) importFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <div className="assetlist">
            {p.assets.map((a) => (
              <button
                key={a.id}
                className={asset?.id === a.id ? "selected" : ""}
                onClick={() => setAsset(a.id)}
              >
                <img src={a.data} />
                <span>
                  {a.name}
                  <small>
                    {a.w} × {a.h}
                  </small>
                </span>
              </button>
            ))}
          </div>
          <h2>Catálogo de animações</h2>
          <select
            aria-label="Animação atual"
            value={clip.id}
            onChange={(e) => change((q) => ({ ...q, active: e.target.value }))}
          >
            {p.clips.map((c) => (
              <option value={c.id} key={c.id}>
                {c.character} · {c.name}
              </option>
            ))}
          </select>
          <button
            onClick={() =>
              change((q) => {
                let c = newClip(clip.character);
                return { ...q, clips: [...q.clips, c], active: c.id };
              })
            }
          >
            ＋ Nova animação
          </button>
          <button
            disabled={p.clips.length === 1}
            onClick={() =>
              change((q) => {
                const clips = q.clips.filter((c) => c.id !== clip.id);
                return { ...q, clips, active: clips[0].id };
              })
            }
          >
            Excluir animação atual
          </button>
          <label>
            Personagem
            <input
              value={clip.character}
              onChange={(e) =>
                updateClip((c) => ({ ...c, character: e.target.value }))
              }
            />
          </label>
          <label>
            Estado
            <select
              value={clip.name}
              onChange={(e) =>
                updateClip((c) => ({ ...c, name: e.target.value }))
              }
            >
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="upload secondary">
            Restaurar backup
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  run(async () => {
                    const v = JSON.parse(await f.text());
                    if (
                      !Array.isArray(v.assets) ||
                      !Array.isArray(v.clips) ||
                      !v.clips.length ||
                      !v.scene ||
                      !Array.isArray(v.scene.layers) ||
                      !Array.isArray(v.scene.spawns) ||
                      !Array.isArray(v.scene.collisions) ||
                      !Array.isArray(v.prompts) ||
                      !v.clips.every((c: Clip) => Array.isArray(c.frames)) ||
                      !v.clips.some((c: Clip) => c.id === v.active)
                    )
                      throw Error("Backup inválido");
                    change(() => v);
                  });
                e.target.value = "";
              }}
            />
          </label>
        </aside>
        <section className="workspace">
          {tab === "Sprites" ? (
            <>
              <div className="sectionhead">
                <div>
                  <h1>Sprite Workshop</h1>
                  <p>
                    Importe uma referência ou spritesheet e recorte os frames.
                  </p>
                </div>
                <span className="tag">V0.1</span>
              </div>
              {asset ? (
                <>
                  <div className="stage">
                    <SpriteSource a={asset} crop={crop} setCrop={setCrop} />
                  </div>
                  <div className="toolbar">
                    <button
                      className="primary"
                      onClick={() => addFrames([frameFrom(asset, crop)])}
                    >
                      ＋ Recorte à timeline
                    </button>
                    <button
                      onClick={() =>
                        setCrop({ x: 0, y: 0, w: asset.w, h: asset.h })
                      }
                    >
                      Imagem inteira
                    </button>
                  </div>
                  <div className="fields">
                    {(["x", "y", "w", "h"] as const).map((k) => (
                      <Num
                        key={k}
                        label={k.toUpperCase()}
                        value={crop[k]}
                        onChange={(v) =>
                          setCrop(
                            normalizeRect(
                              { ...crop, [k]: v },
                              asset.w,
                              asset.h,
                            ),
                          )
                        }
                      />
                    ))}
                  </div>
                  <div className="strip">
                    <Num
                      label="Colunas"
                      value={cols}
                      min={1}
                      max={64}
                      onChange={setCols}
                    />
                    <Num
                      label="Linhas"
                      value={rows}
                      min={1}
                      max={64}
                      onChange={setRows}
                    />
                    <button
                      onClick={() => {
                        try {
                          addFrames(grid(asset, cols, rows));
                        } catch (e) {
                          setStatus(String(e));
                        }
                      }}
                    >
                      Dividir grade
                    </button>
                  </div>
                </>
              ) : (
                <div className="empty checker">
                  <b>◫</b>
                  <h2>Seu primeiro sprite</h2>
                  <p>
                    Importe imagens do protagonista ou capangas para começar.
                  </p>
                  <label className="upload">
                    ＋ Importar imagens
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      disabled={busy || !ready}
                      onChange={(e) => {
                        if (e.target.files?.length) importFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              )}
            </>
          ) : tab === "Animação" ? (
            <>
              <div className="sectionhead">
                <div>
                  <h1>Animation Lab</h1>
                  <p>
                    {clip.character} / {clip.name} · {frames.length} frames
                  </p>
                </div>
                <span className="tag">V0.1</span>
              </div>
              <div className="stage">
                <FrameView
                  frame={frame}
                  previous={
                    onion && !playing && selected > 0
                      ? frames[selected - 1]
                      : undefined
                  }
                  assets={p.assets}
                  onPivot={(px, py) => updateFrame((f) => ({ ...f, px, py }))}
                  boxes
                />
              </div>
              <div className="toolbar">
                <button
                  className="primary"
                  disabled={!frames.length}
                  onClick={() => {
                    if (!playing && selected === frames.length - 1) setIdx(0);
                    setPlaying(!playing);
                  }}
                >
                  {playing ? "Ⅱ Pausar" : "▶ Reproduzir"}
                </button>
                <button onClick={() => setIdx(Math.max(0, selected - 1))}>
                  ‹
                </button>
                <button
                  onClick={() =>
                    setIdx(
                      Math.max(0, Math.min(frames.length - 1, selected + 1)),
                    )
                  }
                >
                  ›
                </button>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={onion}
                    onChange={(e) => setOnion(e.target.checked)}
                  />{" "}
                  Onion skin
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={clip.loop}
                    onChange={(e) =>
                      updateClip((c) => ({ ...c, loop: e.target.checked }))
                    }
                  />{" "}
                  Loop
                </label>
              </div>
              <Slider
                label="FPS"
                value={clip.fps}
                min={1}
                max={30}
                onChange={(fps) => updateClip((c) => ({ ...c, fps }))}
              />
              <div className="timeline">
                {frames.map((f, i) => (
                  <button
                    key={f.id}
                    className={selected === i ? "selected" : ""}
                    onClick={() => {
                      setPlaying(false);
                      setIdx(i);
                    }}
                  >
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    <Thumb frame={f} assets={p.assets} />
                  </button>
                ))}
              </div>
              <div className="toolbar">
                <button
                  disabled={!frame || selected === 0}
                  onClick={() => {
                    updateClip((c) => ({
                      ...c,
                      frames: move(c.frames, selected, -1),
                    }));
                    setIdx(selected - 1);
                  }}
                >
                  ← Mover
                </button>
                <button
                  disabled={!frame || selected === frames.length - 1}
                  onClick={() => {
                    updateClip((c) => ({
                      ...c,
                      frames: move(c.frames, selected, 1),
                    }));
                    setIdx(selected + 1);
                  }}
                >
                  Mover →
                </button>
                <button
                  disabled={!frame}
                  onClick={() =>
                    updateClip((c) => ({
                      ...c,
                      frames: [
                        ...c.frames.slice(0, selected + 1),
                        { ...frame, id: id() },
                        ...c.frames.slice(selected + 1),
                      ],
                    }))
                  }
                >
                  Duplicar
                </button>
                <button
                  disabled={!frame}
                  onClick={() =>
                    updateClip((c) => ({
                      ...c,
                      frames: c.frames.filter((_, i) => i !== selected),
                    }))
                  }
                >
                  Excluir
                </button>
              </div>
            </>
          ) : tab === "Cenários" || tab === "Composição" ? (
            <SceneEditor
              p={p}
              change={change}
              asset={asset}
              frame={frame}
              mode={tab}
              run={run}
            />
          ) : (
            <AILab p={p} change={change} asset={asset} run={run} />
          )}
        </section>
        <aside className="panel inspector">
          <h2>Propriedades</h2>
          {frame && tab === "Animação" ? (
            <>
              <div className="fields">
                <Num
                  label="Pivô X"
                  value={Math.round(frame.px)}
                  max={frame.crop.w}
                  onChange={(px) => updateFrame((f) => ({ ...f, px }))}
                />
                <Num
                  label="Pivô Y"
                  value={Math.round(frame.py)}
                  max={frame.crop.h}
                  onChange={(py) => updateFrame((f) => ({ ...f, py }))}
                />
              </div>
              <Edits
                edit={frame.edit}
                change={(edit) => updateFrame((f) => ({ ...f, edit }))}
              />
              <h2>Hitboxes</h2>
              {(["hit", "attack"] as const).map((k) => (
                <div key={k} className="boxedit">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!frame[k]}
                      onChange={(e) =>
                        updateFrame((f) => ({
                          ...f,
                          [k]: e.target.checked
                            ? {
                                x: Math.round(f.crop.w / 4),
                                y: Math.round(f.crop.h / 4),
                                w: Math.max(1, Math.round(f.crop.w / 2)),
                                h: Math.max(1, Math.round(f.crop.h / 2)),
                              }
                            : undefined,
                        }))
                      }
                    />
                    {k === "hit" ? "Corpo (verde)" : "Ataque ativo (vermelho)"}
                  </label>
                  {frame[k] && (
                    <div className="fields">
                      {(["x", "y", "w", "h"] as const).map((n) => (
                        <Num
                          key={n}
                          label={n.toUpperCase()}
                          value={frame[k]![n]}
                          min={n === "w" || n === "h" ? 1 : -8192}
                          onChange={(v) =>
                            updateFrame((f) => ({
                              ...f,
                              [k]: { ...f[k]!, [n]: v },
                            }))
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <h2>Exportar</h2>
              <div className="toolbar">
                <button disabled={busy} onClick={() => output("image/png")}>
                  PNG
                </button>
                <button disabled={busy} onClick={() => output("image/webp")}>
                  WebP
                </button>
              </div>
              <Num
                label="Colunas da sheet"
                value={atlasCols}
                min={1}
                max={64}
                onChange={setAtlasCols}
              />
              <button className="primary" disabled={busy} onClick={atlas}>
                Exportar sheet + JSON
              </button>
            </>
          ) : (
            <p className="muted">
              Selecione um frame na animação para ajustar cor, pivô e
              exportação.
            </p>
          )}
          <h2>Sunset Brawler</h2>
          <Num
            label="Fase do background"
            value={phase}
            min={1}
            max={5}
            onChange={setPhase}
          />
          <button
            className="primary"
            disabled={busy || !ready}
            onClick={() =>
              run(async () =>
                download(
                  await exportGame(p, atlasCols, phase),
                  "sunset-brawler-assets.zip",
                ),
              )
            }
          >
            Exportar pacote do jogo
          </button>
          <p className="muted">
            Spritesheets em grade + configuração do SpriteManager. Metadados de
            cena para integração manual.
          </p>
        </aside>
      </main>
      <footer role="status">
        <span className="dot" /> {busy ? "Processando…" : status}
        <span>v0.4 Alpha</span>
      </footer>
    </div>
  );
}
function Thumb({ frame, assets }: { frame: Frame; assets: Asset[] }) {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    renderFrame(frame, assets)
      .then((c) => {
        if (!active || !r.current) return;
        let g = r.current.getContext("2d")!,
          f = fit(80, 70, c.width, c.height);
        g.clearRect(0, 0, 80, 70);
        g.drawImage(c, f.x, f.y, c.width * f.s, c.height * f.s);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [frame, assets]);
  return <canvas ref={r} width={80} height={70} />;
}
createRoot(document.getElementById("root")!).render(<App />);
