// A simulated typical first session on the real formulas (shared/config.js): punches at a steady rate, trains on the best open Training Dummy,
// fights the next boss when its taps would win the beam clash, farms beaten bosses' first-win bonus, buys what it can, rebirths at the cap,
// ascends when it can.
// It isn't a person, but it tells when things come: node economy.mjs [minutes]
import {
    CFG, CLASH, WORLDS, WALLS_N, GLOVES, POSTS, EGGS, UPGRADES, upgradeCost, palsOf, PALS, teamMax, teamMult, punchGain, isMega, wallHp, padPay, lvCap, xpNeed, rebirthCost, postOpen, rebirthMult, worldOpen, TRAILS, fmt, clock,
    clashK, bossDrive, beamCore, ascendNeed, ascendEssence, essenceMult,
} from '../shared/config.js';

const MINS = Number(process.argv[2] || 60), RATE = Number(process.env.RATE || 6);
const p = { world: 0, lv: 1, xp: 0, power: 0, rebirths: 0, glove: 0, trail: 0, aura: 0, ups: {}, wins: 0, gems: 0, punches: 0, team: [], pals: {}, bests: {}, padsDone: {}, asc: 0, essence: 0, clashes: 0 };
let t = 0, rng = 1;
const R = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
const log = (s) => console.log(clock(t).padStart(6), s);
const seen = new Set();
const once = (k, s) => { if (!seen.has(k)) { seen.add(k); log(s); } };

