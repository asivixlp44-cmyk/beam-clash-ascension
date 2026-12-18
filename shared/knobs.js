// Boxity events: what an event may change in this game (its "knobs"), each with a range the game handles at every value.
// Boxity plans and runs every event (dates, names, the Events card, the countdown, the banner in the game) and only sets
// these values; the game never knows which event is on and draws no event UI of its own. Spec: docs.bloxity.io/#game-events
// KEYS ARE PERMANENT once declared: never rename or reuse one. (The list was agreed with the developer on 2026-12-17.)
export const KNOBS = [
    // ----- rewards (every reward earned in play goes through the server's reward helpers, multiplied by these) -----
    { key: 'winsMultiplier', kind: 'multiplier', group: 'reward', role: 'coins', label: 'Wins',
        describe: 'Multiplies the Wins a player earns: beating bosses in beam clashes, quests, gifts and daily rewards.', min: 1, max: 3, step: 0.5, default: 1, tags: ['generous', 'any', 'weekend'], visible: true },
    { key: 'powerMultiplier', kind: 'multiplier', group: 'reward', role: 'xp', label: 'Power',
        describe: 'Multiplies the Power a player earns from every blast and reward; Power fills the Level bar and wins beam clashes.', min: 1, max: 3, step: 0.5, default: 1, tags: ['generous', 'any', 'weekend'], visible: true },
    { key: 'essenceMultiplier', kind: 'multiplier', group: 'reward', label: 'Essence',
        describe: 'Multiplies the Essence a player gets when they Ascend (the purple currency: every Essence is +20% Power for good).', min: 1, max: 3, step: 0.5, default: 1, tags: ['generous', 'any', 'weekend'], visible: true },
    // ----- look -----
    { key: 'skyColor', kind: 'color', group: 'look', role: 'skyColor', label: 'Sky',
        describe: 'The colour of the sky overhead; the horizon is a paler shade of it.', default: '#5fb8ff', tags: ['any', 'festive', 'winter', 'christmas', 'halloween', 'spring'] },
    { key: 'fogColor', kind: 'color', group: 'look', role: 'fogColor', label: 'Haze',
        describe: 'The colour of the haze in the distance.', default: '#cfe8ff', tags: ['any', 'festive', 'winter', 'halloween'] },
    { key: 'fogDensity', kind: 'number', group: 'look', role: 'fogDensity', label: 'Fog',
        describe: 'How thick the fog is: 0 is the normal clear view, 1 is a thick fog that hides the far Stages.', min: 0, max: 1, step: 0.1, default: 0, tags: ['spooky', 'cozy', 'halloween', 'autumn', 'winter'] },
    { key: 'lightTint', kind: 'color', group: 'look', role: 'lightTint', label: 'Light colour',
        describe: 'Tints the sunlight; white leaves it as it is.', default: '#ffffff', tags: ['any', 'festive', 'cozy', 'halloween'] },
    { key: 'lightIntensity', kind: 'number', group: 'look', role: 'lightIntensity', label: 'Brightness',
        describe: 'How bright the light is: below 1 darker, above 1 brighter.', min: 0.4, max: 1.4, step: 0.1, default: 1, tags: ['spooky', 'cozy', 'any'] },
    { key: 'weather', kind: 'choice', group: 'look', role: 'weather', label: 'Weather',
        describe: 'Particles drifting over the whole game.', choices: ['none', 'snow', 'rain', 'leaves', 'confetti', 'petals', 'embers'], default: 'none', tags: ['festive', 'cozy', 'winter', 'christmas', 'autumn', 'spring', 'new_year'] },
    { key: 'timeOfDay', kind: 'choice', group: 'look', role: 'timeOfDay', label: 'Time of day',
        describe: 'Daytime, a warm sunset, or a starry night sky.', choices: ['day', 'sunset', 'night'], default: 'day', tags: ['cozy', 'spooky', 'halloween', 'new_year', 'any'] },
    // ----- rules -----
    { key: 'moveSpeed', kind: 'number', group: 'rules', role: 'moveSpeed', label: 'Run speed',
        describe: 'How fast players run, in the valley and up the Stages.', min: 0.8, max: 1.5, step: 0.1, default: 1, tags: ['chaotic', 'easier', 'any', 'weekend'], visible: true },
    { key: 'jumpPower', kind: 'number', group: 'rules', role: 'jumpPower', label: 'Jump',
        describe: 'How high players jump.', min: 0.8, max: 1.5, step: 0.1, default: 1, tags: ['chaotic', 'any'], visible: true },
    { key: 'gravity', kind: 'number', group: 'rules', role: 'gravity', label: 'Gravity',
        describe: 'How strongly players fall; lower feels floaty.', min: 0.5, max: 1, step: 0.1, default: 1, tags: ['chaotic', 'any'], visible: true },
    { key: 'bossStrength', kind: 'number', group: 'rules', label: 'Boss strength',
        describe: 'How hard every boss pushes back in a beam clash: 1 normal, 0.5 half as hard (easier clashes), 1.5 tougher clashes.', min: 0.5, max: 1.5, step: 0.1, default: 1, tags: ['easier', 'harder', 'competitive', 'any', 'weekend'], visible: true },
    // ----- spawn -----
    { key: 'eggLuck', kind: 'multiplier', group: 'spawn', label: 'Egg luck',
        describe: 'Makes the rarer Pets likelier when hatching an Egg (1 normal, 3 much luckier: a Legendary is then 9 times likelier).', min: 1, max: 3, step: 0.5, default: 1, tags: ['generous', 'any', 'weekend', 'festive'], visible: true },
];

export const KNOB_DEFAULTS = Object.fromEntries(KNOBS.map((k) => [k.key, k.default]));
const BY_KEY = Object.fromEntries(KNOBS.map((k) => [k.key, k]));
const HEX = /^#[0-9a-f]{6}$/i;

// One value made safe: inside its declared range, of its kind (anything else: the default). Never trust a value
// from the network as it comes, even Boxity's.
export function cleanKnob(key, v) {
    const k = BY_KEY[key];
    if (!k) return undefined;
    if (k.kind === 'multiplier' || k.kind === 'number') {
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(k.max, Math.max(k.min, n)) : k.default;
    }
    if (k.kind === 'color') return typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : k.default;
    if (k.kind === 'choice') return k.choices.includes(v) ? v : k.default;
    if (k.kind === 'toggle') return typeof v === 'boolean' ? v : k.default;
    return k.default;
}
// a full set of values: every knob, defaults where none was given
export function cleanKnobs(vals) {
    const out = {};
    for (const k of KNOBS) out[k.key] = cleanKnob(k.key, vals ? vals[k.key] : undefined);
    return out;
}
