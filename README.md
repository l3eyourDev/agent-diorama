# Agent Diorama

**See your OpenBot agents work in a tiny 3D building that you design.** [อ่านภาษาไทย](README.th.md)

![An office tower with demo agents](docs/tower-day.jpg)

Each agent in your own OpenBot becomes a small person. They sit down when they work, rest when they are free, and walk (or take the lift) to a teammate to hand over a task. You choose the building, the rooms, the furniture and how everybody looks.

> **Unofficial.** This is a fan-made companion for OpenBot. It is not made, checked or supported by the makers of OpenBot. All pictures here show the built-in demo office with made-up agents.

| | |
|---|---|
| ![The cafe at night](docs/cafe-night.jpg) | ![One-floor open office](docs/open.jpg) |
| ![Home studio](docs/studio.jpg) | ![Map settings](docs/settings-map.jpg) |

## Install (Windows 11)

1. Install and start [OpenBot](https://github.com/openbot-hub/openbot) at least once, on the same PC.
2. Download `Agent Diorama_x.y.z_x64-setup.exe` from the **Releases** page of this repository and run it. It needs no administrator rights.
3. Open **Agent Diorama**. It finds your OpenBot data by itself, and your teams move in.

**Windows shows a blue "Windows protected your PC" box?** The installer has no paid certificate, so Windows does not know it. If you got the file from this repository and trust it, choose **More info**, then **Run anyway**. If you do not want that, build it yourself (see below).

No OpenBot on this PC? You still get the demo office to play with.

## Make it yours

Everything is done with the mouse, in the app. **Settings** and **Decorate** are at the top.

| You want to | Go to |
|---|---|
| Change the whole map (office tower, one-floor open office, cafe, home studio) | Settings > Map and building > *Use this map* |
| Add, copy, move, rename or delete floors, change size, roof, windows, walls, surroundings, the sign | Settings > Map and building |
| Add, move, turn, copy or delete furniture | *Decorate* > Furniture |
| Change floor and wall materials or colours | *Decorate* > Floor and walls |
| Add, resize or rename rooms | *Decorate* > Rooms |
| Change the look, seat, floor or shown name of one agent, or hide the agent | Click the person, or their face at the bottom |
| Choose who sits at a desk or chair, or swap two agents | Click the desk, chair or standing spot |
| Change many agents at once, or the floor of a whole team | Settings > People and seats |
| Day, night or the clock of the PC, light or pretty picture, English (the first choice) or Thai | Settings > General |
| Go back to how a floor or a map was | *Reset this floor* / *Reset to template* |
| Share a map | Settings > Map and building > *Export map* / *Import map* |
| Move everything to another PC | Settings > Backup and share |

### Click a person, or click a spot

![The card of a person, with the looks](docs/person.jpg)

- **Click a person** in the picture, or their face at the bottom. A small card opens next to them. *Look* shows all 35 characters as pictures, with a filter for women and men. The person changes at once.
- **Then click a spot.** Choose *Seat* on the card. Free spots get a green ring and taken spots get an orange ring. Click a free one to move there. Click a taken one and the two agents swap. To use another floor, click the floor in the list first.
- **Or start with the spot.** Click a desk, chair or standing spot. You see who sits there. Then choose a face.
- Every change is saved at once. Use *Undo*, or `Ctrl+Z`, to go back.

| | |
|---|---|
| ![Choose a spot for a person](docs/seat.jpg) | ![Choose a person for a spot](docs/spot.jpg) |

**Keys in Decorate:** drag moves, `R` turns, `Ctrl+D` copies, `Delete` removes, `Ctrl+Z` / `Ctrl+Y` undo and redo, hold `Alt` to place freely, right-drag moves the view.

**Sharing:** an exported *map* holds the building, rooms and furniture, and the names that you typed for them. An exported *setup* also holds the names and ids of your agents: keep that one for yourself.

![Decorating a floor](docs/decorate.jpg)

## Privacy

- **Reads only.** Your OpenBot database is opened read-only. The app never changes it.
- **Stays on your PC.** The app has no code that goes online, its page is blocked from the internet, it opens no network port and it collects nothing.
- **One thing we cannot switch off.** The window is drawn by Microsoft Edge WebView2, a part of Windows. In our tests that part opened one encrypted connection to a Microsoft server a few seconds after start. We could not see what it carries. If you want none at all, block `msedgewebview2.exe` in your firewall. That also affects other apps that use WebView2.
- **Texts are off at first.** You see who works and who hands over to whom, but not what was written. You can turn texts on in Settings > General. Then known kinds of passwords and tokens are masked. No mask can know every secret, so think before you share your screen.
- **Agents you hide** never reach the picture: no name, no text, no handoffs.
- **For screenshots,** turn on *Show demo data* in Settings > General.

Your settings are plain JSON files in `%APPDATA%\app.agentdiorama.desktop` (Settings > OpenBot data > *Open the data folder of this app*).

## Furniture packs

A pack is a ZIP (or a folder) with your own GLB models and one `manifest.json`. See [`examples/sample-pack`](examples/sample-pack).

```json
{
  "format": "agent-diorama-pack",
  "version": 1,
  "id": "my-pack",
  "name": { "en": "My pack", "th": "แพ็กของฉัน" },
  "author": "Your name",
  "license": "CC0-1.0",
  "items": [
    { "id": "round-stool", "file": "round-stool.glb", "name": { "en": "Round stool", "th": "สตูลกลม" },
      "category": "seat", "seats": [{ "x": 0, "z": 0, "ry": 0, "kind": "sit" }] }
  ]
}
```

1. Make the models in metres, standing on the ground, facing +Z. Save them as `.glb` with the pictures inside.
2. Put the files and `manifest.json` in one ZIP.
3. Settings > Packs > *Install a pack from a ZIP file*. The pieces are now in *Decorate* > Furniture > Packs.

| Field | Meaning |
|---|---|
| `category` | `work`, `seat`, `table`, `storage`, `plant`, `light`, `wall`, `food` or `decor` |
| `size` | `[width, height, depth]` in metres, if the model should be made to fit |
| `scale`, `turn`, `y` | Size factor, turn in degrees, height above the floor |
| `solid` | `false` lets people walk through it (a carpet, for example) |
| `wall` | `true` puts it on the wall |
| `seats` | Places for people: `x`, `z` in metres, `ry` in degrees, `kind` is `sit`, `work` or `stand` |

**Safety:** a pack is data only. The app takes only `.glb` files, `manifest.json` and licence or readme texts, and refuses anything else, such as scripts and paths that point outside the pack. Limits: 25 MB a model, 150 MB and 100 pieces a pack, 300,000 triangles a model, pictures up to 4096 px. Only share models that you may share.

## Light on your PC

The picture slows down when nothing happens, and stops when the mouse is still for a while, when another window is in front, or when it is minimised. *Light mode* is on at first. *Pretty mode* adds soft shadows and needs about three times the graphics memory.

## Limits

- Tested on Windows 11 only. Windows 10 was not tried. The code has no Windows-only parts in the data layer, but macOS and Linux were never tried.
- It needs a graphics card with WebGL 2. Without one you see a list instead of the 3D picture.
- It reads OpenBot's own database, whose format may change with any OpenBot update. The app then says what is missing and shows the demo office until there is a new version of this app.
- An agent has one of 35 looks. The first look is picked by the app and does not know who your agent is, so choose another one on the card. Packs add furniture, not people. A whole map is shared with *Export map*. If it uses pieces from a pack, share the pack too.
- Only one window opens. If you start the app again, the open window comes to the front.
- There is no automatic update. Get new versions from the Releases page.

## Build it yourself

You need [Rust](https://rustup.rs), [Node.js 20+](https://nodejs.org) and the Visual Studio Build Tools with "Desktop development with C++".

```sh
npm install
npm run build
```

The installer is in `src-tauri/target/release/bundle/nsis/`. The build folder needs about 2 GB.

- `npm run build -- --dev` makes a quick test build that reads the page from `app/`.
- `cargo test --release --lib` in `src-tauri/` tests the data layer.
- `npm run check` looks for private data before you publish. Run it before every push.
- `node tools/make-thumbs.mjs` makes the small pictures of the characters again. It needs a running test build with a debug port, see the top of the file.
- `node tools/notices.mjs` writes `THIRD_PARTY_NOTICES.md` again after a change of libraries.

| Folder | What is in it |
|---|---|
| `app/` | The page: 3D picture, settings, editor, models and textures |
| `src-tauri/` | The Rust program: window, read-only data layer, settings files, pack checks |
| `examples/` | A sample pack |
| `tools/` | Build and check scripts |

## Licence

Agent Diorama is made by **l3eyourDev**. The code is under the [MIT licence](LICENSE). Models, textures and libraries keep their own licences (CC0, MIT and similar), listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). OpenBot is a name of its owners, used here only to say what this app works with.
