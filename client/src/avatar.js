// Bloxity character system: the standard player.glb body with the player's equipped cosmetics and proportions, animated for running /
// jumping, emotes and this game's boxing (the guard stance and the jabs). Patterns follow the reference test game
// (bloxity.io/test-game.html) and the SDK docs.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, V3, selfLit } from './engine.js';
import { AvatarMotion, POSE_BONES } from './animator.js';
import * as BX from './bloxity.js';

// (from the environment Boxity tells the page: prod, stage or local)
const cdn = () => BX.env().staticUrl + '/avatars';
const apiBase = () => BX.env().apiUrl;
const TARGET_HEIGHT = 5.4; // studs, same as the blocky rig

const PART_MESH_NAMES = {
    head: 'default_head', arm_L: 'default_arm_L', arm_R: 'default_arm_R',
    leg_L: 'default_leg_L', leg_R: 'default_leg_R', torso: 'default_torso',
};
const PART_INFO = {
    head: { dir: 'head', suffix: '', key: 'headId' },
    arm_L: { dir: 'arms', suffix: '_L', key: 'armLId' },
    arm_R: { dir: 'arms', suffix: '_R', key: 'armRId' },
    leg_L: { dir: 'legs', suffix: '_L', key: 'legLId' },
    leg_R: { dir: 'legs', suffix: '_R', key: 'legRId' },
    torso: { dir: 'torso', suffix: '', key: 'torsoId' },
};
// The bone-attached slots besides the hat and the back, when the SDK can't say (it normally does: avatar.getAccessorySlots(), so a slot
// Boxity adds later shows up without a change here)
const FALLBACK_SLOTS = [
    { type: 'hair', field: 'hairId', bone: 'Neck1', origin: [0, 5.6, 0], inheritScale: true, dir: 'hats' },
    { type: 'mask', field: 'maskId', bone: 'Neck1', origin: [0, 5.6, 0], inheritScale: true, dir: 'hats' },
    { type: 'neck', field: 'neckId', bone: 'Spine2', origin: [0, 4.8, 0], inheritScale: true, dir: 'neck' },
    { type: 'chest', field: 'chestId', bone: 'Spine2', origin: [0, 3.6, 0], inheritScale: true, dir: 'chest' },
    { type: 'waist', field: 'waistId', bone: 'Spine1', origin: [0, 2.4, 0], inheritScale: true, dir: 'waist' },
    { type: 'hand', field: 'handId', bone: 'ArmL2_leaf', mirrorBone: 'ArmR2_leaf', origin: [0, 0, 0], inheritScale: false, dir: 'hand' },
    { type: 'shoes', field: 'shoesId', bone: 'LegL2_leaf', mirrorBone: 'LegR2_leaf', origin: [0, 0, 0], inheritScale: false, dir: 'shoes' },
];
const slotList = () => BX.accessorySlots() || FALLBACK_SLOTS;
const TORSO_BONES = new Set(['Spine1', 'Spine2']);
const AVATAR_KEYS = ['hatId', 'backId', 'skinId', 'headId', 'armLId', 'armRId', 'legLId', 'legRId', 'torsoId',
    'hairId', 'maskId', 'neckId', 'chestId', 'waistId', 'handId', 'shoesId', 'faceId', 'pantsId', 'shirtId', 'characterId'];

export const isEquipped = (id) => id !== undefined && id !== null && id !== '' && id !== '-1' && id !== 'undefined';

// Compact avatar description to sync to other players (only real ids)
export function packAvatar(av) {
    if (!av) return '';
    const e = {};
    for (const k of AVATAR_KEYS) if (isEquipped(av[k])) e[k] = String(av[k]).slice(0, 40);
    const p = {};
    const src = av.proportions || {};
    for (const k of ['height', 'shoulderWidth', 'armLength', 'legOffsetX', 'torsoScaleX', 'neckHeight', 'headScale']) {
        if (typeof src[k] === 'number' && Number.isFinite(src[k]) && src[k] !== 1) p[k] = Math.round(src[k] * 100) / 100;
    }
    return JSON.stringify({ e, p });
}
export function unpackAvatar(s) {
    // (what someone else sent: kept to sensible shapes, no giants)
    try {
        const o = JSON.parse(s), p = {};
        for (const [k, v] of Object.entries(o.p || {})) if (typeof v === 'number' && Number.isFinite(v)) p[k] = Math.min(1.6, Math.max(0.5, v));
        return { ...(o.e || {}), proportions: p };
    } catch (e) { return null; }
}
// Skin with face/shirt/pants drawn on (API route works for any player)
export function skinUrlFor(eq) {
    const extra = (isEquipped(eq.pantsId) ? `_pn${eq.pantsId}` : '') + (isEquipped(eq.shirtId) ? `_sh${eq.shirtId}` : '') + (isEquipped(eq.faceId) ? `_fc${eq.faceId}` : '');
    const skin = isEquipped(eq.skinId) ? eq.skinId : '0';
    return extra ? `${apiBase()}/v1/avatar/skin-texture/s${skin}${extra}.png` : `${cdn()}/skins/${skin}.png`;
}

// ----- shared asset caches -----
let basePromise = null;
export function loadBase() {
    if (!basePromise) basePromise = new Promise((res, rej) => new GLTFLoader().load(`${cdn()}/player.glb`, res, undefined, rej));
    return basePromise;
}
const texCache = new Map();
function pixelTexture(url, flipY) {
    const key = url + (flipY === false ? '|nf' : '');
    if (!texCache.has(key)) {
        texCache.set(key, new Promise((res) => new T.TextureLoader().load(url, (t) => {
            if (flipY === false) t.flipY = false;
            t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter; t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
            res(t);
        }, undefined, () => res(null))));
    }
    return texCache.get(key);
}
const objCache = new Map();
// an item from its CDN urls (what avatar.getAccessoryUrls gives)
function loadObjUrls(urls) {
    const key = urls.mesh;
    if (!objCache.has(key)) objCache.set(key, Promise.all([new Promise((res) => new OBJLoader().load(urls.mesh, res, undefined, () => res(null))), pixelTexture(urls.texture)]));
    return objCache.get(key).then(([obj, tex]) => {
        if (!obj) return null;
        const o = obj.clone(true);
        o.traverse((c) => { if (c.isMesh) { c.material = selfLit(new T.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: T.DoubleSide, forceSinglePass: true })); c.castShadow = true; } });
        return o;
    });
}
const partCache = new Map();
function loadPart(info, id) {
    const key = info.dir + '/' + id + info.suffix;
    if (!partCache.has(key)) {
        partCache.set(key, new Promise((res) => new GLTFLoader().load(`${cdn()}/parts/${info.dir}/${id}${info.suffix}.glb`, res, undefined, () => res(null))));
    }
    return partCache.get(key);
}

