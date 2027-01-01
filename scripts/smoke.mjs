import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import JSZip from "jszip";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--single-process",
    "--no-zygote",
  ],
});
const page = await b.newPage({
  viewport: { width: 390, height: 844 },
  acceptDownloads: true,
  isMobile: true,
  hasTouch: true,
});
page.setDefaultTimeout(5000);
let errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
console.log("goto");
await page.goto("http://127.0.0.1:4173");
await page.waitForTimeout(800);
await page.getByRole("heading", { name: "Biblioteca de assets" }).waitFor();
const data = await page.evaluate(() => {
  let c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  let g = c.getContext("2d");
  g.fillStyle = "white";
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = "#334455";
  g.fillRect(15, 8, 32, 50);
  g.fillRect(78, 10, 30, 48);
  return c.toDataURL().split(",")[1];
});
await page
  .locator("input[type=file]")
  .first()
  .setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
await page
  .locator(".assetlist button")
  .filter({ hasText: "test.png" })
  .waitFor();
const nav = page.getByRole("navigation", { name: "Módulos" });
await nav.getByRole("button", { name: "Animação", exact: true }).click();

const stateSelect = page.locator("select").filter({ has: page.locator('option[value="ATTACKING_JAB"]') });
await stateSelect.selectOption("ATTACKING_JAB");
await page.getByText("0 / 8 frames sugeridos", { exact: true }).waitFor();
await stateSelect.selectOption("IDLE");
await page.getByText("0 / 24 frames sugeridos", { exact: true }).waitFor();
await page.getByRole("button", { name: "Continuar: Importar" }).click();
await page.getByRole("button", { name: "Folha combinada", exact: true }).click();
const combined = await page.evaluate(()=>{
  const c=document.createElement("canvas"); c.width=768;c.height=512;
  const g=c.getContext("2d"); const gradient=g.createLinearGradient(0,0,768,0);
  gradient.addColorStop(0,"#443322");gradient.addColorStop(1,"#887766");
  g.fillStyle=gradient;g.fillRect(0,0,768,512);
  g.fillStyle="#c0c6dd";
  for(let y=0;y<7;y++)for(let x=0;x<8;x++)g.fillRect(45+x*83, y*72+12, 26,48);
  return c.toDataURL().split(",")[1];
});
await page.getByLabel("Abrir folha combinada", { exact:true }).setInputFiles({name:"combined.png",mimeType:"image/png",buffer:Buffer.from(combined,"base64")});
await page.getByRole("button", {name:"Idle · 7",exact:true}).waitFor();
await page.getByRole("button", {name:"Jab · 8",exact:true}).click();
await page.getByRole("button", {name:"Linha 5, pose 2",exact:true}).click();
await page.getByRole("button", {name:"Excluir pose",exact:true}).click();
await page.getByRole("button", {name:"Jab · 7",exact:true}).waitFor();
await page.getByRole("button", {name:"Adicionar linhas restantes às animações",exact:true}).click();
await page.getByText("7 frames na animação",{exact:true}).waitFor();
await page.getByTitle("Desfazer").click();
await page.getByText("0 frames na animação",{exact:true}).waitFor();
await page.getByRole("button", { name: "Spritesheet", exact: true }).click();
await page.getByRole("button", { name: "Spritesheet", exact: true }).waitFor();
await page.getByLabel("Selecionar folha", { exact: true }).setInputFiles({
  name: "folha.png", mimeType: "image/png", buffer: Buffer.from(data, "base64"),
});
await page.getByRole("button", { name: "4 × 1", exact: true }).click();
await page.getByRole("button", { name: "Célula 3", exact: true }).click();
await page.getByRole("button", { name: "Célula 4", exact: true }).click();
await page.getByRole("button", { name: "Adicionar 2 frames da folha", exact: true }).click();
await page.getByText("2 frames na animação", { exact: true }).waitFor();
await page.getByTitle("Desfazer").click();
await page.getByText("0 frames na animação", { exact: true }).waitFor();
await page.getByRole("button", { name: "Frames individuais", exact: true }).click();

