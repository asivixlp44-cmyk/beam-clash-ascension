// The HUD (Wins and the menu on the left, your quest at the top, the FREE gift, ASCEND, x2 and the AUTO CLICKER on the right, your Power
// and Level bar at the bottom) and every panel: the Belt Shop, Pets and Eggs, Upgrades with trails and auras, the wheel, rebirth (and Auto
// Rebirth), Ascension, worlds, the shop (Energy, boosts, codes), quests, the daily reward, gifts, leaderboards, settings. Prices are Wins
// or Energy only (Energy is the game's free premium currency). Bloxity's ads are never drawn here: the Shop
// only has a button for a rewarded one, when main.js says one is ready (actions.adsOk / actions.adX2).
import { $ } from './engine.js';
import { S, net, actions } from './state.js';
import { sfx, setMusicDuck, getVolumes, setVolume, playAsmr } from './audio.js';
import { setQuality, getQuality, setAutoQuality, qualityChosen } from './fx.js';
import { gloveSvg, palSvg, eggSvg } from './icons.js';
import {
    CFG, WORLDS, WALLS_N, GLOVES, RARITIES, SPIN, UPGRADES, upgradeCost, TRAILS, AURAS, POSTS, postOpen, EGGS, PALS, palById, palsOf, teamMax, teamMult, jbGems, rebirthMult, powerMultOf, lvCap, rebirthCost, levelK, punchGain, autoRateOf, megaEveryOf, xpNeed, worldOpen, wallHp, wallOf, padWins,
    TASKS, QUESTS, DAILY, dailyStatus, dayLeft, GIFTS, PACKS, rewardText, rewardPower, clock, fmtComma, fmt, beltMult, ascendNeed, ascendEssence, essenceMult,
} from '../../shared/config.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const rar = (r) => `<span class="rar" style="color:${RARITIES[r].color}">${RARITIES[r].name}</span>`;
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const WC = '<i class="wc"></i>';
// a drawn icon (icons.js) for a panel's title
const IC = (k) => '<i class="ic ic-' + k + ' pic"></i>';
const sessionSecs = () => (S.sessionSecs || 0) + (Date.now() - S.profileAt) / 1000;

// =====================================================================================
// Small things: toasts, big words, pop-ups, level ups, Wins
// =====================================================================================
// starts a CSS animation over without asking the page for its layout: the class comes back on the next frame
function replay(el) { el.classList.remove('go'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('go'))); }
// Calm play: no banners over the middle of the screen, no combo counter, no crowns flying, no tick on every blast.
const CALM = true;
// Toasts: a short list under the quest. The same words again just stay up longer; the oldest goes when there's no room.
const TOAST_MAX = () => 2;
export function toast(text, color, html) {
    const box = $('#toasts');
    for (const c of box.children) if (c.dataset.t === text) { c.getAnimations().forEach((a) => { a.currentTime = 400; }); clearTimeout(c.tm); c.tm = setTimeout(() => c.remove(), 2900); return; }
    const el = document.createElement('div');
    el.className = 'toast o1'; el.dataset.t = text; el.style.color = color || '#fff';
    if (html) el.innerHTML = text; else el.textContent = text;
    box.appendChild(el);
    while (box.children.length > TOAST_MAX()) box.firstChild.remove();
    el.tm = setTimeout(() => el.remove(), 3300);
}
// The big moments take turns in one lane over your head: a Level, a pile of Wins, a new pair of gloves never land on top of each other.
// Each shows until its time is up, a little shorter when others are waiting; Levels or Wins waiting already take in the new ones.
const lane = { q: [], on: null, t: 0 };
const LANE_KEEP = 5;
function laneNext() {
    clearTimeout(lane.t);
    if (lane.on) { lane.on.el.hidden = true; lane.on.el.classList.remove('go'); lane.on = null; }
    const it = lane.q.shift();
    if (!it) return;
    lane.on = it;
    it.show();
    it.el.hidden = false; replay(it.el);
    lane.t = setTimeout(laneNext, lane.q.length ? it.ms * 0.72 : it.ms);
}
function announce(kind, el, ms, show) {
    const w = lane.q.findIndex((x) => x.kind === kind);
    if (w >= 0 && (kind === 'level' || kind === 'wins')) { lane.q[w].show = show; return; }
    lane.q.push({ kind, el, ms, show });
    while (lane.q.length > LANE_KEEP) lane.q.shift();
    if (!lane.on) laneNext();
    // already up: it hurries along for what's waiting
    else if (lane.q.length === 1) { clearTimeout(lane.t); lane.t = setTimeout(laneNext, 900); }
}
// (calm: what used to be big words over your head is a toast, so nothing covers the middle of the screen)
export function bigText(text, color) { toast(text, color || '#ffe24a'); }
// sub may hold the drawn icons (html)
export function popup(icon, title, sub, color, html) {
    announce('popup', $('#popup'), 2400, () => {
        $('#popIc').textContent = icon; $('#popT').textContent = title; $('#popT').style.color = color || '#ffe24a';
        if (html) $('#popS').innerHTML = sub || ''; else $('#popS').textContent = sub || '';
    });
}
// "LEVEL 15!" and what a punch's worth now (several in a row show as one)
let lvFrom = 0;
export function levelUp(lv0, lv1, cap) {
    if (!lane.q.some((x) => x.kind === 'level')) lvFrom = lv0;
    const from = lvFrom;
    // (calm: no banner, the Level bar pops; the cap gets its toast from main.js)
    bump('#lvBar');
    if (CALM) return;
    announce('level', $('#lvlUp'), 1700, () => {
        $('#lu1').textContent = 'LEVEL ' + lv1 + '!';
        $('#lu2').textContent = cap ? 'MAX! Rebirth to go higher' : (lv1 - from > 1 ? '+' + (lv1 - from) + ' Levels · ' : '') + 'Blasts hit x' + levelK(lv1).toFixed(1);
    });
    bump('#lvBar');
}
let winsWaiting = 0;
export function winPop(n) {
    winsWaiting = lane.q.some((x) => x.kind === 'wins') ? winsWaiting + n : n;
    const sum = winsWaiting;
    announce('wins', $('#winPop'), 1500, () => { $('#winPopV').textContent = '+' + fmt(sum) + (sum === 1 ? ' WIN' : ' WINS'); });
}
// punches in a row: the count over your Level bar, hotter as it climbs (written only when it changes)
const comboEl = { n: -1, cls: '' };
export function comboShow(n) {
    if (CALM) return; // (calm: the combo counter is off)
    const el = $('#combo'), on = n >= 10;
    if (on !== (comboEl.n >= 10)) el.classList.toggle('on', on);
    comboEl.n = n;
    if (!on) return;
    el.textContent = n + ' BLAST COMBO!';
    const cls = n >= 80 ? 'fire' : n >= 30 ? 'hot' : '';
    if (cls !== comboEl.cls) { if (comboEl.cls) el.classList.remove(comboEl.cls); if (cls) el.classList.add(cls); comboEl.cls = cls; }
    if (n % 10 === 0 && el.animate) el.animate(POP, { duration: 320, easing: 'cubic-bezier(0.34, 1.6, 0.5, 1)' });
}
export function notEnough(m) {
    sfx('denied');
    const gems = m.cur === 'gems';
    askConfirm(gems ? '⚡' : '👑', 'Not enough ' + (gems ? 'Energy' : 'Wins'), `You need ${fmtComma(m.need)} more ${gems ? 'Energy' : 'Wins'} for ${esc(m.name)}.` + (gems ? '<br><small>Energy comes from quests, daily tasks, gifts, the wheel and the daily reward.</small>' : '<br><small>Beat bosses in beam clashes to earn Wins (the first win over each boss every rebirth pays x3).</small>'),
        gems ? 'Quests' : 'OK', () => { if (gems) openPanel('quests'); });
}
export function codeResult(m) { toast(m.ok ? '🎟️ ' + m.text : m.text, m.ok ? '#7dff6b' : '#ff7a8a'); if (m.ok) sfx('reward'); else sfx('denied'); }
export function questDone(m) { const el = $('#questLine'); if (el.animate) el.animate(POP, { duration: 500 }); toast('🎯 ' + esc(m.text) + ' &nbsp;<span style="color:#ffe24a">+ ' + m.reward + '</span>', '#7dff6b', true); }