// A rigid part's geometry with every vertex bound to the bone the original part mostly follows
export function rigidToSkinned(geo, orig) {
    const g = geo.clone(), si = orig && orig.getAttribute('skinIndex'), sw = orig && orig.getAttribute('skinWeight');
    const weight = new Map();
    if (si && sw) for (let i = 0; i < si.count; i++) weight.set(si.getX(i), (weight.get(si.getX(i)) || 0) + sw.getX(i));
    let bone = 0, best = -1;
    for (const [b, w] of weight) if (w > best) { best = w; bone = b; }
    const n = g.attributes.position.count, idx = new Uint16Array(n * 4), w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { idx[i * 4] = bone; w[i * 4] = 1; }
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(w, 4));
    return g;
}

// A body part's geometry with only what it draws with, in fixed array types: parts from different
// files store joints and weights differently, and merging them needs them all alike
const GET = ['getX', 'getY', 'getZ', 'getW'];
function bodyPartGeo(g) {
    const n = g.attributes.position.count, out = new T.BufferGeometry();
    const put = (name, size, Arr, src, fill) => {
        const a = new Arr(n * size);
        if (src) for (let k = 0; k < size; k++) { const get = src[GET[k]].bind(src); for (let i = 0; i < n; i++) a[i * size + k] = get(i); }
        else for (let i = 0; i < n; i++) a.set(fill, i * size);
        out.setAttribute(name, new T.BufferAttribute(a, size));
    };
    if (!g.attributes.normal) { g = g.clone(); g.computeVertexNormals(); }
    put('position', 3, Float32Array, g.attributes.position);
    put('normal', 3, Float32Array, g.attributes.normal);
    put('uv', 2, Float32Array, g.attributes.uv, [0, 0]);
    put('skinIndex', 4, Uint16Array, g.attributes.skinIndex, [0, 0, 0, 0]);
    put('skinWeight', 4, Float32Array, g.attributes.skinWeight, [1, 0, 0, 0]);
    const idx = new Uint32Array(g.index ? g.index.count : n);
    for (let i = 0; i < idx.length; i++) idx[i] = g.index ? g.index.getX(i) : i;
    out.setIndex(new T.BufferAttribute(idx, 1));
    return out;
}

// Emote clip sampling (degrees, deltas over bind pose, smoothstep between keys)
function sampleTrack(keys, t) {
    if (!keys || !keys.length) return null;
    if (t <= keys[0][0]) return keys[0].slice(1);
    const last = keys[keys.length - 1];
    if (t >= last[0]) return last.slice(1);
    for (let i = 0; i < keys.length - 1; i++) {
        const a = keys[i], b = keys[i + 1];
        if (t >= a[0] && t <= b[0]) {
            let s = (t - a[0]) / (b[0] - a[0] || 1);
            s = s * s * (3 - 2 * s);
            return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * s);
        }
    }
    return null;
}

const DEG = Math.PI / 180;
const tq = new T.Quaternion(), te = new T.Euler(), tm = new T.Matrix4(), tm2 = new T.Matrix4(), tp = new V3(), tqq = new T.Quaternion(), ts = new V3();
const ONE = new V3(1, 1, 1);

// ----- boxing: the guard and the jabs, laid over the animation -----
// Both work in the torso's own frame (Spine2's: model units, +y up, +z forward, +x the character's left), so they follow the shoulders
// when they twist. Arms are posed by a two-bone solve (where the wrist goes, which way the elbow points) rather than by guessing angles.
const POSE_IDX = Object.fromEntries(POSE_BONES.map((n, i) => [n, i]));
const GUARD = { x: 1.0, y: 0.35, z: 1.45 };       // each wrist, in front of the cheek (x mirrored): the glove then covers the chin and cheek
// a jab ends a little toward the middle (a punch goes at what's in front, not along the shoulder); reach: how much of the arm's length it
// uses at full (1: straight); twist: how far the shoulders turn into it (radians); arc: how far out to the side and up the fist swings
// on its way (it reads from behind the character, where a punch straight away from you is hard to see); bob: the guard's bounce
// both hands out at chest height (in Spine2's frame), and how far a pull drags them apart (left from the fork; unused)
export const GRIP = { x: 2.5, y: 0.45, z: 2.7, pullX: 0.8, pullZ: -0.4 };
// the curl (wrist from by the thigh, y0/z0, up to in front of the shoulder, y1/z1) and the press (the shoulders, y0/z0, to overhead)
export const CURL = { x: 1.55, inX: -0.25, y0: -2.3, z0: 0.35, y1: 0.15, z1: 1.0 };
export const PRESS = { x: 2.1, y0: 0.6, z0: 1.0, y1: 3.4, z1: 0.35 };
export const JAB = { inward: 0.35, reach: 1, twist: 0.26, arcX: 0.75, arcY: 0.45, bob: 0 }; // (calm: no bounce in the guard)
// M <- M * T(p) * S * T(-p), for a symmetric 3x3 S (sxx, sxy, sxz, syy, syz, szz), on a column-major 4x4 at off: S applied in rest-pose
// space round the point p
// (worked out in two arrays kept for it: it runs for every bone of everyone, every frame)
const saS = new Float64Array(9), saC = new Float64Array(9);
function scaleAbout(m, off, p, sxx, sxy, sxz, syy, syz, szz) {
    const S = saS, c = saC;
    S[0] = sxx; S[1] = S[3] = sxy; S[2] = S[6] = sxz; S[4] = syy; S[5] = S[7] = syz; S[8] = szz;
    for (let j = 0; j < 3; j++) for (let r = 0; r < 3; r++) c[j * 3 + r] = m[off + j * 4 + r];
    // the shift that keeps p in place: p - S p
    const qx = p.x - (S[0] * p.x + S[3] * p.y + S[6] * p.z), qy = p.y - (S[1] * p.x + S[4] * p.y + S[7] * p.z), qz = p.z - (S[2] * p.x + S[5] * p.y + S[8] * p.z);
    for (let j = 0; j < 3; j++) for (let r = 0; r < 3; r++) m[off + j * 4 + r] = c[r] * S[j * 3] + c[3 + r] * S[j * 3 + 1] + c[6 + r] * S[j * 3 + 2];
    for (let r = 0; r < 3; r++) m[off + 12 + r] += c[r] * qx + c[3 + r] * qy + c[6 + r] * qz;
}
const smooth01 = (v) => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
const vS = new V3(), vT = new V3(), vD = new V3(), vP = new V3(), vE = new V3(), vU1 = new V3(), vU2 = new V3(), vAx = new V3(), vC = new V3(), vP2 = new V3();
const mT = new T.Matrix4(), qT = new T.Quaternion(), qT2 = new T.Quaternion(), qRp = new T.Quaternion(), qRpI = new T.Quaternion();
const qa1 = new T.Quaternion(), qb1 = new T.Quaternion();
// a rotation about the character's own axes (x pitch, y yaw, z roll) added to a bone's pose, as the run animation does it
function turn(av, name, x, y, z) {
    const b = av.motion.bind[POSE_IDX[name]];
    if (!b) return;
    qa1.setFromAxisAngle(b.x, x);
    if (y) qa1.premultiply(qb1.setFromAxisAngle(b.y, y));
    if (z) qa1.premultiply(qb1.setFromAxisAngle(b.z, z));
    b.bone.quaternion.premultiply(qa1);
}
// One arm solved to put its wrist at T (in Spine2's frame; pulled in if it's out of reach) with the elbow toward the pole, and laid
// over the bones with weight w (what the animation did with the arm fades out as w comes up)
function poseArm(A, k, T0, pole, w) {
    const L1 = A.L1 * k, L2 = A.L2 * k;
    vD.subVectors(T0, A.S);
    const dmax = (L1 + L2) * 0.999, dmin = Math.abs(L1 - L2) + 0.05;
    let d = vD.length();
    if (d < 1e-4) { vD.set(0, 0, 1); d = dmin; } else vD.divideScalar(d);
    d = Math.min(dmax, Math.max(dmin, d));
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    vP.copy(pole); vP.addScaledVector(vD, -vP.dot(vD));
    if (vP.lengthSq() < 1e-6) { vP.set(0, -1, 0); vP.addScaledVector(vD, -vP.dot(vD)); }
    vP.normalize();
    vE.copy(A.S).addScaledVector(vD, a).addScaledVector(vP, hh);
    vU1.subVectors(vE, A.S).divideScalar(L1);
    vU2.copy(A.S).addScaledVector(vD, d).sub(vE).divideScalar(L2);
    const flex = Math.acos(Math.max(-1, Math.min(1, vU1.dot(vU2))));
    // the shoulder carries the rest arm (hanging down, its elbow folding forward about -x) onto this upper arm and this fold axis
    vAx.crossVectors(vD, vP).negate();
    vC.crossVectors(vAx, vU1);
    mT.makeBasis(vAx, vU1, vC).multiply(A.restT);
    qT.setFromRotationMatrix(mT);
    qT2.copy(A.offQ).premultiply(qT);
    A.off.quaternion.slerp(qT2, w);
    A.a1.quaternion.slerp(A.a1Q, w);
    qT2.setFromAxisAngle(A.hinge, -flex).multiply(A.a2Q);
    A.a2.quaternion.slerp(qT2, w);
}

