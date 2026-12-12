// The run itself: one explorer, one lantern, a locked golden gate,
// sun-keys in the dead ends, wisps in the corridors, and floodwater
// on the clock. Wrong turns cost the only currency that matters — time.

import {
  TILE, PLAYER_R, WALK_SPEED, SPRINT_SPEED, LANTERN_TILES, FLARE_TILES,
  FLARE_SECONDS, WISP_TOUCH_SECONDS, RECALL_SECONDS, THEMES, levelSpec, rankFor,
} from "./config.js";
import { makeRng } from "./rng.js";
import {
  DIRS, carveMaze, expandToTiles, tileDistances, routeBetween,
  chooseTreasureCells, farthestCell,
} from "./maze.js";
import { sfx } from "./audio.js";

export const tileCenter = (t) => t * TILE + TILE / 2;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.level = 1;
    this.totalScore = 0;
    this.best = Number(localStorage.getItem("lanternfall-best") || 0);
    this.state = "title"; // title | play | paused | won | lost
    this.message = "";
    this.messageUntil = 0;
    this.particles = [];
    this.floaters = [];
    this.setupLevel(1);
  }

  setupLevel(level) {
    this.level = level;
    this.spec = levelSpec(level);
    this.theme = THEMES[(level - 1) % THEMES.length];
    const rng = makeRng(this.seed + level * 7919);
    this.rng = rng;
    this.maze = carveMaze(this.spec.cellsX, this.spec.cellsY, rng, this.spec.braid);
    this.grid = expandToTiles(this.maze);
    this.startCell = [0, this.spec.cellsY - 1];
    const far = farthestCell(this.maze, this.grid, this.startCell);
    this.gateCell = far.cell;
    this.parTiles = far.tiles;

    const taken = new Set([`${this.startCell}`, `${this.gateCell}`]);
    const keyCells = chooseTreasureCells(this.maze, this.grid, this.startCell, this.spec.keys, rng, taken);
    const relicCells = chooseTreasureCells(this.maze, this.grid, this.startCell, this.spec.relics, rng, taken);
    const heartCells = chooseTreasureCells(this.maze, this.grid, this.startCell, 1, rng, taken);
    const flareCells = chooseTreasureCells(this.maze, this.grid, this.startCell, 2, rng, taken);
    const place = (c, kind) => ({
      kind, cellX: c.x, cellY: c.y,
      x: tileCenter(c.x * 2 + 1), y: tileCenter(c.y * 2 + 1),
      taken: false, bob: rng.range(0, Math.PI * 2),
    });
    this.keys = keyCells.map((c) => place(c, "key"));
    this.relics = relicCells.map((c) => place(c, "relic"));
    this.pickups = [
      ...heartCells.map((c) => place(c, "heart")),
      ...flareCells.map((c) => place(c, "flare")),
    ];
    this.gate = {
      cellX: this.gateCell[0], cellY: this.gateCell[1],
      x: tileCenter(this.gateCell[0] * 2 + 1), y: tileCenter(this.gateCell[1] * 2 + 1),
    };

    this.player = {
      x: tileCenter(this.startCell[0] * 2 + 1),
      y: tileCenter(this.startCell[1] * 2 + 1),
      vx: 0, vy: 0, face: 1, walkPhase: 0, hurtUntil: 0, stepAcc: 0,
    };
    this.route = [];
    this.routeTarget = null;
    this.hearts = 3;
    this.stamina = 1;
    this.keysHeld = 0;
    this.relicsHeld = 0;
    this.flares = this.spec.flares;
    this.chalk = this.spec.chalk;
    this.chalkMarks = [];
    this.flareLights = [];
    this.elapsed = 0;
    this.floodLeft = this.spec.floodSeconds;
    this.steps = 0;
    this.lastTile = this.playerTile();
    this.score = 0;
    this.floodWarned = false;
    this.gateAnnounced = false;
    this.explored = new Uint8Array(this.grid.tilesX * this.grid.tilesY);
    this.exploredCells = new Set();
    this.trail = [];
    this.wisps = this.spawnWisps(rng);
    this.revealAround(this.player.x, this.player.y, LANTERN_TILES);
  }

  spawnWisps(rng) {
    const dist = tileDistances(this.grid, this.startCell[0] * 2 + 1, this.startCell[1] * 2 + 1);
    const spots = [];
    for (let y = 0; y < this.maze.cellsY; y++) {
      for (let x = 0; x < this.maze.cellsX; x++) {
        const d = dist[(y * 2 + 1) * this.grid.tilesX + (x * 2 + 1)];
        if (d > 26) spots.push([x, y, d]);
      }
    }
    return rng.shuffle(spots).slice(0, this.spec.wisps).map(([cx, cy], i) => ({
      x: tileCenter(cx * 2 + 1), y: tileCenter(cy * 2 + 1),
      tileX: cx * 2 + 1, tileY: cy * 2 + 1,
      nextX: cx * 2 + 1, nextY: cy * 2 + 1,
      phase: i * 1.7, hunting: false, repath: 0,
    }));
  }

  playerTile() {
    return [Math.floor(this.player.x / TILE), Math.floor(this.player.y / TILE)];
  }

  isSolid(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.grid.tilesX || ty >= this.grid.tilesY) return true;
    return this.grid.solid[ty * this.grid.tilesX + tx] === 1;
  }

  mappedShare() {
    return this.exploredCells.size / (this.spec.cellsX * this.spec.cellsY);
  }

  say(text, seconds = 3.2) {
    this.message = text;
    this.messageUntil = performance.now() / 1000 + seconds;
  }

  startRun() {
    this.totalScore = 0;
    this.setupLevel(1);
    this.state = "play";
    this.say(`Find ${this.spec.keys} sun-keys. The golden gate is locked.`, 4);
  }

  nextLevel() {
    this.totalScore += this.score;
    this.setupLevel(this.level + 1);
    this.state = "play";
    this.say(`${this.theme.name} — ${this.spec.keys} sun-keys, ${this.spec.wisps} wisps.`, 4);
  }

  revealAround(px, py, radiusTiles) {
    const cx = px / TILE, cy = py / TILE;
    const r = Math.ceil(radiusTiles);
    for (let ty = Math.floor(cy) - r; ty <= Math.floor(cy) + r; ty++) {
      for (let tx = Math.floor(cx) - r; tx <= Math.floor(cx) + r; tx++) {
        if (tx < 0 || ty < 0 || tx >= this.grid.tilesX || ty >= this.grid.tilesY) continue;
        const d = Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy);
        if (d > radiusTiles) continue;
        // Lantern light bends around one corner, not through stone:
        // a tile is seen if the straight line to it crosses no wall,
        // or if it hugs a seen corridor tile.
        if (!this.lineClear(cx, cy, tx + 0.5, ty + 0.5) && d > 1.6) continue;
        this.explored[ty * this.grid.tilesX + tx] = 1;
        if (tx % 2 === 1 && ty % 2 === 1) {
          this.exploredCells.add(`${(tx - 1) / 2},${(ty - 1) / 2}`);
        }
      }
    }
  }

  lineClear(x0, y0, x1, y1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3);
    for (let i = 1; i < steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const y = y0 + ((y1 - y0) * i) / steps;
      if (this.isSolid(Math.floor(x), Math.floor(y))) return false;
    }
    return true;
  }

  setRouteTo(tx, ty) {
    if (this.isSolid(tx, ty)) {
      // Clicked a wall: walk to the nearest floor tile instead.
      let best = null, bestD = 1e9;
      for (let y = ty - 2; y <= ty + 2; y++) {
        for (let x = tx - 2; x <= tx + 2; x++) {
          if (this.isSolid(x, y)) continue;
          const d = Math.hypot(x - tx, y - ty);
          if (d < bestD) { bestD = d; best = [x, y]; }
        }
      }
      if (!best) return;
      [tx, ty] = best;
    }
    const [px, py] = this.playerTile();
    this.route = routeBetween(this.grid, px, py, tx, ty).slice(1);
    this.routeTarget = [tx, ty];
  }

  dropChalk() {
    if (this.chalk <= 0) { this.say("No chalk left. Your memory is the map now."); return; }
    const [tx, ty] = this.playerTile();
    if (this.chalkMarks.some((m) => m.tx === tx && m.ty === ty)) return;
    this.chalk -= 1;
    this.chalkMarks.push({ tx, ty, x: tileCenter(tx), y: tileCenter(ty), n: this.chalkMarks.length + 1 });
    sfx.chalk();
    this.say(`Chalk mark ${this.chalkMarks.length} dropped. R recalls here (−${RECALL_SECONDS}s flood).`);
  }

  throwFlare(atX = this.player.x, atY = this.player.y) {
    if (this.flares <= 0) { this.say("No flares left. The dark keeps its secrets."); return; }
    this.flares -= 1;
    this.flareLights.push({ x: atX, y: atY, until: this.elapsed + FLARE_SECONDS });
    this.revealAround(atX, atY, FLARE_TILES);
    sfx.flare();
    this.burst(atX, atY, "#ffb347", 26, 130);
  }

  recallToChalk() {
    const mark = this.chalkMarks[this.chalkMarks.length - 1];
    if (!mark) { this.say("No chalk mark to recall to. Space drops one."); return; }
    this.burst(this.player.x, this.player.y, "#e8f6f2", 18, 90);
    this.player.x = mark.x;
    this.player.y = mark.y;
    this.route = [];
    this.floodLeft = Math.max(1, this.floodLeft - RECALL_SECONDS);
    this.revealAround(this.player.x, this.player.y, LANTERN_TILES);
    sfx.recall();
    this.say(`Recalled to chalk ${mark.n}. The flood took ${RECALL_SECONDS}s for the shortcut.`);
  }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 24,
        life: 0.55 + Math.random() * 0.5, age: 0, color, r: 1.6 + Math.random() * 2.4,
      });
    }
  }

  floatText(x, y, text, color = "#ffd97a") {
    this.floaters.push({ x, y, text, color, age: 0 });
  }

  moveAxis(dx, dy, dt) {
    const p = this.player;
    const tryMove = (nx, ny) => {
      const corners = [
        [nx - PLAYER_R, ny - PLAYER_R], [nx + PLAYER_R, ny - PLAYER_R],
        [nx - PLAYER_R, ny + PLAYER_R], [nx + PLAYER_R, ny + PLAYER_R],
      ];
      return corners.every(([cx, cy]) => !this.isSolid(Math.floor(cx / TILE), Math.floor(cy / TILE)));
    };
    let bumped = false;
    if (dx !== 0) {
      if (tryMove(p.x + dx * dt, p.y)) p.x += dx * dt;
      else { // slide to the wall face instead of sticking short of it
        const edge = dx > 0
          ? (Math.floor((p.x + PLAYER_R) / TILE) + 1) * TILE - PLAYER_R - 0.01
          : Math.floor((p.x - PLAYER_R) / TILE) * TILE + PLAYER_R + 0.01;
        if (tryMove(edge, p.y)) p.x = edge;
        bumped = true;
      }
    }
    if (dy !== 0) {
      if (tryMove(p.x, p.y + dy * dt)) p.y += dy * dt;
      else {
        const edge = dy > 0
          ? (Math.floor((p.y + PLAYER_R) / TILE) + 1) * TILE - PLAYER_R - 0.01
          : Math.floor((p.y - PLAYER_R) / TILE) * TILE + PLAYER_R + 0.01;
        if (tryMove(p.x, edge)) p.y = edge;
        bumped = true;
      }
    }
    return bumped;
  }

  update(dt, input) {
    this.updateFx(dt);
    if (this.state !== "play") return;
    this.elapsed += dt;
    this.floodLeft -= dt;
    if (this.floodLeft <= 30 && !this.floodWarned) {
      this.floodWarned = true;
      sfx.floodWarn();
      this.say("The flood is rising — 30 seconds to the gate!", 4);
    }
    if (this.floodLeft <= 0) return this.drown();

    const axis = input.axis();
    const sprint = input.sprinting() && this.stamina > 0.02 && axis.moving;
    if (sprint) this.stamina = Math.max(0, this.stamina - dt * 0.34);
    else this.stamina = Math.min(1, this.stamina + dt * 0.22);
    const speed = sprint ? SPRINT_SPEED : WALK_SPEED;

    let vx = 0, vy = 0;
    if (axis.moving) {
      this.route = [];
      vx = axis.x * speed;
      vy = axis.y * speed;
    } else if (this.route.length) {
      const [tx, ty] = this.route[0];
      const gx = tileCenter(tx), gy = tileCenter(ty);
      const dx = gx - this.player.x, dy = gy - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d < 4) this.route.shift();
      else { vx = (dx / d) * speed; vy = (dy / d) * speed; }
    }
    const bumped = this.moveAxis(vx, vy, dt);
    if (bumped && (vx || vy) && Math.random() < dt * 2) sfx.bump();
    this.player.vx = vx; this.player.vy = vy;
    if (vx !== 0) this.player.face = Math.sign(vx);
    const moving = Math.hypot(vx, vy) > 1;
    if (moving) {
      this.player.walkPhase += dt * (sprint ? 13 : 9.5);
      this.player.stepAcc += Math.hypot(vx, vy) * dt;
      if (this.player.stepAcc > TILE * 0.92) {
        this.player.stepAcc = 0;
        this.steps += 1;
        const [tx, ty] = this.playerTile();
        const cellX = Math.floor(tx / 2), cellY = Math.floor(ty / 2);
        sfx.step(this.maze.degree(cellX, cellY) === 1);
      }
    }

    const tile = this.playerTile();
    if (tile[0] !== this.lastTile[0] || tile[1] !== this.lastTile[1]) {
      this.lastTile = tile;
      this.trail.push({ x: this.player.x, y: this.player.y });
      if (this.trail.length > 220) this.trail.shift();
    }
    this.revealAround(this.player.x, this.player.y, LANTERN_TILES);
    for (const flare of this.flareLights) {
      if (this.elapsed < flare.until) this.revealAround(flare.x, flare.y, FLARE_TILES);
    }
    this.flareLights = this.flareLights.filter((f) => this.elapsed < f.until);

    this.collect();
    this.updateWisps(dt);
    this.checkGate();
    this.score = this.computeScore();
  }

  collect() {
    const near = (item) => !item.taken
      && Math.hypot(item.x - this.player.x, item.y - this.player.y) < TILE * 0.62;
    for (const key of this.keys) {
      if (!near(key)) continue;
      key.taken = true;
      this.keysHeld += 1;
      sfx.key();
      this.burst(key.x, key.y, "#ffd97a", 30, 150);
      this.floatText(key.x, key.y - 26, `SUN-KEY ${this.keysHeld}/${this.spec.keys}`);
      this.say(this.keysHeld >= this.spec.keys
        ? "Every sun-key found — the golden gate stands open. Run!"
        : `Sun-key ${this.keysHeld} of ${this.spec.keys}. The gate still sleeps.`);
      if (this.keysHeld >= this.spec.keys) sfx.gateOpen();
    }
    for (const relic of this.relics) {
      if (!near(relic)) continue;
      relic.taken = true;
      this.relicsHeld += 1;
      this.floodLeft += 6;
      sfx.relic();
      this.burst(relic.x, relic.y, "#7be8c9", 20, 110);
      this.floatText(relic.x, relic.y - 24, "RELIC +6s", "#7be8c9");
    }
    for (const item of this.pickups) {
      if (!near(item)) continue;
      item.taken = true;
      if (item.kind === "heart") {
        this.hearts = Math.min(5, this.hearts + 1);
        sfx.heart();
        this.floatText(item.x, item.y - 24, "+1 HEART", "#ff8fa3");
      } else {
        this.flares += 1;
        sfx.relic();
        this.floatText(item.x, item.y - 24, "+1 FLARE", "#ffb347");
      }
      this.burst(item.x, item.y, "#ffffff", 16, 90);
    }
  }

  updateWisps(dt) {
    const [ptx, pty] = this.playerTile();
    for (const wisp of this.wisps) {
      wisp.phase += dt * 3;
      wisp.repath -= dt;
      const gx = tileCenter(wisp.nextX), gy = tileCenter(wisp.nextY);
      const dx = gx - wisp.x, dy = gy - wisp.y;
      const d = Math.hypot(dx, dy);
      const speed = this.spec.wispSpeed * (wisp.hunting ? 1.28 : 0.82);
      if (d < 3) {
        wisp.tileX = wisp.nextX; wisp.tileY = wisp.nextY;
        const distToPlayer = tileDistances(this.grid, ptx, pty);
        const here = distToPlayer[wisp.tileY * this.grid.tilesX + wisp.tileX];
        wisp.hunting = here >= 0 && here <= 11;
        let options = DIRS
          .map((dir) => [wisp.tileX + dir.dx, wisp.tileY + dir.dy])
          .filter(([x, y]) => !this.isSolid(x, y));
        if (wisp.hunting && options.length) {
          options.sort((a, b) =>
            distToPlayer[a[1] * this.grid.tilesX + a[0]] - distToPlayer[b[1] * this.grid.tilesX + b[0]]);
          // Mostly the shortest corridor, sometimes the second — a hunter
          // you can read, but never quite trust.
          const choice = options.length > 1 && Math.random() < 0.22 ? options[1] : options[0];
          [wisp.nextX, wisp.nextY] = choice;
        } else if (options.length) {
          const forward = options.filter(([x, y]) => !(x === wisp.prevX && y === wisp.prevY));
          const choice = (forward.length ? forward : options)[Math.floor(Math.random() * (forward.length || options.length))];
          [wisp.nextX, wisp.nextY] = choice;
        }
        wisp.prevX = wisp.tileX; wisp.prevY = wisp.tileY;
      } else {
        wisp.x += (dx / d) * speed * dt;
        wisp.y += (dy / d) * speed * dt;
      }
      const touch = Math.hypot(wisp.x - this.player.x, wisp.y - this.player.y);
      if (touch < TILE * 0.66 && performance.now() / 1000 > this.player.hurtUntil) {
        this.player.hurtUntil = performance.now() / 1000 + 1.6;
        this.hearts -= 1;
        this.floodLeft = Math.max(1, this.floodLeft - WISP_TOUCH_SECONDS);
        sfx.wisp();
        this.burst(this.player.x, this.player.y, "#b18cff", 26, 160);
        this.floatText(this.player.x, this.player.y - 30, `WISP! −${WISP_TOUCH_SECONDS}s`, "#cdb2ff");
        this.say(`A wisp drank your lantern-light. −${WISP_TOUCH_SECONDS}s flood, −1 heart.`);
        // Knock the explorer back down the corridor they came from.
        const away = Math.atan2(this.player.y - wisp.y, this.player.x - wisp.x);
        this.moveAxis(Math.cos(away) * 420, Math.sin(away) * 420, 0.09);
        if (this.hearts <= 0) return this.drown("The wisps took the last of your light.");
      }
    }
  }

  checkGate() {
    const d = Math.hypot(this.gate.x - this.player.x, this.gate.y - this.player.y);
    if (d > TILE * 0.72) return;
    if (this.keysHeld < this.spec.keys) {
      if (!this.gateAnnounced) {
        this.gateAnnounced = true;
        sfx.gateLocked();
        this.say(`The golden gate needs ${this.spec.keys - this.keysHeld} more sun-key(s). Dead ends hide them.`);
      }
      return;
    }
    this.state = "won";
    this.score = this.computeScore() + 500 + Math.round(this.floodLeft) * 4;
    this.rank = rankFor(this.mappedShare(), this.elapsed, this.spec.parSeconds);
    const runTotal = this.totalScore + this.score;
    if (runTotal > this.best) {
      this.best = runTotal;
      localStorage.setItem("lanternfall-best", String(runTotal));
    }
    sfx.win();
    this.burst(this.gate.x, this.gate.y, "#ffd97a", 70, 220);
  }

  drown(reason = "The flood took the maze, and you with it.") {
    this.state = "lost";
    this.loseReason = reason;
    this.score = this.computeScore();
    sfx.lose();
  }

  computeScore() {
    return Math.round(
      this.keysHeld * 300
      + this.relicsHeld * 150
      + this.mappedShare() * 600
      + Math.max(0, this.spec.parSeconds - this.elapsed) * 3,
    );
  }

  updateFx(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 130 * dt;
      p.vx *= 0.96;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const f of this.floaters) { f.age += dt; f.y -= 34 * dt; }
    this.floaters = this.floaters.filter((f) => f.age < 1.5);
  }
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function formatElapsed(seconds) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${Math.floor((seconds % 1) * 10)}`;
}
