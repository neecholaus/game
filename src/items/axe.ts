import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three';

/** Length from butt to head. The model stands on its butt: +Y up the handle, blade towards +X. */
export const AXE_LENGTH = 0.74;

export function createAxe(): Group {
  const curve = new CatmullRomCurve3([
    new Vector3(0.018, 0, 0), new Vector3(0.004, 0.07, 0), new Vector3(-0.008, 0.28, 0),
    new Vector3(0.006, 0.52, 0), new Vector3(0, AXE_LENGTH + 0.025, 0),
  ]);
  const handle = new Mesh(new TubeGeometry(curve, 20, 0.016, 8), new MeshStandardMaterial({ color: 0x96693c, roughness: 0.75 }));
  handle.scale.z = 0.8;
  const wrap = new Mesh(new TubeGeometry(new CatmullRomCurve3([curve.getPoint(0.03), curve.getPoint(0.12), curve.getPoint(0.2)]), 8, 0.0195, 8), new MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.95 }));
  wrap.scale.z = 0.85;
  const head = new Mesh(headGeometry(), new MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0.25, flatShading: true }));
  head.position.y = AXE_LENGTH - 0.03;
  const axe = new Group();
  axe.add(handle, wrap, head);
  for (const m of [handle, wrap, head]) m.castShadow = m.receiveShadow = true;
  return axe;
}

/** Loft a few rectangles from the blunt poll to a flared, sharpened bit. */
function headGeometry(): BufferGeometry {
  const slices = [
    { x: -0.058, top: 0.03, bottom: -0.03, thick: 0.02, shade: 0.16 },
    { x: -0.02, top: 0.034, bottom: -0.034, thick: 0.025, shade: 0.14 },
    { x: 0.024, top: 0.03, bottom: -0.034, thick: 0.022, shade: 0.14 },
    { x: 0.082, top: 0.043, bottom: -0.062, thick: 0.01, shade: 0.2 },
    { x: 0.105, top: 0.05, bottom: -0.076, thick: 0.006, shade: 0.62 },
    { x: 0.124, top: 0.05, bottom: -0.082, thick: 0.0008, shade: 0.75 },
  ];
  const position: number[] = [], color: number[] = [];
  const corner = (s: (typeof slices)[0], c: number) => [s.x, c < 2 ? s.top : s.bottom, c === 0 || c === 3 ? s.thick : -s.thick];
  const tri = (points: [(typeof slices)[0], number][]) => {
    for (const [s, c] of points) { position.push(...corner(s, c)); color.push(s.shade, s.shade * 1.02, s.shade * 1.06); }
  };
  for (let i = 0; i < slices.length - 1; i++) {
    const a = slices[i], b = slices[i + 1];
    for (let c = 0; c < 4; c++) {
      const d = (c + 1) % 4;
      tri([[a, c], [b, c], [a, d]]);
      tri([[a, d], [b, c], [b, d]]);
    }
  }
  const first = slices[0], last = slices[slices.length - 1];
  tri([[first, 0], [first, 1], [first, 2]]); tri([[first, 0], [first, 2], [first, 3]]);
  tri([[last, 0], [last, 2], [last, 1]]); tri([[last, 0], [last, 3], [last, 2]]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  g.computeVertexNormals();
  return g;
}
