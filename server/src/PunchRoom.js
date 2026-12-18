import { Room } from 'colyseus';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameState, PlayerState } from './schema.js';
import {
    getProfile, hasProfile, markDirty, saveProfiles, adoptGuestProgress, loadProfile, releaseProfile,
    topProfiles, recordSession, saveSoon, USE_DB,
} from './profiles.js';
import { sealProfile, openSave } from './saves.js';
import { verifyBloxityToken, verifyAdReward, queueScore } from './bloxity.js';
import { badgesJoin, badgesCheck, badgesLeave } from './badges.js';
import { Clashes } from './Clash.js';
import {
    CFG, CLASH, WORLDS, WALLS_N, GLOVES, TRAILS, AURAS, POSTS, postOpen, EGGS, palById, palsOf, jbGems, teamMax, teamMult, SPIN, spinPrize, UPGRADES, upgradeById, upgradeCost, jumpH, xpNeed, lvCap, rebirthCost,
    punchGain, isMega, walkOf, frontierOf, padPay, worldOpen, titleOf, TASKS, tasksFor, dayKey, QUESTS, DAILY, dailyStatus, GIFTS, CODES, PACKS, rewardText, rewardPower, clamp, BOT_NAMES, PALS,
    muscleOf, luckOdds, ascendNeed, ascendEssence, essenceMult, wallOf, doorsOpen } from '../../shared/config.js';
// the client build this server hands out (its entry script's hashed name): a page left open from an older build
// reloads when it reconnects, so a restart with new code doesn't leave someone playing the old one
const DIST_INDEX = path.join(process.env.CLIENT_DIST || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist'), 'index.html');
let buildAt = 0, buildId = '';
function clientBuild() {
    try {
        const st = fs.statSync(DIST_INDEX);
        if (st.mtimeMs !== buildAt) { buildAt = st.mtimeMs; const m = /src="\/assets\/(index-[^"]+\.js)"/.exec(fs.readFileSync(DIST_INDEX, 'utf8')); buildId = m ? m[1] : ''; }
    } catch (e) { buildId = ''; }
    return buildId;
}
// Boxity events: the knobs' live values (Boxity runs every event; the game only applies the values)
import { knob, knobValues, liveEvents, onKnobsChange, scaled, qaKnobs } from './events.js';
import { W, hubFor, wallZ, bossAt, fightSpot, nearPost, postSpot, POST_R, northEnd, cellOf, DOOR_N } from '../../shared/world.js';
import { newBody, stepBody, moveBudget } from '../../shared/physics.js';

const GREEN = '#7dff6b', GOLD = '#ffd028', RED = '#ff9a8a';
const cleanName = (name) => String(name || '').replace(/[^\w .\-]/g, '').trim().slice(0, 20);
const randomName = () => 'Fighter' + Math.floor(1000 + Math.random() * 9000);
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const num = (v, d) => (finite(v) ? v : d);
const rnd = (a, b) => a + Math.random() * (b - a);
const r1 = (v) => Math.round(v * 10) / 10;
// Guest ids come from the browser; they can never claim a Bloxity identity
const guestUid = (uid, fallback) => String(uid || fallback).replace(/^legion_/, 'guest_').slice(0, 64);
const cleanAvatar = (av) => (typeof av === 'string' && av.length <= 2000 ? av : '');

export const liveRooms = new Set();

// One server: up to 16 players training in the same valley (a few bots keep it lively when it's quiet). Moving is client-side;
// every blast, every beam clash and everything that earns or costs anything is counted and checked here. Your gates are your own.
// a Power for the tag over someone's head: 3 figures are plenty (fewer changes to send)
const pw3 = (v) => (v > 0 ? Number(Number(v).toPrecision(3)) : 0);

export class PunchRoom extends Room {
    maxClients = CFG.maxPlayers;
    // (a real client sends well under a hundred: its moves, its punches, a ping)
    maxMessagesPerSecond = 160;

    onCreate() {
        liveRooms.add(this);
        this.setState(new GameState());
        this.setPatchRate(50);
        this.sessions = new Map();
        this.bots = [];
        this.clashes = new Clashes(this);
        const on = (type, fn) => this.onMessage(type, (client, m) => { try { fn.call(this, client, m || {}); } catch (e) { console.warn('[msg]', type, e.message); } });
        on('ping', (client, m) => client.send('pong', { c: num(m.c, 0), s: Date.now() }));
        on('move', this.onMove);
        on('punch', this.onPunch);
        on('fight', this.onFight);
        on('tap', (client, m) => { const s = this.sessions.get(client.sessionId); if (s && finite(m.n)) this.clashes.tap(s, m.n, m.s, Date.now()); });
        on('ascend', this.onAscend);
        on('autoReb', (client, m) => { const s = this.sessions.get(client.sessionId); if (s) { s.profile.autoReb = m.on ? 1 : 0; this.changed(s); } });
        on('warp', this.onWarp);
        on('glove', this.onBuyGlove);
        on('adx2', this.onAdX2);
        on('upgrade', this.onUpgrade);
        on('trail', this.onTrail);
        on('aura', this.onAura);
        on('post', this.onBuyPost);
        on('hatch', this.onHatch);
        on('team', this.onTeam);
        on('teamBest', this.onTeamBest);
        on('rebirth', this.onRebirth);
        on('world', this.onWorld);
        on('spin', this.onSpin);
        on('pack', this.onPack);
        on('x2', this.onX2);
        on('w2', this.onW2);
        on('tclaim', this.onTaskClaim);
        on('daily', this.onDaily);
        on('gift', this.onGift);
        on('code', this.onCode);
        on('tut', this.onTut);
        on('meta', this.onMeta);
        // (opening Quests: how far the daily tasks have got)
        on('want', (client) => { const s = this.sessions.get(client.sessionId), now = Date.now(); if (s && now - (s.wantAt || 0) > 1000) { s.wantAt = now; this.sendProfile(s); } });
        on('auth', this.onBloxityLogin);
        on('avatar', this.onAvatar);
        on('emote', this.onEmote);
        on('chat', this.onChat);
        // QA only (QA=1, never on Legion): give yourself Wins, Gems, levels...
        if (process.env.QA === '1' && !process.env.BLOXITY_GAME_ID) on('qa', this.onQa);
        this.lastTick = Date.now();
        this.secAcc = 0;
        this.setSimulationInterval(() => this.update(), 50);
        this.clock.setInterval(() => this.broadcastBoards(), 10000);
        // Boxity events: everyone here hears the new values when they change
        this.offKnobs = onKnobsChange(() => { for (const s of this.sessions.values()) this.sendKnobs(s); });
        this.fillBots();
    }

    async onAuth(client, options) {
        const legion = options && options.token ? await verifyBloxityToken(options.token) : null;
        return legion ? { legion } : { guest: true };
    }

