---
game: Beam Clash Ascension
slug: beam-clash-ascension
canDie: false
hasScore: true
multiplayer: true
hostedOnBoxity: true
roomSize: 16
gameplayAds: true
inAppPurchases: false
eventKnobs: true
badges: true
---

# Beam Clash Ascension: Boxity integration notes

The developer chose these for the first build (2026-12-17). Any of them can change later.

- **canDie: false.** The player cannot die, so the game never calls `Legion.SDK.deathScreen`.
  - Falling off the edge of the valley puts you back at the spawn. You lose nothing.
  - A lost beam clash costs nothing: no Wins, no Power. You can fight again after a short cooldown.
  - Boxity's "Reset Character" (`respawn_request`) sends you back to the spawn when you are not in a clash.
- **hasScore: true.** There are four boards, declared in `shared/config.js` (`LEADERBOARDS`).
  - The client calls `leaderboard.define()` right after init (`initBloxity` in `client/src/bloxity.js`).
  - The server reports scores from server-owned state only. `queueScore` in `server/src/bloxity.js` is called from
    `server/src/PunchRoom.js`.
  - Scores are batched and sent to `/v1/leaderboards/hosted/{GAME_ID}/report` every 15 s.

  | id | label | order | mode | format | reset |
  |---|---|---|---|---|---|
  | `power` | Power | desc | best | compact | none |
  | `wins` | Wins | desc | sum | compact | weekly |
  | `bosses` | Bosses Beaten | desc | sum | number | weekly |
  | `rebirths` | Rebirths | desc | best | number | none |

  When each one is reported:
  - `power`: your all-time Power (`totalPower`), each time it grows (`addPower`). It never drops on a rebirth or an Ascension.
  - `wins`: every Win as it becomes yours: boss wins, rewards, quests and codes (`addWins`).
  - `bosses`: +1 for every beam clash the server sees you win (`onClashEnd`). The clash runs on the server: every tap is checked
    against a token bucket, and the bar is worked out from the server's clock.
  - `rebirths`: your all-time rebirth count (`rbTotal`), after each rebirth. An Ascension resets your current rebirths, not this.

  Only `legion_` identities (verified Boxity accounts) are reported. The in-game boards in the valley show the server's own top 10.
  The Leaderboards panel's button opens Boxity's panel (`leaderboard.open('power')`).
- **Gameplay banners: on.** These screens are declared (`declareScreens` in `client/src/bloxity.js`):
  - `panel`: the Belts, Upgrades, Pets, Eggs, Quests, Daily, Gifts, the Wheel, Rebirth, Ascend, Worlds, Leaderboards, Codes,
    Settings. Its slots are middle-right (300x600, 160x600) and bottom-center (728x90, 320x50).
  - `gameplay`: `{ show: true }`. Boxity shows banners while you play, beam clashes included.

  The game reports a screen through `actions.onPanel(open, kind)`, which calls `adNow()` in `client/src/main.js`. A panel opening
  also calls `gameplayEnd`, and closing it calls `gameplayStart`.
- **No in-app purchases.** Everything costs Wins or Energy (⚡) earned in the game, so there are no skus and no webhook.
- **Rewarded ads:**
  - `x2-power`: x2 Power for 10 minutes (`CFG.adX2Mins`).

  It is offered only while `ads.isAvailable()`. The reward is granted only when the ad reports `completed`. The server checks the
  token with `POST {BLOXITY_API_URL}/v1/ads/reward/verify` before granting anything (`onAdX2` in `server/src/PunchRoom.js`).

