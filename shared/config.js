// Beam Clash Ascension: the game's data and formulas, shared by the client and the server.
// The loop: every click is a punch, and every blast is +Power. Punch the Training Dummies in the valley to train (the better the dummy,
// the more Power a punch gives), then walk up the Stages: a boss guards each one behind an energy gate. Step up and Fight: a beam
// clash, both of you firing at once, and you tap as fast as you can to push your beam into theirs. Win and you get Wins, and the gate
// opens to the next Stage. Wins buy belts (more Power a punch) and hatch Eggs for Pets. A Level cap sends you to Rebirth; enough
// rebirths and you Ascend for Essence, a multiplier that stays. Beat the last boss of a world to open the next.
// Everything is bought with Wins or Energy (this game's own currency), all earned in the game. There are no in-app purchases.
// (In the code a belt is still a "glove", a Stage gate a "wall", a Training Dummy a "post": the code names came from the fork and stay.)
// How charged-up Power makes you look, 0 (where everyone starts, and after a Rebirth) .. 100 (about 100 million)
export const muscleOf = (power) => Math.round(Math.max(0, Math.min(1, Math.log10(Math.max(0, power || 0) + 1) / 8)) * 100);
export const lookup = (o) => Object.assign(Object.create(null), o);

export const CFG = {
    maxPlayers: 16,
    // moving: walk speed, gravity, the fastest fall, a jump's power
    walk: 24, grav: 110, fallMax: 210, airDash: 46, hopV: 22, power: 58,
    // punches the server counts: this many a second, a couple of seconds' worth saved for a hiccup in the network
    punchRate: 14, punchBurst: 26,
    // your screen: the fastest a held button or a held click punches
    punchHold: 8,
    // the free Auto Clicker opens after this many seconds of play, and punches this many times a second (Fast Hands raises it)
    autoFree: 15, autoRate: 3.2,
    // every so many punches a Mega Blast (Power Core brings it round sooner): this much more of everything
    megaEvery: 25, megaK: 5,
    // the server keeps this many bots about when it's quiet (one leaves per player who joins)
    bots: 3,
    boostP2Gems: 25, boostP2Mins: 15, boostW2Gems: 40, boostW2Mins: 10,
    spinMins: 7, spinMax: 3,
    // a rewarded ad's x2 Power: this many minutes
    adX2Mins: 10,
};

// ----- the beam clash: you against a boss, both beams meeting in the middle. The bar runs -1 (the boss wins) .. 1 (you win), from 0.
// Every tap pushes your way by tap x k (k: your Power against the boss's, on a curve, fixed when the fight starts); the boss pushes
// back steadily, harder in waves. The client and the server both work it out from the same numbers: the server's word goes -----
export const CLASH = {
    ready: 2.4,          // "GET READY!": seconds before the beams fire
    secs: 30,            // the clock: still in the middle when it runs out, whoever's ahead wins
    tap: 0.055,          // what one tap pushes at k = 1
    boss: 0.18,          // what the boss pushes a second, on average (x stageBs further in)
    surge: 0.45,         // its waves: this much stronger and weaker, back and forth
    wave: 1.9,           // how quick the waves come
    exp: 0.55,           // how much your Power counts: (yours / theirs) ^ this
    kMin: 0.08, kMax: 6,
    reach: 15,           // how near the boss you have to be to Fight
    cool: 1.2,           // after a clash, this long before the next
    respawn: 20,         // a boss you beat is gone (in pieces) this long, then back on its stage to fight again
};
export const clashK = (mine, theirs) => Math.min(CLASH.kMax, Math.max(CLASH.kMin, Math.pow(Math.max(1, mine) / Math.max(1, theirs), CLASH.exp)));
// how far the boss has pushed after t seconds of the clash (its waves added up), at an event's boss strength
export const bossDrive = (t, bs) => { t = Math.max(0, t); return CLASH.boss * (bs || 1) * (t + CLASH.surge / CLASH.wave * (1 - Math.cos(t * CLASH.wave))); };
// the bar after t seconds, with this much pushed by taps
export const clashBar = (taps, t, bs) => taps - bossDrive(t, bs);
// how you'd do against a boss: 'easy' (a few taps), 'ok' (tap hard), 'hard' (tap like mad), 'no' (not a chance yet)
export function clashOdds(mine, theirs, bs) {
    const k = clashK(mine, theirs), need = CLASH.boss * (bs || 1) * (1 + CLASH.surge * 0.5) / (CLASH.tap * k);
    // (need: taps a second to hold the boss off. Past about 7 a second hardly anyone keeps it up for 30 s: too strong, train first)
    return need < 3 ? 'easy' : need < 5 ? 'ok' : need < 7.5 ? 'hard' : 'no';
}

// ----- jump power -> height (studs) -----
export const jumpH = (p) => Math.max(0, p) * Math.max(0, p) / 392;
export const jumpV = (p) => Math.sqrt(2 * CFG.grav * jumpH(p));

export const RARITIES = lookup({
    common: { name: 'Common', color: '#c8d0dc' }, uncommon: { name: 'Uncommon', color: '#7dff6b' }, rare: { name: 'Rare', color: '#3ab4ff' }, epic: { name: 'Epic', color: '#b45aff' },
    legendary: { name: 'Legendary', color: '#ffc42a' }, mythic: { name: 'Mythic', color: '#ff4a8a' },
});