    async onJoin(client, options, auth) {
        options = options || {};
        const guest = guestUid(options.uid, client.sessionId);
        let uid = guest, name = cleanName(options.name);
        if (auth && auth.legion) {
            uid = 'legion_' + auth.legion.id;
            name = cleanName(auth.legion.name) || name;
            await adoptGuestProgress(uid, guest, name, auth.legion.carriedFrom);
        }
        await loadProfile(uid);
        // (the guest's copy was only loaded to look at: once it's been handed over, it doesn't stay in this server's memory)
        if (uid !== guest && !isOnline(guest)) releaseProfile(guest, isOnline);
        // A fresh server on a temporary disk restores the browser's signed backup (never with a database)
        const restore = !USE_DB && !hasProfile(uid) && openSave(options.save, [uid, guest]);
        const profile = getProfile(uid, name, randomName());
        if (restore) { Object.assign(profile, restore); markDirty(); }
        this.fixProfile(profile);
        kickOthers(uid, null);
        const player = new PlayerState();
        player.name = profile.name;
        player.pid = this.freePid();
        player.av = cleanAvatar(options.av);
        player.bx = auth && auth.legion ? String(auth.legion.id) : '';
        const now = Date.now();
        Object.assign(player, { x: W.spawn.x + rnd(-4, 4), y: 0, z: W.spawn.z, ry: Math.PI, t: now, world: profile.world || 0 });
        this.state.players.set(client.sessionId, player);
        const s = {
            id: client.sessionId, client, profile, player, guest, joinedAt: now, lastChat: 0, playSecs: 0, dirtyAt: 0, sealAt: 0, ack: 0, tokens: 0, tokAt: 0,
            gifts: {}, last: { x: player.x, y: 0, z: player.z }, lastAt: now, snapAt: 0, warpAt: 0, wallNext: 0, cell: 0, door: null, clash: null, clashAt: 0,
            stats: {
                fresh: now - (profile.firstPlay || 0) < 60000, punches: 0, wins: 0, clashes: 0, broken: 0, best: 0, buys: 0, hatch: 0, lv0: profile.lv, rb0: profile.rebirths, asc: 0,
                touch: false, fps: 0, fpsSum: 0, fpsN: 0, fpsMin: 0, q: '', gpu: '', load: 0, dev: null, errs: [], firstWinAt: 0,
            },
        };
        s.wallNext = this.openOf(profile);
        this.sessions.set(client.sessionId, s);
        this.syncPublic(s);
        client.send('hello', { now, bloxity: uid.startsWith('legion_'), build: clientBuild() });
        profile.lastSeen = now;
        this.sendProfile(s, true);
        this.sendKnobs(s);
        this.tellWalls(s);
        this.broadcastBoards(client);
        this.fillBots();
        badgesJoin(uid, profile);
    }
    freePid() {
        const used = new Set([...this.state.players.values()].map((p) => p.pid));
        for (let i = 1; i < 255; i++) if (!used.has(i)) return i;
        return 255;
    }
    // Older saves / hand-edited data: keep every field the right shape
    fixProfile(p) {
        for (const k of ['wins', 'totalWins', 'totalPower', 'gems', 'xp', 'power', 'rebirths', 'glove', 'trail', 'aura', 'punches', 'megas', 'broken', 'clashes', 'spins', 'spinsUsed', 'upgrades', 'hatched', 'playtime', 'lastSeen', 'qi', 'tut', 'x2Until', 'w2Until', 'world', 'asc', 'essence', 'rbMax', 'rbTotal']) if (!finite(p[k]) || p[k] < 0) p[k] = 0;
        p.gems = Math.floor(p.gems);
        p.asc = Math.floor(p.asc); p.essence = Math.floor(p.essence);
        p.rbMax = Math.max(p.rbMax, p.rebirths); p.rbTotal = Math.max(p.rbTotal, p.rbMax);
        p.autoReb = p.autoReb ? 1 : 0;
        p.lv = clamp(Math.floor(num(p.lv, 1)), 1, 9999);
        p.qi = clamp(Math.floor(p.qi), 0, QUESTS.length);
        p.world = clamp(Math.floor(p.world), 0, WORLDS.length - 1);
        for (const k of ['daily', 'codes', 'seen', 'jq', 'padsDone', 'bests', 'ups', 'trails', 'auras', 'posts', 'pals', 'index', 'jbDone']) p[k] = obj(p[k]);
        if (!worldOpen(p, p.world)) p.world = 0;
        // (saves from before the doors counted: the Stages start again from the first; records and open worlds stay)
        if (p.doorsV !== 2) { p.padsDone = {}; p.doorsV = 2; }
        p.glove = clamp(Math.floor(p.glove), 0, GLOVES.length - 1);
        p.trail = clamp(Math.floor(p.trail), 0, TRAILS.length - 1);
        p.aura = clamp(Math.floor(p.aura), 0, AURAS.length - 1);
        for (const id of Object.keys(p.ups)) { const u = upgradeById[id]; if (!u) delete p.ups[id]; else p.ups[id] = clamp(num(p.ups[id], 0) | 0, 0, u.max); }
        for (const id of Object.keys(p.pals)) { if (!palById[id]) delete p.pals[id]; else p.pals[id] = Math.max(0, num(p.pals[id], 0) | 0); }
        p.team = (Array.isArray(p.team) ? p.team : []).filter((id) => p.pals[id] > 0).slice(0, teamMax(p));
        p.jq = { day: String(p.jq.day || ''), list: Array.isArray(p.jq.list) ? p.jq.list.slice(0, 3).map((q) => ({ k: String(q.k), p: Math.max(0, num(q.p, 0)), c: !!q.c })).filter((q) => TASKS[q.k]) : [] };
        if (!finite(p.firstPlay)) p.firstPlay = Date.now();
        for (const k of Object.keys(p.bests)) p.bests[k] = clamp(num(p.bests[k], 0) | 0, 0, WALLS_N);
        p.spinSecs = Math.max(0, num(p.spinSecs, 0) | 0);
        delete p.evp; delete p.padAt; delete p.pads; delete p.matches; delete p.matchWins; delete p.podium;
    }
    // how many of this world's gates are open: one for every boss beaten
    // the stage doors open to you: the bosses you've beaten this rebirth, one after another (shared/config.js doorsOpen)
    openOf(p) { return doorsOpen(p, p.world); }

    // A dropped connection has 30 seconds to come back. Meanwhile they aren't shown in the world, and a beam clash they were in is
    // called off. kickOthers ends the wait if they turn up in a new session instead.
    onDrop(client) {
        const r = this.allowReconnection(client, 30), s = this.sessions.get(client.sessionId);
        r.catch(() => {});
        if (!s) return;
        s.recon = r; s.dropAt = Date.now();
        this.clashes.drop(s);
        s.player.world = OFFSTAGE;
    }
    onReconnect(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        s.client = client; s.recon = null;
        kickOthers(s.profile.uid, s);
        this.syncPublic(s);
        client.send('hello', { now: Date.now(), bloxity: s.profile.uid.startsWith('legion_'), build: clientBuild() });
        this.sendProfile(s, true);
        this.tellWalls(s);
        this.broadcastBoards(client);
        // (a clash called off while they were gone: their screen hears it's over)
        this.sendTo(s, 'cOff', {});
    }
    onLeave(client) {
        const s = this.sessions.get(client.sessionId);
        if (s) { this.clashes.drop(s); if (![...this.sessions.values()].some((o) => o !== s && o.profile.uid === s.profile.uid)) badgesLeave(s.profile.uid); }
        this.state.players.delete(client.sessionId);
        this.sessions.delete(client.sessionId);
        markDirty();
        this.fillBots();
        if (!s) return;
        const p = s.profile, st = s.stats;
        p.lastSeen = Date.now();
        recordSession({
            at: new Date(), secs: Math.round((Date.now() - s.joinedAt) / 1000), fresh: st.fresh, touch: st.touch,
            fps: st.fpsN ? Math.round(st.fpsSum / st.fpsN) : st.fps, fpsMin: st.fpsMin, q: st.q, gpu: st.gpu, load: st.load, dev: st.dev, errs: st.errs,
            punches: st.punches, broken: st.broken, wins: st.wins, clashes: st.clashes, best: st.best, buys: st.buys, hatch: st.hatch, lv0: st.lv0, lv: p.lv, rb0: st.rb0, rb: p.rebirths, asc: st.asc,
            firstWin: st.firstWinAt ? Math.round((st.firstWinAt - s.joinedAt) / 1000) : -1, qi: p.qi,
        }).catch((e) => console.warn('[stats]', e.message));
        if (!isOnline(p.uid)) releaseProfile(p.uid, isOnline);
    }
    onDispose() {
        liveRooms.delete(this);
        if (this.offKnobs) this.offKnobs();
        for (const s of this.sessions.values()) s.profile.lastSeen = Date.now();
        markDirty();
        return saveProfiles();
    }

