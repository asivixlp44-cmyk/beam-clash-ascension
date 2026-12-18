// The gloves (gripping gloves, the shape of a hand): every glove on screen is one instance of one small model in one draw. Two to a character, one on each hand, following
// the hand bones; a few more stand free (the shop's display, a sign). Matte (Lambert) like everything. The model is built here from a few
// low-poly pieces (a palm, curled fingers, a thumb, a cuff with its strap, a knuckle pad, metal studs) as a right glove and its mirror image; an instance
// picks its side, its colours, pattern, glow and studs, so a crowd of boxers costs a small upload and nothing else.
import { T, V3, scene, selfLit } from './engine.js';
import { CU } from './clock.js';
import { GLOVES } from '../../shared/config.js';
import { getQuality } from './fx.js';

const MAX_LOW = 48, MAX_MED = 96;
// How far the knuckles of a glove reach ahead of the character's middle when a jab is all the way out (studs; the wrist is about 3.0 out,
// the glove another 1.4): a bag or a wall should be about this far off for the punch to land
export const FIST_REACH = 4.4;

let mesh = null, cap = 0, used = 0, aA = null, aB = null, aC = null, aD = null;
const COLS = GLOVES.map((g) => ({ a: new T.Color(g.c1), b: new T.Color(g.c2) }));
// every hand wears the same plain grip gloves (the shop sells protein now): index HAND
export const HAND = -1;
const HAND_G = { size: 1, glow: 0, pat: 0, spikes: 0 }, HAND_C = { a: new T.Color(0x3a3f4a), b: new T.Color(0x1c1f26) };
const tm = new T.Matrix4(), tq = new T.Quaternion(), te = new T.Euler(), tv = new V3(), tc = new V3();

