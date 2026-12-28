/** Carries him across the map in real time, `pace` metres a second, past everything on the way, with `count` of the dead brought up again and again. */
export async function trek(B, { to, pace = 13, seconds = 30, count = 20 }) {
  const [{ watch }, { plug }] = await Promise.all(['stalls', 'pad'].map((n) => import(`/tools/${n}.js`))), wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
  const P = B.player, C = plug(), S = watch(B, 50), places = [], t0 = performance.now();
  let on = true, last = t0;
  C.stick('left', 0, 1); C.set('L3'); setTimeout(() => C.set('L3', 0), 80);
  const tick = () => {
    if (!on) return; requestAnimationFrame(tick);
    const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000); last = n;
    const dx = to.x - P.position.x, dz = to.z - P.position.z, d = Math.hypot(dx, dz);
    if (d > 15) { P.position.x += (dx / d) * pace * dt; P.position.z += (dz / d) * pace * dt; P.position.y = Math.max(P.position.y, B.world.heightAt(P.position.x, P.position.z)); B.rig.aim = Math.atan2(dx, dz) + Math.PI; }
  };
  requestAnimationFrame(tick);
  const more = setInterval(() => { B.condition.restore(1); B.cold.heat = 1; const far = B.zombies.list.filter((z) => z.position.distanceTo(P.position) < 45).length; if (far < count) B.zombies.summon(Math.min(6, count - far), P.position, 28, P.position); places.push(document.querySelector('.place')?.textContent); }, 1000);
  await wait(seconds); on = false; clearInterval(more); C.free();
  const out = { ...S.brief(), went: Math.round(pace * seconds), left: Math.round(Math.hypot(to.x - P.position.x, to.z - P.position.z)), places: [...new Set(places)], late: B.renderer.readied.late.slice(1), programs: S.state().programs, gaps: S.gaps.slice(0, 14).map((g) => `${g.at} ${g.ms} ${JSON.stringify(g.spent)} ${JSON.stringify(g.changed)}`) };
  S.stop(); return out;
}
