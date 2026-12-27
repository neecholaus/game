import { AdditiveBlending, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, Quaternion, ShaderMaterial, Vector3, CylinderGeometry } from 'three';
import { DEG } from '../core/math';
import { CONFIG } from '../config';
import type { Guns } from '../gear/firearms';
import { FIREARMS, type FirearmId } from '../gear/firearms';
import type { Puffs } from '../render/Puffs';
import type { World } from '../world/World';
import type { Foes } from './Foes';
import { startOf, trace, type Struck } from './Ballistics';

const CASES = 24;
interface Case { at: Vector3; brass: boolean; speed: Vector3; spin: Vector3; turn: Quaternion; rest: boolean }

/** Anyone who can fire a gun: the player, or someone living out here. */
export interface Shooter {
  readonly guns: Guns;
  readonly heading: number;
  /** Carries plain guns, with nothing to quiet them. */
  readonly bare?: boolean;
  /** What the shot is meant for. */
  readonly mark3: Vector3;
  /** A point on the line he looks along, level with him, if he aims by eye. */
  readonly eyeline?: Vector3 | null;
  /** Everyone this one's shots can hit. */
  readonly foes: Foes;
  shoulderPoint(out: Vector3): Vector3;
  gunPoint(where: 'muzzle' | 'ejection', out: Vector3): Vector3;
}

/** What happens when a shell goes off: where the pellets go, and the flash, smoke and spent case. */
export class Gunfire {
  readonly group = new Group();
  /** Everything one shot hit, for sound and blood. */
  onHits: (hits: Struck[], by: Shooter, id: FirearmId, share: number, from: Vector3) => void = () => {};
  private light = new PointLight(0xffb060, 0, 26, 1.6);
  private flash: Mesh<PlaneGeometry, ShaderMaterial>;
  private age = 9;
  private size = 1;
  private cases: Case[] = [];
  private oldest = 0;
  private hulls = new InstancedMesh(new CylinderGeometry(0.0105, 0.0105, 0.062, 8), new MeshStandardMaterial({ color: 0x8e2119, roughness: 0.6 }), CASES);
  private bases = new InstancedMesh(new CylinderGeometry(0.0115, 0.0115, 0.016, 8).translate(0, -0.032, 0), new MeshStandardMaterial({ color: 0xb48a3c, roughness: 0.35, metalness: 0.5 }), CASES);
  private muzzle = new Vector3();
  private dir = new Vector3();
  private drift = new Vector3();
  private matrix = new Matrix4();
  private one = new Vector3(1, 1, 1);
  private none = new Vector3(1e-4, 1e-4, 1e-4);
  private small = new Vector3(0.52, 1.4, 0.52);
  private quat = new Quaternion();

