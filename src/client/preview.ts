import * as THREE from 'three';
import type { Avatar } from '../shared/types';
import { animateAvatar, buildAvatar, type AvatarRig } from './avatar3d';

export type AvatarPreview = {
  /** Show this look. Safe to call on every click in the creator. */
  set: (avatar: Avatar) => void;
  start: () => void;
  stop: () => void;
};

/**
 * The little turntable in the character creator.
 *
 * It runs its own tiny renderer rather than borrowing the room's: the room's
 * camera is busy following the player, and a second context costs almost
 * nothing at this size. The loop only runs while the creator is open.
 */
export function makeAvatarPreview(canvas: HTMLCanvasElement): AvatarPreview {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    // No WebGL here: the creator still works, it just has no turntable.
    return { set: () => undefined, start: () => undefined, stop: () => undefined };
  }
  // Matches the room: rendered small and blown up with nearest-neighbour, so
  // the buddy in the creator is made of the same size pixels as in the game.
  renderer.setPixelRatio(1 / 3);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0.86, 3.5);
  camera.lookAt(0, 0.56, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4);
  key.position.set(2.2, 3.4, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  key.shadow.camera.left = -1.6;
  key.shadow.camera.right = 1.6;
  key.shadow.camera.top = 1.6;
  key.shadow.camera.bottom = -1.6;
  key.shadow.bias = -0.002;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff8ec0, 1.1);
  rim.position.set(-2.6, 1.8, -2.2);
  scene.add(rim);

  // A small stage so the character has something to stand on and cast onto.
  const stage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.78, 0.12, 20),
    new THREE.MeshStandardMaterial({ color: 0x4a3038, roughness: 0.9 })
  );
  stage.position.y = -0.06;
  stage.receiveShadow = true;
  scene.add(stage);

  const turntable = new THREE.Group();
  scene.add(turntable);

  let rig: AvatarRig | null = null;
  let spin = 0.35;
  let running = false;
  let raf = 0;
  let last = 0;

  function set(avatar: Avatar): void {
    rig?.group.removeFromParent();
    rig = buildAvatar(avatar);
    turntable.add(rig.group);
  }

  let fitW = 0;
  let fitH = 0;
  function fit(): void {
    // The canvas is laid out by CSS, so its backing store has to be matched to
    // whatever box it ended up in. Measuring the parent avoids the chicken and
    // egg where the canvas is sized from its own attribute default of 300x150.
    const host = canvas.parentElement ?? canvas;
    const w = Math.max(1, Math.round(host.clientWidth));
    const h = Math.max(1, Math.round(host.clientHeight));
    if (w === fitW && h === fitH) return;
    fitW = w;
    fitH = h;
    renderer.setSize(w, h, false);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame(now: number): void {
    if (!running) return;
    const dt = Math.max(0, Math.min(0.08, (now - last) / 1000));
    last = now;
    fit();
    if (!dragging) turntable.rotation.y += spin * dt;
    // A slow idle walk on the spot shows off the gait while you pick colours.
    if (rig) animateAvatar(rig, now / 1000, { seated: false, studying: false, walking: true, dt });
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  // Drag to turn it round and look at the back of the hat.
  let dragging = false;
  let lastX = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    turntable.rotation.y += (e.clientX - lastX) * 0.012;
    lastX = e.clientX;
  });
  const release = (): void => {
    dragging = false;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {
    set,
    start() {
      if (running) return;
      running = true;
      last = performance.now();
      spin = 0.35;
      // Size and paint once straight away. Waiting for the first animation
      // frame leaves the canvas at its 300x150 attribute default for a beat,
      // which shows up as a stretched character the moment the modal opens.
      fit();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