// ----- belts (in code "gloves": the ids are in everyone's saves): Wins buy the next one. Every blast gives x(1 + add) Power.
// The look (client/src/gloves.js addBelt, client/src/icons.js beltSvg): c1 the cloth, c2 the knot and trim, pat a pattern on it,
// glow how much it shines -----
// pat: 0 plain, 1 stripes, 2 spots, 3 flames, 4 swirl, 5 scales, 6 stars, 7 rainbow
const gl = (id, name, rarity, add, wins, c1, c2, pat, size, glow, spikes) => ({ id, name, rarity, add, wins, c1, c2, pat, size, glow: glow || 0, spikes: spikes || 0 });
export const GLOVES = [
    gl('cloth', 'Cloth Sash', 'common', 0, 0, 0xf4f4f0, 0xd8d8d0, 0, 1),
    gl('sky', 'Sky Sash', 'common', 1, 5, 0x3a8aff, 0x1a4ab8, 0, 1.02),
    gl('ember', 'Ember Sash', 'uncommon', 3, 22, 0xe8343a, 0x8a1a1e, 1, 1.04),
    gl('twine', 'Twine Belt', 'uncommon', 7, 75, 0xd8b878, 0x8a6a3a, 2, 1.06),
    gl('shadow', 'Shadow Belt', 'rare', 15, 260, 0x24242c, 0x5a5a6a, 0, 1.08),
    gl('iron', 'Iron Belt', 'rare', 31, 900, 0x8a96a8, 0x3a404a, 1, 1.1, 0, 1),
    gl('fang', 'Fang Belt', 'rare', 63, 3200, 0x6a5a8a, 0xffffff, 5, 1.12),
    gl('tide', 'Tide Belt', 'epic', 127, 11000, 0x2ab8d8, 0xe8ffff, 4, 1.14, 0.2),
    gl('victor', 'Victor Belt', 'epic', 255, 38000, 0xd8a01e, 0xfff4b0, 1, 1.16, 0.3),
    gl('thunder', 'Thunder Belt', 'epic', 511, 130000, 0x2a2440, 0xffe24a, 3, 1.18, 0.35),
    gl('nova', 'Nova Belt', 'legendary', 1023, 450000, 0xffffff, 0xffd23a, 6, 1.2, 0.5, 1),
    gl('comet', 'Comet Belt', 'legendary', 2047, 1600000, 0x3a6aff, 0xbfe8ff, 3, 1.22, 0.6),
    gl('solar', 'Solar Belt', 'legendary', 4095, 5500000, 0xff8a1a, 0xffe24a, 4, 1.24, 0.75, 1),
    gl('galaxy', 'Galaxy Belt', 'mythic', 8191, 20000000, 0x3a2ab8, 0xff4ad8, 6, 1.26, 0.8),
    gl('halo', 'Halo Belt', 'mythic', 16383, 70000000, 0xfff4c8, 0xffc21e, 4, 1.28, 0.9),
    gl('prism', 'Prism Belt', 'mythic', 32767, 250000000, 0xffffff, 0xff7ad8, 7, 1.3, 1, 1),
];
export const gloveOf = (p) => GLOVES[Math.min(GLOVES.length - 1, Math.max(0, (p && p.glove) || 0))];
export const beltMult = (g) => 1 + (g ? g.add : 0);

// ----- Level: what your Power has filled. Every Level adds to what a punch gives. A Level cap: rebirth to go past it -----
export const levelK = (lv) => 1 + 0.06 * (Math.max(1, lv | 0) - 1);
export const xpNeed = (lv, r) => Math.round(20 * Math.pow(1.42, Math.max(0, (lv | 0) - 1)) * Math.pow(2.2, r || 0));
export const lvCap = (r) => 10 + 3 * (r || 0);
export const rebirthMult = (r) => Math.round((1 + 0.5 * (r || 0)) * 100) / 100;
// a rebirth costs Wins too: better belts now, or more of everything later
export const rebirthCost = (r) => Math.round(60 * Math.pow(2.4, r || 0));
// ----- Ascension: enough rebirths and you Ascend. Rebirths go back to 0 (and your Level and Power with them); you keep belts, Pets,
// Wins, Stages and Training Dummies, and get Essence: every Essence is +20% Power for good -----
export const ascendNeed = (a) => 4 + 3 * (a || 0);
export const ascendEssence = (rebirths, a) => Math.max(1, Math.round((rebirths || 0) * (1 + 0.5 * (a || 0))));
export const essenceMult = (e) => Math.round((1 + 0.2 * Math.max(0, e || 0)) * 100) / 100;
// the most rebirths a save has ever had (Training Dummies open by it: an Ascension never closes one)
export const rebirthsEver = (p) => Math.max(p.rebirths || 0, p.rbMax || 0);
export const upLevel = (p, id) => (p.ups && p.ups[id]) || 0;
// the Upgrades, for Wins (kept when you rebirth). (The ids are the save's; the names are what players see)
export const UPGRADES = [
    { id: 'thick', name: 'Ki Focus', icon: '🧘', text: 'More Power from every blast', base: 6, grow: 2.3, max: 18, stat: (n) => '+' + n * 15 + '% Power' },
    { id: 'bite', name: 'Beam Core', icon: '🔆', text: 'Every tap pushes your beam harder', base: 8, grow: 2.4, max: 18, stat: (n) => '+' + n * 8 + '% beam push' },
    { id: 'feet', name: 'Swift Boots', icon: '👟', text: 'You run faster', base: 10, grow: 2.2, max: 10, stat: (n) => '+' + n * 6 + '% speed' },
    { id: 'spit', name: 'Fast Hands', icon: '✋', text: 'The Auto Clicker goes faster', base: 15, grow: 2.5, max: 8, stat: (n) => autoRateN(n).toFixed(1) + ' a second' },
    { id: 'mega', name: 'Power Core', icon: '💥', text: 'Your Mega Blast comes round sooner', base: 30, grow: 2.8, max: 8, stat: (n) => 'every ' + (CFG.megaEvery - n * 2) + ' blasts' },
    { id: 'sticky', name: 'Victory Charm', icon: '🍀', text: 'More Wins from every boss', base: 25, grow: 2.6, max: 12, stat: (n) => '+' + n * 10 + '% Wins' },
    { id: 'pen', name: 'Pet Den', icon: '🏠', text: 'Room for one more Pet on your team', base: 120, grow: 8, max: 3, stat: (n) => (3 + n) + ' on your team' },
];
export const upgradeById = lookup(Object.fromEntries(UPGRADES.map((u) => [u.id, u])));
export const upgradeCost = (u, n) => Math.round(u.base * Math.pow(u.grow, n));
export const walkOf = (p) => CFG.walk * (1 + 0.06 * upLevel(p, 'feet'));
const autoRateN = (n) => CFG.autoRate + n * 0.6;
export const autoRateOf = (p) => autoRateN(upLevel(p, 'spit'));
export const megaEveryOf = (p) => CFG.megaEvery - 2 * upLevel(p, 'mega');
export const isMega = (punches, p) => (punches + 1) % megaEveryOf(p) === 0;
export const teamMax = (p) => 3 + upLevel(p, 'pen');
// how hard a tap pushes your beam: Beam Core
export const beamCore = (p) => 1 + 0.08 * upLevel(p, 'bite');

