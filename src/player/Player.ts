import { planVault, vaultAt, vaultGrip, vaultRide, vaultSeconds, type Vault } from './vault';
import { Vector3, type InstancedMesh, Matrix4 } from 'three';
import type { Foes } from '../combat/Foes';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import { PROPS } from '../world/props/catalog';
import { closestOn, type PropInstance } from '../world/scatter';
import type { Mount } from './mount';
import { Ragdoll } from '../people/Ragdoll';
import type { World } from '../world/World';
import { AXE_LENGTH } from '../gear/axe';
import { GEAR } from '../gear/gear';
import type { Loadout } from '../gear/Loadout';
import type { Firearm } from '../gear/Firearm';
import { FIREARMS, FIREARM_IDS, isFirearm, type FirearmId } from '../gear/firearms';
import { Animator, type MotionState } from './Animator';
import { Dodge } from './Dodge';
import type { Throw } from '../combat/Throw';
import { Stamina } from './Stamina';
import type { SwingStyle } from './AxeSwing';
import { liked } from '../core/liked';
import { modelLook } from '../people/looks';
import { createPerson, type Person } from '../people/person';

export interface MoveIntent {
  x: number;
  z: number;
  run: boolean;
  swing: boolean;
  /** The button went down just now. */
  press?: boolean;
  /** Where to face and look whichever way the feet go, when the camera is aimed by hand. */
  aim: { heading: number; pitch: number } | null;
  /** Bring a gun up to the shoulder. */
  raise: boolean;
}

export interface SwingImpact {
  style: SwingStyle;
  /** What was struck, or null for a swing at the air or ground. */
  target: PropInstance | null;
  material: 'wood' | 'stone';
  point: Vector3;
  heading: number;
  /** 1 for a full blow, less for one made on the move. */
  power: number;
}

const STILL = new Vector3();

/** Movement rules: momentum, slopes, deep snow, open water and solid props. */
export class Player {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly rig: Person = createPerson(modelLook(liked.model), true);
  readonly animator = new Animator(this.rig);
  heading = 0;
  snowDepth = 0;
  /** Called as a swing begins to whistle, and when it lands. */
  /** An axe coming round: a quick one or a full one, at someone or at wood. */
  onWhoosh: (light: boolean, foe: boolean) => void = () => {};
  onImpact: (hit: SwingImpact) => void = () => {};
  private swingHeading = 0;
  /** Stepping round on the spot to catch up with where the head is looking. */
  private pivoting = false;
  readonly loadout: Loadout = this.animator.loadout;
  readonly guns = this.animator.guns;
  /** Which gun he has chosen, if it is one. */
  get gunId(): FirearmId | null { const id = this.loadout.chosen; return isFirearm(id) ? id : null; }
  get gun(): Firearm | null { return this.gunId && this.guns[this.gunId]; }
  /** How far a gun is up, 0 to 1, and the spot in the world it is pointed at. */
  raise = 0;
  readonly mark3 = new Vector3();
  private steady = 0;
  private aimDir = new Vector3(0, 0, 1);
  /** Tied to something that drags: 0 for nothing, 1 for all he can manage. Set by the Sled. */
  drag = 0;
  towing = false;
  /** What he is sitting on or in. Set through `getOn`. */
  mount: Mount | null = null;
  /** Leaning into a turn, and hauling at the starting cord, 0 to 1 through a pull. */
  leaning = 0;
  pulling = 0;
  /** Going too fast to be taken hold of. */
  /** On his way out of here: nothing can take hold of him any more. */
  safe = false;
  get hurtles(): boolean { return this.safe || this.dodges || this.judo !== null || this.mount !== null && Math.hypot(this.velocity.x, this.velocity.z) > 3.2; }
  readonly stamina = new Stamina();
  private dodge = new Dodge();
  /** Going over, up to where he comes back onto his feet and can bring a gun up. */
  get rolling(): boolean { const d = this.dodge.now; return d !== null && d.roll && d.t < CONFIG.dodge.upAgain; }
  /** Throwing himself out of the way right now. */
  get dodges(): boolean { return this.dodge.evades; }
  onDodge: (roll: boolean) => void = () => {};
  /** Came over on to his shoulder. */
  onRoll: () => void = () => {};
  /** Out of the way, the way he is asked to go, or back if nowhere. False if he cannot. */
  evade(): boolean {
    if (this.mount || this.leap || this.tumble || this.down || this.grabbed || this.judo?.held || this.prone || this.towing || this.pushing || !this.dodge.ready) return false;
    if (this.carrying) { this.onHandsFull(); return false; }
    const { x, z } = this.wish, asked = Math.hypot(x, z) > 0.01, way = asked ? Math.atan2(x, z) : this.heading + Math.PI;
    const speed = Math.hypot(this.velocity.x, this.velocity.z), roll = this.running && speed > 1.8 && Math.abs(wrapAngle(way - this.heading)) < 2.2;
    if (!this.stamina.spend(CONFIG.stamina[roll ? 'roll' : 'step'], true)) return false;
    this.judo = null;
    this.dodge.start(way, roll, Math.max(this.frail, this.shiver));
    this.task = null; this.stumbling = 0;
    this.animator.swing.cancel();
    this.onDodge(roll);
    return true;
  }
  /** Tried to swing with full arms. */
  onHandsFull: () => void = () => {};
  private load: InstancedMesh | null = null;
  /** Someone small is in his arms. */
  private cradling = false;
  /** How much the load weighs you down, 0 to 1. */
  private burden = 0;
  /** The direction being asked for, whether or not anything is in the way. */
  readonly wish = { x: 0, z: 0 };
  /** Bent over a round, rolling it along. Set by Rolling. */
  pushing = false;
  private again = false;
  /** One of the dead he is throwing down. */
  private judo: Throw | null = null;
  /** Where the one that has hold of him stands, if any has. */
  held: Vector3 | null = null;
  /** Both feet on the ground and a hand to spare. */
  get canGrapple(): boolean { return !this.mount && !this.down && !this.carrying && !this.towing && this.low < 0.3 && !this.leap && !this.tumble && !this.judo && !this.dodge.now && !this.toss; }
  grapple(t: Throw): void {
    this.judo = t; this.task = null; this.stumbling = 0; this.held = null;
    this.animator.swing.cancel();
    this.prone = this.sneaking = false;
  }
  /** Hauls against whatever has hold of him. */
  wrench(much: number): void { this.struggle += much; if (much > 0.05) { const s = Math.random() < 0.5 ? -1 : 1; this.animator.jolt.hit(s, 0.4, 0.45); } }
  /** Something being done on one knee. Moving abandons it. */
  private task: { left: number; done: () => void } | null = null;
  /** Collapsed: no input gets through. */
  down = false;
  /** Where the nearest threat within reach stands, if any. An axe goes for that before any tree. */
  foe: (heading: number, reach: number) => Vector3 | null = () => null;
  /** Whether that one is down on the ground. */
  foeLow: () => boolean = () => false;
  /** Everyone his shots can hit. Set once in main. */
  foes!: Foes;
  private facingFoe = false;
  /** How cold and how hurt he is, 0 to 1 each. They show in how he stands and what he can manage. */
  shiver = 0;
  frail = 0;
  /** Bent low, to be quiet and hard to see. */
  sneaking = false;
  /** Flat on the ground, and how far down he has got, 0 to 1. He counts as sneaking there too. */
  prone = false;
  low = 0;
  /** How well what he lies in hides him, 0 to 1. Set from outside. */
  cover = 0;
  /** Seconds the gun stays out while lying down. Otherwise his hands are for crawling. */
  private gunOut = 0;
  /** A shot asked for in the middle of loading, and how long it is still wanted. */
  private due = 0;
  /** Something has hold of him, and how long he has been pulling away. */
  grabbed = false;
  /** By the leg, so that he cannot take a step. */
  rooted = false;
  struggle = 0;
  /** How badly he holds an aim, 0 to 1. */
  private running = false;
  /** How hard he is running, 0 to 1, whatever is in his hands. */
  get jostled(): number { return !this.running ? 0 : smoothstep(1.4, 2.4, Math.hypot(this.velocity.x, this.velocity.z)); }
  get unsteady(): number { return clamp(0.12 + 0.75 * this.shiver + 0.55 * this.frail + 0.4 * clamp(Math.hypot(this.velocity.x, this.velocity.z) / 2) - (this.prone ? 0.22 : this.sneaking ? 0.08 : 0) + (this.mount ? CONFIG.snowmobile.aimsWorse : 0)); }