export const avatarStats = { created: 0, equips: 0, props: 0 };

export class BloxAvatar {
    // o: { character (a player's own uploaded character: its rig; then gltf is its GLB), base (player.glb, for a character's scale and
    // the accessories' rest placement) }
    constructor(gltf, o) {
        o = o || {};
        avatarStats.created++;
        this.root = new T.Group();
        const model = cloneSkinned(gltf.scene);
        this.model = model;
        this.character = o.character || null;
        this.partMeshes = {}; this.origGeos = {}; this.bones = {}; this.bind = {}; this.restInv = {};
        this.props = {}; this.eq = {}; this.items = {}; this.pairs = []; this.patched = new WeakSet();
        this.phase = 0; this.emote = null; this.emoteW = 0; this.disposed = false; this.kit = null; this.kitKey = ''; this.widenK = 1;
        let skeleton = null;
        model.traverse((c) => {
            if (c.isSkinnedMesh) {
                if (!skeleton) skeleton = c.skeleton;
                c.material = selfLit(new T.MeshLambertMaterial({ color: 0xffffff }));
                c.castShadow = true;
                c.frustumCulled = false;
                if (!this.character) for (const [slot, name] of Object.entries(PART_MESH_NAMES)) {
                    if (c.name.toLowerCase() === name.toLowerCase()) { this.partMeshes[slot] = c; this.origGeos[slot] = c.geometry; }
                }
            }
        });
        this.skeleton = skeleton;
        // Rest transforms in model space, captured before any pose/proportions/scale
        model.updateMatrixWorld(true);
        if (skeleton) {
            for (const bone of skeleton.bones) {
                const p = new V3(), q = new T.Quaternion(), s = new V3();
                bone.matrix.decompose(p, q, s);
                bone.position.copy(p); bone.quaternion.copy(q); bone.scale.copy(s);
                bone.matrixAutoUpdate = true;
                this.bones[bone.name] = bone;
                this.bind[bone.name] = { op: p, oq: q, os: s };
                this.restInv[bone.name] = bone.matrixWorld.clone().invert();
            }
            this.neckOffsetBindY = 0;
            skeleton.bones.forEach((b, i) => { if (b.name === 'Neck_Offset') this.neckOffsetBindY = skeleton.boneInverses[i].clone().invert().elements[13]; });
            this.patchSkeleton(model);
            // the top games' run / jump / land animation, bound in the rest pose
            this.motion = new AvatarMotion(this.bones, model, TARGET_HEIGHT);
            this.spec = {};
            this.arms = this.buildArms();
        }
        // the boxing poses: how far each is in (the guard, the leg bend, each arm's jab), and the arm length proportion
        this.gw = 0; this.cw = 0; this.ext = [0, 0]; this.armK = 1;
        // Normalise to the game's character height, feet on y = 0. Measuring a skinned model walks every vertex through its bones (over a
        // second on a slow PC), and every avatar is the same base model, so it is measured once and remembered. A custom character uses
        // player.glb's scale (both are 6.4-unit rigs, feet at y 0).
        const sizer = this.character && o.base ? o.base : gltf;
        if (!sizer.userData.restBox) sizer.userData.restBox = new T.Box3().setFromObject(sizer.scene);
        const box = sizer.userData.restBox;
        const h = box.getSize(new V3()).y || 1;
        this.baseScale = TARGET_HEIGHT / h;
        this.footOffset = -box.min.y * this.baseScale;
        model.scale.setScalar(this.baseScale);
        model.position.y = this.footOffset;
        this.root.add(model);
        if (this.character) {
            // its own texture, nothing else: no skin, no face / shirt / pants, no body parts, no proportions
            this.baseRest = restOf(o.base);
            this.skinReady = pixelTexture(this.character.textureUrl, false).then((tex) => {
                if (!tex || this.disposed) return;
                this.model.traverse((c) => { if (c.isSkinnedMesh && !c.userData.platformOutfit) { c.material.map = tex; c.material.needsUpdate = true; } });
            }).catch(() => {});
        } else this.buildBody();
    }

    // The six body parts drawn as one skinned mesh: one draw call, one shadow draw and one skeleton
    // update per player instead of six each (busy servers draw dozens of players). Rebuilt when a
    // part changes; a part that can't be merged leaves the parts drawn on their own as before.
    buildBody() {
        const parts = Object.values(this.partMeshes).filter(Boolean);
        if (!parts.length || !this.skeleton || this.disposed || this.kit) return;
        let g = null;
        try { g = mergeGeometries(parts.map((p) => bodyPartGeo(p.geometry)), false); } catch (e) { g = null; }
        if (!g) { for (const p of parts) p.visible = true; if (this.body) this.body.visible = false; return; }
        const first = parts[0];
        if (!this.body) {
            this.body = new T.SkinnedMesh(g, first.material);
            this.body.name = 'blox_body';
            this.body.castShadow = true;
            first.parent.add(this.body);
            this.body.bind(first.skeleton, first.bindMatrix);
        } else {
            this.body.geometry.dispose();
            this.body.geometry = g;
        }
        // a fixed sphere round the whole body in any pose (arms up included), so players off screen
        // or outside the shadow's reach are skipped and nothing re-measures the posed mesh
        g.computeBoundingBox();
        const bb = g.boundingBox, c = bb.getCenter(new V3()), r = bb.getSize(new V3()).length() * 0.75;
        this.body.boundingSphere = new T.Sphere(c, r);
        this.body.boundingBox = bb.clone().expandByScalar(r * 0.35);
        this.body.visible = true;
        for (const p of parts) p.visible = false;
    }

