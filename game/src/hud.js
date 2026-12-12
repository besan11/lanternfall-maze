// The cartographer's panel: the map that fills as you go, the run
// timed and counted, tools with their keys, and the objective in
// plain words. Title, victory, and drowned screens live here too.

import { PANEL_X, VIEW_W, VIEW_H } from "./config.js";
import { formatClock, formatElapsed } from "./world.js";
import { isMuted } from "./audio.js";

const FONT = "LanternSans, sans-serif";

function panelBox(ctx, x, y, w, h, fill = "rgba(10,20,32,0.92)") {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,217,122,0.28)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function label(ctx, text, x, y, { size = 12, color = "#7fb3ad", align = "left" } = {}) {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

// The map that fills as you go: explored cells in parchment ink,
// unexplored cells blank, keys/gate/wisps marked once seen.
export function drawMinimap(ctx, world, x, y, w, h) {
  const { cellsX, cellsY } = world.spec;
  const cw = w / cellsX, ch = h / cellsY;
  ctx.fillStyle = "#0a141f";
  ctx.beginPath(); ctx.roundRect(x - 6, y - 6, w + 12, h + 12, 8); ctx.fill();
  ctx.strokeStyle = "rgba(255,217,122,0.4)"; ctx.stroke();
  for (let cy = 0; cy < cellsY; cy++) {
    for (let cx = 0; cx < cellsX; cx++) {
      const seen = world.exploredCells.has(`${cx},${cy}`);
      const px = x + cx * cw, py = y + cy * ch;
      ctx.fillStyle = seen ? "#d9c9a3" : "#12202f";
      ctx.fillRect(px + 0.6, py + 0.6, cw - 1.2, ch - 1.2);
      if (!seen) continue;
      // Ink the walls the explorer has actually met.
      ctx.fillStyle = "#4a3a22";
      const wall = (dx, dy) => !world.maze.open.has(`${cx},${cy}>${cx + dx},${cy + dy}`);
      if (wall(0, -1)) ctx.fillRect(px, py, cw, 2);
      if (wall(0, 1)) ctx.fillRect(px, py + ch - 2, cw, 2);
      if (wall(-1, 0)) ctx.fillRect(px, py, 2, ch);
      if (wall(1, 0)) ctx.fillRect(px + cw - 2, py, 2, ch);
    }
  }
  const mark = (cx, cy, color, r = 3.4) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + (cx + 0.5) * cw, y + (cy + 0.5) * ch, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of world.keys) {
    if (!key.taken && world.exploredCells.has(`${key.cellX},${key.cellY}`)) mark(key.cellX, key.cellY, "#e8a81c", 3.8);
  }
  for (const relic of world.relics) {
    if (!relic.taken && world.exploredCells.has(`${relic.cellX},${relic.cellY}`)) mark(relic.cellX, relic.cellY, "#1fae8a", 2.6);
  }
  for (const m of world.chalkMarks) mark(Math.floor(m.tx / 2), Math.floor(m.ty / 2), "#ffffff", 2.4);
  // The gate is always on the map — marked, locked, worth finding.
  const gx = x + (world.gate.cellX + 0.5) * cw, gy = y + (world.gate.cellY + 0.5) * ch;
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath();
  ctx.moveTo(gx, gy - 6); ctx.lineTo(gx + 5, gy); ctx.lineTo(gx, gy + 6); ctx.lineTo(gx - 5, gy);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#8a6a34"; ctx.lineWidth = 1.4; ctx.stroke();
  // Explorer: a teal dot with a lantern ring.
  const [ptx, pty] = world.playerTile();
  const ex = x + (Math.floor(ptx / 2) + 0.5) * cw, ey = y + (Math.floor(pty / 2) + 0.5) * ch;
  ctx.strokeStyle = "rgba(255,217,122,0.9)"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(ex, ey, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#17b8b0";
  ctx.beginPath(); ctx.arc(ex, ey, 3.6, 0, Math.PI * 2); ctx.fill();
}

export const PANEL_BUTTONS = [
  { id: "flare", text: "F  FLARE", hint: "light the dark" },
  { id: "chalk", text: "SPACE  CHALK", hint: "mark this spot" },
  { id: "recall", text: "R  RECALL", hint: "back to chalk" },
];

export function buttonRects() {
  return PANEL_BUTTONS.map((b, i) => ({
    ...b, x: PANEL_X + 18 + i * 104, y: 618, w: 98, h: 44,
  }));
}

export function drawPanel(ctx, world, now) {
  const theme = world.theme;
  const x = PANEL_X;
  const grad = ctx.createLinearGradient(x, 0, VIEW_W, 0);
  grad.addColorStop(0, "#0b1826");
  grad.addColorStop(1, "#07101c");
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, VIEW_W - x, VIEW_H);
  ctx.fillStyle = "rgba(255,217,122,0.5)";
  ctx.fillRect(x, 0, 2, VIEW_H);

  label(ctx, "LANTERNFALL", x + 18, 40, { size: 27, color: "#ffeec2" });
  label(ctx, `${theme.depth} · ${theme.name.toUpperCase()}`, x + 18, 62, { size: 11.5, color: theme.dim });
  label(ctx, `LEVEL ${world.level}`, VIEW_W - 18, 40, { size: 15, color: "#ffd97a", align: "right" });
  label(ctx, `BEST ${Math.max(world.best, world.totalScore + world.score)}`, VIEW_W - 18, 62, { size: 12, color: theme.dim, align: "right" });

  // Objective, in words a judge can read at thumbnail size.
  panelBox(ctx, x + 14, 76, VIEW_W - x - 28, 58);
  const keysLeft = world.spec.keys - world.keysHeld;
  label(ctx, keysLeft > 0 ? `OBJECTIVE — ${keysLeft} SUN-KEY${keysLeft > 1 ? "S" : ""} TO FIND` : "OBJECTIVE — GATE OPEN: RUN!", x + 26, 100, { size: 14, color: "#ffeec2" });
  label(ctx, keysLeft > 0 ? "Keys hide in dead ends. Then the gate." : "Reach the gate before the flood.", x + 26, 122, { size: 12, color: theme.dim });

  // The run, timed and counted.
  const stats = [
    ["TIME", formatElapsed(world.elapsed)],
    ["FLOOD IN", formatClock(world.floodLeft)],
    ["STEPS", String(world.steps)],
    ["MAPPED", `${Math.round(world.mappedShare() * 100)}%`],
    ["SCORE", String(world.totalScore + world.score)],
    ["PAR", formatClock(world.spec.parSeconds)],
  ];
  stats.forEach(([name, value], i) => {
    const sx = x + 14 + (i % 3) * 104;
    const sy = 146 + Math.floor(i / 3) * 62;
    panelBox(ctx, sx, sy, 98, 54);
    label(ctx, name, sx + 49, sy + 20, { size: 11, color: theme.dim, align: "center" });
    const danger = name === "FLOOD IN" && world.floodLeft <= 30;
    label(ctx, value, sx + 49, sy + 44, { size: 20, color: danger ? "#ff7a7a" : "#f4ecd8", align: "center" });
  });

  // Flood bar: the waterline of the whole run.
  const floodShare = Math.max(0, world.floodLeft / world.spec.floodSeconds);
  label(ctx, "FLOODWATER", x + 18, 292, { size: 11, color: theme.dim });
  ctx.fillStyle = "#10222f";
  ctx.beginPath(); ctx.roundRect(x + 18, 300, VIEW_W - x - 36, 12, 6); ctx.fill();
  ctx.fillStyle = floodShare < 0.18 ? "#e85d5d" : "#2c9ec4";
  ctx.beginPath(); ctx.roundRect(x + 18, 300, (VIEW_W - x - 36) * floodShare, 12, 6); ctx.fill();

  label(ctx, "MAP — FILLS AS YOU GO", x + 18, 340, { size: 12.5, color: "#ffeec2" });
  label(ctx, `${world.exploredCells.size}/${world.spec.cellsX * world.spec.cellsY} cells`, VIEW_W - 18, 340, { size: 12, color: theme.dim, align: "right" });
  drawMinimap(ctx, world, x + 24, 352, VIEW_W - x - 48, 168);

  // Inventory row: keys, hearts, relics, tools.
  const invY = 540;
  label(ctx, "SUN-KEYS", x + 18, invY, { size: 11, color: theme.dim });
  for (let i = 0; i < world.spec.keys; i++) {
    drawKeyIcon(ctx, x + 34 + i * 30, invY + 22, i < world.keysHeld);
  }
  label(ctx, "HEARTS", x + 178, invY, { size: 11, color: theme.dim });
  for (let i = 0; i < 5; i++) drawHeartIcon(ctx, x + 192 + i * 24, invY + 20, i < world.hearts);
  label(ctx, `RELICS ${world.relicsHeld}/${world.spec.relics}`, x + 18, invY + 58, { size: 13, color: "#7be8c9" });
  label(ctx, `FLARES ${world.flares} · CHALK ${world.chalk}`, VIEW_W - 18, invY + 58, { size: 13, color: "#ffd97a", align: "right" });

  // Stamina for the sprint.
  label(ctx, "SPRINT", x + 18, 612, { size: 10.5, color: theme.dim });
  ctx.fillStyle = "#10222f";
  ctx.beginPath(); ctx.roundRect(x + 74, 604, 120, 8, 4); ctx.fill();
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath(); ctx.roundRect(x + 74, 604, 120 * world.stamina, 8, 4); ctx.fill();
  label(ctx, isMuted() ? "M SOUND OFF" : "M SOUND ON", VIEW_W - 18, 612, { size: 10.5, color: theme.dim, align: "right" });

  for (const b of buttonRects()) {
    panelBox(ctx, b.x, b.y, b.w, b.h, "rgba(16,34,50,0.95)");
    label(ctx, b.text, b.x + b.w / 2, b.y + 20, { size: 12, color: "#ffeec2", align: "center" });
    label(ctx, b.hint, b.x + b.w / 2, b.y + 36, { size: 10.5, color: theme.dim, align: "center" });
  }

  label(ctx, "WASD / arrows walk · SHIFT sprint · click maze = route", x + 18, 692, { size: 12, color: theme.dim });
  label(ctx, "Right-click throws a flare there · P pause", x + 18, 712, { size: 12, color: theme.dim });

  // Message toast across the maze foot.
  if (world.message && now < world.messageUntil) {
    ctx.font = `700 16px ${FONT}`;
    const w = Math.min(PANEL_X - 48, ctx.measureText(world.message).width + 44);
    panelBox(ctx, (PANEL_X - w) / 2, VIEW_H - 64, w, 44, "rgba(8,16,26,0.9)");
    label(ctx, world.message, PANEL_X / 2, VIEW_H - 36, { size: 16, color: "#ffeec2", align: "center" });
  }
}

