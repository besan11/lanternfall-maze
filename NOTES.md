# LANTERNFALL — design notes

## The loop in one sentence
Explore a lantern-lit maze whose map fills as you go, pay flood-time for the
dead ends that hide the sun-keys, then run the golden gate before the water.

## How the four completeness proofs show in one frame
- **A maze you can see** — raised stone walls, lit corridors, unexplored
  stone as dim silhouette; the whole 15×11-cell maze is one camera pan.
- **A way out marked and worth finding** — the golden gate carries a light
  beacon, a key counter on its sun disc, an edge compass with tile distance,
  and a diamond on the map. It is locked: the keys are the game.
- **A map that fills as you go** — the panel map inks explored cells with
  their real walls, counts cells (96/165 on the cover), and marks seen keys,
  relics, chalk, gate, and explorer.
- **A run timed and counted** — TIME, FLOOD IN, STEPS, MAPPED %, SCORE, PAR
  on the panel; the end screen replays all of them with a rank.

## Depth, honestly
- Mazes are carved (recursive backtracker) then braided, so loops exist and
  wisps can cut you off. Keys/relics sit in measured dead ends far from the
  start — placement is by BFS distance, not decoration.
- Tools change the route: click-to-route pathfinding, chalk + recall
  (−5s flood), flares that reveal and ink the map, sprint with stamina.
- A wrong turn costs flood-time; a wisp touch costs 6s and a heart;
  relics refund 6s. The clock is the health bar.
- Levels scale size, keys (2→5), wisps (1→7, faster), flood tightness,
  and braid share, across four themed ruins.

## Feel
- Instant movement with wall sliding, lantern swing, walk bob, footstep
  echoes that dull in a dead end (you can hear one coming), bump thuds,
  key/relic/gate chimes — all synthesised, no audio files.
- The finish lands: gate light, particle burst, rank letter, full stats.

## Known limits
- Wisp hunting is greedy BFS with a 22% second-choice wobble — readable,
  not brilliant. That is deliberate: a perfect hunter in a corridor maze
  is a wall, not an opponent.
- Lantern reveal uses straight-line checks, so light bends around one
  corner generously. It favours the map filling satisfyingly over strict
  line-of-sight simulation.
- One explorer, no multiplayer, no saved campaign beyond best score.

## Structure
`game/src/` splits one job per file: config (tuning/themes), rng (seeded),
maze (carve/braid/BFS/placement), world (run rules), render (maze light),
hud (panel/map/screens), input, audio, shots (screenshot staging), main.
Screenshots are real renders of autopilot runs (`?shot=cover|title|deep|end`),
never edited.
