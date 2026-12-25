import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { buildArrow, ARROW } from '../world/props/arrow';
import { loft } from './shapes';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The origin is the middle of the grip. The arrow leaves along +Z, and the limbs run up and down Y. */
export const BOW = {
  grip: v(0, 0, 0), muzzle: v(0.012, 0.045, 0.1), ejection: v(0, 0, 0),
  /** Where the string crosses the arrow, at rest and at full draw. */
  rest: -0.17, full: -0.6,
  /** Where the limbs leave the riser, and how far from there to the tips. */
  root: 0.13, limb: 0.58,
};
/** How far each limb leans back, in radians, at rest and at full draw. */
const LEAN = 0.2, BENT = 0.52;

const wood = new MeshStandardMaterial({ color: 0x6b4526, roughness: 0.55 }), dark = new MeshStandardMaterial({ color: 0x2f2017, roughness: 0.8 });
const hide = new MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.95 }), cord = new MeshStandardMaterial({ color: 0xbfb49a, roughness: 1 });
const shafts = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const add = (to: Object3D, g: BufferGeometry, m: Material): Mesh => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };

export const createArrow = (): Mesh => { const m = new Mesh(shared ??= buildArrow(), shafts); m.castShadow = true; return m; };
let shared: BufferGeometry | undefined;

/** A plain hunting bow, yew and rawhide, with an arrow on the string. */
export function createBow(arrow = true): Group {
  const bow = new Group();
  // A stout middle, wrapped where the hand goes, with a shelf cut for the arrow.
  add(bow, loft([{ z: -0.14, y: 0, w: 0.034, h: 0.02 }, { z: -0.07, y: -0.004, w: 0.03, h: 0.036 }, { z: 0, y: -0.006, w: 0.028, h: 0.04 }, { z: 0.045, y: -0.002, w: 0.022, h: 0.034 }, { z: 0.14, y: 0, w: 0.034, h: 0.02 }], 0.35).rotateX(-Math.PI / 2), wood);
  add(bow, loft([{ z: -0.055, y: -0.006, w: 0.033, h: 0.044 }, { z: 0, y: -0.006, w: 0.035, h: 0.047 }, { z: 0.038, y: -0.004, w: 0.031, h: 0.042 }], 0.2).rotateX(-Math.PI / 2), hide);
  for (const up of [1, -1]) {
    const limb = new Group();
    limb.name = up > 0 ? 'upper' : 'lower';
    limb.position.set(0, up * (BOW.root - 0.01), 0);
    // It curves away at the tip, against the way the string pulls.
    const shape = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return { z: t * BOW.limb, y: 0.022 * Math.sin(t * 3) - 0.3 * Math.max(0, t - 0.7) ** 1.5, w: 0.036 - 0.022 * t, h: 0.018 - 0.009 * t }; });
    add(limb, loft(shape, 0.5, 10).rotateX(-Math.PI / 2), wood).scale.y = up;
    if (up < 0) (limb.children[0] as Mesh).material = lowerWood;
    add(limb, new CylinderGeometry(0.0085, 0.01, 0.03, 8).translate(0, up * (BOW.limb - 0.012), 0.044), dark);
    for (const at of [0.05, 0.075]) add(limb, new BoxGeometry(0.037, 0.008, 0.021).translate(0, up * at, -0.002), hide);
    bow.add(limb);
    const string = add(bow, new CylinderGeometry(0.0016, 0.0016, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5), cord);
    string.name = up > 0 ? 'stringUp' : 'stringDown';
  }
  const shaft = createArrow();
  shaft.name = 'arrow';
  shaft.visible = arrow;
  bow.add(shaft);
  bendBow(bow, 0, arrow);
  return bow;
}
const lowerWood = wood.clone();
lowerWood.side = 1; // the lower limb is the upper one turned over, which turns its faces inside out

const tip = v(0, 0, 0), nock = v(0, 0, 0);
/** Where the string is held, `pull` of the way back. */
export const nockAt = (pull: number, out = v(0, 0, 0)): Vector3 => out.set(0.004, 0.045, BOW.rest + (BOW.full - BOW.rest) * pull);

/** Bend the limbs and stretch the string to match. */
export function bendBow(bow: Object3D, pull: number, nocked: boolean): void {
  nockAt(pull, nock);
  for (const up of [1, -1]) {
    const limb = bow.getObjectByName(up > 0 ? 'upper' : 'lower')!, string = bow.getObjectByName(up > 0 ? 'stringUp' : 'stringDown')!, lean = LEAN + (BENT - LEAN) * pull;
    limb.rotation.x = -up * lean;
    tip.set(0, up * (BOW.limb - 0.012), 0.038).applyEuler(limb.rotation).add(limb.position);
    string.position.copy(nock);
    string.scale.z = tip.distanceTo(nock);
    string.quaternion.setFromUnitVectors(v(0, 0, 1), tip.sub(nock).normalize());
  }
  const arrow = bow.getObjectByName('arrow')!;
  arrow.visible = nocked;
  if (nocked) { arrow.position.copy(nock).setZ(nock.z + ARROW.long).setX(0.012); arrow.quaternion.identity(); }
}

/** Worn on the right hip, a little behind him: the feathers stand up where his hand falls. */
export function createQuiver(): Group {
  const g = new Group();
  add(g, new CylinderGeometry(0.047, 0.036, 0.46, 12, 1, true).translate(0, -0.23, 0), hide).material = Object.assign(hide.clone(), { side: 2 });
  add(g, new CylinderGeometry(0.036, 0.03, 0.02, 12).translate(0, -0.465, 0), dark);
  for (const y of [-0.012, -0.3]) add(g, new TorusGeometry(y > -0.1 ? 0.047 : 0.041, 0.005, 6, 16).rotateX(Math.PI / 2).translate(0, y, 0), wood);
  for (let i = 0; i < 6; i++) {
    const a = createArrow(), t = i * 1.05;
    a.name = `shaft${i}`;
    a.rotation.x = Math.PI / 2;
    a.position.set(Math.cos(t) * 0.022, -0.45, Math.sin(t) * 0.022);
    a.rotation.y = Math.cos(t) * 0.05;
    g.add(a);
  }
  return g;
}
