// The techno lobby (Green Valley's plaza at night): a dance floor of dark tiles under a neon grid that runs from cyan to magenta,
// rings pulsing out from the spawn, tiles lighting up to the beat; laser beams sweeping the floor from the terraces, searchlights
// swinging over the sky, holo rings turning over the spawn. All of it runs in the shaders off the shared clock (CU.uNow): nothing
// to update per frame, and nothing at all in its place on a world that isn't techno.
import { T } from './engine.js';
import { CU } from './clock.js';

const FLOOR_VS = `
varying vec2 vP; varying float vFog;
#include <fog_pars_vertex>
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xz;
    vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
}`;
const FLOOR_FS = `
uniform float uNow; uniform float uLow; uniform vec2 uSpawn; uniform vec3 uA; uniform vec3 uB; uniform vec3 uBase;
varying vec2 vP;
#include <fog_pars_fragment>
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
    float t = uNow, tile = 4.0;
    vec2 id = floor(vP / tile), f = fract(vP / tile);
    float d = length(vP - uSpawn);
    // the tiles: dark, each a touch different, a soft sheen toward its middle
    vec3 col = uBase * (0.85 + 0.3 * h21(id)) + vec3(0.03, 0.02, 0.06) * (1.0 - length(f - 0.5) * 1.4);
    // the colour of the light here: cyan to magenta, rolling out from the spawn
    float k = 0.5 + 0.5 * sin(d * 0.045 - t * 1.3 + vP.x * 0.02);
    vec3 neon = mix(uA, uB, k);
    // tiles lighting up to the beat (2 a second), fading out
    if (uLow < 0.5) {
        float beat = floor(t * 2.0), ph = fract(t * 2.0);
        float on = step(0.93, h21(id + beat * 0.37)) * (1.0 - ph);
        vec3 tc = mix(uA, uB, h21(id + 7.0 + beat));
        col += tc * on * 0.55;
    }
    // the grid lines, with a glow either side
    vec2 g = min(f, 1.0 - f) * tile;
    float line = min(g.x, g.y);
    col += neon * (smoothstep(0.12, 0.0, line) * 0.95 + smoothstep(0.7, 0.0, line) * 0.22);
    // rings pulsing out from the spawn
    float r = fract((d - t * 16.0) / 46.0);
    col += neon * (smoothstep(0.03, 0.0, abs(r - 0.5)) * 0.6) * smoothstep(140.0, 10.0, d);
    gl_FragColor = vec4(col, 1.0);
    #include <fog_fragment>
}`;
function mk(o) {
    const m = new T.ShaderMaterial({
        vertexShader: FLOOR_VS, fragmentShader: FLOOR_FS, fog: true,
        uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uLow: { value: o.low ? 1 : 0 }, uSpawn: { value: new T.Vector2(o.spawn.x, o.spawn.z) }, uA: { value: new T.Color(0x22e8ff) }, uB: { value: new T.Color(0xff2ad8) }, uBase: { value: new T.Color(0x14142e) } }]),
    });
    m.uniforms.uNow = CU.uNow; // the shared clock (merge would have copied it)
    return m;
}