  /** Drop flat. False if he cannot just now. */
  lieDown(): boolean {
    if (this.mount || this.prone || this.down || this.carrying || this.towing || this.grabbed || this.leap || this.animator.swing.active) return false;
    this.prone = this.sneaking = true;
    this.task = null;
    return true;
  }
  /** Up to a crouch, or all the way. */
  getUp(stand = false): void { if (this.down) return; this.prone = false; this.sneaking = !stand; }
  /** Have the gun out, even lying down. */
  /** Only a gun is any use down there. */
  private get gunWanted(): boolean { return this.gunOut > 0 && isFirearm(this.loadout.chosen); }
  wantGun(): void { this.gunOut = CONFIG.player.gunStaysOut; }

  /** A torch takes one hand, which leaves only quick, weak swings. */
  torch = false;
  /** A throw with the left hand: how far through it he is, and what to do as it leaves him. */
  private toss: { t: number; release: (() => void) | null } | null = null;
  get tossing(): boolean { return this.toss !== null; }
  /** Throw something with the left hand. False if he cannot. */
  throwLeft(release: () => void): boolean {
    if (this.toss || this.down || this.task || this.carrying || this.leap || this.grabbed) return false;
    this.toss = { t: 0, release };
    return true;
  }
  /** Off the ground: over an obstacle, or just a hop. */
  private leap: { t: number; seconds: number; lift: number; over: Vault | null } | null = null;
  onLand: (hard: number) => void = () => {};
  private weak = false;
  private target: PropInstance | null = null;
  /** The spot on the target being struck. */
  private mark = { x: 0, z: 0 };
  private next = new Vector3();
  private probe = new Vector3();

  constructor(private world: World) {}

  /** Sit on it. Only a pistol can stay in his hand. */
  getOn(m: Mount): void {
    this.mount = m;
    this.prone = this.sneaking = false;
    this.low = 0;
    this.task = null;
    this.leap = null;
    if (this.loadout.chosen && this.loadout.chosen !== 'pistol') this.loadout.put(null);
    this.follow(m);
  }
  private follow(m: Mount): void { this.dodge.stop(); this.position.copy(m.position); this.velocity.copy(m.velocity); this.heading = wrapAngle(m.heading); }
  /** On his own feet, here. */
  stand(x: number, z: number): void {
    this.position.set(x, this.world.heightAt(x, z), z);
    this.velocity.set(0, 0, 0);
  }
  /** Off his feet, at `speed` metres a second that way. He gathers himself into a roll, and gets up when it is over. */
  fling(way: number, speed: number, lift = 2): void {
    if (this.tumble) return;
    const sin = Math.sin(way), cos = Math.cos(way), v = new Vector3(sin * speed, lift, cos * speed);
    // His feet are caught first and the rest of him goes on over them.
    const rag = new Ragdoll(this.rig.object, this.rig.bones, v, new Vector3(cos, 0, -sin).multiplyScalar(1 + speed * 0.32));
    rag.tuck = clamp(speed / 6, 0.25, 1);
    rag.onThump = (hard) => this.onThump(hard);
    this.tumble = { rag, rising: 0 };
    this.leap = null; this.task = null; this.stumbling = 0; this.untilTrip = 4; this.dodge.stop(); this.judo = null;
    this.animator.swing.cancel();
  }
  /** Down and rolling, or getting up from it. */
  private tumble: { rag: Ragdoll; rising: number } | null = null;
  /** From going over until he is back on his feet. */
  get tumbling(): boolean { return this.tumble !== null; }
  get fallen(): boolean { return this.tumble !== null && this.tumble.rising === 0; }
  /** Came down on something, metres a second. */
  onThump: (hard: number) => void = () => {};
  /** Caught his foot: `fell` if he went down. */
  onTrip: (fell: boolean) => void = () => {};
  /** Seconds left of being off balance, and before he can trip again. */
  private stumbling = 0;
  private untilTrip = 0;
  /** How fast he was going until just now, whatever has stopped him since. */
  private stride = 0;