    // Shoulder width / torso width / leg spacing move vertices through the bone matrices (every skeleton on the rig, the character kit's
    // outfit included, each patched once)
    patchSkeleton(model) {
        const self = this;
        model.traverse((c) => {
            if (!c.isSkinnedMesh || this.patched.has(c.skeleton)) return;
            this.patched.add(c.skeleton);
            const skel = c.skeleton;
            const orig = skel.update.bind(skel);
            const bindPos = new Map();
            for (let i = 0; i < skel.bones.length; i++) bindPos.set(skel.bones[i].name, new V3().setFromMatrixPosition(skel.boneInverses[i].clone().invert()));
            const spine1X = bindPos.get('Spine1') ? bindPos.get('Spine1').x : 0;
            const above = new Set(['Spine2', 'ArmL_Offset', 'ArmL1', 'ArmL2', 'ArmR_Offset', 'ArmR1', 'ArmR2', 'Neck_Offset', 'Neck1']);
            // muscle: each limb bone thickens round its own length (in the rest pose, about its joint), the chest widens and deepens
            // round the spine and carries the arms out with it. Done on the skinning matrices, so nothing shears when a joint bends.
            const limb = {};
            for (const [b, nx] of [['ArmL1', 'ArmL2'], ['ArmL2', 'ArmL2_leaf'], ['ArmR1', 'ArmR2'], ['ArmR2', 'ArmR2_leaf'], ['LegL1', 'LegL2'], ['LegL2', 'LegL2_leaf'], ['LegR1', 'LegR2'], ['LegR2', 'LegR2_leaf']]) {
                const p0 = bindPos.get(b); if (!p0) continue;
                const p1 = bindPos.get(nx), d = p1 ? p1.clone().sub(p0) : new V3(0, -1, 0);
                if (d.lengthSq() < 1e-6) d.set(0, -1, 0);
                limb[b] = { p: p0, d: d.normalize(), leg: b.startsWith('Leg') };
            }
            const sp0 = bindPos.get('Spine1') || new V3(), armX = Math.abs((bindPos.get('ArmL_Offset') || bindPos.get('ArmL1') || new V3(1.5, 0, 0)).x - spine1X);
            self.armOutX = armX;
            skel.update = function () {
                orig();
                const p = self.props;
                const sw = p.shoulderWidth ?? 1, lox = p.legOffsetX ?? 1, tsx = p.torsoScaleX ?? 1;
                const bm = this.boneMatrices;
                const mk = self.character ? -1 : self.muscleK ?? -1;
                if (mk >= 0) {
                    const ak = 0.68 + 0.92 * mk, lk = 0.86 + 0.34 * mk, tk = 0.84 + 0.5 * mk, tz = 0.86 + 0.5 * mk;
                    for (let i = 0; i < this.bones.length; i++) {
                        const name = this.bones[i].name, off = i * 16, L = limb[name];
                        if (L) { const k = L.leg ? lk : ak, d = L.d; scaleAbout(bm, off, L.p, k + (1 - k) * d.x * d.x, (1 - k) * d.x * d.y, (1 - k) * d.x * d.z, k + (1 - k) * d.y * d.y, (1 - k) * d.y * d.z, k + (1 - k) * d.z * d.z); }
                        else if (name === 'Spine1' || name === 'Spine2') scaleAbout(bm, off, sp0, tk, 0, 0, 1, 0, tz);
                        if (name.startsWith('Arm')) { const bp = bindPos.get(name.startsWith('ArmL') ? 'ArmL_Offset' : 'ArmR_Offset'); if (bp) bm[off + 12] += Math.sign(bp.x - spine1X) * armX * (tk - 1) * 0.9; }
                    }
                }
                if (sw === 1 && lox === 1 && tsx === 1) return;
                for (let i = 0; i < this.bones.length; i++) {
                    const name = this.bones[i].name, off = i * 16;
                    if ((name === 'Spine1' || name === 'Spine2') && tsx !== 1) { bm[off] *= tsx; bm[off + 1] *= tsx; bm[off + 2] *= tsx; bm[off + 3] *= tsx; }
                    if (above.has(name) && tsx !== 1) { const bp = bindPos.get(name); if (bp) bm[off + 12] += (bp.x - spine1X) * (tsx - 1) * 0.8; }
                    if (sw !== 1 && name.startsWith('Arm')) { const r = bindPos.get(name.startsWith('ArmL') ? 'ArmL_Offset' : 'ArmR_Offset'); if (r) bm[off + 12] += r.x * (sw - 1) * 0.8; }
                    if (lox !== 1 && name.startsWith('Leg')) { const r = bindPos.get(name.startsWith('LegL') ? 'LegL_Offset' : 'LegR_Offset'); if (r) bm[off + 12] += r.x * (lox - 1) * 0.8; }
                }
            };
        });
    }

    // What the arm solve needs from the rig, read from its rest pose: each shoulder, the arm's two lengths and the axis its elbow folds
    // about. (null when this rig isn't built like the standard one: no guard or jab arms then, the rest still works.)
    buildArms() {
        const sp = this.bones.Spine2, inv = this.restInv.Spine2;
        if (!sp || !inv || !this.motion) return null;
        const at = (name) => (this.restInv[name] ? vS.setFromMatrixPosition(tm.copy(this.restInv[name]).invert()).clone() : null);
        const local = (name) => { const w = at(name); return w && w.applyMatrix4(inv); };
        const out = [];
        for (const side of ['L', 'R']) {
            const off = this.bones['Arm' + side + '_Offset'], a1 = this.bones['Arm' + side + '1'], a2 = this.bones['Arm' + side + '2'];
            const S = local('Arm' + side + '_Offset'), E = local('Arm' + side + '2'), H = local('Arm' + side + '2_leaf');
            const b2 = this.motion.bind[POSE_IDX['Arm' + side + '2']];
            if (!off || !a1 || !a2 || !S || !E || !H || !b2 || off.parent !== sp) return null;
            const u = E.clone().sub(S), L1 = u.length(), L2 = H.clone().sub(E).length();
            u.divideScalar(L1 || 1);
            // (hanging straight down, folding forward about -x)
            if (u.y > -0.95 || L1 < 0.1 || L2 < 0.1) return null;
            const restT = new T.Matrix4().makeBasis(new V3(-1, 0, 0), new V3(0, -1, 0), new V3(0, 0, 1)).transpose();
            out.push({ off, a1, a2, S, L1, L2, restT, hinge: b2.x.clone(), offQ: this.bind[off.name].oq.clone(), a1Q: this.bind[a1.name].oq.clone(), a2Q: this.bind[a2.name].oq.clone() });
        }
        return out;
    }

