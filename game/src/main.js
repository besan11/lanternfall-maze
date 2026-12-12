// LANTERNFALL entry point: canvas, frame loop, and the wiring between
// input intentions and world actions. Everything else lives in its
// own file — config, rng, maze, world, render, hud, audio, shots.

import { VIEW_W, VIEW_H, PANEL_X, TILE } from "./config.js";
import { seedFromQuery } from "./rng.js";
import { World } from "./world.js";
import { createInput } from "./input.js";
import { drawMaze, cameraFor } from "./render.js";
import { drawPanel, drawTitle, drawEnd, drawPaused, buttonRects } from "./hud.js";
import { stageShot } from "./shots.js";
import { wakeAudio, toggleMute, sfx } from "./audio.js";

const canvas = document.getElementById("game");
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext("2d");

const params = new URLSearchParams(location.search);
const world = new World(seedFromQuery());
const input = createInput(canvas, PANEL_X);
const staged = stageShot(world, params.get("shot"));
if (staged) world.messageUntil = performance.now() / 1000 + 30;

function handleClick(click) {
  wakeAudio();
  if (world.state === "title") { world.startRun(); sfx.click(); return; }
  if (world.state === "won") { world.nextLevel(); sfx.click(); return; }
  if (world.state === "lost") { world.startRun(); sfx.click(); return; }
  if (world.state !== "play") return;
  if (click.x >= PANEL_X) {
    for (const b of buttonRects()) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
        if (b.id === "flare") world.throwFlare();
        if (b.id === "chalk") world.dropChalk();
        if (b.id === "recall") world.recallToChalk();
        sfx.click();
        return;
      }
    }
    return;
  }
  const cam = cameraFor(world);
  const tx = Math.floor((click.x + cam.x) / TILE);
  const ty = Math.floor((click.y + cam.y) / TILE);
  world.setRouteTo(tx, ty);
  sfx.click();
}

function handleKeys() {
  if (input.takePress("m")) { wakeAudio(); toggleMute(); }
  if (input.takePress("p")) {
    if (world.state === "play") world.state = "paused";
    else if (world.state === "paused") world.state = "play";
  }
  if (input.takePress("enter")) {
    wakeAudio();
    if (world.state === "title" || world.state === "lost") world.startRun();
    else if (world.state === "won") world.nextLevel();
  }
  if (world.state !== "play") return;
  if (input.takePress("space")) { wakeAudio(); world.dropChalk(); }
  if (input.takePress("f")) { wakeAudio(); world.throwFlare(); }
  if (input.takePress("r")) { wakeAudio(); world.recallToChalk(); }
}

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const now = nowMs / 1000;

  handleKeys();
  const click = input.takeClick();
  if (click && !staged) handleClick(click);
  const right = input.takeRightClick();
  if (right && world.state === "play" && right.x < PANEL_X) {
    wakeAudio();
    const cam = cameraFor(world);
    world.throwFlare(right.x + cam.x, right.y + cam.y);
  }
  if (!staged) world.update(dt, input);
  else world.updateFx(dt);
  input.clearFrame();

  drawMaze(ctx, world, now);
  drawPanel(ctx, world, now);
  if (world.state === "title") drawTitle(ctx, world, now);
  if (world.state === "won" || world.state === "lost") drawEnd(ctx, world, now);
  if (world.state === "paused") drawPaused(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