  private roll(dt: number): void {
    const { rag } = this.tumble!, { position: at } = this;
    rag.update(dt, this.world);
    rag.middle(at); at.y = this.world.heightAt(at.x, at.z);
    rag.velocity(this.velocity).setY(0);
    const { heading } = rag.lies();
    this.heading = heading; this.running = false; this.raise = 0;
    this.loadout.update(true, dt);
    for (const id of FIREARM_IDS) this.guns[id].update(dt);
    this.rig.object.position.copy(at);
    rag.apply(this.rig.object, this.rig.bones);
    if (this.down || rag.age < 0.6 || (rag.still < 0.12 && rag.age < 3.5)) return;
    this.velocity.set(0, 0, 0);
    this.prone = this.sneaking = true; this.low = 1;
    this.animator.rootY = at.y;
    this.tumble!.rising = 0.001;
  }
  /** Something underfoot. He may save himself, or go over it. */
  private trip(falls: number): void {
    this.untilTrip = 2.5;
    const speed = Math.hypot(this.velocity.x, this.velocity.z), way = Math.atan2(this.velocity.x, this.velocity.z), fell = Math.random() < falls;
    this.onTrip(fell);
    if (fell) return this.fling(way, Math.max(3, speed * 0.85), 0.9);
    const off = wrapAngle(way - this.heading);
    this.animator.jolt.hit(Math.sin(off), Math.cos(off), 0.85);
    this.stumbling = 0.6;
  }
  /** Caught by the foot: thrown forward, and running to get his feet back under him. `t` from 0 to 1. */
  private lurch: { t: number; way: number; pace: number } | null = null;
  /** Nothing holds him, but he is pitched off his balance the way he was going, and has to catch it. */
  stagger(way = Math.atan2(this.velocity.x, this.velocity.z)): void {
    this.lurch = { t: 0, way, pace: CONFIG.falls.lurchPace * (1 + 0.12 * Math.hypot(this.velocity.x, this.velocity.z)) };
    this.untilTrip = 3; this.task = null; this.raise = 0; this.steady = 0;
    this.onTrip(false);
  }
  /** Running, is there anything to catch his foot on? */
  private watchStep(wasX: number, wasZ: number, asked: number, dt: number): void {
    const c = CONFIG.falls;
    this.stumbling = Math.max(0, this.stumbling - dt); this.untilTrip -= dt;
    asked = this.stride = this.running ? Math.max(asked, this.stride - 9 * dt) : 0;
    if (!c.trips || !this.running || this.leap || this.prone || this.carrying || this.untilTrip > 0 || asked < c.tripsAbove || dt <= 0) return;
    const got = Math.hypot(this.position.x - wasX, this.position.z - wasZ) / dt, { x, z } = this.wish;
    if (got < asked * 0.45) {
      const p = this.world.propsNear(this.position.x + x * 0.5, this.position.z + z * 0.5, 2.5).find((o) => { const v = PROPS[o.kind].vault, n = closestOn(o, this.position.x, this.position.z); return o.radius > 0 && v !== undefined && v * o.scale < 0.95 && Math.hypot(n.x - this.position.x, n.z - this.position.z) < o.radius + CONFIG.player.radius + 0.12; });
      if (p) { this.velocity.set(x * asked, 0, z * asked); this.trip(c.overThings); }
      return;
    }
    const drop = -this.gradient(x, z);
    if (drop > c.steep && Math.random() < c.steepChance * (drop / c.steep) * dt) this.trip(c.falls);
    else if (Math.max(this.frail, this.shiver) > 0.65 && Math.random() < 0.07 * dt) this.trip(c.falls);
  }

  /** Swap in a new world without rebuilding the character. */
  enter(world: World, x: number, z: number): void {
    this.world = world;
    this.mount = null; this.judo = null; this.held = null; this.lurch = null;
    this.tumble = null; this.leap = null; this.sunk = 0;
    this.dodge.stop(); this.stamina.refill();
    this.position.set(x, world.heightAt(x, z), z);
    this.animator.rootY = this.position.y;
    this.prone = this.sneaking = false;
    this.low = 0;
    this.velocity.set(0, 0, 0);
  }

