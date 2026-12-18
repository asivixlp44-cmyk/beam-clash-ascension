import { Client } from '@colyseus/sdk';
import {
    T, V3, $, canvas, scene, camera, sun, renderer, updateSky, SUN_DIRECTION, GPU_NAME, setMood, setFogScale, updateEffects, floatText, billboard, prompts, MAX_QUALITY, SLOW_NET, setEventLook, idleMoment,
} from './engine.js';
const Q_ORDER = ['low', 'medium', 'high'];
import { S, actions, net, prof } from './state.js';
import { CU, setEpoch, rel } from './clock.js';
import { initAudio, resumeAudio, audioAway, audioDebug, startMusic, sfx, setVolume, audioSuspended, setMusicMode, toggleMusic, playAsmr, prerenderMusic, allowLiveMusic } from './audio.js';
import { buildAsmr, takeBank } from './asmr.js';
import * as BX from './bloxity.js';
import { createAvatar, loadBase, packAvatar } from './avatar.js';
import { pad, pollGamepad, onGamepadConnection, rumble } from './gamepad.js';
import { padNav } from './padnav.js';
import * as FX from './fx.js';
import { render, updateFx, setQuality, getQuality, autoQualityAllowed, qualityChosen, shadowDue, setResScale, getResScale, fxWarmGroup, fxShowAll, updateAmbient, setSpeedLines } from './fx.js';
import { buildHub } from './world.js';
import { ClashView } from './clash.js';
import { installIcons } from './icons.js';
import * as SH from './shadows.js';
import { beginGloves, endGloves, glovesWarm, weightsWarm, Fists, shopTub } from './gloves.js';
import { chipBurst, chipsWarm, chipsTick } from './bits.js';
import { beginPals, endPals, palsWarm, Team } from './pals.js';
import { shatter, updateShatter, shatterWarm } from './shatter.js';
import { kiBlast, updateKi, kiWarm } from './kiblast.js';
import { neonWarm, updateNeon } from './neon.js';
import { Char, pumpAvatars, avatarsPending } from './chars.js';
import { Track, pingSend, onPong, pingEvery } from './smooth.js';
import {
    toast, bigText, popup, notEnough, animateCounters, bump, updateHud, openPanel, openJaw, panelIs, refreshPanels, closeTop, anyPopup, codeResult, warmPanels,
    levelUp, winPop, measureHud, onSpun, askConfirm, flyWins, punchTick, questDone, megaFill, comboShow, hatchShow,
} from './ui.js';
import {
    CFG, WORLDS, WALLS_N, GLOVES, POSTS, postOpen, EGGS, TASKS, QUESTS, UPGRADES, upgradeCost, wallHp, wallOf, punchGain, frontierOf, isMega, megaEveryOf, autoRateOf, walkOf, xpNeed, lvCap, rebirthCost, dailyStatus, fmt, clamp, titleOf, rebirthMult,
    CLASH, bossDrive, clashOdds, beamCore, ascendNeed, essenceMult, beltMult,
    muscleOf, stageBs,
} from '../../shared/config.js';
import { newBody, stepBody } from '../../shared/physics.js';
import { cleanKnobs } from '../../shared/knobs.js';
// Boxity events: the knobs' live values, from the server (Boxity runs the event and draws everything about it)
let K = cleanKnobs({});
import { W, wallZ, lockZOf, northEnd, endPortal, postSpot, postAt, bagStand, BAG_SLOTS_N, jbSpot, beltSpot, ascendGate, worldsPortal, bossAt, fightSpot, cellOf, DOOR_N } from '../../shared/world.js';

// (a phone-shaped window counts too: its layout is the touch one, stick and all)
let isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || matchMedia('(max-width: 600px) and (orientation: portrait)').matches;
if (isTouch) document.body.classList.add('touch');
// (a phone view switched on after the page loaded, or a touch screen on a laptop: the first touch brings the stick and buttons up)
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !isTouch) { isTouch = true; document.body.classList.add('touch'); } }, true);
addEventListener('touchstart', () => { if (!isTouch) { isTouch = true; document.body.classList.add('touch'); } }, { capture: true, passive: true });
function storageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function storageSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pause = () => new Promise((r) => setTimeout(r, 0));
const RND = Math.random;
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];

