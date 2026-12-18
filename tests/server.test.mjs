// The whole loop and its guards, headless: starts its own server (QA=1, a temporary data folder) and plays it over the
// network as real clients do. Run: npm --prefix tests run server
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';
import { CFG, WALLS_N, WORLDS, GLOVES, TRAILS, AURAS, POSTS, UPGRADES, EGGS, upgradeCost, xpNeed, lvCap, rebirthCost, rebirthMult, wallHp, padPay, FIRST_PAD, punchGain, CODES, QUESTS, GIFTS, DAILY, TASKS, walkOf, jumpH, CLASH, ascendNeed } from '../shared/config.js';
import { W, wallZ, bossAt, fightSpot, postSpot, postAt } from '../shared/world.js';


const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 2998, URL_ = 'http://localhost:' + PORT;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-test-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(cond, what) { if (cond) { pass++; console.log('  ok  ' + what); } else { fail++; console.log('FAIL  ' + what); } }

class Bot {
    constructor(name) { this.name = name; this.msgs = {}; this.p = {}; this.x = 0; this.z = W.spawn.z; this.y = 0; this.seq = 0; this.snaps = 0; }
    async join(extra) {
        const c = new Client(URL_);
        this.room = await c.joinOrCreate('gym', { uid: 'test_' + this.name, name: this.name, ...(extra || {}) });
        const R = this.room;
        for (const t of ['knobs', 'hello', 'pong', 'toast', 'broke', 'code', 'boards', 'reward', 'levelup', 'warped', 'reborn', 'warp', 'spun', 'bought', 'taskdone', 'questdone', 'hatched', 'walls', 'cStart', 'cSync', 'cEnd', 'cOff', 'ascended', 'authed', 'emote', 'chat', 'toastreward']) R.onMessage(t, (m) => { (this.msgs[t] = this.msgs[t] || []).push(m); });
        R.onMessage('profile', (m) => { Object.assign(this.p, m); this.profiles = (this.profiles || 0) + 1; });
        R.onMessage('lite', (m) => { Object.assign(this.p, m); });
        R.onMessage('snap', (m) => { this.snaps++; this.x = m.x; this.y = m.y; this.z = m.z; });
        await this.wait(() => this.p.now);
        const me = R.state.players.get(R.sessionId);
        this.x = me.x; this.z = me.z;
        return this;
    }
    send(t, m) { this.room.send(t, m || {}); }
    async wait(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms ?? 5000)) { const v = fn(); if (v) return v; await sleep(15); } return null; }
    got(t) { return (this.msgs[t] || []).length; }
    last(t) { const l = this.msgs[t]; return l && l[l.length - 1]; }
    clear(t) { this.msgs[t] = []; }
    move(x, y, z, ts, a) { this.x = x; this.y = y; this.z = z; this.send('move', { x, y, z, ry: 0, a: a ?? 1, ts: ts ?? Date.now() }); }
    // a QA teleport: next move is checked from there
    async tp(x, y, z) { this.send('qa', { tp: [x, y, z] }); this.x = x; this.z = z; this.y = y; await sleep(50); this.move(x, y, z); await sleep(50); }
    punch(n, k, post) { this.send('punch', { n, k: k ?? -1, post: post ?? -1, s: ++this.seq }); }
    // n punches at a rate the bucket allows
    async punches(n, k, post) { for (let i = 0; i < n; i += 4) { this.punch(Math.min(4, n - i), k, post); await sleep(320); } await sleep(320); }
    me() { return this.room.state.players.get(this.room.sessionId); }
    // a whole beam clash with boss k from its fight line: the fight asked for, taps once the beams fire, till it's over
    async clash(k, tapping) {
        const n0 = this.got('cEnd'), s0 = this.got('cStart');
        this.send('fight', { k });
        const st = await this.wait(() => this.got('cStart') > s0 && this.last('cStart'), 2000);
        if (!st) return null;
        while (Date.now() < st.go + 30) await sleep(20);
        let seq = 0;
        while (this.got('cEnd') === n0 && Date.now() < st.go + (CLASH.secs + 3) * 1000) { if (tapping !== false) this.send('tap', { n: 4, s: (seq += 4) }); await sleep(320); }
        return this.got('cEnd') > n0 ? this.last('cEnd') : null;
    }
    leave() { return this.room.leave(); }
}

