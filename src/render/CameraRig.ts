import { PerspectiveCamera, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Input } from '../core/input';
import { clamp, damp, DEG, lerp, smoothstep, wrapAngle } from '../core/math';

/** Height of the lens above the player's feet when it is as low as it goes. */
const LOW_LENS = 0.4;
/** How gradually it slows down on the way there, in radians. */
const SOFT = 5 * DEG;
/** Looking up also draws the camera in, by up to this share of its distance. */
const DRAW_IN = 0.4;

/** Height above the player's feet that the aim point stays clear of. */
const HEADROOM = 1.8;

/**
 * How far the view has turned ahead of the camera's body. Within `rest` it simply stays put, so small
 * looks slide across the player without pushing them anywhere. Anything beyond that drains back to `rest`.
 */
class Drift {
  private raw = 0;
  /** `limit` is approached softly, so a fast flick never hits a wall. */
  update(turned: number, limit: number, settle: number, dt: number, rest = 0): number {
    if (limit <= 0) return (this.raw *= Math.exp(-settle * dt));
    this.raw = clamp(this.raw + turned, -limit * 2, limit * 2);
    const kept = clamp(this.raw, -rest, rest);
    this.raw = kept + (this.raw - kept) * Math.exp(-settle * dt);
    return limit * Math.tanh(this.raw / limit);
  }
  reset(): void { this.raw = 0; }
}

