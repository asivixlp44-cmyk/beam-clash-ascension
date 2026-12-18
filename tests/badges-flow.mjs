// Game Ribbons end to end against a stand-in Boxity API: the server declares the list on start, asks what a player owns when they
// join, awards what their save already reached (and nothing it hasn't), retries a failed award, and never asks about guests.
// Run: node tests/badges-flow.mjs
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 2997, API = 2996;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, what) => { if (c) { pass++; console.log('  ok  ' + what); } else { fail++; console.log('FAIL  ' + what); } };

// ----- the stand-in Boxity API -----
const seen = { declare: [], owned: [], award: [], auth: [] };
let failNextAward = true;
const api = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
        const j = body ? JSON.parse(body) : {}, send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
        const u = req.url;
        if (u.startsWith('/v1/game-badges/hosted/beam-clash-ascension/')) seen.auth.push(req.headers.authorization);
        if (u === '/v1/auth/game-token/verify') return req.headers.authorization === 'Bearer good' ? send(200, { valid: true, user: { _id: 'u1', username: 'tester' } }) : send(401, { valid: false });
        if (u === '/v1/game-badges/hosted/beam-clash-ascension/declare') { seen.declare.push(j); return send(200, { ok: true, rejected: {} }); }
        if (u === '/v1/game-badges/hosted/beam-clash-ascension/owned') { seen.owned.push(j); return send(200, { owned: { legion_u1: ['first-spark'] } }); }
        if (u === '/v1/game-badges/hosted/beam-clash-ascension/award') {
            seen.award.push(j);
            if (failNextAward) { failNextAward = false; return send(500, { error: 'boom' }); }
            return send(200, { awarded: j.awards, already: [], rejected: {} });
        }
        send(200, {});
    });
}).listen(API);

// a save that has reached some ribbons and not others
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-badges-'));
fs.writeFileSync(path.join(dataDir, 'profiles.json'), JSON.stringify({ legion_u1: { uid: 'legion_u1', name: 'tester', broken: 1200, rebirths: 2, rbTotal: 2, totalPower: 2e6, index: {}, bests: { 0: 4 } } }));

const srv = spawn(process.execPath, ['src/index.js'], {
    cwd: path.join(ROOT, 'server'),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, BLOXITY_API_URL: 'http://localhost:' + API, BLOXITY_GAME_ID: 'beam-clash-ascension', BLOXITY_GAME_SLUG: 'beam-clash-ascension', BLOXITY_REPORT_TOKEN: 'rt', MONGODB_URI: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
srv.stdout.on('data', (d) => { log += d; if (process.env.VERBOSE) process.stdout.write(d); });
srv.stderr.on('data', (d) => { if (!/SAVE_SECRET/.test(String(d))) process.stderr.write(d); });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://localhost:${PORT}/health`)).ok) break; } catch (e) { /* not yet */ } await sleep(150); }

try {
    await sleep(600);
    const d = seen.declare[0];
    ok(d && Array.isArray(d.badges) && d.badges.length === 10, 'declared the 10 ribbons on start');
    ok(d && d.gameSlug === 'beam-clash-ascension', 'with the game slug');
    ok(d && d.badges.every((b) => /^[a-z0-9_-]{1,50}$/.test(b.key) && b.icon === '/badges/' + b.key + '.png' && ['common', 'uncommon', 'rare', 'epic', 'legendary'].includes(b.rarity) && b.name && b.description), 'every key, icon, rarity, name and description is well formed');
    ok(d && d.badges.every((b) => fs.existsSync(path.join(ROOT, 'client', 'public', 'badges', b.key + '.png'))), 'every icon has a picture');
    ok(seen.auth.every((a) => a === 'Bearer rt'), 'with the report token');

    // a guest: never asked about
    const g = await new Client(`http://localhost:${PORT}`).joinOrCreate('gym', { uid: 'guest_x', name: 'guest' });
    await sleep(800);
    ok(seen.owned.length === 0, 'a guest is never sent to Boxity');

    // a Boxity player whose save has reached some
    const r = await new Client(`http://localhost:${PORT}`).joinOrCreate('gym', { token: 'good', name: 'tester' });
    await sleep(800);
    ok(seen.owned.length === 1 && JSON.stringify(seen.owned[0].userIds) === '["legion_u1"]', 'on join: asked what legion_u1 owns');
    const first = seen.award[0];
    const keys = (a) => (a ? a.awards.map((x) => x.key).sort() : []);
    const want = ['clash-master', 'first-clash', 'million-power', 'reborn'];
    ok(JSON.stringify(keys(first)) === JSON.stringify(want), 'awarded what the save reached: ' + keys(first).join(', '));
    ok(first && first.awards.every((a) => a.userId === 'legion_u1'), 'to the verified account');
    ok(!keys(first).includes('first-spark'), 'not what they already own');
    // the first award failed (500): the next check sends them again
    for (let i = 0; i < 40 && seen.award.length < 2; i++) await sleep(150);
    ok(seen.award.length === 2 && JSON.stringify(keys(seen.award[1])) === JSON.stringify(want), 'a failed award is sent again');
    await sleep(2600);
    ok(seen.award.length === 2, 'and only once it went through');
    const st = await (await fetch(`http://localhost:${PORT}/api/badges`)).json().catch(() => null);
    ok(st === null || st.error === 'bad key', '/api/badges needs the key on Legion');
    await r.leave(); await g.leave();
} catch (e) {
    fail++; console.log('FAIL  ' + e.stack);
} finally {
    srv.kill(); api.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    if (fail && !process.env.VERBOSE) console.log(log.slice(-2000));
    process.exit(fail ? 1 : 0);
}
