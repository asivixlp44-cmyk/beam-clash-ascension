// A world on the ground: the valley (the plaza) at the south end, walled in by terraced brick cliffs, and the Stages going off to
// the north (-z): a straight way between terraces with a great white frame every so often (its energy gate shut until you beat the
// boss on the red mat in front of it). Both sides build from these numbers: the client draws it and moves you on it, the server checks
// where you say you are. Your gates are your own: everyone else's are on their screens.
import { WORLDS, WALLS_N, POSTS, EGGS, GLOVES } from './config.js';

export const W = {
    spawn: { x: 0, z: 84 },
    plaza: { x0: -74, x1: 74, z0: 44, z1: 118 },
    halfW: 17,                    // half the Gauntlet's width
    wallH: 20,                    // a gate's height
    wallT: 3,                     // its thickness
    gap: 44,                      // from one gate to the next
    first: 22,                    // where the first gate stands
    punchGap: 1.5,                // how close you get to a gate still shut
};
export const wallZ = (k) => W.first - k * W.gap;
// a boss: on its arena in front of its gate, facing you; where you stand to Fight it
export const bossAt = (k) => ({ x: 0, z: wallZ(k) + 10 });
export const fightSpot = (k) => ({ x: 0, z: wallZ(k) + 23 });
// the arena in front of gate k (its red mat): from the gate to this far out, this wide each way
export const ARENA_D = 30, ARENA_HW = 13;
// the boss whose arena you're on, or -1
export const stageAt = (z) => { for (let k = 0; k < WALLS_N; k++) { const d = z - wallZ(k); if (d > 0 && d < ARENA_D + 4) return k; } return -1; };
export const northEnd = wallZ(WALLS_N - 1) - 36;
// the arch at the far end: through it, the next world
export const endPortal = { x: 0, z: northEnd + 6, r: 9 };
// which wall you can reach from here, or -1 (the first still standing is the only one that counts)
export const wallNear = (k, z, reach) => (k < WALLS_N && z - wallZ(k) <= reach ? k : -1);
// how far north your gates let you go: the south face of the first one still shut
export const lockZOf = (next) => (next >= WALLS_N ? -1e9 : wallZ(next) + W.wallT / 2 + W.punchGap);
// which room you're in: 0 the valley and Stage 1, k the one between door k-1 and door k, WALLS_N past the last. Every door is shut;
// the one ahead opens only for a while after you beat its boss, and shuts again behind you (the server: PunchRoom onMove; the
// client: main.js doorTick). DOOR_N: how far past a door's middle you're through it
export const cellOf = (z) => { let c = 0; while (c < WALLS_N && z < wallZ(c)) c++; return c; };
export const DOOR_N = 3.1;
export const inGauntlet = (z) => z < W.plaza.z0;

// what stands in the valley. From the spawn you look north up the way to the Stages (through a great white frame). Down the west
// side, on a raised terrace, the Training Dummies in a row, facing in; down the east side, on a long stone platform, every Belt lying on
// its red pad (walk onto the next one to buy it); behind you, the leaderboards with the Eggs on pedestals in front of them; either side
// of the way north, the Worlds portal and the Ascend gate.
export const worldsPortal = { x: -32, z: 58, r: 8 };
export const ascendGate = { x: 32, z: 58, r: 9 };
// (kept for old callers: there's no Belt Shop or Upgrades shed in the valley any more, they're in the HUD)
export const gloveShop = { x: 61, z: 84, r: 0 };
export const upgradeShed = { x: 0, z: 92, r: 0 };
export const boards = [{ x: -30, z: 117 }, { x: 0, z: 117 }, { x: 30, z: 117 }];
// the Training Dummies: a row down the west terrace, each facing east (+x), you stand east of it
const POST_SPOTS = []; for (let i = 0; i < 9; i++) POST_SPOTS.push([-61, 51 + i * 8]);
export const postSpot = (i) => ({ x: POST_SPOTS[i][0], z: POST_SPOTS[i][1] });
export const POST_R = 4.9;       // round a dummy: stand here and you train on it
// a Training Dummy: a wooden post on a base, a target on its chest at chest height, a little bigger every tier
export const BAG_Y = 3.9;        // the height of the target (a character's chest)
export const BAG_R = 1.35;       // the post's radius, before its own size
export const DUMMY_H = 7.2;      // how tall a dummy is
export const postScale = (i) => 1 + i * 0.04;
// where a character stands to punch dummy i, facing it (slot 0 is yours, straight out in front of it to the east; the others round
// it), and the point their punches land on. A fan of 7: everyone at the same dummy sees the others train
const BAG_SLOTS = [0, -0.66, 0.66, -1.32, 1.32, -1.98, 1.98];
export const BAG_SLOTS_N = BAG_SLOTS.length;
export function bagStand(i, slot, o) {
    const s = POST_SPOTS[i], r = BAG_R * postScale(i), a = BAG_SLOTS[slot || 0] || 0, d = r + 3.5;
    // a: the angle round the dummy from due east (+x)
    const sx = Math.cos(a), sz = Math.sin(a);
    o.x = s[0] + sx * d; o.z = s[1] + sz * d; o.ry = Math.atan2(-sx, -sz);
    o.tx = s[0] + sx * r; o.ty = BAG_Y + 0.6; o.tz = s[1] + sz * r;
    return o;
}
// the dummy whose ground you're on, or -1
export function postAt(x, z, r) { for (let i = 0; i < POSTS.length; i++) { const s = POST_SPOTS[i]; if ((s[0] - x) ** 2 + (s[1] - z) ** 2 < (r ?? POST_R) ** 2) return i; } return -1; }
// are you near this dummy? (not "which is nearest": near enough to two, you're still near the one you're on)
export const nearPost = (i, x, z, r) => { const s = POST_SPOTS[i]; return !!s && (s[0] - x) ** 2 + (s[1] - z) ** 2 < r * r; };
// the Eggs: on pedestals in front of the leaderboards, four either side of the spawn
const JB_SPOTS = [[-44, 106], [-34, 106], [-24, 106], [-14, 106], [14, 106], [24, 106], [34, 106], [44, 106]];
export const jbSpot = (i) => ({ x: JB_SPOTS[i][0], z: JB_SPOTS[i][1] });
export const JB_R = 4.6;
void EGGS;
// the Belts: a row of red pads down the east platform, the first at the south end
export const BELT_N = GLOVES.length;
export const beltSpot = (i) => ({ x: 61, z: 113 - i * 4 });
export const BELT_R = 1.9;
export const beltAt = (x, z) => { for (let i = 0; i < BELT_N; i++) { const s = beltSpot(i); if (Math.abs(s.x - x) < BELT_R && Math.abs(s.z - z) < BELT_R) return i; } return -1; };

