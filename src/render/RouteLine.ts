import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, type Vector3 } from 'three';
import { CONFIG } from '../config';
import { shared } from './uniforms';

/** A glowing line over the country, as wide on the screen however far off it is, that draws itself from one end to the other. */
export class RouteLine {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor() {
    const { color, width } = CONFIG.drop.route;
    this.mesh = new Mesh(new BufferGeometry(), new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { uTime: shared.uTime, uDrawn: { value: 0 }, uLength: { value: 1 }, uWide: { value: width }, uColor: { value: new Color(color) } },
      vertexShader: /* glsl */ `
        attribute vec3 along; attribute vec2 edge; uniform float uWide; varying float vSide, vAt;
        void main() {
          vSide = edge.x; vAt = edge.y;
          vec4 mv = viewMatrix * vec4(position, 1.0);
          vec3 way = mat3(viewMatrix) * along, side = cross(way, mv.xyz);
          float far = max(-mv.z, 1.0);
          mv.xyz += side / max(length(side), 1e-5) * edge.x * uWide * 4.0 * far / projectionMatrix[1][1];
          gl_Position = projectionMatrix * mv;
          // As if never more than this far off: hills and trees do not hide it, but the helicopter does.
          float seen = min(far, 75.0);
          gl_Position.z = (projectionMatrix[2][2] * -seen + projectionMatrix[3][2]) / seen * gl_Position.w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uDrawn, uLength; uniform vec3 uColor; varying float vSide, vAt;
        void main() {
          float head = uDrawn * uLength;
          if (vAt > head) discard;
          float d = abs(vSide), core = 1.0 - smoothstep(0.16, 0.27, d), halo = pow(1.0 - d, 2.0) * 0.45;
          // Bright where it is being drawn, and a slow pulse along it afterwards.
          float tip = exp(-(head - vAt) / (0.03 * uLength)) * (1.0 - step(1.0, uDrawn)), pulse = 0.35 * pow(0.5 + 0.5 * sin(vAt * 0.02 - uTime * 2.2), 6.0);
          gl_FragColor = vec4(uColor * (1.0 + core * 0.5 + pulse) + vec3(0.7, 0.9, 1.0) * tip * core, min(1.0, core * 0.95 + halo * (1.0 + tip)));
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    this.lay([]);
  }

  lay(route: Vector3[]): void {
    const n = Math.max(2, route.length), position = new Float32Array(n * 6), along = new Float32Array(n * 6), edge = new Float32Array(n * 4), index: number[] = [];
    let far = 0;
    route.forEach((p, i) => {
      if (i) far += p.distanceTo(route[i - 1]);
      const a = route[Math.max(0, i - 1)], b = route[Math.min(route.length - 1, i + 1)];
      for (const s of [0, 1]) { p.toArray(position, i * 6 + s * 3); along.set([b.x - a.x, b.y - a.y, b.z - a.z], i * 6 + s * 3); edge.set([s ? 1 : -1, far], i * 4 + s * 2); }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('along', new BufferAttribute(along, 3));
    g.setAttribute('edge', new BufferAttribute(edge, 2));
    g.setIndex(index);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.mesh.material.uniforms.uLength.value = Math.max(1, far);
    this.draw(0);
  }
  /** How much of it there is to see, 0 to 1. */
  draw(share: number): void { this.mesh.material.uniforms.uDrawn.value = share; this.mesh.visible = share > 0; }
}
