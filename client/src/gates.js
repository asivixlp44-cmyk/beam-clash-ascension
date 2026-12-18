// The Stages of a world: at each one a great white frame of blocks across the way, its energy gate shut until you beat the boss
// standing on the red mat in front of it; STAGE N over the frame in big blue letters, and while it's shut, who to beat to open it.
// The gates are drawn in one instanced draw (a flowing barrier in the colour of the boss who keeps it); the bosses are their own little
// models (bosses.js), only near ones drawn.
import { T, V3, billboard, camera } from './engine.js';
import { Kit, glowVCMaterial } from './geo.js';
import { CU } from './clock.js';
import { makeBoss, bossHeight } from './bosses.js';
import { BossMind } from './bossact.js';
import * as FX from './fx.js';
import { W, wallZ, bossAt } from '../../shared/world.js';
import { WORLDS, WALLS_N, wallHp, fmt } from '../../shared/config.js';

const shade = (c, k) => new T.Color(c).multiplyScalar(k).getHex();
// (frame k is the way on to the next stage: beat boss k, the boss in front of it, and it opens)
const frameLines = (k, B, open) => [
    { t: k + 1 < WALLS_N ? 'Stage ' + (k + 2) : 'Next world', c: '#3ab4ff', g: ['#d8f4ff', '#2a9aff'], s: '#08204a', px: 96, f: 'chunky' },
    open ? { t: 'DOOR OPEN! GO!', c: '#5aff5a', s: '#0a3010', px: 44, f: 'chunky' } : { t: 'Beat ' + B.name + ' to unlock!', c: '#ff3a3a', s: '#3a0a0a', px: 40, f: 'chunky' },
];
// a beaten boss's plate while it's gone: when it's back
const backLines = (k, B, secs) => [
    { t: 'STAGE ' + (k + 1), c: '#ffe24a', s: '#3a2400', px: 34 },
    { t: B.name + ' DEFEATED', c: '#7dff6b', s: '#0a3010', px: 46 },
    { t: 'Back in ' + secs + 's', c: '#ffffff', s: '#10203a', px: 38 },
];
const plateLines = (k, B, pow, locked) => [
    { t: 'STAGE ' + (k + 1), c: '#ffe24a', s: '#3a2400', px: 34 },
    { t: B.name, c: locked ? '#c8ccd8' : '#ffffff', s: '#10203a', px: 50 },
    { t: '⚡ ' + fmt(pow) + ' Power', c: locked ? '#a8acb8' : '#7ae8ff', s: '#0a2040', px: 38 },
];

// A stage door: one leaf of a pair of heavy steel doors (the left one; the right is the same turned round), from the seam in the
// middle (x 0) out to -w. Framed and barred, in panels with rivets, a neon strip down the seam and across the middle, half of a
// great gold lock on the seam. Drawn in a near-white steel, tinted toward the boss's colour per door.
function doorLeafGeo(w, h) {
    const K = new Kit({ glow: true }), steel = 0xb4bccf, dark = 0x5a627a, panel = 0x98a0b6, rivet = 0xeef0f6, so = { soft: true };
    K.box(-w / 2, h / 2, 0, w, h, 1.1, steel, so);
    // the frame round it, standing proud
    K.box(-w / 2, h - 0.5, 0, w, 1, 1.5, dark, so); K.box(-w / 2, 0.5, 0, w, 1, 1.5, dark, so); K.box(-w + 0.5, h / 2, 0, 1, h, 1.5, dark, so);
    // panels, two across and three up, each with a rivet in its corners
    const pw = (w - 2.6) / 2, ph = (h - 4) / 3;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
        const cx = -1.6 - pw / 2 - i * (pw + 0.6), cy = 1.5 + ph / 2 + j * (ph + 0.5);
        for (const sz of [-1, 1]) {
            K.box(cx, cy, sz * 0.62, pw - 0.6, ph - 0.6, 0.16, panel, so);
            for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(cx + dx * (pw / 2 - 0.7), cy + dy * (ph / 2 - 0.7), sz * 0.74, 0.32, 0.32, 0.12, rivet);
        }
    }
    // two heavy bars across it
    for (const y of [h * 0.28, h * 0.72]) for (const sz of [-1, 1]) K.box(-w / 2, y, sz * 0.8, w - 0.4, 0.9, 0.3, dark, so);
    // the neon: down the seam, across the middle, along the bottom
    for (const sz of [-1, 1]) {
        K.box(-0.25, h / 2, sz * 0.75, 0.32, h - 1.2, 0.12, 0xffffff, { glow: 1 });
        K.box(-w / 2, h / 2, sz * 0.86, w - 1.6, 0.22, 0.1, 0xffffff, { glow: 1 });
        K.box(-w / 2, 1.15, sz * 0.82, w - 1.6, 0.18, 0.1, 0xffffff, { glow: 1 });
        // half the lock: a gold plate on the seam, the keyhole's half, a shackle's half
        K.box(-1.1, h / 2, sz * 0.95, 2.2, 3.4, 0.3, 0xffc21e, so);
        K.box(-0.35, h / 2 - 0.2, sz * 1.11, 0.7, 1.4, 0.06, 0x1a1420);
        K.box(-1.6, h / 2 + 2.4, sz * 0.9, 0.5, 1.6, 0.3, 0xe8ecf4, so); K.box(-0.8, h / 2 + 3.2, sz * 0.9, 1.6, 0.5, 0.3, 0xe8ecf4, so);
    }
    return K.geometry();
}

