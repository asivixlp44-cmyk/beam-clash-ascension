// Beam clashes, on the server: you and a boss, both beams meeting in the middle, the bar from 0 to 1 (you win) or -1 (the boss does).
// The formulas are shared (shared/config.js CLASH, bossDrive): the player's screen works the bar out as it goes for a quick feel, but
// it's counted here. Every tap is checked against the same token bucket as a punch (no auto-tapper goes faster than a finger can);
// how hard a tap pushes is fixed when the clash starts (your Power against the boss's, Beam Core). The boss's push follows the clock.
import { CLASH, clashK, bossDrive, wallHp, beamCore, WALLS_N, clamp, stageBs } from '../../shared/config.js';
import { knob } from './events.js';

const SYNC_MS = 100;

export class Clashes {
    constructor(room) { this.room = room; }

    // s has already been checked by the room (near the boss, the boss open to them, not in a clash, not too soon after the last)
    start(s, k, now) {
        const p = s.profile, w = p.world;
        const theirs = wallHp(w, k), kk = clashK(p.power, theirs) * beamCore(p), bs = knob('bossStrength') * stageBs(k);
        const c = { k, w, startAt: now, goAt: now + CLASH.ready * 1000, kk, bs, taps: 0, ack: 0, syncAt: 0, bar: 0, done: false, theirs };
        s.clash = c;
        s.player.cl = k + 1; s.player.cb = 0;
        this.room.sendTo(s, 'cStart', { k, w, go: c.goAt, secs: CLASH.secs, kk, bs, mine: p.power, theirs });
        return c;
    }
    // n taps (seq: the client's count of what it's sent, for its reckoning)
    tap(s, n, seq, now) {
        const c = s.clash;
        if (!c || c.done) return;
        if (Number.isFinite(seq)) c.ack = Math.max(c.ack, seq | 0);
        // (taps before the beams fire count for nothing, and use nothing)
        if (now < c.goAt) return;
        n = clamp(n | 0, 0, 30);
        let got = 0;
        for (let i = 0; i < n; i++) { if (!this.room.token(s, now)) break; got++; }
        c.taps += got * CLASH.tap * c.kk;
        s.profile.punches += got;
        this.check(s, now);
    }
    barOf(c, now) { return c.taps - bossDrive((now - c.goAt) / 1000, c.bs); }
    check(s, now) {
        const c = s.clash;
        if (!c || c.done || now < c.goAt) return;
        const t = (now - c.goAt) / 1000, bar = this.barOf(c, now);
        c.bar = bar;
        s.player.cb = Math.round(clamp(bar, -1, 1) * 100);
        if (bar >= 1) this.end(s, true, now);
        else if (bar <= -1) this.end(s, false, now);
        else if (t >= CLASH.secs) this.end(s, bar > 0, now);
    }
    end(s, won, now) {
        const c = s.clash;
        if (!c || c.done) return;
        c.done = true;
        s.clash = null;
        s.clashAt = now;
        s.player.cl = 0; s.player.cb = 0;
        this.room.onClashEnd(s, c, won);
    }
    // gone, or somewhere else: the clash is over, nothing won, nothing lost
    drop(s) {
        if (!s.clash) return;
        s.clash = null;
        s.player.cl = 0; s.player.cb = 0;
    }
    update(now) {
        for (const s of this.room.sessions.values()) {
            const c = s.clash;
            if (!c) continue;
            this.check(s, now);
            if (s.clash && now - c.syncAt >= SYNC_MS) {
                c.syncAt = now;
                this.room.sendTo(s, 'cSync', { taps: Math.round(c.taps * 1e4) / 1e4, ack: c.ack, now });
            }
        }
    }
}
export { WALLS_N };