    // ----- helpers -----
    sendTo(s, type, msg) { try { if (s) s.client.send(type, msg); } catch (e) { /* gone */ } }
    syncPublic(s) {
        const p = s.profile, pl = s.player;
        pl.name = p.name; pl.lv = p.lv; pl.wins = p.totalWins; pl.world = s.recon ? OFFSTAGE : p.world;
        pl.tg = p.glove; pl.trail = p.trail; pl.aura = p.aura; pl.mu = muscleOf(p.power); pl.pw = pw3(p.power);
        pl.team = (p.team || []).join(',');
        pl.title = titleOf(p.broken);
    }
    x2On(p, now) { return (p.x2Until || 0) > (now || Date.now()); }
    w2On(p, now) { return (p.w2Until || 0) > (now || Date.now()); }
    // The player's private progress: straight away for anything they clicked on; while punching, four times a second, only
    // what changes then (the rest of it isn't sent over and over)
    sendProfile(s, seal) {
        const p = s.profile, now = Date.now();
        s.dirtyAt = 0;
        this.jqOf(p, now);
        this.checkQuests(s);
        const m = {
            wins: Math.floor(p.wins), totalWins: Math.floor(p.totalWins), totalPower: Math.floor(p.totalPower), gems: p.gems, xp: r1(p.xp), power: p.power, lv: p.lv, need: xpNeed(p.lv, p.rebirths), ack: s.ack,
            rebirths: p.rebirths, glove: p.glove, trail: p.trail, aura: p.aura, trails: p.trails, auras: p.auras, posts: p.posts, ups: p.ups, upgrades: p.upgrades,
            punches: p.punches, megas: p.megas, broken: p.broken, clashes: p.clashes, bests: p.bests, padsDone: p.padsDone, pals: p.pals, team: p.team, hatched: p.hatched, index: p.index, wn: s.wallNext,
            spins: p.spins, spinIn: Math.max(0, CFG.spinMins * 60 - p.spinSecs), spinsUsed: p.spinsUsed, world: p.world,
            asc: p.asc, essence: p.essence, rbMax: p.rbMax, rbTotal: p.rbTotal, autoReb: p.autoReb,
            x2Until: p.x2Until, w2Until: p.w2Until,
            qi: p.qi, qv: p.qi < QUESTS.length ? this.questValue(p, QUESTS[p.qi].kind) : 0, jq: p.jq, daily: p.daily, codes: p.codes,
            gifts: s.gifts, sessionSecs: s.playSecs, playtime: p.playtime, tut: p.tut, seen: p.seen, firstPlay: p.firstPlay, now,
        };
        if (!USE_DB && (seal || now - s.sealAt > 10000)) { s.sealAt = now; m.save = sealProfile(p); }
        this.sendTo(s, 'profile', m);
    }
    sendLite(s) {
        const p = s.profile;
        s.dirtyAt = 0;
        this.checkQuests(s);
        // a quest or task just came good: there's more to tell than the short message holds
        if (s.jqDirty) { s.jqDirty = false; this.sendProfile(s); return; }
        const m = { xp: r1(p.xp), power: p.power, lv: p.lv, need: xpNeed(p.lv, p.rebirths), ack: s.ack, punches: p.punches, megas: p.megas, broken: p.broken, wins: Math.floor(p.wins), totalPower: Math.floor(p.totalPower), bests: p.bests, wn: s.wallNext };
        if (p.qi < QUESTS.length) m.qv = this.questValue(p, QUESTS[p.qi].kind);
        this.sendTo(s, 'lite', m);
    }
    dirty(s) { if (!s.dirtyAt) s.dirtyAt = Date.now(); markDirty(); }
    changed(s) { this.syncPublic(s); this.sendProfile(s); saveSoon(); }
    toast(s, text, color) { this.sendTo(s, 'toast', { text, color: color || '#ffffff' }); }
    broke(s, need, name, cur) { this.sendTo(s, 'broke', { need: Math.ceil(need), name, cur }); }
    payWins(s, n, name) { const p = s.profile; if (p.wins < n) { this.broke(s, n - p.wins, name, 'wins'); return false; } p.wins -= n; s.stats.buys++; return true; }
    payGems(s, n, name) { const p = s.profile; if (p.gems < n) { this.broke(s, n - p.gems, name, 'gems'); return false; } p.gems -= n; s.stats.buys++; return true; }
    giveReward(s, r, why) {
        const p = s.profile;
        const power = rewardPower(r, p.lv) ? this.addPower(s, rewardPower(r, p.lv)) : 0;
        const wins = r.wins ? this.addWins(s, r.wins) : 0;
        const gems = r.gems ? this.addGems(s, r.gems) : 0;
        if (r.spins) p.spins += r.spins;
        if (r.x2) p.x2Until = Math.max(Date.now(), p.x2Until || 0) + r.x2 * 60000;
        const shown = { ...r, power, wins, gems };
        if (why) this.sendTo(s, 'reward', { text: rewardText(shown), why, gems });
        return shown;
    }
    // Every reward earned in play comes through these, Wins and Power multiplied by the event's knobs (events.js scaled()). Wins
    // bought with Energy (bought) are a purchase: never multiplied. Energy has no knob. Each returns what it added.
    addGems(s, n) { s.profile.gems += n; return n; }
    addWins(s, n, bought) {
        const p = s.profile;
        if (!bought) n = scaled('wins', n);
        p.wins += n; p.totalWins += n; s.stats.wins += n;
        if (n > 0) queueScore(p.uid, 'wins', n);
        this.task(s, 'wins', n);
        return n;
    }
    // Power fills the Level bar, up to the cap
    addPower(s, n) {
        const p = s.profile, cap = lvCap(p.rebirths);
        n = scaled('power', n);
        p.power += n; p.totalPower += n;
        queueScore(p.uid, 'power', Math.floor(p.totalPower));
        s.player.mu = muscleOf(p.power); s.player.pw = pw3(p.power);
        if (p.lv >= cap) { p.xp = 0; return n; }
        p.xp += n;
        let ups = 0;
        while (p.lv < cap && p.xp >= xpNeed(p.lv, p.rebirths)) { p.xp -= xpNeed(p.lv, p.rebirths); p.lv++; ups++; }
        if (p.lv >= cap) p.xp = 0;
        if (ups) {
            this.task(s, 'levels', ups);
            this.sendTo(s, 'levelup', { lv: p.lv, cap: p.lv >= cap });
            s.player.lv = p.lv;
            // Auto Rebirth: at the cap, with the Wins for it, it rebirths by itself (a moment later: the level-up shows first)
            if (p.lv >= cap && p.autoReb && p.wins >= rebirthCost(p.rebirths)) setTimeout(() => { if (this.sessions.get(s.id) === s && !s.clash) this.rebirth(s); }, 1200);
        }
        return n;
    }

