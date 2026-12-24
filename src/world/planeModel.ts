import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, type BufferGeometry, type Sprite } from 'three';
import { glow } from './Tower';

export interface PlaneModel { object: Group; lamp: Sprite; /** Turns with the engine. */ propeller: Group }

/** A small high-winged plane on skis, nose along +Z, standing on y = 0. No markings anywhere on it. */
export function createPlane(): PlaneModel {
  const object = new Group(), propeller = new Group(), paint = new MeshStandardMaterial({ color: 0x8d938f, roughness: 0.75 }), dark = new MeshStandardMaterial({ color: 0x25292b, roughness: 0.6 }), glass = new MeshStandardMaterial({ color: 0x1b2a33, roughness: 0.2 }), rust = new MeshStandardMaterial({ color: 0x6d4a38, roughness: 0.9 });
  const add = (g: BufferGeometry, m: MeshStandardMaterial, x: number, y: number, z: number, rx = 0, rz = 0, to: Group = object) => {
    const mesh = new Mesh(g, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz); mesh.castShadow = true; to.add(mesh); return mesh;
  };
  const along = Math.PI / 2;
  add(new BoxGeometry(1.3, 1.45, 2.9), paint, 0, 1.75, 0.7); // cabin
  add(new CylinderGeometry(0.66, 0.24, 4.3, 12), paint, 0, 1.75, -2.85, along); // tail boom, narrowing aft
  add(new CylinderGeometry(0.44, 0.66, 1.2, 12), dark, 0, 1.6, 2.7, along); // cowling
  add(new SphereGeometry(0.2, 10, 8), rust, 0, 1.6, 3.36);
  add(new BoxGeometry(11.6, 0.16, 1.55), paint, 0, 2.58, 0.75);
  add(new BoxGeometry(3.7, 0.1, 0.85), paint, 0, 1.95, -4.6);
  add(new BoxGeometry(0.1, 1.45, 0.95), rust, 0, 2.65, -4.65);
  add(new BoxGeometry(1.34, 0.55, 0.6), glass, 0, 2.1, 1.9);
  for (const s of [-1, 1]) {
    add(new BoxGeometry(0.03, 0.5, 1.2), glass, s * 0.66, 2.1, 0.8);
    add(new BoxGeometry(0.03, 1.2, 0.7), dark, s * 0.66, 1.65, -0.35); // doors
    add(new CylinderGeometry(0.04, 0.04, 2.6, 6), dark, s * 1.75, 1.85, 0.75, 0, s * -1.02); // struts
    add(new CylinderGeometry(0.05, 0.05, 1.1, 6), dark, s * 0.85, 0.62, 1.3, 0, s * 0.45);
    add(new BoxGeometry(0.34, 0.08, 2.5), rust, s * 1.08, 0.12, 1.35);
    add(new BoxGeometry(0.34, 0.08, 0.5), rust, s * 1.08, 0.24, 2.75, -0.5);
  }
  add(new BoxGeometry(0.2, 0.07, 0.8), rust, 0, 1.1, -4.6);
  add(new CylinderGeometry(0.03, 0.03, 0.5, 6), dark, 0, 1.35, -4.6);
  add(new BoxGeometry(2.1, 0.16, 0.05), dark, 0, 0, 0, 0, 0, propeller);
  propeller.position.set(0, 1.6, 3.5);
  const lamp = glow(0xfff0d0);
  lamp.position.set(0, 1.3, 3.2);
  object.add(propeller, lamp);
  return { object, lamp, propeller };
}
