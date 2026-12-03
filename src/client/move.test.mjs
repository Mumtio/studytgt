/**
 * Controls regression test.
 *
 * Run with: node src/client/move.test.mjs
 *
 * The bug this guards against: A and D used to push the player off at an
 * angle instead of straight across the screen, because the camera placement
 * and the WASD handling disagreed about the sign of the yaw. Both now come
 * out of move.ts, and this checks they actually agree for every angle.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = readFileSync(path.join(here, 'move.ts'), 'utf8');

// move.ts is plain arithmetic with type annotations, so stripping the types is
// enough to run it here and avoids pulling a bundler into the test.
const js = src
  .replace(/export type Vec2 = \{[^}]*\};/, '')
  .replace(/: Vec2/g, '')
  .replace(/\(camYaw: number\)/g, '(camYaw)')
  .replace(/\(ix: number, iz: number, camYaw: number\)/g, '(ix, iz, camYaw)');
const mod = await import(`data:text/javascript,${encodeURIComponent(js)}`);
const { cameraOffset, viewDirection, rightDirection, moveVector } = mod;

const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} != ${b}`);

let checked = 0;
for (let i = 0; i < 48; i++) {
  const yaw = (i / 48) * Math.PI * 2 - Math.PI;

  // The camera sits at +offset from the player and looks back at them, so the
  // view direction must be exactly the opposite of where the camera sits.
  const off = cameraOffset(yaw);
  const view = viewDirection(yaw);
  near(view.x, -off.x, 'view opposes camera offset');
  near(view.z, -off.z, 'view opposes camera offset');

  // Right is the view turned a quarter turn clockwise about +Y, and the two
  // must be perpendicular unit vectors.
  const right = rightDirection(yaw);
  near(view.x * right.x + view.z * right.z, 0, 'view is perpendicular to right');
  near(Math.hypot(right.x, right.z), 1, 'right is a unit vector');
  near(right.x, -view.z, 'right is view rotated -90 degrees');
  near(right.z, view.x, 'right is view rotated -90 degrees');

  // W goes where the camera looks.
  const w = moveVector(0, -1, yaw);
  near(w.x, view.x, 'W follows the view');
  near(w.z, view.z, 'W follows the view');

  // S is the exact opposite of W.
  const s = moveVector(0, 1, yaw);
  near(s.x, -view.x, 'S opposes W');
  near(s.z, -view.z, 'S opposes W');

  // D goes straight across the screen, never partly forwards or backwards.
  const d = moveVector(1, 0, yaw);
  near(d.x, right.x, 'D strafes right');
  near(d.z, right.z, 'D strafes right');
  near(d.x * view.x + d.z * view.z, 0, 'D has no forward component');

  // A is the mirror of D.
  const a = moveVector(-1, 0, yaw);
  near(a.x, -right.x, 'A strafes left');
  near(a.z, -right.z, 'A strafes left');

  // Diagonals stay at unit speed, so W+D is not faster than W alone.
  const wd = moveVector(1, -1, yaw);
  near(Math.hypot(wd.x, wd.z), 1, 'diagonals are normalised');
  near(wd.x, (view.x + right.x) / Math.SQRT2, 'W+D splits the difference');
  near(wd.z, (view.z + right.z) / Math.SQRT2, 'W+D splits the difference');

  checked++;
}

// No input must not move the player, and must not produce NaN.
const idle = moveVector(0, 0, 1.23);
assert.equal(idle.x, 0);
assert.equal(idle.z, 0);

console.log(`controls ok: ${checked} camera angles checked`);