const srv = spawn(process.execPath, ['src/index.js'], { cwd: path.join(ROOT, 'server'), env: { ...process.env, PORT: String(PORT), QA: '1', DATA_DIR: dataDir, NO_BOTS: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stdout.on('data', (d) => { if (process.env.VERBOSE) process.stdout.write(d); });
srv.stderr.on('data', (d) => { if (!/SAVE_SECRET/.test(String(d))) process.stderr.write(d); });
for (let i = 0; i < 60; i++) { try { const r = await fetch(URL_ + '/health'); if (r.ok) break; } catch (e) { /* not yet */ } await sleep(150); }

try {
    console.log('--- a new player');
    const a = await new Bot('alice').join();
    ok(a.p.lv === 1 && a.p.power === 0 && a.p.wins === 0 && a.p.glove === 0 && a.p.rebirths === 0, 'starts at Level 1 with nothing');
    ok(a.got('walls') === 1 && a.last('walls').next === 0 && a.last('walls').w === 0, 'told the state of their bosses');
    ok(a.got('boards') === 1, 'told the leaderboards');
    a.send('ping', { c: 123 });
    await a.wait(() => a.last('pong'));
    ok(a.last('pong').c === 123 && Math.abs(a.last('pong').s - Date.now()) < 2000, 'ping answers with the server\'s clock');
    let bots = 0;
    a.room.state.players.forEach((p) => { if (p.bot) bots++; });
    ok(bots === CFG.bots - 1, 'a bot goes home for each real player (' + bots + ' left)');

    console.log('--- a punch');
    a.punch(1);
    await a.wait(() => a.p.punches === 1);
    ok(a.p.punches === 1 && a.p.power === 1, 'a punch anywhere: +1 Power (' + a.p.power + ')');
    ok(a.p.ack >= 1, 'the answer says which punches it has heard');
    a.send('punch', { n: 9999, k: -1, post: -1, s: ++a.seq });
    await sleep(350);
    ok(a.p.punches <= 31, 'a batch is cut down to 30 punches at most (' + a.p.punches + ')');
    const lk0 = a.p.punches;
    for (let i = 0; i < 20; i++) a.punch(30);
    await sleep(350);
    ok(a.p.punches - lk0 <= CFG.punchBurst + CFG.punchRate * 0.6 + 2, 'the bucket: a flood of punches only counts for what a finger could do (' + (a.p.punches - lk0) + ')');
    await sleep(2200);
    a.send('qa', { power: 0, punches: 0 });
    await sleep(120);

    console.log('--- Training Dummies');
    const sp0 = postSpot(0), sp1 = postSpot(1);
    await a.tp(sp0.x, 0, sp0.z + 2);
    const p0 = a.p.power, g00 = punchGain({ ...a.p }, false, 0);
    a.punch(4, -1, 0);
    await a.wait(() => a.p.power > p0);
    ok(Math.abs(a.p.power - p0 - 4 * g00) < g00, 'on the first Training Dummy: x1 (+' + (a.p.power - p0).toFixed(2) + ')');
    await a.tp(sp1.x, 0, sp1.z + 2);
    const p1 = a.p.power;
    a.punch(4, -1, 1);
    await sleep(350);
    ok(Math.abs(a.p.power - p1 - 4) < 0.5, 'a Training Dummy you haven\'t opened gives you no multiplier (+' + (a.p.power - p1).toFixed(1) + ')');
    await a.tp(0, 0, W.spawn.z);
    const p2 = a.p.power;
    a.send('qa', { rebirths: 1 });
    await sleep(120);
    a.punch(4, -1, 1);
    await sleep(350);
    ok(a.p.power - p2 < 4 * rebirthMult(1) + 1, 'a Training Dummy you aren\'t standing at doesn\'t count (+' + (a.p.power - p2).toFixed(1) + ')');
    await a.tp(sp1.x, 0, sp1.z + 2);
    const p3 = a.p.power, want = punchGain({ ...a.p }, false, 0) * POSTS[1].mult * 4;
    a.punch(4, -1, 1);
    await sleep(350);
    ok(Math.abs(a.p.power - p3 - want) < want * 0.25, 'an open one, at it: x' + POSTS[1].mult + ' (+' + (a.p.power - p3).toFixed(1) + ')');
    a.send('qa', { rebirths: 0, power: 0, lv: 1, punches: 0 });
    await sleep(120);


    console.log('--- beam clashes');
    {
        const f0 = fightSpot(0);
        await a.tp(0, 0, W.spawn.z);
        a.send('fight', { k: 0 });
        await sleep(250);
        ok(a.got('cStart') === 0, 'far from the boss: no fight');
        await a.tp(f0.x, 0, f0.z);
        a.send('fight', { k: 1 });
        await sleep(250);
        ok(a.got('cStart') === 0, 'a boss behind one you haven\'t beaten: no fight');
        a.send('qa', { power: 0 });
        await sleep(100);
        // tapping before the beams fire, then not at all: the boss's beam pushes through
        a.send('fight', { k: 0 });
        const st = await a.wait(() => a.last('cStart'));
        ok(st && st.k === 0 && st.theirs === wallHp(0, 0) && st.go > Date.now() && st.secs === CLASH.secs, 'a fight: the clash starts after a countdown (' + (st && st.theirs) + ' Power against yours)');
        a.send('tap', { n: 30, s: 30 });
        await sleep(150);
        ok(a.me().cl === 1, 'everyone sees you in it');
        const lost = await a.wait(() => a.last('cEnd'), (CLASH.ready + CLASH.secs + 3) * 1000);
        ok(lost && lost.won === false && a.p.broken === 0 && a.p.wn === 0, 'no taps: the boss wins, nothing opened');
        ok(a.p.clashes === 1, 'the clash counted');
        ok(Math.abs(lost.z - W.spawn.z) < 1 && Math.abs(lost.x) < 6, 'beaten: sent back to the start');
        a.send('fight', { k: 0 });
        await sleep(150);
        a.move(f0.x, 0, f0.z);
        await sleep(150);
        ok(a.me().z > W.plaza.z0 || a.got('snap') >= 0 && a.got('cStart') === 1, 'no fighting on from there');
        await a.tp(f0.x, 0, f0.z);
        a.send('fight', { k: 0 });
        await sleep(200);
        ok(a.got('cStart') === 1, 'not again straight away');
        await sleep(CLASH.cool * 1000);
        a.send('qa', { power: 1e5 });
        await sleep(100);
        const w0 = a.p.wins;
        const won = await a.clash(0);
        ok(won && won.won === true && won.first === true && won.opened === true, 'tap fast enough and your beam pushes through: a win');
        await sleep(100);
        ok(won.n === padPay(a.p, 0, 0, true, false) && a.p.wins >= w0 + won.n, 'Wins, x' + FIRST_PAD + ' the first time (+' + won.n + ')');
        ok(a.p.wn === 1 && a.p.broken === 1 && a.p.bests[0] === 1 && a.last('walls').next === 1, 'the next boss\'s gate opens, the best counted');
        await sleep(CLASH.cool * 1000);
        // (beaten, it's in pieces a while: no fight till it's back)
        const nt = a.got('toast'), nc = a.got('cStart');
        a.send('fight', { k: 0 });
        await a.wait(() => a.got('toast') > nt, 1500);
        ok(a.got('cStart') === nc && /back in/.test((a.last('toast') || {}).t || (a.last('toast') || {}).text || ''), 'a boss you just beat is gone a while: no fight till it\'s back');
        await sleep(CLASH.respawn * 1000 + 200);
        const w1 = a.p.wins;
        const again = await a.clash(0);
        await sleep(100);
        ok(again && again.won && again.first === false && again.opened === false && again.n === padPay(a.p, 0, 0, false, false) && a.p.wins >= w1 + again.n, 'beaten again: Wins, not the first-time bonus (+' + (again && again.n) + ')');
        // the gate of a boss still standing
        const sn0 = a.snaps;
        a.move(0, 0, wallZ(1) - 30);
        await sleep(320);
        ok(a.snaps > sn0, 'through a boss\'s gate still standing: sent back');
        await a.tp(0, 0, W.spawn.z);
        a.send('qa', { power: 0, lv: 1 });
        await sleep(120);
    }

    console.log('--- what the guards were missing');
    {
        const g = await new Bot('guard').join();
        await sleep(100);
        // a clash dropped by leaving the arena: nothing won, nothing lost
        g.send('qa', { power: 50 });
        await sleep(100);
        const f0 = fightSpot(0);
        await g.tp(f0.x, 0, f0.z);
        g.send('fight', { k: 0 });
        await g.wait(() => g.last('cStart'));
        g.send('warp', { to: 'wall', k: 0 });
        await sleep(250);
        ok(g.got('warped') === 0, 'no warping out of a clash');
        g.send('rebirth');
        g.send('ascend');
        await sleep(200);
        ok(g.p.rebirths === 0 && !g.got('ascended'), 'nor rebirths or ascending');
        await g.leave();
        // a warp goes as far as your Power does
        const h = await new Bot('warper').join();
        h.send('qa', { power: 0, best: 14 });
        await sleep(800);
        h.send('warp', { to: 'wall', k: 14 });
        await h.wait(() => h.got('warped'));
        ok(h.got('warped') && Math.abs(h.last('warped').z - fightSpot(1).z) < 0.01, 'no Power, no warp far past Stage 1, whatever your best');
        await h.leave();
    }


    console.log('--- the Belt Shop, upgrades, trails, auras, Training Dummies for Energy');
    a.clear('broke');
    a.send('qa', { wins: -a.p.wins });
    await sleep(120);
    a.send('glove');
    await a.wait(() => a.got('broke'));
    ok(a.got('broke') === 1 && a.p.glove === 0, 'a belt you can\'t afford: told how much more (' + a.last('broke').need + ')');
    a.send('qa', { wins: 5000 });
    await sleep(120);
    const w2 = a.p.wins;
    a.send('glove');
    await a.wait(() => a.p.glove === 1);
    ok(a.p.glove === 1 && a.p.wins === w2 - GLOVES[1].wins, 'bought: ' + GLOVES[1].name + ' for ' + GLOVES[1].wins);
    const g0 = punchGain({ ...a.p, glove: 0 }, false, 0), g1 = punchGain({ ...a.p }, false, 0);
    ok(g1 > g0, 'it gives more a punch (' + g0 + ' -> ' + g1 + ')');
    await sleep(100);
    ok(a.me().tg === 1, 'and everyone sees which belt you\'ve got');
    const u = UPGRADES[0], w3 = a.p.wins;
    a.send('upgrade', { id: u.id });
    await a.wait(() => a.p.ups[u.id] === 1);
    ok(a.p.ups[u.id] === 1 && a.p.wins === w3 - upgradeCost(u, 0), 'an upgrade: ' + u.name);
    a.send('upgrade', { id: 'nonsense' });
    a.send('upgrade', { id: '__proto__' });
    await sleep(100);
    ok(!a.p.ups.nonsense, 'a made-up upgrade: nothing');
    a.send('trail', { i: 1 });
    await a.wait(() => a.p.trail === 1);
    ok(a.p.trail === 1 && a.p.trails[TRAILS[1].id] === 1, 'a trail bought and worn');
    a.send('qa', { gems: 1000 });
    await sleep(120);
    const gm0 = a.p.gems;
    a.send('aura', { i: 1 });
    await a.wait(() => a.p.aura === 1);
    ok(a.p.aura === 1 && a.p.gems === gm0 - AURAS[1].gems, 'an aura for Energy');
    const gp = POSTS.findIndex((c) => c.gems);
    a.send('post', { i: gp });
    await a.wait(() => a.got('bought') >= 3 && a.p.posts[POSTS[gp].id]);
    ok(a.p.posts[POSTS[gp].id] === 1, 'a Training Dummy opened with Energy: the ' + POSTS[gp].name);

    console.log('--- Eggs and your team');
    a.clear('hatched');
    a.send('hatch', { j: 0, n: 1 });
    await a.wait(() => a.got('hatched'));
    ok(a.got('hatched') === 1 && a.last('hatched').got.length === 1, 'cracked one: ' + a.last('hatched').got[0].id);
    await sleep(80);
    ok(a.p.team.length === 1 && a.p.hatched === 1, 'on your team by itself (x' + a.last('hatched').mult + ')');
    a.send('hatch', { j: 0, n: 3 });
    await a.wait(() => a.got('hatched') === 2);
    ok(a.last('hatched').got.length === 3 && a.p.hatched === 4, 'three at a time');
    const w4 = a.p.wins;
    a.send('hatch', { j: 7, n: 1 });
    await sleep(150);
    ok(a.p.wins === w4 && a.p.hatched === 4, 'one you can\'t afford: nothing');
    a.send('hatch', { j: 99, n: 1 });
    a.send('team', { id: 'nonsense', on: true });
    await sleep(100);
    ok(a.p.team.every((id) => a.p.pals[id] > 0), 'a team of only what you own');
    const id0 = a.p.team[0], tl = a.p.team.length;
    a.send('team', { id: id0, on: false });
    await a.wait(() => a.p.team.length === tl - 1);
    ok(a.p.team.length === tl - 1, 'taken off the team');
    a.send('teamBest');
    await a.wait(() => a.p.team.length === tl);
    ok(a.p.team.length === tl, 'the best team, back on');
    await sleep(100);
    ok(a.me().team.split(',').length === tl, 'everyone sees your team');

    console.log('--- quests, tasks, wheel, daily, gifts, codes');
    ok(a.p.qi > 0, 'the quests paid as they came good (quest ' + a.p.qi + ' of ' + QUESTS.length + ')');
    a.send('qa', { tasks: true });
    await sleep(120);
    const jq = a.p.jq.list.find((q) => TASKS[q.k]), gm1 = a.p.gems;
    a.send('tclaim', { i: a.p.jq.list.indexOf(jq) });
    await a.wait(() => a.p.gems > gm1);
    ok(a.p.gems === gm1 + (TASKS[jq.k].gems || 0), 'a daily task, claimed once');
    a.send('tclaim', { i: a.p.jq.list.indexOf(jq) });
    await sleep(100);
    ok(a.p.gems === gm1 + (TASKS[jq.k].gems || 0), 'not twice');
    a.send('qa', { spins: 1 });
    await sleep(100);
    a.send('spin');
    await a.wait(() => a.got('spun'));
    ok(a.got('spun') === 1 && a.p.spinsUsed === 1, 'the wheel');
    a.send('spin');
    await sleep(120);
    ok(a.got('spun') === 1, 'no spin left: no spin');
    a.send('daily');
    await a.wait(() => a.p.daily.last);
    ok(a.p.daily.streak === 1 && a.got('reward') >= 2, 'the daily reward');
    const r0 = a.got('reward');
    a.send('daily');
    await sleep(120);
    ok(a.got('reward') === r0, 'once a day');
    a.send('gift', { i: 0 });
    await sleep(120);
    ok(!a.p.gifts[0], 'a gift before its time: nothing');
    a.send('qa', { playSecs: GIFTS[0].min * 60 });
    await sleep(100);
    a.send('gift', { i: 0 });
    await a.wait(() => a.p.gifts[0]);
    ok(a.p.gifts[0] === true, 'its time come: yours');
    a.send('code', { code: 'BEAM' });
    await a.wait(() => a.got('code'));
    ok(a.last('code').ok && CODES.BEAM, 'a code');
    a.send('code', { code: 'beam' });
    await a.wait(() => a.got('code') === 2);
    ok(!a.last('code').ok, 'not twice');
    a.send('code', { code: 'NOPE' });
    await a.wait(() => a.got('code') === 3);
    ok(!a.last('code').ok, 'a made-up code: no');

    console.log('--- moves');
    await a.tp(0, 0, W.spawn.z);
    const s0 = a.snaps;
    a.move(70, 0, W.spawn.z);
    await a.wait(() => a.snaps > s0, 800);
    ok(a.snaps > s0, 'too far in one go: sent back');
    await sleep(300);
    const s1 = a.snaps;
    a.move(a.x, 200, a.z);
    await a.wait(() => a.snaps > s1, 800);
    ok(a.snaps > s1, 'too high: sent back');
    await sleep(300);
    const s2 = a.snaps;
    let x = a.x;
    const step = walkOf(a.p) * 3 * 0.066;
    for (let i = 0; i < 40; i++) { x += step; a.move(x, 0, a.z); await sleep(66); }
    ok(a.snaps > s2, 'a speed hack: sent back');
    await sleep(1200);
    await a.tp(0, 0, W.spawn.z);
    await sleep(300);
    const s3 = a.snaps;
    let x2 = a.x;
    const st2 = walkOf(a.p) * 0.066;
    for (let i = 0; i < 20; i++) { x2 += st2 * (i % 8 < 4 ? 1 : -1); a.move(x2, 0, a.z); await sleep(66); }
    ok(a.snaps === s3, 'walking at walking speed: fine');

    console.log('--- rebirths and worlds');
    a.send('qa', { lv: lvCap(0) - 1, wins: -a.p.wins, rebirths: 0, power: 0 });
    await sleep(120);
    a.send('rebirth');
    await sleep(120);
    ok(a.p.rebirths === 0, 'below the cap: no rebirth');
    a.send('qa', { lv: lvCap(0) });
    await sleep(120);
    a.send('rebirth');
    await sleep(150);
    ok(a.p.rebirths === 0 && a.last('broke'), 'at the cap with no Wins: no rebirth');
    a.send('qa', { wins: rebirthCost(0) + 3, power: 500 });
    await sleep(120);
    await a.tp(0, 0, W.first + 8);
    const tg0 = a.p.glove;
    a.send('rebirth');
    await a.wait(() => a.p.rebirths === 1);
    ok(a.p.rebirths === 1 && a.p.lv === 1 && a.p.power === 0, 'rebirth: Level 1, Power 0');
    ok(a.p.wins === 3 && a.p.glove === tg0 && a.p.team.length > 0, 'it costs its Wins; your belt and team stay');
    ok(a.last('walls').next === 0 && (a.p.bests[0] || 0) > 0, 'every stage door shuts again: beat each boss again to get through (your best still counts)');
    const xp1 = xpNeed(1, 1);
    ok(xp1 > xpNeed(1, 0), 'every Level takes more Power after a rebirth (' + xpNeed(1, 0) + ' -> ' + xp1 + ')');
    a.x = a.last('reborn').x; a.z = a.last('reborn').z;
    a.send('world', { w: 1 });
    await sleep(150);
    ok(a.p.world === 0, 'a world you haven\'t opened: no');
    a.send('qa', { best: WALLS_N });
    await sleep(100);
    a.send('world', { w: 1 });
    await a.wait(() => a.p.world === 1);
    await sleep(150);
    ok(a.p.world === 1 && a.me().world === 1, 'beat the last boss of a world and the next opens');
    await sleep(120);
    ok(a.last('walls').w === 1 && a.last('walls').next === (a.p.bests[1] || 0), 'its bosses are its own');
    a.send('world', { w: 0 });
    await a.wait(() => a.p.world === 0);
    a.x = a.last('warp').x; a.z = a.last('warp').z;

    console.log('--- warps');
    await sleep(800);
    a.send('qa', { power: 1000, best: 6 });
    await sleep(100);
    const wr0 = a.got('warped');
    a.send('warp', { to: 'wall', k: 3 });
    await a.wait(() => a.got('warped') > wr0);
    const to = a.last('warped');
    ok(Math.abs(to.z - fightSpot(3).z) < 0.01 && a.last('walls').next >= 3, 'to a boss you\'ve reached: its fight line');
    a.x = to.x; a.z = to.z; a.y = 0;
    await sleep(800);
    a.send('warp', { to: 'wall', k: 13 });
    await a.wait(() => a.got('warped') > wr0 + 1);
    ok(a.last('warped').z >= fightSpot(6).z - 0.01, 'not past what you\'ve reached');
    a.x = a.last('warped').x; a.z = a.last('warped').z;
    await sleep(800);
    a.send('warp', { to: 'post' });
    await a.wait(() => a.got('warped') > wr0 + 2);
    ok(postAt(a.last('warped').x, a.last('warped').z) >= 0, 'to your best Training Dummy');
    a.x = a.last('warped').x; a.z = a.last('warped').z;

    console.log('--- a second player');
    const b = await new Bot('bob').join();
    await sleep(200);
    ok(a.room.state.players.has(b.room.sessionId), 'the first sees the second');
    const pa = await a.wait(() => { const q = a.room.state.players.get(b.room.sessionId); return q && q.name === 'bob' ? q : null; });
    b.move(b.x + 2, 0, b.z);
    await a.wait(() => Math.abs(pa.x - b.x) < 0.01);
    ok(Math.abs(pa.x - b.x) < 0.01 && pa.t > 0, 'moves stamped with server time');
    b.punch(1);
    const lk1 = pa.lk;
    await a.wait(() => pa.lk !== lk1);
    ok(pa.lk !== lk1, 'and sees them punch');
    let botsNow = 0;
    a.room.state.players.forEach((p) => { if (p.bot && !p.match) botsNow++; });
    ok(botsNow === Math.max(0, CFG.bots - 2), 'one more bot goes home (' + botsNow + ')');


    console.log('--- Auto Rebirth and Ascension');
    {
        const r = await new Bot('riser').join();
        r.send('ascend');
        await sleep(200);
        ok(!r.got('ascended') && r.p.asc === 0, 'too few rebirths: no ascending');
        r.send('qa', { rebirths: ascendNeed(0), lv: 30, power: 5000 });
        await sleep(120);
        r.send('ascend');
        const as = await r.wait(() => r.last('ascended'));
        ok(as && as.a === 1 && as.gain >= 1 && r.p.asc === 1 && r.p.essence === as.gain, 'ascended: Essence for your rebirths (+' + (as && as.gain) + ', x' + (as && as.mult) + ')');
        await sleep(100);
        ok(r.p.rebirths === 0 && r.p.lv === 1 && r.p.power === 0, 'and the rebirths, Level and Power start over');
        // Auto Rebirth: at the cap with the Wins, a boss win rebirths you
        r.send('autoReb', { on: true });
        r.send('qa', { lv: lvCap(0), wins: rebirthCost(0) + 10, power: 1e5 });
        await sleep(150);
        ok(r.p.autoReb === 1, 'Auto Rebirth on');
        const f0 = fightSpot(0);
        r.x = r.last('ascended').x; r.z = r.last('ascended').z;
        await r.tp(f0.x, 0, f0.z);
        const won = await r.clash(0);
        ok(won && won.won, 'a boss beaten');
        await r.wait(() => r.got('reborn'), 4000);
        ok(r.p.rebirths === 1 && r.got('reborn') === 1, 'Auto Rebirth: reborn by itself');
        await r.leave();
    }

    console.log('--- odd messages');
    const o = await new Bot('odd').join();
    for (const [t, m] of [['punch', { n: 'x' }], ['punch', { n: 1e9, k: 1e9, post: 1e9 }], ['fight', { k: 1e9 }], ['fight', {}], ['tap', { n: 1e9, s: 'x' }], ['autoReb', { on: {} }], ['ascend', { x: 1 }], ['team', { id: {} }], ['hatch', { j: {} }], ['warp', { to: 'wall', k: -5 }], ['move', { x: 'a' }], ['move', { x: NaN, y: 0, z: 0 }], ['code', { code: {} }], ['world', { w: 'x' }], ['trail', { i: 1e9 }], ['aura', { i: -1 }], ['post', { i: 1e9 }], ['upgrade', { id: 'constructor' }], ['tclaim', { i: 1e9 }], ['gift', { i: 1e9 }], ['pack', { id: 'no' }], ['tut', { seen: 'junk' + Math.random() }], ['tut', { seen: 'w1' }]]) o.send(t, m);
    await sleep(800);
    o.send('code', { code: 'nope' });
    await o.wait(() => o.last('code'));
    ok(o.last('code') && o.p.glove === 0 && o.p.wins === 0, 'nonsense doesn\'t hurt anyone: the room carries on');
    o.send('glove');
    await sleep(100);
    ok(Object.keys(o.p.seen || {}).every((k) => /^w\d$/.test(k)), 'made-up flags aren\'t stored on your profile');
    await o.leave();

    console.log('--- Boxity events (knobs)');
    {
        const e = await new Bot('festive').join();
        await e.wait(() => e.last('knobs'));
        const k0 = e.last('knobs').knobs;
        ok(k0.winsMultiplier === 1 && k0.weather === 'none' && k0.bossStrength === 1 && k0.eggLuck === 1 && Array.isArray(e.last('knobs').events), 'on join: every knob at its default');
        // values out of range or of the wrong kind are made safe; everyone in the room hears them
        e.send('qa', { knobs: { winsMultiplier: 2, bossStrength: 9, moveSpeed: 9, gravity: 0.1, skyColor: '#FF0000', weather: 'lava' }, events: [{ id: 'x', name: 'Test Fest', emoji: '🎉', endsAt: '2030-01-01T00:00:00Z' }] });
        await e.wait(() => e.last('knobs').knobs.winsMultiplier === 2);
        const k = e.last('knobs').knobs;
        ok(k.moveSpeed === 1.5 && k.gravity === 0.5 && k.skyColor === '#ff0000' && k.weather === 'none', 'values clamped to their ranges, bad ones back to the default');
        ok(e.last('knobs').events[0].name === 'Test Fest', 'and the live events come with them');
        ok(e.last('knobs').knobs.bossStrength === 1.5, 'boss strength kept to its range');
        // a boss win pays x2
        e.send('qa', { power: 1e5 });
        const ef = fightSpot(0);
        await e.tp(ef.x, 0, ef.z);
        const w0 = e.p.wins;
        const ew = await e.clash(0);
        await sleep(100);
        ok(ew && ew.won && ew.n === padPay(e.p, 0, 0, true, false) * 2 && e.p.wins >= w0 + ew.n, 'winsMultiplier 2: a boss win pays x2: +' + (ew && ew.n));
        // the rules knobs raise the server's limits: faster running and higher jumps are taken, not sent back
        e.send('qa', { knobs: { moveSpeed: 1.5, jumpPower: 1.5, gravity: 0.5 } });
        await e.wait(() => e.last('knobs').knobs.moveSpeed === 1.5);
        await e.tp(0, 0, W.spawn.z);
        await sleep(300);
        const r0 = e.snaps;
        let rx = e.x;
        const fast = walkOf(e.p) * 1.45 * 0.066;
        for (let i = 0; i < 24; i++) { rx += fast * (i % 12 < 6 ? 1 : -1); e.move(rx, 0, e.z); await sleep(66); }
        await sleep(300);
        ok(e.snaps === r0, 'moveSpeed 1.5: running at 1.45x walking speed is fine');
        const hi = jumpH(CFG.power) * 1.5 ** 2 / 0.5 * 0.95;
        e.move(e.x, hi, e.z); await sleep(400);
        ok(e.snaps === r0, 'jumpPower 1.5, gravity 0.5: a ' + hi.toFixed(1) + ' high jump is fine');
        e.move(e.x, 0, e.z); await sleep(300);
        e.send('qa', { knobs: {} });
        await e.wait(() => e.last('knobs').knobs.winsMultiplier === 1);
        const r1 = e.snaps;
        e.move(e.x, hi, e.z);
        await e.wait(() => e.snaps > r1, 800);
        ok(e.snaps > r1, 'back to normal rules: the same jump is sent back');
        await sleep(300);
        ok(e.last('knobs').events.length === 0, 'the event over: back to the defaults');
        await e.leave();
    }

    console.log('--- saving');
    await sleep(100);
    const a0 = a.p.wins, tg1 = a.p.glove;
    await a.leave();
    await b.leave();
    await sleep(600);
    const a2 = await new Bot('alice').join();
    ok(Math.abs(a2.p.wins - a0) <= 2 && a2.p.rebirths >= 1 && a2.p.glove === tg1 && a2.p.team.length > 0, 'rejoining: everything\'s still there (' + a2.p.wins + ' Wins, belt ' + a2.p.glove + ', team of ' + a2.p.team.length + ')');
    await a2.leave();
    void DAILY; void EGGS; void WORLDS;
} catch (e) { console.error(e); fail++; } finally { srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);