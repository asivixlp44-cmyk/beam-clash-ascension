// What the browser itself does each frame on a phone (styles, layout, paint, layers, garbage), beside our own script,
// and which CSS animations are running. PLACE=stage|spawn
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 390, h: 844, dpr: 2, touch: true, cpu: 4, q: 'low', uid: 'page' + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ wins: 2000, glove: 5, lv: 9, best: 6, allPals: true, power: 600000 }); });
    await qa(page, (s) => { const q = window.__qa; q.teleport(0, 0, s ? -124 : 84, Math.PI); q.look(0, 0.2, 22); q.P.holdPunch = s; }, process.env.PLACE !== 'spawn');
    await sleep(8000);
    const an = await qa(page, () => document.getAnimations().filter((a) => a.playState === 'running').map((a) => { const e = a.effect.target, r = e.getBoundingClientRect(); return (a.animationName || 'transition ' + a.transitionProperty) + ' on ' + (e.id ? '#' + e.id : e.tagName + '.' + e.className) + (r.width ? ' ' + Math.round(r.width) + 'x' + Math.round(r.height) : ' (hidden)') + ' [' + [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)))].filter((k) => !/offset|easing|composite/i.test(k)) + ']'; }));
    console.log('CSS animations running:', an.length); for (const a of an) console.log('  ' + a);
    const mut = await qa(page, async () => { const n = new Map(), o = new MutationObserver((l) => { for (const m of l) { const e = m.target.nodeType === 3 ? m.target.parentElement : m.target, k = m.type + (m.attributeName ? ' ' + m.attributeName : '') + ' ' + (e ? (e.id ? '#' + e.id : e.tagName + '.' + e.className + ' in #' + (e.closest('[id]') || {}).id) : '?'); n.set(k, (n.get(k) || 0) + 1); } }); o.observe(document.documentElement, { subtree: true, attributes: true, childList: true, characterData: true }); await new Promise((r) => setTimeout(r, 4000)); o.disconnect(); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 22); });
    console.log('page changes, a second:'); for (const [k, v] of mut) console.log('  ' + (v / 4).toFixed(1).padStart(6) + '  ' + k);
    const f0 = await qa(page, () => window.__qa.renderer().info.render.frame);
    await page.tracing.start({ categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'cc', 'toplevel'] }); await sleep(6000);
    const buf = await page.tracing.stop(), fr = (await qa(page, () => window.__qa.renderer().info.render.frame)) - f0;
    const ev = JSON.parse(new TextDecoder().decode(buf)).traceEvents;
    const main = new Map(); for (const e of ev) if (e.name === 'thread_name') main.set(e.pid + ':' + e.tid, e.args.name);
    const by = new Map();
    for (const e of ev) if (e.ph === 'X' && e.dur) by.set((main.get(e.pid + ':' + e.tid) || '?'), (by.get(main.get(e.pid + ':' + e.tid) || '?') || []).concat(e));
    for (const [th, list] of by) {
        if (!/CrRendererMain|Compositor$|VizCompositor|CrGpuMain/.test(th)) continue;
        // self time: each event less the ones inside it
        list.sort((a, b) => a.pid - b.pid || a.tid - b.tid || a.ts - b.ts || b.dur - a.dur); const st = [], self = new Map();
        for (const e of list) { while (st.length && (st[st.length - 1].tid !== e.tid || st[st.length - 1].pid !== e.pid || st[st.length - 1].ts + st[st.length - 1].dur <= e.ts)) st.pop(); if (st.length) { const p = st[st.length - 1].name; self.set(p, (self.get(p) || 0) - e.dur); } self.set(e.name, (self.get(e.name) || 0) + e.dur); st.push(e); }
        console.log('== ' + th + ' (ms a frame, ' + fr + ' frames)');
        for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log('  ' + (v / 1000 / fr).toFixed(2).padStart(6) + '  ' + k);
    }
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
process.exit(0);