// ----- trails and auras: what you wear, and what it's worth. Trails for Wins, auras for Energy. Both more Power -----
export const TRAILS = [
    { id: 'none', name: 'No Trail', rarity: 'common', wins: 0, gems: 0, c1: 0xffffff, mult: 1 },
    { id: 'dust', name: 'Dust Kick', rarity: 'common', wins: 15, gems: 0, c1: 0xfff4e8, mult: 1.1 },
    { id: 'sweat', name: 'Ki Drops', rarity: 'uncommon', wins: 90, gems: 0, c1: 0x7ad8ff, mult: 1.25 },
    { id: 'spark', name: 'Spark Trail', rarity: 'uncommon', wins: 450, gems: 0, c1: 0xffe24a, mult: 1.5 },
    { id: 'rose', name: 'Petal Rush', rarity: 'rare', wins: 2500, gems: 0, c1: 0xff5a8a, mult: 2 },
    { id: 'blaze', name: 'Blaze Wake', rarity: 'epic', wins: 15000, gems: 0, c1: 0xff9a2a, mult: 3 },
    { id: 'frost', name: 'Frost Wake', rarity: 'epic', wins: 1e5, gems: 0, c1: 0x8ae8ff, mult: 5 },
    { id: 'plasma', name: 'Plasma Ribbon', rarity: 'legendary', wins: 8e5, gems: 0, c1: 0xb45aff, mult: 9 },
    { id: 'prism', name: 'Prism', rarity: 'mythic', wins: 1e7, gems: 0, c1: 0xffffff, rainbow: 1, mult: 16 },
];
export const trailById = lookup(Object.fromEntries(TRAILS.map((s) => [s.id, s])));
export const AURAS = [
    { id: 'none', name: 'No Aura', rarity: 'common', wins: 0, gems: 0, c1: 0xffffff, mult: 1 },
    { id: 'pump', name: 'Ember Aura', rarity: 'uncommon', wins: 0, gems: 20, c1: 0xff8a5a, mult: 1.25 },
    { id: 'storm', name: 'Storm Aura', rarity: 'rare', wins: 0, gems: 60, c1: 0x7ad8ff, mult: 1.6 },
    { id: 'venom', name: 'Jade Aura', rarity: 'epic', wins: 0, gems: 150, c1: 0x9aff4a, mult: 2.2 },
    { id: 'gold', name: 'Golden Aura', rarity: 'legendary', wins: 0, gems: 350, c1: 0xffe07a, mult: 3.2 },
    { id: 'prism', name: 'Prism Aura', rarity: 'mythic', wins: 0, gems: 800, c1: 0xffffff, rainbow: 1, mult: 5 },
];
export const auraById = lookup(Object.fromEntries(AURAS.map((s) => [s.id, s])));

// ----- the Training Dummies: wooden dummies with a target on the chest. Stand at one and every blast counts for its multiplier.
// c: the dummy's wood, c2 its target and trim -----
export const POSTS = [
    { id: 'straw', name: 'Spark Crystal', mult: 1, reb: 0, gems: 0, c: 0x5ae8ff, c2: 0xe8343a },
    { id: 'oak', name: 'Leaf Crystal', mult: 2, reb: 1, gems: 0, c: 0x5aff7a, c2: 0xe8343a },
    { id: 'stone', name: 'Amethyst Crystal', mult: 4, reb: 3, gems: 0, c: 0xb07aff, c2: 0x3a8aff },
    { id: 'bronze', name: 'Amber Crystal', mult: 7, reb: 5, gems: 0, c: 0xffa03a, c2: 0xffd23a },
    { id: 'jade', name: 'Jade Crystal', mult: 12, reb: 8, gems: 0, c: 0x2affc0, c2: 0xffffff },
    { id: 'storm', name: 'Storm Crystal', mult: 20, reb: 12, gems: 0, c: 0x4a7aff, c2: 0xffe24a },
    { id: 'lava', name: 'Lava Crystal', mult: 40, reb: 0, gems: 120, c: 0xff4a2a, c2: 0xff6a1a },
    { id: 'crystal', name: 'Prism Crystal', mult: 80, reb: 0, gems: 400, c: 0xff6ad8, c2: 0xff7ad8 },
    { id: 'golden', name: 'Golden Crystal', mult: 160, reb: 0, gems: 1200, c: 0xffd23a, c2: 0xffffff },
];
export const postOpen = (p, i) => { const c = POSTS[i]; return !!c && (c.gems ? !!(p.posts && p.posts[c.id]) : rebirthsEver(p) >= c.reb); };

