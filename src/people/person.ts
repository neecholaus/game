import { Group, Skeleton, SkinnedMesh, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { createBackpack } from '../items/backpack';
import { createClothMaterial } from './clothMaterial';
import { sculpt } from './sculpt';
import { createBones, JOINT_NAMES, type Rig } from './skeleton';
import { dress, type Look } from './wardrobe';

/** Metres between points of the surface: up close for the player, for others, and for anyone far off. */
const FINE = 0.0135, CLOSE = 0.0185, FAR = 0.034;
const FAR_FROM = 17;

const bodies = new Map<Look, Map<number, BufferGeometry>>();
function body(look: Look, cell: number): BufferGeometry {
  let sizes = bodies.get(look);
  if (!sizes) bodies.set(look, (sizes = new Map()));
  if (!sizes.has(cell)) sizes.set(cell, sculpt(dress(look), JOINT_NAMES.length, cell));
  return sizes.get(cell)!;
}
/** Sculpting takes a moment, so do a crowd's looks one at a time before they are needed. */
export function preparePeople(looks: Look[], then?: () => void): void {
  const jobs = looks.flatMap((l) => [() => body(l, FAR), () => body(l, CLOSE)]);
  const next = () => { const job = jobs.shift(); if (!job) return then?.(); job(); setTimeout(next, 120); };
  next();
}

export interface Person extends Rig {
  look: Look;
  /** 0 to 1: how much ice and snow has settled on them. */
  frost: { value: number };
  /** Swap to a plainer body when far from the camera. */
  detail(distance: number): void;
}

/** Someone with a skeleton, dressed in a look. Bodies are shared by everyone who wears the same one. */
export function createPerson(look: Look, fine = false): Person {
  const bones = createBones(), frost = { value: 0 }, near = fine ? FINE : CLOSE;
  const material: MeshStandardMaterial = createClothMaterial(frost);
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
  return {
    object, bones, backpack, load: null, look, frost,
    detail: (distance) => {
      const far = distance > (mesh.geometry === body(look, near) ? FAR_FROM + 1.5 : FAR_FROM);
      mesh.geometry = body(look, far ? FAR : near);
    },
  };
}
