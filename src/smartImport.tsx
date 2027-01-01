import { useState, useEffect, useRef } from "react";
import { Num, Slider } from "./main";
import { canvas, image, imported, renderFrame } from "./render";
import { frameFrom, normalizeRect, type Asset, type Frame, type Rect } from "./model";
import { tutorialStates, tutorialLabels, sheetTemplates, estimateRowCuts } from "./smart";

type Row = { state: string; band: Rect; count: number; rects: Rect[]; skipped: number[] };
type Props = {assets: Asset[]; busy: boolean; ready: boolean; run: (fn:()=>Promise<void>)=>void; onAdd:(a:Asset, groups:{state:string; frames:Frame[]}[])=>void};
export function SmartImport({assets,busy,ready,run,onAdd}:Props){
  const [sheet,setSheet]=useState<Asset>(), [rows,setRows]=useState<Row[]>([]), [row,setRow]=useState(0), [selected,setSelected]=useState(0), [template,setTemplate]=useState(0), [threshold,setThreshold]=useState(45), [added,setAdded]=useState<number[]>([]);
  const pixels=useRef<{data:Uint8ClampedArray;w:number;h:number;sx:number;sy:number} | undefined>(undefined);
  const preview=useRef<HTMLCanvasElement>(null);
  const detect=(band:Rect,count:number)=>{
    const p=pixels.current;if(!p)return [];
    const scaled={x:band.x*p.sx,y:band.y*p.sy,w:band.w*p.sx,h:band.h*p.sy};
    return estimateRowCuts(p.data,p.w,p.h,scaled,count).map(r=>normalizeRect({x:Math.round(r.x/p.sx),y:Math.round(r.y/p.sy),w:Math.round(r.w/p.sx),h:Math.round(r.h/p.sy)},sheet?.w ?? Math.round(p.w/p.sx),sheet?.h ?? Math.round(p.h/p.sy)));
  };
  const configure=(a:Asset,t:number)=>{
    const v=sheetTemplates[t];
    const newRows=v.counts.map((count,i)=>{
      const y=Math.round(v.boundaries[i]*a.h/1024), end=Math.round(v.boundaries[i+1]*a.h/1024);
      // Templates reflect the seven tutorial rows, not a guarantee of detection.
      const x=Math.round(a.w*v.left[i]);
      const band={x,y,w:Math.max(1,Math.round(a.w*v.right[i])-x),h:Math.max(1,end-y)};
      const p=pixels.current!;
      const rects=estimateRowCuts(p.data,p.w,p.h,{x:band.x*p.sx,y:band.y*p.sy,w:band.w*p.sx,h:band.h*p.sy},count).map(r=>normalizeRect({x:Math.round(r.x/p.sx),y:Math.round(r.y/p.sy),w:Math.round(r.w/p.sx),h:Math.round(r.h/p.sy)},a.w,a.h));
      return {state:tutorialStates[i],band,count,rects,skipped:[]};
    });
    setRows(newRows);setRow(0);setSelected(0);setAdded([]);
  };
  const choose=async(a:Asset)=>{
    const img=await image(a), z=Math.min(1,1536/Math.max(a.w,a.h));
    const w=Math.max(1,Math.round(a.w*z)),h=Math.max(1,Math.round(a.h*z)),c=canvas(w,h),g=c.getContext("2d",{willReadFrequently:true})!;
    g.drawImage(img,0,0,w,h);
    pixels.current={data:g.getImageData(0,0,w,h).data,w,h,sx:w/a.w,sy:h/a.h};
    setSheet(a);configure(a,template);
  };
  const current=rows[row], rect=current?.rects[selected];
  const modify=(fn:(r:Row)=>Row)=>setRows(v=>v.map((r,i)=>i===row?fn(r):r));
  useEffect(()=>{
    if(!sheet||!rect||!preview.current)return;
    let alive=true;
    const f=frameFrom(sheet,rect);f.edit.edgeBackground=threshold;
    renderFrame(f,[sheet]).then(c=>{
      if(!alive||!preview.current)return;
      const g=preview.current.getContext("2d")!;g.clearRect(0,0,192,192);
      const z=Math.min(184/c.width,184/c.height);g.drawImage(c,(192-c.width*z)/2,(192-c.height*z)/2,c.width*z,c.height*z);
    }).catch(()=>{if(alive)preview.current?.getContext("2d")?.clearRect(0,0,192,192);});
    return ()=>{alive=false;};
  },[sheet,rect,threshold]);
  const groups=(list:Row[])=>list.map(r=>({state:r.state,frames:r.rects.filter((_,i)=>!r.skipped.includes(i)).map(rect=>{
    const f=frameFrom(sheet!,rect);f.edit.edgeBackground=threshold;return f;
  })})).filter(g=>g.frames.length);
  return <div className="editor-tools smart-import">
    <h2>Smart Sprite Cutter · folha combinada</h2>
    <p>Separe as sete linhas do tutorial. Os cortes são sugeridos pelo contraste das poses; confira cada linha antes de importar.</p>
    <label className="upload">＋ Abrir folha combinada<input aria-label="Abrir folha combinada" type="file" accept="image/png,image/jpeg,image/webp" disabled={!ready||busy} onChange={e=>{const f=e.target.files?.[0];if(f)run(async()=>choose(await imported(f)));e.target.value="";}}/></label>
    {assets.length>0&&<label>Folha da biblioteca<select aria-label="Folha combinada da biblioteca" value={sheet&&assets.some(a=>a.id===sheet.id)?sheet.id:""} onChange={e=>{const a=assets.find(a=>a.id===e.target.value);if(a)run(()=>choose(a));}}><option value="">Selecionar</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
    <label>Modelo da folha<select aria-label="Modelo da folha" value={template} onChange={e=>{const t=+e.target.value;setTemplate(t);if(sheet)configure(sheet,t);}}>{sheetTemplates.map((t,i)=><option key={i} value={i}>{t.name} ({t.counts.join(" / ")})</option>)}</select></label>
    {sheet&&current&&<>
      <div className="smart-row-nav" aria-label="Linhas da animação">{rows.map((r,i)=><button key={i} className={row===i?"selected":""} onClick={()=>{setRow(i);setSelected(0);}}>{tutorialLabels[tutorialStates.indexOf(r.state)]} · {r.rects.length-r.skipped.length}{added.includes(i) ? " ✓" : ""}</button>)}</div>
      <div className="sheet-grid-preview smart-sheet">
        <img src={sheet.data} alt="Folha combinada original"/>
        {rows.flatMap((r,ri)=>r.rects.map((b,i)=><button key={ri+"-"+i} aria-label={"Linha "+(ri+1)+", pose "+(i+1)} aria-pressed={ri===row&&i===selected}
          className={"sheet-cell"+(r.skipped.includes(i)?" excluded":"")+(ri!==row?" inactive":"")+(ri===row&&i===selected?" focused-cell":"")}
          style={{left:b.x/sheet.w*100+"%",top:b.y/sheet.h*100+"%",width:b.w/sheet.w*100+"%",height:b.h/sheet.h*100+"%"}}
          onClick={()=>{setRow(ri);setSelected(i);}}><span>{i+1}</span></button>))}
      </div>
      <div className="fields">
        <Num label="Poses nesta linha" min={1} max={32} value={current.count} onChange={count=>{modify(r=>({...r,count}));}}/>
        <Num label="Início X da linha" min={0} max={sheet.w-1} value={current.band.x} onChange={x=>modify(r=>({...r,band:normalizeRect({...r.band,x},sheet.w,sheet.h)}))}/>
        <Num label="Início Y da linha" min={0} max={sheet.h-1} value={current.band.y} onChange={y=>modify(r=>({...r,band:normalizeRect({...r.band,y},sheet.w,sheet.h)}))}/>
        <Num label="Largura da linha" min={1} max={sheet.w-current.band.x} value={current.band.w} onChange={w=>modify(r=>({...r,band:normalizeRect({...r.band,w},sheet.w,sheet.h)}))}/>
        <Num label="Altura da linha" min={1} max={sheet.h-current.band.y} value={current.band.h} onChange={h=>modify(r=>({...r,band:normalizeRect({...r.band,h},sheet.w,sheet.h)}))}/>
      </div>
      <button onClick={()=>{modify(r=>({...r,rects:detect(r.band,r.count),skipped:[]}));setSelected(0);}}>Recalcular cortes da linha</button>
      {rect&&<div className="smart-pose">
        <div className="checker smart-preview"><canvas ref={preview} width={192} height={192} aria-label="Prévia de remoção de fundo"/></div>
        <div className="editor-tools">
          <strong>Pose {selected+1} de {current.rects.length} · {tutorialLabels[row]}</strong>
          <div className="fields">{(["x","y","w","h"] as const).map(k=><Num key={k} label={"Recorte "+k.toUpperCase()} value={rect[k]} min={k==="x"||k==="y"?0:1} max={k==="x"||k==="w"?sheet.w:sheet.h} onChange={v=>modify(r=>({...r,rects:r.rects.map((b,i)=>i===selected?normalizeRect({...b,[k]:v},sheet.w,sheet.h):b)}))}/>)}</div>
          <button onClick={()=>modify(r=>({...r,skipped:r.skipped.includes(selected)?r.skipped.filter(i=>i!==selected):[...r.skipped,selected]}))}>{current.skipped.includes(selected)?"Incluir pose":"Excluir pose"}</button>
          <Slider label="Remover fundo degradê (0 = desligado)" value={threshold} min={0} max={120} onChange={setThreshold}/>
          <small>Revise mãos, roupas e pés na prévia. O fundo é estimado pelas bordas, não por IA.</small>
        </div>
      </div>}
      <button disabled={busy||added.includes(row)||current.rects.length===current.skipped.length} onClick={()=>{onAdd(sheet,groups([current]));setAdded(v=>[...v,row]);}}>Adicionar linha {tutorialLabels[row]} à biblioteca de animações</button>
      <button className="primary" disabled={busy||!rows.some((r,i)=>!added.includes(i)&&r.rects.length>r.skipped.length)} onClick={()=>{onAdd(sheet,groups(rows.filter((_,i)=>!added.includes(i))));setAdded(v=>[...new Set([...v,...rows.flatMap((r,i)=>r.rects.length>r.skipped.length?[i]:[])])]);}}>Adicionar linhas restantes às animações</button>
      <p className="muted">Adiciona aos clips do personagem selecionado (não substitui frames existentes). Linhas adicionadas nesta sessão ficam marcadas para evitar duplicatas. Originais preservados.</p>
    </>}
  </div>;
}
