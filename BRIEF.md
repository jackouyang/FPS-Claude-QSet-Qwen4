# Prism Range

Build an original browser first-person practice range with abstract geometric targets. Use Canvas and vanilla JavaScript. It must run on localhost without an npm install or external network assets. Preserve the HTML control IDs and the pure module contracts listed below.

| Task | Acceptance |
| --- | --- |
| Movement | WASD follows the player's heading. Diagonal speed is normalized. Walls keep the player inside the room. Pointer lock enables mouse look. |
| View | A first-person view shows walls, depth cues, active geometric targets, and a center crosshair. The range is playable at both desktop and narrower widths. |
| Hits and score | A click while playing hits the nearest active target under the crosshair. Misses, walls, and inactive targets do not score. Update the HUD after a hit. |
| Restart | The restart control resets player, targets and score. Esc releases pointer lock and the game supports entering again. |

`core.mjs` exports `ROOM`, `createState`, `updatePlayer(state, {forward, strafe}, seconds, lookDelta)`, `shoot(state)`, and `restart(state)`. Inputs default to zero. Positive strafe moves toward angle + π/2. Angles are radians, lookDelta is a rotation in radians, and wall bounds include the player radius. `updatePlayer`, `shoot`, and `restart` preserve input state. `shoot` returns `{state, hit}` with `hit` the target ID or `null`. The room and target fixture in the starter are authoritative for automated tests.

Use `worker_status` to verify the Qwen4 worker. Delegate all four tasks individually to `ask_local_model`. Ask for short code or a patch, apply relevant parts, and judge them against this brief. If a proposed solution fails, you may send the failure back once for that task. Use at most eight generation calls total. You may fix remaining issues yourself after worker review. Leave the acceptance tests and brief unchanged.

Before finishing, run `node --test acceptance.test.mjs` and write `handoff.json` containing an array named `tasks`. Each task entry has `name`, `workerCalls`, `firstPass` (true or false), `selfFix` (a short explanation or an empty string), and `verification`. Report the results in the final reply.
