// Someone beaten in a clash breaking apart: their body turned into a few hundred little cubes, each the colour of the part of them it
// came from. The cubes go from the top down: each glows white-hot for a moment, then is thrown out (away from the winner, up, spinning),
// falls, bounces on the floor, and shrinks away. Embers drift up, a flash and a ring go out across the floor, the camera shakes.
// shatter(root, o) builds it off whatever is drawn under root (the Kit boxes of a boss, a skinned avatar), so it is the loser's own shape.
import { T, V3, scene } from './engine.js';
import * as FX from './fx.js';

const MAX = 320, FLOOR = 0.26, GRAV = 32;
let mesh = null, bursts = [];
const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sv = new V3(), pv = new V3(), cv = new T.Color(), hot = new T.Color(0xfff4e0);
const texAvg = new WeakMap();

function ensureMesh() {
    if (mesh) return mesh;
    const g = new T.BoxGeometry(1, 1, 1);
    const mat = new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2a2a3a });
    mesh = new T.InstancedMesh(g, mat, MAX);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(T.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 4;
    scene.add(mesh);
    return mesh;
}
// a texture's average colour, once (a tiny copy of it drawn to a canvas; a texture it can't read counts as white)
function avgOf(tex) {
    if (!tex || !tex.image) return null;
    if (texAvg.has(tex)) return texAvg.get(tex);
    let c = null;
    try {
        const cv2 = document.createElement('canvas'); cv2.width = cv2.height = 8;
        const x = cv2.getContext('2d', { willReadFrequently: true }); x.drawImage(tex.image, 0, 0, 8, 8);
        const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        if (n) c = new T.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, T.SRGBColorSpace);
    } catch { c = null; }
    texAvg.set(tex, c);
    return c;
}

// root: what breaks up (hidden by the caller); o: { dir: V3 (which way it's thrown, flat), color: the embers', low }
export function shatter(root, o = {}) {
    ensureMesh();
    root.updateMatrixWorld(true);
    const parts = [];
    let total = 0;
    root.traverse((m) => {
        if (!m.isMesh || m.isInstancedMesh || m.isBatchedMesh || !m.geometry || !m.geometry.attributes.position) return;
        for (let p = m.parent; p; p = p.parent) if (!p.visible && p !== root) return;
        if (!m.visible) return;
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        if (!mat || mat.transparent && mat.opacity < 0.5 || mat.blending === T.AdditiveBlending) return;
        const n = m.geometry.attributes.position.count;
        parts.push({ m, mat, n, avg: avgOf(mat.map) }); total += n;
    });
    if (!total) return;
    const want = Math.min(o.low ? 150 : 260, MAX - countLive());
    if (want <= 0) return;
    // the box round it: how big the cubes are, where its middle is
    const box = new T.Box3().setFromObject(root), size = box.getSize(new V3()), mid = box.getCenter(new V3());
    const h = Math.max(1, size.y), s0 = Math.max(0.16, h * 0.05);
    const dir = (o.dir || new V3(0, 0, 1)).clone().setY(0).normalize();
    const B = { t: 0, shards: [] };
    for (let i = 0; i < want; i++) {
        // a point on them, picked across every part by how many points it has
        let r = Math.random() * total, P = parts[0];
        for (const x of parts) { if (r < x.n) { P = x; break; } r -= x.n; }
        const vi = Math.floor(Math.random() * P.n);
        if (P.m.isSkinnedMesh && P.m.getVertexPosition) P.m.getVertexPosition(vi, pv); else pv.fromBufferAttribute(P.m.geometry.attributes.position, vi);
        pv.applyMatrix4(P.m.matrixWorld);
        // its colour: the vertex colour, the material's, the texture's
        cv.copy(P.mat.color || cv.setRGB(1, 1, 1));
        const ca = P.m.geometry.attributes.color;
        if (ca && P.mat.vertexColors) cv.multiply(new T.Color(ca.getX(vi), ca.getY(vi), ca.getZ(vi)));
        if (P.avg) cv.multiply(P.avg);
        const yN = (pv.y - box.min.y) / h;
        const out = sv.copy(pv).sub(mid).setY(0);
        const ol = out.length() || 1;
        const sp = 4 + Math.random() * 7;
        B.shards.push({
            p: pv.clone(), v: new V3(out.x / ol * sp * 0.6 + dir.x * (5 + Math.random() * 8), 3 + Math.random() * 9 + yN * 4, out.z / ol * sp * 0.6 + dir.z * (5 + Math.random() * 8)),
            r: new V3(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new V3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
            s: s0 * (0.55 + Math.random() * 0.9), c: cv.clone(),
            // top first: the break runs down them
            d: (1 - yN) * 0.38 + Math.random() * 0.06, life: 1.9 + Math.random() * 0.9,
        });
    }
    bursts.push(B);
    // the flash, the embers, the ring across the floor
    const base = new V3(mid.x, box.min.y, mid.z), col = o.color ?? 0x8ae8ff;
    FX.emberBurst(base, col, o.low ? 24 : 60, h);
    FX.slapBurst(new V3(mid.x, mid.y - 2.6, mid.z), col, 2.2);
    FX.ring(new V3(mid.x, FLOOR, mid.z), col, 5 + h * 0.7, 0.7);
    setTimeout(() => FX.ring(new V3(mid.x, FLOOR, mid.z), 0xffffff, 3 + h * 0.45, 0.5), 140);
}
const countLive = () => { let n = 0; for (const b of bursts) n += b.shards.length; return n; };
export const shattering = () => bursts.length > 0;

// every frame (main.js)
// at load: one piece drawn out of sight, so its shader is ready before anyone loses
export function shatterWarm() { ensureMesh(); mesh.setMatrixAt(0, m4.makeTranslation(0, -80, 0)); mesh.count = 1; mesh.visible = true; mesh.instanceMatrix.needsUpdate = true; }
export function updateShatter(dt) {
    if (!mesh) return;
    if (!bursts.length) { mesh.count = 0; mesh.visible = false; return; }
    let n = 0;
    for (let bi = bursts.length - 1; bi >= 0; bi--) {
        const B = bursts[bi];
        B.t += dt;
        let alive = 0;
        for (const S of B.shards) {
            const a = B.t - S.d;
            if (a > S.life) continue;
            alive++;
            if (a > 0) {
                S.v.y -= GRAV * dt;
                S.v.multiplyScalar(Math.exp(-dt * 0.6));
                S.p.addScaledVector(S.v, dt);
                const hs = S.s * 0.5;
                if (S.p.y < FLOOR + hs) { S.p.y = FLOOR + hs; if (S.v.y < 0) { S.v.y *= -0.32; S.v.x *= 0.7; S.v.z *= 0.7; S.w.multiplyScalar(0.6); } }
                S.r.addScaledVector(S.w, dt);
            }
            // white-hot as it breaks off, then its own colour; shrinking away at the end
            const k = a < 0 ? 0 : Math.min(1, a / 0.3), fade = a > S.life - 0.6 ? Math.max(0, (S.life - a) / 0.6) : 1;
            const sc = S.s * (a < 0 ? 1 : 0.85 + 0.15 * (1 - k)) * fade;
            e.set(S.r.x, S.r.y, S.r.z); q.setFromEuler(e);
            m4.compose(S.p, q, sv.set(sc, sc, sc));
            if (n < MAX) { mesh.setMatrixAt(n, m4); mesh.setColorAt(n, cv.copy(hot).lerp(S.c, a < 0 ? 0.3 : k)); n++; }
        }
        if (!alive) bursts.splice(bi, 1);
    }
    mesh.count = n; mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
