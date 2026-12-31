import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../core/random';
import { clamp, lerp, smoothstep } from '../core/math';
import { FACE_NAMES, FACES, faceShapes, MOUTH, type FaceName } from './deadFaces';
import { sculpt } from './sculpt';
import { JOINT_NAMES } from './skeleton';

const HEAD = JOINT_NAMES.indexOf('head'), JAW = JOINT_NAMES.indexOf('jaw'), CHEST = JOINT_NAMES.indexOf('chest');

/** How much of a point goes with the jaw. The skin of the cheeks stretches between the two. */
function jawed(x: number, y: number, z: number): number {
  const line = lerp(MOUTH.hinge, MOUTH.y, clamp(z / 0.075));
  // The neck stays where it is.
  return smoothstep(0.007, -0.007, y - line) * smoothstep(-0.012, 0.022, z) * smoothstep(1.535, 1.56, y + Math.max(0, z - 0.03) * 0.6) * smoothstep(0.1, 0.085, Math.abs(x));
}

/** Small hard or stringy things, each a tapering spike of a few sides along a line. */
class Spikes {
  position: number[] = []; color: number[] = []; normal: number[] = []; weight: number[] = []; grain: number[] = [];
  /** `sides` across; the line narrows as `width` says. Weight is how much each point goes with the jaw, and `seams` how much darker it is down either side. */
  add(line: Vector3[], width: number[], out: Vector3, flat: number, colors: Color[], jaw: number[], sides = 4, seams = 0): void {
    const ring = line.map((p, i) => {
      const along = line[Math.min(i + 1, line.length - 1)].clone().sub(line[Math.max(i - 1, 0)]).normalize(), across = along.clone().cross(out).normalize(), up = across.clone().cross(along);
      return Array.from({ length: sides }, (_, k) => { const a = ((k + 0.5) / sides) * Math.PI * 2; return p.clone().addScaledVector(across, Math.cos(a) * width[i]).addScaledVector(up, Math.sin(a) * width[i] * flat); });
    });
    const shade = new Color();
    // Rounded: each point faces straight out from the middle.
    const put = (i: number, k: number, face = ring[i][k % sides].clone().sub(line[i]).normalize()) => { (width[i] > 1e-5 ? face : out).toArray(this.normal, this.normal.length); ring[i][k % sides].toArray(this.position, this.position.length); shade.copy(colors[i]).multiplyScalar(1 - seams * Math.cos((((k % sides) + 0.5) / sides) * Math.PI * 2) ** 2).toArray(this.color, this.color.length); this.weight.push(jaw[i]); this.grain.push(0, 1, 0); };
    for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < sides; k++) { put(i, k); put(i, k + 1); put(i + 1, k + 1); if (width[i + 1] > 1e-5) { put(i, k); put(i + 1, k + 1); put(i + 1, k); } }
    // The end, where it is not a point.
    const last = line.length - 1;
    const end = line[last].clone().sub(line[last - 1]).normalize();
    if (width[last] > 1e-5) for (let k = 1; k < sides - 1; k++) { put(last, 0, end); put(last, k, end); put(last, k + 1, end); }
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry(), n = this.weight.length;
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    g.setAttribute('finish', new BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('grain', new BufferAttribute(new Float32Array(this.grain), 3));
    skin(g, (i) => this.weight[i]);
    return g.setIndex(Array.from({ length: n }, (_, i) => i));
  }
}
/** `neck` is how much of a point stays with the shoulders, and is left on them when the head comes off. */
function skin(g: BufferGeometry, jaw: (i: number) => number, neck: (i: number) => number = () => 0): void {
  const n = g.getAttribute('position').count, index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const n = neck(i), w = jaw(i) * (1 - n); index[i * 4] = HEAD; index[i * 4 + 1] = JAW; index[i * 4 + 2] = CHEST; weight[i * 4] = 1 - w - n; weight[i * 4 + 1] = w; weight[i * 4 + 2] = n; }
  g.setAttribute('skinIndex', new BufferAttribute(index, 4)); g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
}

const GORE = new Color(0x4a0d09), ROOT = new Color(0x6b5838), TOOTH = new Color(0xab8d52), HAIR = new Color(0x1f1a16), HAIR_END = new Color(0x453b30), ICE = new Color(0xb9c8d4);