    // ----- daily tasks, quests -----
    jqOf(p, now) {
        const d = dayKey(now);
        if (p.jq.day !== d) p.jq = { day: d, list: tasksFor(d).map((k) => ({ k, p: 0, c: false })) };
        return p.jq;
    }
    task(s, k, n) {
        const jq = this.jqOf(s.profile, Date.now());
        for (const q of jq.list) {
            if (q.k !== k || q.c) continue;
            const was = q.p;
            q.p = Math.min(TASKS[k].n, q.p + n);
            if (was < TASKS[k].n && q.p >= TASKS[k].n) { this.sendTo(s, 'taskdone', { k }); s.jqDirty = true; }
        }
        this.dirty(s);
    }
    questValue(p, kind) {
        if (kind === 'spins') return p.spinsUsed;
        if (kind === 'best') return (p.bests && p.bests[0]) || 0;
        if (kind === 'hatch') return p.hatched;
        return Math.floor(p[kind] || 0);
    }
    // a quest done pays at once, and the next one comes up
    checkQuests(s) {
        const p = s.profile;
        for (let k = 0; k < 4 && p.qi < QUESTS.length; k++) {
            const Q = QUESTS[p.qi];
            if (this.questValue(p, Q.kind) < Q.n) break;
            p.qi++;
            this.giveReward(s, Q);
            this.sendTo(s, 'questdone', { text: Q.text, reward: rewardText(Q), wins: Q.wins || 0 });
            s.jqDirty = true;
        }
    }
    onTaskClaim(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const q = this.jqOf(s.profile, Date.now()).list[m.i | 0];
        if (!q || q.c || q.p < TASKS[q.k].n) return;
        q.c = true;
        this.giveReward(s, TASKS[q.k], 'Daily task done!');
        this.changed(s);
    }

    // ----- 20 times a second: the bots, the beam clashes; every second: playtime, free spins -----
    update() {
        const now = Date.now(), dt = Math.min(0.1, (now - this.lastTick) / 1000);
        this.lastTick = now;
        this.state.now = now;
        // (whatever goes wrong in one tick, the room and everyone in it carry on)
        try {
            for (const b of this.bots) this.driveBot(b, now, dt);
            this.clashes.update(now);
            this.secAcc += dt;
            if (this.secAcc >= 1) { this.secAcc -= 1; this.tick(now); }
            for (const s of this.sessions.values()) if (s.dirtyAt && now - s.dirtyAt > 250) { this.syncPublic(s); if (s.jqDirty) { s.jqDirty = false; this.sendProfile(s); } else this.sendLite(s); }
        } catch (e) { console.warn('[update]', e.message); }
    }
    tick(now) {
        for (const s of this.sessions.values()) {
            const p = s.profile;
            // gone for now: their clocks wait
            if (s.recon) continue;
            p.playtime = (p.playtime || 0) + 1;
            p.lastSeen = now;
            s.playSecs++;
            // Game Ribbons: anything the save has reached (a no-op off the Boxity hosting)
            if (s.playSecs % 2 === 0) badgesCheck(p.uid, p);
            if (p.spins < CFG.spinMax) { p.spinSecs++; if (p.spinSecs >= CFG.spinMins * 60) { p.spinSecs = 0; p.spins++; this.toast(s, '🎡 A free spin is ready!', GOLD); this.changed(s); } } else p.spinSecs = 0;
            const g = GIFTS.findIndex((x, i) => !s.gifts[i] && s.playSecs >= x.min * 60 && s.playSecs < x.min * 60 + 1);
            if (g >= 0) this.toast(s, '🎁 A FREE gift is ready!', GOLD);
        }
        markDirty();
    }

    // ----- your gates: open up to the first boss you haven't beaten -----
    tellWalls(s) { s.wallNext = this.openOf(s.profile); this.sendTo(s, 'walls', { w: s.profile.world, next: s.wallNext }); }

    // put somewhere (a warp, a rebirth, another world): the room it's in, every door shut
    place(s, at) { s.last = { ...at }; s.homeAt = Date.now(); s.cell = cellOf(at.z); s.door = null; }

