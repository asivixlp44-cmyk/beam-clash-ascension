# Beam Clash Ascension

A multiplayer clicker for the browser, built with **Three.js** and **Colyseus** for Bloxity. **Every click is a punch, and every punch is Power.**

- **Train:** punch anywhere, or on the Training Dummies for a multiplier.
- **Fight:** walk up the Stages to a boss and press Fight. A **beam clash** starts: both of you fire, the beams meet in the middle, and
  you tap as fast as you can to push yours through theirs. The more Power you have against the boss's, the harder each tap pushes.
- **Earn Wins:** every boss you beat pays Wins (x3 the first time each rebirth) and opens the gate to the next one.
- **Spend them:** on belts, Eggs and Pets, and upgrades. Then rebirth, **ascend**, and open new worlds.

The genre and the core loop follow the "+1 Power, beam battle" games on Roblox. Everything players see and hear is our own:
- the world, the Stages, the bosses and their names;
- the belts, the Pets and the Eggs;
- the sounds and the music.

**There are no in-app purchases.** Everything costs Wins (from bosses, quests and codes) or Energy ⚡ (from quests, daily tasks, gifts,
the wheel and codes).

The code is forked from Cage Crusher (the "+1 Escape The Cage" game): the same training loop, with the cages replaced by bosses and
beam clashes. Some names in the code are kept from the fork: `glove` is a belt, `wall` is a Stage (its boss and gate), `post` is a
Training Dummy, `broken` counts bosses beaten, and `gems` is Energy.

## Project layout

| Folder | What it is |
|---|---|
| `client/` | Vite + Three.js client. See the list below. |
| `server/` | Colyseus 0.18 server. See the list below. |
| `shared/` | Code used by both client and server. See the list below. |
| `tests/` | The test scripts (see Testing), the setup-page generator and the cover renderer |
| `covers/` | The two store covers (1920x1080, 800x800), rendered from the game |
| `tools/local-port.mjs` | Picks the port for `start-local.bat` |

**`client/src/`**
- `main.js`: the main game code:
  - boot and warm-up;
  - your character, punches and dummy training;
  - the bosses' gates, the beam clash (its prediction and its camera), and input;
  - other players, smoothed;
  - the network: the Boxity matchmaker, `?roomId=` joins, reconnects;
  - the QA autopilot, ad breaks and chat bubbles.
- `bloxity.js`: the one SDK wrapper. It holds the `env()` helper and covers identity, avatars, settings, lifecycle, screens, rewarded ads, leaderboards and chat.
- `world.js`: the valley (sand tiles, terraced brick cliffs), the dummy terrace, the belt pads, the Eggs and leaderboards, the Worlds and Ascend frames, the Stages' terraces and the signs.
- `gates.js`: each Stage's white block frame and glowing gate, its stage platform and red mat, its boss, its name plate and its "Stage N / Beat X to unlock!" sign.
- `bosses.js`: the bosses, built from blocks (hair, masks, three builds) with their poses: idle, charge, beam, win, down.
- `clash.js`: the beam clash on screen: its own scene (space, a glowing floor), the two beams, the ball and the lightning where they meet, and the clash HUD (bar, clock, GET READY / TAP!, TAP button).
- `gloves.js`: the belts in the shop and round the waist, plus the hands and the punch timing.
- `avatar.js` and `chars.js`: avatars, with the guard, jab, charge and beam poses.
- `pals.js`: Pets.
- `asmr.js` and `audio.js`: synthesised hits and the music.
- `ui.js`, `icons.js` and `index.html`: the HUD and the panels.

**`server/src/`**
- `PunchRoom.js`: the `gym` room. It checks punches with a token bucket and guards moves. It also handles the bosses (walls in the code), everything that can be bought, rebirths, Ascension, worlds, tasks, quests, codes and bots.
- `Clash.js`: the beam clashes, run on the server: taps through the same token bucket, the bar from the server's clock.
- `bloxity.js`: token verify, ad-reward verify, the leaderboards report and profile stats.
- `legion-room-reporter.js`: the Open Rooms directory.
- `profiles.js`: profiles, stored in MongoDB on Legion.
- `stats.js`: play stats.

