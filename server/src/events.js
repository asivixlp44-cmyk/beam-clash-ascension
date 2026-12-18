// Boxity events (docs.bloxity.io/#game-events). On start the server declares the game's knobs (shared/knobs.js), then asks
// for the live values every pollSeconds and tells its rooms when they change. Boxity plans and runs every event and draws
// everything players see about it; the game only applies the values. Off the Boxity hosting (any of the four settings
// missing: local play, tests) nothing is sent and every knob keeps its default.
import { KNOBS, KNOB_DEFAULTS, cleanKnobs } from '../../shared/knobs.js';

const API = (process.env.BLOXITY_API_URL || '').replace(/\/$/, '');
const GAME_ID = process.env.BLOXITY_GAME_ID || '';
const SLUG = process.env.BLOXITY_GAME_SLUG || '';
const TOKEN = process.env.BLOXITY_REPORT_TOKEN || '';
const ON = !!(API && GAME_ID && TOKEN);
const BASE = ON ? `${API}/v1/game-events/hosted/${encodeURIComponent(GAME_ID)}` : '';

let values = { ...KNOB_DEFAULTS };
let events = [];
let version = '';
const listeners = new Set();
// what happened with Boxity, for the private /api/events page
const status = { on: ON, env: { api: API, gameId: GAME_ID, slug: SLUG, token: !!TOKEN }, declared: null, declareAt: 0, declareHttp: 0, active: [], rejected: [], pollAt: 0, pollHttp: 0, pollError: '' };
export const eventsStatus = () => ({ ...status, version, values: knobValues(), events: liveEvents() });

export const knob = (key) => values[key];
export const knobValues = () => ({ ...values });
export const liveEvents = () => events.map((e) => ({ ...e }));
export function onKnobsChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }

function setLive(vals, evs) {
    const next = cleanKnobs(vals);
    const list = Array.isArray(evs) ? evs.filter((e) => e && typeof e.id === 'string').slice(0, 10).map((e) => ({
        id: String(e.id).slice(0, 80), name: String(e.name || '').slice(0, 80), emoji: String(e.emoji || '').slice(0, 16), endsAt: String(e.endsAt || '').slice(0, 40),
    })) : [];
    if (JSON.stringify(next) === JSON.stringify(values) && JSON.stringify(list) === JSON.stringify(events)) return;
    values = next; events = list;
    const on = KNOBS.filter((k) => values[k.key] !== k.default).map((k) => k.key + '=' + values[k.key]);
    console.log('[events] ' + (events.length ? events.map((e) => e.name).join(', ') : 'no event') + (on.length ? ' -> ' + on.join(' ') : ''));
    for (const cb of listeners) { try { cb(knobValues(), liveEvents()); } catch (e) { console.warn('[events] listener threw', e); } }
}

// Every reward earned in play: base x the reward's knob (never less than base). The Game Store's purchases never come
// through here. field: 'wins' | 'power' | 'essence'.
export function scaled(field, base) {
    const m = Number(values[field + 'Multiplier']) || 1;
    if (!(base > 0) || m === 1) return base;
    const v = base * m;
    return Number.isInteger(base) ? Math.max(base, Math.round(v)) : Math.max(base, v);
}
// the spec's helper: adds the scaled reward to target[field] and returns what it added
export function reward(target, field, base) {
    const n = scaled(field, base);
    target[field] = (target[field] || 0) + n;
    return n;
}

// tests only (QA servers off the hosting): set the values by hand
export function qaKnobs(vals, evs) { if (!ON) setLive(vals || {}, evs || []); }

async function call(method, path, body) {
    const url = BASE + path + (method === 'GET' && SLUG ? (path.includes('?') ? '&' : '?') + 'gameSlug=' + encodeURIComponent(SLUG) : '');
    const r = await fetch(url, {
        method, headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
    });
    let data = null;
    try { data = await r.json(); } catch { /* not JSON */ }
    return { status: r.status, data };
}

const sleep = (ms) => new Promise((res) => { const t = setTimeout(res, ms); if (t.unref) t.unref(); });

async function declare() {
    const body = { knobs: KNOBS };
    if (SLUG) body.gameSlug = SLUG;
    for (;;) {
        try {
            const { status: http, data } = await call('POST', '/declare', body);
            const status_ = http;
            status.declareAt = Date.now(); status.declareHttp = http; status.declareBody = http >= 300 ? data : null;
            if (status_ === 401 || status_ === 403) { status.declared = false; console.warn('[events] declare refused (HTTP ' + status_ + '): events stay off'); return false; }
            if (status_ >= 200 && status_ < 300) {
                const rej = (data && data.rejected) || [];
                status.declared = true; status.active = (data && data.active) || []; status.rejected = rej;
                console.log('[events] knobs declared: ' + ((data && data.active) || []).length + ' active, ' + rej.length + ' rejected');
                for (const r of rej) console.warn('[events] knob rejected: ' + r.key + ' - ' + r.reason);
                return true;
            }
            console.warn('[events] declare failed (HTTP ' + status_ + '), again in 30 s');
        } catch (e) { status.pollError = 'declare: ' + e.message; console.warn('[events] declare failed (' + e.message + '), again in 30 s'); }
        await sleep(30000);
    }
}

async function poll() {
    for (;;) {
        let wait = 60;
        try {
            const { status: http, data } = await call('GET', '/active');
            status.pollAt = Date.now(); status.pollHttp = http; status.pollError = '';
            if (http === 401 || http === 403) { console.warn('[events] live values refused (HTTP ' + http + ')'); return; }
            if (http >= 200 && http < 300 && data) {
                wait = Math.max(15, Number(data.pollSeconds) || 60);
                if (data.version !== version) { version = data.version; setLive(data.knobs || {}, data.events || []); }
            }
        } catch (e) { status.pollError = e.message; console.warn('[events] live values failed (' + e.message + ')'); }
        await sleep(wait * 1000);
    }
}

let started = false;
// once, when the server is listening
export function startEvents() {
    if (started || !ON) return;
    started = true;
    (async () => { if (await declare()) await poll(); })();
}
