// Dev only: builds one world's hub (or a race course) on its own and lets a script put the camera anywhere and take a picture
import { T, V3, scene, camera, sun, renderer, setMood, updateSky, setFogScale, SUN_DIRECTION, prompts } from '../src/engine.js';
import { CU } from '../src/clock.js';
import { buildHub } from '../src/world.js';
import { buildArena } from '../src/arenaview.js';
import { cullBatches } from '../src/geo.js';
import { blobLod } from '../src/blobs.js';
import { WORLDS, SPOT_COL } from '../../shared/config.js';
import { arenaPlan } from '../../shared/arena.js';
let view = null, arena = null, t0 = 0;
const dev = window.__dev = {
    errors: [],
    build(w, low) {
        if (view) view.dispose(); if (arena) arena.dispose(); view = arena = null;
        setMood(WORLDS[w].mood, true); setFogScale(1);
        view = buildHub(w, { low: !!low, gloves() {}, shed() {}, worlds() {}, play() {}, egg() {}, post() {} });
        return { prompts: prompts.length };
    },
    arena(w, low, lv) {
        if (view) view.dispose(); if (arena) arena.dispose(); view = arena = null;
        setMood(WORLDS[w].mood, true); setFogScale(1);
        arena = buildArena(arenaPlan(7, lv || 14), w, SPOT_COL, !!low, 2);
    },
    cam(x, y, z, tx, ty, tz, fov) {
        camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
        sun.target.position.set(tx, 0, tz); sun.position.set(tx, 0, tz).addScaledVector(SUN_DIRECTION, 200);
        sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
        camera.updateMatrixWorld();
    },
    frame(t) {
        CU.uNow.value = t; updateSky(camera.position, t, 0.016);
        cullBatches(camera, sun.shadow.camera); blobLod(camera);
        renderer.render(scene, camera);
    },
    info() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }; },
    get view() { return view; }, get arenaView() { return arena; },
    size(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
};
addEventListener('error', (e) => dev.errors.push(String(e.message)));
window.__ready = true;
