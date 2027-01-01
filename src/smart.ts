import type { Rect } from "./model";

export const tutorialStates = ["IDLE", "WALK", "WALKING", "DODGING", "ATTACKING_JAB", "ATTACKING_STRAIGHT", "DEAD"];
export const tutorialLabels = ["Idle", "Walk", "Running", "Dodge", "Jab", "Straight", "Death"];
export const sheetTemplates = [
  { name: "Protagonista · folha A", counts: [7,8,8,8,8,8,9], boundaries: [0,149,297,440,578,708,848,1024], left: [.025,.01,.01,.01,.01,.01,.015], right: [.99,.99,.99,.99,.99,.99,1] },
  { name: "Protagonista · folha B", counts: [8,8,8,6,6,8,8], boundaries: [0,165,320,470,600,735,873,1024], left: [.07,.07,.07,.07,.07,.07,.07], right: [.91,.91,.91,.75,.75,.91,.93] },
  { name: "Capanga · folha verde", counts: [7,7,7,6,6,7,8], boundaries: [0,162,322,480,610,743,880,1024], left: [.045,.035,.035,.03,.03,.03,.025], right: [.93,.93,.93,.78,.78,.93,.98] },
];
export function estimateRowCuts(data: Uint8ClampedArray, w: number, h: number, band: Rect, count: number): Rect[] {
  const x0 = Math.max(0, Math.round(band.x)), y0 = Math.max(0, Math.round(band.y));
  const x1 = Math.min(w, Math.round(band.x + band.w)), y1 = Math.min(h, Math.round(band.y + band.h));
  count = Math.max(1, Math.min(32, Math.floor(count), x1-x0));
  const span = x1-x0, unit = span/count, energy = new Float32Array(span);
  // Gradient projection: the smooth background has little high-frequency detail.
  for (let y=y0+2; y<y1-2; y+=2) for (let x=x0+2; x<x1-2; x+=1) {
    const i=(y*w+x)*4, j=i-8, k=i+8, l=i-8*w, m=i+8*w;
    let d=0;
    for(let c=0;c<3;c++) d+=Math.abs(data[j+c]-data[k+c])+Math.abs(data[l+c]-data[m+c]);
    if(d>36) energy[x-x0]+= Math.min(d,400);
  }
  const prefix=new Float32Array(span+1);
  for(let i=0;i<span;i++) prefix[i+1]=prefix[i]+energy[i];
  const cuts=[x0], radius=Math.max(1,Math.round(unit*.035));
  for(let n=1;n<count;n++){
    const target=x0+n*unit, lo=Math.max(cuts[n-1]+Math.max(1,Math.floor(unit*.4)), Math.round(target-unit*.32));
    const hi=Math.min(x1-(count-n),Math.round(target+unit*.32));
    let best=Math.max(cuts[n-1]+1,Math.min(x1-(count-n),Math.round(target))), score=Infinity;
    for(let x=lo;x<=hi;x++){
      const a=Math.max(0,x-x0-radius), b=Math.min(span,x-x0+radius+1);
      const e=(prefix[b]-prefix[a])/(b-a);
      const s=e+Math.abs(x-target)*.08;
      if(s<score){score=s;best=x;}
    }
    cuts.push(best);
  }
  cuts.push(x1);
  return cuts.slice(0,-1).map((x,i)=>({x,y:y0,w:cuts[i+1]-x,h:y1-y0}));
}

// Estimate each scanline's background from its left/right border, then only
// erase matching pixels connected to the crop perimeter. Keep internal colors.
export function removeEdgeBackground(data: Uint8ClampedArray, w: number, h: number, threshold: number) {
  if (threshold <= 0 || w < 3 || h < 3) return;
  const size=w*h, mask=new Uint8Array(size), queue=new Uint32Array(size);
  const sample=Math.max(1,Math.min(3,Math.floor(w/8)));
  for(let y=0;y<h;y++){
    const left=[0,0,0], right=[0,0,0];
    for(let k=0;k<sample;k++) for(let c=0;c<3;c++){
      left[c]+=data[(y*w+k)*4+c]/sample;
      right[c]+=data[(y*w+w-1-k)*4+c]/sample;
    }
    for(let x=0;x<w;x++){
      const p=y*w+x,i=p*4,t=x/(w-1);
      let d=0;
      for(let c=0;c<3;c++){const delta=data[i+c]-(left[c]*(1-t)+right[c]*t);d+=delta*delta;}
      if(data[i+3]<=8 || d<=threshold*threshold) mask[p]=1;
    }
  }
  let head=0,tail=0;
  const push=(p:number)=>{if(mask[p]===1){mask[p]=2;queue[tail++]=p;}};
  for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}
  for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
  while(head<tail){
    const p=queue[head++],x=p%w;
    if(x>0)push(p-1); if(x<w-1)push(p+1);
    if(p>=w)push(p-w); if(p<size-w)push(p+w);
  }
  for(let p=0;p<size;p++) if(mask[p]===2)data[p*4+3]=0;
}