/**
 * Third-person camera in the hands of the mouse, with weight: the view leads and the body of the camera trails,
 * so the player slides across the frame during a turn and eases back to the middle after it.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(CONFIG.camera.fov, 1, 0.3, 500);
  readonly focus = new Vector3();
  /** Where the camera is being asked to point, and where it points after smoothing. */
  private aim = 0;
  private yaw = 0;
  private tiltAim = 0;
  private tilt = 0;
  private driftX = new Drift();
  private driftY = new Drift();
  private distance = CONFIG.camera.startDistance;
  private distanceTarget = this.distance;
  /** Angle between the view and the player. Positive puts them right of centre. */
  private aside = 0;
  /** Seconds since the view last turned much, and how much of the sideways offset is still kept. */
  private still = 0;
  private kept = 1;
  /** Right button: 0 at the normal distance, 1 fully zoomed in. Sights can hook in here later. */
  zoom = 0;
  private zooming = false;
  private jolt = 0;
  private joltAge = 9;
  private lead = new Vector3();
  private time = 0;
  private gaze = new Vector3();
  /** 0 outdoors, 1 over the shoulder inside a shelter. */
  room = 0;
  /** Set to 1 while a gun is up, and how far the camera has come in to look along it. */
  sighting = 0;
  sights = 0;
  /** How badly a raised gun wanders, 0 to 1. The view goes with it, so the dot never lies. */
  unsteady = 0;
  /** How hard running jerks the view, 0 to 1, and how far a gun is raised, which he steadies. */
  jostle = 0; levelled = 0;
  private jostled = 0;
  /** Degrees the gun in hand wanders at worst. */
  sway = 1;
  /** Which shoulder: 1 looks past the left one, putting him right of centre, and -1 past the right. Q changes it, and so does looking across him. */
  private shoulder = CONFIG.camera.startShoulder === 'left' ? 1 : -1;
  private shoulderNow = this.shoulder;
  /** Where between the two he is being carried to, by the look itself and then on to the side it was going. */
  private shoulderWay = this.shoulder;
  /** How far the mouse has lately turned the view, to the left if positive; how far just now; and for how long it has lain still. */
  private swung = 0;
  private turned = 0;
  private rested = 0;
  /** How briskly he goes on to that side: at once when asked with Q, easily after a look. */
  private carry = CONFIG.camera.crossEase;
  /** How much of the wanted distance the walls leave. */
  private space = 1;
  private pivot = new Vector3();
  private probe = new Vector3();
  /** Asks whether the camera may be somewhere. Set while the player is in a shelter. */
  walls: ((at: Vector3, margin: number) => boolean) | null = null;
  /** Asks whether a building or a rock outdoors fills a spot, so the camera can stay in front of it. */
  building: ((at: Vector3) => boolean) | null = null;
  /** Metres it may stand off from him before something solid, and before ground too steep to rise over. */
  private clearFor = Infinity;
  private bank = Infinity;
  /** How far down he is looking, as far as the camera's swing goes: 0 level, 1 at his feet. */
  round = 0;
  /** Set to 1 on a snowmobile. */
  riding = 0;
  private ridingNow = 0;
  /** How far it has come down behind him for going fast, 0 to 1. */
  private rushed = 0;
  /** Set to 1 at the wheel of the car: closer still, and lower. */
  cab = 0;
  private cabNow = 0;
  /** Set to 1 to look down over his shoulder at what is in front of him. */
  peer = 0;
  private peerNow = 0;
  /** How flat he is lying, 0 to 1: the camera goes down with him. */
  low = 0;

  /** The way the player should face to look at whatever is under the aim point. */
  get heading(): number {
    // They stand to one side of the line of sight, so meet it some way ahead.
    const reach = 14, off = Math.tan(this.aside) * this.distance + this.shoulderNow * this.beside;
    return wrapAngle(this.aim + Math.PI + Math.atan2(off, reach));
  }

  /** The spot in the world the middle of the view rests on, looking past the player. `level` keeps it from falling at their feet. */
  sight(player: Vector3, heightAt: (x: number, z: number) => number, out: Vector3, dir: Vector3): Vector3 {
    this.camera.getWorldDirection(dir);
    const from = this.camera.position;
    let t = Math.max(0, (player.x - from.x) * dir.x + (player.y + 1.6 - from.y) * dir.y + (player.z - from.z) * dir.z) + 1.5;
    for (let i = 0; i < 16; i++, t *= 1.22) { out.copy(from).addScaledVector(dir, t); if (t > 55 || out.y < heightAt(out.x, out.z)) break; }
    return out;
  }

  /** Metres the lens is behind him, along the way it looks. */
  behind(him: Vector3): number { const { x, z } = this.camera.position; return (x - him.x) * Math.sin(this.yaw) + (z - him.z) * Math.cos(this.yaw); }

  /** Metres the camera stands to one side of him outdoors: more from further back, none along a gun or indoors. */
  private get beside(): number {
    const { beside, startDistance } = CONFIG.camera;
    return beside * Math.min(1.6, this.distance / startDistance) * (1 - this.zoom) * (1 - this.room);
  }

  /** Set to 1 while he falls from somewhere high: it comes in as he leaves the edge, and goes down with him. */
  falling = 0;
  private fallingNow = 0;
  /** How far it has risen over the ground behind him. */
  private lifted = 0;
  /** 1 while something has hold of him: the view comes in on the two of them and will not keep still. */
  gripped = 0;
  private grippedNow = 0;
  /** Which shoulder it looks over. */
  get side(): number { return this.shoulder; }
  /** A knock from something heavy landing. 1 is a solid axe blow. */
  /** Told of every knock, for a controller to pass on. */
  onKick: (strength: number) => void = () => {};
  kick(strength: number): void { this.onKick(strength); this.jolt = strength; this.joltAge = 0; }

  /** How far above level the view has been tilted from its resting angle, for the head to match. */
  get gazePitch(): number {
    const base = this.basePitch();
    const wanted = base + this.tiltAim;
    // Resting counts as level, and the top of the range as the angle it really is.
    const range = base + CONFIG.camera.lookUp * DEG;
    return this.tiltAim < 0 ? ((base - wanted) / range) * CONFIG.camera.lookUp * DEG : -this.tiltAim * 0.7;
  }

  handleInput(input: Input, dt: number): void {
    const cfg = CONFIG.camera;
    const { x, y } = input.takeLook(dt);
    this.zooming = input.aiming;
    // Finer control while zoomed in.
    const speed = cfg.sensitivity * lerp(1, cfg.aimSensitivity, Math.max(this.zoom, this.sights));
    this.aim -= x * speed;
    // Turning back the other way soon wipes out what came before.
    this.turned = -x * speed;
    this.swung = this.swung * Math.exp(-(x * this.swung > 0 ? 14 : this.rested > 0.4 ? cfg.crossForgets : 0.15) * dt) + this.turned;
    this.rested = Math.abs(this.turned) > 1 * DEG * dt ? 0 : this.rested + dt;
    if (input.wasPressed('KeyQ')) this.swap();
    const base = this.basePitch();
    this.tiltAim = clamp(this.tiltAim + y * speed, -cfg.lookUp * DEG - base, cfg.lookDown * DEG - base);
    this.distanceTarget = clamp(this.distanceTarget * Math.exp(input.takeWheel() * 0.0012), cfg.minDistance, cfg.maxDistance);
  }

  private swap(): void { this.shoulder = -this.shoulder; this.swung = 0; this.carry = CONFIG.camera.crossEase; }

  /** Turn held keys into a world direction. */
  steer(x: number, y: number): { x: number; z: number } {
    const s = Math.sin(this.aim), c = Math.cos(this.aim);
    return { x: x * c - y * s, z: -x * s - y * c };
  }

  /** Come round with something he is riding, on top of whatever the mouse asks. */
  turnWith(by: number): void { this.aim += by * CONFIG.camera.ridesAlong; }

  /** Start out already close in. */
  beginIndoors(): void { this.room = this.space = 1; this.cabNow = this.cab; }

  save() { return { aim: this.aim, tilt: this.tiltAim, shoulder: this.shoulder }; }
  load(s: Omit<ReturnType<CameraRig['save']>, 'shoulder'> & { shoulder?: number }): void { if (s.shoulder) this.shoulder = this.shoulderNow = this.shoulderWay = Math.sign(s.shoulder); this.aim = this.yaw = s.aim; this.tiltAim = this.tilt = s.tilt; }

  /** Jump straight to a position, behind someone facing `heading`. */
  snapTo(target: Vector3, heading: number): void {
    this.focus.copy(target);
    this.lead.set(0, 0, 0);
    this.aim = this.yaw = heading + Math.PI;
    this.tiltAim = this.tilt = 0;
    this.lifted = 0; this.clearFor = Infinity;
    this.driftX.reset();
    this.driftY.reset();
  }

  update(target: Vector3, velocity: Vector3, heightAt: (x: number, z: number) => number, dt: number): void {
    const cfg = CONFIG.camera;
    this.time += dt;
    const yawBefore = this.yaw, tiltBefore = this.tilt;
    this.yaw = damp(this.yaw, this.aim, cfg.lookSmoothing, dt);
    this.tilt = damp(this.tilt, this.tiltAim, cfg.lookSmoothing, dt);
    const halfHeight = Math.tan(this.camera.fov * DEG * 0.5);
    const drift = Math.atan(cfg.lookDrift * halfHeight * this.camera.aspect);
    // Look left and the player slides right, staying a little to that side until the view comes back over them.
    // After a while without looking round, they drift back to the middle.
    const turning = Math.abs(this.yaw - yawBefore) / Math.max(dt, 1e-3) > cfg.recentreIgnores * DEG;
    this.still = turning ? 0 : this.still + dt;
    this.kept = this.still > cfg.recentreAfter ? damp(this.kept, 0, 0.7, dt) : Math.min(1, this.kept + dt * 2);
    const rest = Math.atan(cfg.shoulder * halfHeight * this.camera.aspect) * this.kept;
    // Level, he slides across the picture and the camera swings after him. The further down he looks, the more it goes round him with the mouse.
    const down = this.round = smoothstep(cfg.downTurns.from * DEG, cfg.downTurns.full * DEG, this.tilt);
    const lead = (this.aside = this.driftX.update(this.yaw - yawBefore, drift, cfg.lookSettle, dt, rest) * (1 - cfg.downTurns.holds * down));
    const lagY = this.driftY.update(this.tilt - tiltBefore, Math.atan(cfg.lookDrift * 0.5 * halfHeight), cfg.lookSettle, dt);

    this.distance = damp(this.distance, this.distanceTarget, 7, dt);
    this.zoom = damp(this.zoom, this.zooming ? 1 : 0, 9, dt);
    // Up to the gun it goes fast and stops short, by heading for somewhere a little past it. Back out is gentler.
    const comeIn = (from: number) => Math.min(1, damp(from, 1 + cfg.sights.firm, cfg.sights.comesIn, dt));
    this.sights = this.sighting ? comeIn(this.sights) : damp(this.sights, 0, cfg.sights.ease, dt);
    const squeezed = this.squeezed(heightAt);
    this.room = this.sighting ? comeIn(this.room) : damp(this.room, this.walls || this.peer ? 1 : squeezed, cfg.indoors.ease, dt);
    if (this.room < 0.002) this.room = 0;
    const { room } = this;
    const close = this.close, fov = lerp(lerp(cfg.fov, cfg.aimFov, this.zoom), lerp(close.fov, close.fov * 0.62, this.zoom * (1 - this.sights)), room);
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.near = lerp(0.3, 0.07, room);
      this.camera.updateProjectionMatrix();
    }
    // Looking steeply down brings the lens in over his head, where it would only spin. Stand further off to keep it going round him.
    const wide = (1 + (cfg.downTurns.wider - 1) * down) * lerp(1, 0.68, this.grippedNow) * lerp(1, CONFIG.camera.falling, this.fallingNow);
    const reach = wide * lerp(this.rush('distance') * lerp(1, cfg.prone.distance, this.low) * lerp(this.distance, Math.max(cfg.aimNearest, this.distance * cfg.aimDistance), this.zoom), close.distance * lerp(1, 0.75, this.zoom * (1 - this.sights)), room);
    this.peerNow = damp(this.peerNow, this.peer, 4, dt);
    this.cabNow = damp(this.cabNow, this.cab, 6, dt);
    this.ridingNow = damp(this.ridingNow, this.riding, 2.5, dt);
    this.grippedNow = damp(this.grippedNow, this.gripped, this.gripped ? 7 : 3.5, dt);
    this.fallingNow = damp(this.fallingNow, this.falling, this.falling ? 9 : 2, dt);
    const pace = Math.hypot(velocity.x, velocity.z);
    this.rushed = damp(this.rushed, this.zooming ? 0 : this.riding ? smoothstep(2, 9, pace) : smoothstep(2, 3, pace), 2.5, dt);
    // Looking round carries him across the picture, as far as it turns and at whatever pace. Nothing holds him in the middle:
    // the side he is going to is remembered, and once he is on his way there he goes on to it by himself.
    if (!this.zooming && !this.sighting && !this.peer && !this.cab) {
      this.shoulderWay = clamp(this.shoulderWay + this.turned / (cfg.crossTurn * 0.5 * DEG), -1, 1);
      const to = this.turned && this.turned * this.shoulder < 0 && (this.shoulderWay * this.shoulder < 0 || this.swung * this.shoulder < -cfg.crossAfter * DEG) ? -this.shoulder : this.shoulder;
      if (to !== this.shoulder) { this.shoulder = to; this.carry = cfg.crossCarries; }
      // Looking the other way, but not yet far enough to mean it, he is left where the look put him until it is over.
      if (this.turned * this.shoulder >= 0 && (this.swung * this.shoulder >= 0 || this.rested > 0.4)) this.shoulderWay = damp(this.shoulderWay, this.shoulder, this.carry, dt);
    } else this.shoulderWay = damp(this.shoulderWay, this.shoulder, cfg.crossEase, dt);
    this.turned = 0;
    this.shoulderNow = damp(this.shoulderNow, this.shoulderWay, cfg.crossEase, dt);
    const tall = lerp(lerp(1, 1.45, this.zoom) * lerp(1, cfg.prone.height, this.low), close.height, room), follow = lerp(cfg.follow, 13, room);
    this.lead.x = damp(this.lead.x, velocity.x * cfg.lookAhead * (1 - room), lerp(1.8, 6, room), dt);
    this.lead.z = damp(this.lead.z, velocity.z * cfg.lookAhead * (1 - room), lerp(1.8, 6, room), dt);
    this.focus.x = damp(this.focus.x, target.x + this.lead.x, follow, dt);
    this.focus.y = damp(this.focus.y, target.y, lerp(follow * 0.8, 20, this.fallingNow), dt);
    this.focus.z = damp(this.focus.z, target.z + this.lead.z, follow, dt);

    // The camera's body sits where the view was a moment ago.
    const orbit = this.yaw - lead;
    // It sinks as the view rises, easing to a stop just above the snow. Past that the view tilts and draws in.
    const wanted = this.basePitch() + this.tilt;
    // Close in there is less room to sink before the snow, and it may go most of the way under his shoulder.
    const lowest = Math.asin(clamp((LOW_LENS - tall) / reach, lerp(-0.5, -0.86, room), 0));
    const ease = (angle: number) => lowest + SOFT * Math.log1p(Math.exp(Math.min(30, (angle - lowest) / SOFT)));
    const pitch = ease(wanted - lagY);
    const upward = ease(wanted) - wanted;
    const distance = reach * (1 - DRAW_IN * smoothstep(0, 40 * DEG, upward));
    const flat = Math.cos(pitch) * distance;
    const p = this.camera.position;
    const sin = Math.sin(orbit), cos = Math.cos(orbit);
    // Aim at a spot ahead of the player, which sets them lower in the frame. Looking down
    // stretches that gap on screen, so shorten it to keep them at the same height.
    const ahead = cfg.frameAhead * (1 - 0.55 * this.ridingNow) * distance * Math.min(1, Math.sin(this.basePitch()) / Math.max(0.01, Math.sin(pitch)));
    const back = flat - ahead;
    p.set(this.focus.x + sin * back, this.focus.y + tall + Math.sin(pitch) * distance, this.focus.z + cos * back);

    const clearance = lerp(LOW_LENS, 1.2, smoothstep(0, 12 * DEG, pitch)) * (1 - room * 0.7);
    // Rise over any hill between the camera and the player.
    const level0 = p.y;
    for (let t = 0.15; t <= 1.01; t += 0.17) {
      // Not over a cliff at his back: it stays on this side of that.
      if (t * back > this.bank - 0.3) break;
      const ground = heightAt(lerp(this.focus.x, p.x, t), lerp(this.focus.z, p.z, t)) + clearance * t;
      const ray = lerp(this.focus.y + tall, p.y, t);
      if (ground > ray) p.y += (ground - ray) / t;
    }
    // Up at once, and down again gently.
    // Never by more than it takes for a hill: a bank just behind him would send it into the sky.
    const lift = Math.min(p.y - level0, Math.max(0, back) * (Math.tan(Math.min(1.4, Math.max(0, pitch) + cfg.climbs * DEG)) - Math.tan(Math.max(0, pitch))) + clearance);
    this.lifted = lift > this.lifted ? damp(this.lifted, lift, 18, dt) : damp(this.lifted, lift, 5, dt);
    p.y = level0 + this.lifted;

    // Look past the player, turned by however far the view leads the body.
    this.gaze.set(this.focus.x - sin * ahead, this.focus.y + tall, this.focus.z - cos * ahead).sub(p);
    this.gaze.applyAxisAngle(this.camera.up, lead);
    this.gaze.y -= Math.tan(lagY) * flat;
    // Keep the middle of the view above the player's head, so they never cover what is aimed at.
    const level = Math.hypot(this.gaze.x, this.gaze.z);
    const angle = Math.atan2(this.gaze.y, level);
    const overHead = Math.atan2(this.focus.y + lerp(this.rush('middle', HEADROOM), 0.75, this.low) - p.y, flat);
    const raise = Math.max(0, overHead - angle) * (1 - room) + upward;
    if (raise > 0) this.gaze.y = level * Math.tan(Math.min(1.45, angle + raise));
    this.gaze.add(p);
    // Outdoors too it looks past one shoulder. Positive `shoulderNow` has him right of centre, so the camera goes left.
    const beside = -this.shoulderNow * this.beside;
    p.x += cos * beside; p.z -= sin * beside;
    this.gaze.x += cos * beside; this.gaze.z -= sin * beside;
    if (room > 0) this.overShoulder(p, orbit, dt);
    this.stayInFront(p, orbit, tall, heightAt, dt);
    if (this.fallingNow > 0.01) {
      // Over the lip behind him, not through it.
      p.y = Math.max(p.y, heightAt(p.x, p.z) + 0.3);
      // Keep him in the picture all the way down, whatever is still being looked at.
      const g = this.gaze.sub(p), flat2 = Math.hypot(g.x, g.z), now = Math.atan2(g.y, flat2), him = Math.atan2(target.y + 0.9 - p.y, Math.max(0.3, Math.hypot(target.x - p.x, target.z - p.z)));
      const least = Math.max(-1.35, him + 0.5 * this.camera.fov * 0.5 * DEG);
      if (now > least) g.y = flat2 * Math.tan(lerp(now, least, this.fallingNow));
      g.add(p);
    }
    this.camera.lookAt(this.gaze);
    const wander = this.unsteady * this.sights * this.sway * DEG;
    if (wander > 0) {
      const t = this.time;
      this.camera.rotateY((Math.sin(t * 1.3) + 0.6 * Math.sin(t * 2.9 + 1) + 0.25 * Math.sin(t * 17)) * wander);
      this.camera.rotateX((Math.sin(t * 1.7 + 2) + 0.5 * Math.sin(t * 3.7) + 0.25 * Math.sin(t * 19)) * wander * 0.8);
    }
    this.jostled = damp(this.jostled, this.jostle, 8, dt);
    if (this.jostled > 0.01) {
      // Side to side with each stride, up and down with each footfall, and never quite the same twice.
      const t = this.time, { runSway, aimRunSway } = CONFIG.player, much = this.jostled * lerp(runSway, this.sway * aimRunSway, this.levelled) * DEG;
      this.camera.rotateY((Math.sin(t * 8.2) + 0.7 * Math.sin(t * 3.1 + 1)) * much);
      this.camera.rotateX((Math.sin(t * 16.4 + 0.5) * 0.7 + 0.6 * Math.sin(t * 4.3)) * much);
    }
    if (this.grippedNow > 0.01) { const t = this.time, much = this.grippedNow * DEG; this.camera.rotateY((Math.sin(t * 6.3) + 0.6 * Math.sin(t * 11.7)) * 0.55 * much); this.camera.rotateX(Math.sin(t * 8.9 + 1) * 0.45 * much); this.camera.rotateZ(Math.sin(t * 5.1) * 1.3 * much); }
    this.joltAge += dt;
    if (this.joltAge < 1) this.camera.rotateX(-this.jolt * 0.007 * Math.sin(this.joltAge * 38) * Math.exp(-this.joltAge * 9));

    // Lean into the turn, and carry a little of each step.
    const stride = Math.hypot(velocity.x, velocity.z) * cfg.lookSway * 0.001;
    this.camera.rotateZ(clamp((this.yaw - yawBefore) / Math.max(dt, 1e-3), -3, 3) * 0.006 + Math.sin(this.time * 4.6) * stride);
    this.camera.rotateX(Math.sin(this.time * 9.2 + 0.6) * stride * 0.7);
    this.camera.rotateY(Math.sin(this.time * 4.1) * stride * 0.8);
    this.camera.updateMatrixWorld();
  }

  /** 1 with a wall, a rock or a cliff right behind him, falling to 0 once there is room for the usual view. */
  private squeezed(heightAt: (x: number, z: number) => number): number {
    this.bank = Infinity;
    if (this.walls) return 0;
    const back = this.yaw, most = 9, cfg = CONFIG.camera, sin = Math.sin(back), cos = Math.cos(back);
    // How steeply the usual view would look down on him from there, and a little more, which it may rise to clear a hill.
    const rise = Math.tan(clamp(this.outdoorPitch() + this.tilt + cfg.climbs * DEG, 0.12, 1.3));
    let tight = 0;
    for (let d = 0.2; d < most; d += 0.25) {
      const x = this.focus.x + sin * d, z = this.focus.z + cos * d;
      if (heightAt(x, z) > this.focus.y + 1.05 + d * rise) { this.bank = d; return Math.max(tight, 1 - smoothstep(2.5, most, d)); }
      // A rock may stand in front of a cliff, so look on past it.
      if (!tight && this.building?.(this.probe.set(x, this.focus.y + 1 + d * Math.max(0.35, rise * 0.8), z))) tight = 1 - smoothstep(2.5, most, d);
    }
    return tight;
  }

  /** Outdoors, come in close rather than end up inside a wall or a cliff behind him, and ease back as he walks away. */
  private stayInFront(p: Vector3, orbit: number, tall: number, heightAt: (x: number, z: number) => number, dt: number): void {
    if (this.walls) { this.clearFor = Infinity; return; }
    const solid = (at: Vector3) => (this.building?.(at) ?? false) || ((this.bank < Infinity || this.room > 0.3) && Math.max(heightAt(at.x, at.z), heightAt(at.x + Math.sin(orbit) * 0.2, at.z + Math.cos(orbit) * 0.2)) + 0.2 > at.y);
    // It swings round a place beside his head, so that however near it comes it is never behind his hat.
    const from = this.pivot.set(this.focus.x, this.focus.y + tall, this.focus.z), aside = -this.shoulderNow * (this.beside + this.close.aside * this.room), sin = Math.sin(orbit), cos = Math.cos(orbit);
    const beside = (to: number) => { for (let i = 1; i <= 6; i++) if (solid(this.probe.set(from.x + (cos * to * i) / 6, from.y, from.z - (sin * to * i) / 6))) return (i - 1) / 6; return 1; };
    const out = beside(aside);
    // Rock at that shoulder too: over the other one, if there is room.
    if (out < 0.7 && this.room > 0.5 && Math.abs(this.shoulderNow - this.shoulder) < 0.1 && beside(-aside) === 1) this.swap();
    from.x += cos * aside * out; from.z -= sin * aside * out;
    const length = from.distanceTo(p);
    let free = Infinity;
    if (this.building || this.bank < Infinity || this.room > 0.3) for (let d = 0.1; d < length; d += 0.12) if (solid(this.probe.lerpVectors(from, p, d / length))) { free = Math.max(d - 0.25, CONFIG.camera.indoors.nearest); break; }
    if (free < length) this.clearFor = damp(Math.min(this.clearFor, length), free, free < this.clearFor ? lerp(16, 9, this.fallingNow) : 3, dt);
    else if (this.clearFor < length - 0.01) this.clearFor = damp(this.clearFor, length, 3, dt);
    else this.clearFor = Infinity;
    if (this.clearFor >= length) return;
    this.reachTo.copy(p);
    p.lerpVectors(from, this.reachTo, this.clearFor / length);
    // Nowhere to go but where he is: look over the top of him.
    p.y += 0.42 * this.room * (1 - smoothstep(0.22, 0.42, Math.hypot(p.x - this.focus.x, p.z - this.focus.z)));
    this.gaze.add(p).sub(this.reachTo);
  }

  /** Step to one side of him, then come forward until nothing solid is in the way. */
  private overShoulder(p: Vector3, orbit: number, dt: number): void {
    const { room, pivot, probe } = this, close = this.close;
    pivot.set(this.focus.x, this.focus.y + close.height, this.focus.z);
    // How far something can go from `from` towards `to`, as a share of the way.
    const free = (from: Vector3, to: Vector3, margin: number) => {
      if (!this.walls) return 1;
      for (let i = 1; i <= 16; i++) if (!this.walls(probe.lerpVectors(from, to, i / 16), margin)) return (i - 1) / 16;
      return 1;
    };
    // Positive `shoulderNow` has him right of centre, so the camera goes left.
    const aside = -this.shoulderNow * close.aside * room;
    const side = this.sideways.set(Math.cos(orbit) * aside, 0, -Math.sin(orbit) * aside);
    side.multiplyScalar(free(pivot, this.reachTo.copy(pivot).add(side), 0.1));
    p.add(side);
    this.gaze.add(side);
    pivot.add(side);
    const room_ = free(pivot, p, 0.12);
    // Come in at once, go back out gently.
    this.space = room_ < this.space ? damp(this.space, room_, 22, dt) : damp(this.space, room_, 3, dt);
    const share = lerp(1, Math.min(this.space, room_ + 0.06), smoothstep(0.35, 0.9, room));
    const x = p.x, y = p.y, z = p.z;
    p.lerpVectors(pivot, this.reachTo.set(x, y, z), share);
    this.gaze.x += p.x - x;
    this.gaze.y += p.y - y;
    this.gaze.z += p.z - z;
  }
  /** The close framing now: indoors, along a gun, or part way between. */
  private get close(): { fov: number; distance: number; height: number; aside: number; pitch: number } {
    const { indoors: a, sights: b } = CONFIG.camera, k = this.sights, at = this.framing;
    at.fov = lerp(a.fov, b.fov, k); at.distance = lerp(a.distance, b.distance, k); at.height = lerp(a.height, b.height, k) * lerp(1, CONFIG.camera.prone.close, this.low);
    at.aside = lerp(a.aside, b.aside, k); at.pitch = lerp(a.pitch, b.pitch, k);
    // Lying down his back is stretched out behind his shoulders, so come further up beside them.
    const flat = k * this.low; at.distance *= lerp(1, b.lyingIn, flat); at.aside *= lerp(1, b.lyingOut, flat); at.height += b.lyingUp * flat;
    for (const [c, n] of [[CONFIG.camera.cab, this.cabNow], [CONFIG.camera.peer, this.peerNow]] as const) {
      at.fov = lerp(at.fov, c.fov, n); at.distance = lerp(at.distance, c.distance, n); at.height = lerp(at.height, c.height, n); at.aside = lerp(at.aside, c.aside, n); at.pitch = lerp(at.pitch, c.pitch, n);
    }
    return at;
  }
  private framing = { fov: 0, distance: 0, height: 0, aside: 0, pitch: 0 };
  private sideways = new Vector3();
  private reachTo = new Vector3();

  /** A ground point some way into the view, where shadows matter most. */
  pointAhead(distance: number, out: Vector3): Vector3 {
    return out.set(this.focus.x - Math.sin(this.yaw) * distance, this.focus.y, this.focus.z - Math.cos(this.yaw) * distance);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** What is left of a distance or an angle at this speed. */
  private rush(what: 'distance' | 'pitch' | 'middle', usual = 1): number { const { running, riding } = CONFIG.camera; return lerp(usual, lerp(running[what], riding[what], this.ridingNow), this.rushed); }

  private basePitch(): number { return lerp(this.outdoorPitch(), this.close.pitch * lerp(1, CONFIG.camera.prone.pitch, this.low) * DEG, this.room); }
  /** The same with nothing close behind him. */
  private outdoorPitch(): number {
    const cfg = CONFIG.camera, zoom = (this.distance - cfg.minDistance) / (cfg.maxDistance - cfg.minDistance);
    return lerp(cfg.pitchNear, cfg.pitchFar, clamp(zoom)) * this.rush('pitch') * lerp(1, cfg.prone.pitch, this.low) * DEG;
  }
}