    // How far the skin of the arms sits sideways from their bones (a wider shoulder or torso moves the vertices, not the bones), in model
    // units: + toward the character's left (the right arm goes the other way)
    handShift() { const p = this.props; if (this.character) return 0; const mk = this.muscleK ?? -1, tk = mk >= 0 ? 0.84 + 0.5 * mk : 1; return 0.8 * (2 * ((p.shoulderWidth ?? 1) - 1) + 2 * ((p.torsoScaleX ?? 1) - 1)) + (this.armOutX || 0) * (tk - 1) * 0.9; }

    setProportions(p) { avatarStats.props++; this.props = this.character ? {} : { ...(p || {}) }; }

    // The platform character kit: when Boxity can dress this look, it draws the whole of it (the body shape and every item type,
    // including ones added later) on this rig, and the game stops drawing its own parts, skin and accessories. Proportions stay the
    // game's (applied here every frame).
    async tryKit(eq) {
        if (this.character || this.kit || this.disposed) return false;
        const key = BX.outfitKeyFor({ ...(eq || {}), proportions: this.props });
        if (!BX.canDress(key)) return false;
        const h = await BX.dress({ THREE: T, GLTFLoader, root: this.model, outfitKey: key, proportions: 'game' });
        if (!h) return false;
        if (this.disposed || this.kit) { h.dispose(); return false; }
        this.kit = h; this.kitKey = key;
        this.clearItems();
        this.patchSkeleton(this.model);
        return true;
    }
    dropKit() {
        if (!this.kit) return;
        try { this.kit.dispose(); } catch (e) { /* gone */ }
        this.kit = null; this.kitKey = '';
    }
    clearItems() {
        for (const k in this.items) for (const o of this.items[k] || []) o.parent && o.parent.remove(o);
        this.items = {};
        for (const p of this.pairs) p.obj.parent && p.obj.parent.remove(p.obj);
        this.pairs = [];
    }

    // Apply equipped cosmetics; only slots that changed are reloaded
    setEquipped(eq, skinUrl) {
        avatarStats.equips++;
        eq = eq || {};
        let prev = this.eq;
        this.eq = { ...eq };
        if (this.kit) {
            const key = BX.outfitKeyFor({ ...eq, proportions: this.props });
            if (key === this.kitKey) return;
            if (BX.canDress(key)) {
                this.kitKey = key;
                this.kit.update(key).then((ok) => { if (!ok && this.kit && !this.disposed) { this.dropKit(); this.setEquippedManual(this.eq, {}, skinUrl); } }).catch(() => {});
                return;
            }
            this.dropKit();
            prev = {};
        }
        this.setEquippedManual(eq, prev, skinUrl);
    }
    setEquippedManual(eq, prev, skinUrl) {
        if (!this.character) {
            const url = skinUrl || BX.skinUrlFor(eq) || skinUrlFor(eq);
            if (url !== this.skinUrl) {
                this.skinUrl = url;
                this.skinReady = pixelTexture(url, false).then((tex) => {
                    if (!tex || this.disposed || this.skinUrl !== url) return;
                    this.model.traverse((c) => { if (c.isSkinnedMesh && !c.userData.platformOutfit) { c.material.map = tex; c.material.needsUpdate = true; } });
                }).catch(() => {});
            }
            for (const [slot, info] of Object.entries(PART_INFO)) if (eq[info.key] !== prev[info.key]) this.swapPart(slot, eq[info.key]);
        }
        if (eq.hatId !== prev.hatId) this.attachItem('hatId', { bone: 'Neck1', origin: [0, 5.6, 0], inheritScale: true, dir: 'hats', hat: true }, eq.hatId);
        if (eq.backId !== prev.backId) this.attachItem('backId', { bone: 'Spine2', origin: [0, 4.2, 0], inheritScale: true, dir: 'back', back: true }, eq.backId);
        for (const slot of slotList()) if (eq[slot.field] !== prev[slot.field]) this.attachItem(slot.field, slot, eq[slot.field]);
    }

    swapPart(slot, id) {
        const target = this.partMeshes[slot];
        if (!target) return;
        // a skinned mesh caches its bounds from the geometry it had: recompute them for the new one
        const use = (geo) => { target.geometry = geo; target.boundingSphere = null; target.boundingBox = null; this.buildBody(); };
        if (!isEquipped(id)) { use(this.origGeos[slot]); return; }
        loadPart(PART_INFO[slot], id).then((gltf) => {
            if (!gltf || this.disposed || this.eq[PART_INFO[slot].key] !== id || this.kit) return;
            let sm = null, rm = null;
            gltf.scene.traverse((c) => { if (c.isSkinnedMesh && !sm) sm = c; else if (c.isMesh && !rm) rm = c; });
            // a part made as a plain mesh gets skinned to the bone its slot follows (a skinned mesh
            // without skin data breaks the renderer's bounds and sorting: the game would freeze)
            if (!sm) { if (rm) use(rigidToSkinned(rm.geometry, this.origGeos[slot])); return; }
            if (!sm.geometry.getAttribute('skinIndex') || !sm.geometry.getAttribute('skinWeight')) { use(rigidToSkinned(sm.geometry, this.origGeos[slot])); return; }
            const geo = sm.geometry.clone();
            if (this.skeleton && sm.skeleton) {
                const nameMap = new Map();
                this.skeleton.bones.forEach((b, i) => nameMap.set(b.name, i));
                const idx = new Map();
                sm.skeleton.bones.forEach((b, i) => { const ci = nameMap.get(b.name); if (ci !== undefined) idx.set(i, ci); });
                const si = geo.getAttribute('skinIndex');
                if (si) { for (let i = 0; i < si.array.length; i++) { const m = idx.get(si.array[i]); if (m !== undefined) si.array[i] = m; } si.needsUpdate = true; }
            }
            use(geo);
        });
    }