// =====================================================================================
// The world you're in, your walls in it
// =====================================================================================
let view = null, CL = null;
// (next: the first boss you haven't beaten; its gate and those after it are shut: shared/world.js)
// The doors (shared/world.js cellOf): the room you're in, and the one door open ahead of you (k, till until on the server's clock), or -1.
// lockBox: how far north and south they let you go
const room0 = { cell: 0, open: -1, until: 0, drawn: -1 };
const lockBox = {
    get next() { return walls.next; },
    get z() { const c = room0.cell; return lockZOf(room0.open === c && view && view.gates.passable(c) ? c + 1 : c); },
    get s() { const c = room0.cell; return c > 0 ? wallZ(c - 1) - DOOR_N : Infinity; },
};
// put somewhere: that room, every door shut
function enterRoom(z) { room0.cell = cellOf(z); room0.open = -1; if (view) view.gates.shutAll(); }
function shutDoor() { room0.open = -1; if (view) view.gates.setOpen(-1); sfx('slam'); }
// every frame, after you've moved: through the open door, it shuts behind you; its boss back, it shuts in front of you
function doorTick() {
    const k = room0.open, z = P.b.z;
    if (k >= 0) {
        if (z <= wallZ(k) - DOOR_N) { room0.cell = k + 1; shutDoor(); }
        else if (net.now() >= room0.until && z >= lockZOf(k) - 0.05) shutDoor();
    }
    if (room0.drawn !== room0.cell && view && !CL) { room0.drawn = room0.cell; view.setCell(room0.cell); }
}
const walls = { next: 0 };
const worldOpts = {
    gloves: () => openPanel('gloves'),
    shed: () => openPanel('work'),
    worlds: () => openPanel('worlds'),
    fight: (k) => askFight(k),
    ascend: () => openPanel('ascend'),
    canFight: () => !CL && !switching,
    egg: (i) => openJaw(i),
    post: (i) => buyPost(i),
    // the Belts on their pads: the next one is for sale
    beltNext: () => Math.min(GLOVES.length, (S.glove || 0) + 1),
    belt: (i) => { const G = GLOVES[i]; if (!G || i !== (S.glove || 0) + 1) return; if (S.wins >= G.wins) net.send('glove', {}); else { sfx('denied'); toast('🏆 You need ' + fmt(G.wins) + ' Wins for the ' + G.name, '#ffffff'); } },
};
function buyPost(i) {
    const c = POSTS[i];
    if (!c.gems) return;
    askConfirm('🏋️', c.name, 'Every blast on it gives x' + c.mult + ' Power, for good.', c.gems + ' ⚡', () => net.send('post', { i }));
}
function buildView(w) {
    if (view && view.w === w) return view;
    if (view) { view.dispose(); view = null; }
    worldOpts.low = getQuality() === 'low';
    view = buildHub(w, worldOpts);
    if (running) { const v = view; setTimeout(() => v.paintRest(), 1200); }
    room0.drawn = -1;
    P.hub = view.T.make(lockBox); P.world = P.hub;
    setMood(WORLDS[w].mood, true);
    setFogScale(1);
    view.setProgress(S, postOpen);
    view.setBoards(boards);
    drawWalls(walls.next, w);
    return view;
}
function setProgress() { if (view) view.setProgress(S, postOpen); }
// what the server says about your gates: the first boss you haven't beaten
function drawWalls(next, w) {
    walls.next = next;
    if (!view || (w !== undefined && view.w !== w)) return;
    view.gates.setNext(next);
}
// a world switch: behind the fade, built, drawn once with nothing culled (its shaders and textures on the
// graphics card before you see it)
async function drawHidden(group) {
    const culled = [];
    group.traverse((o) => { if ((o.isMesh || o.isPoints) && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    try { await Promise.race([renderer.compileAsync(scene, camera), sleep(1200)]); } catch (e) { /* compiles when drawn */ }
    render();
    for (const o of culled) o.frustumCulled = true;
}
async function switchWorld(w, x, z) {
    switching = true;
    holdFpsWatch(6);
    closeTop(); closeTop();
    await fadeOut();
    try { buildView(w); await drawHidden(view.group); } catch (e) { console.error('[world]', e); noteError('[world] ' + (e && e.message)); }
    for (const r of remotes.values()) r.char.setVisible(false);
    switching = false;
    teleport(x, 0, z, Math.PI);
    fadeIn();
    bigText(WORLDS[w].icon + ' ' + WORLDS[w].name.toUpperCase(), '#ffe24a');
}

// =====================================================================================
// You: the shared physics (shared/physics.js) on your screen, every frame
// =====================================================================================
const P = {
    b: newBody(W.spawn.x, 0, W.spawn.z), facing: Math.PI, moving: false, world: null, hub: null,
    jumpPress: -9, lastJump: -9, minVy: 0, stride: 0, lastStride: 0, auto: null,
    frozen: false, snaps: 0, groundY: 0, floatT: -9, combo: 0, comboT: -9, sndT: -9,
    portalAt: -9, gateAt: -9, endAt: -9, stunUntil: -9, chipT: -9,
    punchTok: CFG.punchBurst * 0.5, punchAt: -9, punchK: 0, autoAt: -9, holdPunch: false, pilotPunch: false,
    bag: -1, bagK: 0,
    vx: 0, vy: 0, vz: 0,
};
const myFists = new Fists(), myTeam = new Team();
let me = null, localAvatarReq = 0;
function buildMe() {
    if (me) me.dispose();
    // (your own name isn't drawn over your head: it only covered the view; everyone else's is)
    me = new Char({ name: S.name, pw: powerNow(), labelW: 4.8 });
    setupLocalAvatar();
}
async function setupLocalAvatar() {
    const req = ++localAvatarReq;
    const a = await createAvatar(BX.currentAvatar(), BX.getSkinTextureUrl());
    if (!a) return;
    if (req !== localAvatarReq || !me) { a.dispose(); return; }
    me.wear(a);
}
function syncMyAvatar() {
    const av = BX.currentAvatar();
    if (me && me.blox && av) { me.blox.setProportions(av.proportions); me.blox.setEquipped(av, BX.getSkinTextureUrl()); }
    net.send('avatar', { av: packAvatar(av) });
}
function teleport(x, y, z, yaw) {
    const b = P.b;
    enterRoom(z);
    b.x = x; b.y = y; b.z = z; b.vx = b.vy = b.vz = 0; b.onGround = true; b.pound = false;
    camSnap = true;
    P.bag = -1;
    if (me && me.trail) me.trail.reset();
    if (yaw !== undefined) { P.facing = yaw; cam.yaw = yaw + Math.PI; }
    sendMove(true);
}
const goTo = (to, k) => { if (!CL) { flushPunches(); net.send('warp', { to, k }); } };
actions.respawn = () => goTo('spawn');
actions.go = goTo;

// where a punch lands, from a character's feet: up at the chest, an arm's length in front
const FIST_Y = 3.9, FIST_F = 2.2;
// where a character stands to punch Training Bag i (shared/world.js bagStand: slot 0 is yours, the others round the bag), and where
// on the bag the punches land
const hs = {};
const bagSpot = (i, o, slot) => bagStand(i, slot || 0, o);
// the bag swings away from the punch: the way from the puncher to the bag
const bagDir = (i, o) => { const s = postSpot(i), dx = s.x - o.x, dz = s.z - o.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };

// =====================================================================================
// A punch: on your screen straight away (its numbers, its splash), on its way to the server a few times a second
// =====================================================================================
const pending = [];
const out = { n: 0, post: -1, xp: 0 };
let seq = 0, outAt = 0, lowQ = false;
const powerNow = () => (S.power || 0) + (S.pendXp || 0);
// your Power on the tag over your head (3 figures, so it isn't redrawn on every blast)
const pw3 = (v) => (v > 0 ? Number(Number(v).toPrecision(3)) : 0);
let tagT = 0, popT = 0;
const fmtNum = (v) => (v >= 1000 ? fmt(v) : String(Math.round(v * 10) / 10));
function panOf(x, z) {
    const dx = x - camera.position.x, dz = z - camera.position.z;
    const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    return clamp((dx * rx + dz * rz) / 40, -0.8, 0.8);
}
function flushPunches() {
    if (out.n) {
        pending.push({ s: ++seq, xp: out.xp, n: out.n });
        net.send('punch', { n: out.n, post: out.post, s: seq });
        out.n = 0; out.xp = 0;
    }
    if (CL && CL.outN) { CL.sent.push({ s: ++CL.seq, d: CL.outD }); net.send('tap', { n: CL.outN, s: CL.seq }); CL.outN = 0; CL.outD = 0; }
    outAt = performance.now();
}
function punch() {
    const t = clockT, b = P.b;
    if (CL) { clashTap(); return; }
    if (P.frozen || P.punchTok < 1) return;
    P.punchTok -= 1; P.punchAt = t; P.punchK = 1;
    if (padMode) rumble(0.12, 35);
    const now = CU.uNow.value, combo = t - P.comboT < 0.7 ? P.combo + 1 : 0;
    P.combo = combo; P.comboT = t;
    comboShow(combo);
    if (combo > 1 && combo % 5 === 0) playAsmr('tick', 0.05 + Math.min(0.05, combo * 0.001), Math.pow(2, SCALE[Math.min(14, Math.floor(combo / 10))] / 12));
    punchTick();
    const mega = isMega((S.punches || 0) + (S.pendN || 0), S), mk = mega ? CFG.megaK : 1;
    // on a Training Dummy's mat: you square up to it and every blast lands on it
    let post = -1;
    const i = postAt(b.x, b.z);
    if (i >= 0) {
        if (postOpen(S, i)) { post = i; if (b.onGround) P.bag = i; } else if (t - (P.lockT || -9) > 3) { P.lockT = t; const c = POSTS[i]; toast('🔒 ' + c.name + (c.gems ? ': open it with ' + c.gems + ' Energy' : ' opens at ' + c.reb + (c.reb > 1 ? ' rebirths' : ' rebirth')), '#ff9a8a'); }
    }
    if (post !== out.post && out.n) flushPunches();
    const gain = punchGain(S, S.x2, S.world) * (post >= 0 ? POSTS[post].mult : 1) * mk;
    out.n++; out.post = post; out.xp += gain;
    S.pendXp = (S.pendXp || 0) + gain; S.pendN = (S.pendN || 0) + 1;
    S.xp = Math.min((S.need || xpNeed(S.lv, S.rebirths)) - 0.01, (S.xp || 0) + gain);
    S.punchesShown = (S.punchesShown || 0) + 1;
    P.punchSide = -(P.punchSide || 1);
    P.blastT = t;
    {
        // the energy ball: from your hands to the crystal, or a little way ahead of you
        const fx = Math.sin(P.facing), fz = Math.cos(P.facing);
        tmpA.set(b.x + fx * 1.9, b.y + 3.6, b.z + fz * 1.9);
        if (post >= 0) { bagSpot(post, hs); tmpB.set(hs.tx, hs.ty, hs.tz); } else tmpB.set(b.x + fx * 13, b.y + 3.2, b.z + fz * 13);
        kiBlast(tmpA, tmpB, mega ? 0xffd23a : post >= 0 ? POSTS[post].c : 0x5ae8ff, mega, post >= 0);
    }
    if (post >= 0) {
        bagSpot(post, hs);
        const c = POSTS[post];
        if (!lowQ || combo % 2 === 0) chipBurst(hs.tx, hs.ty + (RND() - 0.5) * 1.2, hs.tz, c.c, c.c2, mega ? 5 : lowQ ? 1 : 2, mega ? 1.1 : 0.5, 0.6);
        if (mega) shake = Math.max(shake, 0.2);
    }
    void now;
    playAsmr(post >= 0 && combo % 3 === 0 ? 'thud' : 'punch', 0.5, 0.92 + RND() * 0.2 + Math.min(0.3, combo * 0.004));
    if (mega) megaPunch(b, gain);
    else if (t - P.floatT > 0.4 && !window.__noFloat) {
        P.floatT = t;
        floatText('+' + fmtNum(gain), '#ffffff', FX.tmpV.set(b.x + (RND() - 0.5) * 3.2, P.vy + 6 + RND() * 2, b.z + (RND() - 0.5) * 3.2), 3.4, false, 'punch');
    }
    S.megaIn = megaEveryOf(S) - (((S.punches || 0) + (S.pendN || 0)) % megaEveryOf(S));
    if (out.n >= 12) flushPunches();
}
function megaPunch(b, gain) {
    playAsmr('mega', 0.7, 1);
    rumble(0.45, 120);
    shake = Math.max(shake, 0.36); fovKick = 3;
    if (!window.__noFloat) floatText('MEGA BLAST! +' + fmtNum(gain), '#ffe24a', FX.tmpV.set(b.x, P.vy + 7.6, b.z), 5.2, true, 'punch');
    FX.ring(FX.tmpV.set(b.x, b.y + 0.4, b.z), 0xff7ac8, 12, 0.5);
    if (me) me.stretch(0.8);
    S.megas = (S.megas || 0) + 1;
}
actions.punch = punch;

// =====================================================================================
// A beam clash: asked for at a boss, started by the server (cStart), your taps counted there; the bar worked out here as you go
// (what the server has heard, plus what's on its way) so every tap moves it at once
// =====================================================================================
let clashView = null;
function askFight(k) {
    if (CL || switching) return;
    const B = wallOf(S.world, k), odds = clashOdds(powerNow() * beamCore(S), wallHp(S.world, k), K.bossStrength * stageBs(k));
    const go = () => { flushPunches(); sendMove(true); net.send('fight', { k }); };
    if (odds === 'no') askConfirm('⚠️', B.name + ' is too strong!', 'You have ⚡' + fmt(powerNow()) + ' Power, ' + B.name + ' has ⚡' + fmt(wallHp(S.world, k)) + '. Train more first, or try anyway?', 'Fight!', go);
    else go();
}
function startClash(m) {
    closeTop(); closeTop();
    flushPunches();
    const B = wallOf(m.w, m.k);
    CL = { k: m.k, w: m.w, B, go: m.go, secs: m.secs, kk: m.kk, bs: m.bs, mine: m.mine, theirs: m.theirs, srv: 0, ack: 0, sent: [], seq: 0, outN: 0, outD: 0, phase: 'ready', endAt: 0, won: false, count: -1, bar: 0 };
    if (view) { view.gates.hide = m.k; view.gates.solo = m.k; view.cinema(true); }
    P.bag = -1;
    const f = fightSpot(m.k);
    teleport(f.x, 0, f.z, Math.PI);
    if (!clashView) clashView = new ClashView(() => clashTap());
    // (a scene of its own: the world goes away, space round the two of you)
    clashView.stage(f.x, (f.z + bossAt(m.k).z) / 2);
    camSnap = true;
    document.body.classList.add('inclash');
    clashView.open({ myName: S.name, mine: m.mine, theirs: m.theirs, name: B.name, c3: B.c3, touch: isTouch });
    setMusicMode('climb');
    sfx('queue');
    BX.gameplayStart();
}
const clashTaps = () => { let d = CL.srv + CL.outD; for (const x of CL.sent) d += x.d; return d; };
function clashTap() {
    if (!CL || CL.phase !== 'fire' || P.punchTok < 1) return;
    P.punchTok -= 1;
    const d = CLASH.tap * CL.kk;
    CL.outN++; CL.outD += d;
    P.punchSide = -(P.punchSide || 1);
    playAsmr('punch', 0.32, 1.1 + RND() * 0.2);
    shake = Math.max(shake, 0.12);
    if (padMode) rumble(0.15, 30);
    if (CL.outN >= 6) flushPunches();
}
function clashSync(m) {
    if (!CL) return;
    CL.srv = m.taps;
    while (CL.sent.length && CL.sent[0].s <= m.ack) CL.sent.shift();
}
function endClash(m) {
    if (!CL) return;
    flushPunches();
    CL.phase = 'end'; CL.won = !!m.won; CL.endAt = clockT; CL.until = m.won ? m.until : 0; CL.home = !m.won && m.x !== undefined ? m : null;
    CL.bar = m.won ? 1 : -1;
    clashView.setBar(CL.bar); clashView.setClock(-1);
    clashView.setBig(m.won ? 'YOU WIN!' : 'DEFEATED...', false); clashView.setReady('');
    // the loser breaks apart, a moment after the last beam lands
    const c0 = CL, k0 = CL.k, won = !!m.won;
    setTimeout(() => {
        if (CL !== c0 || !view) return;
        const bm = view.gates.boss(k0), B = wallOf(S.world, k0);
        if (won && bm) { shatter(bm.root, { dir: FX.tmpV.set(0, 0, -1), color: B.c3 ?? 0xffd23a, low: lowQ }); view.gates.gone = k0; }
        else if (!won && me) { shatter(me.root, { dir: FX.tmpV.set(0, 0, 1), color: 0xff4a5a, low: lowQ }); P.dead = true; }
        sfx('shatter'); shake = Math.max(shake, 0.9); rumble(0.8, 320);
    }, 380);
    if (m.won) {
        sfx('win'); rumble(0.9, 260);
        winPop(m.n); flyWins(m.n);
        FX.coinBurst(FX.tmpV.set(P.b.x, P.b.y + 3, P.b.z));
        if (m.first) setTimeout(() => toast('🏆 First win over ' + CL0name(m.k) + ' this rebirth: x3 Wins!', '#ffe24a'), 600);
        if (m.last) setTimeout(() => toast('🎉 Every boss beaten! ' + (WORLDS[S.world + 1] ? WORLDS[S.world + 1].name + ' is open: through the arch at the far end' : 'You beat them all!'), '#7dff6b'), 1200);
        setTimeout(offerDaily, 3500);
    } else {
        sfx('denied');
        setTimeout(() => toast('💀 Beaten! Back to the start: train more Power and come back stronger', '#ff8a8a'), 900);
    }
}
const CL0name = (k) => wallOf(S.world, k).name;
function closeClash() {
    if (!CL) return;
    if (clashView) clashView.close();
    document.body.classList.remove('inclash');
    if (view) { view.gates.hide = -1; view.gates.solo = -1; view.cinema(false); view.gates.gone = -1; if (CL.until) view.gates.kill(CL.k, clockT + Math.max(0, CL.until - net.now()) / 1000); }
    // its door slides open in front of you, for as long as the boss is gone
    if (CL.until > net.now() && view) {
        const k1 = CL.k, left = Math.ceil((CL.until - net.now()) / 1000);
        room0.open = k1; room0.until = CL.until; view.gates.setOpen(k1);
        setTimeout(() => { sfx('rankup'); toast(k1 + 1 < WALLS_N ? '🔓 DOOR OPEN! Go through to Stage ' + (k1 + 2) + ' (' + left + ' s)' : '🔓 The last door is open!', '#7dff6b'); }, 250);
    }
    // beaten: back to the valley, where the server has already put you
    const home = CL.home;
    CL = null;
    if (home) { teleport(home.x, 0, home.z, Math.PI); fadeIn(); sfx('respawn'); }
    if (P.dead) { P.dead = false; popT = 0.55; FX.sparkleColumn(FX.tmpV.set(P.b.x, P.b.y, P.b.z), 0x7ae8ff); }
    camSnap = true;
    setMusicMode('plaza');
    updateHud();
}
const tmpA = new V3(), tmpB = new V3();
// every frame in a clash: the count, the clock, the bar, both fighters' poses and the beams
function clashTick(dt) {
    const c = CL, nowS = net.now(), t = clockT;
    const bm = view && view.gates.boss(c.k);
    if (c.phase === 'ready') {
        const left = Math.ceil((c.go - nowS) / 1000);
        if (left !== c.count) { c.count = left; clashView.setBig(left > 2 ? '' : left > 0 ? String(left) : 'TAP!', left <= 0); clashView.setReady('GET READY!'); if (left > 0 && left <= 2) sfx('tick3'); }
        if (nowS >= c.go) { c.phase = 'fire'; clashView.setBig('TAP!', true); clashView.setReady('TAP! TAP! TAP!'); sfx('go'); }
    } else if (c.phase === 'fire') {
        const el = (nowS - c.go) / 1000;
        c.bar = clamp(clashTaps() - bossDrive(el, c.bs), -1, 1);
        clashView.setBar(c.bar);
        clashView.setClock(Math.max(0, Math.ceil(c.secs - el)));
        if (performance.now() - outAt > 100 && c.outN) flushPunches();
    } else if (t - c.endAt > 3.1) { closeClash(); return; }
    // your hands: in front of your chest; the boss's
    const fx = Math.sin(P.facing), fz = Math.cos(P.facing);
    tmpA.set(P.b.x + fx * 2.4, P.b.y + 3.9, P.b.z + fz * 2.4);
    if (bm) {
        bm.pose(c.phase === 'ready' ? 'charge' : c.phase === 'fire' ? 'beam' : c.won ? 'down' : 'win', t, Math.max(0, c.bar));
        bm.handsAt(tmpB);
    } else tmpB.set(0, 6, bossAt(c.k).z);
    clashView.draw(tmpA, tmpB, c.bar, c.phase === 'fire', t, camera.position);
    void dt;
}

// ----- moving -----
// (the same objects every frame: read straight away, never kept)
const meSt = { x: 0, y: 0, z: 0, ry: 0, snapRy: true, air: false, moving: false, speed: 0, vy: 0, jump: false, airJump: false, pose: null, punch: 0, tilt: 0 };
const remSt = { x: 0, y: 0, z: 0, ry: 0, air: false, moving: false, speed: 0, vy: 0, far: false, pose: null, punch: 0 };
let teamRef = null, teamStr = '';
function updateMe(dt) {
    const t = clockT, b = P.b;
    let f = 0, r = 0;
    if (keys.KeyW || keys.ArrowUp) f += 1;
    if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyD || keys.ArrowRight) r += 1;
    if (keys.KeyA || keys.ArrowLeft) r -= 1;
    f -= touchMove.y + pad.ly; r += touchMove.x + pad.lx;
    // the camera's stick: slow near the middle for aiming, quick at the edge
    if (pad.rx || pad.ry) {
        if (!anyPopup()) { cam.yaw -= pad.rx * Math.abs(pad.rx) * 3.2 * dt * camSens; cam.pitch = clamp(cam.pitch + pad.ry * Math.abs(pad.ry) * 2 * dt * camSens, -0.5, 1.3); }
    }
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    let mx = fx * f + rx * r, mz = fz * f + rz * r;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    let hold = !!(keys.Space || touchJump || (pad.held.has('A') && !padNav.hud));
    let pressed = t - P.jumpPress < 0.15;
    // the QA autopilot drives instead
    P.pilotPunch = false;
    if (P.auto) { const a = pilot(dt); mx = a.mx; mz = a.mz; hold = a.hold; pressed = a.jump; }
    P.frozen = anyPopup() || switching || !!CL || t < P.stunUntil;
    if (P.frozen) { mx = 0; mz = 0; pressed = false; hold = false; }
    P.moving = mx * mx + mz * mz > 0.01;
    if (P.moving) { b.lastMx = mx; b.lastMz = mz; }
    // At a bag: while you keep punching your feet stay planted (walking onto a mat while punching locks you to its bag at once).
    // Jumping, walking once you've stopped punching, or being off its mat takes you away from it.
    if (P.bag >= 0 && (pressed || (P.moving && t - P.punchAt > 0.35) || postAt(b.x, b.z) !== P.bag)) { P.bag = -1; playAsmr('boing', 0.2, 0.8); }
    if (P.bag >= 0 && P.moving) { mx = 0; mz = 0; P.moving = false; }
    // holding JUMP keeps jumping
    if (hold && b.onGround && !pressed && t - P.lastJump > 0.12) pressed = true;
    const boost = walkOf(S) / CFG.walk * K.moveSpeed;
    const inp = { mx, mz, jump: pressed, hold, power: CFG.power, double: false, speed: boost, jumpK: K.jumpPower, grav: K.gravity };
    if (!b.onGround) P.minVy = Math.min(P.minVy, b.vy);
    const ev = stepBody(b, inp, dt, P.world);
    if (ev === 1 || ev === 2) {
        // that press is used up: one press, one jump
        P.jumpPress = -9; P.lastJump = t;
        me.stretch(0.6);
        playAsmr('boing', 0.26, 1.05 + RND() * 0.1);
        P.minVy = 0;
        fovKick = 2.2;
    } else if (ev === 3 || ev === 4) {
        const k = clamp(-P.minVy / 60, 0.3, 1.4);
        me.squash(k);
        playAsmr('floor', 0.5, 0.9);
        P.minVy = 0;
    }
    if (P.moving) P.facing = lerpA(P.facing, Math.atan2(mx, mz), 1 - Math.exp(-dt * 14));
    // footsteps
    if (b.onGround && P.moving) {
        P.stride += dt * CFG.walk * boost / 5.4;
        if (Math.floor(P.stride) !== P.lastStride) { P.lastStride = Math.floor(P.stride); playAsmr('floor', 0.5, 1 + RND() * 0.2); }
    }
    doorTick();
    hubTouch(t);
    if (b.y < -40) goTo('spawn');
    if (b.onGround) P.groundY = b.y;
    S.inGauntlet = b.z < W.plaza.z0;
    // where you're drawn: on the ground, or squared up to the Training Bag you're punching
    P.bagK += ((P.bag >= 0 ? 1 : 0) - P.bagK) * Math.min(1, dt * (P.bag >= 0 ? 9 : 12));
    let dx = b.x, dy = b.y, dz = b.z, ry = P.facing;
    if (P.bagK > 0.002) {
        const e = P.bagK * P.bagK * (3 - 2 * P.bagK), i = P.bag >= 0 ? P.bag : P.bagLast;
        if (i !== undefined && i >= 0) {
            bagSpot(i, hs);
            dx += (hs.x - dx) * e; dz += (hs.z - dz) * e;
            ry = lerpA(ry, hs.ry, e);
        }
    }
    if (P.bag >= 0) { P.bagLast = P.bag; bagSpot(P.bag, hs); P.facing = lerpA(P.facing, hs.ry, Math.min(1, dt * 8)); }
    P.vx = dx; P.vy = dy; P.vz = dz;
    P.punchK = Math.max(0, P.punchK - dt * 8);
    // squared up: at a dummy, or punching just now; in a clash: charging, then firing your beam
    if (me) { const q = meSt; q.x = dx; q.y = dy; q.z = dz; q.ry = ry; q.air = !b.onGround; q.moving = P.moving && b.onGround; q.speed = Math.hypot(b.vx, b.vz); q.vy = b.vy; q.jump = ev === 1; q.airJump = ev === 2; q.pose = CL ? (CL.phase === 'ready' ? 'charge' : CL.phase === 'fire' || !CL.won ? 'beam' : null) : t - (P.blastT ?? -9) < 0.17 ? 'beam' : P.bagK > 0.35 ? 'charge' : null; q.mu = muscleOf(powerNow()); q.punch = 0; q.punchSide = myFists.side; q.tilt = 0; me.update(dt, t, q); }
    // your gloves, on your hands
    if (me) myFists.update(dt, t, me, S.glove || 0, false, P.bag >= 0 ? P.bag : P.bagK > 0.35 ? (P.bagLast ?? -1) : -1);
    // your Pets
    { if (S.team !== teamRef) { teamRef = S.team; teamStr = (S.team || []).join(','); } myTeam.set(teamStr); myTeam.update(dt, t, b.x, b.y, b.z, ry, t - P.punchAt < 0.12); }
    sendMove(false);
}
const lerpA = (a, b2, k) => { let d = (b2 - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
// ----- punches by themselves: holding the button, holding the mouse, Auto Lift -----
function updatePunches(dt) {
    const t = clockT;
    P.punchTok = Math.min(CFG.punchBurst * 0.7, P.punchTok + CFG.punchRate * 0.92 * dt);
    if (CL) return;
    const holding = P.holdPunch || keys.KeyF || keys.Enter || pad.held.has('X') || pad.held.has('RT') || pad.held.has('LT');
    if ((holding || P.pilotPunch) && t - P.punchAt >= 1 / (P.auto ? 10 : CFG.punchHold)) punch();
    else if (S.autoOn && S.autoOpen && t - P.autoAt >= 1 / autoRateOf(S)) { P.autoAt = t; punch(); }
    // what's gone to the server: a few times a second
    if (performance.now() - outAt > 100 && out.n) flushPunches();
    const every = megaEveryOf(S);
    megaFill((((S.punches || 0) + (S.pendN || 0)) % every) / (every - 1));
}
// ----- what you walk into: the portal, the far end's arch -----
function hubTouch(t) {
    const b = P.b;
    if (!view || switching || CL) return;
    if (b.z < W.plaza.z0) {
        if (walls.next >= WALLS_N && Math.abs(b.z - endPortal.z) < 2 && Math.abs(b.x - endPortal.x) < endPortal.r) { if (t - P.endAt > 3 && !anyPopup()) { sfx('whoosh'); openPanel('worlds'); } P.endAt = t; }
    } else if (Math.abs(b.x - worldsPortal.x) < 7 && Math.abs(b.z - worldsPortal.z) < 1.6) { if (t - P.portalAt > 3 && !anyPopup()) { sfx('whoosh'); openPanel('worlds'); } P.portalAt = t; }
}
// the next Belt for sale: floating and turning over its pad
function shopGlove(t) {
    const nx = (S.glove || 0) + 1;
    if (nx >= GLOVES.length) { shopTub(0, -60, 0, 0, 0, 1); return; }
    const p = beltSpot(nx);
    shopTub(p.x, 2.2 + Math.sin(t * 2.2) * 0.25, p.z, t * 0.9, nx, 0.42);
}

// ----- the guide: chevrons on the ground, flowing from you to what to do next -----
const GUIDE_N = 12;
let guide = null, guideOn = false;
const guideM = new T.Matrix4(), guideQ = new T.Quaternion(), guideV = new V3(), guideS = new V3(1, 1, 1), guideUp = new V3(0, 1, 0);
function guideMesh() {
    const s = new T.Shape();
    s.moveTo(-2.2, -1); s.lineTo(0, 0.8); s.lineTo(2.2, -1); s.lineTo(2.2, 0.2); s.lineTo(0, 2); s.lineTo(-2.2, 0.2); s.closePath();
    const g = new T.ShapeGeometry(s).rotateX(-Math.PI / 2);
    const m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }), GUIDE_N);
    m.frustumCulled = false; m.renderOrder = 2; m.count = 0;
    scene.add(m);
    return m;
}
function bestPost() {
    let best = 0;
    for (let i = 0; i < POSTS.length; i++) if (postOpen(S, i) && POSTS[i].mult >= POSTS[best].mult) best = i;
    return best;
}
// how you'd do against boss k now
const oddsOf = (k) => (k < WALLS_N ? clashOdds(powerNow() * beamCore(S), wallHp(S.world, k), K.bossStrength * stageBs(k)) : 'no');
function guideTarget() {
    const g = guideGoal(), b = P.b;
    // between the valley and the Stages: by way of the canyon's mouth (it's only the canyon's width)
    const z0 = W.plaza.z0, inV = b.z > z0, gV = g.z > z0, mw = W.halfW - 4;
    if (inV !== gV) {
        // (out to the sides, the Worlds and Ascend arches stand in the way: round the south of them first)
        if (inV) { if (Math.abs(b.x) > 20 && b.z > z0 + 8) return { x: Math.sign(b.x) * 14, z: Math.max(b.z, worldsPortal.z + 10) }; if (Math.abs(b.x) > mw) return { x: clamp(b.x, -mw + 2, mw - 2), z: z0 + 3 }; }
        else if (b.z >= z0 - 6 && Math.abs(b.x) > mw) return { x: clamp(b.x, -mw + 2, mw - 2), z: z0 + 3 };
    }
    return g;
}
function guideGoal() {
    const Q = QUESTS[S.qi], k = walls.next, next = GLOVES[(S.glove || 0) + 1], w = S.world;
    const fight = (j) => { const f = fightSpot(j); return { x: f.x, z: f.z - 2 }; };
    if (Q && Q.kind === 'asc' && S.rebirths >= ascendNeed(S.asc || 0)) return { x: ascendGate.x, z: ascendGate.z + 6 };
    if (Q && Q.kind === 'hatch' && S.wins >= EGGS[0].wins) { const s = jbSpot(0); return { x: s.x, z: s.z - 4 }; }
    if (next && S.wins >= next.wins && (S.power || 0) > 3) { const s = beltSpot((S.glove || 0) + 1); return { x: s.x, z: s.z }; }
    // up in the Stages, shut in a room: through its door if it's open, else its boss if you'd beat it, else nowhere on foot (TO TRAIN)
    const c = room0.cell;
    if (room0.open === c && c < WALLS_N) return { x: 0, z: wallZ(c) - 9 };
    if (c > 0) { if (c >= WALLS_N) return { x: 0, z: northEnd + 8 }; return oddsOf(c) !== 'no' ? fight(c) : { x: P.b.x, z: P.b.z }; }
    if (S.padsDone && S.padsDone[w + ':0'] && k > 0 && k < WALLS_N && oddsOf(k) !== 'no') return fight(0);
    // the next boss, if you'd beat it; else a boss you've beaten whose first-win bonus is still there this rebirth
    if (k < WALLS_N && oddsOf(k) !== 'no') return fight(k);
    for (let j = Math.min(k, WALLS_N) - 1; j >= 0; j--) if (!(S.padsDone && S.padsDone[w + ':' + j]) && oddsOf(j) !== 'no') return fight(j);
    if (k >= WALLS_N) return { x: 0, z: northEnd + 8 };
    const s = postSpot(bestPost());
    return { x: s.x + 3.8, z: s.z };
}
function updateGuide(t) {
    if (!guide) guide = guideMesh();
    const b = P.b;
    const on = !CL && !switching && !anyPopup() && P.bag < 0 && (S.punches || 0) < 4000;
    const g = on ? guideTarget() : null;
    if (!g) { if (guideOn || guide.visible) { guideOn = false; guide.count = 0; guide.visible = false; } return; }
    const dx = g.x - b.x, dz = g.z - b.z, d = Math.hypot(dx, dz);
    if (d < 7) { guide.count = 0; guide.visible = false; guideOn = false; return; }
    guideOn = true; guide.visible = true;
    const ux = dx / d, uz = dz / d, gap = 6, off = (t * 11) % gap, y = (b.onGround ? b.y : P.groundY) + 0.42;
    guideQ.setFromAxisAngle(guideUp, Math.atan2(ux, uz) + Math.PI);
    let n = 0;
    for (let i = 0; i < GUIDE_N; i++) {
        const s = 3 + i * gap + off;
        if (s > d - 2) break;
        const fade = Math.min(1, (d - 2 - s) / 3) * Math.min(1, (s - 1) / 2);
        guide.setMatrixAt(n++, guideM.compose(guideV.set(b.x + ux * s, y, b.z + uz * s), guideQ, guideS.setScalar(Math.max(0.05, fade))));
    }
    guide.count = n;
    guide.instanceMatrix.needsUpdate = true;
}
// the boss to warp to: the furthest you'd beat now
const frontier = () => frontierOf(S, powerNow(), S.world, K.bossStrength);

// =====================================================================================
// The QA autopilot: plays the loop by itself (trains, buys, fights the bosses it can beat, taps through the clash)
// =====================================================================================
let pilotWarpAt = 0, pilotBuyAt = 0, pilotTapAt = 0, pilotFightAt = 0;
function pilot() {
    const o = { mx: 0, mz: 0, jump: false, hold: false }, b = P.b, t = clockT;
    if (switching || anyPopup()) { if (panelIs('daily')) closeTop(); return o; }
    if (CL) { if (CL.phase === 'fire' && t > pilotTapAt) { pilotTapAt = t + 0.1; clashTap(); } return o; }
    if (!view) return o;
    if (t > pilotBuyAt) {
        pilotBuyAt = t + 1.2;
        const next = GLOVES[(S.glove || 0) + 1];
        if (S.lv >= lvCap(S.rebirths) && S.wins >= rebirthCost(S.rebirths) && oddsOf(walls.next) === 'no') net.send('rebirth', {});
        else if (next && S.wins >= next.wins) net.send('glove', {});
        else if (QUESTS[S.qi] && QUESTS[S.qi].kind === 'hatch' && S.wins >= EGGS[0].wins) net.send('hatch', { j: 0, n: 1 });
        else if (QUESTS[S.qi] && QUESTS[S.qi].kind === 'upgrades') { const u = UPGRADES.find((x) => S.wins >= upgradeCost(x, (S.ups && S.ups[x.id]) || 0)); if (u) net.send('upgrade', { id: u.id }); }
        else if (QUESTS[S.qi] && QUESTS[S.qi].kind === 'trail' && S.wins >= 15) net.send('trail', { i: 1 });
        else if (S.wins >= EGGS[0].wins * 2 && (S.hatched || 0) < 5) net.send('hatch', { j: 0, n: 1 });
    }
    // between the Stages and the valley: the quick ways round, like the button
    if (t > pilotWarpAt && room0.open < 0) {
        const c = room0.cell, nx = GLOVES[(S.glove || 0) + 1], shop = nx && S.wins >= nx.wins;
        if (c > 0 && (c >= WALLS_N || oddsOf(c) === 'no')) { pilotWarpAt = t + 2; goTo('post'); return o; }
        if (c === 0 && !shop && walls.next > 0 && walls.next < WALLS_N && oddsOf(walls.next) !== 'no') { pilotWarpAt = t + 2; goTo('wall', frontier()); return o; }
    }
    const tgt = guideTarget(), here = postAt(b.x, b.z);
    // (punching only where it means to train: off to a boss, it stops, and so lets go of the dummy)
    if (here >= 0 && postOpen(S, here) && Math.hypot(tgt.x - b.x, tgt.z - b.z) < 6) P.pilotPunch = true;
    // at a fight spot: fight
    for (let j = room0.cell; j < Math.min(room0.cell + 1, WALLS_N) && room0.open !== j && !view.gates.isDead(j); j++) { const f = fightSpot(j); if (Math.hypot(b.x - f.x, b.z - f.z) < 5 && Math.hypot(tgt.x - f.x, tgt.z - f.z) < 6 && t > pilotFightAt) { pilotFightAt = t + 4; net.send('fight', { k: j }); } }
    const dx = tgt.x - b.x, dz = tgt.z - b.z, d = Math.hypot(dx, dz);
    if (d > 0.8 && !(P.bag >= 0 && here >= 0 && Math.hypot(tgt.x - b.x, tgt.z - b.z) < 6)) { o.mx = dx / d; o.mz = dz / d; }
    return o;
}

// =====================================================================================
// The camera: close behind you (drag to turn, wheel / pinch to zoom)
// =====================================================================================
const cam = { yaw: 0, pitch: 0.2, dist: isTouch ? 22 : 20 };
let camD = 18, camSens = 1, camSnap = true, shake = 0, fovKick = 0;
const dirV = new V3(), pivotV = new V3(), backV = new V3(), camPos = new V3(), lookV = new V3();
let pivotY = 5;
function lookDir(out_) { const p = cam.pitch, cp = Math.cos(p); return out_.set(-Math.sin(cam.yaw) * cp, -Math.sin(p), -Math.cos(cam.yaw) * cp); }
const LZD = SUN_DIRECTION.clone().normalize(), LX = new V3(0, 1, 0).cross(LZD).normalize(), LY = LZD.clone().cross(LX), snapV = new V3();
function snapShadow(p) {
    const c = sun.shadow.camera, texel = (c.right - c.left) / sun.shadow.mapSize.x;
    const a = Math.round(p.dot(LX) / texel) * texel, b = Math.round(p.dot(LY) / texel) * texel;
    snapV.copy(LX).multiplyScalar(a).addScaledVector(LY, b).addScaledVector(LZD, p.dot(LZD));
    sun.target.position.copy(snapV);
    sun.position.copy(snapV).addScaledVector(LZD, 200);
}
const AX = [0, 1, 2], oA = [0, 0, 0], dA = [0, 0, 0];
// (only boxes big enough to hide you can stop the camera: picked out once per world)
let camSolidsOf = null, camSolids = [];
function rayHit(o, d, maxT) {
    let best = maxT;
    oA[0] = o.x; oA[1] = o.y; oA[2] = o.z; dA[0] = d.x; dA[1] = d.y; dA[2] = d.z;
    const all = P.world.solids;
    if (camSolidsOf !== all) { camSolidsOf = all; camSolids = all.filter((c) => !(c.max[1] - c.min[1] < 3 || Math.max(c.max[0] - c.min[0], c.max[2] - c.min[2]) < 2.2)); }
    // the ray's own box on the ground: anything outside it is skipped at once
    const ex = o.x + d.x * maxT, ez = o.z + d.z * maxT, x0 = Math.min(o.x, ex), x1 = Math.max(o.x, ex), z0 = Math.min(o.z, ez), z1 = Math.max(o.z, ez);
    for (const c of camSolids) {
        if (c.max[0] < x0 || c.min[0] > x1 || c.max[2] < z0 || c.min[2] > z1) continue;
        let t0 = 0, t1 = best, miss = false;
        for (const a of AX) {
            if (Math.abs(dA[a]) < 1e-9) { if (oA[a] < c.min[a] || oA[a] > c.max[a]) { miss = true; break; } continue; }
            let ta = (c.min[a] - oA[a]) / dA[a], tb = (c.max[a] - oA[a]) / dA[a];
            if (ta > tb) { const q = ta; ta = tb; tb = q; }
            t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
            if (t0 > t1) { miss = true; break; }
        }
        if (!miss && t0 > 0 && t0 < best) best = t0;
    }
    return best;
}
// a clash: the camera side on (you on the left, the boss on the right), far enough back to have you both and the beams in frame
const clashCam = new V3(), clashLook = new V3();
function updateClashCamera(dt) {
    const b = P.b, bz = bossAt(CL.k).z, mz = (b.z + bz) / 2, asp = innerWidth / innerHeight, portrait = asp < 1;
    // (a big boss: the camera further back, so all of it is in the shot)
    const bm = view && view.gates.boss(CL.k), bh = (bm && bm.height) || 8;
    const want = portrait ? 70 : 50, span = Math.max(portrait ? 22 : 34, bh * (portrait ? 2.2 : 3.6));
    const hf = Math.atan(Math.tan(want * Math.PI / 360) * asp), D = clamp(span / 2 / Math.tan(hf), 14, 70);
    const wantP = FX.tmpV.set(b.x + D, portrait ? 6.5 : 5, mz + (CL.phase === 'fire' ? Math.sin(clockT * 0.4) * 0.8 : 0));
    if (camSnap || clashCam.distanceToSquared(wantP) > 4000) { clashCam.copy(wantP); camSnap = false; } else clashCam.lerp(wantP, 1 - Math.exp(-dt * 4));
    clashLook.set(b.x, Math.max(portrait ? 2.6 : 2.4, bh * 0.36), mz);
    camera.position.copy(clashCam);
    if (CL.phase === 'fire') { const s = 0.06 + Math.abs(CL.bar) * 0.05; camera.position.x += (RND() * 2 - 1) * s; camera.position.y += (RND() * 2 - 1) * s; }
    camera.lookAt(clashLook);
    if (Math.abs(camera.fov - want) > 0.01) { camera.fov = want; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    if (me) me.root.visible = !P.dead;
    if (shake > 0.001) { const s = shake * shake * 0.8; camera.position.x += (RND() * 2 - 1) * s; camera.position.y += (RND() * 2 - 1) * s; shake = Math.max(0, shake - dt * 2.4); camera.updateMatrixWorld(); }
}
function updateCamera(dt) {
    if (CL) { updateClashCamera(dt); return; }
    const b = P.b, portrait = innerWidth < innerHeight, hk = P.bagK;
    lookDir(dirV);
    // at a Training Bag: the camera pulls back a little, so you see the bag swing
    const fx = P.vx, fz = P.vz, gy = (b.y + (P.vy - b.y) * 0.72) + 5.2;
    if (camSnap || (pivotV.x - fx) ** 2 + (pivotV.z - fz) ** 2 > 900) { pivotV.set(fx, gy, fz); pivotY = gy; camSnap = false; }
    else {
        const kx = 1 - Math.exp(-dt * 16);
        pivotV.x += (fx - pivotV.x) * kx; pivotV.z += (fz - pivotV.z) * kx;
        pivotY += (gy - pivotY) * (1 - Math.exp(-dt * (b.onGround ? 10 : 6)));
        pivotV.y = pivotY;
    }
    backV.copy(dirV).negate();
    let lim = cam.dist + (portrait ? 7 * (1 - hk * 0.75) : hk * 2) + Math.min(10, Math.max(0, b.y - P.groundY) * 0.08);
    lim = Math.min(lim, rayHit(pivotV, backV, lim + 1) - 0.8);
    // the canyon's sides, the walls still standing: the camera stays on your side of them
    if (pivotV.z - backV.z * -lim < W.plaza.z0 + 4 || pivotV.z < W.plaza.z0 + 4) {
        const m = W.halfW - 0.8;
        if (Math.abs(backV.x) > 1e-4 && pivotV.z + backV.z * lim < W.plaza.z0 + 4) lim = Math.min(lim, (Math.sign(backV.x) * m - pivotV.x) / backV.x);
        if (backV.z < -1e-4) lim = Math.min(lim, (lockBox.z - 2.4 - pivotV.z) / backV.z);
    }
    lim = Math.max(2, lim);
    camD = lim < camD ? lim : camD + (lim - camD) * (1 - Math.exp(-dt * 4));
    camPos.copy(pivotV).addScaledVector(backV, camD);
    if (camPos.y < 0.8) camPos.y = 0.8;
    camera.position.copy(camPos);
    camera.lookAt(lookV.copy(camPos).addScaledVector(dirV, 30));
    // (calm: no camera shake, no FOV kick)
    shake = 0; fovKick = 0;
    if (shake > 0.001) { const s = shake * shake * 0.8; camera.position.x += (RND() * 2 - 1) * s; camera.position.y += (RND() * 2 - 1) * s; shake = Math.max(0, shake - dt * 2.4); }
    // every takeoff widens the view a touch, easing back
    fovKick = Math.max(0, fovKick - dt * 9);
    const want = (portrait ? 86 : 70) + fovKick;
    if (Math.abs(camera.fov - want) > 0.01) { camera.fov += (want - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    if (me) me.root.visible = camD > 2.2;
}

// =====================================================================================
// Input
// =====================================================================================
const keys = {};
const touchMove = { x: 0, y: 0 };
let running = false, touchJump = false;
actions.onPanel = (open, kind) => {
    if (open) document.body.classList.remove('more');
    for (const k in keys) keys[k] = false; touchJump = false; P.holdPunch = false;
    if (!running) return;
    if (open) { adNow(kind === 'results' ? 'results' : 'panel'); BX.gameplayEnd(); } else { adNow(); BX.gameplayStart(); }
};
// which of the declared screens is up now (Boxity puts its banners round it; gameplay has none: no ads while you play)
let adShown = '';
function adNow(kind) {
    const k = kind || 'gameplay';
    if (k === adShown) return;
    adShown = k;
    BX.adScreen(k);
}
addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) { if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); if (e.key === 'Escape') closeTop(); return; }
    if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
    if (!running) return;
    if (e.code === 'Escape' && !e.repeat) { if (closeTop()) return; if (BX.isEmbedded()) BX.showPortalMenu(); else openPanel('settings'); return; }
    keys[e.code] = true;
    if (e.repeat || anyPopup()) return;
    // in a clash every press is a tap
    if (CL) { if (e.code === 'Space' || e.code === 'KeyF' || e.code === 'Enter' || e.code === 'KeyE') clashTap(); return; }
    if (e.code === 'Space') P.jumpPress = clockT;
    if (e.code === 'KeyE' && activePrompt) usePrompt();
    if (e.code === 'KeyF' || e.code === 'Enter') punch();
    if (e.code === 'KeyL') actions.toggleAuto();
    if (e.code === 'KeyR') goTo('spawn');
    if (e.code === 'KeyB') goWall();
    if (e.code === 'KeyQ') openPanel('quests');
    if (e.code === 'KeyC') openPanel('spin');
    if (e.code === 'KeyG') openPanel('shop');
    if (e.code === 'KeyZ') openPanel('gloves');
    if (e.code === 'KeyJ') openPanel('pals');
    if (e.code === 'KeyU') openPanel('work');
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; touchJump = false; drags.clear(); pinchD = 0; P.holdPunch = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
const drags = new Map();
let pinchD = 0, holdId = null;
canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    if (!running || anyPopup()) return;
    canvas.setPointerCapture(e.pointerId);
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, at: performance.now() });
    if (drags.size === 2) { const [a, b] = [...drags.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); P.holdPunch = false; holdId = null; }
    // a click or a tap on the world is a punch, straight away (a drag only costs you one punch); held still, it keeps punching.
    // The right button is only ever the camera
    else if (e.button === 0) { punch(); holdId = e.pointerId; P.holdPunch = true; }
});
canvas.addEventListener('pointermove', (e) => {
    const d = drags.get(e.pointerId);
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6) { d.moved = true; if (holdId === e.pointerId) { holdId = null; P.holdPunch = false; } }
    if (drags.size === 2) {
        const [a, b] = [...drags.values()], nd = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchD) cam.dist = clamp(cam.dist * pinchD / Math.max(20, nd), 10, 46);
        pinchD = nd;
    } else if (d.moved) {
        const k = (e.pointerType === 'touch' ? 0.0068 : 0.0045) * camSens;
        cam.yaw -= (e.clientX - d.x) * k;
        cam.pitch = clamp(cam.pitch + (e.clientY - d.y) * k, -0.5, 1.3);
    }
    d.x = e.clientX; d.y = e.clientY;
});
const endDrag = (e) => { drags.delete(e.pointerId); if (drags.size < 2) pinchD = 0; if (holdId === e.pointerId) { holdId = null; P.holdPunch = false; } };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => { cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 2, 10, 46); e.preventDefault(); }, { passive: false });
(function touchControls() {
    const stick = $('#stick'), knob = $('#knob');
    let id = null, rect = null;
    const set = (e) => {
        const r = rect;
        let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const max = r.width / 2, l = Math.hypot(dx, dy);
        if (l > max) { dx *= max / l; dy *= max / l; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        touchMove.x = dx / max; touchMove.y = dy / max;
    };
    stick.addEventListener('pointerdown', (e) => { id = e.pointerId; rect = stick.getBoundingClientRect(); stick.setPointerCapture(id); set(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; touchMove.x = touchMove.y = 0; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    const jb = $('#jumpBtn'), wb = $('#punchBtn');
    jb.addEventListener('pointerdown', (e) => { e.preventDefault(); jb.setPointerCapture(e.pointerId); P.jumpPress = clockT; touchJump = true; jb.classList.add('on'); });
    const jEnd = () => { touchJump = false; jb.classList.remove('on'); };
    jb.addEventListener('pointerup', jEnd); jb.addEventListener('pointercancel', jEnd);
    wb.addEventListener('pointerdown', (e) => { e.preventDefault(); wb.setPointerCapture(e.pointerId); wb.classList.add('on'); punch(); P.holdPunch = true; });
    const wEnd = () => { wb.classList.remove('on'); P.holdPunch = false; };
    wb.addEventListener('pointerup', wEnd); wb.addEventListener('pointercancel', wEnd);
})();

// A button: a click. A browser makes no click for a second finger, though, and a thumb on the stick is the first: then the lift of
// that finger is the tap.
let touchesDown = 0;
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touchesDown++; }, true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (e.pointerType === 'touch') touchesDown = Math.max(0, touchesDown - 1); }, true);
addEventListener('blur', () => { touchesDown = 0; });
function tapOn(el, fn) {
    let id = null, at = 0;
    el.addEventListener('pointerdown', (e) => { id = e.pointerType === 'touch' && touchesDown > 1 ? e.pointerId : null; });
    el.addEventListener('pointerup', (e) => {
        if (e.pointerId !== id) return;
        id = null;
        const r = el.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { at = performance.now(); fn(); }
    });
    el.addEventListener('pointercancel', () => { id = null; });
    el.addEventListener('click', () => { if (performance.now() - at > 700) fn(); });
}
// ----- proximity prompts (the Bar, the Upgrades, the portal, the gate, an Egg, a Training Bag with a price) -----
let activePrompt = null, promptX = -1, promptY = -1;
const pv = new V3();
function updatePrompt() {
    let best = null, bd = 1e9;
    const b = P.b;
    if (!CL && !anyPopup() && b.y < 6 && P.bag < 0) for (const p of prompts) { if (p.on && !p.on()) continue; const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z); if (d < p.r && d < bd) { bd = d; best = p; } }
    activePrompt = best;
    const el = $('#promptBtn');
    if (!best) { if (!el.hidden) el.hidden = true; return; }
    pv.copy(best.pos).setY(best.pos.y + 6).project(camera);
    if (pv.z > 1) { el.hidden = true; return; }
    el.hidden = false;
    const lbl = best.label();
    if ($('#promptTxt').textContent !== lbl) $('#promptTxt').textContent = lbl;
    const px = Math.round(clamp((pv.x + 1) / 2, 0.24, 0.76) * innerWidth), py = Math.round(clamp((1 - pv.y) / 2, 0.24, 0.74) * innerHeight);
    if (px !== promptX || py !== promptY) { promptX = px; promptY = py; el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -110%)`; }
}
function usePrompt() { if (activePrompt) { sfx('click'); activePrompt.act(); } }
tapOn($('#promptBtn'), usePrompt);

// ----- controller -----
let padMode = false, padSeen = 0, padTipsShown = false, padMenu = false, padHud = false;
function setPadMode(on) {
    if (padMode === on) return;
    padMode = on;
    document.body.classList.toggle('pad', on);
    $('#promptBtn').querySelector('kbd').textContent = on ? 'Y' : 'E';
    if (!on) { padNav.clear(); setPadMenu(false); }
    else if (running && !padTipsShown) { padTipsShown = true; showTips(); }
}
function setPadMenu(on) {
    if (padMenu !== on) { padMenu = on; document.body.classList.toggle('padmenu', on); }
    const h = on && padNav.hud && !anyPopup();
    if (padHud !== h) { padHud = h; document.body.classList.toggle('padhud', h); }
}
// a mouse, a key, a finger: the ring and the controller's hints get out of the way until the controller's used again
const padOff = () => { if (padMode) setPadMode(false); };
addEventListener('keydown', padOff, true);
addEventListener('pointerdown', padOff, true);
addEventListener('pointermove', (e) => { if (padMode && e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) padOff(); }, true);
onGamepadConnection((g, on) => {
    if (on) { toast('🎮 Controller ready!', '#7dff6b'); setPadMode(true); } else { toast('🎮 Controller disconnected', '#ffc27a'); setPadMode(false); }
});
const ZOOMS = [14, 20, 30];
function padButtons(dt) {
    if (!pad.connected) return;
    if (pad.lastUsed !== padSeen) {
        padSeen = pad.lastUsed;
        setPadMode(true);
        // a button on a controller doesn't count as a tap for the browser's sound rules everywhere
        if (pad.pressed.size && audioSuspended()) resumeAudio();
    }
    if (!running) return;
    const menu = padNav.frame(performance.now(), dt, padMode);
    setPadMenu(!!menu && padMode);
    if (!padMode) return;
    if (pad.pressed.has('START')) { if (!closeTop()) openPanel('settings'); return; }
    if (menu === 'back') { closeTop(); return; }
    if (menu) return;
    if (CL) { if (['A', 'X', 'Y', 'B', 'RT', 'LT'].some((k) => pad.pressed.has(k))) clashTap(); return; }
    if (pad.pressed.has('A')) P.jumpPress = clockT;
    if (pad.pressed.has('X') || pad.pressed.has('RT') || pad.pressed.has('LT')) punch();
    if (pad.pressed.has('RB')) actions.toggleAuto();
    for (const d of ['UP', 'DOWN', 'LEFT', 'RIGHT']) if (pad.pressed.has(d)) { padNav.enterHud(d); return; }
    if (pad.pressed.has('R3')) { const i = ZOOMS.findIndex((z) => z >= cam.dist - 0.5); cam.dist = ZOOMS[(i + 1) % ZOOMS.length] || ZOOMS[0]; }
    if (pad.pressed.has('Y')) { if (activePrompt) usePrompt(); else goWall(); }
    if (pad.pressed.has('LB')) openPanel('ascend');
    if (pad.pressed.has('BACK')) openPanel('quests');
    if (pad.pressed.has('L3')) goTo('spawn');
}

// =====================================================================================
// Everyone else in your world or your race (smoothed on the server's clock)
// =====================================================================================
const remotes = new Map();
const smp = { x: 0, y: 0, z: 0, ry: 0, a: 0, speed: 0 };
class Remote {
    constructor(p, id) {
        this.id = id;
        // where they stand at a Training Bag: never slot 0, that's yours
        let idHash = 0; for (let ci = 0; ci < id.length; ci++) idHash = (idHash * 31 + id.charCodeAt(ci)) >>> 0;
        this.slot = 1 + idHash % (BAG_SLOTS_N - 1);
        this.char = new Char({ name: p.name, pw: p.pw });
        this.char.setAvatar(p.av);
        this.av = p.av; this.track = new Track(); this.air = false; this.prevY = p.y; this.vy = 0; this.minVy = 0; this.here = false;
        this.fists = new Fists(); this.team = new Team(); this.lk = p.lk; this.bagK = 0; this.punchK = 0; this.bagI = -1;
    }
    update(p, dt, t) {
        this.track.push(p.t, p.x, p.y, p.z, p.ry, p.anim);
        this.here = p.world === S.world;
        if (!this.here || switching) { this.char.setVisible(false); this.onGround = false; return; }
        const rt = net.now() - this.track.delayFor(dt);
        if (!this.track.sample(rt, smp, dt)) { smp.x = p.x; smp.y = p.y; smp.z = p.z; smp.ry = p.ry; smp.a = p.anim; smp.speed = 0; }
        // (where they are, drawn or not: drawn, it moves to their place at a Training Dummy)
        this.x = smp.x; this.y = smp.y; this.z = smp.z;
        // past a wall you haven't broken, in your world: out of sight anyway, the wall's in the way
        const rc = cellOf(smp.z), behind = rc !== room0.cell && !(rc === room0.cell + 1 && view && view.gates.on[room0.cell] < 1);
        const air = smp.a === 2, vy = dt > 0 ? (smp.y - this.prevY) / dt : 0;
        this.vy += (vy - this.vy) * Math.min(1, dt * 12);
        if (air) this.minVy = Math.min(this.minVy, this.vy);
        if (this.air && !air) { this.char.squash(0.6); this.minVy = 0; }
        if (!this.air && air && this.vy > 3) this.char.stretch(0.5);
        this.air = air; this.prevY = smp.y;
        if (p.av !== this.av) { this.av = p.av; this.char.setAvatar(p.av); }
        this.char.setTrail(p.trail); this.char.setAura(p.aura);
        // (right up against the camera a rival would fill the screen and hide you: they aren't drawn there)
        const d2 = camera.position.distanceToSquared(FX.tmpV.set(smp.x, smp.y + 3, smp.z)), near = !behind && !CL && d2 < (lowQ ? 150 * 150 : 240 * 240) && d2 > 64;
        // (on Low nobody behind the camera is posed or drawn: their shadow and punches go with them)
        const seen = near && (!lowQ || (smp.x - camera.position.x) * camFwd.x + (smp.z - camera.position.z) * camFwd.z > -7);
        this.char.setVisible(seen);
        if (seen) {
            // their tag, when something on it has changed: Power climbs with every blast, so not more than once a second or so
            if (p.name !== this.tagName || (p.pw !== this.tagPw && t - (this.tagAt ?? -9) > (lowQ ? 2.5 : 1))) { this.tagAt = this.tagAt === undefined ? t - (this.slot % 5) * 0.4 : t; this.tagPw = p.pw; this.tagName = p.name; this.char.setLabel(p.name, p.pw); }
            this.char.fitLabel(Math.sqrt(d2));
            // (far: posed every other frame, without the small things they wear)
            const far = d2 > (lowQ ? 42 * 42 : 90 * 90);
            // squared up to a Training Bag, the same as you
            const hanging = p.post !== 255 && p.anim === 3;
            this.bagK += ((hanging ? 1 : 0) - this.bagK) * Math.min(1, dt * 8);
            if (hanging) this.bagI = p.post;
            let x = smp.x, y = smp.y, z = smp.z, ry = smp.ry;
            if (this.bagK > 0.01 && this.bagI >= 0) {
                bagSpot(this.bagI, hs, this.slot);
                const e = this.bagK;
                x += (hs.x - x) * e; z += (hs.z - z) * e; ry = lerpA(ry, hs.ry, e);
            }
            this.punchK = Math.max(0, this.punchK - dt * 0.9);
            if (p.lk !== this.lk) {
                this.lk = p.lk; this.punchK = 1;
                if (!p.cl) {
                    this.blastT = t;
                    // their energy ball too, close by
                    if (d2 < 60 * 60 && !lowQ) {
                        const fx = Math.sin(ry), fz = Math.cos(ry);
                        tmpA.set(x + fx * 1.9, y + 3.6, z + fz * 1.9);
                        if (this.bagK > 0.5 && this.bagI >= 0) { bagSpot(this.bagI, hs, this.slot); tmpB.set(hs.tx, hs.ty, hs.tz); } else tmpB.set(x + fx * 13, y + 3.2, z + fz * 13);
                        kiBlast(tmpA, tmpB, this.bagI >= 0 && this.bagK > 0.5 ? POSTS[this.bagI].c : 0x5ae8ff, false, this.bagK > 0.5);
                    }
                }
                if (d2 < 45 * 45 && t - (this.sndT || -9) > 0.12) { this.sndT = t; playAsmr('punch', 0.16 * (1 - Math.sqrt(d2) / 50), 0.92 + RND() * 0.25, panOf(x, z)); }
            }
            const q = remSt; q.x = x; q.y = y; q.z = z; q.ry = ry; q.air = air; q.moving = (smp.a === 1 || smp.speed > 2) && this.bagK < 0.3; q.speed = smp.speed; q.vy = this.vy; q.far = far; q.pose = p.cl ? 'beam' : t - (this.blastT ?? -9) < 0.17 ? 'beam' : this.bagK > 0.35 ? 'charge' : null; q.mu = p.mu; q.punch = 0; q.punchSide = this.fists.side;
            this.char.update(dt, t, q);
            this.fists.update(dt, t, this.char, p.tg, far, p.post !== 255 ? p.post : this.bagI);
            if (!far) {
                this.team.set(p.team); this.team.update(dt, t, smp.x, smp.y, smp.z, this.char.root.rotation.y, this.punchK > 0.8);
            }
            this.x = x; this.y = y; this.z = z;
        }
        this.onGround = !air;
    }
    dispose() { this.char.dispose(); }
}
const seenIds = new Set(), camFwd = new V3();
function syncRemotes(dt, t) {
    const room = net.room;
    if (!room || !room.state || !room.state.players) return;
    seenIds.clear();
    camera.getWorldDirection(camFwd); camFwd.y = 0; camFwd.normalize();
    room.state.players.forEach((p, id) => {
        if (id === room.sessionId) { if (S.name !== p.name) { S.name = p.name; if (me) me.setLabel(S.name, pw3(powerNow())); } return; }
        seenIds.add(id);
        let r = remotes.get(id);
        if (!r) { r = new Remote(p, id); remotes.set(id, r); if (running && p.name) BX.playerJoined(p.name); }
        r.update(p, dt, t);
    });
    for (const [id, r] of remotes) if (!seenIds.has(id)) { r.dispose(); remotes.delete(id); }
}

// =====================================================================================
// HUD buttons
// =====================================================================================
let switching = false;
// (the button lets go of the keyboard: SPACE jumps, it never presses the last button clicked again)
const bind = (sel, fn) => { const el = $(sel); tapOn(el, () => { sfx('click'); el.blur(); fn(); }); };
bind('#bGloves', () => openPanel('gloves'));
bind('#bPals', () => openPanel('pals'));
bind('#bWork', () => openPanel('work'));
bind('#bRebirth', () => openPanel('rebirth'));
// at the Level cap the Level bar is the way to Rebirth (on a phone the Rebirth button sits under MORE)
bind('#lvBar', () => { if (S.lv >= lvCap(S.rebirths)) openPanel('rebirth'); });
bind('#bSpin', () => openPanel('spin'));
bind('#bQuests', () => openPanel('quests'));
bind('#bDaily', () => openPanel('daily'));
bind('#bWorlds', () => openPanel('worlds'));
bind('#bSettings', () => openPanel('settings'));
// a phone held upright shows only the main buttons; MORE opens the rest (and a panel opening folds them away again)
bind('#bMore', () => document.body.classList.toggle('more'));
// (a tap on the dark round the open menu shuts it too)
$('#menuGrid').addEventListener('click', (e) => { if (e.target.id === 'menuGrid') document.body.classList.remove('more'); });
bind('#tmShop', () => openPanel('shop'));
bind('#tmGifts', () => openPanel('gifts'));
bind('#tmSettings', () => openPanel('settings'));
bind('#tmAutoReb', () => toggleAutoReb());
bind('#bShop', () => openPanel('shop'));
bind('#bGift', () => openPanel('gifts'));
bind('#questLine', () => openPanel('quests'));
bind('#winsBox', () => openPanel('boards'));
bind('#gemsBox', () => openPanel('shop'));
bind('#bX2', () => openPanel('shop'));
bind('#bW2', () => openPanel('shop'));
const toggleAutoReb = () => { actions.autoReb(!S.autoReb); S.autoReb = S.autoReb ? 0 : 1; sfx('equip'); updateHud(); };
bind('#bAutoReb', () => toggleAutoReb());
bind('#bPlay', () => openPanel('ascend'));
bind('#bAuto', () => actions.toggleAuto());
bind('#bGo', () => goWall());
function goWall() {
    if (CL) return;
    if (S.inGauntlet) goTo('post'); else goTo('wall', frontier());
}
function fadeOut() { $('#fade').style.opacity = 1; return sleep(260); }
function fadeIn() { $('#fade').style.opacity = 0; }
let showFps = false;
actions.fpsOn = () => showFps;
actions.toggleFps = () => { showFps = !showFps; $('#fps').hidden = !showFps; };
actions.toggleAuto = () => {
    if (!S.autoOpen) { toast('⏳ The Auto Clicker is free in a moment: keep playing!', '#ffe24a'); return; }
    S.autoOn = !S.autoOn;
    if (S.autoOn) toast('⚡ AUTO CLICKER on: it blasts for you', '#7dff6b');
    updateHud();
};
// (a rewarded ad, one at a time: x2 Power for ${CFG.adX2Mins} minutes, granted on the server once Boxity's token checks out)
let adAsking = false;
actions.adsOk = () => BX.adsAvailable();
actions.adX2 = async () => {
    if (adAsking) return;
    if (!BX.adsAvailable()) { toast('No ad right now: try again later!', '#ff9a8a'); return; }
    adAsking = true;
    const r = await BX.showRewarded('x2-power');
    adAsking = false;
    if (r && r.status === 'completed' && r.rewardToken) net.send('adx2', { token: r.rewardToken }); else toast('No ad was watched: try again later!', '#ff9a8a');
};
actions.openBoard = (id) => { if (!BX.openLeaderboard(id || 'power')) toast('The full leaderboards are on Bloxity', '#ffffff'); };
actions.inBoxity = () => BX.isEmbedded();
actions.onCG = () => BX.ON_CG;
actions.saveSetting = (key, value) => BX.saveSettings({ [key]: value });
let boards = { wins: [], power: [], rebirths: [] };
actions.ascend = () => net.send('ascend', {});
actions.autoReb = (on) => net.send('autoReb', { on: !!on });
actions.boards = () => boards;
actions.world = (w) => { if (w === S.world) { closeTop(); goTo('spawn'); return; } net.send('world', { w }); };
actions.toggleMusic = () => toggleMusic();
addEventListener('resize', () => measureHud());

// =====================================================================================
// Networking
// =====================================================================================
const BLOXITY_GAME_ID = import.meta.env.VITE_BLOXITY_GAME_ID || '';
// Hosted on Boxity: every connect resolves a pod through the Boxity matchmaker (never a fixed <id>.host address), a new Client from each
// answer, retried with a backoff while a server wakes up (up to a minute). Locally: the server that serves the page (or the dev server's
// game port). The page never works out where it is from its own address: Boxity tells it (BX.env()).
let relayId = '';
async function serverEndpoint() {
    if (BLOXITY_GAME_ID && BX.bloxity.available()) {
        const t0 = Date.now();
        let wait = 1200;
        while (Date.now() - t0 < 60000) {
            const r = await BX.resolveEndpoint(BLOXITY_GAME_ID);
            if (r && r.endpoint) { relayId = r.roomId || ''; if (r.cold) loadingText('Waking up a server…'); return r.endpoint; }
            loadingText('Waking up a server…');
            await sleep(wait); wait = Math.min(8000, wait * 1.6);
        }
        throw new Error('the Boxity matchmaker did not answer');
    }
    // (VITE_SERVER_URL: local test runs only, a game server on another local port)
    return import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:3373` : location.origin);
}
// a room by its id (?roomId= from Boxity's Open Rooms, a friend's invite, a CrazyGames invite): 'relay~colyseus' joins that pod's room
// straight away; a bare id is looked up in the room directory first (a bare joinById could land on another pod)
async function joinById(roomParam, opts) {
    const [relay, rid] = roomParam.includes('~') ? roomParam.split('~') : ['', roomParam];
    if (relay) { const c = new Client(BX.env().playUrl.replace(/^http/, 'ws') + '/v1/ws/' + relay); relayId = relay; return c.joinById(rid, opts); }
    if (BLOXITY_GAME_ID) {
        const r = await fetch(BX.env().playUrl + '/v1/dir/' + BLOXITY_GAME_ID + '/list').then((x) => x.json()).catch(() => null);
        const e = r && Array.isArray(r.rooms) ? r.rooms.find((x) => x.id === rid || x.roomId === rid || x.colyseusRoomId === rid) : null;
        if (e && e.joinUrl) return new Client(e.joinUrl).joinById(rid, opts);
    }
    return null;
}
let lastMoveSent = 0, lastMoveKey = '';
function sendMove(force) {
    if (switching) return;
    const now = performance.now();
    if (!force && now - lastMoveSent < 66) return;
    const b = P.b, hanging = P.bag >= 0 && P.bagK > 0.3;
    const a = hanging ? 3 : !b.onGround ? 2 : P.moving ? 1 : 0;
    const m = { x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), ry: +P.facing.toFixed(3), a };
    if (hanging) m.post = P.bag;
    const key = m.x + ',' + m.y + ',' + m.z + ',' + m.ry + ',' + a;
    if (!force && key === lastMoveKey && now - lastMoveSent < 500) return;
    lastMoveKey = key; lastMoveSent = now;
    m.ts = Math.round(net.now());
    net.send('move', m);
}
function playerUid() {
    let uid = storageGet('pp1_uid');
    if (!uid) { uid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); storageSet('pp1_uid', uid); }
    return uid;
}
// an answer from the server: its numbers, plus what you've blasted since that it hasn't seen yet
function reconcile(m) {
    if (m.ack !== undefined) while (pending.length && pending[0].s <= m.ack) pending.shift();
    let x = out.xp, n = out.n;
    for (const p of pending) { x += p.xp; n += p.n; }
    S.pendXp = x; S.pendN = n;
    if (m.xp !== undefined) S.xp = Math.min((m.need || S.need) - 0.01, m.xp + x);
    if (m.wn !== undefined && m.wn !== walls.next) drawWalls(m.wn, S.world);
    delete m.xp; delete m.ack; delete m.wn;
}
let gotProfile = false, lastGems = 0, lastWins = 0, lastReb = -1, epochSet = false, connLost = false;
async function connect(name, endpoint) {
    const id = BX.identity();
    const opts = { uid: playerUid(), name: name || id.name, token: id.token, av: packAvatar(BX.currentAvatar()), save: storageGet('pp1_save') || '' };
    let room = null;
    // Boxity's Join button and invites open the game with ?roomId=: that room first (gone or full: normal matchmaking)
    const wantRoom = new URLSearchParams(location.search).get('roomId');
    if (wantRoom && !connect.tried) { connect.tried = true; try { room = await joinById(wantRoom, opts); } catch (e) { room = null; } }
    if (!room) { relayId = ''; const url = endpoint || await serverEndpoint(); room = await new Client(url).joinOrCreate('gym', opts); }
    net.room = room;
    net.bloxity = false;
    BX.updateRoom(relayId ? relayId + '~' + room.roomId : room.roomId);
    // (the shaders' clock starts a little in the past, so a wall broken just before you came still has a time)
    // (only once: every wall's time is on that clock, and a reconnect mustn't wind it back)
    room.onMessage('hello', (m) => { if (staleBuild(m.build)) return; net.offset = m.now - Date.now(); if (!epochSet) { epochSet = true; setEpoch(m.now - 300000); } net.bloxity = !!m.bloxity; pingSend(); });
    room.onDrop(() => { toast('📶 Connection lost: reconnecting…', '#ffe24a'); });
    room.onReconnect(() => { toast('📶 Back online!', '#7dff6b'); });
    room.onMessage('pong', onPong);
    room.onMessage('profile', (m) => {
        const first = !gotProfile;
        if (m.save) storageSet('pp1_save', m.save);
        delete m.now;
        const prevWorld = S.world;
        reconcile(m);
        Object.assign(S, m);
        S.x2 = (S.x2Until || 0) > net.now();
        S.profileAt = Date.now();
        gotProfile = true;
        if (!first && m.gems > lastGems) { bump('#gemsBox'); sfx('gem'); }
        if (!first && m.wins > lastWins + 0.5) bump('#winsBox');
        lastGems = m.gems; lastWins = m.wins;
        if (me) { me.setLabel(S.name, pw3(powerNow())); me.setTrail(S.trail); me.setAura(S.aura); }
        setProgress();
        if (lastReb !== S.rebirths) { lastReb = S.rebirths; document.body.classList.toggle('reborn', S.rebirths > 0); }
        // a world switch made elsewhere (another tab) shows up here
        if (!first && running && !switching && !CL && prevWorld !== S.world && view && view.w !== S.world) switchWorld(S.world, W.spawn.x, W.spawn.z);
        refreshPanels();
        updateHud();
    });
    // while punching: only what changes then, four times a second
    room.onMessage('lite', (m) => {
        reconcile(m);
        S.lv = m.lv; S.need = m.need; S.wins = m.wins; S.totalPower = m.totalPower; S.power = m.power; S.punches = m.punches; S.megas = m.megas; S.broken = m.broken;
        if (m.qv !== undefined) S.qv = m.qv;
        if (m.bests) S.bests = m.bests;
        S.profileAt = S.profileAt || Date.now();
        updateHud();
    });
    room.onMessage('walls', (m) => drawWalls(m.next, m.w));
    room.onMessage('toast', (m) => toast(m.text, m.color));
    room.onMessage('toastreward', (m) => { toast(m.text, '#7dff6b'); sfx('gem'); });
    room.onMessage('broke', (m) => notEnough(m));
    room.onMessage('code', (m) => codeResult(m));
    room.onMessage('boards', (m) => { boards = m; if (view) view.setBoards(m); if (panelIs('boards')) refreshPanels(); });
    // a Boxity event's values: the look, the music, the rules (rewards are the server's)
    room.onMessage('knobs', (m) => { K = cleanKnobs(m && m.knobs); applyKnobs(); });
    room.onMessage('reward', (m) => { popup(m.gems && !/pc|wc/.test(m.text) ? '💎' : '🎁', m.why || 'Reward!', m.text, '#ffe24a', true); sfx('reward'); calmConfetti(0); if (/wc/.test(m.text)) flyWins(8); });
    room.onMessage('levelup', (m) => {
        const was = S.lv;
        S.lv = m.lv; S.need = xpNeed(m.lv, S.rebirths); S.xp = 0;
        sfx('levelup');
        levelUp(was, m.lv, m.cap);
        if (m.cap) { calmConfetti(50); toast('🔄 Level cap! Rebirth for x' + rebirthMult((S.rebirths || 0) + 1) + ' Power', '#e0a8ff'); }
        if (me) { calmSparkle(P.b, 0xffe24a); me.setLabel(S.name, pw3(powerNow())); }
        updateHud();
    });
    // ----- beam clashes -----
    room.onMessage('cStart', (m) => startClash(m));
    room.onMessage('cSync', (m) => clashSync(m));
    room.onMessage('cEnd', (m) => endClash(m));
    room.onMessage('cOff', () => closeClash());
    room.onMessage('ascended', (m) => {
        if (view) view.gates.reviveAll();
        closeClash();
        sfx('rankup');
        popup('🌟', 'ASCENSION ' + m.a + '!', '+' + m.gain + ' Essence: every blast now x' + (Math.round(m.mult * 100) / 100) + ' Power, for good', '#e0a8ff');
        pending.length = 0; out.n = 0; out.xp = 0; S.pendXp = 0; S.pendN = 0;
        teleport(m.x, 0, m.z, Math.PI);
    });
    room.onMessage('warped', (m) => warpTo(m.x, m.y, m.z));
    room.onMessage('reborn', (m) => {
        sfx('rankup');
        closeClash();
        if (view) view.gates.reviveAll();
        popup('🔄', 'REBIRTH ' + m.r + '!', 'Every blast now gives x' + rebirthMult(m.r) + ' Power', '#e0a8ff');
        calmConfetti(90);
        pending.length = 0; out.n = 0; out.xp = 0; S.pendXp = 0; S.pendN = 0;
        teleport(m.x, 0, m.z, Math.PI);
    });
    room.onMessage('warp', (m) => { closeClash(); S.world = m.w; pending.length = 0; out.n = 0; out.xp = 0; S.pendXp = 0; S.pendN = 0; switchWorld(m.w, m.x, m.z); });
    room.onMessage('spun', (m) => onSpun(m));
    room.onMessage('hatched', (m) => { hatchShow(m); });
    room.onMessage('bought', (m) => {
        sfx('buy');
        calmConfetti(60);
        if (m.what === 'glove') { const g = GLOVES[m.i]; popup('🥋', g.name.toUpperCase() + '!', 'x' + fmt(beltMult(g)) + ' Power a blast', '#ff9ac0'); if (me) calmSparkle(P.b, g.c1); }
        else if (m.what === 'upgrade') toast('⬆️ Upgraded!', '#7dff6b');
        else if (m.what === 'post') toast('🎯 The ' + POSTS[m.i].name + ' is open: go and train on it!', '#7dff6b');
    });
    room.onMessage('taskdone', (m) => { sfx('task'); toast('✅ Daily task done: ' + TASKS[m.k].text + '! Claim it in Quests', '#7dff6b'); });
    room.onMessage('questdone', (m) => { sfx('task'); questDone(m); if (m.wins) flyWins(m.wins); });
    room.onMessage('authed', (m) => { S.name = m.name; });
    room.onMessage('snap', (m) => { P.snaps++; teleport(m.x, m.y, m.z); });
    room.onMessage('emote', (m) => { const r = remotes.get(m.s); if (r && r.char.blox) playEmoteOn(r.char.blox, m.id); });
    room.onMessage('chat', (m) => { const r = remotes.get(m.s); if (r) chatBubble(r.char.root, m.text); else if (m.s === room.sessionId && me) chatBubble(me.root, m.text); });
    room.onLeave((code) => {
        if (code === 4000) { $('#connectErr').textContent = 'You joined from somewhere else.'; }
        else $('#connectErr').textContent = 'Lost the connection to the server.';
        $('#start').hidden = false; $('#connectErr').hidden = false; $('#retryBtn').hidden = false; $('#loading').textContent = '';
        running = false; connLost = true;
        audioAway(true);
    });
    return room;
}
// a quick way round: behind a short fade
async function warpTo(x, y, z) {
    if (CL) return;
    switching = true;
    await fadeOut();
    switching = false;
    teleport(x, y || 0, z, Math.PI);
    fadeIn();
    calmSparkle(P.b, 0x7dff6b);
}
// A Boxity event's look and sound on this page: a knob at its default changes nothing (each world keeps its own)
const WEATHER = {
    snow: { color: 0xffffff, dir: -0.45, snow: true }, petals: { color: 0xffa8d8, dir: -0.3, snow: true }, leaves: { color: 0xffa040, dir: -0.35, snow: true },
    rain: { color: 0x9ec8ff, dir: -3.2, snow: false }, confetti: { color: 0xff6ad5, dir: -0.6, snow: false }, embers: { color: 0xff7a2a, dir: 0.7, snow: false },
};
function applyKnobs() {
    const D = cleanKnobs({}), hex = (v, d) => (v === d ? null : parseInt(v.slice(1), 16));
    setEventLook({ sky: hex(K.skyColor, D.skyColor), fog: hex(K.fogColor, D.fogColor), tint: hex(K.lightTint, D.lightTint), fogDensity: K.fogDensity, light: K.lightIntensity, time: K.timeOfDay });
    evAmb = WEATHER[K.weather] || null;
}
// a server with a newer build than this page (it restarted with new code): load the new one, saves are on the server
function staleBuild(build) {
    if (!import.meta.env.PROD || !build || CL) return false;
    const el = document.querySelector('script[type="module"][src*="/assets/index-"]'), mine = el ? el.getAttribute('src').split('/').pop() : '';
    if (!mine || mine === build) return false;
    // (once per build: if a host's page and its server ever differ, it plays on rather than reloading over and over)
    try { if (sessionStorage.getItem('pp1_reloaded') === build) return false; sessionStorage.setItem('pp1_reloaded', build); } catch (e) { return false; }
    console.info('[build] the server has ' + build + ', this page is ' + mine + ': reloading');
    location.reload();
    return true;
}
// the daily reward pops up only on the ground, between things
function offerDaily() {
    if (offerDaily.done) return;
    if (room0.open >= 0 || CL) { setTimeout(offerDaily, 3000); return; } // not while a door is open: that time is for walking through
    if (!running || !P.b.onGround || anyPopup()) return;
    if (!dailyStatus(S.daily, net.now()).can) return;
    offerDaily.done = true;
    openPanel('daily');
}
async function playEmoteOn(avatar, id) {
    if (!avatar) return;
    const cat = await BX.loadEmotes();
    const e = cat.get(id);
    if (e && e.clip) avatar.playEmote(e.clip);
}
// a Boxity chat line over its sender's head (found by their Boxity account id; a newer line replaces it)
function onBoxityChat(m) {
    let root = null;
    if (m.isLocalPlayer) root = me && me.root;
    else { const uid = String(m.userId || '').replace(/^legion_/, ''); const room = net.room; if (uid && room && room.state) room.state.players.forEach((p, id) => { if (p.bx && p.bx === uid) { const r = remotes.get(id); if (r) root = r.char.root; } }); }
    if (!root) return;
    const text = BX.bubbleText(m);
    if (!BX.attachBubble(T, root, text)) chatBubble(root, text);
}
// (calm: celebrations are the sound and the pop-up only, nothing raining over the screen)
function calmConfetti() {}
function calmSparkle() {}
function chatBubble(group, text) {
    if (!group) return;
    if (group.userData.bubbleLbl) { group.remove(group.userData.bubbleLbl); group.userData.bubbleLbl.material.map.dispose(); }
    const lb = billboard([{ t: '💬 ' + text, c: '#ffffff', s: '#10203a', px: 44 }], 9, 1024, new V3(0, 11, 0), group);
    group.userData.bubbleLbl = lb;
    setTimeout(() => { if (group.userData.bubbleLbl === lb) { group.remove(lb); lb.material.map.dispose(); group.userData.bubbleLbl = null; } }, 5000);
}

