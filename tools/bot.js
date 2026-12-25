// A scripted player for testing whole runs from the browser console of the dev server:
//   const { Bot } = await import('/tools/bot.js'); const bot = new Bot(blackfrost); await bot.play(600); bot.log
// It only presses keys and points the camera, so it can do nothing a person could not.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const DT = 1 / 60;

/** Let the page do its own work for a moment. Not a timer, because hidden tabs slow those down. */
const channel = new MessageChannel(), waiting = [];
channel.port1.onmessage = () => waiting.shift()?.();
const breathe = () => new Promise((r) => { waiting.push(r); channel.port2.postMessage(0); });

export class Bot {
  constructor(B) {
    this.B = B; this.t = 0; this.log = []; this.keys = new Set(); this.stuck = 0; this.last = { x: 0, z: 0 }; this.dodge = 0; this.kills = 0; this.did = new Set();
    this.once = null; this.wait = 0; this.plan = null; this.skip = new Map();
  }
  say(what) { this.log.push(`${this.t.toFixed(0)}s ${what}`); }
  get at() { return this.B.player.position; }
  dist(p) { return Math.hypot(p.x - this.at.x, p.z - this.at.z); }
  hold(code, on) { if (on === this.keys.has(code)) return; on ? this.keys.add(code) : this.keys.delete(code); dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code })); }
  tap(code) { if (this.wait > 0) return; dispatchEvent(new KeyboardEvent('keydown', { code })); this.once = code; this.wait = 0.4; }
  face(h, tilt = 0) { const r = this.B.rig; r.mode = 'look'; r.aim += wrap(h + Math.PI - r.aim); r.tiltAim = tilt; }
  facing(p) { return Math.abs(wrap(Math.atan2(p.x - this.at.x, p.z - this.at.z) - this.B.player.heading)); }
  still() { for (const k of ['KeyW', 'ShiftLeft', 'KeyA', 'KeyD', 'KeyS']) this.hold(k, false); }

  /** Walk there, round buildings and past trees. True once within `near`. */
  walk(p, near = 1, run = false) {
    if (!((this.flee ?? 0) > 0)) this.to = p;
    if (this.dist(p) < near) { this.still(); return true; }
    const S = this.B.world.shelters, next = S.way(this.at, p), h = Math.atan2(next.x - this.at.x, next.z - this.at.z);
    // Open a shut door in the way.
    const door = S.near(this.at.x, this.at.z);
    if (door && !door.open && door.atDoor(this.at.x, this.at.z, h) && this.B.player.heading !== undefined && door.contains(this.at.x, this.at.z) !== door.contains(p.x, p.z)) { this.face(h); if (door.door.boards > 0) this.tap('KeyG'); else this.tap('KeyG'); }
    if ((this.stuck += DT) > 1) { const far = Math.hypot(this.at.x - this.last.x, this.at.z - this.last.z); this.last = { x: this.at.x, z: this.at.z }; this.stuck = 0; if (far < 0.35 && this.wait <= 0) this.dodge = 1.1 * (Math.random() < 0.5 ? -1 : 1); }
    // Going to and fro without getting any nearer is being stuck too.
    const left = Math.hypot(p.x - this.at.x, p.z - this.at.z);
    if (!this.aim || Math.hypot(p.x - this.aim.x, p.z - this.aim.z) > 1.5 || left < this.aim.best - 0.4) this.aim = { x: p.x, z: p.z, best: left, since: this.t, tries: 0 };
    else if (this.t - this.aim.since > 9) { this.aim.since = this.t; this.aim.best = left; this.dodge = Math.min(4.5, 1.8 + this.aim.tries++ * 0.9) * (Math.random() < 0.5 ? -1 : 1); }
    if (this.dodge) { this.dodge -= Math.sign(this.dodge) * DT; if (Math.abs(this.dodge) < 0.03) this.dodge = 0; }
    this.face(h + Math.sign(this.dodge) * 1.3 + (this.dodge ? 0 : this.skirt(h, p)));
    this.creep(run);
    for (const k of ['KeyS', 'KeyA', 'KeyD']) this.hold(k, false);
    if (this.hurry > 0) { this.hurry -= DT; run = true; }
    this.hold('KeyW', true); this.hold('ShiftLeft', run);
    return false;
  }

  /** The dead who are up and have not noticed him. */
  unaware(within) { const B = this.B; return B.zombies.list.filter((z) => z.alive && z.stiff < 0.6 && ['idle', 'check', 'search', 'lured'].includes(z.mood) && this.dist(z.position) < within); }
  /** How far to turn aside, so as to pass wide of them. */
  skirt(h, p) {
    if (this.dist(p) < 18 || this.B.world.shelters.at(this.at.x, this.at.z)) return 0;
    let turn = 0;
    for (const z of this.unaware(34)) {
      const d = this.dist(z.position), off = wrap(Math.atan2(z.position.x - this.at.x, z.position.z - this.at.z) - h);
      if (Math.abs(off) < 1.25) turn -= (off < 0 ? -1 : 1) * (1.25 - Math.abs(off)) * (1 - d / 34) * 1.6;
    }
    return Math.max(-1.2, Math.min(1.2, turn));
  }
  /** Bent low past the dead who have not seen him, and upright otherwise. */
  creep(run) {
    const B = this.B, P = B.player, chased = B.zombies.list.some((z) => z.alive && z.mood === 'chase' && this.dist(z.position) < 30);
    const want = !run && !chased && !B.world.shelters.at(this.at.x, this.at.z) ? this.unaware(26).length > 0 : false;
    this.low = want ? 1.5 : Math.max(0, (this.low ?? 0) - DT);
    if ((this.low > 0) !== P.sneaking && !P.busy) this.tap('KeyC');
  }

  threats() {
    const B = this.B, out = [];
    for (const z of B.zombies.list) if (z.alive && z.stiff < 0.5 && z.mood !== 'idle' && !(z.snagged && this.dist(z.position) > 2.2)) out.push(z);
    for (const w of B.wolves.list) if (w.alive) out.push(w);
    for (const s of B.survivors?.list ?? []) if (s.alive && (s.mood === 'fight' || this.angry)) out.push(s);
    return out.map((f) => ({ f, d: this.dist(f.position) })).sort((a, b) => a.d - b.d);
  }
  sightTo(f) { const V = this.at.constructor, a = this.at.clone(), b = f.position.clone(); a.y += 1.45; b.y += f.middle; return this.B.senses.clear(new V(a.x, a.y, a.z), b); }

  /** Shoot what comes, then use the axe. True while busy with it. */
  fight() {
    const B = this.B, all = this.threats(), [near] = all;
    // Anyone can outrun the dead. Keep well ahead of more than one, turn to shoot with room to spare, and never trade blows with a crowd.
    const own0 = B.loadout.owned, loaded = ['shotgun', 'pistol', 'rifle'].reduce((n, g) => n + (own0.includes(g) ? B.guns[g].loaded : 0), 0), spare = ['shells', 'bullets', 'cartridges'].reduce((n, g) => n + B.bag.count(g), 0);
    const dead = all.filter((t) => t.f.stiff !== undefined && t.f.mood !== 'idle' && t.f.mood !== 'lured' && t.d < 26), under = B.world.shelters.at(this.at.x, this.at.z), roofed = under && !under.layout.doorless, others = all.some((t) => t.f.stiff === undefined && t.d < 26);
    // One or two that run will not be shaken off: turn round and use the axe while he still can.
    const chased = dead.filter((t) => t.d < 7), stand = chased.length > 0 && chased[0].f.fast && !chased[0].f.spent && chased[0].d < 5 && !chased.slice(1).some((t) => t.d < 3.5 && !t.f.fast) && chased.filter((t) => t.d < 3.5).length <= 2 && (loaded > 0 || own0.includes('axe'));
    // Something right on him and rounds in the gun: shoot it. Running only turns his back to it, unless they are all round him.
    const shoot = loaded > 0 && dead.length > 0 && (dead[0].d < 4 || (dead[0].f.fast && !dead[0].f.spent && dead[0].d < 9)) && dead.filter((t) => t.d < 2.5).length < 3;
    if (stand || shoot) this.flee = 0;
    if (dead.length && !others && !roofed && !B.player.grabbed && !stand && !shoot) {
      const close = dead[0].d, few = dead.filter((t) => t.d < 14).length <= 3 && B.condition.health > 0.06, hard = !few && (dead.length >= 2 || B.condition.health < 0.5);
      // A shot carries a long way and calls more. Most are left behind instead, unless they are fast, in the way or he is nearly there.
      const to = this.to, far = to ? this.dist(to) : 0, ahead = to ? Math.abs(wrap(Math.atan2(dead[0].f.position.x - this.at.x, dead[0].f.position.z - this.at.z) - Math.atan2(to.x - this.at.x, to.z - this.at.z))) : 0;
      if (far > 32 && (this.flee ?? 0) <= 0 && !this.freezing && !dead.some((t) => t.f.fast && t.d < 16) && (close > 6 || (ahead > 1.1 && close > 2.2))) { B.input.aiming = B.input.chopping = false; this.hurry = 2; return false; }
      if (loaded + spare === 0 && hard) { if (close < 12) this.flee = Math.max(this.flee ?? 0, 1); else { this.B.input.aiming = this.B.input.chopping = false; this.hurry = 4; return false; } }
      else if (hard && close < 4.5) this.flee = Math.max(this.flee ?? 0, 2.4);
      else if (hard && !loaded && close < 9) this.flee = Math.max(this.flee ?? 0, 1.5);
    }
    const crowd = all.filter((t) => t.f.stiff !== undefined && t.d < 5), indoors = B.world.shelters.at(this.at.x, this.at.z);
    if (!indoors && (this.flee ?? 0) <= 0 && !stand && !shoot && (crowd.length >= (B.condition.health < 0.35 ? 3 : 4) || B.player.grabbed) && crowd[0].d < 3) this.flee = 2.6;
    if (this.flee > 0 && !(indoors && !indoors.layout.doorless)) {
      this.flee -= DT;
      let x = 0, z = 0;
      for (const { f, d } of all) if (d < 14) { x += (this.at.x - f.position.x) / (d * d + 0.1); z += (this.at.z - f.position.z) / (d * d + 0.1); }
      B.input.aiming = B.input.chopping = false;
      // The clearest way that leads off from them.
      if (!((this.look = (this.look ?? 0) - DT) > 0)) {
        this.look = 0.35;
        const V = this.at.constructor, away = Math.atan2(x, z);
        let best = -9;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2; let open = 0;
          for (; open < 9; open += 0.6) { const v = new V(this.at.x + Math.sin(a) * (open + 0.6), 0, this.at.z + Math.cos(a) * (open + 0.6)), x0 = v.x, z0 = v.z; B.world.resolveCollisions(v, 0.4); if (Math.hypot(v.x - x0, v.z - z0) > 0.02) break; }
          const score = Math.cos(a - away) * 1.2 + open / 9; if (score > best) { best = score; this.off = a; }
        }
      }
      this.walk({ x: this.at.x + Math.sin(this.off) * 9, z: this.at.z + Math.cos(this.off) * 9 }, 0.1, true);
      return true;
    }
    // Wolves that only circle are no reason to stand still.
    if (!indoors && near && near.f.tires === undefined && B.wolves.list.includes(near.f) && near.d < 30 && B.bag.count('flare') && !B.flares.held && !B.bag.arms) this.tap('Digit5');
    if (B.flares.held && !B.flares.held.lit) B.input.clicked = true;
    const circling = near?.f.mood === 'circle' || near?.f.mood === 'retreat' || near?.f.mood === 'flee';
    if (!near || near.d > (near.f.lookout !== undefined ? 45 : 26) || (circling && near.d > 3)) { B.input.aiming = B.input.chopping = false; return false; }
    const seen = this.sightTo(near.f) > 0.1;
    if (!seen && near.d > 3) { B.input.aiming = B.input.chopping = false; return false; }
    const own = B.loadout.owned, guns = ['shotgun', 'pistol', 'rifle'].filter((g) => own.includes(g) && (B.guns[g].loaded || B.bag.count({ shotgun: 'shells', pistol: 'bullets', rifle: 'cartridges' }[g])));
    // At arm's length with a gun that is not doing it: the axe, for a while, and no changing to and fro.
    const total = guns.reduce((n, g) => n + B.guns[g].loaded, 0);
    this.close = near.d < 2.6 && near.f.stiff !== undefined && this.t > (this.axeTill ?? 0) ? (this.close ?? 0) + DT : 0;
    if (this.close > 1.6) { this.close = 0; this.axeTill = this.t + 5; }
    const ready = total > 0, want = near.d < 3.4 && own.includes('axe') && (!ready || this.t < (this.axeTill ?? 0)) ? 'axe' : guns.find((g) => B.guns[g].loaded) ?? (near.d > 9 ? guns[0] : null) ?? 'axe';
    const h = Math.atan2(near.f.position.x - this.at.x, near.f.position.z - this.at.z);
    if (B.bag.arms) { this.tap('KeyX'); return true; }
    if (B.loadout.chosen !== want) { this.tap(`Digit${own.indexOf(want) + 1}`); }
    this.still();
    if (B.player.grabbed) this.hold('KeyS', true);
    const person = near.f.lookout !== undefined;
    if (want === 'axe' && near.d > 2.3 && (person || near.d > 8)) { B.input.chopping = B.input.aiming = false; if (!person) return false; this.walk(near.f.position, 1.4, true); return true; }
    // Whatever will not come is left be.
    this.stood = want === 'axe' && near.d > 2.3 && this.stoodAt === near.f ? this.stood + DT : 0; this.stoodAt = near.f;
    if (this.stood > 6) { B.input.chopping = B.input.aiming = false; return false; }
    if (want === 'axe') {
      // Blow, step away, blow: one at a time that is safe enough.
      this.face(h); B.input.aiming = false; B.input.chopping = near.d < 2.3 && B.loadout.ready === 'axe';
      if (near.d < 1.2) this.hold('KeyS', true);
      return true;
    }
    const g = B.guns[want];
    if (!g.loaded && g.idle) this.tap('KeyR');
    // Look straight at it: turn the camera by whatever the dot is off.
    if (near.d < (near.f.lookout !== undefined ? 40 : 22)) {
      B.input.aiming = true; B.rig.mode = 'look';
      const e = B.rig.camera.matrixWorld.elements, c = { x: e[12], y: e[13], z: e[14] }, to = near.f.position, yaw = Math.atan2(to.x - c.x, to.z - c.z), now = Math.atan2(-e[8], -e[10]);
      const pitch = Math.atan2(to.y + near.f.middle - c.y, Math.hypot(to.x - c.x, to.z - c.z)), tilt = Math.asin(-e[9]);
      const haste = near.d < 8 ? 0.24 : 0.14; B.rig.aim += wrap(yaw - now) * haste; B.rig.tiltAim -= (pitch - tilt) * haste;
      B.input.chopping = Math.abs(wrap(yaw - now)) < Math.max(0.03, 0.17 / Math.max(1, Math.hypot(to.x - c.x, to.z - c.z))) && Math.abs(pitch - tilt) < Math.max(0.04, 0.3 / Math.max(1, near.d)) && near.d < (want === 'shotgun' ? 14 : near.f.lookout !== undefined ? 34 : 20) && g.loaded > 0;
    } else { this.face(h); B.input.aiming = B.input.chopping = false; }
    return true;
  }

  heal() {
    const B = this.B, c = B.condition;
    if ((c.bleeding && (B.bag.count('bandage') || B.bag.count('kit'))) || (c.health < 0.45 && B.bag.count('kit'))) { this.still(); if (!B.player.busy) this.tap('KeyH'); return true; }
    if (B.bag.count('tin') && !B.food.fed && c.health < 0.95 && !B.player.busy) this.tap('KeyV');
    return false;
  }

  /** Fill the guns while nothing is about, as anyone would. */
  topUp() {
    const B = this.B, own = B.loadout.owned;
    if (B.bag.arms || B.player.busy || this.threats().some((t) => t.d < 18 && t.f.mood !== 'idle')) return false;
    for (const [g, ammo, full] of [['shotgun', 'shells', 5], ['pistol', 'bullets', 7]]) {
      if (!own.includes(g) || !B.bag.count(ammo) || B.guns[g].loaded >= full || (this.filled?.[g] ?? 0) > this.t) continue;
      this.still();
      if (B.loadout.chosen !== g) { this.tap(`Digit${own.indexOf(g) + 1}`); return true; }
      if (B.guns[g].idle) this.tap('KeyR');
      // Never stand there for good if it will not take.
      if ((this.filling = (this.filling ?? 0) + DT) > 14) { this.filling = 0; (this.filled ??= {})[g] = this.t + 60; }
      return true;
    }
    this.filling = 0;
    return false;
  }

  retry() { for (const l of this.later ?? []) if (this.t > l[0]) this.skip.delete(l[1]); this.later = (this.later ?? []).filter((l) => this.t <= l[0]); }

  canTake(p) { return !['scarf', 'drawing', 'mitten'].includes(p.what) && (['note', 'backpack', 'axe', 'shotgun', 'pistol', 'rifle', 'machinegun'].includes(p.what) || this.B.bag.fits(p.what)); }

  /** Pick up something lying about. True while still at it. */
  fetch(test, within = 5) {
    this.retry();
    const B = this.B, i = B.pickups.list.filter((p) => test(p) && this.dist(p) < within && !(this.skip.get(p.key) > 3)).sort((a, b) => this.dist(a) - this.dist(b))[0];
    if (!i) return false;
    this.trying = (this.tryKey === i.key ? this.trying : 0) + (this.dist(i) < 3 ? DT : DT * 0.12); this.tryKey = i.key;
    // Leave it for now, but not for good.
    if (this.trying > 12) { this.skip.set(i.key, 9); this.trying = 0; (this.later ??= []).push([this.t + 45, i.key]); return false; }
    if (this.walk(i, 1.25)) { this.face(Math.atan2(i.x - this.at.x, i.z - this.at.z)); if (B.pickups.nearest(this.at.x, this.at.z, B.player.heading) === i) { this.tap('KeyG'); if (this.wait > 0.39) this.say('took ' + i.what); } else if (this.dist(i) > 0.5) this.hold('KeyW', true); }
    return true;
  }

  /** Make kindling: fell, split, split again and gather, always the nearest step. */
  chopWood(want = 6) {
    const B = this.B;
    if (B.bag.count('kindling') >= want || !B.bag.fits('kindling')) return false;
    if (B.loadout.chosen !== 'axe') { this.tap(`Digit${B.loadout.owned.indexOf('axe') + 1}`); return true; }
    const near = B.world.propsNear(this.at.x, this.at.z, 60), by = (k) => near.filter((p) => k.test(p.kind) && !(this.skip.get(p) > 0)).sort((a, b) => this.dist(a) - this.dist(b))[0];
    const loose = by(/^kindling/);
    this.still();
    if (loose) {
      B.input.chopping = false;
      this.trying = (this.tryKey === loose ? this.trying : 0) + DT; this.tryKey = loose; if (this.trying > 15) this.skip.set(loose, 1);
      if (this.walk(loose, 1)) { this.face(Math.atan2(loose.x - this.at.x, loose.z - this.at.z)); this.tap('KeyG'); }
      return true;
    }
    // Finish what was begun, if it is still there.
    if (this.target && ((this.dist(this.target) < 40 && !near.includes(this.target)) || this.skip.get(this.target) > 0)) this.target = null;
    // Metres of walking that each is worth in chopping.
    const WORK = { round: 0, twigs: 3, pole: 2, poleBirch: 2, driftwood: 2, spruceYoung: 8, birch: 10, log: 8, timber: 8, snag: 18, spruce: 22 };
    const t = this.target = this.target ?? near.filter((p) => p.kind in WORK && this.dist(p) < 50 && !(this.skip.get(p) > 0)).sort((a, b) => this.dist(a) + WORK[a.kind] - this.dist(b) - WORK[b.kind])[0];
    if (!t) return false;
    this.trying = (this.tryKey === t ? this.trying : 0) + DT; this.tryKey = t; if (this.trying > 70) this.skip.set(t, 1);
    const c = t.half ? this.closest(t) : t, h = Math.atan2(c.x - this.at.x, c.z - this.at.z);
    if (this.dist(c) > t.radius + 1.05) { B.input.chopping = false; this.walk(c, t.radius + 1); } else { this.face(h); B.input.chopping = this.facing(c) < 0.5; }
    return true;
  }
  closest(p) { const s = Math.sin(p.rotation), c = Math.cos(p.rotation), dx = this.at.x - p.x, dz = this.at.z - p.z; const k = [[c, -s], [s, c]].map(([ax, az]) => ({ ax, az, t: Math.max(-p.half, Math.min(p.half, dx * ax + dz * az)) })); const q = k[0]; return { x: p.x + q.ax * q.t, z: p.z + q.az * q.t }; }

  /** Keep the stove at home in wood. */
  tend(least = 60) {
    const B = this.B, home = B.home, stove = B.fires.list.find((f) => f.stove?.shelter === home);
    if (!stove || stove.fuel > least || !B.bag.count('kindling')) return false;
    if (this.walk(stove.stove.stand, 0.7)) { this.face(Math.atan2(stove.x - this.at.x, stove.z - this.at.z)); this.tap('KeyE'); if (this.wait > 0.39) this.say(`fed the stove, ${stove.fuel | 0}s in it`); }
    return true;
  }

  /** One frame of deciding. Replace for other plans. */
  think() {
    const B = this.B;
    if (B.zombies.list.length && !this.did.has('dead')) { this.did.add('dead'); this.say('first of the dead about'); }
    if (this.fight()) { if (this.doing !== 'fight') this.say('fighting'); this.doing = 'fight'; return; }
    if (this.heal()) return;
    B.input.chopping = false;
    const home = B.home, inside = home.contains(this.at.x, this.at.z);
    if (inside && this.fetch((p) => this.canTake(p), 7)) return;
    if (this.tend()) return;
    if (B.pickups.list.some((p) => p.what === 'backpack') && B.cold.heat > 0.5 && this.fetch((p) => p.what === 'backpack', 140)) return;
    const stove = B.fires.list.find((f) => f.stove?.shelter === home);
    if (B.cold.heat > (stove.fuel > 0 ? 0.4 : 0.15) && (stove.fuel < 400 || this.outside) && this.chopWood(6)) { if (this.doing !== 'wood') this.say('out for wood'); this.doing = 'wood'; this.outside = true; return; }
    if (this.outside && !inside) { this.walk(stove.stove.stand, 0.8); return; }
    this.outside = false;
    if (this.tend(500)) return;
    this.walk(stove.stove.stand, 1);
  }

  /** Walk up to a place, fighting whatever turns on him. For testing fights. */
  raid(spot) { this.think = () => { if (this.fight() || this.heal()) return; this.B.input.chopping = this.B.input.aiming = false; this.walk(spot, 2.5); }; return this; }

  /** The whole story: gear up, sleep till light, take the parts, hold the tower, be on the ice. He knows where things are, but does it all with keys. */
  /** The first minutes: out of the car, everything out of the trunk, and up the old track to the cabin. True until he is there. */
  roadStep() {
    const B = this.B, C = B.car, T = B.world.gen.track;
    if (this.did.has('home')) return false;
    if (B.home.contains(this.at.x, this.at.z)) { this.did.add('home'); this.say('home'); this.hold('KeyG', false); return false; }
    if (C.seated) { this.goal('getting out'); this.tap('KeyG'); return true; }
    if (!this.did.has('packed')) {
      this.goal('unpacking');
      this.unpacking = (this.unpacking ?? 0) + DT;
      if (!C.trunk.list.length || this.unpacking > 40) { this.did.add('packed'); this.hold('KeyG', false); this.say(`packed: ${B.loadout.owned.join(' ')}`); return true; }
      if (C.behind() === null) {
        const s = Math.sin(C.heading), c = Math.cos(C.heading), side = (this.at.x - C.position.x) * c - (this.at.z - C.position.z) * s > 0 ? 1 : -1;
        const on = (along, across) => ({ x: C.position.x + s * along + c * across, z: C.position.z + c * along - s * across });
        const back = (this.at.x - C.position.x) * s + (this.at.z - C.position.z) * c < -2.4;
        this.walk(back ? on(-3, 0) : on(-3.2, side * 1.9), 0.25);
      } else { this.still(); this.face(C.heading); if (!C.trunk.open) this.tap('KeyG'); else this.hold('KeyG', Math.floor(this.unpacking * 60) % 600 > 2); }
      return true;
    }
    this.goal('up the track');
    const on = T.near(this.at.x, this.at.z, 40);
    if (on && on.along < T.length - 8) this.walk(T.at(on.along + 6), 0.5, !B.zombies.list.some((z) => z.alive && this.dist(z.position) < 14) ? this.t % 14 < 8 : true);
    else this.walk(B.home.toWorld(0, 0), 0.6);
    return true;
  }
  quest() { this.think = () => this.questStep(); return this; }
  goal(name) { if (this.lastGoal === name) this.doing = name; if (this.doing !== name) { this.lastGoal = name; this.say(`${name} (hour ${this.B.clock.hour.toFixed(1)}, heat ${this.B.cold.heat.toFixed(2)}, health ${this.B.condition.health.toFixed(2)})`); this.doing = name; } }
  /** The nearest burning stove or fire, to thaw out beside. */
  thaw() {
    const B = this.B;
    // Rest only finishes the quarter he is in.
    const h = B.condition.health, mending = h < 0.72 && h < Math.ceil(h * 4 - 0.001) / 4 - 0.02;
    if (B.cold.heat < (B.bag.count('kindling') >= B.CONFIG.fire.kindlingToBuild ? 0.45 : 0.36) || (mending && h < 0.45 && !B.bag.count('kit'))) this.freezing = true;
    if (B.cold.heat > 0.8 && !mending) this.freezing = false;
    if (!this.freezing) return false;
    const lit = B.fires.list.filter((f) => f.fuel > 20).map((f) => ({ f, at: f.stove?.stand ?? { x: f.x + 1.1, z: f.z } })).sort((a, b) => this.dist(a.at) - this.dist(b.at))[0];
    // Back to an old fire only if it is close, or there is nothing to make a new one with.
    if (lit && this.dist(lit.at) < (B.bag.count('kindling') >= B.CONFIG.fire.kindlingToBuild ? 45 : 220)) { this.goal('warming up'); this.walk(lit.at, 0.8, true); return true; }
    if (B.bag.count('kindling') >= B.CONFIG.fire.kindlingToBuild && !B.world.shelters.at(this.at.x, this.at.z)) { this.goal('building a fire'); this.still(); if (!B.player.busy) this.tap('KeyE'); return true; }
    if (this.chopWood(4)) { this.goal('cutting wood to keep warm'); return true; }
    this.freezing = false;
    return false;
  }
  /** The family's side of the story. True while there is something to do for them. `slow` waits for those on foot. */
  kinStep() {
    const B = this.B, F = B.family, G = B.signal, home = B.home, S = B.survivors;
    if (!F?.members.length) return false;
    const at = (m) => this.dist(m.position), helped = F.members.find((m) => m.where === 'down' || (m.where === 'hide' && at(m) < 60));
    if (helped) {
      this.goal(`${helped.where === 'down' ? 'helping' : 'calling'} ${helped.kin.name}`);
      if (this.walk(helped.position, helped.where === 'down' ? 1 : 2)) { if (helped.where === 'down') { this.face(Math.atan2(helped.position.x - this.at.x, helped.position.z - this.at.z)); if (!B.player.busy) this.tap('KeyG'); } }
      return true;
    }
    const left = F.members.find((m) => m.where === 'stay' && at(m) < 200);
    if (left) { this.goal(`fetching ${left.kin.name}`); if (this.walk(left.position, 4)) this.tap('KeyY'); return true; }
    if (G.stage !== 'dead') return false;
    const here = F.members.filter((m) => m.where === 'held').sort((a, b) => at(a) - at(b))[0], under = here && here.holder.contains(this.at.x, this.at.z);
    if (under && !S.list.some((s) => s.alive && s.home === here.holder && this.dist(s.position) < 14 && !s.asleep)) {
      this.goal(`untying ${here.kin.name}`);
      if (this.walk(here.position, 1)) { this.face(Math.atan2(here.position.x - this.at.x, here.position.z - this.at.z)); if (!B.player.busy) this.tap('KeyG'); }
      return true;
    }
    const part = F.members.find((m) => m.where === 'follow'), s = part?.holder;
    if (part) {
      // Not without what he came for.
      if (s?.stock.part && !B.bag.count(s.stock.part) && !G.fitted.has(s.stock.part) && this.dist(s.plan) < 12 && this.fetch((p) => p.what === s.stock.part, 14)) return true;
      this.goal(`taking ${part.kin.name} home`);
      this.walk(home.toWorld(0.3, 0.4), 0.8, at(part) < 5 && this.dist(home.plan) > 25);
      return true;
    }
    return false;
  }
  /** Badly hurt and nothing to treat it with: home, a warm stove, and bed. */
  sleepOff() {
    const B = this.B, h = B.condition.health, home = B.home, G = B.signal;
    if (h < 0.5 && !B.bag.count('kit') && this.dist(home.plan) < 700 && G.stage === 'dead') this.ill = true;
    if (this.ill && h > 0.49 && (this.naps2 ?? 0) > 8) { this.ill = false; this.naps2 = 0; }
    if (h > 0.85 || G.stage !== 'dead') this.ill = false;
    if (!this.ill) { this.ill0 = false; return false; }
    const stove = B.fires.list.find((f) => f.stove?.shelter === home), b = home.layout.bunk, by = home.toWorld(b.x1 + 0.35, (b.z0 + b.z1) / 2);
    this.goal('sleeping it off');
    if (!this.ill0) { this.ill0 = true; this.stoked = 0; }
    if ((home.contains(this.at.x, this.at.z) || this.dist(home.plan) < 40) && (this.stoked += DT) < 90) {
      // An armful, then the stove, then bed.
      const sticks = B.bag.count('kindling');
      if (stove.fuel < 120 && sticks < 6) this.carting = true;
      if (sticks >= 6 || B.cold.heat < 0.4) this.carting = false;
      if (this.carting && this.chopWood(6)) return true;
      if (stove.fuel < 300 && sticks && this.tend(300)) return true;
    }
    if (this.walk(by, 0.5, this.dist(by) > 40)) { this.tap('KeyZ'); if (this.wait > 0.39) { this.naps2 = (this.naps2 ?? 0) + 1; if (B.cold.heat < 0.42) this.stoked = 0; } }
    return true;
  }
  /** On the ice with everyone, and aboard. */
  boardStep() {
    const B = this.B, F = B.family, G = B.signal, L = B.leaving, s = L.stand;
    if (G.stage !== 'waiting') return false;
    this.goal('getting aboard');
    const late = F.members.find((m) => m.where === 'hide' && this.dist(m.position) < 60);
    if (late && G.stays > 25) { if (this.walk(late.position, 2)) this.tap('KeyY'); return true; }
    if (this.dist(s) > 4) { this.walk(s, 3.8, true); return true; }
    this.still();
    if (!B.player.busy && (!L.behind.some((m) => m.where === 'follow') || G.stays < 15)) this.tap('KeyG');
    return true;
  }
  questStep() {
    const B = this.B, G = B.signal, S = B.world.shelters.list, T = B.world.tower;
    if (B.sled.towed) this.tap('KeyX'); // taken up by mistake, reaching for something else
    if (this.fight()) { this.fights = (this.fights ?? 0) + (this.doing === 'fight' ? 0 : 1); this.doing = 'fight'; return; }
    if (this.heal()) return;
    if (this.roadStep()) return;
    B.input.chopping = B.input.aiming = false;
    const useful = (p) => this.canTake(p) && p.what !== 'kindling' && !(B.loadout.owned.includes(p.what));
    // Out from under a burning tree before anything else.
    const blaze = B.wildfire.list.filter((b) => this.dist(b) < 7).sort((a, b) => this.dist(a) - this.dist(b))[0];
    if (blaze) { this.goal('getting clear of a burning tree'); const a = Math.atan2(this.at.x - blaze.x, this.at.z - blaze.z); this.walk({ x: this.at.x + Math.sin(a) * 8, z: this.at.z + Math.cos(a) * 8 }, 0.5, true); return; }
    if (B.rest.asleep) { this.still(); return; }
    if (this.topUp()) return;
    if (this.boardStep()) return;
    if (G.stage === 'asked') { this.goal('answering'); if (this.walk(T.toWorld(0, 3.15), 0.5)) { this.face(T.at.rotation + Math.PI); this.tap(this.lies ? 'KeyX' : 'KeyG'); } return; }
    if (G.stage === 'warming') { this.goal('holding the tower'); if (this.walk(T.toWorld(0, 3.4), 0.9)) this.face(T.at.rotation + this.t * 0.8); return; }
    if (this.thaw()) return;
    if (this.sleepOff()) return;
    if (this.kinStep()) return;
    if (this.fetch((p) => useful(p), 7)) return;
    if (B.pickups.list.some((p) => p.what === 'backpack')) { this.goal('fetching the pack'); if (this.fetch((p) => p.what === 'backpack', 140)) return; }
    const home = B.home, stove = B.fires.list.find((f) => f.stove?.shelter === home);
    if (!this.did.has('slept')) {
      // The people who took them sleep at night, so that is when to go. Bed can wait for the day.
      if (B.clock.hour > 7 && B.clock.hour < 15) { this.did.add('slept'); return; }
      if (B.bag.count('kindling') < 6 && !this.did.has('wood')) { this.goal('cutting wood'); if (this.chopWood(6)) return; }
      this.did.add('wood');
      if (stove.fuel < 500 && B.bag.count('kindling') > 0) { this.goal('tending the stove'); if (this.tend(500)) return; }
      if (B.clock.hour < 22 && B.clock.hour > 15) { this.did.add('slept'); return; }
      this.goal('going to bed');
      const b = home.layout.bunk, by = home.toWorld(b.x1 + 0.35, (b.z0 + b.z1) / 2);
      if (this.walk(by, 0.5)) { if ((this.bed = (this.bed ?? 0) + DT) > 40 || (this.naps ?? 0) > 5) { this.did.add('slept'); return; } this.tap('KeyZ'); if (this.wait > 0.39) this.naps = (this.naps ?? 0) + 1; }
      return;
    }
    // Never far from home without the makings of a fire.
    const makings = B.CONFIG.fire.kindlingToBuild + 1;
    if (B.bag.count('kindling') < B.CONFIG.fire.kindlingToBuild && G.stage === 'dead' && !(this.packed > this.t)) this.packing = this.packing ?? this.t;
    if (this.packing !== undefined && this.packing !== null) {
      if (B.bag.count('kindling') >= makings || this.t - this.packing > 100) { this.packing = null; this.packed = this.t + 150; }
      else if (this.chopWood(makings)) { this.goal('packing wood for a fire'); return; }
      else { this.packing = null; this.packed = this.t + 60; }
    }
    if (this.wants && !B.loadout.owned.includes(this.wants)) {
      const s = S.find((s) => s.stock.goods.some((g) => g.what === this.wants));
      this.goal(`to ${s.layout.name} for the ${this.wants}`);
      if (this.dist(s.plan) < 12 && this.fetch((p) => p.what === this.wants, 14)) return;
      this.walk(s.toWorld(s.layout.door.along, s.layout.halfZ - 0.9), 0.6, this.dist(s.plan) > 60);
      return;
    }
    // Short of rounds: see what the empty places nearby have.
    const rounds = (gun, ammo) => (B.loadout.owned.includes(gun) ? B.bag.count(ammo) + B.guns[gun].loaded : 0);
    if (G.stage === 'dead' && rounds('shotgun', 'shells') < 4 && rounds('pistol', 'bullets') < 8 && rounds('machinegun', 'belt') < 20) {
      this.looted ??= new Set([home]);
      const s = S.filter((s) => !s.stock.people && !this.looted.has(s) && this.dist(s.plan) < 420).sort((a, b) => this.dist(a.plan) - this.dist(b.plan))[0];
      if (s) {
        this.goal(`looking for rounds in ${s.layout.name}`);
        if (this.lookAt !== s) { this.lookAt = s; this.lookFor = 0; }
        if ((this.lookFor += DT) > 260 || this.walk(s.toWorld(s.layout.door.along, s.layout.halfZ - 0.9), 0.6, this.dist(s.plan) > 30)) this.looted.add(s);
        return;
      }
    }
    if (G.stage === 'dead') {
      const need = G.missing.filter((p) => !B.bag.count(p));
      const holders = need.map((p) => S.find((s) => s.stock.part === p)).sort((a, b) => this.dist(a.plan) - this.dist(b.plan));
      if (holders[0]) {
        const hour = B.clock.hour, quiet = holders.find((q) => B.survivors.living(q) === 0), s = quiet ?? holders[0];
        // By day they are up and armed. Go home, sleep, and come back after dark, unless he is as good as there.
        if (!quiet && hour > 4.5 && hour < 18.5 && this.dist(s.plan) > 60) {
          const b = home.layout.bunk, by = home.toWorld(b.x1 + 0.35, (b.z0 + b.z1) / 2);
          this.goal('waiting for dark');
          if (this.dist(home.plan) < 25) {
            if (stove.fuel < 200 && B.bag.count('kindling') > 2 && this.tend(200)) return;
            if (stove.fuel < 60 && (this.stokes = (this.stokes ?? 0) + DT) < 90 && this.chopWood(6)) return;
          }
          if (this.walk(by, 0.5, this.dist(by) > 40)) this.tap('KeyZ');
          if (hour < 5) this.stokes = 0;
          return;
        }
        if (hour >= 18.5) this.stokes = 0;
        this.goal(`to ${s.layout.name} for the ${s.stock.part}`);
        if (this.dist(s.plan) < 12 && this.fetch((p) => p.what === s.stock.part, 14)) return;
        this.walk(s.toWorld(s.layout.door.along, s.layout.halfZ - 0.9), 0.6, this.dist(s.plan) > 60);
        return;
      }
      this.goal('to the tower');
      if (this.walk(T.toWorld(0, 3.15), 0.5, T.distance(this.at) > 60)) { this.face(T.at.rotation + Math.PI); this.tap('KeyG'); }
      return;
    }
    if (G.stage === 'answered') {
      // Hours to spare are spent by a stove, not out on the ice.
      const all = B.family?.members ?? [], l = B.world.gen.rescue, now = (B.clock.day - 1) * 24 + B.clock.hour, spare = G.due - now - (this.dist(l) / 1.6) / 75;
      if (all.some((m) => m.where === 'home') && !all.some((m) => m.where === 'follow')) this.den = home;
      this.den ??= S.filter((s) => s.layout.stove && B.survivors.living(s) === 0).sort((a, b) => this.dist(a.plan) + Math.hypot(a.plan.x - l.x, a.plan.z - l.z) - this.dist(b.plan) - Math.hypot(b.plan.x - l.x, b.plan.z - l.z))[0];
      if (spare <= 0.7 + all.length * 0.25 && all.some((m) => m.where === 'home')) { this.goal('fetching everyone'); if (this.walk(home.toWorld(0, 1), 0.8, this.dist(home.plan) > 40)) this.tap('KeyY'); return; }
      if (spare > 0.7 + all.length * 0.25 && this.den) {
        const stove = B.fires.list.find((f) => f.stove?.shelter === this.den), inside = this.den.contains(this.at.x, this.at.z);
        if (stove && inside && stove.fuel < 20 && B.cold.heat > 0.5 && spare > 1.5 && !B.bag.count('kindling')) this.gathering = true;
        if (B.cold.heat < 0.35 || B.bag.count('kindling') >= 8 || B.wolves.list.some((w) => w.mood !== 'dead' && w.mood !== 'flee')) this.gathering = false;
        if (this.gathering && this.chopWood(8)) { this.goal('cutting wood for the wait'); return; }
        this.goal('waiting by a stove');
        if (stove && inside && stove.fuel < 90 && B.bag.count('kindling')) { if (this.walk(stove.stove.stand, 0.7)) { this.face(Math.atan2(stove.x - this.at.x, stove.z - this.at.z)); this.tap('KeyE'); } return; }
        const w = stove?.stove.stand ?? this.den.toWorld(0, 0);
        this.walk(w, 0.8, this.dist(w) > 60);
        return;
      }
    }
    if (G.stage === 'answered') { const l = B.world.gen.rescue; this.goal('to the lake'); const slow = (B.family?.members ?? []).some((m) => m.where === 'follow' && this.dist(m.position) > 6); this.walk(l, l.radius * 0.4, !slow && this.dist(l) > 60); return; }
    if (G.stage === 'missed') { this.goal('calling again'); if (this.walk(T.toWorld(0, 3.15), 0.5, true)) { this.face(T.at.rotation + Math.PI); this.tap('KeyG'); } return; }
    this.goal(G.stage); this.still();
  }

  /** One line on how things stand. The last of them are kept, to show how he died. */
  glance() {
    const B = this.B, v = B.player.velocity;
    return `${this.t.toFixed(1)} ${this.doing} hp${B.condition.health.toFixed(2)} ${B.loadout.inHand} L${['shotgun', 'pistol', 'rifle'].map((g) => B.guns[g].loaded)} bag${B.bag.count('shells')},${B.bag.count('bullets')} flee${(this.flee ?? 0).toFixed(1)}${B.player.grabbed ? ' GRABBED' : ''} v${Math.hypot(v.x, v.z).toFixed(1)}${B.world.shelters.at(this.at.x, this.at.z) ? ' in' : ''} ${this.threats().slice(0, 6).map(({ f, d }) => (f.stiff !== undefined ? (f.fast ? 'runner ' : '') : f.lookout !== undefined ? 'man ' : 'wolf ') + f.mood + d.toFixed(0)).join(', ')}`;
  }

  /** Play for this many simulated seconds, or until he dies or `until` says so. */
  async play(seconds, until = () => false) {
    const B = this.B, end = this.t + seconds;
    let count = 0;
    for (const k of ['health', 'heat']) this[k] = 1;
    while (this.t < end && !B.player.down && B.signal.stage !== 'rescued' && !until()) {
      if (this.wait > 0) this.wait -= DT;
      this.think();
      B.update(DT);
      if (this.once) { dispatchEvent(new KeyboardEvent('keyup', { code: this.once })); this.once = null; }
      this.t += DT;
      if (B.condition.health < this.health - 0.04) this.say(`hurt ${B.condition.health.toFixed(2)}`);
      this.health = B.condition.health;
      this.coldest = Math.min(this.coldest ?? 1, B.cold.heat);
      if (count % 30 === 0) { (this.box ??= []).push(this.glance()); if (this.box.length > 44) this.box.shift(); }
      if (++count % 240 === 0) await breathe();
    }
    this.still(); B.input.aiming = B.input.chopping = false;
    if (B.player.down) this.say('died');
    return { t: Math.round(this.t), dead: B.player.down, health: +B.condition.health.toFixed(2), heat: +B.cold.heat.toFixed(2), coldest: +this.coldest.toFixed(2), kindling: B.bag.count('kindling'), log: this.log };
  }
}