**`shared/`**
- `config.js`: belts, levels, upgrades, dummies, Eggs and Pets, worlds and bosses, the beam clash (`CLASH`), Ascension, tasks, quests, codes and leaderboards.
- `knobs.js`: the Boxity event knobs.
- `world.js`: where everything stands.
- `physics.js`: moving and jumping, and the move guard.

## Run it locally

Needs Node 20 or newer. Double-click `start-local.bat`, or:

```sh
npm install          # installs client and server too
npm run build        # builds the client into client/dist
npm start            # server + game on http://localhost:3373
```

For development, run `npm run dev:server` and `npm run dev:client`, then open http://localhost:5893. The dev server injects a local `window.BLOXITY_ENV`, and the client talks to the server on port 3373. Dev builds expose `window.__qa`. With `QA=1`, the server lets the client give itself Wins, Energy, levels and the rest; this is refused on Legion.

## Gameplay

- **The punch.** Click or tap anywhere, press PUNCH, or hold to keep punching. Each punch is +Power, at once, and the arms alternate.
  A punch gives more with:
  - your belt and your Level;
  - your rebirths, your Essence and your Pets;
  - your trail and aura, your upgrades, and the world you're in.

  Every so many punches comes a **Mega Punch**, x5.
- **The valley.** You spawn in an open valley with a sand-tiled floor, walled in by terraced brick cliffs with grass and trees on top.
  The Training Dummies stand in a row on a terrace down the west side. The Belts lie on red pads along a stone platform down the east
  side. Behind the spawn are the leaderboards, with the Eggs on pedestals in front of them. The Worlds portal and the Ascend gate (white
  block frames) stand either side of the way north to the Stages.
- **Training Dummies.** Punch at a dummy, standing or walking up to it: you square up to it and every punch hits it. Stop punching
  and walk to leave.
  - **Multipliers:** Straw x1, Oak x2 (1 rebirth), Stone x4 (3), Bronze x7 (5), Jade x12 (8) and Storm x20 (12). Lava x40 costs
    120 Energy, Crystal x80 costs 400 and Golden x160 costs 1,200.
  - **Signs:** each dummy has a sign with its multiplier and what it needs.
- **The Stages.** Each world has 15 Stages running north between brick terraces. Each Stage is a great white block frame with an energy
  gate in it, and a boss on a red mat (on a stone platform with a yellow and a purple pad) in front of it. Over the frame, in big blue
  letters, is the Stage it leads to and who to beat to open it. In Green Valley
  they run from Sprout Grunt (⚡1) to Valley King (⚡41M).
  - **Fight:** walk up to a boss and press Fight (E, Y or tap the bubble). The boss's plate shows its Power. If you are far too weak,
    the game asks first.
  - **Your own gates:** everyone sees everyone, but each player opens their own gates. A gate you open stays open.
  - **TO BOSS:** warps you to the furthest boss you would beat.
- **The beam clash.** It is a scene of its own: the world goes away, and you and the boss face each other side on against deep space.
  The beams meet in a ball of energy with lightning round it. TAP! is up top; both names sit over a big bar near the bottom, with GET
  READY (then TAP! TAP! TAP!) under it, and a big TAP button with a tapping hand.
  - A short countdown, then both beams fire. Tap (click, SPACE, F, Enter, any controller button, or the TAP button) to push the bar
    your way.
  - How hard a tap pushes depends on your Power against the boss's (and on Beam Core). The boss's push grows with the clock and comes in
    surges.
  - Push the bar all the way and you win. If the boss pushes it all the way, you lose. When the 30 s run out, whoever is ahead wins.
  - The clash runs on the server: your screen moves the bar at once, and the server's count decides.
  - A win pays Wins (x3 the first time each rebirth) and opens the next gate. A loss costs nothing.
- **Belts:** 16 belts for Wins, from the Cloth Sash to the Prism Belt. Each multiplies every punch, and you wear it. Walk onto the next
  belt's pad and press E to buy it (it floats and turns over its pad), or buy it from the Belts menu. Each pad's sign shows the belt's
  name, its multiplier and its price, or OWNED / EQUIPPED.
