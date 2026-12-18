import { schema, t } from '@colyseus/schema';

// Public, synced to every client: the server's clock and everyone in the worlds (players and the bots). Private progress (Wins, Gems, quests...) goes only to its owner in "profile".
// Positions carry a server-time stamp (t): other clients smooth them on that timeline.
export const PlayerState = schema({
    name: t.string().default(''),
    pid: t.uint8().default(0),
    bot: t.boolean().default(false),
    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
    ry: t.float32().default(0),
    t: t.float64().default(0),       // when they were there (server ms)
    anim: t.uint8().default(0),      // 0 idle, 1 run, 2 air, 3 punching a Training Dummy
    post: t.uint8().default(255),    // the Training Dummy they're punching (255: none)
    lk: t.float64().default(0),      // when they last punched (server ms)
    tg: t.uint8().default(0),        // which belt
    mu: t.uint8().default(0),        // how charged up they look (0 .. 100), from their Power
    pw: t.float64().default(0),      // their Power, to 3 figures (the tag over their head)
    team: t.string().default(''),    // their Pets, by id
    title: t.string().default(''),
    lv: t.uint16().default(1),
    wins: t.float64().default(0),    // Wins collected
    world: t.uint8().default(0),
    cl: t.uint8().default(0),        // the boss they're in a beam clash with, + 1 (0: none)
    cb: t.int8().default(0),         // that clash's bar, -100 (the boss is winning) .. 100
    trail: t.uint8().default(0),
    aura: t.uint8().default(0),
    av: t.string().default(''),      // packed Bloxity avatar (equipped ids + proportions)
    bx: t.string().default(''),      // their Boxity account id (from the verified token; '' for guests): chat bubbles find them by it
}, 'PlayerState');

export const GameState = schema({
    now: t.float64().default(0),     // the server's clock, every patch
    players: t.map(PlayerState),
}, 'GameState');