// =====================================================================================
// Every frame
// =====================================================================================
let clockT = 0, slowT = 0, pingT = 0, metaT = 20;
function update(dt) {
    clockT += dt;
    const t = clockT;
    CU.uNow.value = rel(net.now());
    lowQ = getQuality() === 'low';
    pumpAvatars();
    beginGloves(); beginPals();
    updateMe(dt);
    updatePunches(dt);
    updatePrompt();
    syncRemotes(dt, t);
    updateGuide(t);
    contactShadows();
    if (P.b.z > 0 && !CL) shopGlove(t);
    if (view) view.gates.update(t, P.b.x, P.b.z, room0.cell);
    if (CL) clashTick(dt);
    updateShatter(dt); updateKi(dt); updateNeon(dt);
    if (popT > 0 && me) { popT = Math.max(0, popT - dt); const u = 1 - popT / 0.55, sc = u < 1 ? Math.max(0.01, 1 + Math.sin(u * Math.PI) * 0.18 - (1 - u) * (1 - u)) : 1; me.root.scale.setScalar(sc); }
    if (me && (tagT -= dt) <= 0) { tagT = lowQ ? 1 : 0.4; $('#bGo').classList.toggle('want', !CL && room0.cell > 0 && room0.cell < WALLS_N && room0.open < 0 && oddsOf(room0.cell) === 'no'); me.setLabel(S.name, pw3(powerNow())); }
    endGloves(); endPals();
    chipsTick();
    updateEffects(dt);
    updateFx(dt);
    S.powerShown = powerNow();
    animateCounters(dt);
    if (P.combo && t - P.comboT > 0.8) { P.combo = 0; comboShow(0); }
    slowT -= dt;
    if (slowT <= 0) {
        slowT = 1;
        S.x2 = (S.x2Until || 0) > net.now();
        S.frontTxt = 'Stage ' + (frontier() + 1);
        if (!anyPopup()) adNow();
        updateHud();
    }
    pingT -= dt;
    if (pingT <= 0) { pingT = pingEvery(); pingSend(); }
    metaT -= dt;
    if (metaT <= 0) { metaT = 30; sendMeta(); }
}
// the contact shadows (Low quality): under you and everyone near
function contactShadows() {
    SH.shadowsOn(lowQ);
    if (!lowQ) { SH.begin(); SH.end(); return; }
    SH.begin();
    SH.add(P.vx, 0, P.vz, Math.max(0, P.vy), 3);
    for (const r of remotes.values()) if (r.here && r.x !== undefined) SH.add(r.x, 0, r.z, Math.max(0, r.y), 3);
    SH.end();
}
let evAmb = null;
const AMB = { techno: { color: 0xc8a0ff, dir: 0.3, snow: false }, springs: { color: 0xffd8f0, dir: 0.3, snow: false }, summit: { color: 0xffffff, dir: 0.2, snow: true }, canyon: { color: 0xffc080, dir: 0.5, snow: false }, swamp: { color: 0xc8ff5a, dir: 0.3, snow: false } };
function updateCameraAll(dt) {
    updateCamera(dt);
    const t = clockT;
    if (shadowDue()) snapShadow(FX.tmpV.set(P.b.x, P.b.y, P.b.z));
    updateSky(camera.position, t, dt);
    updateAmbient(camera.position, t, evAmb || AMB[WORLDS[S.world].mood] || AMB.springs);
    setSpeedLines(0, dt);
}

