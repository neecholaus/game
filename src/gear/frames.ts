import { Matrix4, Quaternion, Vector3 } from 'three';

/** The turn that points a model's +Y along `along` with its +X towards `side`. */
export function standing(along: Vector3, side: Vector3): Quaternion {
  const y = along.clone().normalize(), x = side.clone().addScaledVector(y, -side.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
}

/** The turn that points a model's +Z along `ahead` with its +Y towards `up`. */
export function pointing(ahead: Vector3, up: Vector3): Quaternion {
  const z = ahead.clone().normalize(), y = up.clone().addScaledVector(z, -up.dot(z)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z));
}
