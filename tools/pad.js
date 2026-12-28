/**
 * A pretend controller. In the page: const P = (await import('/tools/pad.js')).plug(); P.set('A') and P.stick('left', 0, 1) hold things,
 * P.step(blackfrost, 30) runs the game with them held, P.tap(blackfrost, 'RB') presses and lets go, P.free() lets everything go.
 */
const AT = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
export function plug(id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)') {
  const shaken = [], pad = { id, connected: true, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: AT.map(() => ({ pressed: false, value: 0 })), vibrationActuator: { playEffect: async (_, o) => { shaken.push(o.strongMagnitude); } } };
  navigator.getGamepads = () => (pad.connected ? [pad, null] : []);
  const set = (b, v = 1) => { const at = pad.buttons[AT.indexOf(b)]; at.value = v; at.pressed = v > 0.5; };
  const stick = (which, x, y) => { const i = which === 'left' ? 0 : 2; pad.axes[i] = x; pad.axes[i + 1] = -y; };
  const free = () => { AT.forEach((b) => set(b, 0)); pad.axes.fill(0); };
  const step = (B, n) => { for (let i = 0; i < n; i++) { B.pollPad(1 / 60); if (!B.pause.open) B.update(1 / 60); else B.input.endFrame(); } };
  const tap = (B, b, frames = 3) => { set(b); step(B, frames); set(b, 0); step(B, 2); };
  return { pad, set, stick, free, step, tap, shaken };
}