    // Where an item sits, relative to its bone. The regular avatar: restInverse(bone) x translate(origin) (a mirrored copy: x scale(-1, 1,
    // 1) first; a torso item widened with the torso). A custom character: the platform's fitted matrix for head and torso items
    // (characterAccessoryMatrix x the item's placement in player.glb), else its anchor scale x player.glb's rest placement.
    localFor(boneName, slot, mirrored) {
        const origin = slot.origin || [0, 0, 0], tr = new T.Matrix4().makeTranslation(origin[0], origin[1], origin[2]);
        if (this.character) {
            if (boneName === 'Neck1' || TORSO_BONES.has(boneName)) {
                const M = BX.characterAccessoryMatrix(this.character, boneName);
                if (M && M.length === 16) return new T.Matrix4().fromArray(M).multiply(tr);
            }
            const a = this.character.rig && this.character.rig.anchors && this.character.rig.anchors[boneName];
            const sc = Array.isArray(a) ? new T.Matrix4().makeScale(a[0] || 1, a[1] || 1, a[2] || 1) : new T.Matrix4().makeScale(+a || 1, +a || 1, +a || 1);
            const m = sc.multiply((this.baseRest && this.baseRest[boneName]) ? this.baseRest[boneName].clone() : new T.Matrix4());
            if (mirrored) m.multiply(new T.Matrix4().makeScale(-1, 1, 1));
            return m.multiply(tr);
        }
        if (slot.hat) return new T.Matrix4().makeTranslation(0, 0.8, 0);
        if (slot.back) return new T.Matrix4();
        const m = (this.restInv[boneName] || new T.Matrix4()).clone();
        const widen = TORSO_BONES.has(boneName) ? this.widenK : 1;
        if (mirrored || widen !== 1) m.multiply(new T.Matrix4().makeScale(mirrored ? -widen : widen, 1, 1));
        return m.multiply(tr);
    }
    // An item in a slot: under its bone (and a mirrored copy under mirrorBone), or following the bone's position and rotation only
    // (inheritScale false: hands, shoes)
    attachItem(field, slot, id) {
        for (const o of this.items[field] || []) o.parent && o.parent.remove(o);
        this.items[field] = null;
        this.pairs = this.pairs.filter((p) => { if (p.key === field) { p.obj.parent && p.obj.parent.remove(p.obj); return false; } return true; });
        if (!isEquipped(id) || this.kit) return;
        const urls = BX.accessoryUrls(field, id) || { mesh: `${cdn()}/items/${slot.dir}/${id}.obj`, texture: `${cdn()}/textures/${slot.dir}/${id}.png` };
        loadObjUrls(urls).then((o) => {
            if (!o || this.disposed || this.eq[field] !== id || this.kit) return;
            const sides = [[slot.bone, false]];
            if (slot.mirrorBone) sides.push([slot.mirrorBone, true]);
            const list = [];
            sides.forEach(([boneName, mirrored], i) => {
                const bone = this.bones[boneName];
                if (!bone) return;
                const obj = i ? o.clone(true) : o;
                obj.matrixAutoUpdate = false;
                const local = this.localFor(boneName, slot, mirrored);
                if (slot.inheritScale !== false) {
                    obj.matrix.copy(local);
                    obj.userData.slot = { boneName, slot, mirrored };
                    bone.add(obj);
                    list.push(obj);
                } else {
                    obj.visible = !this.far;
                    this.model.add(obj);
                    this.pairs.push({ key: field, obj, bone, local, side: mirrored ? -1 : 1, type: slot.type });
                }
            });
            this.items[field] = list;
            if (this.far) for (const x of list) x.visible = false;
        });
    }

    playEmote(clip) { this.emote = clip ? { clip, t: 0 } : null; }