export class Gates {
    // wi: the world; kit: the static kit to add the pillars and arenas to (merged with the rest of the stretch)
    constructor(wi, group, kitOf, low, kitSOf) {
        const Wd = WORLDS[wi];
        this.w = wi; this.group = group; this.low = low; this.next = -1; this.hide = -1; this.solo = -1; this.gone = -1; this.pops = []; this.back = new Float64Array(WALLS_N); this.backS = new Int32Array(WALLS_N).fill(-1); this.lastT = 0; this.on = new Float32Array(WALLS_N).fill(1); this.want = new Float32Array(WALLS_N).fill(1); this.veil = -1; this.cell = 0;
        const hw = W.halfW, WH = [0xffffff, 0xf2f4f8, 0xe4e8f0, 0xf8f8fc], so = { soft: true, tile: 8 };
        for (let k = 0; k < WALLS_N; k++) {
            const K = kitOf(k), KS = kitSOf ? kitSOf(k) : K, z = wallZ(k), B = Wd.walls[k], b = bossAt(k), t = 4;
            // the frame: a column of white blocks either side, a lintel across, a crest of smaller blocks along its top
            for (const sx of [-1, 1]) {
                const x = sx * (hw - 2);
                for (let i = 0; i < 6; i++) K.box(x, t * (i + 0.5), z, t, t, t * 1.1, WH[(i + k + (sx > 0)) % 4], so);
                K.box(x + sx * 2.3, t * (1.5 + (k % 3)), z + 0.6, 1.6, 3.4, 3.4, WH[(k + 1) % 4], so);
                K.box(x - sx * 2.2, t * (3.5 + (k % 2)), z - 0.5, 1.4, 3, 3, WH[(k + 2) % 4], so);
            }
            for (let i = 0; i < 9; i++) K.box(-hw + 2 - t / 2 + (hw * 2) * (i + 0.5) / 9 + t / 2 - t / 2, W.wallH + t / 2 + 0.5, z, (hw * 2) / 9 + 0.02, t, t * 1.1, WH[(i + k) % 4], so);
            for (let i = 0; i < 9; i += 2) K.box(-hw + (hw * 2) * (i + 0.5) / 9, W.wallH + t + 1.7, z, 2.8, 2.4, 2.8, WH[i % 4], so);
            // a stripe of the boss's colour round the opening
            K.box(0, W.wallH + 0.35, z + 2.25, hw * 2 - 6, 0.5, 0.2, B.c3, { glow: 1 });
            for (const sx of [-1, 1]) K.box(sx * (hw - 4.1), W.wallH / 2, z + 2.25, 0.5, W.wallH, 0.2, B.c3, { glow: 1 });
            // the stage in front: a light stone platform with a blue-grey studded edge, the red mat, a yellow pad and a purple one at its sides
            const zc = z + 15, D = 26, Wp = 26;
            KS.box(0, 0.1, zc, Wp, 0.2, D, 0xdedad0, { tile: 8 });
            for (const [x, zz, sx2, sz2] of [[-Wp / 2 + 0.6, zc, 1.2, D], [Wp / 2 - 0.6, zc, 1.2, D], [0, zc - D / 2 + 0.6, Wp, 1.2], [0, zc + D / 2 - 0.6, Wp, 1.2]]) KS.box(x, 0.24, zz, sx2, 0.3, sz2, 0x5a6a8a, { tile: 8 });
            KS.box(0, 0.22, b.z + 3, 15, 0.1, 16, 0xc8282e, { tile: 8 });
            K.box(0, 0.28, b.z + 3, 13.6, 0.04, 0.3, 0xffffff); K.box(0, 0.28, b.z - 4.6, 13.6, 0.04, 0.3, 0xffffff);
            for (const [sx, c] of [[-1, 0xffd23a], [1, 0xb45aff]]) { KS.box(sx * 10.3, 0.24, b.z + 3, 3.4, 0.14, 3.4, shade(c, 0.75), { tile: 8 }); KS.box(sx * 10.3, 0.3, b.z + 3, 2.8, 0.1, 2.8, c, { tile: 8 }); }
            // where you stand to fight: a white line across the mat
            K.box(0, 0.3, b.z + 10.6, 11, 0.05, 0.5, 0xffffff);
        }
        // ----- the doors: a pair of steel leaves in every gate, sliding apart into the walls when its boss is beaten -----
        this.leafW = W.halfW - 4;
        this.doorGeo = doorLeafGeo(this.leafW, W.wallH);
        this.doorMat = glowVCMaterial(CU.uNow); this.doorMat.side = T.DoubleSide;
        this.doors = new T.InstancedMesh(this.doorGeo, this.doorMat, WALLS_N * 2);
        const wh = new T.Color(0xffffff);
        this.doorC = Wd.walls.slice(0, WALLS_N).map((B) => new T.Color(B.c3).lerp(wh, 0.55));
        for (let i = 0; i < WALLS_N * 2; i++) this.doors.setColorAt(i, wh);
        this.doorCell = 0; this.doorsDirty = true;
        this.doors.frustumCulled = false; this.doors.renderOrder = 2;
        group.add(this.doors);
        this.packDoors(0);
        // the bosses and their plates
        // (built when you're a room away: only the first at load)
        this.bosses = []; this.minds = []; this.plates = []; this.frameSigns = []; this.soon = 0; this.was = false;
        this.locked = new Array(WALLS_N).fill(false); this.cleared = new Array(WALLS_N).fill(false);
        this.ensure(0);
    }
    // the boss of stage k, its plate and its gate's sign
    ensure(k) {
        if (k < 0 || k >= WALLS_N || this.bosses[k]) return;
        const B = WORLDS[this.w].walls[k], b = bossAt(k), bm = makeBoss(B), g = this.group;
        bm.root.position.set(b.x, 0.26, b.z);
        bm.root.visible = false;
        this.bosses[k] = bm; this.minds[k] = new BossMind(bm, k, b, this.low);
        this.plates[k] = billboard(plateLines(k, B, wallHp(this.w, k), this.locked[k]), 9, 512, new V3(b.x, bossHeight(B) + 2.6, b.z), g);
        this.frameSigns[k] = billboard(frameLines(k, B, this.cleared[k]), 17, 512, new V3(0, W.wallH + 10, wallZ(k) + 2.5), g);
        this.plates[k].visible = this.frameSigns[k].visible = false;
        this.backS[k] = -1;
    }
    // a boss not on show isn't in the scene at all: its bones cost nothing
    show(k, on) { const r = this.bosses[k].root; r.visible = on; if (on) { if (!r.parent) this.group.add(r); } else if (r.parent) { r.parent.remove(r); delete r.userData.cv; } }
    // next: the first boss you haven't beaten (its gate and every gate after it shut; it and those before it can be fought)
    setNext(next) {
        if (next === this.next) return;
        this.next = next;
        const Wd = WORLDS[this.w];
        for (let k = 0; k < WALLS_N; k++) {
            const lock = k > next;
            if (this.locked[k] !== lock) { this.locked[k] = lock; if (this.plates[k]) this.plates[k].userData.set(plateLines(k, Wd.walls[k], wallHp(this.w, k), lock)); }
        }
    }
    // the one door open (the boss just beaten), or -1: every other one shuts
    setOpen(k) {
        for (let i = 0; i < WALLS_N; i++) {
            const open = i === k;
            this.want[i] = open ? 0 : 1;
            if (this.cleared[i] !== open) { this.cleared[i] = open; if (this.frameSigns[i]) this.frameSigns[i].userData.set(frameLines(i, WORLDS[this.w].walls[i], open)); }
        }
    }
    // every door shut at once (you've been put somewhere else)
    shutAll() { this.setOpen(-1); for (let k = 0; k < WALLS_N; k++) if (this.on[k] < 1) { this.on[k] = 1; this.placeDoor(k); } }
    // far enough open to walk through
    passable(k) { return this.want[k] === 0 && this.on[k] < 0.5; }
    // a door's leaves: on[k] 1 shut, 0 slid all the way into the walls
    placeDoor() { this.doorsDirty = true; }
    // only the doors round the room you're in are drawn (a shut one hides the rest): each is 3,600 triangles, and all thirty
    // leaves at once were two thirds of everything a phone drew
    packDoors(cell) {
        const m4 = Gates.m4 || (Gates.m4 = new T.Matrix4());
        let n = 0;
        for (let k = Math.max(0, cell - 2); k <= Math.min(WALLS_N - 1, cell + 2); k++) {
            // (a door open all the way is out of sight in the walls: not drawn at all)
            if (this.on[k] <= 0.001 || k === this.veil) continue;
            const z = wallZ(k), off = (1 - this.on[k]) * (this.leafW + 1.2);
            for (const s of [1, -1]) { this.doors.setMatrixAt(n, m4.makeScale(s, 1, 1).setPosition(-s * off, 0, z)); this.doors.setColorAt(n++, this.doorC[k]); }
        }
        this.doors.count = n; this.doors.instanceMatrix.needsUpdate = true; this.doors.instanceColor.needsUpdate = true;
        this.doorCell = cell; this.doorsDirty = false;
    }
    boss(k) { this.ensure(k); return this.bosses[k]; }
    // a boss beaten into pieces: gone till t (the game's clock), its plate counting down, then back
    kill(k, t) { this.back[k] = t; }
    isDead(k) { return this.back[k] > this.lastT; }
    // a rebirth: every boss back at once
    reviveAll() { for (let k = 0; k < WALLS_N; k++) if (this.back[k]) this.back[k] = this.lastT || 1e-6; }
    // a boss beaten into pieces, back on its stage: it grows back in, a sparkle round it
    pop(k) { const bm = this.bosses[k]; if (!bm) return; this.pops.push({ k, t: 0 }); bm.root.scale.setScalar(0.01); }
    // every frame: the near bosses drawn and breathing (the one you're fighting is posed by the clash)
    // (cell: the room you're in, the only one drawn: its doors are shut)
    update(t, cx, cz, cell) {
        this.cell = cell;
        const dt = Math.min(0.1, Math.max(0, t - (this.lastT || t))); this.lastT = t;
        const Wd = WORLDS[this.w];
        // this room's boss; a moment later, the next one's, before its door can open
        if (cell < WALLS_N && !this.bosses[cell]) { this.ensure(cell); this.soon = t + 1.5; } else if (t > this.soon && this.solo < 0) this.ensure(cell + 1);
        // just through a door, the camera still on its far side: that door isn't drawn (you'd be looking at its back)
        const veil = cell > 0 && camera.position.z > wallZ(cell - 1) - 1.6 ? cell - 1 : -1;
        if (veil !== this.veil) { const v0 = this.veil; this.veil = veil; if (v0 >= 0) this.placeDoor(v0); if (veil >= 0) this.placeDoor(veil); }
        // a door shutting: quick, and dust where the leaves meet
        if (this.solo < 0) for (let k = 0; k < WALLS_N; k++) if (this.on[k] < this.want[k]) {
            this.on[k] = Math.min(1, this.on[k] + dt / 0.4); this.placeDoor(k);
            if (this.on[k] >= 1) for (let i = -1; i < 2; i++) FX.dust(FX.tmpV.set(i * 5, 0.3, wallZ(k)), this.low ? 2 : 5, 1.2, 0xc8ccd8);
        }
        // a gate opening: a flash and sparks all across it, then it flickers and fades away over a second and a half
        if (this.solo < 0) for (let k = 0; k < WALLS_N; k++) {
            if (this.on[k] <= this.want[k]) continue;
            if (this.on[k] >= 1) {
                const z = wallZ(k), c = Wd.walls[k].c3;
                FX.ring(FX.tmpV.set(0, W.wallH / 2, z), c, W.halfW, 1.1, new V3(0, 0, 1));
                for (let i = 0; i < 9; i++) FX.popSpark(FX.tmpV.set(-W.halfW + 5 + i * (W.halfW * 2 - 10) / 8, 1 + (i % 3) * W.wallH / 3, z), c);
                FX.sparkleColumn(FX.tmpV.set(0, 0, z), c);
            }
            // (slow to start, the bolts giving; then rolling apart)
            this.on[k] = Math.max(this.want[k], this.on[k] - dt / 1.2 * (0.35 + 1.3 * (1 - this.on[k])));
            this.placeDoor(k);
        }
        for (let k = 0; k < WALLS_N; k++) {
            if (!this.back[k]) continue;
            const left = Math.ceil(this.back[k] - t);
            if (left <= 0) { this.back[k] = 0; this.backS[k] = -1; if (!this.bosses[k]) continue; this.minds[k].reset(); this.plates[k].userData.set(plateLines(k, Wd.walls[k], wallHp(this.w, k), !!this.locked[k])); this.pop(k); continue; }
            if (left !== this.backS[k] && this.plates[k]) { this.backS[k] = left; this.plates[k].userData.set(backLines(k, Wd.walls[k], left)); }
        }
        for (let i = this.pops.length - 1; i >= 0; i--) {
            const p = this.pops[i], bm = this.bosses[p.k]; p.t += dt;
            const u = Math.min(1, p.t / 0.7), s = u < 1 ? 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * 0.12 : 1;
            bm.root.scale.setScalar(Math.max(0.01, s));
            if (u >= 1) this.pops.splice(i, 1);
        }
        if (cell !== undefined && (this.doorsDirty || cell !== this.doorCell)) this.packDoors(cell);
        const solo = this.solo >= 0;
        for (let k = 0; k < WALLS_N; k++) {
            const bm = this.bosses[k];
            if (!bm) continue;
            const r = bm.root, d = Math.hypot(r.position.x - cx, r.position.z - cz), on = d < 190 && (k === cell || (k === cell + 1 && this.on[cell] < 1));
            this.plates[k].visible = !solo && on && k !== this.hide; this.frameSigns[k].visible = !solo && on;
            this.show(k, solo ? k === this.solo && k !== this.gone : on && !this.back[k]);
            // (a clash starting, the clash posing it from here; or over: back on its spot)
            if (solo !== this.was && (on || k === this.solo)) { this.minds[k].reset(); bm.snap(); }
            if (!solo && on && k !== this.hide && !this.back[k]) { this.minds[k].update(dt, t, cx, cz); this.plates[k].position.x = r.position.x; }
        }
        this.was = solo;
    }
    dispose() {
        for (const b of this.bosses) if (b) b.dispose();
        for (const p of this.plates.concat(this.frameSigns)) { if (!p) continue; if (p.userData.ownTex) p.material.map.dispose(); p.material.dispose(); }
        this.doorGeo.dispose(); this.doorMat.dispose(); this.doors.dispose();
    }
}
