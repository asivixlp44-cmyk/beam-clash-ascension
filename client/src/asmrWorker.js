// The sounds (asmr.js) synthesised off the main thread while the game loads: the arrays come back to it as they are, nothing copied.
import { buildAsmr, bankRaw } from './asmr.js';
self.onmessage = async (e) => {
    await buildAsmr(null, e.data && e.data.only);
    const b = bankRaw(), out = {}, moved = [];
    for (const k in b) { out[k] = b[k]; for (const a of b[k]) moved.push(a.buffer); }
    self.postMessage(out, moved);
};
