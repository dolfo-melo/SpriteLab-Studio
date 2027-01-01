import test from "node:test";
import assert from "node:assert/strict";
import {
  grid,
  atlasLayout,
  keyPixels,
  normalizeRect,
  move,
  frameFrom,
} from "../src/model.ts";
const asset = { id: "a", name: "sheet.png", data: "", w: 101, h: 51 };
test("grid covers source without missing edge pixels", () => {
  let f = grid(asset, 3, 2);
  assert.equal(f.length, 6);
  assert.equal(f[2].crop.x + f[2].crop.w, 101);
  assert.equal(f[5].crop.y + f[5].crop.h, 51);
});
test("crop remains inside source", () =>
  assert.deepEqual(normalizeRect({ x: 99, y: -4, w: 200, h: 90 }, 101, 51), {
    x: 99,
    y: 0,
    w: 2,
    h: 51,
  }));
test("atlas anchors each pivot at common bottom offset", () => {
  const f = grid(asset, 3, 2);
  f[0].py = 10;
  const l = atlasLayout(f, 3);
  assert.equal(l.positions[0].y + f[0].py, l.h - l.offsetY);
  assert.equal(l.positions[4].y + f[4].py, 2 * l.h - l.offsetY);
});
test("key color does not remove dissimilar pixels", () => {
  const d = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
  keyPixels(d, "#ffffff", 10);
  assert.equal(d[3], 0);
  assert.equal(d[7], 255);
});
test("move does not mutate", () => {
  const a = [1, 2, 3];
  assert.deepEqual(move(a, 1, 1), [1, 3, 2]);
  assert.deepEqual(a, [1, 2, 3]);
});
test("atlas rejects empty", () => assert.throws(() => atlasLayout([], 2)));

import {
  gameProfile,
  fixedAtlas,
  normalizedGeometry,
} from "../src/spriteProfile.ts";
import { newClip } from "../src/model.ts";
test("game profiles use 128px cells and original engine scales", () => {
  assert.equal(gameProfile("Protagonista").scale, 1.2);
  assert.equal(gameProfile("bossOne").scale, 1.5);
  assert.equal(gameProfile("bossTwo").scale, 2);
  const clip = {
    ...newClip(),
    frames: grid({ id: "s", name: "sheet", data: "", w: 2560, h: 128 }, 20, 1),
  };
  const a = fixedAtlas(clip);
  assert.equal(a.w, 128);
  assert.equal(a.h, 128);
  assert.equal(a.cols, 20);
  assert.equal(a.rows, 1);
  assert.equal(a.offsetY, 3);
});
test("original 128px cells retain exact scale and position", () => {
  const clip = {
    ...newClip(),
    frames: grid({ id: "s", name: "sheet", data: "", w: 2560, h: 128 }, 20, 1),
  };
  const gs = normalizedGeometry(
    clip,
    clip.frames.map(() => ({ x: 41, y: 2, w: 46, h: 126 })),
  );
  assert.equal(gs[0].scale, 1);
  assert.equal(gs[0].x, 0);
  assert.equal(gs[0].y, 0);
});
test("shared fit preserves pose size and anchors visible feet", () => {
  const a = { id: "a", name: "a", data: "", w: 512, h: 512 };
  const clip = {
    ...newClip(),
    frames: [
      frameFrom(a, { x: 0, y: 0, w: 512, h: 512 }),
      frameFrom(a, { x: 0, y: 0, w: 512, h: 512 }),
    ],
    fitMode: "shared" as const,
  };
  const bounds = [
    { x: 100, y: 20, w: 200, h: 400 },
    { x: 100, y: 200, w: 240, h: 200 },
  ];
  const gs = normalizedGeometry(clip, bounds);
  assert.equal(gs[0].scale, gs[1].scale);
  assert.equal(gs[0].y + (bounds[0].y + bounds[0].h) * gs[0].scale, 128);
  assert.equal(gs[1].y + (bounds[1].y + bounds[1].h) * gs[1].scale, 128);
  assert.equal(gs[1].scale * bounds[1].h, 63);
});

import { gameTiming } from "../src/spriteProfile.ts";
test("24 FPS presets suggest action-specific counts and avoid forced loops", () => {
  assert.equal(newClip().fps, 24);
  const idle = gameTiming({ character: "Protagonista", name: "IDLE" });
  const jab = gameTiming({ character: "Protagonista", name: "ATTACKING_JAB" });
  const boss = gameTiming({ character: "bossTwo", name: "WINDING_UP" });
  assert.equal(idle.fps, 24);
  assert.equal(idle.suggestedFrames, 24);
  assert.equal(idle.duration, 1);
  assert.equal(idle.loop, true);
  assert.equal(jab.suggestedFrames, 8);
  assert.equal(jab.loop, false);
  assert.equal(boss.suggestedFrames, 32);
  assert.equal(boss.loop, false);
});

import { sheetRects } from "../src/model.ts";
test("spritesheet crops 256px poses in row-major order and respects margins and gaps", () => {
  const rects = sheetRects({ w: 1044, h: 524 }, 4, 2, 4, 4, 4, 4);
  assert.equal(rects.length, 8);
  assert.deepEqual(rects[0], {x: 4, y: 4, w: 256, h: 256});
  assert.deepEqual(rects[7], {x: 784, y: 264, w: 256, h: 256});
  assert.throws(() => sheetRects({w: 10, h: 10}, 4, 2, 5, 5));
});
test("spritesheet grid covers non-divisible image without crossing cell boundaries", () => {
  const r = sheetRects({w: 1001, h: 501}, 4, 2);
  assert.equal(r[7].x + r[7].w, 1001);
  assert.equal(r[7].y + r[7].h, 501);
  assert.equal(r[0].x + r[0].w, r[1].x);
});

import { estimateRowCuts, removeEdgeBackground, sheetTemplates } from "../src/smart.ts";
test("smart cutter preserves independent row counts and covers row in reading order",()=>{
  const w=160,h=40,data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;data[i]=data[i+1]=data[i+2]=70+x/8;data[i+3]=255;
    if(y>5&&y<35&&((x>12&&x<40)||(x>65&&x<98)||(x>121&&x<148)))data[i]=230;
  }
  const r=estimateRowCuts(data,w,h,{x:0,y:0,w,h},3);
  assert.equal(r.length,3);assert.equal(r[0].x,0);assert.equal(r[2].x+r[2].w,w);
  assert.equal(r[0].x+r[0].w,r[1].x);
  assert.deepEqual(sheetTemplates[1].counts,[8,8,8,6,6,8,8]);
});
test("adaptive background removes a gradient while retaining foreground and enclosed colors",()=>{
  const w=30,h=20,data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;data[i]=70+x*2;data[i+1]=50+x;data[i+2]=35+x;data[i+3]=255;
    if(x>=9&&x<=20&&y>=4&&y<=15&&!(x>=13&&x<=16&&y>=8&&y<=11)){data[i]=210;data[i+1]=180;data[i+2]=160;}
  }
  removeEdgeBackground(data,w,h,35);
  assert.equal(data[3],0);assert.equal(data[(10*w+5)*4+3],0);assert.equal(data[(10*w+10)*4+3],255);assert.equal(data[(10*w+14)*4+3],255);
});