    // ----- moving -----
    // where a player says they are: checked against how far they could have moved, how high they can jump and what still stands in the way
    onMove(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !finite(m.x) || !finite(m.y) || !finite(m.z)) return;
        const now = Date.now(), p = s.profile, L = s.last;
        const dt = (now - s.lastAt) / 1000;
        s.lastAt = now;
        // in a beam clash you stand your ground
        if (s.clash) return;
        // just sent somewhere (a warp, a rebirth, a world): the moves still on their way from where they were are dropped
        // (no snap) until they arrive
        if (s.homeAt) {
            if (now - s.homeAt < 30000 && Math.hypot(m.x - L.x, m.z - L.z) > 6) return;
            s.homeAt = 0;
        }
        // the event's rules raise the limits: higher jumps (height ~ jump^2 / gravity), faster running
        const maxY = jumpH(CFG.power) * knob('jumpPower') ** 2 / knob('gravity') + 12;
        let bad = !moveBudget(s, Math.hypot(m.x - L.x, m.z - L.z), walkOf(p) * knob('moveSpeed') * 1.25 + 4, dt) || m.y > maxY || m.y < -40 || m.z < northEnd - 3 || m.z > W.plaza.z1 + 3 || Math.abs(m.x) > W.plaza.x1 + 3 || (m.z < W.plaza.z0 - 3 && Math.abs(m.x) > W.halfW + 3);
        // the doors: the one ahead lets you through only while it's open (its boss just beaten; a moment's grace for a slow connection;
        // already in the doorway, you can finish), one at a time; the one behind you stays shut
        const c = s.cell;
        if (c < WALLS_N && m.z < wallZ(c) + 2.2) {
            const open = s.door && s.door.k === c && now < s.door.until + 2500;
            if ((!open && L.z >= wallZ(c) + 2.2) || m.z < wallZ(c) - W.gap + 2) bad = true;
        }
        if (c > 0 && m.z > wallZ(c - 1) - 2.2) bad = true;
        if (bad) {
            if (now - s.snapAt > 300) { s.snapAt = now; this.sendTo(s, 'snap', { x: L.x, y: L.y, z: L.z }); if (process.env.QA === '1') console.log('[snap]', p.name, 'from', [L.x, L.y, L.z].map((v) => +v.toFixed(1)), 'to', [m.x, m.y, m.z].map((v) => +v.toFixed(1)), 'dt', +dt.toFixed(2), 'next', s.wallNext); }
            return;
        }
        L.x = m.x; L.y = m.y; L.z = m.z;
        // through the door: it shuts behind you
        if (c < WALLS_N && m.z < wallZ(c) - DOOR_N + 0.05) { s.cell = c + 1; s.door = null; }
        this.setPublicMove(s, m, now);
        const post = finite(m.post) ? m.post | 0 : -1;
        s.player.post = m.a === 3 && post >= 0 && post < POSTS.length && postOpen(p, post) && nearPost(post, m.x, m.z, POST_R + 3) ? post : 255;
    }
    setPublicMove(s, m, now) {
        const pl = s.player;
        pl.x = m.x; pl.y = m.y; pl.z = m.z; pl.ry = finite(m.ry) ? m.ry : 0; pl.anim = finite(m.a) ? clamp(m.a | 0, 0, 3) : 0;
        pl.t = finite(m.ts) ? clamp(m.ts, now - 1500, now + 50) : now;
    }
    // ----- punches: from your screen, counted here. n of them, on a Training Dummy (post) or at nothing at all -----
    token(s, now) {
        s.tokens = Math.min(CFG.punchBurst, (s.tokAt ? s.tokens : CFG.punchBurst) + (now - (s.tokAt || now)) / 1000 * CFG.punchRate);
        s.tokAt = now;
        if (s.tokens < 1) return false;
        s.tokens -= 1;
        return true;
    }
    onPunch(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !finite(m.n)) return;
        if (finite(m.s)) s.ack = Math.max(s.ack, m.s | 0);
        // (in a clash every tap pushes your beam: 'tap')
        if (s.clash) return;
        const now = Date.now(), p = s.profile, w = p.world, L = s.last, n = clamp(m.n | 0, 0, 30), x2 = this.x2On(p, now);
        let post = finite(m.post) ? m.post | 0 : -1;
        if (post >= 0 && (post >= POSTS.length || !postOpen(p, post) || !nearPost(post, L.x, L.z, POST_R + 3))) post = -1;
        const pm = post >= 0 ? POSTS[post].mult : 1;
        s.player.lk = now;
        let got = 0;
        for (let i = 0; i < n; i++) {
            if (!this.token(s, now)) break;
            got++;
            const mega = isMega(p.punches, p), mk = mega ? CFG.megaK : 1;
            p.punches++; s.stats.punches++;
            if (mega) { p.megas++; this.task(s, 'megas', 1); }
            this.addPower(s, punchGain(p, x2, w) * pm * mk);
        }
        if (got) this.task(s, 'punches', got);
        this.dirty(s);
    }
    // ----- a beam clash with the boss of Stage k: open to you (beaten before, or the next one), you near it, not straight after the last -----
    onFight(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || s.clash || s.recon) return;
        const now = Date.now(), p = s.profile, L = s.last, k = m.k | 0;
        if (k < 0 || k >= WALLS_N || k !== s.cell || now - s.clashAt < CLASH.cool * 1000) return;
        // (a boss you've just beaten is in pieces: back in a moment)
        const back = (s.dead && s.dead[p.world + ':' + k]) || 0;
        if (back > now) { this.toast(s, wallOf(p.world, k).name + ' is back in ' + Math.ceil((back - now) / 1000) + 's', RED); return; }
        const bz = bossAt(k).z;
        if (Math.abs(L.x) > W.halfW + 2 || Math.abs(L.z - bz) > CLASH.reach + 10 || L.z < bz - 6) { this.toast(s, 'Get closer to ' + wallOf(p.world, k).name + ' to fight!', RED); return; }
        this.clashes.start(s, k, now);
        this.dirty(s);
    }
    // the clash is over: a win pays Wins (three times over the first time this rebirth), and beating the next boss opens its gate
    onClashEnd(s, c, won) {
        const p = s.profile, w = c.w, k = c.k, now = Date.now();
        p.clashes++; s.stats.clashes++;
        this.task(s, 'clashes', 1);
        if (w !== p.world) { this.sendTo(s, 'cEnd', { won: false, k }); this.changed(s); return; }
        // beaten: back to the start of the world (the screen goes there once the clash has played out; moves from before are dropped)
        if (!won) {
            const at = { x: W.spawn.x + rnd(-4, 4), y: 0, z: W.spawn.z };
            this.place(s, at);
            this.sendTo(s, 'cEnd', { won: false, k, x: at.x, z: at.z });
            this.changed(s);
            return;
        }
        const key = w + ':' + k, first = !p.padsDone[key], open0 = this.openOf(p);
        p.padsDone[key] = 1;
        // (in pieces a while; its door open as long, or till you're through)
        const until = now + CLASH.respawn * 1000;
        (s.dead || (s.dead = {}))[key] = until;
        s.door = { k, until };
        const n = this.addWins(s, padPay(p, w, k, first, this.w2On(p, now)));
        p.broken++; s.stats.broken++;
        if (!s.stats.firstWinAt) s.stats.firstWinAt = now;
        queueScore(p.uid, 'bosses', 1);
        this.task(s, 'broken', 1);
        if (k + 1 > (p.bests[w] || 0)) { p.bests[w] = k + 1; s.stats.best = Math.max(s.stats.best, k + 1); }
        // (its door opens: the next stage, this rebirth)
        const opened = this.openOf(p) > open0;
        this.tellWalls(s);
        this.sendTo(s, 'cEnd', { won: true, k, n, first, opened, until, last: opened && k + 1 >= WALLS_N });
        this.changed(s);
        this.autoRebirth(s);
    }
    autoRebirth(s) {
        const p = s.profile;
        if (p.autoReb && !s.clash && p.lv >= lvCap(p.rebirths) && p.wins >= rebirthCost(p.rebirths)) setTimeout(() => { if (this.sessions.get(s.id) === s && !s.clash) this.rebirth(s); }, 1500);
    }
    // the quick ways round: the valley, your best open Training Dummy, the furthest boss you'd beat
    onWarp(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || s.clash) return;
        const now = Date.now(), p = s.profile;
        if (now - s.warpAt < 700) return;
        s.warpAt = now;
        let to = { x: W.spawn.x + rnd(-4, 4), y: 0, z: W.spawn.z };
        if (m.to === 'post') {
            let best = 0;
            for (let i = 0; i < POSTS.length; i++) if (postOpen(p, i) && POSTS[i].mult >= POSTS[best].mult) best = i;
            const sp = postSpot(best);
            to = { x: sp.x + 3.8, y: 0, z: sp.z };
        } else if (m.to === 'wall') {
            const k = clamp(m.k | 0, 0, Math.min(s.wallNext, WALLS_N - 1, frontierOf(p, p.power, p.world, knob('bossStrength')) + 1));
            const f = fightSpot(k);
            to = { x: f.x + rnd(-3, 3), y: 0, z: f.z };
        }
        this.place(s, { x: to.x, y: to.y, z: to.z });
        this.sendTo(s, 'warped', to);
    }

    // ----- spending: gloves, upgrades, trails, auras, Training Bags, Eggs, rebirths, worlds -----
    onBuyGlove(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, next = p.glove + 1, G = GLOVES[next];
        if (!G) return;
        if (!this.payWins(s, G.wins, G.name)) return;
        p.glove = next;
        this.sendTo(s, 'bought', { what: 'glove', i: next });
        this.changed(s);
    }
    onUpgrade(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, u = upgradeById[m.id];
        if (!u) return;
        const n = p.ups[u.id] || 0;
        if (n >= u.max) return;
        if (!this.payWins(s, upgradeCost(u, n), u.name)) return;
        p.ups[u.id] = n + 1; p.upgrades++;
        if (u.id === 'pen' && !p.teamSet) this.bestTeam(p);
        this.sendTo(s, 'bought', { what: 'upgrade', id: u.id, n: n + 1 });
        this.changed(s);
    }
    onTrail(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, i = m.i | 0, X = TRAILS[i];
        if (!X) return;
        if (!p.trails[X.id] && i > 0) { if (!this.payWins(s, X.wins, X.name)) return; p.trails[X.id] = 1; this.sendTo(s, 'bought', { what: 'trail', i }); }
        p.trail = i;
        this.changed(s);
    }
    onAura(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, i = m.i | 0, X = AURAS[i];
        if (!X) return;
        if (!p.auras[X.id] && i > 0) { if (!this.payGems(s, X.gems, X.name)) return; p.auras[X.id] = 1; this.sendTo(s, 'bought', { what: 'aura', i }); }
        p.aura = i;
        this.changed(s);
    }
    onBuyPost(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, c = POSTS[m.i | 0];
        if (!c || !c.gems || p.posts[c.id]) return;
        if (!this.payGems(s, c.gems, c.name)) return;
        p.posts[c.id] = 1;
        this.sendTo(s, 'bought', { what: 'post', i: m.i | 0 });
        this.changed(s);
    }
    // an Egg: Wins for one or three, its odds say who's inside
    onHatch(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, j = m.j | 0, J = EGGS[j], n = m.n === 3 ? 3 : 1, luck = knob('eggLuck') || 1;
        if (!J) return;
        if (!this.payWins(s, J.wins * n, J.name)) return;
        const list = palsOf(j), got = [], odds = list.map((x) => luckOdds(x, luck)), total = odds.reduce((a, x) => a + x, 0);
        for (let i = 0; i < n; i++) {
            let r = Math.random() * total, a = list[0];
            for (let t = 0; t < list.length; t++) { r -= odds[t]; if (r < 0) { a = list[t]; break; } }
            p.pals[a.id] = (p.pals[a.id] || 0) + 1;
            p.hatched++; s.stats.hatch++;
            got.push({ id: a.id, fresh: !p.index[a.id] });
            p.index[a.id] = 1;
        }
        this.task(s, 'hatch', n);
        // the best of what you own goes on your team by itself until you've chosen for yourself
        if (!p.teamSet) this.bestTeam(p);
        let done = 0;
        if (!p.jbDone[J.id] && list.every((x) => p.index[x.id])) { p.jbDone[J.id] = 1; done = this.addGems(s, jbGems(j)); }
        this.sendTo(s, 'hatched', { j, got, done, mult: teamMult(p.team) });
        this.changed(s);
    }
    bestTeam(p) {
        const owned = PALS.filter((a) => p.pals[a.id] > 0).sort((a, b) => b.mult - a.mult), team = [];
        for (const a of owned) for (let c = 0; c < p.pals[a.id] && team.length < teamMax(p); c++) team.push(a.id);
        p.team = team;
    }
    onTeam(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, id = String(m.id || ''), i = p.team.indexOf(id);
        if (!palById[id] || !p.pals[id]) return;
        if (m.on === false) { if (i >= 0) p.team.splice(i, 1); } else {
            const have = p.team.filter((x) => x === id).length;
            if (p.team.length >= teamMax(p) || have >= p.pals[id]) { this.toast(s, 'Your team is full', RED); return; }
            p.team.push(id);
        }
        p.teamSet = 1;
        this.changed(s);
    }
    onTeamBest(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        s.profile.teamSet = 0;
        this.bestTeam(s.profile);
        this.changed(s);
    }
    onRebirth(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s || s.clash) return;
        const p = s.profile, need = lvCap(p.rebirths);
        if (p.lv < need) { this.toast(s, 'Rebirth needs Level ' + need, RED); return; }
        if (p.wins < rebirthCost(p.rebirths)) { this.toast(s, 'Rebirth needs ' + rebirthCost(p.rebirths) + ' Wins', RED); return; }
        this.rebirth(s);
    }
    // Level, Power and the bosses' first-win bonus start over, and every stage door shuts again (beat each boss again to get through);
    // the rebirth multiplier goes up for good
    rebirth(s) {
        const p = s.profile;
        if (s.clash || p.lv < lvCap(p.rebirths) || !this.payWins(s, rebirthCost(p.rebirths), 'a rebirth')) return false;
        p.rebirths++; p.rbTotal++; p.rbMax = Math.max(p.rbMax || 0, p.rebirths);
        p.lv = 1; p.xp = 0; p.power = 0; s.player.mu = 0; s.player.pw = 0; s.dead = {};
        queueScore(p.uid, 'rebirths', p.rbTotal);
        p.padsDone = {};
        const sx = W.spawn.x + rnd(-4, 4);
        this.place(s, { x: sx, y: 0, z: W.spawn.z });
        this.sendTo(s, 'reborn', { r: p.rebirths, x: sx, z: W.spawn.z });
        this.tellWalls(s);
        this.changed(s);
        return true;
    }
    // Ascension: enough rebirths trade in for Essence, a multiplier that never resets
    onAscend(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s || s.clash) return;
        const p = s.profile, need = ascendNeed(p.asc);
        if (p.rebirths < need) { this.toast(s, 'Ascending needs ' + need + ' Rebirths', RED); return; }
        const gain = Math.max(1, Math.round(scaled('essence', ascendEssence(p.rebirths, p.asc))));
        p.asc++; p.essence += gain; s.stats.asc++;
        p.rebirths = 0; p.lv = 1; p.xp = 0; p.power = 0; p.padsDone = {}; s.player.mu = 0; s.player.pw = 0; s.dead = {};
        const sx = W.spawn.x + rnd(-4, 4);
        this.place(s, { x: sx, y: 0, z: W.spawn.z });
        this.sendTo(s, 'ascended', { a: p.asc, gain, essence: p.essence, mult: essenceMult(p.essence), x: sx, z: W.spawn.z });
        this.tellWalls(s);
        this.changed(s);
    }
    onWorld(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || s.clash) return;
        const p = s.profile, w = clamp(m.w | 0, 0, WORLDS.length - 1);
        if (w === p.world) return;
        if (!worldOpen(p, w)) { this.toast(s, '🔒 Beat the last boss of ' + WORLDS[w - 1].name + ' to open ' + WORLDS[w].name, RED); return; }
        p.world = w; s.dead = {};
        const sx = W.spawn.x + rnd(-4, 4);
        this.place(s, { x: sx, y: 0, z: W.spawn.z });
        this.sendTo(s, 'warp', { w, x: sx, z: W.spawn.z });
        this.tellWalls(s);
        this.changed(s);
    }
    onSpin(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile;
        if (p.spins < 1) return;
        p.spins--; p.spinsUsed++;
        let r = Math.random() * SPIN.reduce((a, x) => a + x.w, 0), i = 0;
        for (; i < SPIN.length - 1; i++) { r -= SPIN[i].w; if (r < 0) break; }
        const prize = spinPrize(SPIN[i], p);
        if (prize.power) this.addPower(s, prize.power);
        if (prize.wins) this.addWins(s, prize.wins);
        if (prize.gems) this.addGems(s, prize.gems);
        if (prize.x2) p.x2Until = Math.max(Date.now(), p.x2Until || 0) + prize.x2 * 60000;
        this.task(s, 'spins', 1);
        this.sendTo(s, 'spun', { i, text: rewardText(prize) });
        this.changed(s);
    }
    onPack(client, m) {
        const s = this.sessions.get(client.sessionId), k = s && PACKS.find((x) => x.id === m.id);
        if (!k || !this.payGems(s, k.gems, k.wins + ' Wins')) return;
        const n = Math.round(k.wins * WORLDS[s.profile.world].wins);
        this.addWins(s, n, true);
        this.toast(s, '+' + n + ' Wins!', GOLD);
        this.changed(s);
    }
    // a rewarded ad watched to the end ('x2-strength'): its token checked with Boxity here, then x2 Power
    async onAdX2(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || s.adBusy) return;
        s.adBusy = true;
        const ok = await verifyAdReward(m && m.token);
        s.adBusy = false;
        if (!this.sessions.has(client.sessionId)) return;
        if (!ok) { this.toast(s, 'The ad could not be checked: try again later', RED); return; }
        const p = s.profile;
        p.x2Until = Math.max(Date.now(), p.x2Until || 0) + CFG.adX2Mins * 60000;
        s.stats.adX2 = (s.stats.adX2 || 0) + 1;
        this.toast(s, 'x2 Power for ' + CFG.adX2Mins + ' minutes!', GOLD);
        this.changed(s);
    }
    onX2(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !this.payGems(s, CFG.boostP2Gems, 'x2 Power')) return;
        const p = s.profile;
        p.x2Until = Math.max(Date.now(), p.x2Until || 0) + CFG.boostP2Mins * 60000;
        this.toast(s, 'x2 Power for ' + CFG.boostP2Mins + ' minutes!', GOLD);
        this.changed(s);
    }
    onW2(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !this.payGems(s, CFG.boostW2Gems, 'x2 Wins')) return;
        const p = s.profile;
        p.w2Until = Math.max(Date.now(), p.w2Until || 0) + CFG.boostW2Mins * 60000;
        this.toast(s, 'x2 Wins for ' + CFG.boostW2Mins + ' minutes!', GOLD);
        this.changed(s);
    }
    // ----- rewards -----
    onDaily(client) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile, now = Date.now(), st = dailyStatus(p.daily, now);
        if (!st.can) return;
        p.daily = { last: dayKey(now), streak: st.streak + 1 };
        this.giveReward(s, DAILY[st.day], 'Daily reward: day ' + (st.day + 1) + '!');
        this.changed(s);
    }
    onGift(client, m) {
        const s = this.sessions.get(client.sessionId), i = m.i | 0, g = GIFTS[i];
        if (!s || !g || s.gifts[i] || s.playSecs < g.min * 60 - 2) return;
        s.gifts[i] = true;
        this.giveReward(s, g, 'FREE gift!');
        this.changed(s);
    }
    onCode(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const code = String(m.code || '').trim().toUpperCase().slice(0, 20), r = CODES[code];
        if (!r) { this.sendTo(s, 'code', { ok: false, text: 'That code doesn\'t work' }); return; }
        if (s.profile.codes[code]) { this.sendTo(s, 'code', { ok: false, text: 'You already used that code' }); return; }
        s.profile.codes[code] = true;
        const shown = this.giveReward(s, r);
        this.sendTo(s, 'code', { ok: true, text: 'Code redeemed: ' + rewardText(shown, true) });
        this.changed(s);
    }
    onTut(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        if (finite(m.tut)) s.profile.tut = clamp(Math.max(s.profile.tut, m.tut | 0), 0, 99);
        // (only the worlds' "new" flags are ever kept)
        if (typeof m.seen === 'string' && /^w\d$/.test(m.seen)) s.profile.seen[m.seen] = 1;
        markDirty();
    }
    onMeta(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const st = s.stats;
        if (typeof m.touch === 'boolean') st.touch = m.touch;
        if (finite(m.fps)) { const f = clamp(Math.round(m.fps), 0, 240); st.fps = f; st.fpsSum += f; st.fpsN++; st.fpsMin = st.fpsN === 1 ? f : Math.min(st.fpsMin, f); }
        if (typeof m.q === 'string') st.q = m.q.slice(0, 8);
        if (typeof m.gpu === 'string' && !st.gpu) st.gpu = m.gpu.slice(0, 90);
        if (finite(m.load) && !st.load) st.load = clamp(Math.round(m.load * 10) / 10, 0, 600);
        if (!st.dev && finite(m.w)) st.dev = { w: clamp(m.w | 0, 0, 9999), h: clamp(m.h | 0, 0, 9999), dpr: clamp(num(m.dpr, 1), 0, 8), cores: clamp(m.cores | 0, 0, 256), mem: clamp(num(m.mem, 0), 0, 1024) };
        if (Array.isArray(m.errs)) for (const e of m.errs.slice(0, 5)) if (typeof e === 'string' && st.errs.length < 8) st.errs.push(e.slice(0, 220));
    }
    broadcastBoards(client) {
        const row = (key, v) => topProfiles(key).filter((p) => v(p) > 0).map((p) => ({ n: p.name, v: v(p) }));
        const m = { wins: row('totalWins', (p) => Math.floor(p.totalWins || 0)), power: row('totalPower', (p) => Math.floor(p.totalPower || 0)), rebirths: row('rbTotal', (p) => Math.floor(p.rbTotal || 0)) };
        if (client) client.send('boards', m); else this.broadcast('boards', m);
    }

    // ----- Boxity events: the knobs' values, for the client's look and rules (it never sends them back) -----
    sendKnobs(s) {
        if (s.client) this.sendTo(s, 'knobs', { knobs: knobValues(), events: liveEvents() });
    }

    onQa(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s) return;
        const p = s.profile;
        if (finite(m.wins)) { p.wins += m.wins; p.totalWins += Math.max(0, m.wins); }
        if (finite(m.gems)) p.gems += m.gems;
        if (finite(m.lv)) { p.lv = clamp(m.lv | 0, 1, 999); p.xp = 0; }
        if (finite(m.power)) p.power = Math.max(0, m.power);
        if (finite(m.rebirths)) p.rebirths = clamp(m.rebirths | 0, 0, 99);
        if (finite(m.glove)) p.glove = clamp(m.glove | 0, 0, GLOVES.length - 1);
        if (finite(m.punches)) p.punches = Math.max(0, m.punches | 0);
        if (finite(m.spins)) p.spins = clamp(m.spins | 0, 0, 99);
        if (finite(m.qi)) p.qi = clamp(m.qi | 0, 0, QUESTS.length);
        if (finite(m.playSecs)) s.playSecs = m.playSecs | 0;
        if (m.tasks) { const jq = this.jqOf(p, Date.now()); for (const q of jq.list) q.p = TASKS[q.k].n; }
        // (the doors: beaten this rebirth, as far as asked)
        const qaDoors = (n) => { p.bests[p.world] = Math.max(p.bests[p.world] || 0, n); for (const key of Object.keys(p.padsDone)) if (key.startsWith(p.world + ':')) delete p.padsDone[key]; for (let k = 0; k < n; k++) p.padsDone[p.world + ':' + k] = 1; };
        if (finite(m.best)) qaDoors(clamp(m.best | 0, 0, WALLS_N));
        if (finite(m.next)) qaDoors(clamp(m.next | 0, 0, WALLS_N));
        if (finite(m.asc)) p.asc = clamp(m.asc | 0, 0, 999);
        if (finite(m.essence)) p.essence = Math.max(0, m.essence);
        if (m.openWorlds) for (let w = 0; w < WORLDS.length; w++) p.bests[w] = WALLS_N;
        if (m.allPals) { for (const a of PALS) { p.pals[a.id] = (p.pals[a.id] || 0) + 1; p.index[a.id] = 1; } this.bestTeam(p); }
        // Boxity events' knobs set by hand (tests: QA servers never talk to Boxity)
        if (m.knobs && typeof m.knobs === 'object') qaKnobs(m.knobs, m.events);
        // a QA teleport: where the next move is checked from
        if (Array.isArray(m.tp) && m.tp.every(finite)) { this.place(s, { x: m.tp[0], y: m.tp[1], z: m.tp[2] }); s.lastAt = Date.now(); s.homeAt = 0; }
        this.tellWalls(s);
        this.changed(s);
    }

    // ----- the bots: a few punchers on the plaza when it's quiet (each real player sends one home): hanging off a Training Bag a while,
    // wandering over to the next thing, up to the Gauntlet's first wall and back -----
    fillBots() {
        // (QA: no bots at all, for a clean shot)
        const want = process.env.NO_BOTS && !process.env.BLOXITY_GAME_ID ? 0 : Math.max(0, CFG.bots - this.sessions.size);
        while (this.bots.length > want) { const b = this.bots.pop(); this.state.players.delete(b.id); }
        const used = new Set([...this.state.players.values()].map((p) => p.name));
        while (this.bots.length < want) {
            const id = 'bot' + Math.floor(Math.random() * 1e9);
            let name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
            for (let i = 0; used.has(name) && i < 20; i++) name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)] + (i > 10 ? i : '');
            used.add(name);
            const lv = Math.floor(rnd(2, 24)), pl = new PlayerState(), x = rnd(-30, 30), z = rnd(62, 98), tg = clamp(Math.floor(lv / 5), 0, 5);
            const team = Array.from({ length: Math.floor(rnd(0, 3)) }, () => 'gym' + Math.floor(rnd(0, 4))).join(',');
            Object.assign(pl, { name, bot: true, pid: this.freePid(), lv, wins: Math.floor(rnd(5, 600)), x, y: 0, z, t: Date.now(), world: 0, tg, team, title: titleOf(lv), mu: Math.round(rnd(5, 70)), pw: pw3(rnd(20, 9000) * lv), trail: Math.random() < 0.4 ? 1 + Math.floor(Math.random() * 3) : 0 });
            pl.av = botAvatar();
            this.state.players.set(id, pl);
            this.bots.push({ id, pl, body: newBody(x, 0, z), goal: null, until: 0, next: 0, post: -1, hang: 0, punchAt: 0 });
        }
    }
    driveBot(b, now, dt) {
        const T = hubFor(0), body = b.body, pl = b.pl;
        const inp = { mx: 0, mz: 0, jump: false, hold: true, power: CFG.power, double: false, speed: 0.72 };
        // hanging off a Training Bag
        if (b.hang > now) {
            if (now > b.punchAt) { b.punchAt = now + rnd(170, 520); pl.lk = now; }
            pl.anim = 3; pl.post = b.post; pl.t = now;
            return;
        }
        if (b.post >= 0) { b.post = -1; pl.post = 255; b.goal = null; }
        if (!b.goal || now > b.until) {
            const r = Math.random();
            if (r < 0.62) { const pi = [0, 1, 4, 5][Math.floor(rnd(0, 4))], sp = postSpot(pi); b.goal = { x: sp.x + 3.8, z: sp.z + rnd(-1, 1), post: pi }; }
            else if (r < 0.8) b.goal = { x: rnd(-10, 10), z: fightSpot(0).z + rnd(0, 6), wall: true };
            else b.goal = { x: rnd(-60, 60), z: rnd(60, 110) };
            b.until = now + 14000;
        }
        const dx = b.goal.x - body.x, dz = b.goal.z - body.z, d = Math.hypot(dx, dz);
        if (d > 1.4) { inp.mx = dx / d; inp.mz = dz / d; } else {
            if (b.goal.post !== undefined) { b.post = b.goal.post; b.hang = now + rnd(5000, 14000); pl.ry = -Math.PI / 2; } else if (b.goal.wall) { if (now > b.punchAt) { b.punchAt = now + rnd(200, 600); pl.lk = now; } if (Math.random() < dt * 0.4) b.goal = null; } else b.goal = null;
        }
        // it keeps clear of everyone else
        let ax = 0, az = 0;
        this.state.players.forEach((o) => {
            if (o === pl || o.cl || o.world !== 0) return;
            const ex = body.x - o.x, ez = body.z - o.z, e2 = ex * ex + ez * ez;
            if (e2 < 64 && e2 > 0.01) { const e = Math.sqrt(e2), k = (8 - e) / 8 / e; ax += ex * k; az += ez * k; }
        });
        // (arrived: the place it was going moves over)
        if ((ax || az) && d <= 4 && b.goal && b.goal.post === undefined) { b.goal.x += ax * dt * 6; b.goal.z += az * dt * 6; if (b.goal.wall) b.goal.x = clamp(b.goal.x, -14, 14); }
        if ((ax || az) && d > 4) {
            inp.mx += ax * 2; inp.mz += az * 2;
            const ml = Math.hypot(inp.mx, inp.mz);
            if (ml > 1) { inp.mx /= ml; inp.mz /= ml; }
        }
        if (body.onGround && now >= b.next) { if (Math.random() < 0.12) inp.jump = true; b.next = now + rnd(900, 3200); }
        stepBody(body, inp, dt, T.world);
        pl.x = body.x; pl.y = body.y; pl.z = body.z; pl.t = now;
        if (Math.abs(body.vx) + Math.abs(body.vz) > 1) pl.ry = Math.atan2(body.vx, body.vz);
        pl.anim = !body.onGround ? 2 : Math.abs(body.vx) + Math.abs(body.vz) > 2 ? 1 : 0;
    }

    // ----- Bloxity -----
    async onBloxityLogin(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !m || s.authing) return;
        s.authing = true;
        const legion = await verifyBloxityToken(m.token);
        s.authing = false;
        if (!legion || !this.sessions.has(client.sessionId)) return;
        const uid = 'legion_' + legion.id;
        if (s.profile.uid === uid) return;
        const name = cleanName(legion.name) || s.profile.name;
        const guestProfile = s.profile, world0 = guestProfile.world;
        guestProfile.lastSeen = Date.now();
        await adoptGuestProgress(uid, guestProfile.uid, name, legion.carriedFrom);
        await loadProfile(uid);
        if (!this.sessions.has(client.sessionId)) return;
        kickOthers(uid, s);
        s.profile = getProfile(uid, name, randomName());
        this.fixProfile(s.profile);
        s.profile.lastSeen = Date.now();
        if (!isOnline(guestProfile.uid)) releaseProfile(guestProfile.uid, isOnline);
        s.player.name = s.profile.name;
        s.player.bx = String(legion.id);
        if (s.clash) this.clashes.drop(s);
        const w1 = s.profile.world;
        const sx = W.spawn.x + rnd(-4, 4), to = { x: sx, y: 0, z: W.spawn.z };
        this.place(s, { ...to });
        if (w1 !== world0) this.sendTo(s, 'warp', { w: w1, x: sx, z: W.spawn.z }); else this.sendTo(s, 'warped', to);
        this.tellWalls(s);
        this.changed(s);
        client.send('authed', { name: s.profile.name });
        this.toast(s, 'Logged in as ' + s.profile.name, GREEN);
        this.broadcastBoards();
    }
    onAvatar(client, m) {
        const s = this.sessions.get(client.sessionId), now = Date.now();
        if (!s || !m || now - (s.avAt || 0) < 500) return;
        s.avAt = now;
        s.player.av = cleanAvatar(m.av);
    }
    onEmote(client, m) {
        const s = this.sessions.get(client.sessionId);
        const now = Date.now();
        if (!s || !m || typeof m.id !== 'string' || m.id.length > 40 || now - (s.emoteAt || 0) < 700) return;
        s.emoteAt = now;
        this.broadcast('emote', { s: client.sessionId, id: m.id }, { except: client });
    }
    onChat(client, m) {
        const s = this.sessions.get(client.sessionId);
        if (!s || !m || typeof m.text !== 'string') return;
        const now = Date.now();
        if (now - s.lastChat < 800) return;
        s.lastChat = now;
        const text = m.text.replace(/\s+/g, ' ').trim().slice(0, 120);
        if (text) this.broadcast('chat', { s: client.sessionId, name: s.profile.name, text });
    }
}

// a dropped player's "world": nobody's in it, so nobody draws them
const OFFSTAGE = 99;
const botAvatar = () => JSON.stringify({ e: { skinId: String(Math.floor(Math.random() * 21)) }, p: { height: Math.round(rnd(0.92, 1.08) * 100) / 100 } });
// the same player somewhere else (another tab, another server): they leave there
function kickOthers(uid, keep) {
    // (one waiting to reconnect has no socket to close: its wait is over)
    for (const room of liveRooms) for (const o of room.sessions.values()) if (o.profile.uid === uid && o !== keep) { try { if (o.recon) o.recon.reject(false); else o.client.leave(4000); } catch (e) { /* gone */ } }
}
function isOnline(uid) {
    for (const room of liveRooms) for (const s of room.sessions.values()) if (s.profile.uid === uid) return true;
    return false;
}
