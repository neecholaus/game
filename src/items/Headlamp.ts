import { Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SpotLight, TorusGeometry, Vector3, type Object3D } from 'three';
import { CONFIG } from '../config';
import { damp } from '../core/math';

/** A lamp strapped over the hat. It shines from his forehead at whatever the camera is pointed at. */
export class Headlamp {
  readonly group = new Group();
  on = false;
  /** 0 to 1, as it warms up and dies away. */
  private glow = 0;
  /** Always in the scene, dark when off, because adding a light rebuilds every shader. */
  private light = new SpotLight(0xe9f0ff, 0);
  private lens = new MeshStandardMaterial({ color: 0xb9c4cc, roughness: 0.2, metalness: 0.1, emissive: new Color(0xe9f0ff), emissiveIntensity: 0 });
  private from = new Vector3();
  private way = new Vector3(0, 0, 1);
  private want = new Vector3();
  /** The snowmobile's lamp borrows this light while it is on, so there is never one more in the scene. */
  borrowed = 1;
  lent: { from: Vector3; at: Vector3 } | null = null;

  constructor(head: Object3D) {
    this.group.add(this.light, this.light.target);
    const dark = new MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.55 }), strap = new MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.95 });
    const worn = new Group(), band = new Mesh(new TorusGeometry(0.0905, 0.0075, 5, 32), strap), body = new Mesh(new CylinderGeometry(0.021, 0.024, 0.026, 14), dark), glass = new Mesh(new CylinderGeometry(0.0165, 0.0165, 0.004, 14), this.lens);
    band.rotation.x = Math.PI / 2;
    band.scale.set(1, 1.12, 2);
    body.rotation.x = glass.rotation.x = Math.PI / 2;
    body.position.z = 0.112;
    glass.position.z = 0.126;
    body.castShadow = true;
    // Over the turned-up edge of the beanie, measured from the head joint.
    worn.position.set(0, 0.178, -0.014);
    worn.add(band, body, glass);
    head.add(worn);
  }

  toggle(): boolean { return (this.on = !this.on); }
  save(): boolean { return this.on; }
  load(on: boolean): void { this.on = on === true; this.glow = this.on ? 1 : 0; }

  /** Call once he has been posed. `at` is what the camera is looking at. */
  update(head: Vector3, at: Vector3, dt: number): void {
    const c = CONFIG.headlamp;
    this.glow = damp(this.glow, this.on ? 1 : 0, this.on ? 18 : 26, dt);
    this.lens.emissiveIntensity = this.glow * 7;
    if (this.lent) ({ from: head, at } = this.lent);
    this.light.intensity = this.lent ? c.light * this.borrowed : this.glow < 0.004 ? 0 : c.light * this.glow;
    if (!this.light.intensity) return;
    // It swings a touch behind the eyes.
    this.way.lerp(this.want.copy(at).sub(head).normalize(), 1 - Math.exp(-c.follow * dt)).normalize();
    this.light.angle = (c.width * Math.PI) / 360;
    this.light.penumbra = c.softness;
    this.light.distance = c.range;
    this.light.decay = c.fade;
    this.light.position.copy(this.from.copy(head).addScaledVector(this.way, 0.2));
    this.light.target.position.copy(this.from).add(this.way);
    this.light.target.updateMatrixWorld();
  }
}