- **Eggs and Pets:** 8 Eggs with 5 Pets each, 40 in all. They follow you and multiply every punch.
- **Upgrades** cost Wins and are kept when you rebirth:
  - Ki Focus (more Power a punch);
  - Beam Core (a harder push in a clash);
  - Swift Boots (faster running);
  - Fast Hands (Auto Clicker rate);
  - Power Core (Mega Punches sooner);
  - Victory Charm (more Wins from bosses);
  - Pet Den (team size).

  There are also trails for Wins and auras for Energy.
- **Auto Clicker:** free after 15 seconds of play. The server counts it like any other punch.
- **Rebirth**, at the Level cap (Level 10 at first, +3 with each rebirth), for Wins. At the cap the Level bar opens the Rebirth panel:
  - **You lose:** your Level (back to 1) and your Power (back to 0), and the first-win bonus comes back for every boss.
  - **You gain:** every punch counts for more for good, and the Level cap goes up.
  - **You keep:** Wins, belts, Pets, upgrades, trails, auras, Energy and the gates you opened.
  - **Auto Rebirth** (in the Rebirth panel) rebirths you by itself after a boss win, once you are at the cap with the Wins for it.
- **Ascension** (the ASCEND button or the ASCEND arch), once you have enough rebirths (4, then 3 more each time):
  - **You lose:** your rebirths, Level and Power.
  - **You gain:** Essence, about one for each rebirth traded in (more with each Ascension). Every Essence is +20% to every punch, for good.
- **Four worlds:**
  - Green Valley: green grass and blue water;
  - Frost Summit: snow and ice;
  - Magma Crater: rock and lava;
  - Star Citadel: a dark night and neon glow.

  Beat a world's last boss and the next one opens.
- **The rest:** 29 quests, 3 daily tasks, the Lucky Wheel, a 7-day daily reward, FREE playtime gifts and x2 boosts for Energy. There
  are also codes (`BEAM`, `CLASH`, `ASCEND`, `BLOXITY`, `LEGION`, `KAPOW`) and titles over your head. Chevrons on the ground point to
  what to do next.
- **Leaderboards on Bloxity:** Power (best), Wins (sum, weekly), Bosses Beaten (sum, weekly) and Rebirths (best). The server reports
  them. The valley's boards show the server's own top 10.
- **Boxity events.** Bloxity plans and runs every event: its dates, its name, the Events card on the game page, the countdown and the
  banner in the game. The game draws no event UI of its own. It only applies the values Bloxity sets for its **knobs**
  (`shared/knobs.js`):
  - rewards: `winsMultiplier`, `powerMultiplier`, `essenceMultiplier` (1–3);
  - look: `skyColor`, `fogColor`, `fogDensity`, `lightTint`, `lightIntensity`, `weather` and `timeOfDay`. A look knob at its default
    changes nothing, so each world keeps its own sky;
  - rules: `moveSpeed`, `jumpPower`, `gravity` (the server's movement checks rise with them), `bossStrength` (how hard bosses push in
    a clash) and `eggLuck` (rarer Pets likelier).

  `server/src/events.js` declares the knobs when the server starts, asks for the live values every `pollSeconds`, and the room sends
  them to every client. Off the Boxity hosting every knob stays at its default. **Knob keys are permanent:** never rename or reuse one.
- **The server decides:** every punch and tap (a token bucket of 14 a second), every clash, every purchase. Your own movement runs on
  your device and is checked by the server.

## Controls

| Action | Keyboard / mouse | Controller | Touch |
|---|---|---|---|
| Punch | Click anywhere (hold to keep punching), F, Enter | RT, LT or X | PUNCH, or tap the world |
| Move / Jump | WASD, arrows / Space | Left stick / A | The stick / JUMP |
| Use (Fight, Egg, the next belt, portal, Ascend) | E | Y | Tap the bubble |
| Tap in a beam clash | Click, Space, F, Enter, E | Any button | TAP |
| Camera | Drag, wheel | Right stick, R3 | Drag, pinch |
| To the boss / home | B / R | Y with nothing near / L3 | TO BOSS / TO TRAIN |
| Auto Clicker | L | RB | The button |
| Ascend | The ASCEND button | LB | The button |
| Panels | Z belts, J pets, U upgrades, C wheel, Q quests, G shop | D-pad to the HUD | The buttons |