// a beam of light: a long open cone, brightest at its root, fading along its length and toward its edges
const BEAM_VS = `
uniform vec3 uC; varying vec3 vC; varying float vL; varying float vE;
void main() {
    vL = uv.y;
    vec3 nn = normal; vec4 p = vec4(position, 1.0); vC = uC;
    #ifdef USE_INSTANCING
    nn = mat3(instanceMatrix) * nn; p = instanceMatrix * p;
    #endif
    #ifdef USE_INSTANCING_COLOR
    vC *= instanceColor;
    #endif
    vec3 n = normalize(normalMatrix * nn); vec4 mv = modelViewMatrix * p;
    vE = abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
}`;
const BEAM_FS = `
uniform float uA;
varying vec3 vC; varying float vL; varying float vE;
void main() { float a = uA * pow(vE, 1.6) * (1.0 - vL) * (1.0 - vL); gl_FragColor = vec4(vC * a, a); }`;
function beamMaterial(c, a) {
    return new T.ShaderMaterial({ vertexShader: BEAM_VS, fragmentShader: BEAM_FS, uniforms: { uC: { value: new T.Color(c) }, uA: { value: a } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
}

// rings turning over the spawn: dashes going round, two ways
const RING_FS = `
uniform float uNow; uniform vec3 uC; uniform float uDir; varying vec2 vUv2;
void main() {
    vec2 p = vUv2 - 0.5; float a = atan(p.y, p.x), r = length(p) * 2.0;
    float dash = step(0.45, fract(a * 6.0 / 6.2832 * 4.0 + uNow * 0.5 * uDir));
    float band = smoothstep(0.82, 0.86, r) * smoothstep(1.0, 0.95, r);
    float a2 = band * (0.35 + 0.65 * dash);
    gl_FragColor = vec4(uC * a2, a2);
}`;
const RING_VS = `varying vec2 vUv2; void main() { vUv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// o: { plaza: {x0,x1,z0,z1}, canyon: {x0,x1,z0,z1}, spawn: {x,z}, lasers: [[x, y, z, yaw]], low }
export function buildTechno(group, o) {
    const made = [], lights = [];
    const add = (m) => { group.add(m); made.push(m); return m; };
    // ----- the floor -----
    const fm = mk(o);
    for (const [r, y] of [[o.plaza, 0.01], [o.canyon, 0.025]]) {
        if (!r) continue;
        const g = new T.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2);
        const m = add(new T.Mesh(g, fm)); m.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2); m.renderOrder = 0;
    }
    // ----- lasers sweeping the floor -----
    const L = 150, beamG = new T.CylinderGeometry(0.05, 0.75, L, 10, 1, true).translate(0, L / 2, 0);
    const COLS = [0x22e8ff, 0xff2ad8, 0x7a4aff, 0x3aff8a, 0xffe23a];
    // (all of them in one draw)
    if (o.lasers && o.lasers.length) {
        const m = add(new T.InstancedMesh(beamG, beamMaterial(0xffffff, o.low ? 0.5 : 0.8), o.lasers.length)), d = new T.Object3D(), c = new T.Color();
        d.rotation.order = 'YXZ'; m.frustumCulled = false; m.renderOrder = 8;
        const aim = () => {
            const t = CU.uNow.value;
            o.lasers.forEach(([x, y, z, yaw], i) => {
                const ph = i * 1.7, sp = 0.35 + (i % 3) * 0.12;
                d.position.set(x, y, z);
                d.rotation.y = yaw + Math.sin(t * sp + ph) * 0.75; d.rotation.x = Math.PI / 2 + 0.22 + Math.sin(t * sp * 1.3 + ph * 2) * 0.12;
                d.updateMatrix(); m.setMatrixAt(i, d.matrix);
            });
            m.instanceMatrix.needsUpdate = true;
        };
        o.lasers.forEach((l, i) => m.setColorAt(i, c.setHex(COLS[i % COLS.length])));
        aim(); m.onBeforeRender = aim;
        lights.push(m);
    }
    // their glowing emitters, one draw for all of them
    if (o.lasers && o.lasers.length) {
        const em = add(new T.InstancedMesh(new T.SphereGeometry(0.55, 10, 8), new T.MeshBasicMaterial({ fog: false }), o.lasers.length)), q = new T.Matrix4(), c = new T.Color();
        o.lasers.forEach(([x, y, z], i) => { em.setMatrixAt(i, q.makeTranslation(x, y, z)); em.setColorAt(i, c.setHex(COLS[i % COLS.length])); });
        lights.push(em);
    }
    // ----- searchlights swinging over the sky, from behind the terraces -----
    if (!o.low) {
        const sG = new T.CylinderGeometry(0.6, 9, 420, 14, 1, true).translate(0, 210, 0);
        (o.search || []).forEach(([x, z], i) => {
            const m = add(new T.Mesh(sG, beamMaterial(i % 2 ? 0xff5ae8 : 0x5ae8ff, 0.16)));
            lights.push(m); m.position.set(x, 0, z); m.rotation.order = 'YXZ'; m.frustumCulled = false; m.renderOrder = 7;
            m.onBeforeRender = () => { const t = CU.uNow.value; m.rotation.y = i * 1.3 + t * 0.25 * (i % 2 ? 1 : -1); m.rotation.x = 0.32 + Math.sin(t * 0.4 + i) * 0.14; };
        });
    }
    // ----- holo rings over the spawn -----
    [[7.2, 0.14, 0x22e8ff, 1], [9.4, 0.15, 0xff2ad8, -1]].forEach(([R, y, c, dir]) => {
        const m = add(new T.Mesh(new T.PlaneGeometry(R * 2, R * 2).rotateX(-Math.PI / 2), new T.ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: { uNow: CU.uNow, uC: { value: new T.Color(c) }, uDir: { value: dir } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));
        m.position.set(o.spawn.x, y, o.spawn.z); m.renderOrder = 3; lights.push(m);
    });
    return {
        // the beams and rings: only from the valley and the first Stages
        setNear(on) { for (const m of lights) m.visible = on; },
        dispose() {
            const seen = new Set();
            for (const m of made) { group.remove(m); if (!seen.has(m.geometry)) { seen.add(m.geometry); m.geometry.dispose(); } if (!seen.has(m.material)) { seen.add(m.material); m.material.dispose(); } }
        },
    };
}
