// Where he stands across the screen (-1 left edge, 1 right edge) while the mouse turns the view.
// const S = await import('/tools/shoulder.js'); S.begin(blackfrost); S.turn(blackfrost, 60, 0.5)
import { begin as start } from '/tools/jumps.js';
export function begin(B) { start(B); B.goTo(739, 451.5); for (let i = 0; i < 60; i++) B.update(1 / 60); }
export function turn(B, degrees, seconds, watch = 2) {
  const { rig, input, player } = B, n = Math.round(seconds * 60), px = (degrees * Math.PI) / 180 / n / B.CONFIG.camera.sensitivity, take = input.takeLook, at = [], p = player.position.clone();
  const from = rig.shoulder; let flip = null, mid = 0, step = 0, last = null;
  for (let i = 0; i < watch * 60; i++) {
    input.takeLook = () => ({ x: i < n ? -px : 0, y: 0 });
    B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60);
    const x = p.copy(player.position).setY(player.position.y + 1.2).project(rig.camera).x;
    if (flip === null && rig.shoulder !== from) flip = i / 60;
    if (Math.abs(x) < 0.06) mid++;
    if (last !== null) step = Math.max(step, Math.abs(x - last));
    last = x;
    if (i % 6 === 0) at.push(x.toFixed(2));
  }
  input.takeLook = take;
  return `${degrees} deg in ${seconds}s: side ${from}->${rig.shoulder} at ${flip?.toFixed(2)}s, ${(mid / 60).toFixed(2)}s near the middle, most ${step.toFixed(3)} a frame\n  every 0.1s: ${at.join(' ')}`;
}