// ----- Pets: little creatures that bounce after you. Out of Eggs (eight of them), five to each -----
// ear: 0 none, 1 pointed, 2 floppy, 3 long; horn 0..2; tail 0..2; spike 0/1 (client/src/pals.js builds them all from one model)
const PT = ['common', 'uncommon', 'rare', 'epic', 'legendary'], PM = [0.1, 0.18, 0.3, 0.55, 1], ODDS = [50, 30, 14, 5, 1];
const JB = (id, name, wins, c1, c2, c3, list) => ({ id, name, wins, c1, c2, c3, list });
const pal = (name, c1, c2, ear, horn, tail, spike) => ({ name, c1, c2, ear, horn, tail, spike: spike || 0 });
export const EGGS = [
    JB('gym', 'Spark Egg', 5, 0xfff0c8, 0xe8343a, 0xffd23a, [pal('Spark Pup', 0xe8b478, 0xfff0d8, 2, 0, 1), pal('Kick Kitty', 0xc8c8d8, 0xffffff, 1, 0, 2), pal('Dojo Bunny', 0xfff4f0, 0xffb4c8, 3, 0, 0), pal('Leap Frog', 0x7ae84a, 0xe8ffb8, 0, 0, 0), pal('Rainbow Gecko', 0xff6ad8, 0x6ae8ff, 0, 0, 2, 1)]),
    JB('meadow', 'Meadow Egg', 40, 0x6ad86a, 0xffffff, 0x2ab88a, [pal('Hay Calf', 0xf4f8f4, 0x8a6a4a, 2, 1, 1), pal('Ram Kid', 0xe8e0d0, 0x8a6a4a, 1, 2, 1), pal('Newt Monk', 0x4ae8c8, 0xffe07a, 0, 0, 2), pal('Lamb Jab', 0xfff4f8, 0x9a8a7a, 2, 0, 0), pal('Clover Fawn', 0xa8f07a, 0xffffff, 1, 2, 1)]),
    JB('desert', 'Dune Egg', 260, 0xf0c060, 0xfff8c8, 0xc8701a, [pal('Sand Chick', 0xffe24a, 0xff9a1a, 0, 0, 0), pal('Spiny Toad', 0xc8a84a, 0xfff0a0, 0, 0, 0, 1), pal('Camel Cub', 0xe8a02a, 0xfff0c8, 1, 0, 0), pal('Sun Skink', 0xff8a2a, 0xffe07a, 0, 0, 2, 1), pal('Dune Dragonling', 0xfff27a, 0xff5a2a, 1, 2, 2, 1)]),
    JB('night', 'Moon Egg', 1700, 0x6a3ae8, 0xe8d0ff, 0x2a1a6a, [pal('Bat Kicker', 0x8a4ae8, 0xe8c8ff, 3, 0, 0), pal('Pug Blaster', 0xb87ad8, 0xf4e0ff, 2, 0, 1), pal('Owl Vole', 0x6a4ac8, 0xd8c8ff, 1, 0, 1), pal('Moon Llama', 0xc85ab4, 0xffd8f4, 3, 0, 1), pal('Royal Chameleon', 0x7a3af0, 0xffd23a, 0, 2, 2, 1)]),
    JB('ocean', 'Tide Egg', 11000, 0x3ab4ff, 0xc8f0ff, 0x1a5aa8, [pal('Seal Slugger', 0x7ac8e8, 0xffffff, 0, 0, 1), pal('Otter Hook', 0x8a4a2a, 0xf4d0a8, 1, 0, 0), pal('Reef Fox', 0xff8a3a, 0xfff4e8, 3, 0, 2), pal('Wave Otter', 0x4a8ad8, 0xd8f4ff, 0, 0, 2), pal('Tide Pegasus', 0xf4f8ff, 0x7ad8ff, 1, 1, 2, 1)]),
    JB('ember', 'Ember Egg', 75000, 0xff5a2a, 0xffd21e, 0x8a1a0a, [pal('Lava Pup', 0xe8381a, 0xffe07a, 2, 0, 1), pal('Magma Newt', 0xff6a1a, 0xffd23a, 0, 0, 2, 1), pal('Ash Tapir', 0x7a6a64, 0xffb45a, 2, 0, 0), pal('Ember Imp', 0xc81a1a, 0xff8a1a, 1, 2, 2), pal('Blaze Basilisk', 0xff3a0a, 0xffe24a, 0, 2, 2, 1)]),
    JB('frost', 'Frost Egg', 500000, 0xa8e8ff, 0xffffff, 0x3a8ae8, [pal('Snow Bunny', 0xffffff, 0xa8e8ff, 3, 0, 0), pal('Penguin Pal', 0x2a3a5a, 0xffffff, 0, 0, 0), pal('Yeti Cub', 0xe8f4ff, 0x7ab4e8, 1, 2, 0), pal('Walrus Wee', 0xc8a890, 0xffffff, 0, 2, 0), pal('Ice Wyrmling', 0x5ac8ff, 0xffffff, 1, 2, 2, 1)]),
    JB('cosmic', 'Cosmic Egg', 3500000, 0x3a2ab8, 0xff5ad8, 0x7ae8ff, [pal('Moon Mole', 0xd8d8e8, 0x7a7aa8, 0, 0, 0), pal('Astro Axolotl', 0xff9ae0, 0x7ae8ff, 1, 0, 2), pal('Star Sprite', 0xffe07a, 0xffffff, 1, 1, 1), pal('Comet Corgi', 0xffb45a, 0x5a3af0, 3, 0, 1), pal('Galaxy Titan', 0x5a2ae8, 0xff5ad8, 3, 2, 2, 1)]),
];
export const PALS = [];
EGGS.forEach((J, j) => J.list.forEach((a, i) => {
    const k = Math.pow(2.3, j);
    PALS.push({ ...a, id: J.id + i, jb: j, tier: i, rarity: PT[i], odds: ODDS[i], mult: Math.round((1 + PM[i] * k) * 100) / 100 });
}));
export const palById = lookup(Object.fromEntries(PALS.map((a) => [a.id, a])));
export const palsOf = (j) => PALS.filter((a) => a.jb === j);
// an Egg's odds at an event's luck: each tier up is luck^(tier/2) times likelier (the shares in the Pets panel are worked out the same way)
export const luckOdds = (a, luck) => a.odds * Math.pow(Math.max(1, luck || 1), a.tier / 2);
// your team's worth: what each Pet adds, together
export function teamMult(team) {
    let m = 1;
    for (const id of team || []) { const a = palById[id]; if (a) m += a.mult - 1; }
    return Math.round(m * 100) / 100;
}
// a finished Egg's collection pays this much Energy
export const jbGems = (j) => 5 + j * 5;