// =====================================================================================
// The HUD (written only when a value changes; the bars move with transforms)
// =====================================================================================
const shown = { w: 0, g: 0 }, shownTxt = { w: '', g: '' };
function rollCounter(key, v, sel, f, up, down) {
    const target = v || 0;
    if (shown[key] === target) return;
    shown[key] += (target - shown[key]) * (target > shown[key] ? up : down);
    if (Math.abs(target - shown[key]) < 0.05) shown[key] = target;
    const txt = f(Math.round(shown[key]));
    if (txt !== shownTxt[key]) { shownTxt[key] = txt; $(sel).textContent = txt; }
}
export function animateCounters(dt) {
    // Energy count up quickly; Wins roll up over a second or so, as the crowns fly in
    const kf = Math.min(1, dt * 12), ks = Math.min(1, dt * 2.6);
    rollCounter('w', S.wins, '#winsVal', fmt, ks, kf);
    rollCounter('g', S.gems, '#gemVal', fmtComma, kf, kf);
    put('#rebVal', fmt(S.rebirths || 0));
    // the level bar and your Power (predicted between the server's updates)
    const cap = S.lv >= lvCap(S.rebirths), need = S.need || xpNeed(S.lv, S.rebirths), f = cap ? 1 : Math.min(1, (S.xp || 0) / need);
    if (Math.abs(f - lvFillShown) > 0.002) { lvFillShown = f; $('#lvFill').style.transform = 'scaleX(' + f.toFixed(3) + ')'; }
    const now = performance.now();
    if (now - lvNumAt > 110) {
        lvNumAt = now;
        put('#lvNum', cap ? 'MAX · TAP TO REBIRTH' : fmt(Math.floor(S.xp || 0)) + ' / ' + fmt(need));
        put('#powerVal', fmt(S.powerShown || 0));
    }
}
let lvFillShown = -1, stageShown = -1, lvNumAt = 0;
// a springy pop (an animation of its own: no class toggling, so no layout read)
const POP = [{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: 0.35 }, { transform: 'scale(1)' }];
export function bump(sel) { const el = $(sel); if (el && el.animate) el.animate(POP, { duration: 420, easing: 'cubic-bezier(0.34, 1.6, 0.5, 1)' }); }
// every blast: the level bar ticks
const TICK = [{ transform: 'scale(1)' }, { transform: 'scale(1.04)', offset: 0.4 }, { transform: 'scale(1)' }];
let tickAt = 0;
export function punchTick() { if (CALM || getQuality() === 'low') return; const now = performance.now(); if (now - tickAt < 130) return; tickAt = now; const el = $('#lvBar'); if (el.animate) el.animate(TICK, { duration: 160, easing: 'ease-out' }); }
// Wins: little crowns burst out of the middle of the screen and stream into the Wins counter, each one a chime
let winsAt = null, flying = 0;
export function flyWins(n) {
    // (calm: no crowns flying across the screen; the Wins counter rolls up and bumps)
    if (CALM) { bump('#winsBox'); return; }
    if (!winsAt || flying > 24) return;
    const box = $('#flyLayer'), k = Math.min(10, Math.max(3, Math.round(Math.sqrt(n) * 2.5)));
    const fx = innerWidth / 2, fy = innerHeight * 0.42;
    for (let i = 0; i < k; i++) {
        const el = document.createElement('i');
        el.className = 'wc';
        box.appendChild(el);
        flying++;
        const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 80, sx = fx + Math.cos(a) * r, sy = fy + Math.sin(a) * r * 0.7;
        const at = (x, y, sc) => 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px) translate(-50%,-50%) scale(' + sc + ')';
        const anim = el.animate([
            { transform: at(fx, fy, 0.2), opacity: 0 },
            { transform: at(sx, sy, 1.3), opacity: 1, offset: 0.3 },
            { transform: at(winsAt.x, winsAt.y, 0.75), opacity: 1 },
        ], { duration: 820 + i * 60, delay: i * 50, easing: 'cubic-bezier(0.45, 0, 0.65, 1)', fill: 'both' });
        anim.onfinish = () => { el.remove(); flying--; bump('#winsBox'); playAsmr('tick', 0.14, 1.5 + i * 0.06); };
    }
}
const worth = (r) => ({ ...r, power: rewardPower(r, S.lv) });
const put = (sel, v, html) => { const el = $(sel); if (html) { if (el.innerHTML !== v) el.innerHTML = v; } else if (el.textContent !== v) el.textContent = v; };
const fmt1 = (v) => (v >= 1000 ? fmt(v) : String(Math.round(v * 10) / 10));
export function updateHud() {
    const cap = lvCap(S.rebirths), atCap = S.lv >= cap;
    put('#lvTxt', 'LEVEL ' + S.lv);
    put('#lvNum', atCap ? 'MAX · TAP TO REBIRTH' : fmt(Math.floor(S.xp || 0)) + ' / ' + fmt(S.need || xpNeed(S.lv, S.rebirths)));
    $('#lvBar').classList.toggle('max', atCap);
    put('#capNote', '');
    put('#mGain', '+' + fmt1(punchGain(S, S.x2, S.world)) + ' per blast');
    const tm = teamMult(S.team);
    put('#mTeam', tm > 1 ? 'Team x' + tm : '');
    put('#mReb', (S.rebirths ? 'Rebirth x' + rebirthMult(S.rebirths) : '') + ((S.essence || 0) > 0 ? (S.rebirths ? ' · ' : '') + 'Essence x' + (Math.round(essenceMult(S.essence) * 100) / 100) : ''));
    // the quest
    const Q = QUESTS[S.qi];
    if (Q) {
        const p = Math.min(Q.n, S.qv || 0);
        put('#questLine', Q.text + (Q.n > 1 ? ' ' + fmt(p) + '/' + fmt(Q.n) : ''));
        put('#questHead', S.qi < 6 ? 'TUTORIAL' : 'QUEST ' + (S.qi + 1));
        $('#questLine').hidden = false;
    } else { $('#questLine').hidden = true; put('#questHead', ''); }
    // how far along this world's Gauntlet
    const Wd = WORLDS[S.world], best = (S.bests && S.bests[S.world]) || 0;
    put('#stageTxt', Wd.name.toUpperCase() + ' · BOSSES ' + best + ' / ' + WALLS_N);
    const stageF = Math.round(Math.min(1, best / WALLS_N) * 200) / 200;
    if (stageF !== stageShown) { stageShown = stageF; $('#stageFill').style.transform = 'scaleX(' + stageF + ')'; }
    // FOR FREE: the next playtime gift
    const secs = sessionSecs(), gi = GIFTS.findIndex((g, i) => !S.gifts[i]);
    const gb = $('#bGift');
    if (gi < 0) gb.hidden = true;
    else {
        gb.hidden = false;
        const left = GIFTS[gi].min * 60 - secs;
        gb.classList.toggle('ready', left <= 0);
        put('#giftTxt', left <= 0 ? 'CLAIM!' : clock(left));
        put('#giftWhat', rewardText(worth(GIFTS[gi])), true);
    }
    // x2, AUTO (free after a little while)
    put('#x2Txt', S.x2 ? clock(((S.x2Until || 0) - net.now()) / 1000) + ' left' : '⚡ ' + CFG.boostP2Gems + ' for ' + CFG.boostP2Mins + ' min');
    const w2on = (S.w2Until || 0) > net.now();
    put('#w2Txt', w2on ? clock(((S.w2Until || 0) - net.now()) / 1000) + ' left' : '⚡ ' + CFG.boostW2Gems + ' for ' + CFG.boostW2Mins + ' min');
    $('#bW2').classList.toggle('on', w2on);
    put('#autoRebTxt', S.autoReb ? 'ON' : 'OFF'); $('#bAutoReb').classList.toggle('on', !!S.autoReb);
    put('#tmAutoTxt', S.autoReb ? 'ON' : 'OFF'); $('#tmAutoReb').classList.toggle('on', !!S.autoReb);
    put('#mMult', 'Multiplier x' + fmt1(powerMultOf(S) * rebirthMult(S.rebirths || 0)));
    // ASCEND: how close (rebirths toward the next Ascension); REBIRTH: how close (Level toward the cap)
    const an = ascendNeed(S.asc || 0), ap = Math.min(100, Math.floor((S.rebirths || 0) / an * 100));
    put('#playTxt', ap >= 100 ? 'READY!' : ap + '%');
    $('#bPlay').title = 'Ascend: ' + (S.rebirths || 0) + '/' + an + ' rebirths (+' + ascendEssence(Math.max(S.rebirths || 0, an), S.asc || 0) + ' Essence)';
    $('#bPlay').classList.toggle('ready', ap >= 100);
    setBadge('#bRebirth', atCap && S.wins >= rebirthCost(S.rebirths) ? '!' : Math.min(99, Math.floor(S.lv / cap * 100)) + '%');
    $('#bX2').classList.toggle('on', !!S.x2);
    const autoIn = CFG.autoFree - secs - (S.playtime > CFG.autoFree + 60 ? 1e9 : 0);
    S.autoOpen = autoIn <= 0;
    $('#bAuto').classList.toggle('on', !!S.autoOn);
    $('#bAuto').classList.toggle('locked', !S.autoOpen);
    put('#autoTxt', !S.autoOpen ? 'Free in ' + clock(autoIn) : S.autoOn ? 'ON · ' + autoRateOf(S).toFixed(1) + ' a second' : 'Tap to turn on');
    // the quick way round
    put('#goTitle', S.inGauntlet ? 'TO TRAIN' : 'TO BOSS');
    put('#goTxt', S.inGauntlet ? 'Crystals' : S.frontTxt || 'Stage 1');
    // badges: something to do
    const ds = dailyStatus(S.daily, net.now());
    setBadge('#bDaily', ds.can ? '!' : '');
    const list = (S.jq && S.jq.list) || [];
    setBadge('#bQuests', list.some((q) => !q.c && TASKS[q.k] && q.p >= TASKS[q.k].n) ? '!' : '');
    setBadge('#bSpin', S.spins > 0 ? String(S.spins) : '');
    const nw = WORLDS.findIndex((w, i) => i > S.world && worldOpen(S, i));
    setBadge('#bWorlds', nw > 0 && !(S.seen && S.seen['w' + nw]) ? 'NEW' : '');
    const canUp = UPGRADES.some((u) => { const k = (S.ups && S.ups[u.id]) || 0; return k < u.max && S.wins >= upgradeCost(u, k); }) || TRAILS.some((t, i) => i > 0 && !(S.trails && S.trails[t.id]) && S.wins >= t.wins);
    setBadge('#bWork', canUp ? '!' : '');
    const nextB = GLOVES[(S.glove || 0) + 1];
    setBadge('#bGloves', nextB && S.wins >= nextB.wins ? '!' : '');
    const canEgg = EGGS.some((J) => S.wins >= J.wins && S.wins < J.wins * 8 && !(S.index && palsOf(EGGS.indexOf(J)).every((a) => S.index[a.id])));
    setBadge('#bPals', canEgg ? '!' : '');
    // MORE (upright phones) carries a badge for anything folded away behind it
    setBadge('#bMore', ['#bRebirth', '#bQuests', '#bSpin', '#bDaily', '#bWorlds', '#bPals', '#bGloves', '#bWork'].some((s) => { const b = $(s).querySelector('.badge'); return b && !b.textContent.endsWith('%'); }) ? '!' : '');
    tickPanel();
}
// The open panel's timers, written once a second on their own: a panel rebuilt under a finger loses the tap, and a rebuild
// from the frame loop means a layout. It's rebuilt only when what it shows changes (a gift's time comes).
function tickPanel() {
    const m = $('#modal');
    if (m.hidden || !panelKind) return;
    const set = (sel, text) => { const el = m.querySelector(sel); if (el && el.textContent !== text) el.textContent = text; };
    if (panelKind === 'quests') set('[data-t="day"]', 'Resets in ' + clock(dayLeft(net.now())));
    else if (panelKind === 'daily') set('[data-t="daily"]', 'Next reward in ' + clock(dayLeft(net.now())));
    else if (panelKind === 'shop') {
        const left = (u) => ((u || 0) > net.now() ? 'Active: ' + clock((u - net.now()) / 1000) + ' left' : '');
        set('[data-t="x2"]', left(S.x2Until) || 'Double every blast');
        set('[data-t="w2"]', left(S.w2Until) || 'Double the Wins from bosses');
        // the rewarded ad's button comes and goes with Bloxity's word on whether one can be shown
        if (adReady() !== adShown && (panelTab || 'gems') === 'gems') renderPanel();
    }
    else if (panelKind === 'spin' && !spinning) {
        const left = Math.max(0, (S.spinIn || 0) - (Date.now() - S.profileAt) / 1000);
        set('[data-t="spin"]', S.spins >= CFG.spinMax ? 'Spins full: use one!' : 'Next free spin in ' + clock(left));
    } else if (panelKind === 'gifts') {
        const secs = sessionSecs();
        for (let i = 0; i < GIFTS.length; i++) {
            if (S.gifts[i]) continue;
            const left = GIFTS[i].min * 60 - secs, b = m.querySelector('[data-act="gift"][data-i="' + i + '"]');
            if (!b) continue;
            if (left <= 0 && b.disabled) { renderPanel(); return; }
            if (left > 0) set('[data-act="gift"][data-i="' + i + '"]', clock(left));
        }
    }
}
function setBadge(sel, text) {
    const el = $(sel);
    let b = el.querySelector('.badge');
    if (!text) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'badge'; el.appendChild(b); }
    if (b.textContent !== text) b.textContent = text;
}
export function measureHud() {
    const w = $('#winsBox .wc').getBoundingClientRect(); if (w.width > 0) winsAt = { x: w.left + w.width / 2, y: w.top + w.height / 2 };
}
// the PUNCH button fills toward the next Mega Blast
let megaShown = -1;
export function megaFill(k) {
    if (Math.abs(k - megaShown) < 0.01) return;
    megaShown = k;
    $('#punchFill').style.transform = 'scaleY(' + k.toFixed(2) + ')';
    $('#punchBtn').classList.toggle('ready', k >= 0.96);
}
// =====================================================================================
// An Egg hatching: it shakes, cracks, bursts, and who was inside drops out (one or three, one after another)
// =====================================================================================
let hatchT = 0;
export function hatchShow(m) {
    const el = $('#hatch'), J = EGGS[m.j], list = m.got;
    clearTimeout(hatchT);
    el.innerHTML = `<div class="hatchRow">${list.map((g) => `<div class="hatchOne"><img class="hatchEgg go" src="${eggSvg(J)}" alt=""><div class="hatchOut"><img src="${palSvg(palById[g.id])}" alt=""><b class="o1">${esc(palById[g.id].name)}</b><small>${rar(palById[g.id].rarity)}</small><span class="palX o1">x${palById[g.id].mult}</span>${g.fresh ? '<em class="o1">NEW!</em>' : ''}</div></div>`).join('')}</div>`;
    el.hidden = false;
    sfx('shake');
    hatchT = setTimeout(() => {
        sfx('crack');
        const best = Math.max(...list.map((g) => palById[g.id].tier));
        if (best >= 3) sfx('lucky');
        for (const o of el.querySelectorAll('.hatchOne')) o.classList.add('open');
        hatchT = setTimeout(() => { el.hidden = true; el.innerHTML = ''; if (m.done) toast('🎉 Egg collection complete: +' + m.done + ' ⚡', '#ffe24a'); }, 1900);
    }, 900);
}