  update(intent: MoveIntent, dt: number): void {
    const cfg = CONFIG.player;
    if (this.dodge.update(dt)) this.onRoll();
    if (this.down || this.grabbed) this.dodge.stop();
    if (this.judo) { this.judo.update(dt); if (this.judo.over || this.down) this.judo = null; }
    if (this.fallen) { this.stamina.update(0, true, 0, dt); return this.roll(dt); }
    if (this.stamina.winded && !this.mount) intent = { ...intent, run: false };
    if (this.down) intent = { x: 0, z: 0, run: false, swing: false, aim: null, raise: false };
    // Committed, until it has left his hands.
    const judo = this.judo;
    if (judo?.held) intent = { ...intent, x: 0, z: 0, run: false, swing: false, press: false, raise: false };
    const ready = this.loadout.ready, trigger = intent.swing && ready !== null && GEAR[ready].use === 'shoot';
    if (this.lurch && this.lurch.t < 0.6) intent = { ...intent, raise: false, swing: false, press: false };
    this.shoulder(intent.raise, trigger && !(this.lurch && this.lurch.t < 0.6), isFirearm(ready), trigger && intent.press === true, dt);
    if (this.mount) return this.sit(this.mount, intent, dt);
    if (this.prone) {
      if (this.carrying || this.towing || this.grabbed) this.getUp(true);
      const armed = this.gunId !== null;
      if (armed && (intent.raise || intent.swing || this.raise > 0 || this.gun!.loading)) this.wantGun();
      // An axe needs him off the ground: he gets up, and swings if it is still asked for.
      if (intent.swing && !armed) this.getUp();
      intent = { ...intent, run: false, swing: false };
    }
    this.gunOut = Math.max(0, this.gunOut - dt);
    this.low = clamp(this.low + (this.prone ? dt : -dt) / cfg.proneSeconds);
    // Only something with an edge can be swung.
    if (intent.swing && (ready === null || GEAR[ready].use !== 'swing') && !this.carrying) intent = { ...intent, swing: false };
    const moving = Math.hypot(intent.x, intent.z) > 0.01;
    const dodge = this.dodge.now;
    if (dodge) intent = { ...intent, swing: false, run: false };
    this.running = intent.run && moving;
    this.wish.x = intent.x;
    this.wish.z = intent.z;
    this.snowDepth = damp(this.snowDepth, this.world.siteAt(this.position.x, this.position.z).snowDepth, 8, dt);

    if (intent.run || this.carrying || this.down) this.sneaking = false;
    let speed = moving ? (this.prone ? cfg.crawlSpeed : this.sneaking ? cfg.sneakSpeed : intent.run ? cfg.runSpeed : cfg.walkSpeed) : 0;
    speed *= 1 - cfg.snowDrag * clamp(this.snowDepth / 0.6);
    // Getting down and up takes his feet from under him.
    speed *= 1 - 0.75 * Math.sin(Math.PI * this.low);
    if (this.leap || this.low > 0.25) intent = { ...intent, swing: false };
    const swing = this.animator.swing;
    if (this.task) {
      if (moving || intent.swing || this.down) this.task = null;
      else if ((this.task.left -= dt) <= 0) { const { done } = this.task; this.task = null; done(); }
    }
    // Asking again during a swing rolls straight into the next one as soon as this blow is spent.
    if (intent.swing && swing.spent) this.again = true;
    if ((intent.swing && !swing.active) || (this.again && swing.ready)) {
      this.again = false;
      if (this.carrying) this.onHandsFull(); else this.startSwing(intent.aim?.heading ?? this.heading, moving || this.torch);
    }
    if (!swing.active) this.again = false;
    const heavy = (share: number) => lerp(1, share, this.burden);
    // Setting off mid-swing takes the weight out of it, but never holds you in place.
    if (moving && swing.windingUp && !this.weak) { this.weak = true; swing.loosen(); }
    if (this.carrying) speed = Math.min(speed, cfg.walkSpeed) * heavy(CONFIG.inventory.carrySpeed);
    if (this.drag > 0) speed = Math.min(speed, cfg.walkSpeed * 1.35) * (1 - this.drag);
    speed *= (1 - (intent.run ? cfg.aimRunSlows : 0.35) * this.raise) * (1 - CONFIG.cold.slowest * this.shiver) * (1 - CONFIG.health.slowest * this.frail) * (1 - (this.loadout.inHand === this.gunId ? this.gun?.numbers.slows ?? 0 : 0));
    if (this.grabbed) { speed *= this.rooted ? 0 : 0.2; if (moving) this.struggle += dt * CONFIG.grapple.walks; }
    if (this.pushing) speed = Math.min(speed, cfg.walkSpeed * CONFIG.rolling.pushSpeed);
    if (moving && intent.aim !== null) speed *= this.strafeSpeed(intent.x, intent.z);
    // Rolled over to look behind, he has to come back round before he gets anywhere.
    if (this.prone && moving && intent.aim !== null) speed *= smoothstep(1.7, 0.9, Math.abs(wrapAngle(intent.aim.heading - this.heading)));
    if (this.stumbling > 0) speed *= 0.45;
    if (swing.active) speed *= swing.light ? cfg.lightSwingSpeed * swing.pull : cfg.swingMoveSpeed;
    if (moving) speed *= 1 - clamp(this.gradient(intent.x, intent.z), -0.15, 1) * cfg.slopeDrag;
    // In the air there is nothing to push against.
    const pickup = cfg.acceleration * heavy(CONFIG.inventory.carryPickup) * (this.leap ? CONFIG.drops.steers : 1);
    this.velocity.x = damp(this.velocity.x, intent.x * speed, pickup, dt);
    this.velocity.z = damp(this.velocity.z, intent.z * speed, pickup, dt);

    if (dodge) this.velocity.set(Math.sin(dodge.way), 0, Math.cos(dodge.way)).multiplyScalar(this.dodge.pace * (1 - 0.5 * cfg.snowDrag * clamp(this.snowDepth / 0.6)));
    if (this.lurch && (dodge || this.leap || this.down || this.grabbed || this.prone || (this.lurch.t += dt / CONFIG.falls.lurchSeconds) >= 1)) this.lurch = null;
    if (this.lurch) {
      // Stopped short, then headlong, and slower with each step.
      const { t, way, pace } = this.lurch, much = 1 - smoothstep(0.55, 1, t), v = pace * smoothstep(0.03, 0.17, t) * (1 - smoothstep(0.3, 0.95, t));
      this.velocity.set(lerp(this.velocity.x, Math.sin(way) * v, much), 0, lerp(this.velocity.z, Math.cos(way) * v, much));
    }
    if (swing.windingUp && this.target && !this.weak) this.squareUp(this.target);

    const { x: wasX, z: wasZ } = this.position, asked = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.leap?.over) this.crossOver(this.leap.over, dt); else if (this.leap) this.fly(dt); else this.step(dt);
    this.sunk = Math.max(0, this.sunk - dt * 2.2);
    this.watchStep(wasX, wasZ, asked, dt);
    this.stamina.update(this.running && !this.leap ? clamp(asked / cfg.runSpeed + 0.25) : 0, moving || dodge !== null, Math.max(this.frail, this.shiver), dt);
    if (this.fallen) return;
    const leap = this.leap;
    if (leap?.over && (leap.t += dt / leap.seconds) >= 1) {
      this.leap = null;
      this.onLand(1);
    }

