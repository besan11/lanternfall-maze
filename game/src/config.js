// LANTERNFALL tuning: canvas layout, level curve, and the four ruin themes.
// Every number the run is judged by (time, steps, mapped share) is measured
// in world.js; this file only says how big and how hard each depth is.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const PANEL_X = 944;          // right-hand cartographer's panel starts here
export const TILE = 34;              // one maze tile, in screen pixels
export const PLAYER_R = 11;          // explorer collision radius, pixels
export const WALK_SPEED = 196;       // pixels per second
export const SPRINT_SPEED = 292;
export const LANTERN_TILES = 4.6;    // how far the lantern light reaches
export const FLARE_TILES = 7.5;      // a thrown flare lights this much maze
export const FLARE_SECONDS = 7;
export const WISP_TOUCH_SECONDS = 6; // a wisp touch steals this much flood time
export const RECALL_SECONDS = 5;     // chalk recall costs this much flood time

export const THEMES = [
  {
    name: "Sunken Temple", depth: "DEPTH I",
    floor: "#477a72", floorAlt: "#3f7068", wall: "#17454e", wallTop: "#2b7d84",
    wallEdge: "#0a2129", moss: "#3fae7a", glow: "#ffc456", water: "#1b6f8e",
    ink: "#e8f6f2", dim: "#7fb3ad", accent: "#ffd97a",
  },
  {
    name: "Ember Vault", depth: "DEPTH II",
    floor: "#7a4a30", floorAlt: "#6e4230", wall: "#4a2415", wallTop: "#96502c",
    wallEdge: "#1d0d07", moss: "#e08a3c", glow: "#ffb347", water: "#b33a1e",
    ink: "#fbeee2", dim: "#c99a7a", accent: "#ffcf7a",
  },
  {
    name: "Frost Archive", depth: "DEPTH III",
    floor: "#4a648c", floorAlt: "#425c84", wall: "#22385c", wallTop: "#4a72ad",
    wallEdge: "#0a1322", moss: "#8fd4e8", glow: "#ffe9a8", water: "#2c6fb8",
    ink: "#eef4ff", dim: "#93aed4", accent: "#ffe9a8",
  },
  {
    name: "Verdant Ruin", depth: "DEPTH IV",
    floor: "#4a7a4e", floorAlt: "#426f46", wall: "#214a2a", wallTop: "#448a4e",
    wallEdge: "#0a1c0f", moss: "#9be15d", glow: "#ffd97a", water: "#2e8e6f",
    ink: "#effbe8", dim: "#9cc493", accent: "#ffe08a",
  },
];

// Level curve: the maze grows, keys multiply, wisps quicken, flood tightens.
// Harder for a reason each time — size, locks, hunters, and clock together.
export function levelSpec(level) {
  const n = level - 1;
  return {
    level,
    cellsX: Math.min(15 + n * 3, 33),
    cellsY: Math.min(11 + n * 2, 25),
    keys: Math.min(2 + Math.floor(n / 2), 5),
    wisps: Math.min(1 + n, 7),
    wispSpeed: 74 + n * 9,                 // pixels per second
    relics: 5 + n,
    floodSeconds: Math.max(210 - n * 12, 120),
    parSeconds: 75 + n * 25,
    flares: Math.max(4 - Math.floor(n / 2), 2),
    chalk: 6,
    braid: 0.16 + Math.min(n * 0.02, 0.1), // share of dead ends opened into loops
  };
}

export const RANK_LINES = [
  [0.95, "S", "Cartographer of the deep"],
  [0.8, "A", "Lantern-bearer"],
  [0.6, "B", "Sure-footed"],
  [0.4, "C", "Out, at least"],
  [0, "D", "The flood remembers you"],
];

export function rankFor(mappedShare, seconds, parSeconds) {
  const speedBonus = seconds <= parSeconds ? 0.12 : seconds <= parSeconds * 1.6 ? 0.05 : 0;
  const score = mappedShare + speedBonus;
  for (const [floor, letter, line] of RANK_LINES) {
    if (score >= floor) return { letter, line, score };
  }
  return { letter: "D", line: RANK_LINES.at(-1)[2], score };
}