- **Events: knobs declared.** `server/src/events.js` declares the knobs in `shared/knobs.js` to
  `POST {BLOXITY_API_URL}/v1/game-events/hosted/{BLOXITY_GAME_ID}/declare` when the server starts (again every 30 s until it
  succeeds; stops on 401/403), then polls `GET .../active` every `pollSeconds` (at least 15). It needs `BLOXITY_API_URL`,
  `BLOXITY_GAME_ID` and `BLOXITY_REPORT_TOKEN` (and sends `BLOXITY_GAME_SLUG` when set); without them it does nothing.

  | key | kind | group | role | range | default |
  |---|---|---|---|---|---|
  | `winsMultiplier` | multiplier | reward | coins | 1–3 step 0.5 | 1 |
  | `powerMultiplier` | multiplier | reward | xp | 1–3 step 0.5 | 1 |
  | `essenceMultiplier` | multiplier | reward | | 1–3 step 0.5 | 1 |
  | `skyColor` | color | look | skyColor | | #5fb8ff |
  | `fogColor` | color | look | fogColor | | #cfe8ff |
  | `fogDensity` | number | look | fogDensity | 0–1 step 0.1 | 0 |
  | `lightTint` | color | look | lightTint | | #ffffff |
  | `lightIntensity` | number | look | lightIntensity | 0.4–1.4 step 0.1 | 1 |
  | `weather` | choice | look | weather | none, snow, rain, leaves, confetti, petals, embers | none |
  | `timeOfDay` | choice | look | timeOfDay | day, sunset, night | day |
  | `moveSpeed` | number | rules | moveSpeed | 0.8–1.5 step 0.1 | 1 |
  | `jumpPower` | number | rules | jumpPower | 0.8–1.5 step 0.1 | 1 |
  | `gravity` | number | rules | gravity | 0.5–1 step 0.1 | 1 |
  | `bossStrength` | number | rules | | 0.5–1.5 step 0.1 | 1 |
  | `eggLuck` | multiplier | spawn | | 1–3 step 0.5 | 1 |

  - Every reward earned in play goes through `scaled()` (`addWins`, `addPower`, `addGems`, and an Ascension's Essence).
  - `bossStrength` scales how hard each boss's beam pushes back in a clash.
  - `eggLuck` makes the rarer Pets likelier when an Egg is hatched.
  - The client applies the look and rules from the server's `knobs` message and never sends a value back. The game draws no
    event UI of its own.

- **Game Ribbons: on** (`badges: true`). `server/src/badges.js` declares the list to
  `POST {BLOXITY_API_URL}/v1/game-badges/hosted/{BLOXITY_GAME_ID}/declare` when the server starts (again every 30 s until it succeeds;
  a 401/403, such as the dev channel on production, stops it).
  - On every join of a `legion_` player it calls `/owned`, then awards (`/award`, batched) whatever the server-owned save has
    reached. It checks again every 2 s.
  - A failed award is taken back off the player's set so it is sent again. Guests are never sent.
  - The client draws nothing: Boxity draws the popup.
  - The pictures are `client/public/badges/<key>.png` (256x256, under 60 KB, made by `node tests/badges.mjs`).
  - Private status: `GET /api/badges?key=<stats key>`.

  | key | name | rarity | earned when the save has |
  |---|---|---|---|
  | `first-spark` | First Spark | common | joined |
  | `first-clash` | First Clash | common | won 1 beam clash |
  | `stage-five` | Stage Five | uncommon | beaten the Stage 5 boss of Green Valley |
  | `reborn` | Reborn | uncommon | 1 rebirth |
  | `ascended` | Ascended | rare | ascended once |
  | `million-power` | Million Power | rare | 1,000,000 all-time Power |
  | `clash-master` | Clash Master | epic | won 1,000 beam clashes |
  | `lucky-hatch` | Lucky Hatch | epic | hatched a Legendary Pet |
  | `star-conqueror` | Star Conqueror | legendary | beaten the Cosmic Emperor, the last boss of Star Citadel |
  | `true-ascendant` | True Ascendant | legendary | ascended 10 times |

  Keys are permanent: never rename or reuse one. Until the first deploy declares them, the list can still change.

## Where things live

- **SDK wrapper:** `client/src/bloxity.js`. It holds:
  - the only `onUserChanged` subscription;
  - the environment helper `env()`. Every Boxity URL is built from `Legion.SDK.environment()` and `window.BLOXITY_ENV`, with prod
    as the fallback, and never from the page's hostname;
  - avatar slots, the character kit and custom characters;
  - chat, ads, leaderboards, settings, screens and lifecycle.
- **Local env:** the Vite dev server (`client/vite.config.js`, `apply: 'serve'`) injects a local `window.BLOXITY_ENV`. Production
  builds get nothing baked in.
- **Avatars:** `client/src/avatar.js`.
  - It draws every slot from `avatar.getAccessorySlots()`.
  - It uses the platform character kit when `character.canDress` is true.
  - It loads custom characters with `avatar.getCharacterFor`, and skins with `avatar.getSkinTextureUrlFor`.
  - Other players get only the packed ids and proportions (`PlayerState.av`).
  - The belts (`client/src/gloves.js`) sit round the avatar's waist. The bosses are built in `client/src/bosses.js`.
- **Server:** `server/src/bloxity.js` handles:
  - identity: `POST /v1/auth/game-token/verify`. Guests get a server-side `guest_` id and are never trusted as accounts;
  - `carriedFrom`: guest progress moves into a new account (`adoptGuestProgress` in `server/src/profiles.js`);
  - rewarded-ad verification;
  - the leaderboards report;
  - profile stats: Power, Wins Earned, Bosses Beaten, Rebirths, Ascensions, Pets Hatched. Playtime is not sent: Boxity tracks it
    already.

  Every URL comes from the `BLOXITY_*` env vars, with prod as the fallback. The room directory reporter is
  `server/src/legion-room-reporter.js` (`installRoomReporter()` after `listen`).
- **Matchmaking:** `serverEndpoint()` in `client/src/main.js` calls
  `Legion.SDK.net.resolveEndpoint('beam-clash-ascension')` on every connect.
  - It makes a new Client each time, with a backoff of up to 60 s.
  - No socket ever opens to `<id>.host.bloxity.io`.
  - A `?roomId=` (`relay~roomId`, or a bare id looked up in `{playUrl}/v1/dir/<id>/list`) is joined first. If that fails, it
    falls back to normal matchmaking.
  - `game.updateRoom` reports `relayId~roomId`.
- **Chat:** Boxity chat only, with no chat box of our own. Each player's latest line shows over their head. Players are found by
  their Boxity id (`PlayerState.bx`, set from the verified token).
- **Emotes:** `game.registerFeature('emotes')` runs right after init. `play_emote` plays on your character and is relayed to the
  room.
- **Ad breaks:** `ads.onBreakStart` stops the frame loop, releases held keys and suspends audio. `onBreakEnd` resumes them.
- **Lifecycle:** `loadingStep` reports each loading stage. `loadingEnd` and `gameplayStart` are called once you have joined (there
  is no start menu). `playerJoined` is called when another player appears.
- **Party play / CrazyGames:** both work automatically.
  - Every connect goes through `net.resolveEndpoint`, then `joinOrCreate('gym')`. The room's `maxClients` is 16, and nobody is
    moved to another room.
  - P is never bound, and the game has no fullscreen button of its own. `?cg=true` is honoured by the SDK.
  - Guest progress follows the player through `carriedFrom`.
