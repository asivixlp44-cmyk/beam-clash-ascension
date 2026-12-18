// The Pets hopping after everyone: one model with every part on it (ears three ways, horns, tails, spikes), and each instance says
// which of them it has and in what colours. One draw for the whole crowd, the list rewritten once a frame (only the nearest characters
// get theirs). Their gloves hang out and wag in the vertex shader.
import { T, scene, selfLit } from './engine.js';
import { CU } from './clock.js';
import { merge } from './geo.js';
import { palById } from '../../shared/config.js';
import { getQuality } from './fx.js';

const m4 = new T.Matrix4(), q = new T.Quaternion(), vP = new T.Vector3(), vS = new T.Vector3(), UP = new T.Vector3(0, 1, 0), tc = new T.Color();
let mesh = null, aC2 = null, aShape = null, cap = 0, n = 0;
// what each part is
const P = { BODY: 0, BELLY: 1, WHITE: 2, DARK: 3, GLOVE: 4, EAR1: 5, EAR2: 6, EAR3: 7, HORN1: 8, HORN2: 9, TAIL1: 10, TAIL2: 11, SPIKE: 12, FOOT: 13 };
function part(kind, detail, s, at, rot) {
    const g = (detail < 0 ? new T.ConeGeometry(1, 2, 5, 1).toNonIndexed() : new T.IcosahedronGeometry(1, detail));
    if (detail >= 0) { const a = g.attributes.position, nn = g.attributes.normal; for (let i = 0; i < a.count; i++) { const l = Math.hypot(a.getX(i), a.getY(i), a.getZ(i)) || 1; nn.setXYZ(i, a.getX(i) / l, a.getY(i) / l, a.getZ(i) / l); } }
    g.scale(s[0], s[1], s[2]);
    if (rot) g.rotateX(rot[0] || 0).rotateZ(rot[1] || 0);
    g.translate(at[0], at[1], at[2]);
    const c = g.attributes.position.count, k = new Float32Array(c), piv = new Float32Array(c * 3);
    for (let i = 0; i < c; i++) { k[i] = kind; piv[i * 3] = at[0]; piv[i * 3 + 1] = at[1]; piv[i * 3 + 2] = at[2]; }
    g.setAttribute('aK', new T.BufferAttribute(k, 1));
    g.setAttribute('aPiv', new T.BufferAttribute(piv, 3));
    g.deleteAttribute('uv');
    return g;
}
function palGeo(low) {
    const b = low ? 1 : 2, parts = [
        part(P.BODY, b, [1, 0.96, 0.95], [0, 1, 0]),
        part(P.BELLY, 1, [0.7, 0.66, 0.42], [0, 0.82, 0.6]),
        part(P.FOOT, 0, [0.34, 0.2, 0.42], [-0.48, 0.14, 0.34]), part(P.FOOT, 0, [0.34, 0.2, 0.42], [0.48, 0.14, 0.34]),
        part(P.WHITE, 1, [0.31, 0.34, 0.2], [-0.38, 1.3, 0.76]), part(P.WHITE, 1, [0.31, 0.34, 0.2], [0.38, 1.3, 0.76]),
        part(P.DARK, 0, [0.16, 0.2, 0.09], [-0.36, 1.3, 0.93]), part(P.DARK, 0, [0.16, 0.2, 0.09], [0.36, 1.3, 0.93]),
        part(P.DARK, 0, [0.28, 0.14, 0.12], [0, 0.94, 0.9]),
        part(P.GLOVE, 1, [0.18, 0.3, 0.12], [0, 0.68, 1.02]),
        part(P.EAR1, -1, [0.28, 0.32, 0.18], [-0.62, 1.84, 0], [0, 0.32]), part(P.EAR1, -1, [0.28, 0.32, 0.18], [0.62, 1.84, 0], [0, -0.32]),
        part(P.EAR2, 0, [0.28, 0.5, 0.22], [-0.98, 1.3, 0], [0, -0.3]), part(P.EAR2, 0, [0.28, 0.5, 0.22], [0.98, 1.3, 0], [0, 0.3]),
        part(P.EAR3, 0, [0.2, 0.68, 0.16], [-0.42, 2.34, -0.06], [0, 0.14]), part(P.EAR3, 0, [0.2, 0.68, 0.16], [0.42, 2.34, -0.06], [0, -0.14]),
        part(P.HORN1, -1, [0.14, 0.36, 0.14], [0, 2.14, 0.22], [0.25, 0]),
        part(P.HORN2, -1, [0.13, 0.3, 0.13], [-0.42, 2.06, 0.1], [0, 0.3]), part(P.HORN2, -1, [0.13, 0.3, 0.13], [0.42, 2.06, 0.1], [0, -0.3]),
        part(P.TAIL1, 0, [0.28, 0.28, 0.28], [0, 0.84, -1]),
        part(P.TAIL2, 0, [0.17, 0.17, 0.72], [0, 1, -1.38], [-0.5, 0]),
        part(P.SPIKE, -1, [0.17, 0.26, 0.17], [0, 2.06, -0.2], [-0.2, 0]), part(P.SPIKE, -1, [0.17, 0.26, 0.17], [0, 1.74, -0.76], [-0.85, 0]), part(P.SPIKE, -1, [0.17, 0.26, 0.17], [0, 1.16, -1.06], [-1.4, 0]),
    ];
    return merge(parts);
}
function palMaterial() {
    const m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNow = CU.uNow;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aK; attribute vec3 aPiv; attribute vec3 aC2; attribute vec4 aShape; uniform float uNow; varying vec3 vPC;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
{
    float k = aK, on = 1.0;
    vec3 c = instanceColor;
    // its parts: what this one has
    if (k < 0.5) c = instanceColor;
    else if (k < 1.5) c = aC2;
    else if (k < 2.5) c = vec3(1.0);
    else if (k < 3.5) c = vec3(0.06, 0.05, 0.1);
    else if (k < 4.5) { c = vec3(1.0, 0.38, 0.52); float wag = sin(uNow * 9.0 + aShape.w) * 0.1; transformed.x += wag * max(0.0, aPiv.y + 0.3 - position.y) * 3.0; }
    else if (k < 5.5) on = step(0.5, aShape.x) * step(aShape.x, 1.5);
    else if (k < 6.5) { on = step(1.5, aShape.x) * step(aShape.x, 2.5); c = aC2; }
    else if (k < 7.5) on = step(2.5, aShape.x);
    else if (k < 8.5) { on = step(0.5, aShape.y) * step(aShape.y, 1.5); c = aC2; }
    else if (k < 9.5) { on = step(1.5, aShape.y); c = aC2; }
    else if (k < 10.5) { on = step(0.5, aShape.z) * step(aShape.z, 1.5); c = aC2; }
    else if (k < 11.5) { on = step(1.5, aShape.z); transformed.x += sin(uNow * 7.0 + aShape.w) * 0.22 * (aPiv.z - position.z + 0.6); }
    else if (k < 12.5) { on = fract(aShape.z * 10.0 + 0.01) > 0.5 ? 1.0 : 0.0; c = aC2; }
    else c = instanceColor * 0.72;
    if (on < 0.5) transformed = vec3(0.0, -4000.0, 0.0);
    vPC = c;
}`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPC;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vPC;');
    };
    m.customProgramCacheKey = () => 'tt-pal';
    return selfLit(m);
}
function build() {
    if (mesh) return;
    const low = getQuality() === 'low';
    cap = low ? 16 : 34;
    const g = palGeo(low);
    aC2 = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage);
    aShape = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aC2', aC2); g.setAttribute('aShape', aShape);
    mesh = new T.InstancedMesh(g, palMaterial(), cap);
    mesh.setColorAt(0, tc.set(0xffffff));
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.count = 0;
    scene.add(mesh);
}
export function beginPals() { build(); n = 0; }
// a Pet at (x, y, z), facing ry, squashed s (1 is round), size k
export function addPal(id, x, y, z, ry, s, k) {
    const a = palById[id];
    if (!a || n >= cap) return;
    const sz = (k || 1) * (0.72 + a.tier * 0.05);
    q.setFromAxisAngle(UP, ry);
    mesh.setMatrixAt(n, m4.compose(vP.set(x, y, z), q, vS.set(sz * (2 - s), sz * s, sz * (2 - s))));
    mesh.setColorAt(n, tc.set(a.c1));
    tc.set(a.c2); aC2.setXYZ(n, tc.r, tc.g, tc.b);
    // (the spike's in the tail's number: a tenth for yes)
    aShape.setXYZW(n, a.ear, a.horn, a.tail + (a.spike ? 0.06 : 0), a.tier * 1.3 + a.jb);
    n++;
}
export function endPals() {
    if (!mesh) return;
    mesh.count = n; mesh.visible = n > 0;
    if (n) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; aC2.needsUpdate = true; aShape.needsUpdate = true; }
}
export function palsWarm() { build(); n = 0; mesh.count = 1; mesh.setMatrixAt(0, m4.makeTranslation(0, -80, 0)); mesh.setColorAt(0, tc.set(0xffffff)); mesh.visible = true; mesh.instanceMatrix.needsUpdate = true; }

// A team following its owner: a state per Pet, hopping along behind in a line
export class Team {
    constructor() { this.ids = []; this.key = ''; this.st = []; }
    set(csv) {
        if (csv === this.key) return;
        this.key = csv;
        this.ids = csv ? csv.split(',').filter((id) => palById[id]).slice(0, 6) : [];
        while (this.st.length < this.ids.length) this.st.push({ x: 1e9, z: 0, h: 0, vy: 0, ry: 0, s: 1, sv: 0, p: Math.random() * 6, punch: 0 });
    }
    get size() { return this.ids.length; }
    // punch: they get excited when you punch, a hop on the spot
    update(dt, t, x, y, z, ry, punch) {
        const ids = this.ids;
        for (let i = 0; i < ids.length; i++) {
            const S = this.st[i], side = i % 2 ? 1 : -1, back = 3.8 + Math.floor(i / 2) * 2.4;
            const tx = x - Math.sin(ry) * back + Math.cos(ry) * side * 2.3, tz = z - Math.cos(ry) * back - Math.sin(ry) * side * 2.3;
            if (S.x > 1e8 || (S.x - tx) ** 2 + (S.z - tz) ** 2 > 3600) { S.x = tx; S.z = tz; S.h = 0; S.vy = 0; }
            const dx = tx - S.x, dz = tz - S.z, d = Math.hypot(dx, dz), moving = d > 1.2, sp = Math.min(46, d * 7);
            if (moving) { S.x += dx / d * sp * dt; S.z += dz / d * sp * dt; S.ry = Math.atan2(dx, dz); } else {
                // standing still: facing the same way as you
                let dr = (ry - S.ry) % 6.2832; if (dr > 3.1416) dr -= 6.2832; if (dr < -3.1416) dr += 6.2832;
                S.ry += dr * Math.min(1, dt * 3);
            }
            // hopping along when there's ground to cover, a little bounce on the spot now and then, and when you punch
            S.vy -= 70 * dt; S.h += S.vy * dt;
            if (S.h <= 0) { if (S.vy < -3) S.sv = -3.4; S.h = 0; S.vy = moving ? 15 : (punch || Math.sin(t * 0.8 + S.p) > 0.985) ? 9 : 0; }
            S.sv += (((1 - S.s) * 120) - S.sv * 11) * dt; S.s = Math.max(0.65, Math.min(1.3, S.s + S.sv * dt));
            addPal(ids[i], S.x, y + S.h + 0.05, S.z, S.ry, S.s);
        }
    }
}