// ----- what a punch gives (before a dummy's multiplier and a Mega Blast) -----
export function punchGain(p, x2, w) {
    const world = WORLDS[w === undefined ? (p.world || 0) : w] || WORLDS[0];
    return beltMult(gloveOf(p)) * levelK(p.lv) * rebirthMult(p.rebirths) * essenceMult(p.essence) * teamMult(p.team) * (TRAILS[p.trail | 0] || TRAILS[0]).mult * (AURAS[p.aura | 0] || AURAS[0]).mult * (1 + 0.15 * upLevel(p, 'thick')) * world.pow * (x2 ? 2 : 1);
}
// your multipliers, as the HUD shows them
export const powerMultOf = (p) => Math.round(beltMult(gloveOf(p)) * teamMult(p.team) * (TRAILS[p.trail | 0] || TRAILS[0]).mult * (AURAS[p.aura | 0] || AURAS[0]).mult * 100) / 100;
export const padPay = (p, w, k, first, w2) => Math.max(1, Math.round(padWins(w, k) * (first ? FIRST_PAD : 1) * (1 + 0.1 * upLevel(p, 'sticky')) * (w2 ? 2 : 1)));

// ----- the worlds: 15 Stages each, a boss at every one, every boss stronger and richer than the last. Beat the last to open the next.
// A boss: its name, its look (client/src/bosses.js builds it): skin c1, outfit c2, beam c3; hair 0 spiky, 1 mohawk, 2 bald, 3 long, 4 crest,
// 5 hood, 6 horns, 7 crown; build 0 lean, 1 bulky, 2 giant; mask 0 none, 1 visor, 2 fangs.
// The look of a world (client/src/world.js): floor / floor2 the valley's ground, path the walkway, sea2 / sea what lies beyond,
// rim the edge, rock the cliffs' layers, tree what grows round it, soft / soft2 its accent colours. mood: the sky and light
// (client/src/engine.js MOODS; the ids are the art code's) -----
const B_ = (name, c1, c2, c3, hair, build, mask) => ({ name, c1, c2, c3, hair, build: build || 0, mask: mask || 0 });
export const WALLS_N = 15;
export const WORLDS = [
    {
        id: 'park', name: 'Green Valley', icon: '🌿', hp: 1, pow: 1, wins: 1, mood: 'techno', floor: 0x62cc46, floor2: 0x58bf3e, path: 0xecd29c, sea: 0x1a2a6a, sea2: 0x3ae8ff, rim: 0xd8b880,
        rock: [0xb8643a, 0xd08a52, 0x8a4a2a], tree: 'oak', soft: 0x3ab4ff, soft2: 0xffd23a,
        walls: [B_('Sprout Grunt', 0x7ad84a, 0x3a8a2a, 0x9aff4a, 2, 0), B_('Horn Raider', 0xe8b88a, 0x8a2a1e, 0xb45aff, 6, 0), B_('Stone Monk', 0xb8b0a0, 0xe86a1a, 0xffb43a, 2, 1), B_('Thorn Brawler', 0x4a8a3a, 0x2a2a34, 0x7aff5a, 0, 0),
            B_('Riverfang', 0x6ac8d8, 0x1a4a8a, 0x3ae8ff, 3, 0, 2), B_('Iron Ox', 0x8a5a3a, 0x5a6474, 0xff8a3a, 6, 1), B_('Crimson Fist', 0xf2c9a0, 0xc81a2a, 0xff3a3a, 1, 0), B_('Wild Kestrel', 0xd8a878, 0x5a3a8a, 0xff7ad8, 4, 0),
            B_('Granite Titan', 0x9a948a, 0x4a4a54, 0xffe24a, 2, 2), B_('Shadow Pupil', 0x5a5a6a, 0x14141a, 0xb45aff, 5, 0, 1), B_('Blaze Ronin', 0xf2c9a0, 0xe85a1a, 0xff6a1a, 0, 0), B_('Thunder Ape', 0x7a5a4a, 0x2a2a3a, 0xffe24a, 3, 1),
            B_('Jade Warden', 0x5ad8a0, 0xffd23a, 0x3aff9a, 7, 1), B_('Storm Sage', 0xe8e0d0, 0x2a4a8a, 0x7ad8ff, 3, 0), B_('Valley King', 0xc8a07a, 0x8a1a8a, 0xffd23a, 7, 2)],
    },
    {
        id: 'frost', name: 'Frost Summit', icon: '❄️', hp: 6e7, pow: 40, wins: 120, mood: 'summit', floor: 0xeef8ff, floor2: 0xdcecfa, path: 0xc8e0f4, sea: 0x5ab4f0, sea2: 0xd8f8ff, rim: 0xffffff,
        rock: [0x9ab8d8, 0xe8f4ff, 0x6a8ab0], tree: 'pine', soft: 0x3a9aff, soft2: 0xffffff,
        walls: [B_('Snow Imp', 0xe8f4ff, 0x3a8ae8, 0xbfe8ff, 6, 0), B_('Ice Grunt', 0x9ad8ff, 0x2a4a8a, 0x7ad8ff, 2, 1), B_('Frostbite', 0xc8e8ff, 0x14243a, 0x5ac8ff, 0, 0, 2), B_('Glacier Guard', 0x7ab4e8, 0xe8f4ff, 0x3ab4ff, 7, 1),
            B_('Polar Brute', 0xffffff, 0x5a6a84, 0xbfe8ff, 2, 2), B_('Hail Ronin', 0xf2c9a0, 0x3a5a8a, 0x8ae8ff, 1, 0), B_('Blizzard Monk', 0xd8e8f4, 0xffffff, 0xffffff, 5, 0), B_('Crystal Fang', 0x8ae8ff, 0x5a2ae8, 0xc8a8ff, 4, 0, 2),
            B_('Rime Knight', 0xb8c8d8, 0x2a3a5a, 0x7ad8ff, 0, 1, 1), B_('Avalanche', 0xe8f0f8, 0x8a96a8, 0xffffff, 6, 2), B_('Frozen Oracle', 0xa8c8f0, 0x6a3ae8, 0xb45aff, 3, 0), B_('Aurora Blade', 0xf2c9a0, 0x2ad8a0, 0x7affd8, 0, 0),
            B_('Tundra Titan', 0x9aacb8, 0x3a404a, 0x3ae8ff, 6, 2), B_('Ice Empress', 0xe0f0ff, 0x3a6ae8, 0xbfe8ff, 7, 0), B_('Frost Tyrant', 0x5a8ad8, 0xe8f4ff, 0x5ae8ff, 4, 2, 1)],
    },
    {
        id: 'volcano', name: 'Magma Crater', icon: '🌋', hp: 3.6e15, pow: 1600, wins: 14000, mood: 'canyon', floor: 0x8a6a5a, floor2: 0x7e5e50, path: 0xd8b088, sea: 0xff5a1a, sea2: 0xffc23a, rim: 0xe8c8a0,
        rock: [0x5a3a2e, 0x8a5a3e, 0x2a1a16], tree: 'dead', soft: 0xff5a1a, soft2: 0xffd21e,
        walls: [B_('Ash Imp', 0x8a8480, 0x3a2a24, 0xff8a3a, 6, 0), B_('Cinder Grunt', 0xd8703a, 0x2a1a12, 0xff6a1a, 2, 1), B_('Lava Hound', 0xc81a1a, 0x3a1e14, 0xff5a0a, 3, 0, 2), B_('Ember Monk', 0xf2c9a0, 0xff6a1a, 0xffb43a, 2, 0),
            B_('Scorch Brute', 0x6a4a3a, 0xff4a0a, 0xff8a2a, 6, 2), B_('Magma Fist', 0xff5a2a, 0x2a1410, 0xffd23a, 0, 1), B_('Obsidian Guard', 0x2a1e34, 0x8a5aff, 0xb45aff, 7, 1, 1), B_('Flare Ronin', 0xf2c9a0, 0xe8a01e, 0xffe24a, 1, 0),
            B_('Inferno Ape', 0x8a3a24, 0x1e1008, 0xff5a1a, 3, 2), B_('Pyre Knight', 0x4a2a20, 0xff7a1a, 0xffc23a, 0, 1, 1), B_('Volcan', 0x3a1e14, 0xff3a0a, 0xff6a0a, 6, 2, 2), B_('Molten Sage', 0xffb45a, 0x8a1a0a, 0xffd23a, 3, 0),
            B_('Blaze Titan', 0xff6a1a, 0x2a1410, 0xffe24a, 4, 2), B_('Phoenix Queen', 0xffd2a0, 0xff3a1a, 0xffd23a, 7, 0), B_('Magma Overlord', 0x2a1410, 0xff5a0a, 0xff3a0a, 6, 2, 1)],
    },
    {
        id: 'neon', name: 'Star Citadel', icon: '🌌', hp: 2e23, pow: 64000, wins: 1.7e6, mood: 'swamp', floor: 0x3a3a5a, floor2: 0x343452, path: 0x6a6a9a, sea: 0x1a1240, sea2: 0x3af0ff, rim: 0xff4ad8,
        rock: [0x2a2848, 0x4a4078, 0x14122a], tree: 'neon', soft: 0x3af0ff, soft2: 0xff4ad8,
        walls: [B_('Star Cadet', 0xf2c9a0, 0x3a2ab8, 0x3af0ff, 0, 0), B_('Comet Grunt', 0x7a8aff, 0x14122a, 0x7ad8ff, 2, 1), B_('Nebula Imp', 0xc85ab4, 0x2a1e48, 0xff4ad8, 6, 0), B_('Meteor Brute', 0x6a6a7a, 0xff8a2a, 0xffb43a, 2, 2),
            B_('Orbit Monk', 0xe8e0ff, 0x7a2ae8, 0xc8a8ff, 5, 0), B_('Void Fang', 0x2a1e48, 0x0a0820, 0xb45aff, 4, 0, 2), B_('Pulsar Knight', 0xd8dce8, 0x3af0ff, 0x3af0ff, 0, 1, 1), B_('Quasar Ronin', 0xf2c9a0, 0xff4ad8, 0xff7ad8, 1, 0),
            B_('Gravity Ape', 0x5a4aa8, 0x14122a, 0x7a5aff, 3, 2), B_('Solar Sage', 0xffe07a, 0xe8a010, 0xffe24a, 3, 0), B_('Nova Titan', 0xffffff, 0x3a2ab8, 0xffffff, 7, 2), B_('Eclipse Queen', 0x2a2a34, 0xffd23a, 0xffd23a, 7, 0),
            B_('Black Hole', 0x0a0820, 0x5a2ae8, 0xb45aff, 2, 2, 1), B_('Galaxy Warden', 0x3a2ab8, 0xff5ad8, 0x3af0ff, 4, 1), B_('Cosmic Emperor', 0x7a5aff, 0xffd23a, 0xff4ad8, 7, 2, 1)],
    },
];
// a boss's Power, and what beating it pays
// every stage's boss is about 3.3x the last, and the first already needs a little training (12 Power)
const BOSS_POW = [12, 45, 160, 480, 1500, 4600, 15000, 50000, 170000, 560000, 1900000, 6200000, 21000000, 70000000, 240000000];
const BOSS_WINS = [5, 8, 12, 18, 26, 36, 50, 70, 95, 130, 175, 235, 320, 430, 580];
export const wallOf = (w, k) => WORLDS[w].walls[k];
export const wallHp = (w, k) => Math.round(BOSS_POW[k] * WORLDS[w].hp);
export const bossPow = wallHp;
export const padWins = (w, k) => BOSS_WINS[k] * WORLDS[w].wins;
// the furthest boss worth fighting now: beaten before (or the next one), and one you'd beat with some tapping
// how many stage doors are open: the bosses beaten this rebirth, from the first, one after another (a rebirth shuts them all again)
export const doorsOpen = (p, w) => { let n = 0; while (n < WALLS_N && p.padsDone && p.padsDone[w + ':' + n]) n++; return n; };
// a boss pushes harder the further in it stands: x1 at Stage 1, x2.1 at Stage 15
export const stageBs = (k) => 1 + 0.08 * Math.max(0, k);
export function frontierOf(p, power, w, bs) {
    const best = Math.min(WALLS_N - 1, doorsOpen(p, w));
    let k = 0;
    for (let i = 1; i <= best; i++) { if (clashOdds(power * beamCore(p), wallHp(w, i), (bs || 1) * stageBs(i)) !== 'no') k = i; else break; }
    return k;
}
// the first win over a boss each rebirth pays this much more
export const FIRST_PAD = 3;
export const worldOpen = (p, w) => w === 0 || ((p.bests && p.bests[w - 1]) || 0) >= WALLS_N;