// ----- play stats: how the game runs on this device and any error it hit -----
const fpsWin = { sum: 0, n: 0 }, errSeen = new Set(), errQueue = [];
let metaFirst = true, loadSecs = 0, lastFps = 60;
function noteError(msg, src, line, col) {
    const file = src ? String(src).split('/').pop().split('?')[0] : '';
    const k = String(msg || '?').slice(0, 150) + (file ? ' @' + file + ':' + (line || 0) + ':' + (col || 0) : '');
    if (errSeen.has(k) || errSeen.size >= 20) return;
    errSeen.add(k); errQueue.push(k);
}
window.addEventListener('error', (e) => noteError(e.message, e.filename, e.lineno, e.colno));
window.addEventListener('unhandledrejection', (e) => noteError('promise: ' + ((e.reason && e.reason.message) || e.reason)));
addEventListener('pagehide', () => { if (running) sendMeta(); });
let gpuNameCache = null;
function gpuName() {
    if (gpuNameCache !== null) return gpuNameCache;
    gpuNameCache = GPU_NAME.slice(0, 90) + (renderer.getContext().getContextAttributes().antialias ? '' : ' (no AA)');
    return gpuNameCache;
}
function sendMeta() {
    const m = { touch: isTouch, fps: fpsWin.n ? Math.round(fpsWin.sum / fpsWin.n) : lastFps, q: getQuality(), errs: errQueue.splice(0, 5) };
    fpsWin.sum = 0; fpsWin.n = 0;
    if (metaFirst) { metaFirst = false; Object.assign(m, { gpu: gpuName(), load: loadSecs, dpr: Math.round(devicePixelRatio * 100) / 100, w: innerWidth, h: innerHeight, cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0 }); }
    net.send('meta', m);
}

