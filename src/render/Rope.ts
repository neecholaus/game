import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';

const PARTS = 14, SIDES = 5;

/** A rope between two moving points, hanging by however much it is slack. */
export class Rope {
  readonly mesh: Mesh;
  private position = new BufferAttribute(new Float32Array((PARTS + 1) * SIDES * 3), 3);
  private normal = new BufferAttribute(new Float32Array((PARTS + 1) * SIDES * 3), 3);
  private side = new Vector3();
  private up = new Vector3();
  private at = new Vector3();

  constructor(private radius: number, color: number) {
    const g = new BufferGeometry(), index: number[] = [];
    for (let i = 0; i < PARTS; i++) for (let s = 0; s < SIDES; s++) { const a = i * SIDES + s, b = i * SIDES + ((s + 1) % SIDES); index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES); }
    g.setIndex(index);
    g.setAttribute('position', this.position);
    g.setAttribute('normal', this.normal);
    this.mesh = new Mesh(g, new MeshStandardMaterial({ color, roughness: 1 }));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  /** `floor` keeps slack rope lying on the snow instead of under it. */
  draw(a: Vector3, b: Vector3, length: number, floor: (x: number, z: number) => number): void {
    const gap = a.distanceTo(b), sag = Math.sqrt(Math.max(0, length * length - gap * gap)) * 0.45;
    this.side.subVectors(b, a).cross(this.up.set(0, 1, 0)).normalize();
    this.up.subVectors(b, a).normalize().cross(this.side).negate();
    for (let i = 0; i <= PARTS; i++) {
      const t = i / PARTS;
      this.at.lerpVectors(a, b, t);
      this.at.y = Math.max(this.at.y - 4 * t * (1 - t) * sag, floor(this.at.x, this.at.z) + this.radius);
      for (let s = 0; s < SIDES; s++) {
        const q = (s / SIDES) * Math.PI * 2, c = Math.cos(q), d = Math.sin(q), n = i * SIDES + s;
        const nx = this.side.x * c + this.up.x * d, ny = this.side.y * c + this.up.y * d, nz = this.side.z * c + this.up.z * d;
        this.position.setXYZ(n, this.at.x + nx * this.radius, this.at.y + ny * this.radius, this.at.z + nz * this.radius);
        this.normal.setXYZ(n, nx, ny, nz);
      }
    }
    this.position.needsUpdate = this.normal.needsUpdate = true;
  }
}