    // Per-frame pose: bind pose + proportions, then the run / jump animation (animator.js), this game's own poses (sliding, climbing...)
    // faded in over it, or an emote. Boxing goes on last: st.pose 'guard' (a boxer's stance, kept up while the animation goes on under
    // it: walking in guard still walks), st.punch (0..1: how far the current jab is out) and st.punchSide (+1 the right arm, -1 the left)
    update(dt, st) {
        if (!this.skeleton) return;
        const p = this.props;
        const h = p.height ?? 1, al = p.armLength ?? 1, hs = p.headScale ?? 1, nh = p.neckHeight ?? 1;
        this.model.scale.set(this.baseScale, this.baseScale * h, this.baseScale);
        this.model.position.y = this.footOffset * h;
        if (st.moving && !st.air) this.emote = null; // moving cancels an emote
        if (st.punch > 0.02) { this.emote = null; this.emoteW = 0; } // and so does throwing a punch (at once)
        const guard = st.pose === 'guard' || st.pose === 'beam' || st.pose === 'charge', special = !!((st.pose && !guard) || st.ride), carry = !!st.carry && !special, hold = carry || !!((st.hold || st.slap) && st.pose !== 'climb');
        const breathe = Math.sin((st.t || 0) * 1.8) * 0.015;
        if (this.emote) { this.emote.t += dt; this.emoteW = Math.min(1, this.emoteW + dt / 0.1); }
        else this.emoteW = Math.max(0, this.emoteW - dt / 0.1);
        const clip = this.emote && this.emote.clip;
        const ct = clip ? (clip.loop ? this.emote.t % (clip.len || 1) : Math.min(this.emote.t, clip.len || 0)) : 0;
        if (clip && !clip.loop && this.emote.t > (clip.len || 0) + 0.2) this.emote = null;
        for (const name in this.bind) {
            const bone = this.bones[name], d = this.bind[name];
            bone.position.copy(d.op); bone.quaternion.copy(d.oq); bone.scale.copy(d.os);
            if (name.startsWith('Arm')) bone.scale.y = d.os.y * al;
            if (name === 'Neck_Offset') bone.position.y += (h - hs) * d.op.y + this.neckOffsetBindY * (nh - 1) * 0.8;
            if (name === 'Neck1') bone.scale.set(d.os.x * hs, d.os.y * (hs / h), d.os.z * hs);
            if (name === 'Spine2') { bone.scale.x = d.os.x * (1 + breathe); bone.position.y = d.op.y + breathe * 0.5; }
            let rx = 0, rz = 0;
            const ps = Math.sin((st.t || 0) * 14);
            if (st.pose === 'down') {
                // knocked flat (chars.js lays the body down on its back): arms and legs sprawled, a little struggling twitch
                const tt = st.t || 0, tw = Math.sin(tt * 11) * 0.12 + Math.sin(tt * 6.3) * 0.08, tw2 = Math.sin(tt * 9.2 + 1.3) * 0.12;
                if (name === 'LegL_Offset') { rx = -0.3 + tw; rz = 0.38; }
                if (name === 'LegR_Offset') { rx = -0.12 - tw2; rz = -0.38; }
                if (name === 'ArmL_Offset') { rx = -0.5 + tw * 1.5; rz = -1.3; }
                if (name === 'ArmR_Offset') { rx = -0.7 - tw2 * 1.5; rz = 1.3; }
                if (name === 'Neck1') rx = -0.3 + Math.sin(tt * 2.3) * 0.15;
            } else if (st.pose === 'slide') {
                if (name === 'LegL_Offset') rx = -1.45;
                if (name === 'LegR_Offset') rx = -1.25;
                if (name === 'ArmL_Offset') { rx = -0.4; rz = -0.5; }
                if (name === 'ArmR_Offset') { rx = 0.9; rz = 0.3; }
            } else if (st.pose === 'climb') {
                if (name === 'LegL_Offset') rx = -0.6 - ps * 0.5;
                if (name === 'LegR_Offset') rx = -0.6 + ps * 0.5;
                if (name === 'ArmL_Offset') rx = -2.6 + ps * 0.5;
                if (name === 'ArmR_Offset') rx = -2.6 - ps * 0.5;
            } else if (st.pose === 'swing') {
                if (name === 'ArmL_Offset' || name === 'ArmR_Offset') rx = -3.1;
                if (name === 'LegL_Offset' || name === 'LegR_Offset') rx = 0.15;
            } else if (st.pose === 'wallrun') {
                if (name === 'LegL_Offset') rx = ps * 1.1;
                if (name === 'LegR_Offset') rx = -ps * 1.1;
                if (name === 'ArmL_Offset') { rx = -0.6; rz = 1.2; }
                if (name === 'ArmR_Offset') { rx = -0.6; rz = -1.2; }
            } else if (st.pose === 'dash') {
                if (name === 'LegL_Offset') rx = 0.6;
                if (name === 'LegR_Offset') rx = -0.5;
                if (name === 'ArmL_Offset' || name === 'ArmR_Offset') rx = 1.2;
            } else if (st.pose === 'flip') {
                if (name === 'LegL_Offset' || name === 'LegR_Offset') rx = -1.6;
                if (name === 'ArmL_Offset') { rx = -1.2; rz = 0.3; }
                if (name === 'ArmR_Offset') { rx = -1.2; rz = -0.3; }
            } else if (st.pose === 'kart') {
                // Sat in a kart: legs out in front, both hands on the wheel (turning it with the steering:
                // st.steer + is right), the body leaning out of the turn and the head into it; st.bump
                // nods the body on a landing or a hit
                const sv = st.steer || 0, bump = st.bump || 0;
                if (name === 'LegL_Offset') { rx = -1.4; rz = 0.12; }
                if (name === 'LegR_Offset') { rx = -1.4; rz = -0.12; }
                if (name === 'ArmL_Offset') { rx = -1.02 - sv * 0.24; rz = -0.34 - sv * 0.06; }
                if (name === 'ArmR_Offset') { rx = -1.02 + sv * 0.24; rz = 0.34 - sv * 0.06; }
                if (name === 'Spine1') { rx = 0.06 + bump * 0.35; rz = sv * 0.13; }
                if (name === 'Neck1') { rx = -bump * 0.2; rz = -sv * 0.16; }
            } else if (st.ride) {
                // Astride a motorcycle / jetski: knees forward hugging the tank, hands on the handlebars. Optional: st.steer (+ is right: one
                // hand forward, the other back, the body leaning into it), st.rideLeg / st.rideArm (how far forward the legs and arms
                // reach, radians), st.rideLean (the body leaning forward)
                const sway = Math.sin((st.t || 0) * (st.moving ? 14 : 2)) * (st.moving ? 0.03 : 0.02), sv = st.steer || 0, lg = st.rideLeg ?? -1.15, ar = st.rideArm ?? -1.05;
                if (name === 'LegL_Offset') { rx = lg; rz = 0.22; }
                if (name === 'LegR_Offset') { rx = lg; rz = -0.22; }
                if (name === 'ArmL_Offset') { rx = ar + sway - sv * 0.2; rz = -0.12 - sv * 0.04; }
                if (name === 'ArmR_Offset') { rx = ar - sway + sv * 0.2; rz = 0.12 - sv * 0.04; }
                if (st.steer !== undefined || st.rideLean) {
                    if (name === 'Spine1') { rx = (st.rideLean || 0) * 0.6; rz = sv * 0.1; }
                    if (name === 'Neck1') { rx = -(st.rideLean || 0) * 0.5; rz = -sv * 0.12; }
                }
            }
            // holding a glove or tool out in front; st.slap (0..1) sweeps it across in a slap
            // carrying a Lucky Block: the right hand holds it out at your side (the reference's)
            if (carry && name === 'ArmR_Offset') { rx = -0.5 + Math.sin((st.t || 0) * 9) * (st.moving ? 0.05 : 0.015); rz = 0.18; }
            else if (name === 'ArmR_Offset' && hold) {
                const k = Math.sin((st.slap || 0) * Math.PI);
                rx = (st.aimRx ?? -1.4) - k * 0.3; rz = k * 1.1;
            }
            if (this.emoteW > 0 && clip && clip.tracks && clip.tracks[name]) {
                const v = sampleTrack(clip.tracks[name], ct);
                if (v) {
                    const w = this.emoteW;
                    bone.quaternion.multiply(tq.setFromEuler(te.set(v[0] * DEG * w, v[1] * DEG * w, v[2] * DEG * w, 'XYZ')));
                    rx *= 1 - w; rz *= 1 - w;
                }
            }
            // kept while it fades out again
            if (special || (hold && name === 'ArmR_Offset')) { const s = this.spec[name] || (this.spec[name] = [0, 0]); s[0] = rx; s[1] = rz; }
        }
        // muscle: st.mu (0..100, from Power) eases in; without one the body keeps its own shape
        if (st.mu === undefined || st.mu === null || st.mu < 0) this.muscleK = -1;
        else { const mt = st.mu / 100; this.muscleK = !(this.muscleK >= 0) ? mt : this.muscleK + (mt - this.muscleK) * Math.min(1, dt * 2.5); }
        this.motion.apply(this, dt, st, special, this.spec, hold, this.emoteW);
        this.box(dt, st, guard, h);
        // torso items widen with the torso (torsoScaleX moves vertices, not bones)
        const tsx = p.torsoScaleX ?? 1;
        if (tsx !== this.widenK && !this.character) {
            this.widenK = tsx;
            for (const k in this.items) for (const o of this.items[k] || []) { const u = o.userData.slot; if (u && TORSO_BONES.has(u.boneName)) o.matrix.copy(this.localFor(u.boneName, u.slot, u.mirrored)); }
        }
        // the renderer brings every matrix up to date anyway: only items that follow a bone (and a
        // held tool) need them right now
        if (!this.pairs.length && !hold) return;
        this.model.updateMatrixWorld(true);
        // Paired items (hands, shoes) follow their bone (position + rotation only) in model space; shoulder width / torso width / leg
        // spacing move the vertices, not the bones, so each copy moves sideways with them
        if (this.pairs.length) {
            const inv = tm.copy(this.model.matrixWorld).invert();
            const lox = p.legOffsetX ?? 1;
            const dxHand = this.handShift(), dxShoe = 0.8 * 0.6 * (lox - 1);
            for (const pr of this.pairs) {
                tm2.multiplyMatrices(inv, pr.bone.matrixWorld).decompose(tp, tqq, ts);
                if (!this.character) tp.x += pr.side * (pr.type === 'shoes' ? dxShoe : dxHand);
                pr.obj.matrix.compose(tp, tqq, ONE).multiply(pr.local);
            }
        }
    }