/** Whole runs on one seed after another. Look at window.trials while it works. */
export async function trials(B, seeds, seconds = 7200) {
  window.requestAnimationFrame = () => 0;
  B.CONFIG.start.armed = false; // the story as written
  window.trials = [];
  for (const seed of seeds) {
    B.loadSeed(seed);
    const b = (window.bot = new Bot(B).quest()), G = B.signal, killers = {};
    const spent = {}, think = b.think;
    // Rounds in guns and pockets as the run goes on, the seconds with none at all, and which surprises came.
    const has = (g, a) => (B.loadout.owned.includes(g) ? B.guns[g].loaded : 0) + B.bag.count(a), ammo = {}, rounds = () => ({ shells: has('shotgun', 'shells'), bullets: has('pistol', 'bullets'), cartridges: has('rifle', 'cartridges'), belt: has('machinegun', 'belt') });
    let quiet = 0, next = 0, empty = 0; const came = [];
    b.think = () => {
      think(); spent[b.doing] = (spent[b.doing] ?? 0) + DT;
      if (B.surprises.quiet > quiet + 60 && b.t > 1) came.push(Math.round(b.t)); quiet = B.surprises.quiet;
      if (b.t >= next && b.did.has('packed')) { const r = rounds(); ammo[Math.round(b.t / 60)] = Object.values(r).join('/'); next = b.t + 300; }
      if (b.did.has('packed') && b.t % 1 < DT) { const r = rounds(); if (r.shells + r.bullets + r.cartridges + r.belt === 0) empty++; }
    };
    let row;
    try {
      const hurt = B.condition.hurt.bind(B.condition);
      B.condition.hurt = (amount, cause) => { killers[cause] = +((killers[cause] ?? 0) + amount).toFixed(2); hurt(amount, cause); };
      const end = await b.play(seconds);
      B.condition.hurt = hurt;
      for (let i = 0; i < 200 && end.dead; i++) B.update(DT);
      row = { seed, dealt: [...B.surprises.dealt].join(' '), came, ammo, empty, minutes: +(b.t / 60).toFixed(1), kin: B.family.members.map((m) => `${m.kin.name} ${m.where}`).join(', '), aboard: G.stage === 'rescued' ? B.leaving.aboard.length : 0, raids: B.raid.stage, end: G.stage === 'rescued' ? 'RESCUED' : end.dead ? document.querySelector('.end').children[1]?.textContent : 'still going', stage: G.stage, parts: ['battery', 'fuse', 'handset'].filter((p) => G.fitted.has(p) || B.bag.count(p)).length, coldest: end.coldest, harm: killers, spent: Object.fromEntries(Object.entries(spent).filter(([, v]) => v > 20).map(([k, v]) => [k, Math.round(v)])), log: b.log, box: end.dead ? b.box : undefined };
    } catch (e) { row = { seed, error: String(e.stack).slice(0, 300) }; }
    window.trials.push(row);
  }
  window.trialsDone = true;
}

