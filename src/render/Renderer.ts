import { HalfFloatType, type Object3D, PCFShadowMap, RawShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget, type PerspectiveCamera, type Scene } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { CONFIG } from '../config';
import { Glance } from './Glance';
import { Readied } from './Readied';
import { SEEN_GLSL } from './faceBlur';
import { shared } from './uniforms';

/** Film look: cool shadows, warm highlights, slightly drained colour, vignette and grain. */
const GRADE = {
  uniforms: { tDiffuse: { value: null as unknown }, uTime: shared.uTime, toneMappingExposure: { value: 1 }, uAspect: { value: 1 } },
  vertexShader: /* glsl */ `
    precision highp float;
    attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
    float rand(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    ${SEEN_GLSL}
    void main() {
      vec3 c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(seen(vUv)), 1.0)).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 0.9);
      c += mix(vec3(-0.018, 0.0, 0.026), vec3(0.022, 0.006, -0.02), smoothstep(0.15, 0.8, l));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
      vec2 d = vUv - 0.5;
      c *= 1.0 - 0.45 * smoothstep(0.3, 1.0, length(d * vec2(1.0, 0.9)) * 1.25);
      c += (rand(gl_FragCoord.xy + fract(uTime) * 311.0) - 0.5) * 0.028;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Draws the scene into one smooth-edged buffer, then develops it straight to the screen in a single pass. */
export class Renderer {
  readonly gl = new WebGLRenderer({ powerPreference: 'high-performance' });
  /** How bright the picture is where the aim dot sits. */
  readonly glance = new Glance();
  readonly readied = new Readied(this.gl);
  private frame = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: CONFIG.render.smoothing });
  private develop = new RawShaderMaterial({ ...GRADE, depthTest: false, depthWrite: false });
  private screen = new FullScreenQuad(this.develop);

  constructor(container: HTMLElement, private scene: Scene, private camera: PerspectiveCamera) {
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.info.autoReset = false;
    // Nearest first, so what a body hides is never painted at all.
    this.gl.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
    container.appendChild(this.gl.domElement);
    GRADE.uniforms.tDiffuse.value = this.frame.texture;
  }

  set exposure(v: number) { GRADE.uniforms.toneMappingExposure.value = v; }

  /** Returns the drawing height in real pixels, which particles need for sizing. */
  resize(width: number, height: number, ratio: number): number {
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(width, height);
    const size = this.gl.getDrawingBufferSize(new Vector2());
    this.frame.setSize(size.x, size.y);
    GRADE.uniforms.uAspect.value = size.x / size.y;
    return size.y;
  }

  /** Get the graphics card ready for things that will turn up later. */
  prepare(things: Object3D[]): void { this.gl.setRenderTarget(this.frame); this.readied.prepare(things, this.scene, this.camera); this.gl.setRenderTarget(null); }

  render(): void {
    this.gl.info.reset();
    this.gl.setRenderTarget(this.frame);
    this.readied.check(this.scene, this.camera);
    this.gl.render(this.scene, this.camera);
    this.gl.setRenderTarget(null);
    this.screen.render(this.gl);
    this.glance.look(this.gl.getContext() as WebGL2RenderingContext);
  }
}