// ----- the model -----
// In studs: the wrist at the origin, +z along the forearm out to the knuckles; a right hand closed in a vertical fist: the thumb up
// (+y), the palm side toward +x, the back of the hand toward -x. Not a boxing mitt: a gripping glove, the shape of a hand (a palm, four
// curled fingers, a thumb wrapped over them), the right shape for a clenched fist. aPart picks the colour: 0 the hand and
// fingers, 1 thumb (both painted with the pattern), 2 cuff, 3 strap, 4 knuckle pad, 5 studs.
const FIST = { r: new V3(0.36, 0.5, 0.62), z: 0.68 };
function piece(geo, part, x, y, z, q) {
    if (q) geo.applyQuaternion(q);
    geo.translate(x, y, z);
    geo.setAttribute('aPart', new T.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(part), 1));
    return geo;
}
function box(part, sx, sy, sz, x, y, z, q) { return piece(new T.BoxGeometry(sx, sy, sz), part, x, y, z, q); }
// a right hand's pieces
function gloveSide(low) {
    const list = [], q = new T.Quaternion(), e = new T.Euler();
    // the cuff round the wrist and the strap where it meets the hand
    list.push(box(2, 0.86, 0.98, 0.5, 0, 0, 0.02));
    list.push(box(3, 0.92, 1.04, 0.14, 0, 0, 0.3));
    // the palm
    list.push(box(0, 0.66, 0.92, 0.62, 0, -0.02, 0.66));
    // four fingers, each in two bones: the first straight on from the knuckle, the rest curled back in toward the palm
    const fy = [0.33, 0.11, -0.11, -0.33];
    for (let i = 0; i < 4; i++) {
        const y = fy[i], short = i === 3 ? 0.04 : 0, long = i === 1 ? 0.03 : 0;
        list.push(box(0, 0.42, 0.205, 0.36 - short + long, -0.11, y, 1.12 - short / 2 + long / 2));
        if (!low) list.push(box(0, 0.34, 0.2, 0.3, 0.23, y, 1.08 - short));
    }
    if (low) list.push(box(0, 0.34, 0.84, 0.3, 0.23, -0.01, 1.06));
    // the thumb, laid across the front of the curled fingers
    list.push(box(1, 0.3, 0.26, 0.56, 0.22, 0.42, 0.8, q.setFromEuler(e.set(0.25, -0.35, 0))));
    // a padded strip across the back of the knuckles
    list.push(box(4, 0.12, 0.92, 0.34, -0.36, 0, 1.0));
    // studs on the knuckles, pointing ahead (drawn only by gloves that have them)
    for (const y of low ? [0.3, 0, -0.3] : fy) {
        const g = new T.ConeGeometry(0.08, 0.24, low ? 4 : 5).rotateX(Math.PI / 2);
        list.push(piece(g, 5, -0.13, y, 1.38));
    }
    return list;
}
// the right glove and the left (its mirror image: x flipped, triangles turned round) in one buffer; an instance draws the one it is
function gloveGeo(low) {
    const list = gloveSide(low);
    let nv = 0, ni = 0;
    for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(nv * 6), nor = new Float32Array(nv * 6), part = new Float32Array(nv * 2), side = new Float32Array(nv * 2), idx = new Uint16Array(ni * 2);
    let v = 0, i = 0;
    for (const g of list) {
        const p = g.attributes.position, nm = g.attributes.normal, c = p.count;
        for (let k = 0; k < c; k++) {
            for (let d = 0; d < 3; d++) {
                const sx = d === 0 ? -1 : 1;
                pos[(v + k) * 3 + d] = p.array[k * 3 + d]; pos[(nv + v + k) * 3 + d] = p.array[k * 3 + d] * sx;
                nor[(v + k) * 3 + d] = nm.array[k * 3 + d]; nor[(nv + v + k) * 3 + d] = nm.array[k * 3 + d] * sx;
            }
            part[v + k] = part[nv + v + k] = g.attributes.aPart.array[k];
            side[nv + v + k] = 1;
        }
        for (let k = 0; k < g.index.count; k += 3) {
            const a = g.index.array[k] + v, b = g.index.array[k + 1] + v, c2 = g.index.array[k + 2] + v;
            idx[i + k] = a; idx[i + k + 1] = b; idx[i + k + 2] = c2;
            idx[ni + i + k] = a + nv; idx[ni + i + k + 1] = c2 + nv; idx[ni + i + k + 2] = b + nv;
        }
        v += c; i += g.index.count;
    }
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('aPart', new T.BufferAttribute(part, 1));
    g.setAttribute('aSide', new T.BufferAttribute(side, 1));
    g.setIndex(new T.BufferAttribute(idx, 1));
    g.boundingSphere = new T.Sphere(new V3(), 1e6);
    g.userData.tris = ni * 2 / 3;
    return g;
}

