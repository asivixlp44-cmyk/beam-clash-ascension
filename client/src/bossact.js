// What a boss does on its stage, so it never stands there waiting. Till you're near it trains: punches and kicks at the air, push-ups,
// power pulled up out of the ground, a ball of energy thrown at the sky; the monks and sages sit on the air, the giants pound the floor.
// Come close and it sees you: it turns, roars, and squares up, stepping side to side, beckoning, throwing punches, its eyes on you.
import { V3 } from './engine.js';
import * as FX from './fx.js';
import { kiBlast } from './kiblast.js';
import { neonSpray } from './neon.js';
import { playAsmr } from './audio.js';

const SEES = 23, FORGETS = 30; // how near you are when it sees you, how far when it's back to its training
const SECS = { jabs: 2.1, kick: 1.1, power: 2.8, flex: 2.6, beckon: 1.8, loosen: 2.6, meditate: 8, pushups: 6.5, sphere: 2.8, slam: 1.7, roar: 1.7, guard: 1.5, walk: 2.2, idle: 2 };
const pv = new V3(), qv = new V3();
// [on its own, with you there]
function plans(B) {
    if (B.hair === 5 || /Monk|Sage|Oracle|Pupil/.test(B.name)) return [['meditate', 'sphere', 'loosen', 'walk', 'meditate', 'kick', 'jabs'], ['guard', 'sphere', 'beckon', 'step', 'power', 'kick']];
    if (B.build === 2 || /Ape/.test(B.name)) return [['slam', 'flex', 'walk', 'pushups', 'power', 'loosen'], ['guard', 'slam', 'beckon', 'step', 'flex', 'jabs']];
    if (B.hair === 7) return [['flex', 'sphere', 'walk', 'power', 'idle', 'jabs'], ['beckon', 'guard', 'power', 'step', 'sphere', 'jabs']];
    return [['jabs', 'kick', 'walk', 'pushups', 'power', 'loosen', 'jabs', 'sphere'], ['guard', 'jabs', 'step', 'beckon', 'kick', 'step', 'power']];
}
// the short way round from a to b, k of it
const turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

