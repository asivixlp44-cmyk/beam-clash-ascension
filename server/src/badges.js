// Boxity Game Ribbons (in code: badges, /v1/game-badges). The server declares the list when it starts, asks Boxity which a player
// already has when they join, and awards a ribbon the moment the player's server-owned save reaches it. Boxity draws every popup and
// the Game Ribbons section; the game draws nothing. A ribbon is never given from anything the browser sends.
// No BLOXITY_REPORT_TOKEN or BLOXITY_GAME_ID (local dev): nothing is sent. A failed call never disturbs the game.
import { WORLDS, WALLS_N, PALS } from '../../shared/config.js';

const API_URL = (process.env.BLOXITY_API_URL || 'https://api.bloxity.io').replace(/\/$/, '');
const TOKEN = process.env.BLOXITY_REPORT_TOKEN || '', GAME_ID = process.env.BLOXITY_GAME_ID || '', GAME_SLUG = process.env.BLOXITY_GAME_SLUG || '';
const BASE = `${API_URL}/v1/game-badges/hosted/${GAME_ID}`;
const ON = !!(TOKEN && GAME_ID);

// Keys are permanent: never rename or reuse one. A ribbon left out of the list can no longer be earned (players keep it).
// rule(p): has this save reached it? (p is the server's own profile)
const LAST_WORLD = WORLDS.length - 1;
export const BADGES = [
    { key: 'first-spark', name: 'First Spark', description: 'Join Beam Clash Ascension.', rarity: 'common', rule: () => true },
    { key: 'first-clash', name: 'First Clash', description: 'Win your first beam clash.', rarity: 'common', rule: (p) => (p.broken || 0) >= 1 },
    { key: 'stage-five', name: 'Stage Five', description: 'Beat the boss of Stage 5 in ' + WORLDS[0].name + '.', rarity: 'uncommon', rule: (p) => ((p.bests && p.bests[0]) || 0) >= 5 },
    { key: 'reborn', name: 'Reborn', description: 'Rebirth for the first time.', rarity: 'uncommon', rule: (p) => (p.rbTotal || 0) >= 1 },
    { key: 'ascended', name: 'Ascended', description: 'Ascend for the first time.', rarity: 'rare', rule: (p) => (p.asc || 0) >= 1 },
    { key: 'million-power', name: 'Million Power', description: 'Reach 1,000,000 Power.', rarity: 'rare', rule: (p) => (p.totalPower || 0) >= 1e6 },
    { key: 'clash-master', name: 'Clash Master', description: 'Win 1,000 beam clashes.', rarity: 'epic', rule: (p) => (p.broken || 0) >= 1000 },
    { key: 'lucky-hatch', name: 'Lucky Hatch', description: 'Hatch a Legendary Pet.', rarity: 'epic', rule: (p) => !!p.index && PALS.some((a) => a.rarity === 'legendary' && p.index[a.id]) },
    { key: 'star-conqueror', name: 'Star Conqueror', description: 'Beat ' + WORLDS[LAST_WORLD].walls[WALLS_N - 1].name + ', the last boss of ' + WORLDS[LAST_WORLD].name + '.', rarity: 'legendary', rule: (p) => ((p.bests && p.bests[LAST_WORLD]) || 0) >= WALLS_N },
    { key: 'true-ascendant', name: 'True Ascendant', description: 'Ascend 10 times.', rarity: 'legendary', rule: (p) => (p.asc || 0) >= 10 },
];

const st = { on: ON, declared: false, stopped: false, declareStatus: 0, declareError: null, declaredAt: 0, rejected: null, awarded: 0, awardErrors: 0, lastAward: null };
const owned = new Map();            // legion_<id> -> Set of keys (only while they're here)
let pending = [];                   // awards waiting to be sent: { userId, key }
let flushT = null;

async function post(path, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    try {
        const r = await fetch(`${BASE}/${path}`, {
            method: 'POST', signal: ctl.signal,
            headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(GAME_SLUG ? { gameSlug: GAME_SLUG, ...body } : body),
        });
        return { ok: r.ok, status: r.status, body: await r.json().catch(() => null) };
    } finally { clearTimeout(t); }
}
// the dev channel is refused on production (403), as is a bad token (401): say so once and stop
function refused(status, what) {
    if (status !== 401 && status !== 403) return false;
    if (!st.stopped) console.log(`[Bloxity badges] ${what} refused (${status}): badges are off for this server`);
    st.stopped = true;
    return true;
}

