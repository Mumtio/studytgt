import * as THREE from 'three';

/**
 * One place to pick the shading model for the whole room.
 *
 * Everything used to be MeshLambertMaterial, which is cheap but completely
 * flat: no falloff across a surface, no response to a light's angle beyond a
 * single dot product, so wood, cloth and painted plaster all read the same.
 * MeshStandardMaterial costs more but gives the room actual form, and it is
 * what makes shadows and tone mapping worth having.
 *
 * The park asks for something else again. Its reference art is flat,
 * illustrated and outlined — colour in bands, not a smooth falloff — which is
 * MeshToonMaterial with a stepped gradient. Rooms pick between them with
 * `setShading`, and everything below goes through it, so one call changes
 * every surface in the room and nothing else has to know.
 */

export type Shading = 'standard' | 'toon';

let shading: Shading = 'standard';

export function setShading(next: Shading): void {
  shading = next;
}

export function shadingMode(): Shading {
  return shading;
}

/**
 * Four flat bands of light instead of a curve. Nearest filtering is what
 * keeps them bands: anything smoother and it is just diffuse again.
 *
 * The darkest band is well off the floor on purpose. A toon ramp that starts
 * near black throws away every shape on the unlit side of the room, which at
 * night is most of it.
 */
let gradient: THREE.DataTexture | null = null;
function toonGradient(): THREE.DataTexture {
  if (!gradient) {
    gradient = new THREE.DataTexture(
      new Uint8Array([104, 156, 206, 255]),
      4,
      1,
      THREE.RedFormat
    );
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

/**
 * MeshToonMaterial has no roughness or metalness, and three warns on every
 * property it does not recognise, so the physical parameters are dropped
 * rather than passed through.
 */
function toonFrom(
  opts: THREE.MeshStandardMaterialParameters
): THREE.MeshToonMaterial {
  const {
    roughness: _r,
    metalness: _m,
    envMapIntensity: _e,
    flatShading: _f,
    ...rest
  } = opts;
  return new THREE.MeshToonMaterial({
    ...(rest as THREE.MeshToonMaterialParameters),
    gradientMap: toonGradient(),
  });
}

export function surface(
  opts: THREE.MeshStandardMaterialParameters
): THREE.Material {
  if (shading === 'toon') return toonFrom(opts);
  return new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.04, ...opts });
}

/** Cloth, paper and painted wood: no sheen at all. */
export function matte(
  opts: THREE.MeshStandardMaterialParameters
): THREE.Material {
  if (shading === 'toon') return toonFrom(opts);
  return new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...opts });
}
