import { useState, useEffect, useRef } from "react";
import { Num, Slider, Edits, Surface, type Change } from "./main";
import {
  id,
  newClip,
  frameFrom,
  move,
  clamp,
  type Project,
  type Frame,
  type Clip,
  type Edit,
  type Asset,
} from "./model";
import { imported, renderGameFrame } from "./render";
import { SheetImport } from "./sheetImport";
import { SmartImport } from "./smartImport";
import { CELL, gameProfile, gameTiming, type FitMode } from "./spriteProfile";

const steps = [
  "Animação",
  "Importar",
  "Organizar",
  "Ajustar",
  "Sincronizar",
  "Exportar",
];
const states = [
  ["IDLE", "Idle / Repouso"],
  ["WALK", "Caminhada (Walk)"],
  ["WALKING", "Corrida (Running)"],
  ["ATTACKING_JAB", "Soco rápido"],
  ["ATTACKING_STRAIGHT", "Soco direto"],
  ["WINDING_UP", "Especial"],
  ["DODGING", "Esquiva"],
  ["HIT", "Receber dano"],
  ["DEAD", "Queda / morte"],
];
const profiles = [
  "Protagonista",
  "enemieOne",
  "enemieTwo",
  "bossOne",
  "bossTwo",
];
export function GamePreview({
  clip,
  frame,
  assets,
  previous,
  inGame = false,
  boxes = false,
}: {
  clip: Clip;
  frame?: Frame;
  assets: Asset[];
  previous?: Frame;
  inGame?: boolean;
  boxes?: boolean;
}) {
  const profile = gameProfile(clip.character);
  return (
    <Surface
      ratio={inGame ? 800 / 600 : 1}
      draw={async (g, w, h) => {
        if (!frame) return;
        const r = await renderGameFrame(clip, frame, assets);
        const z = inGame ? (w / 800) * profile.scale : Math.min(w, h) / CELL;
        const x = (w - CELL * z) / 2,
          y = inGame
            ? h * 0.8 - (CELL - profile.offsetY) * z
            : (h - CELL * z) / 2;
        if (inGame) {
          g.fillStyle = "#202c3a";
          g.fillRect(0, 0, w, h * 0.8);
          g.fillStyle = "#394553";
          g.fillRect(0, h * 0.8, w, h * 0.2);
          g.strokeStyle = "#a2b1bf";
          g.setLineDash([5, 5]);
          g.beginPath();
          g.moveTo(0, h * 0.8);
          g.lineTo(w, h * 0.8);
          g.stroke();
          g.setLineDash([]);
        } else {
          g.strokeStyle = "#d29d61";
          g.lineWidth = 2;
          g.strokeRect(x + 1, y + 1, CELL * z - 2, CELL * z - 2);
        }
        if (previous) {
          g.globalAlpha = 0.25;
          g.drawImage(
            (await renderGameFrame(clip, previous, assets)).canvas,
            x,
            y,
            CELL * z,
            CELL * z,
          );
          g.globalAlpha = 1;
        }
        g.drawImage(r.canvas, x, y, CELL * z, CELL * z);
        const baseline = y + (CELL - profile.offsetY) * z;
        g.strokeStyle = "#f1aa55";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x, baseline);
        g.lineTo(x + CELL * z, baseline);
        g.stroke();
        if (boxes) {
          for (const [b, color] of [
            [frame.hit, "#64e5ae"],
            [frame.attack, "#ff775b"],
          ] as const) {
            if (!b) continue;
            const m = r.geometry;
            g.strokeStyle = color;
            g.lineWidth = 2;
            g.strokeRect(
              x + (m.x + b.x * m.scale) * z,
              y + (m.y + b.y * m.scale) * z,
              b.w * m.scale * z,
              b.h * m.scale * z,
            );
          }
        }
      }}
    />
  );
}
function FrameThumb({
  clip,
  frame,
  assets,
}: {
  clip: Clip;
  frame: Frame;
  assets: Asset[];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    renderGameFrame(clip, frame, assets)
      .then((r) => {
        const g = ref.current?.getContext("2d");
        if (active && g) {
          g.clearRect(0, 0, 80, 80);
          g.drawImage(r.canvas, 0, 0, 80, 80);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [clip, frame, assets]);
  return <canvas ref={ref} width={80} height={80} />;
}
type Props = {
  p: Project;
  clip: Clip;
  change: Change;
  updateClip: (fn: (c: Clip) => Clip) => void;
  step: number;
  setStep: (n: number) => void;
  selected: number;
  setIdx: (n: number) => void;
  playing: boolean;
  setPlaying: (v: boolean) => void;
  onion: boolean;
  setOnion: (v: boolean) => void;
  busy: boolean;
  ready: boolean;
  run: (fn: () => Promise<void>) => void;
  onCrop: () => void;
  onExport: () => void;
  onOutput: (type: "image/png" | "image/webp") => void;
};
export function AnimationWorkflow({
  p,
  clip,
  change,
  updateClip,
  step,
  setStep,
  selected,
  setIdx,
  playing,
  setPlaying,
  onion,
  setOnion,
  busy,
  ready,
  run,
  onCrop,
  onExport,
  onOutput,
}: Props) {
  const [chosen, setChosen] = useState<string[]>([]),
    [applyAll, setApplyAll] = useState(false),
    [inGame, setInGame] = useState(false),
    [importMode, setImportMode] = useState<"sheet" | "individual" | "smart">("sheet");
  const frames = clip.frames,
    frame = frames[selected],
    profile = gameProfile(clip.character);
  const switchStep = (n: number) => {
    setPlaying(false);
    setStep(n);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const select = (n: number) => {
    setPlaying(false);
    setIdx(n);
  };
  const add = (assets: Asset[]) => {
    if (!assets.length) return;
    updateClip((c) => ({
      ...c,
      frames: [
        ...c.frames,
        ...assets.map((a) => frameFrom(a, { x: 0, y: 0, w: a.w, h: a.h })),
      ],
    }));
    setIdx(frames.length);
    setChosen([]);
  };
  const importDirect = (files: FileList) =>
    run(async () => {
      const inputs = Array.from(files).sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        }),
      );
      const importedAssets: Asset[] = [];
      for (const f of inputs) importedAssets.push(await imported(f));
      change((q) => ({
        ...q,
        assets: [...q.assets, ...importedAssets],
        clips: q.clips.map((c) =>
          c.id === clip.id
            ? {
                ...c,
                frames: [
                  ...c.frames,
                  ...importedAssets.map((a) =>
                    frameFrom(a, { x: 0, y: 0, w: a.w, h: a.h }),
                  ),
                ],
              }
            : c,
        ),
      }));
      setIdx(frames.length);
    });
  const editFrame = (fn: (f: Frame) => Frame) =>
    updateClip((c) => ({
      ...c,
      frames: c.frames.map((f, i) => (applyAll || i === selected ? fn(f) : f)),
    }));
  const frameList = (
    <div className="workflow-frames timeline">
      {frames.map((f, i) => (
        <button
          key={f.id}
          className={i === selected ? "selected" : ""}
          onClick={() => select(i)}
          aria-label={"Frame " + (i + 1)}
        >
          <FrameThumb clip={clip} frame={f} assets={p.assets} />
          <span>
            {i + 1} · {p.assets.find((a) => a.id === f.asset)?.name ?? "Imagem"}
          </span>
        </button>
      ))}
    </div>
  );
  const adjustBox = (k: "hit" | "attack", value: boolean) =>
    updateClip((c) => ({
      ...c,
      frames: c.frames.map((f, i) =>
        i === selected
          ? {
              ...f,
              [k]: value
                ? {
                    x: Math.round(f.crop.w / 4),
                    y: Math.round(f.crop.h / 4),
                    w: Math.max(1, Math.round(f.crop.w / 2)),
                    h: Math.max(1, Math.round(f.crop.h / 2)),
                  }
                : undefined,
            }
          : f,
      ),
    }));
  const timing = gameTiming(clip);
  const countGuide = (
    <div className="timing-guide" aria-label="Quantidade sugerida de frames">
      <strong>{frames.length} / {timing.suggestedFrames} frames sugeridos</strong>
      <progress max={timing.suggestedFrames} value={Math.min(frames.length, timing.suggestedFrames)} />
      <small>{frames.length < timing.suggestedFrames
        ? `Faltam ${timing.suggestedFrames - frames.length} para a referência.`
        : frames.length === timing.suggestedFrames
          ? "Quantidade recomendada atingida."
          : `${frames.length - timing.suggestedFrames} acima da referência; exportação permitida.`}</small>
    </div>
  );
  const nextDisabled =
    (step === 1 && !frames.length) || (step >= 2 && !frames.length);
  return (
    <>
      <div className="sectionhead">
        <div>
          <h1>Animation Lab</h1>
          <p>
            {clip.character} ·{" "}
            {states.find((s) => s[0] === clip.name)?.[1] ?? clip.name}
          </p>
        </div>
        <span className="tag">128 × 128</span>
      </div>
      <nav className="workflow-steps" aria-label="Etapas de animação">
        {steps.map((s, i) => (
          <button
            key={s}
            aria-current={step === i ? "step" : undefined}
            className={step === i ? "current" : ""}
            disabled={busy || (i >= 2 && !frames.length)}
            onClick={() => switchStep(i)}
          >
            <span>{i + 1}</span>
            {s}
          </button>
        ))}
      </nav>
      <div className="workflow-body">
        {step === 0 && (
          <div className="editor-grid">
            <div className="editor-tools">
              <h2>Escolha a animação</h2>
              <label>
                Projeto de animação
                <select
                  value={clip.id}
                  onChange={(e) =>
                    change((q) => ({ ...q, active: e.target.value }))
                  }
                >
                  {p.clips.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.character} · {c.name} ({c.frames.length})
                    </option>
                  ))}
                </select>
              </label>
              <div className="toolbar">
                <button
                  onClick={() =>
                    change((q) => {
                      const c = newClip(clip.character);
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
                  Excluir animação
                </button>
              </div>
              <label>
                Personagem
                <select
                  value={
                    profiles.includes(clip.character)
                      ? clip.character
                      : "custom"
                  }
                  onChange={(e) =>
                    updateClip((c) => ({
                      ...c,
                      character:
                        e.target.value === "custom"
                          ? "Personagem"
                          : e.target.value,
                      targetHeight: undefined,
                    }))
                  }
                >
                  {profiles.map((c) => (
                    <option key={c} value={c}>
                      {
                        (
                          {
                            Protagonista: "Protagonista",
                            enemieOne: "Capanga 1",
                            enemieTwo: "Capanga 2",
                            bossOne: "Chefe 1",
                            bossTwo: "Chefe 2",
                          } as Record<string, string>
                        )[c]
                      }
                    </option>
                  ))}
                  <option value="custom">Personalizado</option>
                </select>
              </label>
              {!profiles.includes(clip.character) && (
                <label>
                  Nome
                  <input
                    value={clip.character}
                    onChange={(e) =>
                      updateClip((c) => ({ ...c, character: e.target.value }))
                    }
                  />
                </label>
              )}
              <label>
                Estado
                <select
                  value={clip.name}
                  onChange={(e) =>
                    updateClip((c) => {
                      const name = e.target.value;
                      const preset = gameTiming({ ...c, name });
                      return { ...c, name, fps: preset.fps, loop: preset.loop };
                    })
                  }
                >
                  {states.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label} · {gameTiming({ ...clip, name: key }).suggestedFrames} frames
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="editor-tools">
              <h2>Referência de animação · 24 FPS</h2>
              <div className="game-spec">
                <strong>128 × 128 px</strong>
                <small>Célula individual</small>
                <strong>{profile.scale.toFixed(1)}×</strong>
                <small>Escala no engine</small>
                <strong>{timing.suggestedFrames}</strong>
                <small>Frames sugeridos</small>
                <strong>{timing.duration.toFixed(2)} s</strong>
                <small>Duração sugerida a 24 FPS</small>
              </div>
              <p>{timing.hint} {timing.loop ? "Em loop." : "Uma execução."}</p>
              <p className="muted">Sheet atual do jogo: {profile.frames} frames. A sugestão é uma meta de produção, não um limite de importação.</p>
              {countGuide}
              <button onClick={() => updateClip((c) => ({ ...c, fps: timing.fps, loop: timing.loop }))}>
                Aplicar padrão 24 FPS
              </button>
            </div>
          </div>
        )}
        {step === 1 && (
          <>
            <h2>Importar frames</h2>
            {countGuide}
            <div className="toolbar import-mode" aria-label="Tipo de importação">
              <button className={importMode === "smart" ? "selected" : ""} onClick={() => setImportMode("smart")}>Folha combinada</button>
              <button className={importMode === "sheet" ? "selected" : ""} onClick={() => setImportMode("sheet")}>Spritesheet</button>
              <button className={importMode === "individual" ? "selected" : ""} onClick={() => setImportMode("individual")}>Frames individuais</button>
            </div>
            {importMode === "smart" ? <SmartImport assets={p.assets} ready={ready} busy={busy} run={run} onAdd={(asset,groups)=>{
              change(q=>{
                const clips=[...q.clips];
                let active=q.active;
                for(const group of groups){
                  const i=clips.findIndex(c=>c.character===clip.character&&c.name===group.state);
                  if(i>=0){clips[i]={...clips[i],frames:[...clips[i].frames,...group.frames],fitMode:"shared"}; if(group===groups[0])active=clips[i].id;}
                  else {const c=newClip(clip.character,group.state); c.frames=group.frames; c.fitMode="shared"; clips.push(c); if(group===groups[0])active=c.id;}
                }
                return {...q,clips,active,assets:q.assets.some(a=>a.id===asset.id)?q.assets:[...q.assets,asset]};
              });
              setIdx(0);
            }} /> : importMode === "sheet" ? <SheetImport assets={p.assets} busy={busy} ready={ready} run={run} onAdd={(asset, newFrames) => {
              change(q => ({ ...q, assets: q.assets.some(a => a.id === asset.id) ? q.assets : [...q.assets,asset],
                clips: q.clips.map(c => c.id === clip.id ? { ...c, frames: [...c.frames,...newFrames] } : c) }));
              setIdx(frames.length);
            }} /> : <>
            <div className="editor-tools">
              <label className="upload">
                ＋ Importar imagens para esta animação
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  disabled={!ready || busy}
                  onChange={(e) => {
                    if (e.target.files?.length) importDirect(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              <p>
                Arquivos individuais são adicionados em ordem natural do nome.
                Para uma folha de poses, use o modo Spritesheet.
              </p>
              <button onClick={onCrop}>Recorte manual avançado</button>
            </div>
            <h2>Usar imagens da biblioteca</h2>
            {p.assets.length ? (
              <>
                <div className="workflow-assets">
                  {p.assets.map((a) => (
                    <button
                      key={a.id}
                      aria-pressed={chosen.includes(a.id)}
                      className={chosen.includes(a.id) ? "selected" : ""}
                      onClick={() =>
                        setChosen((v) =>
                          v.includes(a.id)
                            ? v.filter((k) => k !== a.id)
                            : [...v, a.id],
                        )
                      }
                    >
                      <img src={a.data} alt="" />
                      <span>{a.name}</span>
                    </button>
                  ))}
                </div>
                <button
                  className="primary"
                  disabled={!chosen.length}
                  onClick={() =>
                    add(
                      chosen
                        .map((k) => p.assets.find((a) => a.id === k)!)
                        .filter(Boolean),
                    )
                  }
                >
                  Adicionar {chosen.length} selecionados
                </button>
              </>
            ) : (
              <p>Nenhuma imagem na biblioteca.</p>
            )}
            </>}
            <h2>{frames.length} frames na animação</h2>
            {frameList}
          </>
        )}
        {step === 2 && (
          <>
            <h2>Organizar frames</h2>
            {countGuide}
            <div className="editor-grid">
              <div className="editor-preview">
                <div className="stage">
                  <GamePreview clip={clip} frame={frame} assets={p.assets} />
                </div>
                {frameList}
              </div>
              <div className="editor-tools">
                <h2>
                  Frame {selected + 1} de {frames.length}
                </h2>
                <button
                  disabled={selected === 0}
                  onClick={() => {
                    updateClip((c) => ({
                      ...c,
                      frames: move(c.frames, selected, -1),
                    }));
                    select(selected - 1);
                  }}
                >
                  Mover para trás
                </button>
                <button
                  disabled={selected === frames.length - 1}
                  onClick={() => {
                    updateClip((c) => ({
                      ...c,
                      frames: move(c.frames, selected, 1),
                    }));
                    select(selected + 1);
                  }}
                >
                  Mover para frente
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
                  onClick={() => {
                    updateClip((c) => ({
                      ...c,
                      frames: c.frames.filter((_, i) => i !== selected),
                    }));
                    select(Math.max(0, selected - 1));
                  }}
                >
                  Excluir frame
                </button>
                <button onClick={() => switchStep(1)}>
                  Importar mais frames
                </button>
              </div>
            </div>
          </>
        )}
        {step === 3 && frame && (
          <div className="editor-grid">
            <div className="editor-preview">
              <div className="stage">
                <GamePreview
                  clip={clip}
                  frame={frame}
                  assets={p.assets}
                  boxes
                />
              </div>
              <p className="hint">
                Enquadramento fixo: 128 × 128 px. Linha dourada = chão do jogo.
              </p>
              {frameList}
            </div>
            <div className="editor-tools">
              <h2>Escala e encaixe</h2>
              <label>
                Modo de encaixe
                <select
                  value={
                    clip.fitMode ??
                    (frames.every((f) => f.crop.w === 128 && f.crop.h === 128)
                      ? "original"
                      : "shared")
                  }
                  onChange={(e) =>
                    updateClip((c) => ({
                      ...c,
                      fitMode: e.target.value as FitMode,
                    }))
                  }
                >
                  <option value="shared">Escala uniforme (recomendado)</option>
                  <option value="individual">Auto encaixe por frame</option>
                  <option value="original">Tamanho original 1:1</option>
                </select>
              </label>
              <p className="muted">
                A escala uniforme preserva a proporção de poses baixas, quedas e
                movimentos entre frames.
              </p>
              <Slider
                label="Altura alvo (px)"
                value={clip.targetHeight ?? profile.targetHeight}
                min={16}
                max={128}
                onChange={(v) => updateClip((c) => ({ ...c, targetHeight: v }))}
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={applyAll}
                  onChange={(e) => setApplyAll(e.target.checked)}
                />
                Aplicar ajustes a todos os frames
              </label>
              <Slider
                label="Escala do sprite (%)"
                value={frame.scalePercent ?? 100}
                min={10}
                max={200}
                onChange={(v) => editFrame((f) => ({ ...f, scalePercent: v }))}
              />
              <div className="fields">
                <Num
                  label="Encaixe X (px)"
                  min={-128}
                  max={128}
                  value={frame.offsetX ?? 0}
                  onChange={(v) => editFrame((f) => ({ ...f, offsetX: v }))}
                />
                <Num
                  label="Encaixe Y (px)"
                  min={-128}
                  max={128}
                  value={frame.offsetY ?? 0}
                  onChange={(v) => editFrame((f) => ({ ...f, offsetY: v }))}
                />
              </div>
              <button
                onClick={() =>
                  editFrame((f) => ({
                    ...f,
                    scalePercent: 100,
                    offsetX: 0,
                    offsetY: 0,
                    px: f.crop.w / 2,
                    py: f.crop.h,
                  }))
                }
              >
                Restaurar tamanho e encaixe
              </button>
              <details>
                <summary>Brilho, saturação e fundo</summary>
                <Edits
                  edit={frame.edit}
                  change={(edit: Edit) => editFrame((f) => ({ ...f, edit }))}
                />
              </details>
              <details>
                <summary>Pivô e hitboxes</summary>
                <div className="fields">
                  <Num
                    label="Pivô X (origem)"
                    max={frame.crop.w}
                    value={Math.round(frame.px)}
                    onChange={(v) =>
                      updateClip((c) => ({
                        ...c,
                        frames: c.frames.map((f, i) =>
                          i === selected ? { ...f, px: v } : f,
                        ),
                      }))
                    }
                  />
                  <Num
                    label="Pivô Y (origem)"
                    max={frame.crop.h}
                    value={Math.round(frame.py)}
                    onChange={(v) =>
                      updateClip((c) => ({
                        ...c,
                        frames: c.frames.map((f, i) =>
                          i === selected ? { ...f, py: v } : f,
                        ),
                      }))
                    }
                  />
                </div>
                {(["hit", "attack"] as const).map((k) => (
                  <div className="boxedit" key={k}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!!frame[k]}
                        onChange={(e) => adjustBox(k, e.target.checked)}
                      />
                      {k === "hit"
                        ? "Corpo (verde)"
                        : "Ataque ativo (vermelho)"}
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
                              updateClip((c) => ({
                                ...c,
                                frames: c.frames.map((f, i) =>
                                  i === selected
                                    ? { ...f, [k]: { ...f[k]!, [n]: v } }
                                    : f,
                                ),
                              }))
                            }
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </details>
            </div>
          </div>
        )}
        {step === 4 && (
          <div className="editor-grid">
            <div className="editor-preview">
              <div className="stage">
                <GamePreview
                  clip={clip}
                  frame={frame}
                  assets={p.assets}
                  inGame={inGame}
                  previous={
                    onion && !playing && selected > 0
                      ? frames[selected - 1]
                      : undefined
                  }
                />
              </div>
              <div className="toolbar">
                <button
                  className="primary"
                  onClick={() => {
                    if (!playing && selected === frames.length - 1) setIdx(0);
                    setPlaying(!playing);
                  }}
                >
                  {playing ? "Ⅱ Pausar" : "▶ Reproduzir"}
                </button>
                <button onClick={() => select(Math.max(0, selected - 1))}>
                  Anterior
                </button>
                <button
                  onClick={() =>
                    select(Math.min(frames.length - 1, selected + 1))
                  }
                >
                  Próximo
                </button>
              </div>
              {frameList}
            </div>
            <div className="editor-tools">
              <h2>Sincronismo</h2>
              {countGuide}
              <p className="muted">Alvo do jogo: 24 FPS. Ajuste manualmente se a ação precisar de outra duração.</p>
              <Slider
                label="FPS"
                value={clip.fps}
                min={1}
                max={60}
                onChange={(fps) => updateClip((c) => ({ ...c, fps }))}
              />
              <div className="game-spec compact">
                <strong>{Math.round(1000 / clip.fps)} ms</strong>
                <small>Por frame</small>
                <strong>{(frames.length / clip.fps).toFixed(2)} s</strong>
                <small>Duração total</small>
              </div>
              <button
                onClick={() =>
                  updateClip((c) => ({
                    ...c,
                    fps: timing.fps,
                    loop: timing.loop,
                  }))
                }
              >
                Aplicar padrão 24 FPS
              </button>
              <label className="check">
                <input
                  type="checkbox"
                  checked={clip.loop}
                  onChange={(e) =>
                    updateClip((c) => ({ ...c, loop: e.target.checked }))
                  }
                />
                Loop
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={onion}
                  onChange={(e) => setOnion(e.target.checked)}
                />
                Onion skin
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={inGame}
                  onChange={(e) => setInGame(e.target.checked)}
                />
                Visualizar escala no jogo (800 × 600)
              </label>
            </div>
          </div>
        )}
        {step === 5 && (
          <div className="editor-grid">
            <div className="editor-preview">
              <div className="stage">
                <GamePreview
                  clip={clip}
                  frame={frame}
                  assets={p.assets}
                  inGame
                />
              </div>
              {frameList}
            </div>
            <div className="editor-tools">
              <h2>Exportar animação</h2>
              {countGuide}
              <div className="game-spec">
                <strong>128 × 128 px</strong>
                <small>Frame</small>
                <strong>
                  {Math.min(frames.length, 64) * 128} ×{" "}
                  {Math.ceil(frames.length / 64) * 128} px
                </strong>
                <small>Spritesheet</small>
                <strong>
                  {frames.length} frames · {clip.fps} FPS
                </strong>
                <small>Sequência atual</small>
              </div>
              <button
                className="primary"
                disabled={busy || !frames.length}
                onClick={onExport}
              >
                Exportar sheet + JSON
              </button>
              <div className="toolbar">
                <button disabled={busy} onClick={() => onOutput("image/png")}>
                  Frame PNG
                </button>
                <button disabled={busy} onClick={() => onOutput("image/webp")}>
                  Frame WebP
                </button>
              </div>
              <p className="muted">
                PNG e sheet usam o mesmo tamanho e encaixe da prévia; o JSON
                inclui dimensões, FPS e offset do engine. Se a quantidade de
                frames for diferente da sheet original, ajuste o registro do
                jogo.
              </p>
            </div>
          </div>
        )}
      </div>
      <div className="workflow-actions">
        <button
          disabled={step === 0 || busy}
          onClick={() => switchStep(step - 1)}
        >
          Voltar
        </button>
        <span>
          {step + 1} / {steps.length}
        </span>
        {step < 5 ? (
          <button
            className="primary"
            disabled={busy || nextDisabled}
            onClick={() => switchStep(step + 1)}
          >
            Continuar: {steps[step + 1]}
          </button>
        ) : (
          <button onClick={() => switchStep(0)}>Outra animação</button>
        )}
      </div>
    </>
  );
}
