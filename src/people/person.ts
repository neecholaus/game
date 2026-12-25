import { Group, Quaternion, Skeleton, SkinnedMesh, Vector3, Vector4, type BufferGeometry, type MeshStandardMaterial, type Object3D } from 'three';
import { createBackpack } from '../items/backpack';
import { createClothMaterial, GASHES } from './clothMaterial';
import { partsBelow, severed, stumpFor, type Part, type Severed } from './limbs';
import { sculpt } from './sculpt';
import { createBones, JOINT_NAMES, type Rig } from './skeleton';
import { dress, type Look } from './wardrobe';

/** Metres between points of the surface: up close for the player, for others, and for anyone further off. Triangles smaller than a pixel cost the most and show the least. */
const FINE = 0.0135, CLOSE = 0.0185, MIDDLE = 0.026, FAR = 0.036;
/** How far off the plainer two begin. */
const MIDDLE_FROM = 7, FAR_FROM = 14;

/** How many times closer the camera's zoom brings everyone. Set each frame. */
export const lens = { zoom: 1 };

const bodies = new Map<Look, Map<number, BufferGeometry>>();
function body(look: Look, cell: number): BufferGeometry {
  let sizes = bodies.get(look);
  if (!sizes) bodies.set(look, (sizes = new Map()));
  if (!sizes.has(cell)) sizes.set(cell, sculpt(dress(look), JOINT_NAMES.length, cell));
  return sizes.get(cell)!;
}
/** Sculpting takes a moment, so do a crowd's looks one at a time before they are needed. */
export function preparePeople(looks: Look[], then?: () => void): void {
  const jobs = looks.flatMap((l) => [() => body(l, FAR), () => body(l, MIDDLE), () => body(l, CLOSE)]);
  const next = () => { const job = jobs.shift(); if (!job) return then?.(); job(); setTimeout(next, 120); };
  next();
}

export interface Person extends Rig {
  look: Look;
  /** 0 to 1: how much ice and snow has settled on them. */
  frost: { value: number };
  /** 0 to 1: how badly burned. */
  char: { value: number };
  /** What has been cut off. */
  readonly lost: ReadonlySet<Part>;
  /** Take a part off and hand it over, or null if it has gone already. */
  sever(part: Part): Severed | null;
  /** Open a wound at a spot on the body at rest. The oldest closes when there are too many. */
  gash(x: number, y: number, z: number, size: number): void;
  /** Whole and clean again. */
  mend(): void;
  /** Change into something else. */
  wear(look: Look): void;
  /** Swap to a plainer body when far from the camera. */
  detail(distance: number): void;
}

/** Someone with a skeleton, dressed in a look. Bodies are shared by everyone who wears the same one. */
export function createPerson(look: Look, fine = false): Person {
  const bones = createBones(), frost = { value: 0 }, char = { value: 0 }, gashes = { value: Array.from({ length: GASHES }, () => new Vector4(0, 0, 0, 0)) }, near = fine ? FINE : CLOSE;
  const material: MeshStandardMaterial = createClothMaterial(frost, gashes, 1, char);
  const mesh = new SkinnedMesh(body(look, near), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.add(bones.hips);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(JOINT_NAMES.map((n) => bones[n])));
  const backpack = createBackpack(true);
  backpack.visible = false;
  bones.pack.add(backpack);
  const object = new Group();
  object.add(mesh);
  const lost = new Set<Part>(), stumps: { part: Part; stump: Object3D }[] = [];
  let next = 0, cell: number = near;
  return {
    lost,
    sever: (part) => {
      if (lost.has(part)) return null;
      object.updateWorldMatrix(true, true);
      const bone = bones[part], piece = severed(body(look, near), material, part, bone.getWorldPosition(new Vector3()), bone.getWorldQuaternion(new Quaternion()), partsBelow(part).find((p) => p !== part && lost.has(p)) ?? null);
      for (const p of partsBelow(part)) lost.add(p);
      // Shrunk to nothing, it closes the hole after it.
      bone.scale.setScalar(0.001);
      const stump = stumpFor(part);
      stump.position.copy(bone.position);
      bone.parent!.add(stump);
      stumps.push({ part, stump });
      return piece;
    },
    gash: (x, y, z, size) => { gashes.value[next].set(x, y, z, size); next = (next + 1) % GASHES; },
    mend: () => {
      for (const { part, stump } of stumps) { bones[part].scale.setScalar(1); stump.removeFromParent(); }
      stumps.length = 0; lost.clear(); char.value = 0;
      for (const g of gashes.value) g.set(0, 0, 0, 0);
    },
    object, bones, backpack, load: null, get look() { return look; }, frost,
    wear: (other) => { if (other === look) return; look = other; mesh.geometry = body(look, cell); },
    char,
    detail: (metres) => {
      const distance = metres / lens.zoom;
      // A little beyond the line before it changes, so nobody flickers standing on it.
      const past = (from: number, finer: number) => distance > from + (cell <= finer ? 1 : 0), want = past(FAR_FROM, MIDDLE) ? FAR : past(MIDDLE_FROM, near) ? MIDDLE : near;
      if (want !== cell) mesh.geometry = body(look, (cell = want));
    },
  };
}
