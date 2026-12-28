/** How the lens moves, a frame at a time. After begin(B) from shoulder.js: orbit(B, degrees) for a turn looking that far down. */
const at = (B) => { const p = B.rig.camera.position, h = B.player.position; return { x: p.x - h.x, y: p.y - h.y, z: p.z - h.z, fov: B.rig.camera.fov }; };
const run = (B, n) => { for (let i = 0; i < n; i++) { B.cold.heat = 1; B.condition.restore(1); B.update(1 / 60); } };
/** Turn 90 degrees in half a second while looking `down` degrees below rest. Gives how far the lens went round him, and how far he slid across the picture. */
export function orbit(B, down, aiming = false) {
  const { rig, input, player } = B, per = B.CONFIG.camera.sensitivity * (aiming ? 0.5 : 1), rad = Math.PI / 180;
  input.aiming = aiming; input.takeLook = () => ({ x: 0, y: 0 }); run(B, 60); rig.tiltAim = down * rad; run(B, 90);
  const v = player.position.clone(), round = () => Math.atan2(at(B).x, at(B).z), across = () => v.copy(player.position).setY(player.position.y + 1.2).project(rig.camera).x;
  const a = round(), s = across(); let most = 0, went = 0, last = a;
  for (let i = 0; i < 90; i++) { input.takeLook = () => ({ x: i < 30 ? -(90 * rad) / 30 / per : 0, y: 0 }); run(B, 1); const r = round(); went += Math.atan2(Math.sin(r - last), Math.cos(r - last)); last = r; if (i < 30) most = Math.max(most, Math.abs(across() - s)); }
  const n = at(B); input.takeLook = () => ({ x: 0, y: 0 }); input.aiming = false; rig.tiltAim = 0;
  return `${down} deg down${aiming ? ', aiming' : ''}: round him ${(went / rad).toFixed(0)} deg, slid ${most.toFixed(2)}, ${Math.hypot(n.x, n.z).toFixed(2)} m out, round=${rig.round.toFixed(2)}`;
}