// =====================================================================================
// Panels
// =====================================================================================
let panelKind = null, panelTab = null, spinning = false, wheelAngle = 0, eggOpen = 0;
let openedAt = 0;
export function openPanel(kind, tab) {
    openedAt = performance.now();
    panelKind = kind; panelTab = tab || null;
    $('#modal').hidden = false;
    renderPanel();
    sfx('open');
    setMusicDuck(true);
    if (actions.onPanel) actions.onPanel(true, 'panel');
    if (kind === 'quests') net.send('want', {});
    if (kind === 'worlds') { const nx = WORLDS.findIndex((w, i) => i > 0 && worldOpen(S, i) && !(S.seen && S.seen['w' + i])); if (nx > 0) { S.seen = { ...S.seen, ['w' + nx]: 1 }; net.send('tut', { seen: 'w' + nx }); } }
}
export function openJaw(j) { eggOpen = j; openPanel('pals', 'eggs'); }
export function closePanel() {
    if ($('#modal').hidden) return false;
    $('#modal').hidden = true; panelKind = null; renderedKind = null;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    setMusicDuck(false);
    if (actions.onPanel) actions.onPanel(false);
    sfx('close');
    return true;
}
export const panelIs = (k) => !$('#modal').hidden && panelKind === k;
export function refreshPanels() { if (!$('#modal').hidden && !(panelKind === 'spin' && spinning)) renderPanel(); }
function frame(title, icon, body, opts) {
    opts = opts || {};
    return `<div class="panel ${opts.cls || ''}"${opts.w ? ` style="width:min(${opts.w}rem,94vw)"` : ''}>
        <header><h2 class="o">${icon} ${title}</h2><div class="hx">${opts.hx || ''}<button class="btn g-red o x" data-close>✕</button></div></header>
        ${opts.tabs ? `<div class="tabs">${opts.tabs.map(([k, l]) => `<button class="tab o1${k === opts.tab ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>` : '<div></div>'}
        <div class="body">${body}</div>${opts.foot ? `<div class="foot">${opts.foot}</div>` : '<div></div>'}</div>`;
}
let renderedKind = null, renderedHtml = '';
function renderPanel() {
    const m = $('#modal');
    const again = renderedKind === panelKind && !m.hidden && m.firstElementChild;
    const html = PANELS[panelKind] ? PANELS[panelKind]() : '';
    if (again && html === renderedHtml) return;
    renderedHtml = html;
    const scroller = again && m.querySelector('.body'), keep = scroller ? scroller.scrollTop : 0;
    m.innerHTML = html;
    renderedKind = panelKind;
    // a refresh of the open panel (a timer, a new value): no pop-in again, the scroll stays where it was
    if (again && m.firstElementChild) { m.firstElementChild.classList.add('still'); const b2 = m.querySelector('.body'); if (b2 && keep) b2.scrollTop = keep; }
    for (const x of m.querySelectorAll('[data-close]')) x.onclick = () => closePanel();
    m.onclick = (e) => { if (e.target === m && performance.now() - openedAt > 400) closePanel(); };
    for (const b of m.querySelectorAll('[data-tab]')) b.onclick = () => { panelTab = b.dataset.tab; sfx('click'); renderPanel(); };
    for (const b of m.querySelectorAll('[data-act]')) b.onclick = (e) => { e.stopPropagation(); doAct(b.dataset.act, b.dataset); };
    const code = m.querySelector('#codeIn');
    if (code) code.onkeydown = (e) => { if (e.key === 'Enter') doAct('code', {}); };
    for (const r of m.querySelectorAll('input[type=range]')) {
        r.oninput = () => setVolume(r.dataset.vol, r.value / 100);
        // (Bloxity keeps the settings for every game: told once the slider is let go, not on every pixel of the drag)
        r.onchange = () => { const k = SETTING_KEY[r.dataset.vol]; if (k) saveSetting(k, Math.round(+r.value)); };
    }
}
// a wheel prize's label
const spinLabel = (s) => (s.xp ? '<i class="pc"></i> Power' : s.wins ? WC + ' Wins' : s.gems ? '⚡ ' + s.gems : s.x2 ? 'x2 ' + s.x2 + 'm' : '');
// the settings Bloxity keeps for every game (its keys, string values)
const SETTING_KEY = { master: 'master_volume', music: 'music_volume' };
const saveSetting = (k, v) => { if (actions.saveSetting) actions.saveSetting(k, String(v)); };
const adReady = () => !!(actions.adsOk && actions.adsOk());
let adShown = false;
const PANELS = {
    // the Belt Shop: every belt in a row, the next one to buy lit up
    gloves() {
        const cur = S.glove || 0, next = GLOVES[cur + 1], stat = (g) => 'x' + fmt(beltMult(g)) + ' Power';
        const hero = next ? `<div class="sawHero"><div class="card"><div class="ci"><img src="${gloveSvg(GLOVES[cur])}" alt=""></div><b class="o1">${esc(GLOVES[cur].name)}</b><small>${rar(GLOVES[cur].rarity)}</small><span class="palX o1">${stat(GLOVES[cur])}</span></div><i class="arrow o">→</i><div class="card on"><div class="ci"><img src="${gloveSvg(next)}" alt=""></div><b class="o1">${esc(next.name)}</b><small>${rar(next.rarity)}</small><span class="palX o1">${stat(next)}</span></div></div>
            <div style="text-align:center;margin:.5rem 0 .8rem"><button class="btn ${S.wins >= next.wins ? 'g-green' : 'g-grey'} o" data-act="glove" style="min-width:12rem;height:3.1rem;font-size:1.35rem">Buy · ${WC} ${fmtComma(next.wins)}</button></div>` : '<p class="o1" style="font-weight:700;text-align:center">You wear the best belt there is!</p>';
        const all = '<div class="grid sawGrid">' + GLOVES.map((g, i) => `<div class="card${i === cur ? ' on' : ''}${i > cur + 1 ? ' far' : ''}"><div class="ci"><img src="${gloveSvg(g)}" class="${i > cur ? 'dim' : ''}" alt=""></div><b class="o1">${i > cur + 1 ? '???' : esc(g.name)}</b><small>${rar(g.rarity)}</small><span class="palX o1">${stat(g)}</span>${i <= cur ? '<small class="o1">Owned ✓</small>' : '<small class="o1">' + WC + ' ' + fmt(g.wins) + '</small>'}</div>`).join('') + '</div>';
        return frame('Belt Shop', IC('glove'), hero + all, { hx: `<span class="o1">${WC} ${fmtComma(S.wins)}</span>`, foot: 'Your belt multiplies every blast, and stays when you rebirth.' });
    },
    // Pets and Eggs: the Eggs, your team and all you own
    pals() {
        const tab = panelTab || 'eggs', slots = teamMax(S), team = S.team || [], owned = PALS.filter((a) => S.pals && S.pals[a.id] > 0).sort((a, b) => b.mult - a.mult);
        const hx = `<span class="o1">${WC} ${fmtComma(S.wins)}</span>`, tabs = [['eggs', '🥚 Eggs'], ['team', '🐾 Your team']];
        if (tab === 'eggs') {
            const J = EGGS[eggOpen], list = palsOf(eggOpen), total = list.reduce((a, x) => a + x.odds, 0);
            const row = EGGS.map((j, i) => `<button class="eggBtn${i === eggOpen ? ' on' : ''}" data-act="egg" data-j="${i}"><img src="${eggSvg(j)}" alt=""><small class="o1">${fmt(j.wins)}</small></button>`).join('');
            const body = `<div class="eggRow">${row}</div><h3 class="o1" style="margin:.5rem 0 .4rem;text-align:center">${esc(J.name)}</h3><div style="display:flex;gap:.6rem;justify-content:center;margin-bottom:.7rem"><button class="btn ${S.wins >= J.wins ? 'g-green' : 'g-grey'} o" data-act="hatch" data-j="${eggOpen}" data-n="1" style="min-width:8.5rem;height:3rem;font-size:1.2rem">Hatch · ${WC} ${fmt(J.wins)}</button><button class="btn ${S.wins >= J.wins * 3 ? 'g-orange' : 'g-grey'} o" data-act="hatch" data-j="${eggOpen}" data-n="3" style="min-width:8.5rem;height:3rem;font-size:1.2rem">Hatch 3 · ${WC} ${fmt(J.wins * 3)}</button></div><div class="grid palGrid">${list.map((a) => { const have = S.index && S.index[a.id]; return `<div class="card${have ? '' : ' far'}"><div class="ci"><img src="${palSvg(a)}" class="${have ? '' : 'dim'}" alt=""></div><b class="o1">${have ? esc(a.name) : '???'}</b><small>${rar(a.rarity)} · ${(a.odds / total * 100).toFixed(0)}%</small><span class="palX o1">x${a.mult}</span></div>`; }).join('')}</div>`;
            return frame('Pets &amp; Eggs', IC('pal'), body, { tabs, tab, hx, foot: 'Find all ' + list.length + ' Pets in this Egg for ' + jbGems(eggOpen) + ' ⚡. Pets stay when you rebirth.' });
        }
        const teamHtml = Array.from({ length: slots }, (_, i) => { const a = palById[team[i]]; return a ? `<button class="slot" data-act="teamoff" data-id="${a.id}"><img src="${palSvg(a)}" alt=""><span class="palX o1">x${a.mult}</span></button>` : '<div class="slot empty"></div>'; }).join('');
        const body = `<div class="slots">${teamHtml}</div><div style="text-align:center;margin:.4rem 0 .7rem"><span class="palX o">Team x${teamMult(team)}</span> &nbsp;<button class="btn g-blue o1" data-act="teambest" style="padding:.2rem .8rem;font-size:1rem">Best team</button></div>` + (owned.length ? `<div class="grid palGrid">${owned.map((a) => { const on = team.filter((x) => x === a.id).length, n = S.pals[a.id]; return `<div class="card${on ? ' on' : ''}"><div class="ci"><img src="${palSvg(a)}" alt=""></div><b class="o1">${esc(a.name)}${n > 1 ? ' x' + n : ''}</b><small>${rar(a.rarity)}</small><span class="palX o1">x${a.mult}</span><button class="btn ${on >= n ? 'g-grey' : 'g-green'} o1" data-act="teamon" data-id="${a.id}" ${on >= n || team.length >= slots ? 'disabled' : ''}>${on ? 'On team' : 'Add'}</button></div>`; }).join('')}</div>` : '<p class="o1" style="font-weight:700;text-align:center">Hatch an Egg to find your first Pet!</p>');
        return frame('Pets &amp; Eggs', IC('pal'), body, { tabs, tab, hx, foot: 'Every Pet on your team adds to every blast. Tap one on your team to take it off.' });
    },
    // Upgrades, trails, auras
    work() {
        const tab = panelTab || 'ups', tabs = [['ups', '⬆️ Upgrades'], ['trails', '🌈 Trails'], ['auras', '✨ Auras']];
        if (tab === 'ups') {
            const body = UPGRADES.map((u) => {
                const n = (S.ups && S.ups[u.id]) || 0, max = n >= u.max, cost = upgradeCost(u, n), can = !max && S.wins >= cost;
                return `<div class="row"><div class="ri"><span class="ci" style="font-size:2.4rem">${u.icon}</span></div><div class="rt"><b class="o1">${esc(u.name)} <small style="display:inline;font-weight:700;color:#7dff6b">${u.stat(n)}</small></b><small>${esc(u.text)}</small><div class="prog"><i style="width:${(n / u.max * 100).toFixed(0)}%"></i></div></div><div class="rb"><button class="btn ${max ? 'g-grey' : can ? 'g-green' : 'g-grey'} o1" data-act="upgrade" data-id="${u.id}" ${max ? 'disabled' : ''}>${max ? 'MAX' : WC + ' ' + fmt(cost)}</button></div></div>`;
            }).join('');
            return frame('Upgrades', IC('work'), body, { tabs, tab, hx: `<span class="o1">${WC} ${fmtComma(S.wins)}</span>`, foot: 'Upgrades stay when you rebirth.' });
        }
        const trails = tab === 'trails', list = trails ? TRAILS : AURAS, owned = trails ? (S.trails || {}) : (S.auras || {}), on = trails ? (S.trail || 0) : (S.aura || 0);
        const body = '<div class="grid">' + list.map((x, i) => {
            const have = i === 0 || owned[x.id], cost = trails ? WC + ' ' + fmt(x.wins) : '⚡ ' + fmtComma(x.gems);
            const bg = x.rainbow ? 'conic-gradient(#ff4a6a,#ffd23a,#46ec50,#3ab4ff,#b45aff,#ff4a6a)' : `radial-gradient(circle at 40% 35%, #fff, ${hex(x.c1)} 60%)`;
            return `<div class="card${i === on ? ' on' : ''}"><div class="ci"><span class="sw" style="background:${bg}"></span></div><b class="o1">${esc(x.name)}</b><small>${rar(x.rarity)}</small><span class="palX o1">x${x.mult} Power</span><button class="btn ${i === on ? 'g-grey' : have ? 'g-blue' : 'g-green'} o1" data-act="${trails ? 'trail' : 'aura'}" data-i="${i}" ${i === on ? 'disabled' : ''}>${i === on ? 'On' : have ? 'Wear' : cost}</button></div>`;
        }).join('') + '</div>';
        return frame(trails ? 'Trails' : 'Auras', IC('style'), body, { tabs, tab, hx: `<span class="o1">${trails ? WC + ' ' + fmtComma(S.wins) : '⚡ ' + fmtComma(S.gems)}</span>`, foot: trails ? 'A trail behind you, and more Power from every blast.' : 'An aura round you, and more Power from every blast.' });
    },
    spin() {
        const n = SPIN.length, seg = 360 / n;
        const grad = SPIN.map((s, i) => `${s.color} ${(i * seg).toFixed(2)}deg ${((i + 1) * seg).toFixed(2)}deg`).join(',');
        const labels = SPIN.map((s, i) => `<span class="wl" style="transform:rotate(${((i + 0.5) * seg).toFixed(2)}deg)"><b class="o1">${spinLabel(s)}</b></span>`).join('');
        const left = Math.max(0, (S.spinIn || 0) - (Date.now() - S.profileAt) / 1000);
        const body = `<div class="wheelWrap"><div class="wptr"></div><div class="wheel" id="wheel" style="background:conic-gradient(${grad});transform:rotate(${wheelAngle}deg)">${labels}</div><div class="whub o">SPIN</div></div>
            <div style="text-align:center;margin-top:.8rem"><button class="btn ${S.spins > 0 ? 'g-green' : 'g-grey'} o" data-act="spin" ${S.spins > 0 && !spinning ? '' : 'disabled'} style="min-width:12rem;height:3.2rem;font-size:1.5rem">${S.spins > 0 ? 'Spin! (' + S.spins + ')' : 'No spins left'}</button>
            <p class="o1" data-t="spin" style="margin:.5rem 0 0;font-weight:700">${S.spins >= CFG.spinMax ? 'Spins full: use one!' : 'Next free spin in ' + clock(left)}</p></div>`;
        return frame('Lucky Wheel', IC('spin'), body, { w: 30, foot: 'A free spin every ' + CFG.spinMins + ' minutes of play (up to ' + CFG.spinMax + ' saved). Prizes grow with you.' });
    },
    rebirth() {
        const r = S.rebirths || 0, need = lvCap(r), cost = rebirthCost(r), can = S.lv >= need && S.wins >= cost;
        const pc = POSTS.find((c) => !c.gems && c.reb === r + 1);
        const f = Math.min(1, S.lv / need);
        const body = `<div class="rebBox"><div class="rebRow"><span>Rebirths</span><b>${r}</b><i>→</i><b class="g">${r + 1}</b></div>
            <div class="rebRow"><span>Power</span><b>x${rebirthMult(r)}</b><i>→</i><b class="g">x${rebirthMult(r + 1)}</b></div>
            <div class="rebRow"><span>Level cap</span><b>${need}</b><i>→</i><b class="g">${lvCap(r + 1)}</b></div>
            <div class="prog" style="width:100%;max-width:22rem"><i style="width:${(f * 100).toFixed(0)}%"></i></div>
            <small class="o1" style="font-weight:700">Level ${S.lv} / ${need} · ${WC} ${fmtComma(Math.min(S.wins, cost))} / ${fmtComma(cost)}</small>
            ${pc ? `<div class="rebNew o1">🔓 Unlocks the ${esc(pc.name)} (x${pc.mult})!</div>` : ''}
            <p class="rebWarn">Your Level goes back to 1 and your Power to 0, and every boss pays its x3 first-win bonus again. You keep your opened Stages, Wins, belts, Pets, upgrades, trails, auras and Energy.</p>
            <button class="btn ${can ? 'g-orange' : 'g-grey'} o" data-act="rebirth" style="min-width:14rem;height:3.4rem;font-size:1.5rem" ${can ? '' : 'disabled'}>${can ? 'Rebirth · ' + WC + ' ' + fmtComma(cost) : S.lv < need ? 'Needs Level ' + need : 'Needs ' + fmtComma(cost) + ' Wins'}</button>
            <button class="btn ${S.autoReb ? 'g-green' : 'g-grey'} o1" data-act="autoreb" style="min-width:14rem;margin-top:.5rem">Auto Rebirth: ${S.autoReb ? 'ON' : 'OFF'}</button>
            <small class="o1" style="opacity:.85">Auto Rebirth rebirths you by itself as soon as you can afford it.</small></div>`;
        return frame('Rebirth', IC('rebirth'), body, { w: 32 });
    },
    // Ascension: enough rebirths trade in for Essence, a multiplier that is never lost
    ascend() {
        const a = S.asc || 0, need = ascendNeed(a), r = S.rebirths || 0, can = r >= need, gain = ascendEssence(r, a), e = S.essence || 0;
        const body = `<div class="rebBox"><div class="rebRow"><span>Ascensions</span><b>${a}</b><i>→</i><b class="g">${a + 1}</b></div>
            <div class="rebRow"><span>Essence</span><b>${fmt(e)}</b><i>→</i><b class="g">${fmt(e + (can ? gain : 0))}</b></div>
            <div class="rebRow"><span>Power</span><b>x${(Math.round(essenceMult(e) * 100) / 100)}</b><i>→</i><b class="g">x${(Math.round(essenceMult(e + (can ? gain : 0)) * 100) / 100)}</b></div>
            <div class="prog" style="width:100%;max-width:22rem"><i style="width:${Math.min(100, r / need * 100).toFixed(0)}%"></i></div>
            <small class="o1" style="font-weight:700">Rebirths ${r} / ${need}</small>
            <p class="rebWarn">Your Rebirths, Level and Power start over. Essence multiplies every blast, for good. You keep your Stages, Wins, belts, Pets, upgrades and Energy.</p>
            <button class="btn ${can ? 'g-orange' : 'g-grey'} o" data-act="ascend" style="min-width:14rem;height:3.4rem;font-size:1.5rem" ${can ? '' : 'disabled'}>${can ? 'Ascend · +' + gain + ' Essence' : 'Needs ' + need + ' Rebirths'}</button></div>`;
        return frame('Ascend', '🌟', body, { w: 32 });
    },
    worlds() {
        const body = '<div class="grid wgrid">' + WORLDS.map((w, i) => {
            const open = worldOpen(S, i), here = S.world === i, best = (S.bests && S.bests[i]) || 0;
            const btn = here ? '<button class="btn g-blue o" data-act="world" data-w="' + i + '">Back to start</button>' : open ? `<button class="btn g-green o" data-act="world" data-w="${i}">Teleport</button>` : '<button class="btn g-grey o" disabled>🔒 Locked</button>';
            return `<div class="card wcard${here ? ' on' : ''}" style="--wc:${hex(w.sea)}"><div class="ci">${w.icon}</div><b class="o1">${esc(w.name)}</b><small class="o1">${open ? best + ' / ' + WALLS_N + ' bosses · Power x' + fmt(w.pow) : i ? 'Beat the last boss of ' + esc(WORLDS[i - 1].name) : ''}</small>${btn}</div>`;
        }).join('') + '</div>';
        return frame('Worlds', IC('world'), body, { w: 40, foot: 'Tougher bosses, more Power, bigger Wins. Beat the last boss of a world to open the next.' });
    },
    shop() {
        const tab = panelTab || 'gems';
        let body = '';
        if (tab === 'gems') {
            const packs = PACKS.map((p, i) => `<div class="card"><div class="ci">${['👑', '👑👑', '🏆'][i]}</div><b class="o1">${fmtComma(Math.round(p.wins * WORLDS[S.world].wins))} ${WC}</b><button class="btn g-gem o" data-act="pack" data-id="${p.id}">⚡ ${p.gems}</button></div>`).join('');
            const open = POSTS.map((c, i) => ({ c, i })).filter((o) => o.c.gems && !postOpen(S, o.i)).slice(0, 1).map((o) => `<div class="card"><div class="ci">🎯</div><b class="o1">${esc(o.c.name)}</b><small>Every blast on it counts x${o.c.mult}</small><button class="btn g-gem o" data-act="post" data-i="${o.i}">⚡ ${o.c.gems}</button></div>`).join('');
            adShown = adReady();
            const ad = adShown ? `<button class="btn g-green o adBtn" data-act="adx2">📺 Watch an ad: x2 Power for ${CFG.adX2Mins} min</button>` : '';
            body = `${ad}<div class="grid">${packs}<div class="card"><div class="ci">⚡</div><b class="o1">x2 Power · ${CFG.boostP2Mins} min</b><small data-t="x2">${S.x2 ? 'Active: ' + clock(((S.x2Until || 0) - net.now()) / 1000) + ' left' : 'Double every blast'}</small><button class="btn g-gem o" data-act="x2">⚡ ${CFG.boostP2Gems}</button></div>
                <div class="card"><div class="ci">👑</div><b class="o1">x2 Wins · ${CFG.boostW2Mins} min</b><small data-t="w2">${(S.w2Until || 0) > net.now() ? 'Active: ' + clock(((S.w2Until || 0) - net.now()) / 1000) + ' left' : 'Double the Wins from bosses'}</small><button class="btn g-gem o" data-act="w2">⚡ ${CFG.boostW2Gems}</button></div>${open}</div>
                <p style="margin:.8rem 0 0;font-weight:600;opacity:.85">⚡ Energy comes from quests, daily tasks, gifts, the wheel and the daily reward. Everything here is bought with Wins or Energy.</p>`;
        } else {
            body = `<h3 style="margin:.2rem 0 .5rem">🎟️ Codes</h3><div style="display:flex;gap:.5rem"><input class="code" id="codeIn" maxlength="20" placeholder="Enter a code"><button class="btn g-green o" data-act="code" style="min-width:6rem">Redeem</button></div>
                <p style="margin:.8rem 0 0;font-weight:600;opacity:.85">Codes give free Power, Wins, Energy and spins. Try BEAM!</p>`;
        }
        return frame('Shop', IC('shop'), body, { tabs: [['gems', '⚡ Energy'], ['codes', '🎟️ Codes']], tab });
    },
    quests() {
        const Q = QUESTS[S.qi];
        let body = '';
        if (Q) {
            const p = Math.min(Q.n, S.qv || 0);
            body += `<div class="row feat"><div class="ri"><span class="ci" style="font-size:2.4rem">🎯</span></div><div class="rt"><small style="color:#ffd23a;font-weight:700">QUEST ${S.qi + 1} / ${QUESTS.length}</small><b class="o1">${esc(Q.text)}</b><div class="prog"><i style="width:${(p / Q.n * 100).toFixed(0)}%"></i></div><em>${fmt(p)} / ${fmt(Q.n)} · Reward: ${rewardText(Q)} · pays as soon as it's done</em></div></div>`;
        } else body += '<div class="row"><div class="rt"><b>🏆 Every quest done! Nobody clashes like you.</b></div></div>';
        body += `<h3 style="margin:.9rem 0 .4rem">🔥 Daily Tasks <small data-t="day" style="opacity:.75;font-size:.85rem">Resets in ${clock(dayLeft(net.now()))}</small></h3>`;
        body += ((S.jq && S.jq.list) || []).map((q, i) => {
            const T = TASKS[q.k], done = q.p >= T.n;
            return `<div class="row"><div class="ri"><span class="ci" style="font-size:2.2rem">${T.icon}</span></div><div class="rt"><b class="o1">${esc(T.text)}</b><div class="prog"><i style="width:${Math.min(100, q.p / T.n * 100).toFixed(0)}%"></i></div><em>${fmt(q.p)} / ${fmt(T.n)} · ${rewardText(T)}</em></div><div class="rb"><button class="btn ${done && !q.c ? 'g-green' : 'g-grey'} o" data-act="tclaim" data-i="${i}" ${done && !q.c ? '' : 'disabled'}>${q.c ? 'Done ✓' : 'Claim'}</button></div></div>`;
        }).join('');
        return frame('Quests', IC('quest'), body);
    },
    daily() {
        const st = dailyStatus(S.daily, net.now());
        const ic = (r) => (r.gems && !r.wins ? '⚡' : r.wins ? WC : r.spins ? '<i class="spinIc"></i>' : r.x2 ? '✨' : '<i class="pc"></i>');
        const days = DAILY.map((r, i) => `<div class="day${i === 6 ? ' big' : ''}${i < st.day ? ' got' : ''}${i === st.day && st.can ? ' now' : ''}"><span class="o1">DAY ${i + 1}</span><span class="di">${i < st.day ? '✅' : ic(r)}</span><span class="o1">${rewardText(worth(r))}</span></div>`).join('');
        const body = `<div class="days">${days}</div><div style="text-align:center;margin-top:1rem"><button class="btn ${st.can ? 'g-green' : 'g-grey'} o" data-act="daily" ${st.can ? '' : 'disabled'} ${st.can ? '' : 'data-t="daily"'} style="min-width:12rem;height:3rem;font-size:1.4rem">${st.can ? 'Claim Day ' + (st.day + 1) : 'Next reward in ' + clock(dayLeft(net.now()))}</button></div>`;
        return frame('Daily Reward', IC('gift'), body, { w: 44, foot: 'Come back every day: the rewards grow for 7 days in a row.' });
    },
    gifts() {
        const secs = sessionSecs();
        const body = GIFTS.map((g, i) => {
            const left = g.min * 60 - secs, got = S.gifts[i];
            return `<div class="row"><div class="ri"><span class="ci" style="font-size:2.4rem">${got ? '✅' : '🎁'}</span></div><div class="rt"><b class="o1">${rewardText(worth(g))}</b><small>After ${g.min} minutes of play</small></div><div class="rb"><button class="btn ${!got && left <= 0 ? 'g-green' : 'g-grey'} o" data-act="gift" data-i="${i}" ${!got && left <= 0 ? '' : 'disabled'}>${got ? 'Claimed' : left <= 0 ? 'Claim!' : clock(left)}</button></div></div>`;
        }).join('');
        return frame('Free Gifts', IC('gift'), body, { w: 34, foot: 'Gifts unlock the longer you play this session.' });
    },
    boards() {
        const b = actions.boards ? actions.boards() : { wins: [], power: [], rebirths: [] };
        const col = (title, rows) => `<div><h3 style="margin:.2rem 0 .5rem">${title}</h3>${(rows || []).map((r, i) => `<div class="row" style="padding:.35rem .6rem;margin-bottom:.3rem"><b style="width:2rem">${['🥇', '🥈', '🥉'][i] || i + 1}</b><div class="rt"><b style="font-size:1rem">${esc(r.n)}</b></div><b>${fmt(r.v)}</b></div>`).join('') || '<p>Be the first!</p>'}</div>`;
        const all = actions.inBoxity && actions.inBoxity() ? '<div style="text-align:center;margin:.2rem 0 .8rem"><button class="btn g-yellow o" data-act="board" style="min-width:14rem;height:3rem;font-size:1.2rem">🏆 All leaderboards</button></div>' : '';
        const body = `${all}<p class="o1" style="margin:0 0 .6rem;font-weight:700">You: ${fmtComma(S.totalWins)} Wins earned, ${fmt(S.broken || 0)} bosses beaten, ${S.rbTotal || 0} rebirths</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:1rem">${col('👑 Most Wins', b.wins)}${col('⚡ Most Power', b.power)}${col('🔄 Most Rebirths', b.rebirths)}</div>`;
        return frame('Leaderboards', '🏆', body);
    },
    settings() {
        const v = getVolumes(), q = getQuality(), pct = (x, d) => Math.round((x ?? d) * 100);
        const body = `<div class="vol"><span>Graphics</span><div class="qbtns">${['auto', 'low', 'medium', 'high'].map((k) => `<button class="btn g-blue o${(k === 'auto' ? !qualityChosen() : qualityChosen() && q === k) ? ' on' : ''}" data-act="quality" data-q="${k}">${k === 'auto' ? 'Auto' : k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div>
            <div class="vol"><span>Volume</span><input type="range" min="0" max="100" value="${pct(v.master, 1)}" data-vol="master"></div>
            <div class="vol"><span>Music</span><input type="range" min="0" max="100" value="${pct(v.music, 0.5)}" data-vol="music"></div>
            <div class="vol"><span>Punch sounds</span><input type="range" min="0" max="100" value="${pct(v.asmr, 0.9)}" data-vol="asmr"></div>
            <div class="vol"><span>Effects</span><input type="range" min="0" max="100" value="${pct(v.sfx, 0.8)}" data-vol="sfx"></div>
            <div class="vol"><span>Show FPS</span><div class="qbtns"><button class="btn g-grey o" data-act="fps">${actions.fpsOn && actions.fpsOn() ? 'On' : 'Off'}</button></div></div>
            <div class="vol"><span>Stuck?</span><div class="qbtns"><button class="btn g-blue o" data-act="home">Back to start</button></div></div>
            <p style="margin:1rem 0 0;font-weight:600;opacity:.8">${document.body.classList.contains('pad') ? 'Left stick: move · right stick: look · RT or X: BLAST (hold to keep firing; in a clash, every press is a tap) · A: jump · Y: fight / go to the boss · LB: Ascend · RB: Auto Clicker · D-pad: the buttons on screen · B: back · View: quests · L3: home · R3: zoom' : isTouch ? 'The stick moves you. BLAST fires energy (hold it to keep firing), or tap anywhere. In a beam clash, tap TAP! as fast as you can. Drag to look around.' : 'WASD move · click: BLAST (hold to keep firing) · SPACE jump · E fight / use · L Auto Clicker · B to the boss · R back to start · right-drag to look · in a clash: click or SPACE as fast as you can'}</p>`;
        return frame('Settings', IC('gear'), body, { w: 36 });
    },
};

// =====================================================================================
// What the buttons do
// =====================================================================================
function doAct(act, d) {
    sfx('click');
    switch (act) {
        case 'spin':
            if (S.spins > 0 && !spinning) {
                spinning = true; net.send('spin', {}); renderSpinButton();
                // no answer (no spin left after all): the button comes back
                clearTimeout(spinWait); spinWait = setTimeout(() => { if (spinning) { spinning = false; refreshPanels(); } }, 4000);
            }
            break;
        case 'rebirth': {
            const need = lvCap(S.rebirths);
            if (S.lv < need || S.wins < rebirthCost(S.rebirths)) break;
            askConfirm('🔄', 'Rebirth?', 'Your Level goes back to 1 and your Power to 0. Every blast gives x' + rebirthMult(S.rebirths + 1) + ' from now on, and the Level cap goes up.', 'Rebirth!', () => { closePanel(); net.send('rebirth', {}); });
            break;
        }
        case 'autoreb': if (actions.autoReb) actions.autoReb(!S.autoReb); S.autoReb = S.autoReb ? 0 : 1; renderPanel(); break;
        case 'ascend':
            if ((S.rebirths || 0) < ascendNeed(S.asc || 0)) break;
            askConfirm('🌟', 'Ascend?', 'Your Rebirths, Level and Power start over. You gain ' + ascendEssence(S.rebirths, S.asc || 0) + ' Essence: a Power multiplier you keep forever.', 'Ascend!', () => { closePanel(); if (actions.ascend) actions.ascend(); });
            break;
        case 'world': closePanel(); if (actions.world) actions.world(+d.w); break;
        case 'pack': net.send('pack', { id: d.id }); break;
        case 'x2': net.send('x2', {}); break;
        case 'w2': net.send('w2', {}); break;
        case 'code': { const v = ($('#codeIn') || {}).value || ''; if (v.trim()) net.send('code', { code: v.trim() }); break; }
        case 'tclaim': net.send('tclaim', { i: +d.i }); break;
        case 'daily': net.send('daily', {}); break;
        case 'gift': net.send('gift', { i: +d.i }); break;
        case 'quality': if (d.q === 'auto') setAutoQuality(); else { setQuality(d.q); saveSetting('graphics_quality', d.q[0].toUpperCase() + d.q.slice(1)); } renderPanel(); break;
        case 'fps': if (actions.toggleFps) actions.toggleFps(); saveSetting('show_fps', !!(actions.fpsOn && actions.fpsOn())); renderPanel(); break;
        case 'adx2': if (actions.adX2) actions.adX2(); break;
        case 'board': if (actions.openBoard) actions.openBoard('power'); break;
        case 'home': closePanel(); if (actions.respawn) actions.respawn(); break;
        case 'upgrade': net.send('upgrade', { id: d.id }); break;
        case 'glove': net.send('glove', {}); break;
        case 'trail': net.send('trail', { i: +d.i }); sfx('equip'); break;
        case 'aura': net.send('aura', { i: +d.i }); sfx('equip'); break;
        case 'post': net.send('post', { i: +d.i }); break;
        case 'egg': eggOpen = +d.j; renderPanel(); break;
        case 'hatch': net.send('hatch', { j: +d.j, n: +d.n }); break;
        case 'teamon': net.send('team', { id: d.id, on: true }); sfx('equip'); break;
        case 'teamoff': net.send('team', { id: d.id, on: false }); break;
        case 'teambest': net.send('teamBest', {}); sfx('equip'); break;
    }
}
function renderSpinButton() { const b = $('#modal').querySelector('[data-act="spin"]'); if (b) b.disabled = true; }
// the wheel's answer: turn to the prize, then show it
let spinWait = 0;
export function onSpun(m) {
    clearTimeout(spinWait);
    const seg = 360 / SPIN.length, target = -((m.i + 0.5) * seg) + (Math.random() - 0.5) * seg * 0.6;
    const base = wheelAngle + 360 * 5;
    wheelAngle = base + ((((target - base) % 360) + 360) % 360);
    const el = $('#wheel');
    spinning = true;
    if (el) { el.style.transition = 'transform 3.4s cubic-bezier(0.15, 0.85, 0.25, 1)'; el.style.transform = 'rotate(' + wheelAngle.toFixed(1) + 'deg)'; }
    let ticks = 0;
    const tick = () => { if (ticks++ < 22) { sfx('click'); setTimeout(tick, 40 + ticks * ticks * 0.35); } };
    tick();
    setTimeout(() => {
        spinning = false;
        sfx('reward');
        popup('🎡', 'YOU WON!', m.text, '#ffe24a', true);
        if (panelKind === 'spin') renderPanel();
    }, el ? 3500 : 50);
}
// a yes / no question (yes may hold html: the drawn icons)
export function askConfirm(icon, title, text, yes, act) {
    const c = $('#confirm');
    c.innerHTML = `<div class="panel"><header><h2 class="o">${title}</h2><div class="hx"><button class="btn g-red o x" data-no>✕</button></div></header><div></div><div class="cbody"><span class="bi">${icon}</span><p>${text}</p><div class="btns"><button class="btn g-green o" data-yes>${yes}</button><button class="btn g-grey o" data-no>Cancel</button></div></div><div></div></div>`;
    c.hidden = false;
    for (const b of c.querySelectorAll('[data-no]')) b.onclick = () => { c.hidden = true; sfx('close'); };
    c.querySelector('[data-yes]').onclick = () => { c.hidden = true; act(); };
    c.onclick = (e) => { if (e.target === c) c.hidden = true; };
}
export function closeTop() {
    if (!$('#confirm').hidden) { $('#confirm').hidden = true; return true; }
    if (closePanel()) return true;
    return false;
}
// the panels with their real content, for the loading warm-up; returns the clean-up
export function warmPanels() {
    const m = $('#modal');
    panelKind = 'spin';
    panelTab = null;
    const touchUi = document.body.classList.contains('touch');
    const pals0 = touchUi ? '' : PANELS.pals(); panelTab = 'team'; const pals1 = touchUi ? '' : PANELS.pals(); panelTab = null;
    // (a phone: none of them. Painting all fourteen held the loading screen for seconds; each is drawn when it's first opened)
    if (!touchUi) m.innerHTML = PANELS.spin() + PANELS.rebirth() + PANELS.ascend() + PANELS.daily() + PANELS.quests() + PANELS.shop() + PANELS.worlds() + PANELS.work() + PANELS.gloves() + pals0 + pals1 + PANELS.gifts() + PANELS.boards() + PANELS.settings();
    m.hidden = false; m.classList.add('warmui');
    $('#confirm').innerHTML = '<div class="panel"><header><h2 class="o">Buy?</h2></header><div></div><div class="cbody"><span class="bi">👑</span><p>Sample</p><div class="btns"><button class="btn g-green o">Yes</button></div></div><div></div></div>';
    $('#confirm').hidden = false; $('#confirm').classList.add('warmui');
    $('#popIc').textContent = '⭐'; $('#popT').textContent = 'UNLOCKED!'; $('#popS').textContent = 'Sample';
    $('#lu1').textContent = 'LEVEL 2!'; $('#lu2').textContent = 'Blasts hit x1.1';
    $('#winPopV').textContent = '+12 WINS'; $('#bigText').textContent = 'SAMPLE';
    toast('Sample', '#ffffff');
    for (const s of ['#popup', '#lvlUp', '#winPop', '#bigText', '#countdown', '#hatch']) { $(s).hidden = false; $(s).classList.add('warmui'); }
    return () => {
        for (const s of ['#modal', '#confirm', '#popup', '#lvlUp', '#winPop', '#bigText', '#countdown', '#hatch']) { $(s).classList.remove('warmui'); $(s).hidden = true; }
        m.innerHTML = ''; $('#confirm').innerHTML = ''; panelKind = null; $('#toasts').innerHTML = '';
    };
}
export const anyPopup = () => !$('#confirm').hidden || !$('#modal').hidden;
void wallHp; void wallOf; void padWins; void megaEveryOf; void punchTick;