    let turnRate = 0;
    const striking = !this.weak && (swing.windingUp || (swing.active && this.target));
    // Standing still, the head looks round first and the body follows once it has to.
    const off = intent.aim === null ? 0 : Math.abs(wrapAngle(intent.aim.heading - this.heading));
    if (off > (this.toss ? 0.06 : 1.15)) this.pivoting = true;
    // Lying down he stays put and rolls to look, until he crawls. Getting up, he comes round to face it.
    const stays = this.prone && intent.aim !== null && !moving;
    if (this.low > 0 && !this.prone && off > 0.06) this.pivoting = true;
    if (off < 0.06 || moving || stays) this.pivoting = false;
    const levelled = this.raise > 0.05 && intent.aim !== null;
    const round = judo?.held ? judo.faces : this.grabbed && this.held && !levelled && !swing.active ? Math.atan2(this.held.x - this.position.x, this.held.z - this.position.z) : null;
    const faced = this.heading;
    // Going over, he faces the way he rolls, and taken hold of or throwing, what he has hold of.
    if (round !== null) { this.pivoting = false; this.heading = wrapAngle(this.heading + wrapAngle(round - this.heading) * (1 - Math.exp(-(judo ? 18 : 10) * dt))); }
    else if (dodge?.roll) { const before = this.heading; this.heading = wrapAngle(before + wrapAngle(dodge.way - before) * (1 - Math.exp(-22 * dt))); }
    else if (!stays && (moving || striking || this.pivoting || levelled)) {
      const before = this.heading;
      const face = striking ? this.swingFacing() : levelled ? Math.atan2(this.mark3.x - this.position.x, this.mark3.z - this.position.z) : this.prone && intent.aim ? this.crawlFacing(intent.aim.heading, intent.x, intent.z) : intent.aim?.heading ?? Math.atan2(intent.x, intent.z);
      const turn = wrapAngle(face - before);
      this.heading = wrapAngle(before + turn * (1 - Math.exp(-lerp(cfg.turnSpeed, cfg.crawlTurn, this.low) * heavy(CONFIG.inventory.carryTurn) * dt)));
      turnRate = wrapAngle(this.heading - before) / Math.max(dt, 1e-3);
    }
    // Coming up out of a throw he turns away from it no faster than he straightens.
    if (judo && !judo.held) { const most = 7 * smoothstep(CONFIG.grapple.free, 1, judo.t) * dt; this.heading = wrapAngle(faced + clamp(wrapAngle(this.heading - faced), -most, most)); }
    const event = swing.update(dt, swing.light ? cfg.lightSwingSeconds : cfg.swingSeconds * (this.facingFoe ? cfg.foeHaste : 1) * (1 + 0.3 * Math.max(this.shiver, this.frail)));
    // Belts, ropes, logs and fires all want his hands.
    this.loadout.update(this.carrying || this.task !== null || this.down || (this.low > 0.1 && !this.gunWanted) || (this.pushing && !swing.active) || (this.leap?.over ?? null) !== null, dt);
    for (const id of FIREARM_IDS) this.guns[id].update(dt);
    this.aimDir.copy(this.mark3).sub(this.position).setY(this.mark3.y - this.position.y - this.shoulderHeight).normalize();
    if (this.toss) {
      this.toss.t += dt / 0.72;
      if (this.down || this.toss.t >= 1) { this.toss.release?.(); this.toss = null; }
    }
    this.animator.update({
      toss: this.toss?.t ?? null, dodge: this.dodge.pose(this.heading), judo, held: this.grabbed ? this.held : null,
      shiver: this.shiver, frail: this.frail, sneaking: this.sneaking, prone: this.low, armed: this.gunWanted || this.raise > 0,
      aim: this.aimDir, raise: this.raise, towing: this.towing,
      position: this.position, velocity: this.velocity, heading: this.heading, turnRate, snowDepth: this.snowDepth,
      look: intent.aim && { turn: wrapAngle(intent.aim.heading - this.heading), pitch: intent.aim.pitch },
      carrying: this.carrying, kneeling: this.task !== null || this.down, torch: this.torch, pushing: this.pushing && !this.animator.swing.active,
      leap: this.leaping(), sunk: this.sunk, lurch: this.lurch && { t: this.lurch.t, off: wrapAngle(this.lurch.way - this.heading), pace: Math.hypot(this.velocity.x, this.velocity.z) },
      heightAt: this.leap?.over?.ground ?? ((x, z) => this.world.heightAt(x, z)),
    }, dt);
    if (this.tumble) {
      // Out of however he landed, on to his hands and knees, and up.
      const t = this.tumble, was = t.rising;
      t.rising += dt / 0.7;
      t.rag.apply(this.rig.object, this.rig.bones, 1 - smoothstep(0, 1, t.rising));
      if (was < 0.45 && t.rising >= 0.45 && this.prone && !this.down) this.getUp(true);
      if (t.rising >= 1) this.tumble = null;
    }
    // As the arm comes over.
    if (this.toss?.release && this.toss.t > 0.47) { this.toss.release(); this.toss.release = null; }
    if (event === 'whoosh') this.onWhoosh(swing.light, this.facingFoe);
    if (event === 'land') this.land(intent.aim?.heading ?? this.heading);
  }

  /** Riding: the machine does the moving, and he leans, steers and shoots. */
  private sit(m: Mount, intent: MoveIntent, dt: number): void {
    this.follow(m);
    this.running = this.pivoting = false;
    this.stamina.update(0, false, 0, dt);
    this.snowDepth = damp(this.snowDepth, 0, 8, dt);
    if (this.grabbed && Math.hypot(intent.x, intent.z) > 0.01) this.struggle += dt * CONFIG.grapple.walks;
    const { swing } = this.animator;
    swing.update(dt, CONFIG.player.lightSwingSeconds);
    this.loadout.update(this.pulling > 0, dt);
    for (const id of FIREARM_IDS) this.guns[id].update(dt);
    this.aimDir.copy(this.mark3).sub(this.position).setY(this.mark3.y - this.position.y - 1.15).normalize();
    this.animator.update({
      toss: null, shiver: this.shiver * 0.4, frail: this.frail, sneaking: false, prone: 0, armed: this.raise > 0,
      aim: this.aimDir, raise: this.raise, towing: false, position: this.position, velocity: STILL, heading: this.heading, turnRate: 0, snowDepth: 0,
      look: intent.aim && { turn: wrapAngle(intent.aim.heading - this.heading), pitch: intent.aim.pitch },
      carrying: false, kneeling: false, torch: false, pushing: false, leap: null, heightAt: (x, z) => this.world.heightAt(x, z),
      ride: { position: m.position, turn: m.turn, rests: m.rests, upright: m.upright, lean: this.leaning, pull: this.pulling, off: wrapAngle(Math.atan2(this.aimDir.x, this.aimDir.z) - this.heading) },
    }, dt);
  }

  /** The click that brought the gun up, still held. It takes another to fire. */
  private raising = false;
  /** Bring the gun up, fire at the next click, and keep it there a moment after. The right button brings it up as well. */
  private shoulder(aiming: boolean, trigger: boolean, ready: boolean, press: boolean, dt: number): void {
    const able = ready && !this.leap && !this.rolling && !this.task && !(this.torch && GEAR[this.gunId!].twoHanded);
    if (!ready) this.steady = 0;
    const lowered = !aiming && this.steady <= 0 && this.raise <= 0.96;
    if (!trigger) this.raising = false; else if (able && lowered) this.raising = true;
    // Any click breaks off loading. With the gun on its way up, a quick one counts even if the button is up again first.
    if (press && able && (this.gun!.breakOff() || (this.gun!.idle && this.gun!.chambered && this.raise <= 0.96)) && !this.raising) this.due = 1.5;
    if (!able) this.due = 0; else if (!this.gun!.loading) this.due = Math.max(0, this.due - dt);
    this.steady = trigger && able ? CONFIG.player.gunStaysUp : Math.max(0, this.steady - dt);
    const up = able && !this.gun!.loading && (aiming || trigger || this.steady > 0 || this.due > 0);
    this.lifted = up;
    this.raise = up ? Math.min(1, this.raise + dt / this.gun!.numbers.raiseSeconds) : Math.max(0, this.raise - dt / 0.35);
    if (!ready || this.rolling) for (const id of FIREARM_IDS) this.guns[id].stop();
    if (!able || this.raise <= 0.96) return;
    const { semi } = this.gun!.numbers;
    // One pull, one shot. A pull that comes a moment too soon after the last still counts.
    if (semi && press && !this.gun!.idle && this.gun!.chambered) this.due = 0.2;
    if (this.due > 0 && this.gun!.idle && this.gun!.chambered) { this.due = 0; this.gun!.trigger(); } else if (trigger && !this.raising && (!semi || press)) this.gun!.trigger();
  }

  private lifted = false;
  /** The gun is on its way up, or up already. */
  get lifting(): boolean { return this.lifted; }

  /** Where a place on the gun in his hands is in the world. */
  gunPoint(where: 'muzzle' | 'ejection', out: Vector3): Vector3 { const id = isFirearm(this.loadout.inHand) ? this.loadout.inHand : 'shotgun'; return this.animator.gear.place(id, FIREARMS[id].points[where], out); }
  /** Where shots are measured from: his shoulder, so a muzzle poking through a wall gains nothing. */
  /** Where the line he looks along passes him. */
  readonly eyeline = new Vector3();
  private get shoulderHeight(): number { return lerp(1.42, 0.4, this.low); }
  shoulderPoint(out: Vector3): Vector3 { return out.set(this.position.x, this.position.y + this.shoulderHeight, this.position.z); }

  /** Backing up and sidestepping are slower than walking the way you face. */
  private strafeSpeed(x: number, z: number): number {
    const { backSpeed, sideSpeed } = CONFIG.player;
    const forward = Math.cos(wrapAngle(Math.atan2(x, z) - this.heading));
    return lerp(sideSpeed, forward > 0 ? 1 : backSpeed, Math.abs(forward));
  }

  /** Crawling to one side he points himself partly that way and looks over his shoulder. Backwards, he backs up. */
  private crawlFacing(look: number, x: number, z: number): number {
    const off = wrapAngle(Math.atan2(x, z) - look), back = Math.abs(off) > 1.9;
    return look + clamp(back ? wrapAngle(off + Math.PI) : off, -0.8, 0.8);
  }

  private swingFacing(): number {
    const m = this.mark;
    return this.target ? Math.atan2(m.x - this.position.x, m.z - this.position.z) : this.swingHeading;
  }

  /** Standing things get a level cut, low things a downward one. */
  private startSwing(heading: number, moving: boolean): void {
    const foe = this.foe(heading, 3.4);
    this.facingFoe = foe !== null;
    this.target = foe ? null : this.findTarget(heading);
    this.weak = moving;
    this.stamina.spend(CONFIG.stamina.swing * (moving ? 0.6 : 1));
    this.swingHeading = foe ? Math.atan2(foe.x - this.position.x, foe.z - this.position.z) : heading;
    const chop = this.target && PROPS[this.target.kind].chop!;
    if (this.target) this.mark = closestOn(this.target, this.position.x, this.position.z);
    const under = foe !== null && !moving && this.foeLow();
    this.animator.swing.start(under ? 'down' : chop?.style ?? 'side', chop !== null && !moving, under ? 0.75 : moving ? (chop?.style === 'down' ? 0.45 : 0) : chop?.dip ?? 0, moving);
  }

  /** Vault whatever is just ahead, or hop if the way is clear. */
  jump(): void {
    if (this.mount || this.leap || this.fallen || this.down || this.grabbed || this.judo?.held || this.dodge.now || this.animator.swing.active) return;
    if (this.carrying) return this.onHandsFull();
    if (this.prone) return this.getUp(true);
    this.task = null;
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    // Go the way they are moving, or are trying to, or the way they face when standing still.
    const { wish, position: p } = this, way = speed > 0.4 ? Math.atan2(this.velocity.x, this.velocity.z) : Math.hypot(wish.x, wish.z) > 0.1 ? Math.atan2(wish.x, wish.z) : this.heading;
    const over = planVault(this.world, this.position, way, speed);
    this.stamina.spend(CONFIG.stamina.vault * (over ? 1 : 0.4));
    if (over) { this.leap = { t: 0, seconds: vaultSeconds(over), lift: over.lift, over }; return; }
    // At the top of a drop he goes over it, even from standing.
    const drops = p.y - this.world.heightAt(p.x + Math.sin(way) * 2.2, p.z + Math.cos(way) * 2.2) > CONFIG.drops.stepsOff;
    this.takeOff(Math.sqrt(2 * CONFIG.drops.gravity * CONFIG.player.hopHeight), drops ? 2.8 : speed > 0.4 ? 2.2 : 0, way);
  }

  private crossOver(v: Vault, dt: number): void {
    const leap = this.leap!, now = vaultAt(v, (leap.t + dt / leap.seconds) * leap.seconds), sin = Math.sin(v.way), cos = Math.cos(v.way);
    this.velocity.set(sin * now.speed, 0, cos * now.speed);
    this.position.x = v.from.x + sin * now.along; this.position.z = v.from.z + cos * now.along;
    // The snow under the obstacle does not matter; ease between where the feet left and where they land.
    if (v.path.length) this.position.y = vaultRide(v, now.along);
    else if (now.along < v.off) this.position.y = this.world.heightAt(this.position.x, this.position.z);
    else this.position.y = lerp(this.world.heightAt(v.from.x + sin * v.off, v.from.z + cos * v.off), v.to.y, smoothstep(v.off, v.end, now.along));
  }

  /** What the body needs to know to show it. */
  private leaping(): MotionState['leap'] {
    const { leap } = this;
    if (!leap) return null;
    if (!leap.over) {
      // Legs up as he leaves, and down for the ground just before he meets it.
      const left = this.untilGround, { age, up } = this.air;
      return { t: left > 0.2 ? Math.min(0.5, age * 2.2) : lerp(0.97, 0.6, left / 0.2), lift: 0, vault: null, y: this.position.y, falling: smoothstep(-3.2, -6, up) };
    }
    const v = leap.over, now = vaultAt(v, leap.t * leap.seconds);
    return { t: now.t, lift: now.lift, vault: { style: v.style, grip: vaultGrip(v, now.along), hold: v.hold } };
  }

  /** Where the left palm is in the world. */
  leftPalm(out: Vector3): Vector3 {
    this.rig.object.updateWorldMatrix(true, true);
    return this.rig.bones.handL.localToWorld(out.set(0.045, -0.045, 0.012));
  }

  /** Where a rope is held: in the left hand, or at the belt when that hand is needed. Call after he has been posed. */
  leftHand(out: Vector3): Vector3 {
    if (this.mount) return this.mount.hitched(out);
    const { inHand } = this.loadout, { bones } = this.rig;
    if (inHand === 'shotgun' || this.torch) { this.rig.object.updateWorldMatrix(true, true); return bones.hips.localToWorld(out.set(0.02, 0.1, -0.2)); }
    return this.leftPalm(out);
  }

  get carrying(): boolean { return this.load !== null || this.cradling; }
  get airborne(): boolean { return this.leap !== null || this.fallen || this.dodge.now !== null || this.judo !== null; }
  get canPush(): boolean { return !this.mount && !this.towing && !this.prone && this.raise < 0.3 && !this.leap && !this.down && !this.task && !this.animator.swing.active; }

  /** Move him bodily, when something solid needs the room. */
  nudge(x: number, z: number): void {
    if (this.mount) return;
    this.position.x += x;
    this.position.z += z;
    this.position.y = this.world.heightAt(this.position.x, this.position.z);
  }

  get busy(): boolean { return this.task !== null; }
  /** Knocked off whatever he was doing. */
  interrupt(): void { this.task = null; }

  /** Kneel and work for a while, then do something. */
  kneelFor(seconds: number, done: () => void): void { if (this.mount) return; if (this.prone) this.getUp(); this.task = { left: seconds, done }; }

  /** Fill the arms with a model, or empty them. */
  carry(mesh: InstancedMesh | null, scale = 1, weight = 0): void {
    this.burden = clamp(weight / CONFIG.inventory.heaviest);
    if (this.load) { this.rig.bones.chest.remove(this.load); this.load.dispose(); }
    this.load = this.rig.load = mesh;
    if (!mesh) return;
    mesh.setMatrixAt(0, new Matrix4());
    mesh.scale.setScalar(scale);
    mesh.rotation.z = -Math.PI / 2; // on its side, across the chest
    this.rig.bones.chest.add(mesh);
  }

  /** Take someone small up in both arms, or with no weight, empty them. */
  cradle(weight: number): void { this.cradling = weight > 0; if (!this.load) this.burden = clamp(weight / CONFIG.inventory.heaviest); }

  /** Where the carried thing is in the world. */
  carriedAt(): Vector3 { return this.rig.bones.chest.localToWorld(new Vector3(0, -0.15, 0.34)); }

  /** The nearest choppable thing within reach and roughly ahead. */
  findTarget(heading: number): PropInstance | null {
    let best: PropInstance | null = null;
    let bestScore = Infinity;
    for (const p of this.world.propsNear(this.position.x, this.position.z, 3.5)) {
      if (!PROPS[p.kind].chop) continue;
      const c = closestOn(p, this.position.x, this.position.z);
      const dx = c.x - this.position.x, dz = c.z - this.position.z;
      const gap = Math.hypot(dx, dz) - p.radius;
      const off = Math.abs(wrapAngle(Math.atan2(dx, dz) - heading));
      if (gap > CONFIG.player.swingReach || off > 1.1) continue;
      const score = gap + off * 0.8;
      if (score < bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  /** Shuffle to the distance where the blade meets the target, not the handle. */
  private squareUp(p: PropInstance): void {
    const dx = this.mark.x - this.position.x, dz = this.mark.z - this.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const speed = clamp((d - p.radius - PROPS[p.kind].chop!.stand) * 7, -1.8, 1.8);
    this.velocity.set((dx / d) * speed, 0, (dz / d) * speed);
  }

  private land(heading: number): void {
    const swing = this.animator.swing;
    // On the move, whatever is in the way by now is what gets hit.
    if (this.weak) this.target = this.foe(heading, 2.2) ? null : this.findTarget(heading);
    this.rig.object.updateWorldMatrix(true, true);
    const point = this.animator.gear.place('axe', new Vector3(0.1, AXE_LENGTH - 0.03, 0));
    this.onImpact({
      style: swing.style, target: this.target, point, heading: this.heading,
      material: this.target ? PROPS[this.target.kind].chop!.material : 'wood',
      power: this.weak ? CONFIG.player.weakPower : 1,
    });
  }

  private step(dt: number): void {
    const { x, z } = this.position;
    // Try the full move, then each axis alone, so walls slide rather than stick.
    const tries = [[this.velocity.x, this.velocity.z], [this.velocity.x, 0], [0, this.velocity.z]];
    const found = tries.find(([vx, vz]) => (vx || vz) && this.canEnter(x, z, vx, vz, dt));
    if (found) this.next.set(x + found[0] * dt, 0, z + found[1] * dt);
    else this.next.set(x, 0, z);

    this.world.resolveCollisions(this.next, CONFIG.player.radius, true);
    if (this.low > 0.3) {
      // Lying down he is long: his head and feet need room as well.
      for (const along of [0.62, -0.7]) {
        const ox = Math.sin(this.heading) * along * this.low, oz = Math.cos(this.heading) * along * this.low;
        this.probe.set(this.next.x + ox, 0, this.next.z + oz);
        this.world.resolveCollisions(this.probe, 0.17, true);
        this.next.x = this.probe.x - ox; this.next.z = this.probe.z - oz;
      }
    }
    const limit = CONFIG.world.size / 2 - 30;
    this.next.x = clamp(this.next.x, -limit, limit);
    this.next.z = clamp(this.next.z, -limit, limit);
    // Report the speed actually achieved, so legs stop when a tree does.
    if (dt > 0) this.velocity.set((this.next.x - x) / dt, 0, (this.next.z - z) / dt);
    this.position.set(this.next.x, this.world.heightAt(this.next.x, this.next.z), this.next.z);
    this.overEdge(x, z);
  }
  /** Where the ground goes from under him he leaves it at the speed he had, and falls. */
  private overEdge(wasX: number, wasZ: number): void {
    if (this.tumble || this.leap || this.low > 0.3) return;
    const { x, y, z } = this.position, vx = x - wasX, vz = z - wasZ, d = Math.hypot(vx, vz), c = CONFIG.drops;
    if (d < 1e-4) return;
    const f = this.world.gen.crags?.face(x, z);
    if (f && f.off > 0 && vx * f.ux + vz * f.uz < 0) return this.takeOff(1, c.clears);
    if (this.world.shelters.near(x, z)) return;
    // An edge, and not only a steep hill: level behind him and gone ahead.
    const sin = vx / d, cos = vz / d, falls = (on: number) => y - this.world.heightAt(x + sin * on, z + cos * on);
    if (falls(0.45) < 0.2 || falls(0.9) < c.stepsOff || falls(-0.6) > 0.25) return;
    // At a walk he will step off a low one, but never off anything high.
    const deep = falls(2.6) > c.walksOff;
    if (deep && !this.running) return;
    this.takeOff(this.running ? 1 : 0.6, deep ? c.clears : 2);
  }
  /** Off his feet, rising at `up` metres a second and going at least so fast, the way he is moving or else `way`. */
  private takeOff(up: number, least: number, way = Math.atan2(this.velocity.x, this.velocity.z)): void {
    const speed = Math.max(least, Math.hypot(this.velocity.x, this.velocity.z));
    this.dodge.stop(); this.task = null;
    this.velocity.set(Math.sin(way) * speed, 0, Math.cos(way) * speed);
    this.leap = { t: 0, seconds: 1, lift: 0, over: null };
    this.air = { up, age: 0, top: this.position.y, deep: least >= CONFIG.drops.clears || this.position.y - this.world.heightAt(this.position.x + Math.sin(way) * 2.6, this.position.z + Math.cos(way) * 2.6) > CONFIG.drops.walksOff };
  }
  /** Seconds until his feet reach whatever is under him now. */
  private get untilGround(): number {
    const { up } = this.air, g = CONFIG.drops.gravity, h = Math.max(0, this.position.y - this.world.heightAt(this.position.x, this.position.z));
    return (up + Math.sqrt(up * up + 2 * g * h)) / g;
  }
  private fly(dt: number): void {
    const { air, position: at, next } = this, c = CONFIG.drops, { crags } = this.world.gen;
    air.age += dt;
    air.up -= c.gravity * dt;
    let y = at.y + air.up * dt;
    // Going over a cliff he keeps clear of the face, however slowly he left the top.
    const f = crags?.face(at.x, at.z);
    if (f) { const out = -(this.velocity.x * f.ux + this.velocity.z * f.uz); if (out < c.clears) { this.velocity.x -= f.ux * (c.clears - out); this.velocity.z -= f.uz * (c.clears - out); } }
    next.set(at.x + this.velocity.x * dt, y, at.z + this.velocity.z * dt);
    const site = this.world.gen.sample(next.x, next.z);
    if ((site.waterDepth > 0 && site.ice === 0) || (!f && (crags?.bars(at.x, at.z, next.x, next.z) ?? 0) > 0)) next.set(at.x, y, at.z);
    this.world.resolveBody(next, CONFIG.player.radius);
    const limit = CONFIG.world.size / 2 - 30;
    next.x = clamp(next.x, -limit, limit); next.z = clamp(next.z, -limit, limit);
    if (dt > 0) this.velocity.set((next.x - at.x) / dt, 0, (next.z - at.z) / dt);
    const ground = this.world.heightAt(next.x, next.z), onFace = crags?.face(next.x, next.z) != null;
    const down = y <= ground;
    y = Math.max(y, ground);
    air.top = Math.max(air.top, y);
    at.set(next.x, y, next.z);
    if (down && air.up <= 0 && (!onFace || air.age > 4)) this.touchDown(air.top - y);
  }
  /** Back on the ground after falling so many metres. How he takes it depends on that, and on how fast he was going. */
  private touchDown(fell: number): void {
    const c = CONFIG.drops, speed = Math.hypot(this.velocity.x, this.velocity.z), way = speed > 0.3 ? Math.atan2(this.velocity.x, this.velocity.z) : this.heading;
    this.leap = null;
    this.sunk = clamp(fell / c.tumbles, 0, 1);
    if (fell > c.tumbles) { this.getUp(true); this.fling(way, Math.max(2.2, speed * 0.75), 1); this.onPlunge(fell); return; }
    if (fell < c.easy) return this.onLand(0.7);
    const rolls = fell > c.rolls && speed > 2.3 && !this.carrying && !this.towing;
    if (rolls) { this.dodge.start(way, true, this.burden); this.sunk = 0; } else { this.stumbling = 0.2 + fell * 0.13; this.velocity.multiplyScalar(0.35); }
    // Rolling takes much of the sting out of it.
    const { softens } = CONFIG.crags;
    if (fell > softens) this.onPlunge(softens + (fell - softens) * (rolls ? c.rollSaves : 1)); else this.onLand(0.8 + fell * 0.35);
  }
  private air = { up: 0, age: 0, top: 0, deep: false };
  /** On his way down from somewhere high, or head over heels at the bottom of it. */
  get plunging(): boolean { return this.air.deep && ((this.leap !== null && !this.leap.over) || this.fallen); }
  /** How deep his knees go under him just after landing, 0 to 1. */
  private sunk = 0;
  /** Came down from so many metres up, hard enough to hurt. */
  onPlunge: (high: number) => void = () => {};

  private canEnter(x: number, z: number, vx: number, vz: number, dt: number): boolean {
    const len = Math.hypot(vx, vz);
    if (len < 1e-4) return true;
    const ahead = 0.5;
    const s = this.world.gen.sample(x + vx * dt + (vx / len) * ahead, z + vz * dt + (vz / len) * ahead);
    if (s.waterDepth > 0 && s.ice === 0) return false;
    // At a walk he stops at the edge of a drop.
    const bars = this.world.gen.crags?.bars(x, z, x + vx * dt + (vx / len) * 0.3, z + vz * dt + (vz / len) * 0.3) ?? 0;
    if (bars > 0 || (bars < 0 && !this.running && !this.dodge.now && !this.leap)) return false;
    return this.gradient(vx / len, vz / len) < CONFIG.player.maxSlope;
  }

  private gradient(dx: number, dz: number): number {
    const { x, z } = this.position;
    return (this.world.heightAt(x + dx * 0.6, z + dz * 0.6) - this.world.heightAt(x, z)) / 0.6;
  }
}