await page.locator("input[type=file]").setInputFiles([
  {
    name: "frame10.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  },
  {
    name: "frame2.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  },
]);
await page.getByText("2 frames na animação", { exact: true }).waitFor();
await page.getByText("2 / 24 frames sugeridos", { exact: true }).waitFor();
assert.match(
  await page.locator(".workflow-frames button").first().innerText(),
  /frame2/,
);
await page.getByRole("button", { name: "Continuar: Organizar" }).click();
assert.equal(await page.locator(".workflow-frames button").count(), 2);
await page.getByRole("button", { name: "Duplicar" }).click();
assert.equal(await page.locator(".workflow-frames button").count(), 3);
await page.getByTitle("Desfazer").click();
assert.equal(await page.locator(".workflow-frames button").count(), 2);
await page.getByTitle("Refazer").click();
assert.equal(await page.locator(".workflow-frames button").count(), 3);
await page.getByRole("button", { name: "Continuar: Ajustar" }).click();
await page.getByText("Pivô e hitboxes", { exact: true }).click();
await page.getByText("Ataque ativo (vermelho)").click();
await page.getByRole("button", { name: "Continuar: Sincronizar" }).click();
await page.getByText("Visualizar escala no jogo (800 × 600)").click();
await page.getByRole("button", { name: "Continuar: Exportar" }).click();
let frameDownload = page.waitForEvent("download");
await page.getByRole("button", { name: "Frame PNG", exact: true }).click();
const frameBytes = await fs.readFile(await (await frameDownload).path());
assert.equal(frameBytes.readUInt32BE(16), 128);
assert.equal(frameBytes.readUInt32BE(20), 128);
let sheetDownload = page.waitForEvent("download");
await page.getByRole("button", { name: "Exportar sheet + JSON" }).click();
const sheetZip = await JSZip.loadAsync(
  await fs.readFile(await (await sheetDownload).path()),
);
const sheet = await sheetZip
  .file(Object.keys(sheetZip.files).find((x) => x.endsWith(".png")))
  .async("nodebuffer");
assert.equal(sheet.readUInt32BE(16), 384);
assert.equal(sheet.readUInt32BE(20), 128);
assert.equal(await page.locator(".assetlist").count(), 0);
await page
  .getByRole("button", { name: "Background", exact: true })
  .first()
  .click();
await page
  .getByRole("button", { name: "Camada da imagem selecionada" })
  .click();
assert.equal(await page.locator(".layer").count(), 1);
await page.getByRole("button", { name: "Composição" }).click();
await page.getByLabel("Ferramenta de toque").selectOption("spawn");
await page.locator(".surface").click();
await page.getByLabel("Ferramenta de toque").selectOption("collision");
await page.locator(".surface").click();
await page
  .getByRole("navigation", { name: "Módulos" })
  .getByRole("button", { name: "IA", exact: true })
  .click();
await page.getByRole("button", { name: "Salvar na biblioteca" }).click();
assert.equal(await page.locator(".savedPrompt").count(), 1);
await page
  .getByRole("navigation", { name: "Módulos" })
  .getByRole("button", { name: "Exportação", exact: true })
  .click();
await page
  .getByRole("button", { name: "Exportar pacote do jogo" })
  .scrollIntoViewIfNeeded();
let d = page.waitForEvent("download");
await page.getByRole("button", { name: "Exportar pacote do jogo" }).click();
let dl = await d;
let z = await JSZip.loadAsync(await fs.readFile(await dl.path()));
assert(z.file("public/sprite/player/playerOneIdle.png"));
assert(z.file("public/background/phaseOneBackground.png"));
assert(Object.keys(z.files).some((x) => /^scene\/layers\/.*\.png$/.test(x)));
let m = JSON.parse(await z.file("spritelab-manifest.json").async("string"));
assert.equal(m.animations[0].config.frameCount, 3);
assert.equal(m.animations[0].animation.fps, 24);
assert.equal(m.animations[0].animation.speed, 2.5);
assert.equal(m.animations[0].cellWidth, 128);
assert.equal(m.animations[0].cellHeight, 128);
assert.equal(m.animations[0].config.columns, 3);
assert.equal(m.animations[0].config.offsetY, 3);
assert.equal(m.scene.spawns.length, 1);
assert.equal(m.scene.collisions.length, 1);
await page.waitForTimeout(550);
await page.reload();
await page
  .locator(".assetlist button")
  .filter({ hasText: "test.png" })
  .waitFor();
for (const size of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  await page.setViewportSize(size);
  for (const tab of [
    "Biblioteca",
    "Ajuste de sprite",
    "Animação",
    "Background",
    "Composição",
    "IA",
    "Exportação",
  ]) {
    await page
      .getByRole("navigation", { name: "Módulos" })
      .getByRole("button", { name: tab, exact: true })
      .click();
    assert.equal(await page.locator("main>.workspace").count(), 1);
    if (tab !== "Biblioteca")
      assert.equal(await page.locator(".assetlist").count(), 0);
    if (tab !== "Exportação")
      assert.equal(
        await page
          .getByRole("button", { name: "Exportar pacote do jogo" })
          .count(),
        0,
      );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
      tab + " overflow " + size.width,
    );
  }
}
assert.deepEqual(errors, []);
console.log(
  "PASS: import, grid, undo/redo, hitbox, layers, spawn, collision, prompt, ZIP content, IndexedDB reload and 2 mobile layouts",
);
await b.close();
