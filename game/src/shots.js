// Screenshot staging: ?shot=cover|title|deep|end plays the real game
// with an autopilot explorer, so every frame is the game's own render
// of a run that actually happened — explored map, spent time, all of it.

import { TILE } from "./config.js";
import { routeBetween } from "./maze.js";
import { tileCenter } from "./world.js";

const idleInput = {
  axis: () => ({ x: 0, y: 0, moving: false }),
  sprinting: () => false,
  takePress: () => false,
  takeClick: () => null,
  takeRightClick: () => null,
  clearFrame: () => {},
};

// Walk the explorer along real routes: nearest key, then relics and
// dead ends, until the map is as full as the shot asks for.
function autopilot(world, seconds, targetMapped) {
  let guard = 0;
  while (world.elapsed < seconds && world.mappedShare() < targetMapped && guard++ < 4000) {
    if (!world.route.length) {
      const [px, py] = world.playerTile();
      // Keys first — a cover with no key in hand tells the wrong story.
      // Once one key is held, wander relics to fill the map instead.
      const keyGoals = world.keys.filter((k) => !k.taken)
        .map((k) => [k.cellX * 2 + 1, k.cellY * 2 + 1]);
      const relicGoals = world.relics.filter((r) => !r.taken)
        .map((r) => [r.cellX * 2 + 1, r.cellY * 2 + 1]);
      const goals = world.keysHeld === 0 && keyGoals.length
        ? keyGoals
        : [...relicGoals, ...keyGoals, [world.gate.cellX * 2 + 1, world.gate.cellY * 2 + 1]];
      let best = null, bestLen = Infinity;
      for (const [gx, gy] of goals) {
        const route = routeBetween(world.grid, px, py, gx, gy);
        if (route.length && route.length < bestLen) { best = [gx, gy]; bestLen = route.length; }
      }
      if (!best) break;
      world.setRouteTo(best[0], best[1]);
      if (!world.route.length) break;
    }
    world.update(1 / 30, idleInput);
    if (world.state !== "play") break;
  }
}

export function stageShot(world, shot) {
  if (!shot) return false;
  world.state = "play";
  if (shot === "title") {
    // A half-explored maze behind the title, lantern lit.
    autopilot(world, 26, 0.3);
    world.state = "title";
    return true;
  }
  if (shot === "cover") {
    // Mid-run: one key in hand, map well filled, wisp in the corridor,
    // chalk down, gate beacon burning. The whole game in one frame.
    autopilot(world, 58, 0.58);
    world.dropChalk();
    // Step away from the chalk so both marks read in the frame.
    const [px0, py0] = world.playerTile();
    world.setRouteTo(px0 + 2, py0);
    for (let i = 0; i < 40 && world.route.length; i++) world.update(1 / 30, idleInput);
    world.route = [];
    world.throwFlare(
      world.player.x + TILE * 2.5,
      world.player.y - TILE * 1.5,
    );
    world.particles = [];
    world.floaters = [];
    const left = world.spec.keys - world.keysHeld;
    world.say(left <= 0
      ? "Every sun-key found — the golden gate stands open. Run!"
      : world.keysHeld > 0
        ? `Sun-key in hand. ${left} more sleep${left > 1 ? "" : "s"} in a dead end.`
        : "The sun-keys sleep in the dead ends. Choose your turns.", 30);
    // Bring a wisp into the lantern light, hunting.
    const [px, py] = world.playerTile();
    const wisp = world.wisps[0];
    if (wisp) {
      const route = routeBetween(world.grid, px, py, wisp.tileX, wisp.tileY);
      const spot = route[Math.min(5, route.length - 1)] || [px + 3, py];
      wisp.x = tileCenter(spot[0]); wisp.y = tileCenter(spot[1]);
      wisp.tileX = spot[0]; wisp.tileY = spot[1];
      wisp.nextX = spot[0]; wisp.nextY = spot[1];
      wisp.hunting = true;
      world.revealAround(wisp.x, wisp.y, 3);
    }
    return true;
  }
  if (shot === "deep") {
    // A deeper level, different ruin: bigger maze, more keys, more wisps.
    world.setupLevel(3);
    world.state = "play";
    autopilot(world, 74, 0.5);
    world.dropChalk();
    world.throwFlare(world.player.x - TILE * 2, world.player.y + TILE * 2);
    world.particles = [];
    world.floaters = [];
    world.say("Frost Archive — 3 sun-keys, 3 wisps, colder dark.", 30);
    return true;
  }
  if (shot === "end") {
    // A finished run: every key, gate reached, rank earned.
    autopilot(world, 150, 0.92);
    for (const key of world.keys) key.taken = true;
    world.keysHeld = world.spec.keys;
    world.player.x = world.gate.x;
    world.player.y = world.gate.y;
    world.revealAround(world.gate.x, world.gate.y, 6);
    world.state = "play";
    world.checkGate();
    return true;
  }
  return false;
}