// ----- a world's physics: flat ground, boxes for what stands on it, and how far your walls let you go -----
const cache = new Map();
export function hubFor(w) {
    if (cache.has(w)) return cache.get(w);
    const Wd = WORLDS[w] || WORLDS[0], solids = [];
    const box = (x, y0, y1, z, sx, sz) => solids.push({ min: [x - sx / 2, y0, z - sz / 2], max: [x + sx / 2, y1, z + sz / 2] });
    for (const s of [-1, 1]) box(worldsPortal.x + s * 8.6, 0, 20, worldsPortal.z, 3.2, 3.2);
    for (const s of [-1, 1]) box(ascendGate.x + s * 8.6, 0, 20, ascendGate.z, 3.2, 3.2);
    for (const b of boards) box(b.x, 0, 16, b.z, 24, 1.6);
    // a Training Dummy's post (you punch it from round its mat)
    for (let i = 0; i < POST_SPOTS.length; i++) { const s = POST_SPOTS[i], r = BAG_R * postScale(i); box(s[0], 0, DUMMY_H * postScale(i), s[1], r * 1.6, r * 1.6); }
    for (let i = 0; i < JB_SPOTS.length; i++) { const s = JB_SPOTS[i]; box(s[0], 0, 8, s[1], 4.4, 4.4); }
    const T = { w, Wd, solids };
    T.make = (lock) => ({ solids, floor: 0, clamp(b) { clampHub(b, lock); } });
    T.world = T.make(null);
    cache.set(w, T);
    return T;
}
function clampHub(b, lock) {
    const P = W.plaza, hw = W.halfW - 0.8;
    if (b.z >= P.z0) {
        if (b.x < P.x0 + 1) { b.x = P.x0 + 1; if (b.vx < 0) b.vx = 0; } else if (b.x > P.x1 - 1) { b.x = P.x1 - 1; if (b.vx > 0) b.vx = 0; }
        if (b.z > P.z1 - 1) { b.z = P.z1 - 1; if (b.vz > 0) b.vz = 0; }
    } else if (Math.abs(b.x) > hw) {
        // the plaza's north edge, either side of the Gauntlet's mouth; further up, the canyon's sides
        if (b.z > P.z0 - 3) { b.z = P.z0 + 0.01; if (b.vz < 0) b.vz = 0; } else { b.x = Math.sign(b.x) * hw; b.vx = 0; }
    }
    if (b.z < northEnd + 1) { b.z = northEnd + 1; if (b.vz < 0) b.vz = 0; }
    // the doors: you can't walk or jump through one that's shut, the one ahead (lock.z) or the one behind you (lock.s)
    if (lock && b.z > lock.s) { b.z = lock.s; if (b.vz > 0) b.vz = 0; }
    if (lock && b.z < lock.z) { b.z = lock.z; if (b.vz < 0) b.vz = 0; }
}
