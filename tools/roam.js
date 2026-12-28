/** Has him run about by himself on a pretend controller, turning when he is stopped, and never dying: `const stop = roam(blackfrost, plug())`. */
export function roam(B, C) {
  let way = 0;
  C.stick('left', 0, 1);
  const t = setInterval(() => {
    B.condition.restore(1); B.cold.heat = 1;
    const slow = Math.hypot(B.player.velocity.x, B.player.velocity.z) < 1;
    C.set('L3', !B.input.pad.running && C.pad.buttons[10].value === 0 ? 1 : 0);
    way = slow ? 0.8 : Math.random() < 0.1 ? (Math.random() - 0.5) * 0.7 : way * 0.7;
    C.stick('right', way, 0);
  }, 300);
  return () => { clearInterval(t); C.free(); };
}
