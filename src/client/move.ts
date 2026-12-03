/**
 * The one place the camera yaw is turned into directions.
 *
 * `camYaw` points from the player towards the camera. Everything else follows
 * from that, and the controls felt wrong before because the camera placement
 * and the WASD handling each worked it out separately and disagreed about the
 * signs: forward and back were fine, but A and D veered off diagonally as soon
 * as you turned the camera away from its starting angle.
 */

export type Vec2 = { x: number; z: number };

/** Where the third-person camera sits, per unit of camera distance. */
export function cameraOffset(camYaw: number): Vec2 {
  return { x: Math.sin(camYaw), z: Math.cos(camYaw) };
}

/** The way the camera is looking, which is back towards the player. */
export function viewDirection(camYaw: number): Vec2 {
  return { x: -Math.sin(camYaw), z: -Math.cos(camYaw) };
}

/** Screen-right for that view: the view direction turned a quarter turn. */
export function rightDirection(camYaw: number): Vec2 {
  return { x: Math.cos(camYaw), z: -Math.sin(camYaw) };
}

/**
 * World-space direction for a WASD input, where `iz` is -1 for W and `ix` is
 * +1 for D. Returns a zero vector for no input; otherwise it is normalised.
 */
export function moveVector(ix: number, iz: number, camYaw: number): Vec2 {
  const len = Math.hypot(ix, iz);
  if (len === 0) return { x: 0, z: 0 };
  const fwd = -iz / len;
  const strafe = ix / len;
  const f = viewDirection(camYaw);
  const r = rightDirection(camYaw);
  return {
    x: fwd * f.x + strafe * r.x,
    z: fwd * f.z + strafe * r.z,
  };
}