// ----- the smoothness watch (every half second): the resolution adapts first, then the quality -----
const fpsWatch = { t: 0, avg: 60, low: 0, good: 0, trial: null, cpuUntil: 0, fails: 0, upAt: -99, upFrom: 1, ceil: 1, ceilUntil: 0, holdUntil: 0, lows: 0 };
// a world switch builds things for a moment: the watcher looks away for a few seconds
function holdFpsWatch(secs) { fpsWatch.holdUntil = fpsWatch.t + (secs || 4); fpsWatch.avg = Math.max(fpsWatch.avg, 58); }
let watchOff = false;
function watchFps(fps) {
    if (!running || document.hidden || watchOff) return;
    const w = fpsWatch;
    w.t += 0.5;
    // a single stall (one slow half-second) doesn't count: only two in a row do
    w.lows = fps < 45 ? w.lows + 1 : 0;
    if (w.lows === 1 && fps < 45) return;
    w.avg += (fps - w.avg) * 0.35;
    if (w.t < 3 || w.t < w.holdUntil) return;
    if (w.t > w.ceilUntil) w.ceil = 1;
    if (w.trial) {
        if (w.t - w.trial.at < 2) return;
        if (w.avg < w.trial.fps * 1.06) { setResScale(w.trial.prev); w.fails++; w.cpuUntil = w.t + Math.min(240, 30 * w.fails); } else w.fails = 0;
        w.trial = null;
        return;
    }
    // a quality step up that didn't hold: straight back down, and no more tries this session
    if (w.upQ && w.t - w.upQ.at < 25 && w.avg < 52) { const back = w.upQ.prev; w.upQ = null; w.upBlocked = true; setQuality(back, true, true); holdFpsWatch(4); return; }
    if (w.upQ && w.t - w.upQ.at >= 25) w.upQ = null;
    const scale = getResScale();
    // high frame rates first: below 54 a 60 Hz screen is already missing frames
    if (w.avg < 54 && w.t > w.cpuUntil && scale > 0.56) {
        if (w.t - w.upAt < 6) { w.ceil = w.upFrom; w.ceilUntil = w.t + 60; }
        w.trial = { at: w.t, fps: w.avg, prev: scale };
        // (a phone far behind: a bigger step, so it is smooth again in a couple of seconds)
        setResScale(Math.max(0.5, scale * (isTouch && w.avg < 42 ? 0.72 : 0.85)));
        w.good = 0;
        return;
    }
    if (w.avg >= 57) {
        w.good += 0.5;
        if (w.good >= 6 && scale < w.ceil - 0.01) { w.good = 0; w.upAt = w.t; w.upFrom = scale; setResScale(Math.min(w.ceil, scale / 0.88)); }
    } else w.good = 0;
    if (!autoQualityAllowed()) return;
    // room to spare (a steady 58+ at full resolution for half a minute): one step up, as far as this device goes
    // (never over a choice made in Settings)
    w.fine = w.avg >= 58 && scale >= 0.99 && !w.upQ ? (w.fine || 0) + 0.5 : 0;
    if (w.fine >= 30 && !w.upBlocked && !qualityChosen() && Q_ORDER.indexOf(getQuality()) < Q_ORDER.indexOf(MAX_QUALITY)) {
        const prev = getQuality(), up = Q_ORDER[Q_ORDER.indexOf(prev) + 1];
        w.fine = 0; w.upQ = { at: w.t, prev };
        setQuality(up, true, true);
        holdFpsWatch(4);
        allowLiveMusic(up !== 'low' && !SLOW_NET);
        return;
    }
    w.low = w.avg < 45 && (scale <= 0.56 || w.t < w.cpuUntil) ? w.low + 0.5 : 0;
    if (w.low < 3) return;
    w.low = 0;
    const next = { high: 'medium', medium: 'low' }[getQuality()];
    if (!next) return;
    w.upBlocked = true;
    setQuality(next, true, w.t < 45);
    toast('⚙️ Graphics set to ' + (next === 'medium' ? 'Medium' : 'Low') + ' for smoother play', '#7de8ff');
}
// Even frame pacing: on a fast screen (120 Hz and up) a frame that misses the refresh waits for the next one, so
// a game (or a 120 Hz phone) running between half and full rate shows frames of uneven length (a stutter, though the FPS is high).
// When most frames miss and some don't, it draws every other refresh instead: an even 72 on a 144 Hz screen.
const ivs = [];
let refreshMs = 0, paceN = 0, strikes = 0, pacedAt = 0, paced = false, trial = false;
function noteInterval(ms) { if (ms > 2 && ms < 60 && ivs.length < 400) ivs.push(ms); }
function paceFrames() {
    if (!running || document.hidden) return;
    const now = performance.now();
    if (paced) { if (!isTouch && now - pacedAt > 30000) { paced = false; skipOdd = false; trial = true; ivs.length = 0; } return; }
    if (ivs.length < 200) return;
    paceN++;
    const s = ivs.slice().sort((a, b) => a - b), p10 = s[Math.floor(s.length * 0.1)];
    refreshMs = refreshMs ? Math.min(refreshMs, p10) : p10;
    const late = s.filter((v) => v > refreshMs * 1.5).length / s.length;
    ivs.length = 0;
    const uneven = refreshMs < 9 && late > 0.25 && late < 0.9;
    strikes = uneven ? strikes + 1 : 0;
    if ((trial && uneven) || (paceN > 3 && strikes >= 2 && fpsWatch.t >= fpsWatch.holdUntil)) {
        paced = true; skipOdd = true; pacedAt = now; strikes = 0;
        console.info('[pace] every other refresh (' + Math.round(500 / refreshMs) + ' FPS), ' + Math.round(late * 100) + '% of frames were late');
    }
    trial = false;
}
const perf = { n: 0, sum: 0, max: 0, last: 0 };
const spikes = [], slowParts = [];
let secAvg = {};
let frameErrors = 0, lastFrame = 0, loadingSignaled = false, fpsAcc = 0, fpsFrames = 0, skipOdd = false, oddFrame = false;
let rafN = 0;
// scrolled out of view in a feed (the page doesn't count as hidden then): no sound, nothing worked out or drawn
let offscreen = false, paused = false;
if ('IntersectionObserver' in window) new IntersectionObserver((es) => { offscreen = !es[es.length - 1].isIntersecting; audioAway(offscreen || connLost); }).observe($('#app'));
function frame(now) {
    requestAnimationFrame(frame);
    if (offscreen || paused) { lastFrame = 0; return; }
    rafN++;
    if (skipOdd) { oddFrame = !oddFrame; if (oddFrame) return; }
    const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
    if (lastFrame && !skipOdd) noteInterval(now - lastFrame);
    fpsAcc += (now - (lastFrame || now)) / 1000; fpsFrames++;
    if (fpsAcc >= 0.5) {
        const fps = fpsFrames / fpsAcc;
        lastFps = Math.round(fps);
        if (running && !document.hidden) { fpsWin.sum += fps; fpsWin.n++; }
        if (showFps) $('#fps').textContent = lastFps + ' FPS';
        if (isTouch && !skipOdd && fps > 100) skipOdd = true;
        // drawing every other refresh only makes sense on a fast screen keeping up: if the refreshes themselves are slow, draw them all
        if (skipOdd && rafN / fpsAcc < 95) { skipOdd = false; paced = false; pacedAt = 0; }
        rafN = 0;
        paceFrames();
        watchFps(fps); fpsAcc = 0; fpsFrames = 0;
    }
    if (lastFrame && now - lastFrame > 45 && spikes.length < 60) spikes.push({ at: Math.round(now), ms: Math.round(now - lastFrame), work: +perf.last.toFixed(1), res: getResScale() });
    lastFrame = now;
    if (!loadingSignaled) { loadingSignaled = true; BX.triggerAllSettings(); }
    if (epochSet) CU.uNow.value = rel(net.now());
    pollGamepad();
    padButtons(dt);
    if (running) {
        const w0 = performance.now();
        try {
            prof.start();
            update(dt);
            prof.mark('update');
            updateCameraAll(dt);
            prof.mark('camera+sky');
            render();
            prof.mark('render');
        } catch (e) {
            if (frameErrors++ < 5) console.error('[frame]', e);
            const at = String((e && e.stack) || '').split('\n').find((l) => /:\d+:\d+/.test(l)) || '';
            noteError('[frame] ' + ((e && e.message) || e), '', 0, 0);
            if (at) noteError('[frame at] ' + at.trim().slice(-120));
        }
        const w = performance.now() - w0;
        perf.n++; perf.sum += w; perf.max = Math.max(perf.max, w); perf.last = w;
        for (let i = 0; i < prof.parts.length; i += 2) secAvg[prof.parts[i]] = (secAvg[prof.parts[i]] || 0) + prof.parts[i + 1];
        secAvg.n = (secAvg.n || 0) + 1;
        if (w > 50 && slowParts.length < 20) { const o = {}; for (let i = 0; i < prof.parts.length; i += 2) o[prof.parts[i]] = +(o[prof.parts[i]] || 0) + +prof.parts[i + 1].toFixed(1); slowParts.push({ at: Math.round(now), ms: Math.round(w), calls: renderer.info.render.calls, prog: renderer.info.programs.length, ...o }); }
    }
}