export class BossMind {
    // bm: the model (bosses.js); home: where it stands; low: the Low graphics, fewer sparks
    constructor(bm, k, home, low) {
        this.bm = bm; this.home = home; this.low = low; this.plan = plans(bm.B); this.i = k % 3; this.sees = false;
        this.x = 0; this.tx = 0; this.yaw = 0; this.aim = 0.5;
        this.next();
    }
    start(a) {
        this.act = a === 'step' ? 'walk' : a; this.t = 0; this.hit = 0; this.nextFx = 0;
        this.dur = a === 'step' ? 0.9 : SECS[a];
        // a walk: to the other side of the mat; a step: a little across, still facing you
        if (this.act === 'walk') this.tx = (this.x > 0 ? -1 : 1) * (a === 'step' ? 2.2 : 3.6); else this.tx = this.x;
        if (!this.sees) this.aim = (Math.random() - 0.5) * 1.5;
    }
    next() { const p = this.plan[this.sees ? 1 : 0]; this.start(p[this.i++ % p.length]); }
    // back on its spot, facing up the canyon (a clash is starting, or it's just come back)
    reset() {
        this.x = this.tx = 0; this.yaw = 0; this.sees = false; this.i = 0;
        this.bm.root.position.set(this.home.x, 0.26, this.home.z); this.bm.root.rotation.y = 0; this.bm.look(0);
        this.next();
    }
    // (px, pz: you)
    update(dt, t, px, pz) {
        const bm = this.bm, X = this.home.x + this.x, Z = this.home.z, d = Math.hypot(px - X, pz - Z);
        if (!this.sees && d < SEES) { this.sees = true; this.i = 0; this.start('roar'); } else if (this.sees && d > FORGETS) { this.sees = false; this.next(); }
        this.t += dt;
        const k = Math.min(1, this.t / this.dur);
        // its feet
        const sp = this.act === 'walk' ? (this.sees ? 5 : 3.4) * dt : 0, dx = this.tx - this.x;
        this.x += Math.abs(dx) <= sp ? dx : Math.sign(dx) * sp;
        // which way it faces: at you; where it's walking; or off at whatever it's fighting in its head
        const at = Math.atan2(px - X, pz - Z), walking = this.act === 'walk' && Math.abs(dx) > 0.05;
        this.yaw = turn(this.yaw, this.sees ? at : walking ? Math.sign(dx) * 1.45 : this.aim, 1 - Math.exp(-dt * (this.sees ? 8 : 4)));
        // (its head gets round to you before the rest of it)
        bm.look(this.sees ? Math.max(-0.7, Math.min(0.7, turn(0, at - this.yaw, 1))) : 0);
        bm.root.position.set(this.home.x + this.x, 0.26, Z); bm.root.rotation.y = this.yaw;
        bm.pose(this.act === 'walk' && !walking ? (this.sees ? 'guard' : 'idle') : this.act, t, k);
        if (d < 60) this.sparks(k, dt, this.home.x + this.x, Z, d < 34 ? 1 - d / 45 : 0);
        if (k >= 1) this.next();
    }
    once(n) { if (this.hit >= n) return false; this.hit = n; return true; }
    // what it kicks up, and what you hear of it (hear: 0..1, how near you are)
    sparks(k, dt, X, Z, hear) {
        const low = this.low, s = this.bm.scale, c = this.bm.B.c3, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), m = low ? 0.45 : 1;
        // a little neon always coming off it
        if (Math.random() < dt * 7 * m) { const a = Math.random() * 6.28; FX.trailDot(X + Math.cos(a) * 1.3 * s, 0.6 + Math.random() * 4.6 * s, Z + Math.sin(a) * 1.3 * s, c, 0.9); }
        // (every so often while it lasts: true, so many times a second)
        const every = (hz) => { if (this.t < this.nextFx) return false; this.nextFx = this.t + 1 / (hz * m); return true; };
        switch (this.act) {
            case 'power':
                FX.auraColor(pv.set(X, 0.3, Z), c, false, low ? dt * 0.8 : dt * 2.4);
                // neon spitting up out of the ground round its feet, quicker and quicker; then off it every way at once
                if (k < 0.72 && every(5 + k * 14)) { const a = Math.random() * 6.28; neonSpray(pv.set(X + Math.cos(a) * 1.5 * s, 0.4, Z + Math.sin(a) * 1.5 * s), Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25, c, 2, 11 + k * 8, 0.2); }
                if (k > 0.74 && this.once(1)) {
                    neonSpray(pv.set(X, 2.6 * s, Z), 0, 0.15, 0, c, low ? 14 : 34, 19, 1); FX.ring(pv.set(X, 0.3, Z), c, 5 * s, 0.6); FX.dust(pv, low ? 5 : 12, 2, 0xc8ccd8); if (hear) playAsmr('mega', 0.3 * hear, 0.75); }
                break;
            case 'meditate': if (k > 0.1 && k < 0.92) { FX.auraColor(pv.set(X, 0.3, Z), c, false, low ? dt * 0.4 : dt); const a = this.t * 3.2; for (let i = 0; i < (low ? 1 : 3); i++) FX.trailDot(X + Math.cos(a + i * 2.09) * 2 * s, (2.2 + Math.sin(this.t * 2 + i) * 0.7) * s, Z + Math.sin(a + i * 2.09) * 2 * s, c, 1.2); if (every(1.5)) neonSpray(pv.set(X, 0.5, Z), 0, 1, 0, c, 2, 9, 0.5); } break;
            case 'sphere':
                if (k < 0.7) { if (Math.random() < dt * (low ? 6 : 16)) { this.bm.handsAt(pv); FX.trailDot(pv.x + Math.random() - 0.5, pv.y + Math.random() - 0.5, pv.z + Math.random() - 0.5, c, 0.8 + k * 1.6); } }
                else if (k > 0.76 && this.once(1)) { this.bm.handsAt(pv); neonSpray(pv, fx * 0.3, 0.9, fz * 0.3, c, low ? 8 : 20, 17, 0.5); kiBlast(pv, qv.set(pv.x + Math.sin(this.yaw) * 8, pv.y + 34, pv.z + Math.cos(this.yaw) * 8), c, true, false); if (hear) playAsmr('punch', 0.35 * hear, 0.7); }
                break;
            case 'slam':
                if (k > 0.52 && this.once(1)) { pv.set(X + Math.sin(this.yaw) * 2.2 * s, 0.3, Z + Math.cos(this.yaw) * 2.2 * s); FX.ring(pv, c, 4.5 * s, 0.5); neonSpray(pv, 0, 0.55, 0, c, low ? 12 : 28, 16, 0.85); FX.dust(pv, low ? 6 : 14, 2.4, 0xc8ccd8); if (hear) playAsmr('thud', 0.5 * hear, 0.6); }
                break;
            case 'roar':
                if (k > 0.2 && k < 0.8 && every(16)) neonSpray(pv.set(X, 4.5 * s, Z), fx * 0.7, 0.25, fz * 0.7, c, 1, 17, 0.45);
                if (k > 0.18 && this.once(1)) {
                    neonSpray(pv.set(X, 2.6 * s, Z), 0, 0.2, 0, c, low ? 12 : 30, 18, 1); FX.ring(pv.set(X, 0.3, Z), c, 6 * s, 0.7); FX.dust(pv, low ? 4 : 10, 2.2, 0xc8ccd8); if (hear) playAsmr('thud', 0.6 * hear, 0.45); }
                break;
            case 'jabs': { const n = Math.floor(k * 6 + 0.55); if (n > 0 && n <= 6 && this.once(n)) { this.bm.fistAt((n - 1) % 2, pv); neonSpray(pv, fx, 0.1, fz, c, low ? 3 : 7, 17, 0.28); if (hear) playAsmr('punch', 0.12 * hear, 0.8); } break; }
            case 'kick': if (k > 0.4 && this.once(1)) { neonSpray(pv.set(X + fx * 1.8 * s, 3.4 * s, Z + fz * 1.8 * s), fx * 0.8, 0.45, fz * 0.8, c, low ? 6 : 14, 17, 0.4); if (hear) playAsmr('punch', 0.16 * hear, 0.65); } break;
            case 'guard': case 'beckon': case 'walk': if (every(3)) { this.bm.fistAt(this.hit++ % 2, pv); neonSpray(pv, 0, 0.6, 0, c, 1, 8, 0.7); } break;
            case 'flex': case 'pushups': if (every(this.act === 'flex' ? 5 : 2)) { this.bm.fistAt(this.hit++ % 2, pv); neonSpray(pv, 0, 0.8, 0, c, 2, 9, 0.6); } break;
        }
    }
}