P is never bound, because it opens Boxity's pause menu on CrazyGames. Esc opens the portal menu inside Boxity.

The HUD follows the reference's layout. Top left: Energy, Rebirths and Wins, one under the other. Under them: a big Shop button, then Rebirth (with how close you are, in %), Ascend (%), Pets, Rewards, Belts, Upgrades, Quests, Wheel and Worlds. Top middle: a TUTORIAL (later QUEST) banner over what to do next, and how many bosses you have beaten. Right: the free gift, then the boosts (x2 Wins, x2 Power, TO BOSS). Bottom: your Power with a flame, the multiplier, the Auto Clicker and Auto Rebirth toggles, and the Level bar.

On a portrait phone the counters sit in a row, then the Shop, then one row of Rebirth, Ascend, Pets and Rewards, and MORE (which opens the rest and shows a "!" when one of them has something to claim). The stage bar, x2 Power and the button captions are hidden in portrait to keep the screen clear. Nothing sits over the middle: messages sit low over the Power line, and the Wins and reward pop-ups come up top. In a beam clash the game's HUD steps aside for the clash's own: TAP! at the top, the bar near the bottom, and the TAP button beside it (under it on a portrait screen).

## Graphics and performance

- **Calm on purpose:** no camera shake, confetti, flying crowns, combo counter or banners over the middle of the screen. Big moments are a short toast or a pop of the bar. Floating numbers and bits are kept few, the guard has no bounce, and the bags make a short small swing.

- **Graphics pick themselves (Settings, Graphics: Auto):**
  - **At the start, from the device:** a phone always starts on Low. A PC starts on High with a gaming card (RTX, GTX 1060 and up, Radeon RX, Apple M, Arc) and 8 or more cores and 8 GB or more, on Low if it is weak (4 cores or fewer, 4 GB or less, or an old integrated chip), else on Medium.
  - **From the connection:** with Save Data on or a 2G connection it stays on Low. On 3G it also skips the live music.
  - **While playing:** if the frame rate drops, the resolution goes down first, then the quality steps down. If it holds a steady 58 FPS or more at full resolution for 30 seconds, a PC steps up once (a phone stays on Low). A step up that does not hold goes straight back, and after any step down it no longer steps up that session.
  - **Your choice wins:** picking Low, Medium or High in Settings keeps that; Auto hands it back to the game.

