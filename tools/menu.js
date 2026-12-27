/** What the menu looks out on in every weather. Use straight after loading. */
import { sheet } from './jumps.js';
const step = (B, n) => { for (let i = 0; i < n; i++) B.update(1 / 60); };
const calm = (B) => { let n = 0; while (B.lightning.flash > 0.02 && n++ < 200) step(B, 1); };
export function skies(B) { const s = sheet(B, 3, 2); ['clear', 'wind', 'snow', 'rain', 'thunder'].forEach((k, i) => { B.weather.begin(k); step(B, 90); calm(B); s(i); }); B.weather.begin('clear'); B.clock.hour = 17.2; step(B, 10); s(5); B.clock.hour = 13; }
