/** What the menu looks out on in every weather, and the helicopter coming in. Use straight after loading. */
import { sheet } from './jumps.js';
const step = (B, n) => { for (let i = 0; i < n; i++) B.update(1 / 60); };
const calm = (B) => { let n = 0; while (B.lightning.flash > 0.02 && n++ < 200) step(B, 1); };
export function skies(B) { const s = sheet(B, 3, 2); ['clear', 'wind', 'snow', 'rain', 'thunder'].forEach((k, i) => { B.weather.begin(k); step(B, 90); calm(B); s(i); }); B.weather.begin('clear'); B.clock.hour = 17.2; step(B, 10); s(5); B.clock.hour = 13; }
/** One picture every so many seconds from pressing New Game; the last is a little into the flight. */
export function arrival(B, at = [0.8, 1.8, 2.8, 3.8, 5, 6, 7.4, 8.8, 10.6]) {
  const s = sheet(B, 3, 3), D = B.drop, out = { fov: [], y: [] }; let t = 0;
  document.querySelector('.main-menu nav button').click();
  at.forEach((when, i) => { step(B, Math.round((when - t) * 60)); t = when; calm(B); s(i); out.y.push(Math.round(D.heli.position.y - B.world.heightAt(D.heli.position.x, D.heli.position.z))); });
  return { ...out, phase: D.phase };
}
