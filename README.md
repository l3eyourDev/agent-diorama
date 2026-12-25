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

Everything is done with the mouse, in the app. **View**, **Walk**, **Decorate** and **Settings** are at the top.

| You want to | Go to |
|---|---|
| Change the whole map (office tower, one-floor open office, cafe, home studio, AI office) | Settings > Map and building > *Use this map* |
| Add, copy, move, rename or delete floors, change size, roof, windows, walls, surroundings, the sign | Settings > Map and building |
| Add, move, turn, copy or delete furniture | *Decorate* > Furniture |
| Change floor and wall materials or colours | *Decorate* > Floor and walls |
| Add, resize or rename rooms | *Decorate* > Rooms |
| Change the look, seat, floor or shown name of one agent, or hide the agent | Click the person, or their face at the bottom |
| Choose who sits at a desk or chair, or swap two agents | Click the desk, chair or standing spot |
| Change many agents at once, or the floor of a whole team | Settings > People and seats |
| Day, night or the clock of the PC, weather, light or pretty picture | *View* |
| Notifications, room names, agents on a break, English (the first choice) or Thai | Settings > General |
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

## Furniture that agents look after

![Work stations with the names of the agents that look after them](docs/objects.jpg)

*Decorate* has 107 kinds of things for an office or a home. 32 of them are **work stations for AI jobs**, in five groups: systems and code, video and sound, design, writing and planning, and service and office.

- **Each station can have one agent who looks after it.** The app suggests one from the words in the agent's job title. You can choose another or none: click the station.
- The owner's name is above the station. A working agent goes there, and its screens light up.
- The card of a station shows the owner and what they are doing, with a button to chat.
- **A station does no work by itself.** It only shows who does that kind of job. The screens show patterns, never real data.
- The map *AI office* has all 32 stations.

## Who needs you

![A demo agent raises a hand and waits for your OK](docs/marks.jpg)

| Mark | It comes when | It goes away when |
|---|---|---|
| **Raised hand**, yellow | An agent asked you a question, or a routine waits for your OK | You answer or cancel in OpenBot, or the agent goes on with other work |
| **Problem badge**, red | The last work failed, the usage limit is reached, or the AI service has a problem | New work goes well, the limit ends, or 24 hours have passed |

- The counters at the top show how many agents have a mark. Click one to go to that agent.
- Work that you stopped yourself is not a problem and gets no badge.
- **You answer in OpenBot.** This app has no button to answer a question or approve.
- **Windows notifications** tell you once about each new mark, also while the window is minimised. The app must be running. The text has only the name and the state. Hidden agents are never named. Notification and sound have their own switches in Settings > General, and *Send a test* tries them. If *Do not disturb* is on in Windows, the message waits in the notification centre.

## The menu on the left

![The Usage menu in the demo office](docs/usage.jpg)

| Menu | What you see |
|---|---|
| **Agents** | Everybody and their state. Click a name and the camera goes there |
| **Chat** | Write to an agent. Off at first, see below |
| **Activity** | Who gave work to whom, what is done and what failed |
| **Usage** | Tokens and cost for today, 7 days and 30 days, by agent and by model. Today is also at the top |
| **Routines** | The list, the next run and the last result. View only |
| **Skills** | Which skills each agent has loaded. View only |
| **Library** | Files that agents attached. You can open the folder. The app never starts a file |

**The cost is an estimate, not a bill.** OpenBot works it out from token prices. If you pay a monthly subscription, you do not pay this amount. Work without a known price is counted and shown as *no price*, not as zero.

Hidden agents are in none of these menus, and their tokens are not in the sums.

## Write to an agent

![Chat with a demo agent](docs/chat.jpg)

1. In this app: Settings > General > turn on *Can send messages*.
2. In OpenBot, for each agent that you want to write to: agent settings > Permissions > *Local scripts*. This app cannot do that for you, on purpose.
3. Click the person, then *Chat*. `Enter` sends, `Shift+Enter` makes a new line.

> **Read this before step 2.** When *Local scripts* is on for an agent, **any program that runs under your Windows account can give orders to that agent**, and can also accept ordinary approval requests. Do not turn it on for an agent that is signed in to important accounts, such as a bank, mail or your shop.