- **Lighting and materials:** hemisphere 1.1, ambient 0.45, sun 1.5, PCF shadows and no tone mapping. Only matte (Lambert) and unlit materials, with no reflections, environment map or post-processing.
- **Draw calls:** the gate barriers, Pets and signs are drawn as instances, and every boss shares one material.
- **Stage doors:** only those within two rooms of you are drawn (about half of a phone's triangles saved).
- **Loading:** on a touch device the menus are not painted behind the loading screen; each is drawn when first opened.
- **On Low:** players behind the camera are not posed or drawn, name tags repaint at most every 2.5 seconds, and empty instance pools are hidden.
- **Quality:** phones and weak PCs start on Low, and the resolution and quality step down if frames get slow.
- **Measured on this PC** with `tests/perf.mjs` (2026-12-18), Intel UHD Graphics on ANGLE D3D11, headless Chrome: most scenes 60 FPS or
  more on all five simulated devices, single runs down to 44 on the CPU-throttled phones. Headless on a PC is not a real phone.

## Testing

Test tools install on their own: `npm --prefix tests install`. Browser runs need Chrome (`CHROME=<path>` picks which one). They use their own server port (3379).

- `tests/server.test.mjs`: the headless server test, 95 checks: punches and the bucket, dummies, beam clashes (reach, gates, a loss,
  a win, the first-win bonus), the guards, shops, Eggs, quests, moves, rebirths, worlds, warps, Auto Rebirth, Ascension, odd messages,
  the knobs and saving.
- `tests/economy.mjs`: a simulated first session on the real formulas (`node tests/economy.mjs [minutes]`).
- `tests/events.mjs`: every Boxity event knob at its max and its min, every weather and time of day, then back to normal, on a desktop
  and a portrait phone.
- `tests/autopilot.mjs`: the whole loop in the browser on the QA autopilot (train, clash, belts, Stage 4), and every world's first boss.
- `tests/prod.mjs`: the production build with real input only: keyboard, mouse and touch, a beam clash won with SPACE, and
  `loadingEnd()` called once, after joining.
- `tests/gamepad.mjs`: a whole session with a controller alone, a beam clash included.
- `tests/reconnect.mjs`: a dropped connection, in the valley and in a beam clash.
- `tests/fixes.mjs`: things that went wrong once.
- `tests/latency.mjs`: a 350 ms round trip, a beam clash included.
- `tests/screens.mjs`: screenshots of every screen at 11 sizes, the beam clash included, with overlap checks.
- `tests/warm.mjs`: no shader compiled in play.
- `tests/perf.mjs`: frame rates. `DEVICE=<name>` and `PERF_WAIT=<ms>` narrow it down. `AB=1` compares the Stages with the culling off and on. Run it alone.
- Phone cost, each alone: `tests/cpu.mjs` (CPU by function), `cost.mjs` (GPU by object), `page.mjs` (browser work), `garbage.mjs` (allocations), `clash-hitch.mjs` (long frames round a boss fight), `crowd.mjs` (13 other players), `tris.mjs` (triangles by object), `load-live.mjs` and `load-cpu.mjs` (loading), `panel-open.mjs` (first opening of each menu).
- `SHIFT=<n>` gives a suite its own ports, so two or three can run side by side (not latency.mjs or perf.mjs). A busy PC can fail timing checks: rerun a failure alone.
- `tests/look.mjs`: quick fixed views of a whole clash.
- `tests/lobby-look.mjs`: fixed views round the valley (spawn, belts, dummies, Eggs and boards, Stage 1) and a clash, for checking the layout by eye.
- `tests/covers.mjs`: the covers.
- `tests/badges-flow.mjs`: Game Ribbons against a stand-in Boxity API.
- `tests/badges.mjs`: draws the ribbon pictures (`client/public/badges/`).
- **Status (2026-12-17):** server (95), badges-flow (13), events, autopilot, prod, gamepad, fixes, reconnect, latency, warm and screens (all 11 sizes) pass;
  look and covers were run.
- **Not tested yet:** the real Boxity APIs, a real phone, a real controller, the Legion servers, the real Bloxity SDK (a stand-in is
  used here), and a person playing it.

## Hosting

See `bloxity-setup.html`, which lists every field of Bloxity's Create New Game form with copy buttons and shows the covers. `node tests/setup-page.mjs` regenerates it.

`.github/workflows/deploy.yml` deploys on a push to `main` (prod channel) or `dev` (dev channel):
- **Platforms:** it deploys to prod, and to staging as well once the `LEGION_DEPLOY_TOKEN_STAGE` secret is set. A manual run deploys to one platform you pick.
- **Images:** the server image is tagged per platform.
- **Client build:** no environment or URLs are baked into it.

Play stats are at `GET /api/stats?key=<stats key>&days=7`. The key is in `server/STATS_KEY.local.txt`, which is not in the repo.

## Techno lobby, Power tags, defeat shatter

- **Techno lobby** (`client/src/techno.js`, Green Valley only; mood `techno` in `engine.js`). A dark dance floor under a neon grid that shifts from cyan to magenta. Rings pulse out from the spawn, tiles light up to the beat, lasers sweep from the terraces and searchlights swing over the sky. All of it is animated in the shaders off `CU.uNow`. The terraces use dark bricks with neon joints and lips.
- **Head tags** show the player's name and "N Power". The server syncs `pw` on `PlayerState`, rounded to 3 figures. Your own tag refreshes every 0.4 s.
- **No gloves** on the fighters' hands (`gloves.js` no longer draws them).
- **Defeat shatter** (`client/src/shatter.js`). Whoever loses a clash breaks, top down, into cubes coloured from their own meshes. The cubes glow white-hot, fly away from the winner, bounce and fade. Embers, a flash, a ring, camera shake and the `shatter` sound go with it. After the clash the boss grows back in (`gates.pop`) and you pop back in with a sparkle.

## Energy training, boss respawn, gate unlock

- **No boxing.** Training is an energy blast: each click (the BLAST button) throws a ball of energy from your hands (`client/src/kiblast.js`) at the Training Crystal you stand at, or ahead of you. The pose is the clash's charge and push, and the sounds are a zap and a crystal hit (`asmr.js`). The Power icon is an energy orb. The dummies are now Training Crystals with vivid colours and dark pads edged in neon. All "punch" text now reads "blast".
- **A beaten boss is gone.** It shatters and stays gone for `CLASH.respawn` (20 s); its plate reads "DEFEATED / Back in Ns". It then grows back in so you can fight it again for Wins. The server refuses a fight while the boss is gone. Rebirth, Ascend and a world change bring every boss back.
- **Stage unlock.** You still can't pass a gate until its boss is beaten. When you win, the gate flashes and dissolves once you're back from the clash, with a "STAGE N UNLOCKED!" toast.
- Tests: `tests/blast-look.mjs` takes screenshots of training. `server.test` checks that a boss can't be fought again until it's back.

## The phone screen

- On touch only what you play with stays up: Energy and Wins, the quest, TO BOSS, Power, Level, Auto Clicker, the stick, JUMP and BLAST. A free gift shows only when it's ready to claim.
- Everything else is behind MENU (`#bMore`, `body.more`), which opens `#menuGrid` as big buttons over the whole screen. The rules are in `client/index.html` under `body.touch:not(.pad)`. A PC or a controller keeps the full HUD.

## Stage doors and harder bosses

- **One room at a time.** A steel door shuts every gate (`gates.js`). You stand in one room (`cellOf(z)` in `shared/world.js`); its door opens only when you beat its boss, stays open while that boss is gone (`CLASH.respawn`, 20 s), and shuts behind you. The door you came through stays shut too. Same in all 4 worlds. The server holds the rule (`cell` and `door` in `PunchRoom.js`), so a changed client can't walk past.
- **Beaten by a boss, you go back to the start of the world** (`onClashEnd`). Power, Wins and stages reached stay.
- **The bosses live on their stages.** `bosses.js` is the model: one skinned mesh (15 bones, one draw) and its poses. `bossact.js` is what it does: training until you're within 23, then a roar and a fighting stance, its eyes on you. Each is built when you're a room away. `tests/bosses.mjs` checks them and takes a picture of every pose.
- Bosses are lit brighter than the world, with a rim and trims in their beam's colour that flare while they act (`material` in `bosses.js`). `neon.js` is the neon flung off them: one instanced draw, 180 at most, less than half as many on Low. `tests/boss-neon.mjs` takes pictures.
- TO BOSS still warps to the furthest stage reached this rebirth (`doorsOpen(p, w)`); TO TRAIN gets you out of a room. A rebirth or Ascend starts again at Stage 1.
- Saves from before this rule (`doorsV` below 2) start their stage progress again once. Records and open worlds stay.
- Only the rooms near you are drawn (`view.setCell`).
- `tests/doors.mjs` checks the doors in all 4 worlds.
- **Harder bosses.** `BOSS_POW` starts at 12 and each stage is about 3.3x the last. Bosses further in also push harder (`stageBs(k)`: x1 at Stage 1 up to x2.1 at Stage 15; base push 0.18). `clashOdds` now calls a boss "too strong" when you'd need more than about 7.5 taps a second, so the guide arrows send you to train first.
- The guide arrows route through the canyon mouth and around the Worlds and Ascend arches. A leftover rule from the old map used to make them wobble in place on the way to the first crystal.