/** Teeth, hair and ice. */
function trimmings(name: FaceName, much: number): BufferGeometry {
  const f = FACES[name], s = new Spikes(), rng = createRng(name.length * 77 + 5), any = (n: number) => (rng() - 0.5) * 2 * n;
  for (const lower of [false, true]) {
    const count = lower ? 12 : 14, aside = lower ? f.aside : 0, way = lower ? 1 : -1, j = lower ? 1 : 0;
    for (let i = 0; i < count; i++) {
      // Flat in front, then a pointed one either side, then broad ones going back along the jaw.
      const a = ((i + 0.5) / count - 0.5) * 2.75, from = Math.abs(i + 0.5 - count / 2), kind = from < 2 ? 'front' : from < 3 ? 'point' : 'back';
      const missing = rng() < f.teeth.gone, snapped = rng() < 0.07 ? 0.55 : 1, lean = any(0.0007), jut = any(0.0006), dirt = 0.82 + rng() * 0.18, bloody = rng() < 0.35 ? 0.55 : 0.12;
      if (missing) continue;
      const long = (0.0115 + f.teeth.long * 0.003 + { front: 0.001, point: 0.0022, back: -0.0015 }[kind] + any(0.0004)) * (lower ? 0.88 : 1) * snapped;
      const w = { front: from < 1 && !lower ? 0.0035 : 0.003, point: 0.0031, back: 0.0034 }[kind], out = new Vector3(Math.sin(a), 0, Math.cos(a));
      const at = new Vector3(Math.sin(a) * 0.0252 + aside, MOUTH.y - way * 0.0165, 0.0475 + Math.cos(a) * 0.034), p = (t: number) => at.clone().addScaledVector(out, jut * t + Math.sin(t * Math.PI) * 0.0008).add(new Vector3(lean * t * Math.cos(a), way * long * t, 0));
      // Narrow at the root, widest near the end, and worn round.
      const [neck, belly, edge] = snapped < 1 ? [0.92, 1, 0.8] : { front: [0.86, 1, 0.86], point: [0.95, 0.9, 0.42], back: [0.9, 1.02, 0.84] }[kind];
      const ivory = TOOTH.clone().multiplyScalar(dirt), root = ROOT.clone().lerp(GORE, bloody);
      s.add([p(0), p(0.38), p(0.78), p(1)], [w * 0.7, w * neck, w * belly, w * edge], out, kind === 'back' ? 0.85 : 0.6, [root, root.clone().lerp(ivory, 0.4), root.clone().lerp(ivory, 0.9), ivory], [j, j, j, j], 8, 0.6);
    }
  }
  for (let i = 0; i < f.hair * much; i++) {
    // Lank, from a ring round the crown, clinging and then hanging free.
    const a = Math.PI + any(2.35), r = 0.074, y = 1.717 + rng() * 0.028, long = 0.07 + rng() * 0.11, out = new Vector3(Math.sin(a), 0, Math.cos(a)), from = new Vector3(out.x * r * 0.62, y + 0.034, -0.026 + out.z * r * 0.72), sway = any(0.018);
    const down = (t: number, off: number) => new Vector3(out.x * (r + off) + sway * t * out.z, y - long * t, -0.028 + out.z * (r + off) - sway * t * out.x);
    s.add([from, down(0.2, 0.0085), down(0.6, 0.004), down(1, -0.008)], [0.0035, 0.0042, 0.0028, 0], out, 0.35, [HAIR, HAIR, HAIR_END, HAIR_END], [0, 0, 0, 0], 3);
  }
  if (f.ice) for (const [x, y, z, long, j] of [[-0.012, 1.557, 0.085, 0.024, 1], [0.004, 1.556, 0.089, 0.036, 1], [0.017, 1.558, 0.083, 0.02, 1]])
    s.add([new Vector3(x, y + 0.006, z), new Vector3(x, y - long * 0.4, z + 0.001), new Vector3(x + any(0.002), y - long, z)], [0.0045, 0.0026, 0], new Vector3(0, 0, 1), 1, [ICE, ICE, ICE], [j, j, j]);
  return s.geometry();
}

/** The head of one of the dead, skinned to the neck and jaw. `cell` is the size of a facet in metres. */
export function deadHead(name: FaceName, cell: number, much: number): BufferGeometry {
  const g = sculpt(faceShapes(name), JOINT_NAMES.length, cell), p = g.getAttribute('position'), finish = g.getAttribute('finish');
  // 2 and up is painted skin: which one is in the whole part.
  for (let i = 0; i < p.count; i++) finish.setXY(i, 0, 2 + FACE_NAMES.indexOf(name));
  skin(g, (i) => jawed(p.getX(i), p.getY(i), p.getZ(i)), (i) => smoothstep(1.55, 1.515, p.getY(i)));
  return much > 0 ? mergeGeometries([g, trimmings(name, much)]) : g;
}