// ----- a title over your head: how many bosses you've beaten -----
const TITLES = [[0, 'Novice'], [3, 'Trainee'], [8, 'Fighter'], [15, 'Brawler'], [25, 'Beam Adept'], [40, 'Champion'], [60, 'Warlord'], [100, 'Ascended'], [160, 'Legend']];
export const titleOf = (broken) => { let t = TITLES[0][1]; for (const [n, name] of TITLES) if ((broken || 0) >= n) t = name; return t; };

// ----- the wheel: one spin's prizes (weights) -----
export const SPIN = [
    { w: 22, xp: 1, text: 'Power', color: '#ff5a5a' }, { w: 18, wins: 1, text: 'Wins', color: '#ffd028' }, { w: 14, gems: 5, text: '5 Energy', color: '#3ab4ff' },
    { w: 12, xp: 3, text: 'Big Power', color: '#ff8a5a' }, { w: 10, wins: 3, text: 'Big Wins', color: '#ff9a1a' }, { w: 10, x2: 10, text: 'x2 Power', color: '#46ec50' },
    { w: 8, gems: 15, text: '15 Energy', color: '#7a4aff' }, { w: 6, wins: 10, text: 'Huge Wins', color: '#3ad8ff' },
];
// a spin's prize grows with what you've reached
export function spinPrize(s, p) {
    const best = padWins(p.world || 0, Math.min(WALLS_N - 1, Math.max(0, ((p.bests && p.bests[p.world || 0]) || 1) - 1)));
    return { power: s.xp ? Math.round(s.xp * xpNeed(p.lv || 1) * 0.35) : 0, wins: s.wins ? Math.round(s.wins * (1 + best)) : 0, gems: s.gems || 0, x2: s.x2 || 0 };
}

