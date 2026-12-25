# Agent Diorama: how an agent changes the map

The user switched this on in Settings. Work only with the files in this folder. The program looks every 2 seconds.

| File | What it is |
| --- | --- |
| `current.json` | The map on screen now. Read it first. |
| `catalog.json` | Every item type you may use, with name and size in metres. |
| `preview.png` | Top view of every floor with item names and a grid in metres. |
| `edit.json` | **You write this.** The whole new map. |
| `result.json` | The answer: `ok` and a `message`. |

## Steps
1. Read `current.json`, `catalog.json` and `preview.png`.
2. Copy `current.json`, make your change, save it here as `edit.json`. Always send the whole map.
3. Wait about 5 seconds, then read `result.json`. If `ok` is false, the old map stays: fix what `message` says.
   No `result.json` after 10 seconds? The program is closed, or the user has Settings, the editor or a close view open. Leave `edit.json` there and wait.
4. When `ok` is true, wait about 20 seconds, then look at the new `preview.png` and check your work.

To undo the last change, write `edit.json` with exactly `{"format":"agent-diorama-undo"}`.

## Rules
- Coordinates are metres from the middle of a floor. `x` goes right, `z` goes to the front (down in the picture). `r` is degrees; at `r: 0` a piece faces the front.
- Keep items inside `shell.w` x `shell.d`. On maps with 2 or more floors the lift is at the right edge around `z = 0`: keep 1.5 m free in front of it.
- `floors[0]` is the ground floor. At most 8 floors, 500 items and 30 rooms per floor.
- Item: `{"id":"k1","t":"kitchen","x":3,"z":-2,"r":0}`. Optional: `c` colour number, `v` variant, `w`, `d`, `y`. Give new items a new `id`.
- Room (a floor area): `{"id":"r9","name":"Kitchen","x":0,"z":0,"w":4,"d":3,"mat":"large_grey_tiles","color":15263200}`.
- Only these fields. A file with anything else is refused. No code, no web addresses, no file paths.

## Example: "add a kitchen" / "เพิ่มครัว"
Find a free corner in `preview.png`. Add a room with tiles, then `kitchen` (2.6 m wide) against a wall, `fridge` next to it, and a `table-high` in front. Do not put pieces on top of other pieces.