  constructor() {
    this.flash = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uHeat: { value: 0 }, uTurn: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uHeat, uTurn; varying vec2 vP;
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x) + uTurn;
          float star = 0.42 + 0.3 * pow(abs(cos(a * 2.5)), 5.0) + 0.16 * pow(abs(cos(a * 4.0 + 1.0)), 7.0);
          float k = pow(clamp(1.0 - r / star, 0.0, 1.0), 1.4) * uHeat;
          gl_FragColor = vec4(vec3(5.0, 2.6, 0.9) * k + vec3(6.0, 5.0, 3.5) * k * k, 1.0);
        }`,
    }));
    this.flash.visible = false;
    for (const m of [this.hulls, this.bases]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(DynamicDrawUsage); }
    this.group.add(this.light, this.flash, this.hulls, this.bases);
  }

  /** Rounds still in the air. */
  private flying: { at: Vector3; speed: Vector3; left: number; share: number; from: Vector3; by: Shooter; id: FirearmId }[] = [];

  /** Send one round off on a curve that meets the line of sight where the sights are set. */
  private launch(id: FirearmId, by: Shooter, from: Vector3, dir: Vector3): void {
    const { speed, zero } = FIREARMS[id].flight!;
    // Aimed up by just what it will have fallen by then.
    const v = dir.clone().multiplyScalar(speed);
    v.y += (4.905 * zero) / speed;
    this.flying.push({ at: from.clone(), speed: v, left: by.guns[id].numbers.range, share: 1, from: from.clone(), by, id });
  }
  private fly(world: World, puffs: Puffs, dt: number): void {
    for (const b of [...this.flying]) {
      // Short steps, so the curve is true whatever the frame rate.
      for (let t = 0; t < dt && b.left > 0; t += 0.012) {
        const h = Math.min(0.012, dt - t), far = b.speed.length() * h, dir = b.speed.clone().normalize();
        const hit = trace(world, b.by.foes, b.at, dir, far);
        if (!hit) { b.at.addScaledVector(b.speed, h); b.speed.y -= 9.81 * h; b.left -= far; continue; }
        this.scatter(hit, dir, puffs, 1.6);
        this.onHits([hit], b.by, b.id, b.share, b.from);
        if (hit.what === 'building' && b.share === 1) { b.share = CONFIG.rifle.throughWood; b.at.copy(hit.at).addScaledVector(dir, 0.4); b.left -= hit.distance; } else b.left = 0;
      }
      if (b.left <= 0) this.flying.splice(this.flying.indexOf(b), 1);
    }
  }

  /** One pull of the trigger from whichever gun someone holds. */
  fire(id: FirearmId, player: Shooter, world: World, puffs: Puffs): void {
    const { foes } = player, { pellets, spread, range } = player.guns[id].numbers;
    const size = (this.size = (player.bare && FIREARMS[id].bare?.flash) || FIREARMS[id].flash), smoke = player.bare && FIREARMS[id].bare ? 1 : FIREARMS[id].smoke ?? 1;
    const from = startOf(world, player);
    const aim = player.mark3.clone().sub(from).normalize();
    const across = new Vector3(aim.z, 0, -aim.x).normalize(), up = across.clone().cross(aim).negate();
    const hits: Struck[] = [];
    for (let i = 0; i < pellets; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * Math.tan(spread * DEG);
      this.dir.copy(aim).addScaledVector(across, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      if (FIREARMS[id].flight) { this.launch(id, player, from, this.dir); continue; }
      const hit = trace(world, foes, from, this.dir, range);
      if (hit) hits.push(hit);
    }
    for (const h of hits) this.scatter(h, aim, puffs, FIREARMS[id].chips ?? 1);

    player.gunPoint('muzzle', this.muzzle);
    this.age = 0;
    this.flash.material.uniforms.uTurn.value = Math.random() * 6;
    this.flash.position.copy(this.muzzle).addScaledVector(aim, 0.14);
    this.light.position.copy(this.muzzle).addScaledVector(aim, 0.35);
    for (let i = 0; i < 14 * size * smoke; i++) {
      this.drift.copy(aim).multiplyScalar(1 + Math.random() * 6).add(this.dir.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5));
      puffs.emit(this.muzzle, this.drift, 0.8 + Math.random() * 1.1, 0.12 + Math.random() * 0.22, 0.16, [0.6, 0.6, 0.62], -0.15);
    }
    for (let i = 0; i < 7 * size; i++) {
      this.drift.copy(aim).multiplyScalar(5 + Math.random() * 9).add(this.dir.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(3));
      puffs.emit(this.muzzle, this.drift, 0.18 + Math.random() * 0.15, 0.02, 1, [6, 2.6, 0.7], 4);
    }
    if (hits.length) this.onHits(hits, player, id, 1, from);
  }

  /** Snow, bark or splinters where a pellet lands. */
  private scatter(h: Struck, aim: Vector3, puffs: Puffs, much: number): void {
    if (h.what === 'body') return;
    const snow = h.what === 'ground';
    for (let i = 0; i < (snow ? 3 : 4) * much; i++) {
      this.drift.copy(aim).multiplyScalar(-(0.6 + Math.random() * 1.6)).add(this.dir.set(Math.random() - 0.5, Math.random() * (snow ? 1.4 + much : 1), Math.random() - 0.5).multiplyScalar(0.6 + 0.4 * much));
      if (snow) puffs.emit(h.at, this.drift, 0.7, 0.13, 0.4); else puffs.emit(h.at, this.drift, 0.5, 0.03, 1, [0.55, 0.4, 0.26], 8);
    }
  }

  /** Throw a spent case out to the right. */
  eject(id: FirearmId, player: Shooter): void {
    const at = player.gunPoint('ejection', new Vector3()), h = player.heading;
    const side = 1.6 + Math.random() * 0.6;
    const c: Case = {
      at, brass: FIREARMS[id].brass, rest: false, turn: new Quaternion().random(), spin: new Vector3(Math.random() * 14, Math.random() * 14, 6),
      speed: new Vector3(-Math.cos(h) * side - Math.sin(h) * 0.4, 1.9 + Math.random() * 0.5, Math.sin(h) * side - Math.cos(h) * 0.4),
    };
    if (this.cases.length < CASES) this.cases.push(c); else { this.cases[this.oldest] = c; this.oldest = (this.oldest + 1) % CASES; }
  }

  clear(): void { this.cases = []; this.flying = []; this.oldest = 0; this.age = 9; }

  update(world: World, camera: { quaternion: Quaternion }, puffs: Puffs, dt: number): void {
    this.fly(world, puffs, dt);
    this.age += dt;
    const heat = this.age < 0.07 ? 1 - this.age / 0.07 : 0;
    this.light.intensity = 34 * heat * this.size;
    this.flash.visible = heat > 0;
    this.flash.quaternion.copy(camera.quaternion);
    this.flash.scale.setScalar(this.size).multiplyScalar(0.75 + 0.3 * (1 - heat));
    this.flash.material.uniforms.uHeat.value = heat;
    this.cases.forEach((c, i) => {
      if (!c.rest) {
        c.speed.y -= 9.81 * dt;
        c.at.addScaledVector(c.speed, dt);
        const spin = c.spin.length();
        if (spin > 0.1) c.turn.premultiply(this.quat.setFromAxisAngle(this.drift.copy(c.spin).divideScalar(spin), spin * dt));
        const ground = world.heightAt(c.at.x, c.at.z) + 0.012;
        if (c.at.y < ground) {
          c.at.y = ground;
          // Snow swallows it; boards let it bounce once or twice.
          const hard = world.shelters.at(c.at.x, c.at.z) !== null && c.speed.y < -0.7;
          if (hard) { c.speed.multiplyScalar(0.4); c.speed.y = Math.abs(c.speed.y) * 0.8; c.spin.multiplyScalar(0.6); }
          else { c.rest = true; c.turn.setFromAxisAngle(this.drift.set(Math.cos(i * 2.1), 0, Math.sin(i * 2.1)), Math.PI / 2); }
        }
      }
      this.hulls.setMatrixAt(i, this.matrix.compose(c.at, c.turn, c.brass ? this.none : this.one));
      if (c.brass) this.matrix.compose(c.at, c.turn, this.small);
      this.bases.setMatrixAt(i, this.matrix);
    });
    for (const m of [this.hulls, this.bases]) { m.count = this.cases.length; m.instanceMatrix.needsUpdate = true; }
  }
}