// =====================================================================================
// Boot: build everything behind the loading screen, join, play (no start menu)
// =====================================================================================
function loadingText(t) { $('#loading').textContent = t; }
let joining = false, joinTask = null, worldReady = null;
async function joinServer() {
    const endpointTask = serverEndpoint();
    endpointTask.catch(() => {});
    await waitForLogin(400);
    const saved = (storageGet('pp1_name') || '').slice(0, 20);
    for (let attempt = 0; ; attempt++) {
        try { return await connect(BX.identity().loggedIn ? '' : saved, attempt === 0 ? await endpointTask : null); } catch (e) {
            if (attempt >= 4) throw e;
            console.warn('[join] attempt', attempt + 1, 'failed:', e && e.message);
            loadingText('Waking up a server…');
            await sleep(2000 * (attempt + 1));
        }
    }
}
function waitForLogin(ms) {
    if (!BX.bloxity.ready || BX.identity().loggedIn) return Promise.resolve();
    return new Promise((res) => { const t0 = performance.now(); (function check() { if (BX.identity().loggedIn || performance.now() - t0 > ms) res(); else setTimeout(check, 100); })(); });
}
async function play() {
    if (joining || running) return;
    joining = true;
    $('#connectErr').hidden = true; $('#retryBtn').hidden = true;
    if (!joinTask) joinTask = joinServer();
    initAudio();
    try {
        await worldReady;
        loadingText('Joining a server…');
        $('#loadBar').style.width = '92%';
        BX.loadingStep('Joining a server…');
        await joinTask;
        const t0 = performance.now();
        while (!gotProfile && performance.now() - t0 < 6000) await sleep(50);
    } catch (e) {
        joinTask = null;
        console.error(e);
        joining = false;
        loadingText('');
        $('#connectErr').hidden = false;
        $('#connectErr').textContent = 'Could not reach the game server. Check your connection and try again.';
        $('#retryBtn').hidden = false;
        BX.loadingEnd();
        return;
    }
    joining = false;
    // the rest of the punch and wall sounds, one kind at a time while the game's idle
    setTimeout(async () => { if (view && view.paintRest) await view.paintRest(); if (!(await asmrInWorker(null))) buildAsmr(idleMoment); }, 1500);
    if (connLost) { BX.loadingEnd(); return; }
    // your world (the one you were in last time)
    if (S.world !== view.w) buildView(S.world);
    drawWalls(walls.next, view.w);
    setProgress();
    running = true;
    S.joinedAt = Date.now();
    if (!me) buildMe();
    me.setTrail(S.trail); me.setAura(S.aura);
    const p = net.room.state.players.get(net.room.sessionId);
    teleport(p ? p.x : W.spawn.x, 0, p ? p.z : W.spawn.z, Math.PI);
    cam.yaw = 0; cam.pitch = 0.2;
    loadingText('Almost there…');
    $('#loadBar').style.width = '100%';
    await primeFrames();
    if (connLost) { BX.loadingEnd(); return; }
    // everyone's avatar made behind the loading screen too
    { const t0 = performance.now(); while (avatarsPending() && performance.now() - t0 < 2000) await sleep(30); }
    fpsAcc = 0; fpsFrames = 0;
    // until a song's first loop is rendered it plays note by note (~100 audio nodes a second): fine on a PC, not on
    // a phone or a weak laptop (Low), which waits for the loop in silence
    allowLiveMusic(getQuality() !== 'low' && !SLOW_NET);
    startMusic();
    setMusicMode('plaza');
    $('#start').hidden = true;
    $('#start').style.opacity = '';
    $('#hud').hidden = false;
    measureHud();
    updateHud();
    showTips();
    if (!S.clashes) {
        setTimeout(() => toast(isTouch ? '⚡ Tap BLAST! Every blast is Power. Then follow the arrows to your first boss' : '⚡ Click to blast! Every blast is Power. Then follow the arrows to your first boss', '#ffffff'), 1600);
    } else toast('👋 Welcome back, ' + (S.name || 'Fighter') + '!', '#ffffff');
    setTimeout(() => { if (audioSuspended()) toast('🔊 Tap anywhere for sound!', '#7de8ff'); }, 3500);
    // the daily reward: straight away for someone back, after the first win for someone new
    if (S.clashes) setTimeout(offerDaily, 1500);
    canvas.focus();
    loadSecs = Math.round(performance.now() / 100) / 10;
    metaT = 8;
    BX.loadingEnd();
    BX.gameplayStart();
    adNow();
}
async function primeFrames() {
    $('#start').style.opacity = '0.985';
    $('#hud').hidden = false;
    try { await Promise.race([renderer.compileAsync(scene, camera), sleep(1500)]); } catch (e) { /* compiles on first use */ }
    for (let i = 0; i < 4; i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 120); });
    const gl = renderer.getContext();
    if (!gl.fenceSync) return;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const t0 = performance.now();
    while (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - t0 < 1500) await sleep(15);
    gl.deleteSync(sync);
}
let tipsT0 = 0, tipsT1 = 0;
function showTips() {
    if (isTouch && !padMode) return;
    const el = $('#tips');
    const k = (key, what) => `<span><kbd>${key}</kbd>${what}</span>`;
    el.innerHTML = padMode
        ? k('RT', 'BLAST') + k('L stick', 'Move') + k('A', 'Jump') + k('R stick', 'Camera') + k('Y', 'Fight / to the boss') + k('LB', 'Ascend') + k('RB', 'Auto Clicker') + k('D-pad', 'Menus') + k('Start', 'Settings')
        : k('Click', 'BLAST') + k('WASD', 'Move') + k('Space', 'Jump') + k('Drag', 'Camera') + k('E', 'Fight / Use') + k('L', 'Auto Clicker') + k('B', 'To the boss') + k('R', 'Home');
    el.hidden = false; el.style.opacity = 1;
    clearTimeout(tipsT0); clearTimeout(tipsT1);
    tipsT0 = setTimeout(() => { el.style.opacity = 0; }, 12000);
    tipsT1 = setTimeout(() => { el.hidden = true; }, 12900);
}
function unlockAudioOnGesture() {
    // (kept on: a phone call or another app can stop the sound again, and only a touch brings it back)
    const unlock = () => { if (audioSuspended()) resumeAudio(); };
    for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchstart', 'touchend', 'click']) addEventListener(ev, unlock, true);
}
function wirePortalSettings() {
    const embedded = (fn) => (v) => { if (BX.isEmbedded()) fn(v); };
    const pct = (v) => { const n = parseFloat(String(v)); if (!isFinite(n)) return undefined; return clamp(n > 1 ? n / 100 : n, 0, 1); };
    BX.listenSetting('master_volume', embedded((v) => { const p = pct(v); if (p !== undefined) setVolume('master', p); }));
    BX.listenSetting('music_volume', embedded((v) => { const p = pct(v); if (p !== undefined) setVolume('music', p); }));
    BX.listenSetting('graphics_quality', embedded((v) => setQuality(v === 'Low' ? 'low' : v === 'Medium' ? 'medium' : 'high', true)));
    BX.listenSetting('camera_sensitivity', embedded((v) => { camSens = clamp(parseFloat(v) || 1, 0.1, 5); }));
    BX.listenSetting('show_fps', (v) => { showFps = v === 'true'; $('#fps').hidden = !showFps; });
}
function wirePortalEvents() {
    BX.onPortalEvent((event, data) => {
        // Boxity's "Reset Character": straight back to the spawn
        if (event === 'respawn_request') { if (running && !CL) goTo('spawn'); }
        else if (event === 'open_daily') openPanel('daily');
        else if (event === 'chat_message_sent' && data && !BX.hasChat()) net.send('chat', { text: String(data) });
        else if (event === 'play_emote' && data) { if (me) playEmoteOn(me.blox, String(data)); net.send('emote', { id: String(data) }); }
    });
    BX.onAvatarChanged(() => syncMyAvatar());
    BX.onProportionsChanged(() => syncMyAvatar());
    if (BX.hasChat()) BX.onChat(onBoxityChat);
    // an ad break (Boxity may start one at any time): everything stops and goes quiet, then carries on
    BX.onAdBreak(() => { paused = true; audioAway(true); for (const k in keys) keys[k] = false; P.holdPunch = false; touchJump = false; }, () => { paused = false; lastFrame = 0; audioAway(offscreen || connLost); });
}
// The HUD's words and emoji painted for a few frames behind the loading screen, in the fonts and sizes
// the game uses: the first time a glyph (an emoji above all, on Windows) is drawn costs a long pause.
async function warmHudText() {
    // (a phone's emoji are ready-made pictures, quick to draw: only the canvas lettering below)
    if (!isTouch) {
    const lines = [['🛒📋🔄✨📅🌈🌍⚙️🎁💎🥊👊🥤🔩', 2.3], ['🔊🔇🏆🔥🎯✅⭐🎡🏁👑😖⬆️🏳️🧱🥚🐾🔓📺', 1.8], ['🥉🥈🥇💠🔒⏱💬👋🛍️🏃🎉⏳📶✋🍀', 1.4], ['👟💦💥🏠🎟️🚫✓✕−+⚡🏋️❄️🌋🌃', 2.6]];
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;width:3000px;opacity:0.01;pointer-events:none;z-index:1';
    d.innerHTML = lines.map(([em, s]) => `<div style="font-size:${s}rem;white-space:nowrap">${em}</div>`).join('')
        + [['var(--chunky)', 3, 400, 'o'], ['var(--chunky)', 2, 400, 'o'], ['var(--font)', 2.3, 700, 'o'], ['var(--font)', 1.1, 700, 'o1']]
            .map(([f, s, w, c]) => `<div class="${c}" style="font-family:${f};font-size:${s}rem;font-weight:${w};white-space:nowrap">Level Up! Power (→) WINS BELTS FOR FREE! X2 0123456789 Stage Boss ASCEND PUNCH TAP GET READY YOU WIN K M B / MAX</div>`).join('');
    document.body.appendChild(d);
    for (let i = 0; i < 3; i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 150); });
    d.remove();
    }
    // and once in a canvas (name tags, chat bubbles and signs are drawn there)
    const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 140;
    const cx = cv.getContext('2d');
    for (const px of [36, 44, 52, 70, 76]) { cx.font = '700 ' + px + 'px Fredoka, "Arial Rounded MT Bold", sans-serif'; cx.fillText('💬⚡👑🔒🏆✓ Lv. 0123456789 Power Wins STAGE', 4, 100); }
}
// the sounds made in a worker, in parallel with the rest of the loading (false if a worker can't: then they're made here)
function asmrInWorker(only) {
    return new Promise((res) => {
        let w = null, over = false;
        const done = (ok) => { if (over) return; over = true; try { if (w) w.terminate(); } catch (e) { /* gone */ } res(ok); };
        try {
            w = new Worker(new URL('./asmrWorker.js', import.meta.url), { type: 'module' });
            w.onmessage = (e) => { takeBank(e.data || {}); done(true); };
            w.onerror = () => done(false);
            w.postMessage({ only });
            setTimeout(() => done(false), 12000);
        } catch (e) { done(false); }
    });
}
async function prepareWorld() {
    const firstSounds = ['punch', 'thud', 'mega', 'chip', 'floor', 'boing', 'tick'];
    const soundsMade = asmrInWorker(firstSounds);
    const step = (t, k) => { loadingText(t); BX.loadingStep(t); if (k) $('#loadBar').style.width = Math.round(k * 100) + '%'; console.info('[load] ' + Math.round(performance.now()) + ' ms: ' + t); };
    step('Loading fonts…', 0.08);
    try { await Promise.race([Promise.all([document.fonts.load('700 40px Fredoka'), document.fonts.load('400 40px "Luckiest Guy"')]), sleep(1500)]); } catch (e) { /* fallback font */ }
    await warmHudText();
    step('Building the Stages…', 0.18);
    buildView(0);
    SH.initShadows();
    await pause();
    step('Waking the bosses…', 0.36);
    // the sounds the first seconds need now (a punch, a wall of the world you're in); the rest once you're playing
    // (made by the worker meanwhile; here, a bit at a time, only if it couldn't)
    if (!(await soundsMade)) await buildAsmr(pause, firstSounds);
    prerenderMusic();
    // every HUD screen and panel painted once, invisibly (the browser compiles how to draw them now)
    step('Charging the beams…', 0.55);
    {
        const hud = $('#hud');
        hud.hidden = false; hud.classList.add('warmui');
        measureHud();
        const endPanels = warmPanels();
        for (let i = 0; i < 2; i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 120); });
        endPanels();
        hud.classList.remove('warmui'); hud.hidden = true;
    }
    // the warm-up: every shader the game uses (the walls', the gloves', the Pets', a race's, every effect) compiled and drawn
    // once now, not in play
    step('Powering up…', 0.75);
    const extras = [fxWarmGroup()];
    for (const g of extras) { g.position.set(0, -60, 0); scene.add(g); }
    beginGloves(); beginPals(); glovesWarm(); weightsWarm(); kiWarm(); neonWarm(); shatterWarm(); chipsWarm(); palsWarm();
    shopTub(0, -60, 0, 0, 1, 1);
    // the beams' shaders: drawn once now (hidden behind the loading screen)
    if (!clashView) clashView = new ClashView(() => clashTap());
    clashView.group.visible = true;
    clashView.draw(FX.tmpV.set(0, -60, 0), new V3(0, -60, -10), 0, true, 0, camera.position);
    try {
        const base = await Promise.race([loadBase(), sleep(1500)]);
        const a = base ? await Promise.race([createAvatar(null), sleep(800)]) : null;
        if (a) { a.root.position.set(0, -60, 10); a.update(1 / 60, { t: 0 }); scene.add(a.root); extras.push(a.root); }
    } catch (e) { /* the avatar's shaders compile when it first shows */ }
    fxShowAll(true);
    camera.position.set(0, 60, 130); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    gpuName();
    try { await Promise.race([renderer.compileAsync(scene, camera), sleep(1500)]); } catch (e) { /* later */ }
    const culled = [];
    scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    render();
    for (const o of culled) o.frustumCulled = true;
    await pause();
    fxShowAll(false);
    for (const g of extras) scene.remove(g);
    clashView.group.visible = false;
    beginGloves(); endGloves(); beginPals(); endPals();
    setMood(WORLDS[view.w].mood, true);
    console.info('[prewarm] ready,', renderer.info.programs.length, 'shaders, at', Math.round(performance.now()), 'ms');
}
async function boot() {
    installIcons();
    BX.initBloxity();
    joinTask = joinServer();
    joinTask.catch(() => {});
    loadBase().catch(() => {});
    worldReady = prepareWorld();
    wirePortalSettings();
    wirePortalEvents();
    BX.onIdentity((id) => {
        if (net.room && id.loggedIn && id.token && !net.bloxity) net.send('auth', { token: id.token });
        if (net.room) { setupLocalAvatar(); syncMyAvatar(); }
    });
    addEventListener('pagehide', () => { try { if (net.room) net.room.leave(true); } catch (e) { /* closing anyway */ } });
    $('#retryBtn').addEventListener('click', () => location.reload());
    unlockAudioOnGesture();
    requestAnimationFrame(frame);
    play();
}
boot();

