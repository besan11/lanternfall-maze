// Keyboard and mouse, translated into intentions the world understands.
// WASD/arrows walk, Shift sprints, Space chalks, F flares, R recalls,
// M mutes, P pauses, Enter confirms. Clicking the maze sets a route;
// clicking a panel button presses it. Right-click throws a flare there.

export function createInput(canvas, panelX) {
  const held = new Set();
  const pressed = new Set();
  let click = null;
  let rightClick = null;

  const keyName = (e) => {
    const k = e.key.toLowerCase();
    if (k === "arrowup") return "w";
    if (k === "arrowdown") return "s";
    if (k === "arrowleft") return "a";
    if (k === "arrowright") return "d";
    if (k === " ") return "space";
    return k;
  };

  window.addEventListener("keydown", (e) => {
    const name = keyName(e);
    if (["w", "a", "s", "d", "space"].includes(name)) e.preventDefault();
    if (!held.has(name)) pressed.add(name);
    held.add(name);
  });
  window.addEventListener("keyup", (e) => held.delete(keyName(e)));
  window.addEventListener("blur", () => held.clear());

  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener("mousedown", (e) => {
    const p = toCanvas(e);
    if (e.button === 2) rightClick = p;
    else click = p;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  return {
    axis() {
      let x = 0, y = 0;
      if (held.has("a")) x -= 1;
      if (held.has("d")) x += 1;
      if (held.has("w")) y -= 1;
      if (held.has("s")) y += 1;
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, moving: x !== 0 || y !== 0 };
    },
    sprinting: () => held.has("shift"),
    takePress(name) {
      if (!pressed.has(name)) return false;
      pressed.delete(name);
      return true;
    },
    takeClick() { const c = click; click = null; return c; },
    takeRightClick() { const c = rightClick; rightClick = null; return c; },
    panelX,
    clearFrame() { pressed.clear(); },
  };
}
