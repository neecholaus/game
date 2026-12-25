import { Color, Vector3, type BufferGeometry } from 'three';
import { MeshBuilder } from '../world/props/MeshBuilder';

/** Down the outside of a bottle, from its foot: how high, how wide. The middle of the body is at 0. */
const GLASS: [y: number, r: number][] = [[-0.1, 0.031], [-0.094, 0.036], [0.03, 0.036], [0.058, 0.026], [0.078, 0.0145], [0.125, 0.0135], [0.127, 0.0165], [0.139, 0.016]];
/** Where the end of the rag is. */
export const RAG = new Vector3(0.012, 0.185, 0);

/** A brown bottle, empty, or filled and stopped with a rag. */
export function buildBottle(filled: boolean): BufferGeometry {
  const m = new MeshBuilder(), glass = new Color(filled ? 0x3a1d0b : 0x4a2c14), label = new Color(0xb9a884);
  for (let i = 1; i < GLASS.length; i++) m.tube(new Vector3(0, GLASS[i - 1][0], 0), new Vector3(0, GLASS[i][0], 0), GLASS[i - 1][1], GLASS[i][1], 14, glass);
  m.tube(new Vector3(0, -0.1, 0), new Vector3(0, -0.0995, 0), 0.0005, 0.031, 14, glass);
  m.tube(new Vector3(0, -0.055, 0), new Vector3(0, 0.005, 0), 0.0364, 0.0364, 14, label);
  if (!filled) return m.build();
  // A strip of bandage, soaked at the neck and hanging out to one side.
  const rag = [new Vector3(0, 0.12, 0), new Vector3(0, 0.15, 0), new Vector3(0.006, 0.17, 0.003), RAG, new Vector3(0.026, 0.182, -0.004), new Vector3(0.033, 0.155, -0.008)];
  rag.slice(1).forEach((p, i) => m.tube(rag[i], p, i ? 0.0085 + (i % 2) * 0.002 : 0.012, 0.009 + ((i + 1) % 2) * 0.002, 7, new Color(i < 1 ? 0x8d7f63 : 0xcfc6b0)));
  return m.build();
}
/** Lying about: on its side if it is empty, standing if it is not. */
export const lyingBottle = (): BufferGeometry => buildBottle(false).rotateX(Math.PI / 2).translate(0, 0.036, 0);
export const standingBottle = (): BufferGeometry => buildBottle(true).translate(0, 0.1, 0);