/** Where every gun lies on each seed, in metres from home, without playing. */
export function guns(B, seeds) {
  return seeds.map((seed) => {
    B.loadSeed(seed);
    const S = B.world.shelters.list, h = B.home.plan, row = { seed };
    S.forEach((s) => s.stock.goods.concat(s.stock.lookout ? [{ what: 'rifle', count: 1 }] : []).forEach((g) => { if (['pistol', 'shotgun', 'rifle', 'machinegun', 'belt'].includes(g.what)) (row[g.what] ??= []).push(`${Math.round(Math.hypot(s.plan.x - h.x, s.plan.z - h.z))}m/${s.stock.people}p`); }));
    row.parts = S.filter((s) => s.stock.part).length;
    return row;
  });
}

/** Start (or go on with) a run and report after at most `wall` real milliseconds. */
export async function run(B, seconds, { wall = 25000, fresh = true, make = () => new Bot(B) } = {}) {
  window.requestAnimationFrame = () => 0;
  if (fresh) { B.beginAgain(); window.bot = make(); }
  const bot = window.bot, from = bot.t, began = performance.now();
  if (fresh || !window.botRunning) { window.botRunning = bot.play(seconds).then((r) => (window.botDone = r), (e) => (window.botDone = String(e.stack))); window.botDone = null; }
  while (!window.botDone && performance.now() - began < wall) await new Promise((r) => setTimeout(r, 150));
  if (window.botDone) window.botRunning = null;
  const at = B.player.position, local = B.home.toLocal(at.x, at.z);
  return JSON.stringify({
    done: typeof window.botDone === 'string' ? window.botDone : window.botDone !== null, t: Math.round(bot.t), msPerFrame: +((performance.now() - began) / ((bot.t - from) * 60)).toFixed(2), log: bot.log.slice(-40),
    at: [+local.x.toFixed(1), +local.z.toFixed(1)], health: +B.condition.health.toFixed(2), heat: +B.cold.heat.toFixed(2), coldest: +(bot.coldest ?? 1).toFixed(2), hour: +B.clock.hour.toFixed(1), weather: B.weather.front?.name,
    bag: B.bag.list.map((i) => i.id + i.count).join(' '), gear: B.loadout.owned.join(' '), stove: B.fires.list.find((f) => f.stove?.shelter === B.home)?.fuel | 0, door: [B.home.open, B.home.door.body],
    dead: B.zombies.list.filter((z) => z.position.distanceTo(at) < 60).map((z) => `${z.key}:${z.mood}:${z.position.distanceTo(at) | 0}`), wolves: B.wolves.list.length,
  });
}