    // Fighting, laid over the animation. Each way fades in and out with its own weight so nothing pops:
    // - jabs (st.punch / st.punchSide: one arm at a time from a guard by the cheek, straight out ahead; the guard stays up a moment after);
    // - the stance at a Training Dummy (st.pose 'guard': the guard held, knees soft);
    // - a beam clash: 'charge' (both hands cupped at the hip, gathering it) and 'beam' (both arms straight out, the wrists together).
    box(dt, st, guard, hs) {
        const ext = this.ext, side = st.punchSide < 0 ? 0 : 1, pk = st.punch > 0 ? Math.min(1, st.punch) : 0;
        const beam = st.pose === 'beam', charge = st.pose === 'charge', stance = st.pose === 'guard';
        for (let i = 0; i < 2; i++) ext[i] = i === side ? pk : Math.max(0, ext[i] - dt / 0.16);
        this.liftAt = pk > 0.02 ? 0 : (this.liftAt || 0) + dt;
        const fight = !beam && !charge && (stance || this.liftAt < 1.0);
        this.gw = Math.max(0, Math.min(1, this.gw + (fight ? dt : -dt) / 0.14));
        this.bw = Math.max(0, Math.min(1, (this.bw || 0) + (beam || charge ? dt : -dt) / 0.16));
        this.chg = (this.chg || 0) + ((charge ? 1 : 0) - (this.chg || 0)) * Math.min(1, dt * 7);
        this.cw += (((stance || beam || charge) && !st.moving && !st.air ? 1 : 0) - this.cw) * Math.min(1, dt * 9);
        if (this.far || (this.gw <= 0 && this.bw <= 0 && this.cw < 0.002)) return;
        const em = 1 - this.emoteW, cw = this.cw * em, gw = smooth01(this.gw) * em, bw = smooth01(this.bw) * em, chg = this.chg;
        if (cw > 0.002) {
            // a wide, low stance: knees bent, one foot a little ahead
            const hip = 0.32 * cw, knee = 0.64 * cw;
            turn(this, 'LegL1', -hip - 0.12 * cw, 0, 0.1 * cw); turn(this, 'LegR1', -hip + 0.12 * cw, 0, -0.1 * cw);
            turn(this, 'LegL2', knee, 0, 0); turn(this, 'LegR2', knee, 0, 0);
            this.model.position.y -= (2.4 - 1.2 * (Math.cos(hip) + Math.cos(knee - hip))) * this.baseScale * hs;
        }
        // firing: the body leans into the beam; charging: the shoulders turn toward the hands at the hip
        if (bw > 0.002) { const lean = 0.14 * bw * (1 - chg), tw = 0.55 * bw * chg; turn(this, 'Spine1', lean, tw, 0); turn(this, 'Neck1', -lean * 0.7, -tw * 0.8, 0); }
        const up = Math.max(ext[0], ext[1]) * gw;
        if (up > 0.01) turn(this, 'Spine1', 0, (side ? -1 : 1) * JAB.twist * up, 0);
        const A = this.arms;
        if (!A) return;
        this.armK = (this.props.armLength ?? 1) * (this.props.armLength ?? 1);
        for (let i = 0; i < 2; i++) {
            const a = A[i], sd = i ? -1 : 1, e = smooth01(ext[i] * em), w = Math.max(gw, bw);
            if (w < 0.002) continue;
            const reach = (a.L1 + a.L2) * this.armK;
            // the guard, and the jab straight out from it toward the middle
            vT.set(sd * GUARD.x, GUARD.y, GUARD.z);
            vE.set(a.S.x * (1 - JAB.inward), a.S.y - 0.1, a.S.z + reach * 0.98);
            vT.lerp(vE, e);
            vP.set(sd * 0.7, -1, -0.5);
            if (bw > 0.002) {
                const wt = bw / Math.max(w, 1e-3);
                // firing: both wrists together straight ahead at the chest; charging: cupped together low at one hip
                vE.set(sd * 0.32, a.S.y - 0.25, a.S.z + reach * 0.93);
                vP2.set(-1.5 + sd * 0.32, -1.3, 0.35);
                vE.lerp(vP2, chg);
                vT.lerp(vE, wt);
                vP.lerp(vU1.set(sd * 1.2, -0.5, -0.3), wt);
            }
            poseArm(a, this.armK, vT, vP, w);
        }
    }
    // what the hands hold: nothing (the fists are bare; nothing is carried here)
    get holding() { return 0; }

    // far away: the body alone (hats, shoes and the like are draw calls nobody can see from there)
    setFar(on) {
        if (this.far === on) return;
        this.far = on;
        for (const k in this.items) for (const o of this.items[k] || []) o.visible = !on;
        for (const p of this.pairs) p.obj.visible = !on;
    }
    dispose() {
        this.disposed = true;
        this.dropKit();
        this.root.parent && this.root.parent.remove(this.root);
        this.model.traverse((c) => { if (c.material && c.isSkinnedMesh) c.material.dispose(); });
        if (this.body) this.body.geometry.dispose();
    }
}

// player.glb's rest placement of every bone (model space), for a custom character's accessories
function restOf(gltf) {
    if (!gltf) return {};
    if (gltf.userData.restInv) return gltf.userData.restInv;
    const out = {}, sc = gltf.scene;
    sc.updateMatrixWorld(true);
    const inv = sc.matrixWorld.clone().invert();
    sc.traverse((b) => { if (b.isBone && !out[b.name]) out[b.name] = inv.clone().multiply(b.matrixWorld).invert(); });
    gltf.userData.restInv = out;
    return out;
}
const charCache = new Map();
function loadCharacterGlb(url) {
    if (!charCache.has(url)) charCache.set(url, new Promise((res) => new GLTFLoader().load(url, res, undefined, () => res(null))));
    return charCache.get(url);
}
// whose character an avatar was built for ('': the regular body)
export const characterIdOf = (av) => (av && isEquipped(av.characterId) && /^[a-fd]{24}$/i.test(String(av.characterId)) ? String(av.characterId) : '');

// Creates an avatar, or resolves null when player.glb can't be loaded (then the game keeps the blocky rig). A player wearing their own
// uploaded character gets it (its GLB in place of player.glb, the same bones, so every animation plays on it); when the platform's
// character kit can dress the look, it does (after the regular look is up, so nobody waits on it)
export async function createAvatar(av, skinUrl) {
    let gltf;
    try { gltf = await loadBase(); } catch (e) { return null; }
    if (characterIdOf(av)) {
        const ch = await BX.characterFor(av);
        const cg = ch && ch.glbUrl ? await loadCharacterGlb(ch.glbUrl) : null;
        if (cg) {
            const a = new BloxAvatar(cg, { character: ch, base: gltf });
            a.charId = characterIdOf(av);
            a.setEquipped(av, null);
            await Promise.race([a.skinReady || Promise.resolve(), new Promise((r) => setTimeout(r, 4000))]);
            return a;
        }
    }
    const a = new BloxAvatar(gltf);
    a.charId = '';
    if (av) { a.setProportions(av.proportions); a.setEquipped(av, skinUrl); } else a.setEquipped({}, null);
    // shown only once its skin is on (no blank white body for the first moments)
    await Promise.race([a.skinReady || Promise.resolve(), new Promise((r) => setTimeout(r, 4000))]);
    if (av) a.tryKit(av).catch(() => {});
    return a;
}