export function startBadges() {
    if (!ON) return;
    const list = BADGES.map(({ key, name, description, rarity }) => ({ key, name, description, icon: `/badges/${key}.png`, rarity }));
    const tryDeclare = async () => {
        if (st.stopped) return;
        try {
            const r = await post('declare', { badges: list });
            st.declareStatus = r.status;
            if (r.ok) {
                st.declared = true; st.declaredAt = Date.now(); st.declareError = null;
                st.rejected = (r.body && r.body.rejected) || null;
                if (st.rejected && Object.keys(st.rejected).length) console.log('[Bloxity badges] rejected:', JSON.stringify(st.rejected));
                else console.log('[Bloxity badges] declared', list.length);
                scheduleFlush();
                return;
            }
            st.declareError = r.body;
            if (refused(r.status, 'declare')) return;
            console.log('[Bloxity badges] declare', r.status, JSON.stringify(r.body));
        } catch (e) { st.declareStatus = -1; st.declareError = e.message; }
        setTimeout(tryDeclare, 30000).unref();
    };
    tryDeclare();
}

// on join: what they have already, then anything their save has reached (old players get theirs). Also counts them for rarity
export async function badgesJoin(uid, profile) {
    if (!ON || st.stopped || !uid || !uid.startsWith('legion_')) return;
    const userId = uid.split('#m')[0];
    try {
        const r = await post('owned', { userIds: [userId] });
        if (!r.ok) { refused(r.status, 'owned'); return; }
        const have = (r.body && r.body.owned && (r.body.owned[userId] || r.body.owned[userId.slice(7)])) || [];
        owned.set(userId, new Set(Array.isArray(have) ? have.map(String) : []));
        badgesCheck(uid, profile);
    } catch (e) { /* the next join tries again */ }
}
export function badgesLeave(uid) { if (uid) owned.delete(uid.split('#m')[0]); }

// after anything that might have earned one (cheap: a handful of comparisons)
export function badgesCheck(uid, profile) {
    if (!ON || st.stopped || !uid || !profile) return;
    const userId = uid.split('#m')[0], set = owned.get(userId);
    if (!set) return;               // not known yet ("owned" hasn't answered): checked again once it does
    for (const b of BADGES) {
        if (set.has(b.key)) continue;
        let got = false;
        try { got = b.rule(profile); } catch (e) { got = false; }
        if (!got) continue;
        set.add(b.key);             // first, so it's sent once
        pending.push({ userId, key: b.key });
    }
    if (pending.length) scheduleFlush();
}
function scheduleFlush() { if (!flushT && pending.length) flushT = setTimeout(flush, 600); }
async function flush() {
    flushT = null;
    if (!st.declared || st.stopped || !pending.length) return;
    const batch = pending.splice(0, 200);
    try {
        const r = await post('award', { awards: batch });
        if (r.ok) {
            st.awarded += (r.body && Array.isArray(r.body.awarded) ? r.body.awarded.length : 0);
            st.lastAward = Date.now();
            if (r.body && r.body.rejected && Object.keys(r.body.rejected).length) console.log('[Bloxity badges] award rejected:', JSON.stringify(r.body.rejected));
        } else {
            st.awardErrors++;
            if (refused(r.status, 'award')) return;
            undo(batch);
        }
    } catch (e) { st.awardErrors++; undo(batch); }
    scheduleFlush();
}
// a failed award comes off the player's set again, so the next check sends it again
function undo(batch) { for (const a of batch) { const s = owned.get(a.userId); if (s) s.delete(a.key); } }

export const badgesStatus = () => ({ ...st, env: { apiUrl: API_URL, gameId: !!GAME_ID, token: !!TOKEN, gameSlug: GAME_SLUG || null }, online: owned.size, pending: pending.length, badges: BADGES.map((b) => b.key) });
