// Dev only: paints a world's wall atlas so it can be looked at (wallart.js has no WebGL in it, but engine.js wants a canvas)
import { paintAtlas } from '../src/wallart.js';
import { WORLDS } from '../../shared/config.js';
const w = +(new URLSearchParams(location.search).get('w') || 0), size = +(new URLSearchParams(location.search).get('size') || 2048);
const t = paintAtlas(WORLDS[w].walls, size, w, new URLSearchParams(location.search).get('labels') !== '0');
const c = t.image; c.style.width = '1600px'; c.style.display = 'block';
document.getElementById('out').appendChild(c);
window.__ready = true;