// ----- the look: colours, the pattern painted on the fist and thumb, glow, in the shaders -----
function gloveMaterial(low) {
    const m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNow = CU.uNow;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute vec4 aD; attribute float aPart; attribute float aSide;
varying vec3 vC1; varying vec3 vC2; varying vec3 vP; varying float vGlow; varying float vPat; varying float vPart;
vec3 glRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float glOn = 1.0;`)
            .replace('#include <beginnormal_vertex>', `
// aD.w: the pattern, plus 8 for studs and 16 for a left glove. An instance draws only its own side's triangles (the rest collapse to a point)
float glPat = mod(aD.w, 8.0), glStuds = mod(floor(aD.w / 8.0), 2.0), glLeft = floor(aD.w / 16.0);
glOn = abs(aSide - glLeft) < 0.5 && (aPart < 4.5 || glStuds > 0.5) ? 1.0 : 0.0;
vC1 = aC.rgb; vC2 = aD.rgb; vGlow = aC.w; vPat = glPat; vPart = aPart; vP = position;
vec3 objectNormal = glRot(aB, normal);`)
            .replace('#include <begin_vertex>', 'vec3 transformed = aA.xyz + glRot(aB, position * aA.w) * glOn;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vC1; varying vec3 vC2; varying vec3 vP; varying float vGlow; varying float vPat; varying float vPart; uniform float uNow;
vec3 glHsv(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
float glHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float glPm = 0.0;`)
            .replace('#include <color_fragment>', `#include <color_fragment>
{
    vec3 c = vC1;
    if (vPart > 4.5) c = vec3(0.8, 0.82, 0.88);
    else if (vPart > 3.5) c = mix(vC2, vec3(0.08), 0.35);
    else if (vPart > 2.5) c = mix(vC2, vec3(1.0), 0.35);
    else if (vPart > 1.5) c = vC2;
    else {
        // the fist and thumb. L: along the glove (the wrist 0, the knuckles 1.5); a: round it
        float L = vP.z, a = atan(vP.y, vP.x), pm = 0.0;
        if (vPat < 0.5) { pm = 0.0; }
        else if (vPat < 1.5) { pm = smoothstep(0.56, 0.64, fract(L * 1.3 + 0.07 * sin(a * 3.0))); }
        else if (vPat < 2.5) { vec3 q = vP * 2.7; vec3 id = floor(q), f = fract(q) - 0.5; pm = (1.0 - smoothstep(0.2, 0.3, length(f))) * step(0.3, glHash(id)); }
        else if (vPat < 3.5) { float tg = 0.5 + 0.5 * sin(a * 3.0 + sin(a * 5.0) * 1.3 - uNow * 3.0); pm = 1.0 - smoothstep(0.1, 0.22, L - (0.4 + 0.8 * tg)); }
        else if (vPat < 4.5) { pm = smoothstep(0.38, 0.5, fract(a * 0.477 + L * 0.8)); }
        else if (vPat < 5.5) { vec3 f = fract(vP * 2.4) - 0.5; pm = smoothstep(0.34, 0.5, abs(f.x) + abs(f.y) + abs(f.z)); }
        if (vPat > 5.5 && vPat < 6.5) {
            vec3 q = vP * 2.8; vec3 id = floor(q), f = fract(q) - 0.5;
            pm = step(0.7, glHash(id)) * smoothstep(0.3, 0.05, length(f)) * (0.65 + 0.35 * sin(uNow * 4.0 + id.x * 2.0 + id.z));
            c = mix(mix(vC1, vC2, smoothstep(0.0, 1.5, L) * 0.55), vec3(1.0, 0.96, 0.8), pm);
        } else if (vPat > 6.5) { c = mix(glHsv(fract(L * 0.45 + a * 0.159 - uNow * 0.3)), vec3(1.0), 0.14); pm = 1.0; }
        else c = mix(vC1, vC2, pm);
        glPm = pm;
        // the palm side a little darker, the back of the hand catching the light
        c *= 0.78 + 0.22 * smoothstep(0.4, -0.4, vP.x);
    }
    diffuseColor.rgb = c;
}`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vGlow * (vPart < 1.5 ? 0.3 + 0.7 * glPm : 0.25) * (0.8 + 0.2 * sin(uNow * 5.0 + vP.z * 3.0));`);
    };
    m.customProgramCacheKey = () => 'pp-glove' + (low ? 'L' : '');
    return selfLit(m);
}

function build() {
    if (mesh) return;
    const low = getQuality() === 'low';
    cap = low ? MAX_LOW : MAX_MED;
    const g = gloveGeo(low), a = () => new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage);
    aA = a(); aB = a(); aC = a(); aD = a();
    g.setAttribute('aA', aA); g.setAttribute('aB', aB); g.setAttribute('aC', aC); g.setAttribute('aD', aD);
    g.instanceCount = 0;
    mesh = new T.Mesh(g, gloveMaterial(low));
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    scene.add(mesh);
}
// once a frame before any character is updated, and after every glove is in
export function beginGloves() { build(); used = 0; beginWeights(); }
export function endGloves() {
    endWeights();
    if (!mesh) return;
    mesh.geometry.instanceCount = used; mesh.visible = used > 0;
    if (used) for (const at of [aA, aB, aC, aD]) { at.clearUpdateRanges(); at.addUpdateRange(0, used * 4); at.needsUpdate = true; }
}
// (one drawn off-screen, so the shaders are compiled before the first frame that has gloves)
export function glovesWarm() { build(); used = 0; addGlove(0, -80, 0, 0, 0, HAND, 1, false); endGloves(); }

function put(x, y, z, q, gi, scale, left) {
    if (used >= cap) return;
    const G = gi === HAND ? HAND_G : GLOVES[gi] || GLOVES[0], C = gi === HAND ? HAND_C : COLS[gi] || COLS[0], u = used++;
    aA.setXYZW(u, x, y, z, G.size * scale);
    aB.setXYZW(u, q.x, q.y, q.z, q.w);
    aC.setXYZW(u, C.a.r, C.a.g, C.a.b, G.glow);
    aD.setXYZW(u, C.b.r, C.b.g, C.b.b, G.pat + (G.spikes ? 8 : 0) + (left ? 16 : 0));
}
// One glove standing free at (x, y, z), its knuckles toward yaw (round y: 0 is +z, a quarter turn is +x) and pitch (up positive), the
// thumb on top; scale on top of the pair's own size; mirror: a left glove
export function addGlove(x, y, z, yaw, pitch, gloveIdx, scale, mirror) {
    put(x, y, z, tq.setFromEuler(te.set(-(pitch || 0), yaw || 0, 0, 'YXZ')), gloveIdx, scale === undefined ? 1 : scale, !!mirror);
}

// ----- one character's pair -----
// (what turns the glove's own axes into the arm's at rest: knuckles down the arm, the palm toward +x, the thumb forward, as an arm hangs)
const BASIS = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new V3(1, 0, 0), new V3(0, 0, 1), new V3(0, -1, 0)));
const SIDE = ['L', 'R'];
const POP = 0.06;
// a lift: up in this long (quick, a heave), down in this long (lowered under control)
const LIFT_UP = 0.13, LIFT_DOWN = 0.24;

export class Fists {
    constructor() { this.stamp = -1e9; this.last = -1; }
    // a jab: side +1 the right arm, -1 the left; left out: the other one from last time. (t, the game's clock, is not needed: how long ago
    // it began is read off the wall clock, so k can be asked for at any moment)
    punch(t, side) { this.stamp = Fists.clock(); this.last = side === undefined ? -this.last : side < 0 ? -1 : 1; }
    // how far out the current jab is right now (0..1): out in about 60 ms (fast at first, a snap), back in about 130
    get k() {
        const e = Fists.clock() - this.stamp;
        if (e < 0 || e > LIFT_UP + LIFT_DOWN) return 0;
        if (e < LIFT_UP) { const x = e / LIFT_UP; return 1 - (1 - x) * (1 - x); }
        const x = (e - LIFT_UP) / LIFT_DOWN;
        return 1 - x * x * (3 - 2 * x);
    }
    // the arm of the current (or the last) jab
    get side() { return this.last; }
    // after char.update(): where each hand is (for anything held: the gloves themselves are gone, the hands are bare); far: nothing
    // rack: the weight rack they're training at (its barbell goes in their hands), or -1
    update(dt, t, char, gloveIdx, far, rack) {
        if (far || !char || char.root.visible === false) return;
        gloveIdx = HAND;
        const bl = char.blox, b = bl && bl.bones, k = this.k;
        if (b && b.Spine2 && b.ArmL2_leaf && b.ArmR2_leaf) {
            // (the matrices from the root down, so a character that moved this frame isn't a frame behind; then just the arms)
            b.Spine2.updateWorldMatrix(true, false);
            const shift = bl.handShift(), mw = bl.model.matrixWorld;
            for (const s of SIDE) {
                for (const n of ['_Offset', '1', '2', '2_leaf']) b['Arm' + s + n].updateWorldMatrix(false, false);
                const leaf = b['Arm' + s + '2_leaf'], left = s === 'L';
                tm.extractRotation(leaf.matrixWorld);
                tq.setFromRotationMatrix(tm).multiply(handRest(bl, leaf));
                tv.setFromMatrixPosition(leaf.matrixWorld);
                // (a wider shoulder or torso moves the skin of the arm and not its bones: the glove goes with the skin)
                if (shift) tv.addScaledVector(tc.set(mw.elements[0], mw.elements[1], mw.elements[2]), left ? shift : -shift);
                // (the fist that's punching swells a little as it goes: from behind, a punch going away is small)
                // (no gloves: the avatar's own bare hands; only the grip point, for anything held)
                gripPoint(left ? hL : hR, tv, tq, gloveIdx);
            }
            weightsFor(bl.holding, hL, hR, rack ?? -1);
            return;
        }
        // the stand-in body, until the Bloxity one arrives: a glove at the end of each arm (arms[0] the right one)
        const arms = char.body && char.body.userData.arms;
        if (!arms) return;
        char.root.updateMatrixWorld(true);
        for (let i = 0; i < 2; i++) {
            tm.extractRotation(arms[i].matrixWorld);
            tq.setFromRotationMatrix(tm).multiply(BASIS);
            tv.set(0, -2, 0).applyMatrix4(arms[i].matrixWorld);
            void k;
        }
    }
}
Fists.clock = () => performance.now() / 1000;
// the glove's frame on a hand bone: the bone's rest orientation undone, then the glove's axes laid on an arm hanging at rest (kept per rig)
function handRest(bl, leaf) {
    const c = bl.gloveRest || (bl.gloveRest = {});
    let q = c[leaf.name];
    if (!q) {
        q = c[leaf.name] = new T.Quaternion();
        const inv = bl.restInv[leaf.name];
        if (inv) { tm.copy(inv).invert(); tm.extractRotation(tm); q.setFromRotationMatrix(tm).invert(); }
        q.multiply(BASIS);
    }
    return q;
}

// ----- what the hands hold: a dumbbell in each, or one barbell across both (each kind one instanced draw) -----
const WMAX = 64, hL = { p: new V3(), q: new T.Quaternion() }, hR = { p: new V3(), q: new T.Quaternion() }, GRIP_AT = new V3(0.05, 0, 0.85);
let dumb = null, nDumb = 0;
const wm = new T.Matrix4(), wq = new T.Quaternion(), wv = new V3(), wy = new V3(0, 1, 0), ws = new V3(1, 1, 1);
// (in the glove's frame the closed fist wraps round a line along y through GRIP_AT: a handle goes there)
function gripPoint(h, pos, q, gi) { const G = gi === HAND ? HAND_G : GLOVES[gi] || GLOVES[0]; h.q.copy(q); h.p.copy(GRIP_AT).multiplyScalar(G.size || 1).applyQuaternion(q).add(pos); }
function ironGeo(handleLen, handleR, plates) {
    const parts = [new T.CylinderGeometry(handleR, handleR, handleLen, 8)];
    for (const [y, r, t] of plates) for (const sy of [-1, 1]) parts.push(new T.CylinderGeometry(r, r, t, 14).translate(0, sy * y, 0));
    // one buffer: the parts' triangles end to end
    let nv = 0, ni = 0;
    for (const g of parts) { nv += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint16Array(ni);
    let v = 0, i = 0;
    parts.forEach((g, k) => {
        const c = k === 0 ? [0.72, 0.74, 0.78] : [0.12, 0.13, 0.15];
        pos.set(g.attributes.position.array, v * 3); nor.set(g.attributes.normal.array, v * 3);
        for (let j = 0; j < g.attributes.position.count; j++) col.set(c, (v + j) * 3);
        for (let j = 0; j < g.index.count; j++) idx[i + j] = g.index.array[j] + v;
        v += g.attributes.position.count; i += g.index.count;
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(new T.BufferAttribute(idx, 1));
    return g;
}
function buildWeights() {
    if (dumb) return;
    const mat = selfLit(new T.MeshLambertMaterial({ vertexColors: true }));
    dumb = new T.InstancedMesh(ironGeo(1.7, 0.13, [[0.62, 0.5, 0.22], [0.82, 0.42, 0.18]]), mat, WMAX);
    dumb.frustumCulled = false; dumb.count = 0; dumb.castShadow = false; scene.add(dumb);
}
// kind 1: a dumbbell in each hand; 2: the barbell of rack 'rack' across both (it comes off that rack's hooks)
function weightsFor(kind, L, R, rack) {
    if (!kind) return;
    buildWeights();
    if (kind === 1) {
        for (const h of [L, R]) { if (nDumb >= WMAX) return; wm.compose(h.p, wq.setFromUnitVectors(wy, wv.set(0, 1, 0).applyQuaternion(h.q)), ws); dumb.setMatrixAt(nDumb++, wm); }
        return;
    }
    const rk = racks[rack] || racks[0];
    if (!rk) return;
    wv.subVectors(L.p, R.p);
    if (wv.lengthSq() < 1e-4) return;
    if (rack >= 0 && rack < rackUsed.length) rackUsed[rack] = 1;
    addBar(tc.addVectors(L.p, R.p).multiplyScalar(0.5), wq.setFromUnitVectors(wy, wv.normalize()), rk);
}

// ----- barbells: the ones resting on the weight racks and the ones being pressed, all in one draw. Each in its rack's colours (the big
// plates one, the small ones the other); while anyone trains at a rack its bar is off the hooks, in their hands -----
const BAR_LEN = 14;
let bars = null, nBars = 0, aCa = null, aCb = null, racks = [];
const rackUsed = new Uint8Array(32), bs = new V3(), ca = new T.Color(), cb = new T.Color();
function barbellGeo() {
    // (the bar along y; aPart 0 steel, 1 the big plates, 2 the small ones)
    const parts = [[new T.CylinderGeometry(0.12, 0.12, BAR_LEN, 8), 0]];
    for (const sy of [-1, 1]) {
        parts.push([new T.CylinderGeometry(1, 1, 0.38, 12).translate(0, sy * (BAR_LEN / 2 - 1.9), 0), 1]);
        parts.push([new T.CylinderGeometry(0.8, 0.8, 0.34, 12).translate(0, sy * (BAR_LEN / 2 - 1.45), 0), 2]);
        parts.push([new T.CylinderGeometry(0.22, 0.22, 0.3, 8).translate(0, sy * (BAR_LEN / 2 - 2.3), 0), 0]);
    }
    let nv = 0, ni = 0;
    for (const [g] of parts) { nv += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), part = new Float32Array(nv), idx = new Uint16Array(ni);
    let v = 0, i = 0;
    for (const [g, k] of parts) {
        pos.set(g.attributes.position.array, v * 3); nor.set(g.attributes.normal.array, v * 3);
        part.fill(k, v, v + g.attributes.position.count);
        for (let j = 0; j < g.index.count; j++) idx[i + j] = g.index.array[j] + v;
        v += g.attributes.position.count; i += g.index.count; g.dispose();
    }
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('aPart', new T.BufferAttribute(part, 1));
    g.setIndex(new T.BufferAttribute(idx, 1));
    return g;
}
function buildBars() {
    if (bars) return;
    const g = barbellGeo(), cap = 64;
    aCa = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage);
    aCb = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aCa', aCa); g.setAttribute('aCb', aCb);
    const m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec3 aCa; attribute vec3 aCb; varying vec3 vBarC;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBarC = aPart < 0.5 ? vec3(0.78, 0.8, 0.86) : aPart < 1.5 ? aCa : aCb;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBarC;')
            .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vBarC;');
    };
    m.customProgramCacheKey = () => 'cc-barbell';
    bars = new T.InstancedMesh(g, selfLit(m), cap);
    bars.frustumCulled = false; bars.count = 0; bars.castShadow = false;
    scene.add(bars);
}
function addBar(p, q, rk) {
    if (!bars || nBars >= 64) return;
    bars.setMatrixAt(nBars, wm.compose(p, q, bs.set(rk.pr, rk.len / BAR_LEN, rk.pr)));
    ca.setHex(rk.c); cb.setHex(rk.c2);
    aCa.setXYZ(nBars, ca.r, ca.g, ca.b); aCb.setXYZ(nBars, cb.r, cb.g, cb.b);
    nBars++;
}
// the world's racks (world.js): where each one's bar rests, how long it is, its plates' size and colours; [] when the world goes
export function setRacks(list) { racks = list || []; buildBars(); }
const qX = new T.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(1, 0, 0));
function endBars() {
    // the bars still on their hooks
    for (let i = 0; i < racks.length; i++) { if (!rackUsed[i]) { const r = racks[i]; addBar(tv.set(r.x, r.y, r.z), qX, r); } rackUsed[i] = 0; }
    if (!bars) return;
    bars.count = nBars; bars.visible = nBars > 0;
    if (nBars) { bars.instanceMatrix.needsUpdate = true; aCa.needsUpdate = true; aCb.needsUpdate = true; }
}
// one of each drawn off-screen, so their shader is compiled before the first lift
const W0 = { p: new V3(0, -60, 0), q: new T.Quaternion() }, W1 = { p: new V3(3, -60, 0), q: new T.Quaternion() };
export function weightsWarm() { buildWeights(); buildBars(); weightsFor(1, W0, W1); if (!racks.length) addBar(W0.p, W0.q, { pr: 1, len: BAR_LEN, c: 0xffffff, c2: 0xffffff }); else weightsFor(2, W0, W1, 0); }
// (with beginGloves / endGloves: once a frame)
export function beginWeights() { nDumb = 0; nBars = 0; }
export function endWeights() {
    endBars();
    if (!dumb) return;
    dumb.count = nDumb; dumb.visible = nDumb > 0;
    if (nDumb) dumb.instanceMatrix.needsUpdate = true;
}

// ----- the Belt Shop's next belt: one, turning out front of the shop's sign (a strap round, a buckle, its tails; recoloured when it changes) -----
let tub = null, tubIdx = -2;
export function shopTub(x, y, z, yaw, gi, scale) {
    if (!tub) {
        const m = (c) => selfLit(new T.MeshLambertMaterial({ color: c }));
        tub = new T.Group();
        const strap = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 0.9, 32, 1, true), m(0xffffff));
        strap.material.side = T.DoubleSide;
        const edge = new T.Mesh(new T.CylinderGeometry(1.64, 1.64, 0.16, 32, 1, true), m(0xffffff));
        const edge2 = edge.clone(); edge.position.y = 0.42; edge2.position.y = -0.42;
        const buckle = new T.Mesh(new T.BoxGeometry(1.25, 1.2, 0.3), m(0xffffff)); buckle.position.z = 1.66;
        const gem = new T.Mesh(new T.OctahedronGeometry(0.34), m(0xffffff)); gem.position.z = 1.86;
        const tailL = new T.Mesh(new T.BoxGeometry(0.5, 1.5, 0.12), m(0xffffff)); tailL.position.set(-0.45, -0.95, 1.6); tailL.rotation.z = 0.25;
        const tailR = tailL.clone(); tailR.position.x = 0.45; tailR.rotation.z = -0.25;
        tailR.material = tailL.material;
        tub.add(strap, edge, edge2, buckle, gem, tailL, tailR); tub.userData.parts = { strap, edge, buckle, gem, tail: tailL };
        edge2.material = edge.material;
        scene.add(tub);
    }
    if (gi !== tubIdx) {
        tubIdx = gi;
        const G = GLOVES[gi] || GLOVES[0], P = tub.userData.parts;
        P.strap.material.color.setHex(G.c1); P.tail.material.color.setHex(G.c1); P.edge.material.color.setHex(G.c2);
        P.buckle.material.color.setHex(0xffd23a); P.gem.material.color.setHex(G.c2);
        P.strap.material.emissive.setHex(G.c1).multiplyScalar((G.glow || 0) * 0.5); P.gem.material.emissive.setHex(G.c2).multiplyScalar(0.4 + (G.glow || 0) * 0.5);
    }
    tub.position.set(x, y, z); tub.rotation.set(0.25, yaw, 0); tub.scale.setScalar(scale * 1.6);
}
