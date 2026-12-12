// Rendering the maze: raised stone walls, lantern light that bends
// around corners, a golden gate you can always find, and an explorer
// small enough to lose. Unexplored maze stays a dim silhouette —
// the map on the panel is the one that fills as you go.

import { TILE, PANEL_X, VIEW_H, LANTERN_TILES } from "./config.js";
import { tileHash } from "./rng.js";
import { tileCenter } from "./world.js";

export function cameraFor(world) {
  const mazeW = world.grid.tilesX * TILE;
  const mazeH = world.grid.tilesY * TILE;
  const clamp = (v, lo, hi) => (hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  return {
    x: clamp(world.player.x - PANEL_X / 2, 0, mazeW - PANEL_X),
    y: clamp(world.player.y - VIEW_H / 2, 0, mazeH - VIEW_H),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawMaze(ctx, world, now) {
  const theme = world.theme;
  const cam = cameraFor(world);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, PANEL_X, VIEW_H);
  ctx.clip();
  ctx.fillStyle = "#04070d";
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  ctx.translate(-cam.x, -cam.y);

  const tx0 = Math.max(0, Math.floor(cam.x / TILE));
  const ty0 = Math.max(0, Math.floor(cam.y / TILE));
  const tx1 = Math.min(world.grid.tilesX - 1, Math.ceil((cam.x + PANEL_X) / TILE));
  const ty1 = Math.min(world.grid.tilesY - 1, Math.ceil((cam.y + VIEW_H) / TILE));
  const pcx = world.player.x / TILE, pcy = world.player.y / TILE;

  // Floors first, then walls raised above them.
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (world.isSolid(tx, ty)) continue;
      const seen = world.explored[ty * world.grid.tilesX + tx];
      const x = tx * TILE, y = ty * TILE;
      const checker = (tx + ty) % 2 === 0;
      ctx.fillStyle = seen ? (checker ? theme.floor : theme.floorAlt) : "#070d16";
      ctx.fillRect(x, y, TILE, TILE);
      if (seen) {
        // Water sheen creeping in as the flood clock runs down.
        const floodShare = 1 - world.floodLeft / world.spec.floodSeconds;
        if (tileHash(tx, ty, 7) < floodShare * 0.55) {
          ctx.fillStyle = "rgba(64,164,205,0.20)";
          ctx.fillRect(x + 3, y + TILE - 9, TILE - 6, 5);
        }
        if (tileHash(tx, ty, 3) < 0.16) {
          ctx.fillStyle = "rgba(255,255,255,0.05)";
          ctx.fillRect(x + 6 + tileHash(tx, ty, 4) * 18, y + 8 + tileHash(tx, ty, 5) * 16, 5, 2);
        }
      }
    }
  }

  // Explored trail: chalk-dust footprints of everywhere you have walked.
  ctx.fillStyle = "rgba(255,217,122,0.35)";
  for (const point of world.trail) {
    ctx.beginPath();
    ctx.arc(point.x, point.y + 8, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Click-route preview: dotted lantern path to the chosen tile.
  if (world.route.length) {
    ctx.strokeStyle = "rgba(255,217,122,0.75)";
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(world.player.x, world.player.y);
    for (const [tx, ty] of world.route) ctx.lineTo(tileCenter(tx), tileCenter(ty));
    ctx.stroke();
    ctx.setLineDash([]);
    const [gx, gy] = world.route[world.route.length - 1];
    ctx.strokeStyle = "#ffd97a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tileCenter(gx), tileCenter(gy), 9 + Math.sin(now * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawChalkMarks(ctx, world);
  drawGate(ctx, world, now);
  for (const item of [...world.keys, ...world.relics, ...world.pickups]) {
    if (!item.taken) drawTreasure(ctx, world, item, now);
  }

  // Walls: a lit top face, a dark skirt, moss and cracks by tile hash.
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!world.isSolid(tx, ty)) continue;
      const seen = world.explored[ty * world.grid.tilesX + tx];
      const nearSeen = seen || neighboursSeen(world, tx, ty);
      const x = tx * TILE, y = ty * TILE;
      if (!nearSeen) {
        ctx.fillStyle = "#0a1220";
        ctx.fillRect(x, y, TILE, TILE);
        continue;
      }
      const lift = 7;
      ctx.fillStyle = theme.wallEdge;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = theme.wall;
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - lift);
      ctx.fillStyle = theme.wallTop;
      ctx.fillRect(x + 1, y + 1, TILE - 2, 7);
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(x + 1, y + 1, TILE - 2, 2);
      const h = tileHash(tx, ty, 11);
      if (h < 0.34) {
        ctx.fillStyle = theme.moss;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.ellipse(x + 7 + h * 60, y + 12 + tileHash(tx, ty, 12) * 12, 6, 3.4, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (h > 0.78) {
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const cx = x + 8 + tileHash(tx, ty, 13) * 18;
        ctx.moveTo(cx, y + 6);
        ctx.lineTo(cx + 4, y + 15);
        ctx.lineTo(cx - 2, y + 24);
        ctx.stroke();
      }
      // Torch sconces on some corridor walls: landmarks to steer by.
      if (tileHash(tx, ty, 17) < 0.055 && !world.isSolid(tx, ty + 1)) {
        drawTorch(ctx, x + TILE / 2, y + TILE - 4, now, tx * 3 + ty);
      }
    }
  }

  for (const wisp of world.wisps) drawWisp(ctx, world, wisp, now);
  drawExplorer(ctx, world, now);
  drawParticles(ctx, world);
  drawFloaters(ctx, world);

  // Lantern darkness: explored stone keeps a memory of light,
  // the unexplored stays drowned in blue-black.
  const light = ctx.createRadialGradient(
    world.player.x, world.player.y, TILE * 1.2,
    world.player.x, world.player.y, TILE * (LANTERN_TILES + 2.6),
  );
  light.addColorStop(0, "rgba(255,190,90,0.10)");
  light.addColorStop(0.55, "rgba(4,8,18,0.08)");
  light.addColorStop(1, "rgba(2,5,12,0.52)");
  ctx.fillStyle = light;
  ctx.fillRect(cam.x, cam.y, PANEL_X, VIEW_H);
  for (const flare of world.flareLights) {
    const g = ctx.createRadialGradient(flare.x, flare.y, 8, flare.x, flare.y, TILE * 6);
    g.addColorStop(0, "rgba(255,170,70,0.34)");
    g.addColorStop(1, "rgba(255,140,40,0)");
    ctx.fillStyle = g;
    ctx.fillRect(flare.x - TILE * 6, flare.y - TILE * 6, TILE * 12, TILE * 12);
  }
  ctx.restore();

  drawGateBeacon(ctx, world, cam, now);
  return cam;
}

function neighboursSeen(world, tx, ty) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const x = tx + dx, y = ty + dy;
    return x >= 0 && y >= 0 && x < world.grid.tilesX && y < world.grid.tilesY
      && world.explored[y * world.grid.tilesX + x];
  });
}

