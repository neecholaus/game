/** From an open page to him running about, watched the whole way: `await start({ cold: true, seconds: 25 })`. Open the page and call this at once if `cold`. */
export async function start({ cold = false, seconds = 25 } = {}) {
  if (cold) await import('/tools/cold.js');
  const wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), t0 = performance.now(), E = [], was = console.error;
  console.error = (...a) => { E.push(a.map((x) => x?.stack || x).join(' ').slice(0, 300)); was(...a); };
  const [{ watch }, { plug }, { roam }, { land }] = await Promise.all(['stalls', 'pad', 'roam', 'lab'].map((n) => import(`/tools/${n}.js`)));
  while (!window.blackfrost) await wait(0.02);
  const B = window.blackfrost, picture = Math.round(performance.now()), menu = watch(B, 60);
  while (document.getElementById('loading') && performance.now() - t0 < 30000) await wait(0.05);
  const loaded = Math.round(performance.now()), m = menu.brief(); menu.stop();
  land(B); await wait(0.5);
  const S = watch(B, 60), stop = roam(B, plug()), more = setInterval(() => B.zombies.summon(2, B.player.position, 30, B.player.position), 6000);
  await wait(seconds); stop(); clearInterval(more);
  const play = S.brief(); S.stop();
  return { picture, loaded, menu: m, play, late: B.renderer.readied?.late.slice(1), E };
}
