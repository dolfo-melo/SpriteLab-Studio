import { useState } from "react";
import { Num } from "./main";
import { sheetRects, frameFrom, type Asset, type Frame } from "./model";
import { imported } from "./render";

const presets = [[4, 1], [2, 2], [3, 2], [4, 2], [8, 1], [4, 3], [4, 4], [6, 4]];
function initialGrid(a: Asset) {
  for (const px of [256, 128]) {
    const c = a.w / px, r = a.h / px;
    if (Number.isInteger(c) && Number.isInteger(r) && c * r >= 4 && c * r <= 64)
      return [c, r];
  }
  return a.w / a.h >= 3 ? [4, 1] : a.w / a.h >= 1.5 ? [4, 2] : [2, 2];
}
export function SheetImport({ assets, busy, ready, run, onAdd }: {
  assets: Asset[]; busy: boolean; ready: boolean;
  run: (fn: () => Promise<void>) => void;
  onAdd: (a: Asset, frames: Frame[]) => void;
}) {
  const [sheet, setSheet] = useState<Asset>();
  const [cols, setCols] = useState(4), [rows, setRows] = useState(2);
  const [mx, setMx] = useState(0), [my, setMy] = useState(0);
  const [gx, setGx] = useState(0), [gy, setGy] = useState(0);
  const [skipped, setSkipped] = useState<number[]>([]);
  const [key, setKey] = useState("#00ff00"), [tolerance, setTolerance] = useState(0);
  const choose = (a: Asset) => {
    setSheet(a);
    const [c,r] = initialGrid(a);
    setCols(c); setRows(r); setMx(0); setMy(0); setGx(0); setGy(0); setSkipped([]);
  };
  const setGrid = (c: number, r: number) => {
    setCols(c); setRows(r); setSkipped([]);
  };
  let rects: ReturnType<typeof sheetRects> = [], error = "";
  if (sheet) {
    try { rects = sheetRects(sheet, cols, rows, mx, my, gx, gy); }
    catch (e) { error = e instanceof Error ? e.message : String(e); }
  }
  const active = rects.filter((_,i) => !skipped.includes(i));
  return <div className="editor-tools sheet-import">
    <h2>Importar spritesheet</h2>
    <p className="muted">Gere grupos de 4 a 8 poses, preferencialmente com células de 256 × 256 px. A saída continua em 128 × 128 px.</p>
    <label className="upload">＋ Selecionar folha
      <input aria-label="Selecionar folha" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy || !ready}
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) run(async () => choose(await imported(file)));
          e.target.value = "";
        }} />
    </label>
    {assets.length > 0 && <label>Folha da biblioteca
      <select aria-label="Folha da biblioteca" value={sheet && assets.some(a => a.id === sheet.id) ? sheet.id : ""}
        onChange={e => { const a = assets.find(a => a.id === e.target.value); if (a) choose(a); }}>
        <option value="">Selecionar imagem</option>
        {assets.map(a => <option key={a.id} value={a.id}>{a.name} ({a.w} × {a.h})</option>)}
      </select>
    </label>}
    {sheet && <>
      <div className="sheet-title"><strong>{sheet.name}</strong><small>{sheet.w} × {sheet.h} px</small></div>
      <div className="sheet-presets" aria-label="Grades prontas">
        {presets.map(([c,r]) => <button key={c + "x" + r} type="button" className={cols === c && rows === r ? "selected" : ""} onClick={() => setGrid(c,r)}>{c} × {r}</button>)}
      </div>
      <div className="fields">
        <Num label="Colunas" value={cols} min={1} max={64} onChange={c => setGrid(c,rows)} />
        <Num label="Linhas" value={rows} min={1} max={64} onChange={r => setGrid(cols,r)} />
      </div>
      <details>
        <summary>Margens e espaçamento da grade (px)</summary>
        <div className="fields">
          <Num label="Margem X" value={mx} min={0} max={sheet.w} onChange={setMx}/>
          <Num label="Margem Y" value={my} min={0} max={sheet.h} onChange={setMy}/>
          <Num label="Espaço X" value={gx} min={0} max={sheet.w} onChange={setGx}/>
          <Num label="Espaço Y" value={gy} min={0} max={sheet.h} onChange={setGy}/>
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
      <div className="sheet-grid-preview">
        <img src={sheet.data} alt="Folha original com grade de recorte" />
        {rects.map((r,i) => <button type="button" key={i} aria-label={"Célula " + (i+1)} aria-pressed={!skipped.includes(i)}
          className={"sheet-cell" + (skipped.includes(i) ? " excluded" : "")}
          style={{ left: (r.x/sheet.w*100)+"%", top: (r.y/sheet.h*100)+"%", width: (r.w/sheet.w*100)+"%", height: (r.h/sheet.h*100)+"%" }}
          onClick={() => setSkipped(s => s.includes(i) ? s.filter(x => x !== i) : [...s,i])}><span>{i+1}</span></button>)}
      </div>
      <p>{active.length} de {rects.length} células selecionadas{rects[0] ? " · primeira célula " + rects[0].w + " × " + rects[0].h + " px" : ""}. Toque na grade para incluir ou excluir poses.</p>
      <div className="toolbar">
        <button onClick={() => setSkipped([])}>Selecionar todas</button>
        <button onClick={() => setSkipped(rects.map((_,i) => i))}>Limpar seleção</button>
      </div>
      <details>
        <summary>Remover fundo uniforme de todas as poses</summary>
        <label>Cor do fundo <input type="color" value={key} onChange={e => setKey(e.target.value)} /></label>
        <Num label="Tolerância (0 desativa)" min={0} max={255} value={tolerance} onChange={setTolerance}/>
        <p className="muted">A remoção será aplicada aos recortes; refine na etapa Ajustar. Transparência original é preservada.</p>
      </details>
      <button className="primary" disabled={!active.length || busy} onClick={() => {
        onAdd(sheet, active.map(r => { const f = frameFrom(sheet,r); return {...f, edit: {...f.edit, key, tolerance}}; }));
        setSheet(undefined); setSkipped([]);
      }}>Adicionar {active.length} frames da folha</button>
      <button onClick={() => setSheet(undefined)}>Cancelar folha</button>
    </>}
  </div>;
}