/** From the doorstep of the shelter that has it, can he walk in and pick this up? Seconds taken for each seed, or what stopped him. */
export async function reachable(B, seeds, what = 'machinegun') {
  window.requestAnimationFrame = () => 0;
  const out = {};
  for (const seed of seeds) {
    B.loadSeed(seed); B.CONFIG.wolves.enabled = false; B.zombies.scan = () => {};
    for (const z of [...B.zombies.list]) B.zombies.remove(z);
    const s = B.world.shelters.list.find((q) => q.stock.goods.some((g) => g.what === what)), d = s?.layout?.door, w = s?.toWorld(d?.x ?? 0, 5);
    if (!s) { out[seed] = 'none in this world'; continue; }
    const f = B.world.freeSpot(w.x, w.z, 0.5); B.goTo(f.x, f.z);
    const bot = new Bot(B); let t = 0;
    for (; t < 60 && B.pickups.list.some((p) => p.what === what && Math.hypot(p.x - s.plan.x, p.z - s.plan.z) < 9); t += DT) {
      B.condition.restore(1); B.cold.heat = 1; bot.t += DT; bot.wait -= DT;
      if (bot.once) { dispatchEvent(new KeyboardEvent('keyup', { code: bot.once })); bot.once = null; }
      bot.fetch((p) => p.what === what, 12); B.update(DT);
    }
    bot.still(); const p = B.pickups.list.find((q) => q.what === what);
    out[seed] = `${s.plan.kind} ` + (t < 60 ? `${t.toFixed(1)}s` : `STUCK at ${JSON.stringify(s.toLocal(bot.at.x, bot.at.z))}, it is at ${JSON.stringify(p && s.toLocal(p.x, p.z))}`);
    await new Promise((r) => setTimeout(r));
  }
  return out;
}