function drawTorch(ctx, x, y, now, seed) {
  const flicker = Math.sin(now * 11 + seed) * 1.6;
  const g = ctx.createRadialGradient(x, y - 8, 2, x, y - 8, 46);
  g.addColorStop(0, "rgba(255,180,80,0.5)");
  g.addColorStop(1, "rgba(255,140,40,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - 46, y - 54, 92, 92);
  ctx.fillStyle = "#5a3a1e";
  ctx.fillRect(x - 2, y - 8, 4, 10);
  ctx.fillStyle = "#ffcf6e";
  ctx.beginPath();
  ctx.ellipse(x + flicker * 0.4, y - 13, 4.4, 7.5 + flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff3cf";
  ctx.beginPath();
  ctx.ellipse(x, y - 11, 2.1, 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGate(ctx, world, now) {
  const { x, y } = world.gate;
  const open = world.keysHeld >= world.spec.keys;
  const seen = world.explored[(world.gate.cellY * 2 + 1) * world.grid.tilesX + (world.gate.cellX * 2 + 1)];
  // Beacon pillar: the way out is always findable, never free.
  const beam = ctx.createLinearGradient(x, y - 190, x, y);
  beam.addColorStop(0, "rgba(255,217,122,0)");
  beam.addColorStop(1, open ? "rgba(255,217,122,0.5)" : "rgba(255,217,122,0.26)");
  ctx.fillStyle = beam;
  const sway = Math.sin(now * 1.6) * 5;
  ctx.beginPath();
  ctx.moveTo(x - 15, y + 8);
  ctx.lineTo(x + sway - 5, y - 190);
  ctx.lineTo(x + sway + 5, y - 190);
  ctx.lineTo(x + 15, y + 8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath(); ctx.ellipse(x, y + 15, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
  // Stone arch with two pillars and a sun disc.
  ctx.fillStyle = seen ? "#8a6a34" : "#39445c";
  ctx.fillRect(x - 24, y - 26, 9, 42);
  ctx.fillRect(x + 15, y - 26, 9, 42);
  ctx.fillRect(x - 27, y - 36, 54, 11);
  ctx.fillStyle = "#c79a45";
  ctx.fillRect(x - 27, y - 36, 54, 4);
  ctx.fillRect(x - 24, y - 26, 3, 42);
  ctx.fillRect(x + 15, y - 26, 3, 42);
  // Door: barred gold while locked, open light when the keys are in.
  if (open) {
    const g = ctx.createRadialGradient(x, y - 6, 4, x, y - 6, 34);
    g.addColorStop(0, "rgba(255,246,210,0.95)");
    g.addColorStop(1, "rgba(255,200,90,0.25)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 15, y - 25, 30, 41);
  } else {
    ctx.fillStyle = "#241a0c";
    ctx.fillRect(x - 15, y - 25, 30, 41);
    ctx.fillStyle = "#d9a94e";
    for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 9 - 1.6, y - 25, 3.2, 41);
    ctx.fillRect(x - 15, y - 8, 30, 3.4);
  }
  // Sun disc with one notch per key still missing.
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath(); ctx.arc(x, y - 44, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8a6a34";
  ctx.beginPath(); ctx.arc(x, y - 44, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffeec2";
  ctx.font = "700 11px LanternSans, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(open ? "OPEN" : `${world.keysHeld}/${world.spec.keys}`, x, y - 40.5);
  ctx.font = "700 12px LanternSans, sans-serif";
  ctx.fillStyle = "rgba(255,238,194,0.95)";
  ctx.fillText("GOLDEN GATE — WAY OUT", x, y + 32);
}

function drawGateBeacon(ctx, world, cam, now) {
  // Edge compass: when the gate is off-screen, an arrow rides the rim.
  const gx = world.gate.x - cam.x, gy = world.gate.y - cam.y;
  if (gx > 30 && gx < PANEL_X - 30 && gy > 30 && gy < VIEW_H - 30) return;
  const cx = Math.min(PANEL_X - 44, Math.max(44, gx));
  const cy = Math.min(VIEW_H - 44, Math.max(44, gy));
  const angle = Math.atan2(gy - VIEW_H / 2, gx - PANEL_X / 2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = "rgba(20,16,6,0.82)";
  ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffd97a"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath();
  ctx.moveTo(13, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#ffeec2";
  ctx.font = "700 11px LanternSans, sans-serif";
  ctx.textAlign = "center";
  const tiles = Math.round(Math.hypot(world.gate.x - world.player.x, world.gate.y - world.player.y) / TILE);
  ctx.fillText(`GATE ${tiles}`, cx, cy + 36);
}

function drawTreasure(ctx, world, item, now) {
  const seen = world.explored[(item.cellY * 2 + 1) * world.grid.tilesX + (item.cellX * 2 + 1)];
  if (!seen) return;
  const bob = Math.sin(now * 3 + item.bob) * 3;
  const x = item.x, y = item.y + bob;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(item.x, item.y + 13, 13, 4.4, 0, 0, Math.PI * 2); ctx.fill();
  if (item.kind === "key") {
    const g = ctx.createRadialGradient(x, y, 2, x, y, 34);
    g.addColorStop(0, "rgba(255,217,122,0.55)");
    g.addColorStop(1, "rgba(255,217,122,0)");
    ctx.fillStyle = g; ctx.fillRect(x - 34, y - 34, 68, 68);
    ctx.strokeStyle = "#ffd97a"; ctx.lineWidth = 4.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x - 6, y - 4, 7.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 1, y + 1); ctx.lineTo(x + 13, y + 13);
    ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + 13, y + 4);
    ctx.moveTo(x + 12, y + 12); ctx.lineTo(x + 17, y + 8);
    ctx.stroke();
    ctx.fillStyle = "#fff3cf";
    ctx.font = "700 10px LanternSans, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("SUN-KEY", x, y + 30);
  } else if (item.kind === "relic") {
    ctx.fillStyle = "#7be8c9";
    ctx.beginPath();
    ctx.moveTo(x, y - 13); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 13); ctx.lineTo(x - 9, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.moveTo(x, y - 13); ctx.lineTo(x + 4.5, y); ctx.lineTo(x, y + 2); ctx.lineTo(x - 4.5, y);
    ctx.closePath(); ctx.fill();
  } else if (item.kind === "heart") {
    ctx.fillStyle = "#ff8fa3";
    ctx.beginPath();
    ctx.moveTo(x, y + 10);
    ctx.bezierCurveTo(x - 16, y - 2, x - 9, y - 14, x, y - 5);
    ctx.bezierCurveTo(x + 9, y - 14, x + 16, y - 2, x, y + 10);
    ctx.fill();
  } else {
    ctx.fillStyle = "#b33a1e";
    roundRect(ctx, x - 4, y - 12, 8, 22, 3); ctx.fill();
    ctx.fillStyle = "#ffb347";
    ctx.beginPath(); ctx.ellipse(x, y - 16, 4.6, 7.5, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawChalkMarks(ctx, world) {
  for (const mark of world.chalkMarks) {
    ctx.strokeStyle = "rgba(240,248,255,0.9)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(mark.x - 8, mark.y - 8); ctx.lineTo(mark.x + 8, mark.y + 8);
    ctx.moveTo(mark.x + 8, mark.y - 8); ctx.lineTo(mark.x - 8, mark.y + 8);
    ctx.stroke();
    ctx.fillStyle = "#eef6ff";
    ctx.font = "700 11px LanternSans, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(mark.n), mark.x, mark.y + 24);
  }
}

function drawWisp(ctx, world, wisp, now) {
  const tx = Math.floor(wisp.x / TILE), ty = Math.floor(wisp.y / TILE);
  if (!world.explored[ty * world.grid.tilesX + tx]) return;
  const hover = Math.sin(wisp.phase) * 4;
  const x = wisp.x, y = wisp.y + hover;
  const g = ctx.createRadialGradient(x, y, 2, x, y, 44);
  g.addColorStop(0, wisp.hunting ? "rgba(255,90,90,0.5)" : "rgba(150,110,255,0.45)");
  g.addColorStop(1, "rgba(120,80,255,0)");
  ctx.fillStyle = g; ctx.fillRect(x - 44, y - 44, 88, 88);
  ctx.fillStyle = wisp.hunting ? "#e8d8ff" : "#cdb2ff";
  ctx.beginPath();
  ctx.ellipse(x, y - 2, 11, 14, 0, Math.PI, 0);
  ctx.lineTo(x + 11, y + 12);
  for (let i = 0; i < 4; i++) {
    const wx = x + 11 - i * 7.3;
    ctx.quadraticCurveTo(wx - 3.6, y + 6 + Math.sin(now * 7 + i + wisp.phase) * 3, wx - 7.3, y + 12);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = wisp.hunting ? "#c81e3a" : "#3a2160";
  const look = Math.sign(world.player.x - x) * 2.4;
  ctx.beginPath(); ctx.arc(x - 4 + look, y - 5, 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 4 + look, y - 5, 2.3, 0, Math.PI * 2); ctx.fill();
  if (wisp.hunting) {
    ctx.fillStyle = "#ffb3b3";
    ctx.font = "700 10px LanternSans, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("WISP!", x, y - 24);
  }
}

function drawExplorer(ctx, world, now) {
  const p = world.player;
  const moving = Math.hypot(p.vx, p.vy) > 1;
  const bob = moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(now * 2) * 0.8;
  const hurt = performance.now() / 1000 < p.hurtUntil;
  // Lantern halo first, so the explorer reads inside their own light.
  const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, TILE * 2.5);
  g.addColorStop(0, "rgba(255,205,110,0.4)");
  g.addColorStop(1, "rgba(255,180,80,0)");
  ctx.fillStyle = g;
  ctx.fillRect(p.x - TILE * 2.5, p.y - TILE * 2.5, TILE * 5, TILE * 5);

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 15, 13, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  const legSwing = moving ? Math.sin(p.walkPhase) * 7 : 0;
  ctx.strokeStyle = "#2b2118"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(p.x - 3, p.y + 6 - bob); ctx.lineTo(p.x - 3 + legSwing, p.y + 15);
  ctx.moveTo(p.x + 3, p.y + 6 - bob); ctx.lineTo(p.x + 3 - legSwing, p.y + 15);
  ctx.stroke();
  // Teal cartographer's coat with a gold sash.
  ctx.fillStyle = hurt ? "#e85d75" : "#177e7a";
  roundRect(ctx, p.x - 9, p.y - 8 - bob, 18, 17, 6); ctx.fill();
  ctx.fillStyle = "#ffd97a";
  ctx.fillRect(p.x - 9, p.y + 1 - bob, 18, 3.4);
  // Head, hood, face turned toward travel.
  ctx.fillStyle = "#f2c79b";
  ctx.beginPath(); ctx.arc(p.x, p.y - 15 - bob, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0f5a56";
  ctx.beginPath(); ctx.arc(p.x - p.face * 1.5, p.y - 17 - bob, 8.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillStyle = "#241a12";
  ctx.beginPath(); ctx.arc(p.x + p.face * 3.4, p.y - 15 - bob, 1.5, 0, Math.PI * 2); ctx.fill();
  // The lantern, swinging from the leading hand.
  const swing = moving ? Math.sin(p.walkPhase) * 4 : Math.sin(now * 2.2) * 1.6;
  const lx = p.x + p.face * 14 + swing, ly = p.y + 2 - bob + Math.abs(swing) * 0.4;
  ctx.strokeStyle = "#f2c79b"; ctx.lineWidth = 4.4;
  ctx.beginPath(); ctx.moveTo(p.x + p.face * 7, p.y - 3 - bob); ctx.lineTo(lx, ly - 6); ctx.stroke();
  ctx.fillStyle = "#3a2c14";
  roundRect(ctx, lx - 5.5, ly - 7, 11, 14, 2.4); ctx.fill();
  ctx.fillStyle = "#ffe9a8";
  roundRect(ctx, lx - 3.4, ly - 4.6, 6.8, 9.4, 1.8); ctx.fill();
  ctx.fillStyle = "#fff8e0";
  ctx.beginPath(); ctx.ellipse(lx, ly, 2, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  // Map satchel on the back.
  ctx.fillStyle = "#8a5a2e";
  roundRect(ctx, p.x - p.face * 13 - 4, p.y - 5 - bob, 8, 11, 2); ctx.fill();
  ctx.fillStyle = "#e8dcc0";
  ctx.fillRect(p.x - p.face * 13 - 2.6, p.y - 3.6 - bob, 5.2, 3);
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, world) {
  ctx.textAlign = "center";
  ctx.font = "700 15px LanternSans, sans-serif";
  for (const f of world.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.5);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillText(f.text, f.x + 1.5, f.y + 1.5);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}