// ----- daily tasks -----
export const TASKS = lookup({
    wins: { text: 'Collect Wins', icon: '🏆', n: 60, gems: 6, wins: 6 },
    punches: { text: 'Blast 800 times', icon: '⚡', n: 800, gems: 5, wins: 4 },
    broken: { text: 'Beat bosses', icon: '⚡', n: 12, gems: 6, wins: 5 },
    levels: { text: 'Level Up', icon: '⭐', n: 8, gems: 6, wins: 5 },
    hatch: { text: 'Hatch Eggs', icon: '🥚', n: 5, gems: 5, wins: 4 },
    spins: { text: 'Spin the Wheel', icon: '🎡', n: 2, gems: 5, wins: 3 },
    megas: { text: 'Land Mega Blasts', icon: '💥', n: 25, gems: 5, wins: 4 },
    clashes: { text: 'Fight beam clashes', icon: '🔆', n: 15, gems: 6, wins: 5 },
});
const TASK_POOL = ['punches', 'broken', 'levels', 'hatch', 'spins', 'megas', 'clashes'];
export const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
export const dayLeft = (ms) => 86400 - Math.floor(ms / 1000) % 86400;
export function tasksFor(day) {
    let h = 2166136261;
    for (let i = 0; i < day.length; i++) { h ^= day.charCodeAt(i); h = Math.imul(h, 16777619); }
    const r = rngFrom(h >>> 0), pool = TASK_POOL.slice(), out = ['wins'];
    while (out.length < 3) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    return out;
}

