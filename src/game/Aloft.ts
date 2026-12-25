import type { PerspectiveCamera, Vector3 } from 'three';
import type { World } from '../world/World';

/** The last sight of it all: the plane banking over the road, and his car down there, very small. */
export class Aloft {
  private t = 0;
  begin(): void { this.t = 0; }
  update(world: World, camera: PerspectiveCamera, car: Vector3, dt: number): void {
    this.t += dt;
    world.update(car.x, car.z, 6);
    const a = 2.4 + this.t * 0.035, far = 46 + Math.min(40, this.t * 1.1), high = 40 + Math.min(45, this.t * 1.4);
    camera.position.set(car.x + Math.sin(a) * far, car.y + high, car.z + Math.cos(a) * far);
    camera.up.set(Math.sin(a + 1.57) * 0.16, 1, Math.cos(a + 1.57) * 0.16).normalize();
    // The words are low on the screen, so he looks a little short of it.
    camera.lookAt(car.x + Math.sin(a) * far * 0.3, car.y, car.z + Math.cos(a) * far * 0.3);
    camera.up.set(0, 1, 0);
    if (camera.fov !== 40) { camera.fov = 40; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    world.cull(camera);
  }
}