- A message goes out only when you press *Send* or `Enter`. The demo office never sends anything.
- When an agent waits for your answer or your OK, the app tells you to answer in OpenBot. It has no approve button.
- OpenBot takes 30 requests an hour for each agent at first. You can change that in OpenBot.
- Older messages show only when *Show task and request texts* is on.

## Focus view

![A demo agent works at night, rain on the window](docs/focus-rain.jpg)

Click a person, then **Focus**. You sit down at their desk. Everything else on the screen goes away.

| | |
|---|---|
| ![Quiet blue: fog, street lamps and a sleeping cat](docs/focus-blue.jpg) | ![Cozy winter: snow and small lights](docs/focus-winter.jpg) |

- **The person does what the agent does.** Working: types, reads, thinks, drinks. Free: leans back and stretches. Waiting for you: raises a hand and looks at you. Problem: holds the head.
- **Three scenes:** *Rainy night* (the first choice), *Quiet blue* and *Cozy winter*. The view follows no real weather.
- **Move the mouse** and small buttons come up for sound, scene and leaving. After 3 seconds they and the pointer go away.
- **The small card** at the corner shows the name, the state (working, free, waiting for you, problem), the task and the last messages. It updates by itself and is view only. The texts show only when *Show task and request texts* is on. An agent with hidden texts never shows any. `H` hides the card, and the app remembers it.
- **Keys:** `Esc` leaves and goes back to the same place in the building, `F11` fills the screen, `M` turns the sound off and on, `H` hides and shows the card.
- **Music:** nine quiet pieces by HoliznaCC0 are in the app (CC0). You can use a folder with your own music: Settings > General > *Focus view*. Rain, wind and fire are made by the app. There is sound only in this view. Music from YouTube links is also possible, see below.
- The screen of the person never shows real texts. A hidden agent cannot be opened.
- This view keeps moving while you only look at it, with at most 30 pictures a second. It stops when the window is minimised.

### Music from YouTube links

![The YouTube player and the list in the focus view](docs/focus-youtube.jpg)

*Video in the picture: Big Buck Bunny, © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).*

This is off at first. Press the music note in the focus view, or use Settings > General > *Focus view*.

1. Turn it on. Then paste one or more links from `youtube.com` or `youtu.be`, for videos or playlists.
2. Press play. You can also skip, stop and remove links. The list stays on this PC.

