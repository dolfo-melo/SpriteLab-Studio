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