function drawKeyIcon(ctx, x, y, held) {
  ctx.strokeStyle = held ? "#ffd97a" : "rgba(255,217,122,0.3)";
  ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(x - 4, y - 3, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + 1); ctx.lineTo(x + 10, y + 10);
  ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + 10, y + 3);
  ctx.stroke();
}

function drawHeartIcon(ctx, x, y, held) {
  ctx.fillStyle = held ? "#ff8fa3" : "rgba(255,143,163,0.22)";
  ctx.beginPath();
  ctx.moveTo(x, y + 8);
  ctx.bezierCurveTo(x - 12, y - 1, x - 7, y - 11, x, y - 4);
  ctx.bezierCurveTo(x + 7, y - 11, x + 12, y - 1, x, y + 8);
  ctx.fill();
}

function dimMaze(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(3,7,14,${alpha})`;
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
}

export function drawTitle(ctx, world, now) {
  dimMaze(ctx, 0.45);
  const cx = PANEL_X / 2;
  label(ctx, "LANTERNFALL", cx, 210, { size: 76, color: "#ffeec2", align: "center" });
  label(ctx, "THE SUNKEN MAZE", cx, 252, { size: 24, color: "#ffd97a", align: "center" });
  label(ctx, "Find the sun-keys in the dead ends. Open the golden gate.", cx, 300, { size: 18, color: "#e8f6f2", align: "center" });
  label(ctx, "Your map fills as you go — the flood does not wait.", cx, 328, { size: 18, color: "#e8f6f2", align: "center" });
  const lines = [
    "WASD / arrows — walk        SHIFT — sprint",
    "Click the maze — route there   Right-click — flare",
    "SPACE — chalk mark        R — recall to chalk",
    "F — flare        P — pause        M — sound",
  ];
  lines.forEach((line, i) => label(ctx, line, cx, 392 + i * 32, { size: 16, color: "#a9cfc9", align: "center" }));
  const pulse = 0.75 + Math.sin(now * 4) * 0.25;
  ctx.globalAlpha = pulse;
  label(ctx, "PRESS ENTER OR CLICK TO DESCEND", cx, 580, { size: 22, color: "#ffd97a", align: "center" });
  ctx.globalAlpha = 1;
  label(ctx, "Wisps steal flood-time. Relics buy it back. Every run is timed and counted.", cx, 632, { size: 14, color: "#7fb3ad", align: "center" });
}

export function drawEnd(ctx, world, now) {
  dimMaze(ctx, 0.58);
  const cx = PANEL_X / 2;
  const won = world.state === "won";
  panelBox(ctx, cx - 300, 132, 600, 478, "rgba(8,18,30,0.94)");
  label(ctx, won ? "THE GATE OPENS" : "THE FLOOD WINS", cx, 202, { size: 44, color: won ? "#ffeec2" : "#ff9a9a", align: "center" });
  label(ctx, won
    ? `${world.theme.name} — escaped with ${formatClock(world.floodLeft)} of flood to spare`
    : world.loseReason || "The water took the maze.", cx, 236, { size: 15.5, color: "#a9cfc9", align: "center" });
  if (won && world.rank) {
    label(ctx, world.rank.letter, cx, 336, { size: 92, color: "#ffd97a", align: "center" });
    label(ctx, world.rank.line, cx, 368, { size: 17, color: "#ffeec2", align: "center" });
  }
  const rows = [
    ["TIME", formatElapsed(world.elapsed)],
    ["STEPS", String(world.steps)],
    ["MAPPED", `${Math.round(world.mappedShare() * 100)}% of the maze`],
    ["SUN-KEYS", `${world.keysHeld}/${world.spec.keys}`],
    ["RELICS", `${world.relicsHeld}/${world.spec.relics}`],
    ["SCORE", String(world.totalScore + world.score)],
  ];
  rows.forEach(([name, value], i) => {
    const ry = (won ? 404 : 300) + i * 25;
    label(ctx, name, cx - 190, ry, { size: 14, color: "#7fb3ad" });
    label(ctx, value, cx + 190, ry, { size: 15, color: "#f4ecd8", align: "right" });
  });
  const pulse = 0.75 + Math.sin(now * 4) * 0.25;
  ctx.globalAlpha = pulse;
  label(ctx, won ? `ENTER — DESCEND TO LEVEL ${world.level + 1}` : "ENTER — TRY THE MAZE AGAIN", cx, 582, { size: 18, color: "#ffd97a", align: "center" });
  ctx.globalAlpha = 1;
}

export function drawPaused(ctx) {
  dimMaze(ctx, 0.55);
  label(ctx, "PAUSED", PANEL_X / 2, 380, { size: 52, color: "#ffeec2", align: "center" });
  label(ctx, "The flood holds its breath. P to resume.", PANEL_X / 2, 424, { size: 17, color: "#a9cfc9", align: "center" });
}
