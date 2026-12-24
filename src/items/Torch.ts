import { Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PointLight, Vector3 } from 'three';
import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import { createFlame, setFlame } from '../render/flame';
import type { Puffs } from '../render/Puffs';
import { shared } from '../render/uniforms';

const LENGTH = 0.46;

/** A burning stick held up in the left hand. */
export class Torch {
  readonly group = new Group();
  onOut: () => void = () => {};
  /** Seconds left. */
  private left = 0;
  private stick = new Group();
  private flame = createFlame(0.5, 0.62);
  /** Always in the scene, dark when unused, because adding a light rebuilds every shader. */
  private light = new PointLight(0xff9a4a, 0, CONFIG.torch.range, 1.45);
  private tip = new Vector3();
  private drift = new Vector3();
  private spark = 0;

  constructor() {
    const wood = new Mesh(new CylinderGeometry(0.017, 0.013, LENGTH, 7), new MeshStandardMaterial({ color: 0x5b4028, roughness: 0.95 }));
    const burnt = new Mesh(new CylinderGeometry(0.026, 0.02, 0.13, 7), new MeshStandardMaterial({ color: 0x120e0b, roughness: 1, emissive: new Color(0xff4a10), emissiveIntensity: 0.15 }));
    wood.position.y = LENGTH / 2 - 0.12;
    burnt.position.y = LENGTH - 0.15;
    wood.castShadow = true;
    this.stick.add(wood, burnt);
    this.stick.visible = false;
    setFlame(this.flame, 0);
    this.group.add(this.stick, this.flame, this.light);
  }

  get lit(): boolean { return this.left > 0; }

  ignite(): void { this.left = CONFIG.torch.burnSeconds; }
  snuff(): void { this.left = 0; }
  save(): number { return this.left; }
  load(left: number): void { this.left = left; }

  /** Call once the player has been posed. `palm` is where the left hand is. */
  update(palm: Vector3, heading: number, puffs: Puffs, dt: number): void {
    if (this.left > 0 && (this.left -= dt) <= 0) this.onOut();
    this.stick.visible = this.lit;
    // It burns lower over its last half minute, as a warning.
    const heat = this.lit ? 0.35 + 0.65 * smoothstep(0, 30, this.left) : 0;
    setFlame(this.flame, heat);
    if (!this.lit) { this.light.intensity = 0; return; }
    const sin = Math.sin(heading), cos = Math.cos(heading), time = shared.uTime.value;
    this.stick.position.copy(palm);
    this.stick.rotation.set(0.3, heading, -0.2, 'YXZ');
    this.stick.updateMatrixWorld();
    this.stick.localToWorld(this.tip.set(0, LENGTH - 0.13, 0));
    this.flame.position.copy(this.tip);
    // The light sits a little out from the flame, so it falls on the ground ahead and not all on his sleeve.
    const flicker = 0.9 + 0.07 * Math.sin(time * 12.7) * Math.sin(time * 5.3) + 0.05 * Math.sin(time * 27);
    this.light.position.set(this.tip.x + (sin * 0.45 + cos * 0.25), this.tip.y + 0.45, this.tip.z + (cos * 0.45 - sin * 0.25));
    this.light.intensity = CONFIG.torch.light * heat * flicker;
    this.spark -= dt;
    if (this.spark > 0) return;
    this.spark = 0.25 + Math.random() * 0.5;
    this.drift.set((Math.random() - 0.5) * 0.7, 1.2 + Math.random(), (Math.random() - 0.5) * 0.7);
    puffs.emit(this.tip, this.drift, 0.8, 0.014, 1, [5, 1.7, 0.35], 0.3);
  }
}