- **It is the official YouTube player**, always in sight, with all its own buttons. The app downloads nothing and never plays only the sound.
- **The music stops** when you minimise the window, close it or leave the focus view. Only one source plays at a time.
- **When you press play, the app connects to Google** and there can be advertisements. Google sees your internet address and which video plays. The [YouTube Terms of Service](https://www.youtube.com/t/terms) and the [Google Privacy Policy](https://policies.google.com/privacy) apply.
- Some videos do not play here, because the owner does not allow it or the video is gone. The app says so and goes on to the next one.
- YouTube is a trademark of Google LLC. Google has not made, checked or approved this app.

## Walk around yourself

![Your own character walks in the office](docs/walk.jpg)

Press *Walk* at the top. You get your own character: choose one of the 35 looks and a name.

- **Walk:** `W` `A` `S` `D` or the arrow keys, hold `Shift` to run. Or click the floor or the small map.
- **Talk:** press a face at the bottom and your character walks to that person, also to another floor. Or walk there and press `E`. The same card and chat open.
- **Use things:** press `E` near a chair, a desk or computer, the board, the coffee or water, a bookcase or a screen.
- **Lift:** stand at the lift and press `E`, or press a floor in the list.
- Drag to turn the camera, scroll to go closer. `Esc` or the same button goes back.

Your character is only a picture in this window. It is not sent anywhere, other people cannot join, and it changes nothing in OpenBot.

*Pretty mode* draws much more while you walk and works the graphics card hard. Use *Light mode* if the PC gets warm or slow.

**Free agents take breaks.** They get up for coffee, write on the board, chat and go back. Agents that work or wait for you stay where they are. Switch it off in Settings > General > *Idle agents move around*.

## Let an agent change the map

Off at first. Switch it on in Settings > General > *Let an agent change the map*. The app then keeps a folder with the map as a file, a picture of it and a short guide, and you can ask an agent that may write files on this PC "add a kitchen". The new map shows by itself.

- The file is data only. Anything else in it, such as code, an unknown piece or a web address, is refused and the old map stays.
- The old map is saved before every change. Press *Undo* in the message or in Settings to go back.
- While it is on, any program under your Windows account can write that file. It can only change the map.

## Weather

| | |
|---|---|
| ![Snow by day](docs/snow.jpg) | ![Rain by night](docs/rain-night.jpg) |

Choose *Auto weather* (the first choice), *Clear*, *Cloudy*, *Rain*, *Storm*, *Fog* or *Snow* in *View* at the top. It changes the sky and the light, by day and by night, and nothing falls inside the building. *Auto* changes every 25 minutes. The weather is made up: the app never asks the internet for the real one. There is no weather sound.

**Keys in Decorate:** drag moves, `R` turns, `Ctrl+D` copies, `Delete` removes, `Ctrl+Z` / `Ctrl+Y` undo and redo, hold `Alt` to place freely, right-drag moves the view.

**Sharing:** an exported *map* holds the building, rooms and furniture, and the names that you typed for them. An exported *setup* also holds the names and ids of your agents: keep that one for yourself.

![Decorating a floor](docs/decorate.jpg)

## Privacy

- **Reads the database only.** Your OpenBot database is opened read-only. The app never writes to it.
- **One connection, inside your PC.** When you turn on *Can send messages*, the app talks to OpenBot at `127.0.0.1`, which is this PC. It refuses every other address. With the switch off it does not connect to OpenBot at all. YouTube has its own switch. The agent itself works through OpenBot and its AI service, as always.
- **Nothing to the internet from our code, unless you play YouTube.** The page of the app is blocked from the internet, the app opens no network port and it collects nothing.
- **YouTube is off at first.** This app uses YouTube API Services (the official embedded player). When you turn it on and press play, a separate browser process connects to YouTube and other Google addresses, also for advertisements. Google and its advertisers get your internet address, the video and facts about the browser, and may set cookies. The app gives them no data from OpenBot. The player has no way to the app, your agents, your files or addresses on this PC, and it can look up only a short list of Google addresses. It forgets its cookies when it closes. The links are kept only in the settings file on this PC: remove them from the list to delete them. Read the [Google Privacy Policy](https://policies.google.com/privacy). Questions: open an issue in this repository.
- **The access key of OpenBot** is read from its file only for a request. The app never shows it, saves it or writes it to a log.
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

The picture slows down when nothing happens, and stops when the mouse is still for a while, when another window is in front, or when it is minimised. *Light mode* is on at first. *Pretty mode* adds soft shadows and needs about three times the graphics memory. Walking in *Pretty mode* puts a heavy load on the graphics card.

## Limits

- Tested on Windows 11 only. Windows 10 was not tried. The code has no Windows-only parts in the data layer, but macOS and Linux were never tried.
- It needs a graphics card with WebGL 2. Without one you see a list instead of the 3D picture, without the menu on the left.
- A chat that waits for your OK to run a command or change a file gets no raised hand: OpenBot does not write that to its database. Questions and routines that wait for you are shown.
- It reads OpenBot's own database, whose format may change with any OpenBot update. The app then says what is missing and shows the demo office until there is a new version of this app.
- An agent has one of 35 looks. The first look is picked by the app and does not know who your agent is, so choose another one on the card. Packs add furniture, not people. A whole map is shared with *Export map*. If it uses pieces from a pack, share the pack too.
- Only one window opens. If you start the app again, the open window comes to the front.
- Music from YouTube works on Windows only, needs the internet, and the window must have room for a player of at least 200 x 200.
- There is no automatic update. Get new versions from the Releases page.

## Build it yourself

You need [Rust](https://rustup.rs), [Node.js 20+](https://nodejs.org) and the Visual Studio Build Tools with "Desktop development with C++".

```sh
npm install
npm run build
```

The installer is in `src-tauri/target/release/bundle/nsis/`. The build folder needs about 2 GB.

- `npm run build -- --dev` makes a quick test build that reads the page from `app/`.
- `cargo test --release` in `src-tauri/` tests the data layer, the marks, the menus and the notification texts with a made-up database, and sending with a made-up OpenBot. Make a `--dev` build again after it.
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