function addPower(n) {
    const cap = lvCap(p.rebirths);
    p.power += n;
    if (p.lv >= cap) { p.xp = 0; return; }
    p.xp += n;
    while (p.lv < cap && p.xp >= xpNeed(p.lv, p.rebirths)) { p.xp -= xpNeed(p.lv, p.rebirths); p.lv++; if (!p.rebirths && p.lv % 5 === 0) once('lv' + p.lv, 'Level ' + p.lv); }
    if (p.lv >= cap) { p.xp = 0; if (p.rebirths < 3) once('cap' + p.rebirths, 'at the Level cap ' + cap + ', Power ' + fmt(p.power)); }
}
// one punch
function punch(pm) {
    const mega = isMega(p.punches, p), mk = mega ? CFG.megaK : 1;
    p.punches++;
    addPower(punchGain(p, false, p.world) * pm * mk);
    t += 1 / RATE;
}
const bestPost = () => { let b = 0; for (let i = 0; i < POSTS.length; i++) if (postOpen(p, i) && POSTS[i].mult >= POSTS[b].mult) b = i; return b; };
const best = () => p.bests[p.world] || 0;
function bestTeam() {
    const own = PALS.filter((a) => p.pals[a.id] > 0).sort((a, b) => b.mult - a.mult), team = [];
    for (const a of own) for (let c = 0; c < p.pals[a.id] && team.length < teamMax(p); c++) team.push(a.id);
    p.team = team;
}
function shop() {
    // the next glove first; then an Egg that pays; upgrades; a trail
    for (let go = true; go;) {
        go = false;
        const nx = GLOVES[p.glove + 1];
        // at the cap a person keeps something back for the next rebirth
        if (p.lv >= lvCap(p.rebirths) && p.wins < rebirthCost(p.rebirths) * 1.2) return;
        if (nx && p.wins >= nx.wins) { p.wins -= nx.wins; p.glove++; once('tg' + p.glove, 'bought ' + nx.name + ' (+' + fmt(nx.add) + ' a punch)'); go = true; continue; }
        for (let j = EGGS.length - 1; j >= 0; j--) {
            const J = EGGS[j];
            if (p.wins < J.wins || (nx && p.wins < J.wins * 2.5 && nx.wins < J.wins * 4)) continue;
            p.wins -= J.wins;
            const list = palsOf(j), total = list.reduce((a, x) => a + x.odds, 0);
            let r = R() * total, a = list[0];
            for (const x of list) { r -= x.odds; if (r < 0) { a = x; break; } }
            p.pals[a.id] = (p.pals[a.id] || 0) + 1;
            bestTeam();
            once('jb' + j, 'cracked the ' + J.name + ': ' + a.name + ', team x' + teamMult(p.team));
            go = true;
            break;
        }
        if (go) continue;
        for (const u of UPGRADES) {
            const n = p.ups[u.id] || 0;
            if (n < u.max && p.wins >= upgradeCost(u, n) * 2) { p.wins -= upgradeCost(u, n); p.ups[u.id] = n + 1; once('up' + u.id, 'upgrade: ' + u.name); go = true; break; }
        }
        if (go) continue;
        const tr = TRAILS[p.trail + 1];
        if (tr && p.wins >= tr.wins * 2.5) { p.wins -= tr.wins; p.trail++; once('tr' + p.trail, 'trail: ' + tr.name + ' x' + tr.mult); go = true; }
    }
}
// a beam clash, tapped at the steady rate: won or lost
function clash(k) {
    const kk = clashK(p.power, wallHp(p.world, k)) * beamCore(p);
    let taps = 0, s = 0;
    p.clashes++;
    t += CLASH.ready;
    while (s < CLASH.secs) {
        s += 1 / RATE; taps += CLASH.tap * kk; p.punches++;
        const bar = taps - bossDrive(s, 1);
        if (bar >= 1 || bar <= -1) break;
    }
    t += s + 1.5;
    return taps - bossDrive(s, 1) > 0;
}
// would the taps win it? (a person sees the odds on the boss's plate)
const canBeat = (k) => clashK(p.power, wallHp(p.world, k)) * beamCore(p) * CLASH.tap * RATE * 0.85 > CLASH.boss * (1 + CLASH.surge * 0.5);
// the bosses: the next one if it'd go down; else the best one whose first-win bonus is still there this rebirth
function fights() {
    let n = 0;
    for (let go = true; go && n < 30;) {
        go = false;
        let k = best() < WALLS_N && canBeat(best()) ? best() : -1;
        if (k < 0) for (let j = Math.min(best(), WALLS_N) - 1; j >= 0; j--) if (!p.padsDone[p.world + ':' + j] && canBeat(j)) { k = j; break; }
        if (k < 0) break;
        t += 30 / (CFG.walk * (1 + 0.06 * (p.ups.feet || 0)));
        n++;
        if (!clash(k)) { once('lost' + p.world + ':' + k, 'lost to ' + WORLDS[p.world].walls[k].name); break; }
        const key = p.world + ':' + k, first = !p.padsDone[key];
        p.padsDone[key] = 1;
        const w = padPay(p, p.world, k, first, false);
        p.wins += w;
        if (k + 1 > best()) { p.bests[p.world] = k + 1; once('w' + p.world + 'k' + k, WORLDS[p.world].name + ': ' + WORLDS[p.world].walls[k].name + ' (Stage ' + (k + 1) + ', ⚡' + fmt(wallHp(p.world, k)) + ') beaten, Power ' + fmt(p.power) + ', +' + fmt(w) + ' Wins'); }
        go = true;
    }
    return n;
}
function maybeRebirth() {
    const cap = lvCap(p.rebirths);
    if (p.lv < cap || p.wins < rebirthCost(p.rebirths)) return false;
    // when the bosses have stopped coming
    if (best() < WALLS_N && canBeat(best())) return false;
    p.wins -= rebirthCost(p.rebirths);
    p.rebirths++; p.lv = 1; p.xp = 0; p.power = 0; p.padsDone = {};
    once('rb' + p.rebirths, 'REBIRTH ' + p.rebirths + ': x' + rebirthMult(p.rebirths));
    return true;
}
const end = MINS * 60;
log('start');
while (t < end) {
    // train until the next boss is in reach, at most a while at a time
    const t0 = t, pm = POSTS[bestPost()].mult;
    while (t - t0 < 45 && !(best() < WALLS_N && canBeat(best())) && !(p.lv >= lvCap(p.rebirths) && t - t0 > 20)) punch(pm);
    fights();
    shop();
    if (worldOpen(p, p.world + 1) && WORLDS[p.world + 1]) { p.world++; once('world' + p.world, 'on to ' + WORLDS[p.world].name); }
    maybeRebirth();
    if (p.rebirths >= ascendNeed(p.asc)) {
        const g = ascendEssence(p.rebirths, p.asc);
        p.asc++; p.essence += g; p.rebirths = 0; p.lv = 1; p.xp = 0; p.power = 0; p.padsDone = {};
        once('asc' + p.asc, 'ASCENDED ' + p.asc + ': +' + g + ' Essence, x' + essenceMult(p.essence) + ' for good');
    }
    t += 1;
}
log(`end: Power ${fmt(p.power)}, Level ${p.lv}, rebirths ${p.rebirths}, ascended ${p.asc} (x${essenceMult(p.essence)}), ${WORLDS[p.world].name} stage ${best()}, ${fmt(p.wins)} Wins, ${p.punches} punches, ${p.clashes} clashes, belt ${GLOVES[p.glove].name}, team x${teamMult(p.team)}`);
