// The HUD's icons, drawn: glossy cartoon art (SVG with gradients, a dark outline and a white shine), made once at load and set as CSS
// classes (.ic-spin, .ic-rebirth...). The menu never shows an emoji. Every belt, Pet and Egg has its picture made here too.
// (The Power fist and the Wins crown, which are on screen from the first frame, are drawn in index.html as the CSS classes .pc and .wc.)
const O = '#0e1438';
const svg = (body, defs) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><defs>${defs || ''}</defs>${body}</svg>`;
const grad = (id, stops, x2, y2) => `<linearGradient id='${id}' x1='0' y1='0' x2='${x2 ?? 0}' y2='${y2 ?? 1}'>${stops.map((c, i) => `<stop offset='${i / (stops.length - 1)}' stop-color='${c}'/>`).join('')}</linearGradient>`;
const shine = (cx, cy, rx, ry, rot) => `<ellipse cx='${cx}' cy='${cy}' rx='${rx}' ry='${ry}' fill='#fff' opacity='.5'${rot ? ` transform='rotate(${rot} ${cx} ${cy})'` : ''}/>`;
const f = (n) => +n.toFixed(2);
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const uri = (s) => 'data:image/svg+xml,' + encodeURIComponent(s.replace(/\s*\n\s*/g, ''));

function wheel() {
    const C = ['#e8343a', '#ffc42a', '#3a7aff', '#46ec50', '#ff7a1a', '#8a5aff', '#ff5a8a', '#2ae8d8'];
    let p = '';
    for (let i = 0; i < 8; i++) {
        const a0 = i / 8 * Math.PI * 2 - Math.PI / 2, a1 = (i + 1) / 8 * Math.PI * 2 - Math.PI / 2;
        p += `<path d='M32 34 L${f(32 + 25 * Math.cos(a0))} ${f(34 + 25 * Math.sin(a0))} A25 25 0 0 1 ${f(32 + 25 * Math.cos(a1))} ${f(34 + 25 * Math.sin(a1))} Z' fill='${C[i]}'/>`;
    }
    return svg(`<circle cx='32' cy='34' r='27' fill='${O}'/>${p}<circle cx='32' cy='34' r='25' fill='none' stroke='#fff' stroke-opacity='.35' stroke-width='2'/>
        ${shine(24, 22, 12, 6, -30)}<circle cx='32' cy='34' r='7' fill='url(#g)' stroke='${O}' stroke-width='3'/>
        <path d='M25 2 L39 2 L32 14 Z' fill='#ff3a4a' stroke='${O}' stroke-width='3' stroke-linejoin='round'/>`, grad('g', ['#fff6a0', '#ffb21e']));
}
// the boxing glove, drawn upright: a big rounded fist, the thumb folded along its side, the cuff at the wrist
const FIST_P = 'M17 46 C8 43 6 30 10 20 C14 9 26 3 37 5 C50 7 58 18 56 31 C55 39 52 44 50 46 Z';
const THUMB_P = 'M14 47 C4 45 2 33 8 27 C12 23 19 26 19 32 C19 38 21 42 25 46 Z';
const CUFF = (fill) => `<rect x='14' y='45' width='38' height='15' rx='4.5' fill='${fill}' stroke='${O}' stroke-width='4'/><path d='M15 51 H51' stroke='${O}' stroke-opacity='.28' stroke-width='2'/>`;
const glovePart = (fill) => `<path d='${FIST_P}' fill='${fill}'/><path d='${THUMB_P}' fill='${fill}'/>`;
const ICONS = {
    spin: wheel(),
    // rebirth: two arrows chasing each other round a gold star, on a blue orb
    rebirth: svg(`<circle cx='32' cy='32' r='27' fill='url(#b)' stroke='${O}' stroke-width='4'/>
        <path d='M17 30 A15 15 0 0 1 43 20' fill='none' stroke='#fff' stroke-width='6' stroke-linecap='round'/><path d='M38 13 L49 17 L42 27 Z' fill='#fff'/>
        <path d='M47 34 A15 15 0 0 1 21 44' fill='none' stroke='#fff' stroke-width='6' stroke-linecap='round'/><path d='M26 51 L15 47 L22 37 Z' fill='#fff'/>
        <path d='M32 24 L34.4 29.6 L40.4 30 L35.8 34 L37.2 40 L32 36.8 L26.8 40 L28.2 34 L23.6 30 L29.6 29.6 Z' fill='url(#y)' stroke='${O}' stroke-width='2' stroke-linejoin='round'/>
        ${shine(23, 16, 10, 5, -30)}`, grad('b', ['#8ae6ff', '#1f6fff']) + grad('y', ['#fff6a0', '#ffb21e'])),
    // a gift: a red box, a gold ribbon and bow
    gift: svg(`<path d='M20 16 C14 6 26 4 31 16 Z M44 16 C50 6 38 4 33 16 Z' fill='url(#y)' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'/>
        <rect x='10' y='29' width='44' height='30' rx='3' fill='url(#r)' stroke='${O}' stroke-width='4'/>
        <rect x='6' y='17' width='52' height='14' rx='3' fill='url(#r2)' stroke='${O}' stroke-width='4'/>
        <rect x='27' y='17' width='10' height='42' fill='url(#y)' stroke='${O}' stroke-width='3'/>
        ${shine(17, 22, 7, 2.5)}`, grad('r', ['#ff6a7a', '#d81a3a']) + grad('r2', ['#ff8a9a', '#ff2a4a']) + grad('y', ['#fff6a0', '#ffb21e'])),
    // worlds: a little globe
    world: svg(`<circle cx='32' cy='32' r='27' fill='url(#s)' stroke='${O}' stroke-width='4'/>
        <path d='M14 22 C20 16 28 18 30 24 C32 30 24 32 22 38 C20 44 13 40 11 34 C10 29 11 25 14 22 Z' fill='url(#l)'/>
        <path d='M36 12 C44 12 52 18 54 26 C50 30 44 26 40 30 C36 34 40 42 36 48 C32 46 31 38 34 32 C36 26 32 22 34 16 Z' fill='url(#l)'/>
        <path d='M26 50 C30 48 36 50 38 55 C33 58 28 57 24 55 Z' fill='url(#l)'/>
        ${shine(22, 17, 10, 5, -30)}`, grad('s', ['#7ae0ff', '#1f7fe8']) + grad('l', ['#9aff6a', '#3ac84a'])),
    // quests: a clipboard with a tick
    quest: svg(`<rect x='10' y='8' width='44' height='52' rx='5' fill='url(#w)' stroke='${O}' stroke-width='4'/>
        <rect x='16' y='16' width='32' height='38' rx='2' fill='#fffdf4' stroke='${O}' stroke-width='2.5'/>
        <rect x='22' y='4' width='20' height='10' rx='3' fill='url(#m)' stroke='${O}' stroke-width='3.5'/>
        <path d='M21 33 L28 40 L43 24' fill='none' stroke='#22c73a' stroke-width='6' stroke-linecap='round' stroke-linejoin='round'/>
        <path d='M22 47 L42 47' stroke='#c8c0d8' stroke-width='3' stroke-linecap='round'/>`, grad('w', ['#e8a868', '#a8602a']) + grad('m', ['#e0e4ee', '#8a90a8'])),
    // settings: a gear
    gear: svg(`<g fill='url(#m)' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x='26' y='3' width='12' height='16' rx='3' transform='rotate(${a} 32 32)'/>`).join('')}<circle cx='32' cy='32' r='20'/></g>
        <circle cx='32' cy='32' r='8' fill='#5a5070' stroke='${O}' stroke-width='3.5'/>${shine(25, 22, 7, 3.5, -30)}`, grad('m', ['#f0f2f8', '#8a90a8'])),
    // the shop: a red shopping bag with a gold star
    shop: svg(`<path d='M22 22 C22 8 42 8 42 22' fill='none' stroke='${O}' stroke-width='5' stroke-linecap='round'/>
        <path d='M10 20 L54 20 L50 60 L14 60 Z' fill='url(#p)' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>
        <path d='M32 29 L35 36 L42.5 36.6 L36.8 41.4 L38.6 48.8 L32 44.8 L25.4 48.8 L27.2 41.4 L21.5 36.6 L29 36 Z' fill='url(#y)' stroke='${O}' stroke-width='2.5' stroke-linejoin='round'/>
        ${shine(19, 28, 4, 7)}`, grad('p', ['#ff7a7a', '#d8182c']) + grad('y', ['#fff6a0', '#ffb21e'])),
    // the Belt Shop: a fighter's belt, its gold buckle and tails
    glove: svg(`<path d='M27 42 L21 61 L28.5 58.5 L32 43 Z M37 42 L43 61 L35.5 58.5 L32 43 Z' fill='url(#p)' stroke='${O}' stroke-width='3.2' stroke-linejoin='round'/>
        <rect x='3' y='22' width='58' height='19' rx='6' fill='url(#p)' stroke='${O}' stroke-width='4'/>
        <path d='M7 26.5 H57 M7 36.5 H57' stroke='#fff' stroke-width='2.6' stroke-linecap='round' opacity='.9'/>
        <rect x='22' y='16' width='20' height='31' rx='5' fill='url(#y)' stroke='${O}' stroke-width='4'/>
        <rect x='27.5' y='23' width='9' height='17' rx='2.5' fill='none' stroke='${O}' stroke-width='2.6'/>
        ${shine(10, 27, 3.5, 7, -90)}`, grad('p', ['#ff7a7a', '#d8182c']) + grad('y', ['#fff6a0', '#ffb21e'])),
    // Pets: a round little face with a smile and a pair of little red gloves
    pal: svg(`<circle cx='14' cy='18' r='8' fill='url(#g)' stroke='${O}' stroke-width='3.5'/><circle cx='50' cy='18' r='8' fill='url(#g)' stroke='${O}' stroke-width='3.5'/>
        <circle cx='32' cy='36' r='25' fill='url(#g)' stroke='${O}' stroke-width='4'/>
        <circle cx='22' cy='30' r='7' fill='#fff' stroke='${O}' stroke-width='2.5'/><circle cx='42' cy='30' r='7' fill='#fff' stroke='${O}' stroke-width='2.5'/><circle cx='23' cy='31' r='3.2' fill='${O}'/><circle cx='41' cy='31' r='3.2' fill='${O}'/>
        <ellipse cx='15' cy='42' rx='4' ry='2.6' fill='#ff7a8a' opacity='.7'/><ellipse cx='49' cy='42' rx='4' ry='2.6' fill='#ff7a8a' opacity='.7'/>
        <path d='M24 43 C28 49 36 49 40 43' fill='none' stroke='${O}' stroke-width='3.2' stroke-linecap='round'/>
        <circle cx='9' cy='54' r='7' fill='#e8343a' stroke='${O}' stroke-width='3'/><circle cx='55' cy='54' r='7' fill='#e8343a' stroke='${O}' stroke-width='3'/>
        ${shine(18, 18, 8, 3.5, -30)}`, grad('g', ['#a8ff7a', '#3ac84a'])),
    // Upgrades: a dumbbell
    work: svg(`<g transform='rotate(-35 32 32)'><rect x='16' y='27' width='32' height='10' rx='3' fill='url(#s)' stroke='${O}' stroke-width='3.5'/>
        <rect x='3' y='20' width='8' height='24' rx='3' fill='url(#s)' stroke='${O}' stroke-width='3.5'/><rect x='53' y='20' width='8' height='24' rx='3' fill='url(#s)' stroke='${O}' stroke-width='3.5'/>
        <rect x='9' y='11' width='12' height='42' rx='4.5' fill='url(#m)' stroke='${O}' stroke-width='3.5'/><rect x='43' y='11' width='12' height='42' rx='4.5' fill='url(#m)' stroke='${O}' stroke-width='3.5'/>
        <rect x='11.5' y='15' width='3' height='20' rx='1.5' fill='#fff' opacity='.55'/><rect x='45.5' y='15' width='3' height='20' rx='1.5' fill='#fff' opacity='.55'/></g>`, grad('m', ['#fff0a8', '#ff9a1e']) + grad('s', ['#e8ecf6', '#7a84a0'])),
    // Style: a swirl of colour
    style: svg(`<circle cx='32' cy='32' r='27' fill='url(#s)' stroke='${O}' stroke-width='4'/><path d='M32 12 C48 14 50 30 40 36 C32 40 24 34 28 28 C30 25 35 26 35 30' fill='none' stroke='#fff' stroke-width='5.5' stroke-linecap='round'/><path d='M14 40 C20 52 36 54 46 46' fill='none' stroke='#fff' stroke-opacity='.8' stroke-width='5' stroke-linecap='round'/>${shine(20, 18, 8, 3.5, -30)}`, '<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a5a"/><stop offset=".5" stop-color="#ffc42a"/><stop offset="1" stop-color="#3a7aff"/></linearGradient>'),
    // a Gem
    gem: svg(`<path d='M14 10 L50 10 L61 26 L32 58 L3 26 Z' fill='url(#g)' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>
        <path d='M3 26 L61 26 M14 10 L22 26 L32 58 L42 26 L50 10 M22 26 L32 10 L42 26' fill='none' stroke='#fff' stroke-opacity='.45' stroke-width='2'/>
        ${shine(20, 17, 6, 3, -20)}`, grad('g', ['#e8b8ff', '#9a4aff', '#6a1ad8'])),
    // Energy: a fat lightning bolt
    bolt: svg(`<path d='M38 3 L12 36 L29 36 L22 61 L52 24 L34 24 Z' fill='url(#y)' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>${shine(30, 16, 5, 2.4, -50)}`, grad('y', ['#fff6a0', '#ffd21e', '#ff9a1a'])),
    // Ascend: an arrow climbing out of a purple star
    ascend: svg(`<path d='M32 6 L39 22 L57 23 L43 35 L48 53 L32 43 L16 53 L21 35 L7 23 L25 22 Z' fill='url(#p)' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>
        <path d='M32 46 L32 22 M24 30 L32 21 L40 30' fill='none' stroke='#fff' stroke-width='5.5' stroke-linecap='round' stroke-linejoin='round'/>${shine(22, 20, 6, 3, -30)}`, grad('p', ['#f0c8ff', '#b45aff', '#6a1ad8'])),
    // Power: a purple flame
    flame: svg(`<path d='M32 3 C36 16 50 22 50 40 C50 52 42 61 32 61 C22 61 14 52 14 40 C14 30 20 24 24 18 C25 26 28 29 31 30 C30 20 30 12 32 3 Z' fill='url(#f)' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>
        <path d='M32 32 C35 40 42 42 42 49 C42 55 37 58 32 58 C27 58 22 55 22 49 C22 44 26 41 28 37 C29 41 31 42 32 42 Z' fill='#f4d8ff'/>${shine(24, 30, 4, 7, -20)}`, grad('f', ['#e0a8ff', '#9a3aff', '#5a10c8'])),
};
// a belt's picture for the Belt Shop: the strap in its colours, the edges and buckle in the other, its pattern, its glow
export function gloveSvg(G) {
    const c1 = hex(G.c1), c2 = hex(G.c2);
    let pat = '';
    if (G.pat === 1) for (const x of [10, 48]) pat += `<rect x='${x}' y='28' width='6' height='7' fill='${c2}'/>`;
    else if (G.pat === 2) for (const [x, y, r] of [[10, 31.5, 2.6], [16, 31.5, 2.2], [48, 31.5, 2.2], [54, 31.5, 2.6]]) pat += `<circle cx='${x}' cy='${y}' r='${r}' fill='${c2}'/>`;
    else if (G.pat === 3) pat = `<path d='M6 36 C9 30 11 36 14 29 C16 35 18 31 20 33 M44 33 C46 31 48 35 50 29 C53 36 55 30 58 36' fill='none' stroke='${c2}' stroke-width='2.6' stroke-linecap='round'/>`;
    else if (G.pat === 4) pat = `<path d='M6 32 C10 28 14 36 20 31 M44 31 C50 36 54 28 58 32' stroke='${c2}' stroke-width='3' fill='none' stroke-linecap='round'/>`;
    else if (G.pat === 5) for (const x of [8, 14, 46, 52]) pat += `<path d='M${x} 33 a3 3 0 0 0 6 0' fill='none' stroke='${c2}' stroke-width='2'/>`;
    else if (G.pat === 6) for (const [x, y] of [[12, 31.5], [52, 31.5]]) pat += `<path d='M${x} ${y - 4} L${x + 1.3} ${y - 1.3} L${x + 4} ${y} L${x + 1.3} ${y + 1.3} L${x} ${y + 4} L${x - 1.3} ${y + 1.3} L${x - 4} ${y} L${x - 1.3} ${y - 1.3} Z' fill='${c2}'/>`;
    const bodyDef = G.pat === 7
        ? "<linearGradient id='g' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#ff4a6a'/><stop offset='.25' stop-color='#ffb21e'/><stop offset='.5' stop-color='#46ec50'/><stop offset='.75' stop-color='#3ab4ff'/><stop offset='1' stop-color='#b45aff'/></linearGradient>"
        : grad('g', [c1, c1]);
    const glow = G.glow ? `<radialGradient id='h'><stop offset='.45' stop-color='${c2}' stop-opacity='${Math.min(1, 0.35 + G.glow * 0.65).toFixed(2)}'/><stop offset='1' stop-color='${c2}' stop-opacity='0'/></radialGradient><circle cx='32' cy='34' r='32' fill='url(#h)'/>` : '';
    return uri(svg(`${glow}<path d='M27 42 L21 61 L28.5 58.5 L32 43 Z M37 42 L43 61 L35.5 58.5 L32 43 Z' fill='url(#g)' stroke='${O}' stroke-width='3.2' stroke-linejoin='round'/>
        <rect x='3' y='22' width='58' height='19' rx='6' fill='url(#g)' stroke='${O}' stroke-width='4'/>
        <path d='M7 26.5 H57 M7 36.5 H57' stroke='${c2}' stroke-width='2.6' stroke-linecap='round' opacity='.9'/>${pat}
        <rect x='22' y='16' width='20' height='31' rx='5' fill='${c2}' stroke='${O}' stroke-width='4'/>
        <rect x='27.5' y='23' width='9' height='17' rx='2.5' fill='none' stroke='${O}' stroke-width='2.6'/>
        ${shine(10, 27, 3.5, 7, -90)}`, bodyDef));
}
// a Pet's picture: its colours, ears, horns, spikes and tail; every one wears a pair of little red boxing gloves
export function palSvg(a) {
    const c1 = hex(a.c1), c2 = hex(a.c2);
    let back = '', top = '';
    if (a.ear === 1) back += `<path d='M12 26 L10 4 L28 16 Z M52 26 L54 4 L36 16 Z' fill='${c1}' stroke='${O}' stroke-width='3' stroke-linejoin='round'/>`;
    else if (a.ear === 2) back += `<ellipse cx='8' cy='30' rx='7' ry='14' fill='${c2}' stroke='${O}' stroke-width='3'/><ellipse cx='56' cy='30' rx='7' ry='14' fill='${c2}' stroke='${O}' stroke-width='3'/>`;
    else if (a.ear === 3) back += `<ellipse cx='20' cy='10' rx='6' ry='14' fill='${c1}' stroke='${O}' stroke-width='3'/><ellipse cx='44' cy='10' rx='6' ry='14' fill='${c1}' stroke='${O}' stroke-width='3'/>`;
    if (a.horn === 1) top += `<path d='M28 16 L32 1 L36 16 Z' fill='${c2}' stroke='${O}' stroke-width='3' stroke-linejoin='round'/>`;
    else if (a.horn === 2) top += `<path d='M17 20 L13 5 L25 14 Z M47 20 L51 5 L39 14 Z' fill='${c2}' stroke='${O}' stroke-width='3' stroke-linejoin='round'/>`;
    if (a.spike) top += `<path d='M24 15 L27 7 L31 13 L35 7 L40 15 Z' fill='${c2}' stroke='${O}' stroke-width='2.5' stroke-linejoin='round'/>`;
    if (a.tail === 2) back += `<path d='M50 50 C60 52 62 40 58 36' fill='none' stroke='${O}' stroke-width='8' stroke-linecap='round'/><path d='M50 50 C60 52 62 40 58 36' fill='none' stroke='${c1}' stroke-width='4' stroke-linecap='round'/>`;
    else if (a.tail === 1) back += `<circle cx='56' cy='46' r='6' fill='${c2}' stroke='${O}' stroke-width='3'/>`;
    const glove = (x) => `<circle cx='${x}' cy='54' r='6.2' fill='#e8343a' stroke='${O}' stroke-width='2.6'/><rect x='${x - 3.6}' y='57.4' width='7.2' height='4.6' rx='1.6' fill='#fff' stroke='${O}' stroke-width='2'/>`;
    return uri(svg(`${back}${top}<ellipse cx='32' cy='36' rx='23' ry='21' fill='url(#g)' stroke='${O}' stroke-width='3.5'/><ellipse cx='32' cy='44' rx='14' ry='9' fill='${c2}'/>
        <circle cx='23' cy='30' r='6.6' fill='#fff' stroke='${O}' stroke-width='2'/><circle cx='41' cy='30' r='6.6' fill='#fff' stroke='${O}' stroke-width='2'/><circle cx='24' cy='31' r='3' fill='${O}'/><circle cx='40' cy='31' r='3' fill='${O}'/>
        <ellipse cx='14' cy='40' rx='3.6' ry='2.3' fill='#ff7a8a' opacity='.6'/><ellipse cx='50' cy='40' rx='3.6' ry='2.3' fill='#ff7a8a' opacity='.6'/>
        <path d='M26 42 C29 46.5 35 46.5 38 42' fill='none' stroke='${O}' stroke-width='3' stroke-linecap='round'/>${glove(14)}${glove(50)}
        ${shine(20, 21, 7, 3, -30)}`, grad('g', [c1, c1])));
}
// an Egg: its three colours, a zigzag band and a few spots
export function eggSvg(J) {
    const c1 = hex(J.c1), c2 = hex(J.c2), c3 = hex(J.c3), E = 'M32 3 C45 3 55 22 55 38 C55 52 45 61 32 61 C19 61 9 52 9 38 C9 22 19 3 32 3 Z';
    let zig = 'M0 26 ';
    for (let i = 0; i < 8; i++) zig += `L${i * 8 + 4} ${i % 2 ? 26 : 19} `;
    zig += 'L64 26 L64 36 ';
    for (let i = 7; i >= 0; i--) zig += `L${i * 8 + 4} ${i % 2 ? 36 : 29} `;
    zig += 'L0 36 Z';
    return uri(svg(`<clipPath id='c'><path d='${E}'/></clipPath><g clip-path='url(#c)'><rect x='0' y='0' width='64' height='64' fill='${c1}'/>
        <circle cx='26' cy='13' r='2.6' fill='${c3}'/><circle cx='37' cy='11' r='2.2' fill='${c3}'/><circle cx='32' cy='19' r='2' fill='${c3}'/>
        <path d='${zig}' fill='${c2}'/><rect x='0' y='45' width='64' height='8' fill='${c3}'/><circle cx='16' cy='49' r='1.8' fill='${c2}'/><circle cx='28' cy='49' r='1.8' fill='${c2}'/><circle cx='40' cy='49' r='1.8' fill='${c2}'/><circle cx='52' cy='49' r='1.8' fill='${c2}'/></g>
        <path d='${E}' fill='none' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>${shine(23, 17, 9, 4.5, -35)}`));
}
export function installIcons() {
    const st = document.createElement('style');
    st.textContent = Object.entries(ICONS).map(([k, s]) => `.ic-${k}{background-image:url("data:image/svg+xml,${encodeURIComponent(s.replace(/\s*\n\s*/g, ''))}")}`).join('\n');
    document.head.appendChild(st);
}