// ----- quests: always a next goal (shown at the top of the screen); they pay as soon as they're done -----
export const QUESTS = [
    { kind: 'power', n: 15, text: 'Train your way to 15 Power', gems: 2 },
    { kind: 'best', n: 1, text: 'Beat ' + WORLDS[0].walls[0].name, wins: 2 },
    { kind: 'glove', n: 1, text: 'Buy the ' + GLOVES[1].name, gems: 3 },
    { kind: 'best', n: 2, text: 'Beat ' + WORLDS[0].walls[1].name, gems: 2 },
    { kind: 'hatch', n: 1, text: 'Hatch an Egg', wins: 2 },
    { kind: 'best', n: 3, text: 'Beat ' + WORLDS[0].walls[2].name, gems: 3 },
    { kind: 'lv', n: 5, text: 'Reach Level 5', wins: 3 },
    { kind: 'megas', n: 3, text: 'Land 3 Mega Blasts', gems: 3 },
    { kind: 'upgrades', n: 1, text: 'Buy an upgrade', gems: 3 },
    { kind: 'glove', n: 2, text: 'Buy the ' + GLOVES[2].name, wins: 6 },
    { kind: 'lv', n: 10, text: 'Hit the Level cap: Level 10', gems: 4 },
    { kind: 'rebirths', n: 1, text: 'Rebirth: x1.5 Power and the ' + POSTS[1].name, gems: 10 },
    { kind: 'best', n: 5, text: 'Beat ' + WORLDS[0].walls[4].name, wins: 15 },
    { kind: 'hatch', n: 5, text: 'Hatch 5 Eggs', gems: 5 },
    { kind: 'trail', n: 1, text: 'Get a trail', wins: 8 },
    { kind: 'broken', n: 25, text: 'Win 25 beam clashes', gems: 8 },
    { kind: 'glove', n: 4, text: 'Buy the ' + GLOVES[4].name, gems: 8 },
    { kind: 'best', n: 8, text: 'Beat ' + WORLDS[0].walls[7].name, wins: 60 },
    { kind: 'rebirths', n: 3, text: 'Rebirth 3 times: the ' + POSTS[2].name, gems: 15 },
    { kind: 'asc', n: 1, text: 'Ascend for the first time', gems: 25 },
    { kind: 'spins', n: 5, text: 'Spin the wheel 5 times', gems: 6 },
    { kind: 'punches', n: 5000, text: 'Blast 5,000 times', wins: 120 },
    { kind: 'best', n: 11, text: 'Beat ' + WORLDS[0].walls[10].name, gems: 20 },
    { kind: 'glove', n: 6, text: 'Buy the ' + GLOVES[6].name, wins: 500 },
    { kind: 'best', n: 15, text: 'Beat ' + WORLDS[0].walls[14].name + ': a new world!', gems: 40 },
    { kind: 'asc', n: 3, text: 'Ascend 3 times', gems: 40 },
    { kind: 'broken', n: 250, text: 'Win 250 beam clashes', gems: 30 },
    { kind: 'hatch', n: 50, text: 'Hatch 50 Eggs', gems: 40 },
    { kind: 'punches', n: 50000, text: 'Blast 50,000 times', gems: 60 },
];

// ----- rewards: the 7-day daily reward, playtime gifts, codes, the Energy shop -----
export const DAILY = [
    { power: 40 }, { spins: 2 }, { wins: 15 }, { gems: 10 }, { power: 400 }, { x2: 30 }, { wins: 150, gems: 30 },
];
export function dailyStatus(d, now) {
    const today = dayKey(now), yest = dayKey(now - 86400000);
    if (!d || !d.last) return { can: true, day: 0, streak: 0 };
    if (d.last === today) return { can: false, day: d.streak % 7, streak: d.streak };
    const streak = d.last === yest ? d.streak : 0;
    return { can: true, day: streak % 7, streak };
}
// FREE gifts for playing (minutes into this session)
export const GIFTS = [
    { min: 2, power: 60 }, { min: 5, wins: 12 }, { min: 9, spins: 1 }, { min: 14, gems: 8 }, { min: 20, wins: 50 }, { min: 30, x2: 15 }, { min: 45, wins: 200, gems: 10 },
    { min: 60, gems: 15 }, { min: 80, spins: 2, wins: 400 }, { min: 100, x2: 20, gems: 15 }, { min: 120, wins: 1000, gems: 25 },
];
export const CODES = lookup({
    BEAM: { power: 100 }, CLASH: { gems: 5 }, ASCEND: { wins: 10 }, BLOXITY: { spins: 2 }, LEGION: { gems: 5 }, KAPOW: { wins: 8, power: 60 },
});
export const PACKS = [
    { id: 'p1', gems: 10, wins: 20 }, { id: 'p2', gems: 30, wins: 90 }, { id: 'p3', gems: 80, wins: 320 },
];
// a reward's Power grows with your Level (what the server pays, and what the screen promises)
export const rewardPower = (r, lv) => (r.power ? Math.round(r.power * Math.max(1, Math.pow(1.3, (lv || 1) - 1) * 0.4)) : 0);
// HTML: a Win (a trophy) and Power (a flame) are drawn (classes "wc", "pc"), Energy is ⚡
export function rewardText(r, plain) {
    return [r.power ? fmt(r.power) + (plain ? ' Power' : ' <i class="pc"></i>') : '', r.wins ? fmtComma(r.wins) + (plain ? ' Wins' : ' <i class="wc"></i>') : '', r.gems ? r.gems + (plain ? ' Energy' : ' ⚡') : '', r.spins ? r.spins + (r.spins > 1 ? ' spins' : ' spin') : '', r.x2 ? 'x2 Power ' + r.x2 + ' min' : ''].filter(Boolean).join(' + ');
}

// ----- Boxity leaderboards (declared by the client right after init, reported by the server from server-owned state). The first
// declaration creates a board; later edits happen in the Boxity dashboard, so these ids and settings are permanent -----
export const LEADERBOARDS = [
    { id: 'power', label: 'Power', order: 'desc', mode: 'best', format: 'compact', reset: 'none' },
    { id: 'wins', label: 'Wins', order: 'desc', mode: 'sum', format: 'compact', reset: 'weekly' },
    { id: 'bosses', label: 'Bosses Beaten', order: 'desc', mode: 'sum', format: 'number', reset: 'weekly' },
    { id: 'rebirths', label: 'Rebirths', order: 'desc', mode: 'best', format: 'number', reset: 'none' },
];

export const BOT_NAMES = [
    'BeamBoy', 'KiMaster', 'NovaNia', 'ZapJack', 'xXBlastXx', 'SparkMia', 'BoltBen', 'FlashHannah', 'CometNed', 'PulsePaula',
    'TurboBo', 'GritGus', 'TitanTess', 'BlazeBella', 'SolarSam', 'RocketRay', 'HyperHal', 'PowerPip', 'Brawler99', 'StrongSue',
];

// ----- helpers -----
export function rngFrom(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export function fmt(v) {
    v = Math.floor(v || 0);
    if (v < 1000) return String(v);
    const u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];
    let i = 0, x = v;
    while (x >= 1000 && i < u.length - 1) { x /= 1000; i++; }
    return (x >= 100 ? Math.floor(x) : Math.floor(x * 100) / 100) + u[i];
}
export const fmtComma = (v) => { const s = String(Math.floor(v || 0)); return s.length < 4 || /e/.test(s) ? s : s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
export function clock(s) {
    s = Math.max(0, Math.floor(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0');
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