// =====================================================================================
// QA: the autopilot and hooks for the test scripts
// =====================================================================================
if (import.meta.env.DEV || import.meta.env.VITE_QA) {
    window.__qa = {
        knobs: () => K,
        P, S, cam, net, scene, camera, me: () => me, renderer: () => renderer, audio: () => audioDebug(), actions, view: () => view, clash: () => CL, walls,
        state: () => ({ world: S.world, x: +P.b.x.toFixed(2), y: +P.b.y.toFixed(2), z: +P.b.z.toFixed(2), onGround: P.b.onGround, wins: S.wins, gems: S.gems, lv: S.lv, xp: S.xp, power: S.powerShown, rebirths: S.rebirths, glove: S.glove, punches: S.punches, broken: S.broken, megas: S.megas, clashes: S.clashes, bests: S.bests, wallNext: walls.next, bag: P.bag, snaps: P.snaps, programs: renderer.info.programs.length, prompt: activePrompt && activePrompt.label(), q: getQuality(), others: remotes.size, qi: S.qi, clash: CL ? { k: CL.k, phase: CL.phase, bar: +CL.bar.toFixed(3), won: CL.won } : null, asc: S.asc, essence: S.essence, hatched: S.hatched, team: S.team }),
        auto: (on) => { P.auto = on === false ? null : true; },
        key: (code, down) => { keys[code] = !!down; if (down && code === 'Space') P.jumpPress = clockT; },
        jump: () => { P.jumpPress = clockT; },
        punch,
        teleport: (x, y, z, yaw) => { net.send('qa', { tp: [x, y, z] }); teleport(x, y, z, yaw); },
        look: (yaw, pitch, dist) => { cam.yaw = yaw; cam.pitch = pitch; if (dist !== undefined) cam.dist = dist; },
        quality: (q) => setQuality(q),
        give: (o) => net.send('qa', o),
        send: (type, m) => net.send(type, m || {}),
        panel: (k, tab) => openPanel(k, tab),
        close: () => { let n = 0; while (closeTop() && n < 9) n++; return n; },
        world: (w) => switchWorld(w, W.spawn.x, W.spawn.z),
        fight: (k) => askFight(k),
        tap: () => clashTap(),
        perf: (reset) => { const r = { frames: perf.n, avgMs: +(perf.sum / Math.max(1, perf.n)).toFixed(2), maxMs: +perf.max.toFixed(1), fps: lastFps, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, paced: skipOdd }; if (reset) { perf.n = 0; perf.sum = 0; perf.max = 0; } return r; },
        diag: () => { renderer.info.reset(); renderer.info.autoReset = false; render(); const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ratio: renderer.getPixelRatio(), programs: renderer.info.programs.length }; renderer.info.autoReset = true; return r; },
        errors: () => [...errSeen],
        noWatch: (on) => { watchOff = on === undefined ? true : !!on; },
        hud: (on) => { $('#hud').style.display = on ? '' : 'none'; $('#touch').style.display = on ? '' : 'none'; },
        mood: (m) => setMood(m, true),
        res: (k) => setResScale(k),
        gpu: () => gpuName(),
        spikes: () => spikes.splice(0),
        slow: () => slowParts.splice(0),
        sections: () => { const n = secAvg.n || 1, o = {}; for (const k in secAvg) if (k !== 'n') o[k] = +(secAvg[k] / n).toFixed(2); secAvg = {}; return o; },
        avatars: () => avatarsPending(),
        remotes: () => remotes,
        delays: () => [...remotes.values()].map((r) => Math.round(r.track.delay)),
        ui: { toast, bigText, popup, levelUp, winPop, comboShow, hatchShow },
        room: () => room0,
        guideGoal,
        padNav,
        guideTarget,
        bagSlots: (i) => Array.from({ length: BAG_SLOTS_N }, (_, n) => { const o = {}; bagSpot(i, o, n); return { x: +o.x.toFixed(2), z: +o.z.toFixed(2) }; }),
    };
}
void panelIs; void refreshPanels; void toggleMusic; void popup;  void flyWins; void lvCap;
