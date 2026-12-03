/**
 * Open the built game in a real browser, photograph each room, and measure
 * what came out.
 *
 * This is the loop that lets a room be checked against its design spec
 * instead of guessed at: build, open, shoot, read the numbers, fix, repeat.
 * Every run writes PNGs plus a report.json holding, per room, the console
 * errors, the failed requests, and the frame's brightness, spread and
 * dominant colours.
 *
 *   npm run build
 *   npm run shots                      # a representative four rooms
 *   npm run shots -- --all             # every room
 *   npm run shots -- --theme bakery-night --theme park-golden
 *   npm run shots -- --headed          # watch it happen
 *
 * A room whose frame comes back `flat` never rendered. Read that before
 * reading anything else.
 */
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { statsForFile } from './png-stats.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PROJECT = resolve(HERE, '..');
const SHOTS = resolve(PROJECT, 'shots');

/** Every room the game can open, grouped the way the design pack groups them. */
export const ALL_THEMES = [
  'library',
  'rainy',
  'cafe',
  'night',
  'garden',
  'snow',
  'dusk',
  'bakery-morning',
  'bakery-afternoon',
  'bakery-rain',
  'bakery-evening',
  'bakery-night',
  'park-morning',
  'park-afternoon',
  'park-golden',
  'park-night',
  'train',
];

/** One per layout and one night room: enough to catch most breakage fast. */
const DEFAULT_THEMES = ['library', 'bakery-morning', 'park-golden', 'bakery-night'];

/**
 * Framed views, per room.
 *
 * The gameplay camera orbits a player and cannot be pointed at anything in
 * particular, so judging a room by it is judging wherever the player
 * happened to spawn. These are fixed poses driven through the `?shot=1`
 * hook: the same angles every run, which is the only way two runs can be
 * compared — and the only way a change to a bay shows up as a change to
 * the picture of that bay.
 *
 * A room with no entry here gets its spawn view, as before.
 */
const POSES = {
  train: [
    // Down the aisle from vestibule A: six bays converging, twelve windows,
    // and the coast moving behind all of them.
    { name: 'aisle', pose: { x: -7.4, z: 0, yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.03, first: true } },
    // Standing in bay B, close enough to read a table.
    { name: 'bay', pose: { x: 0.1, z: 0.42, yaw: Math.PI, camYaw: Math.PI, camPitch: -0.12, first: true } },
    // The service end: cabinet, trolley, staff perch, clock.
    { name: 'service', pose: { x: 8.95, z: 0.62, yaw: -3.05, camYaw: -3.05, camPitch: -0.12, first: true } },
    // Seated height at a window, which is where a player spends the hour.
    // Dead ahead through the glass of bay A's forward window.
    { name: 'window', pose: { x: -5.85, z: -0.2, yaw: Math.PI, camYaw: Math.PI, camPitch: 0.02, first: true } },
    { name: 'seated', pose: { x: -5.0, z: 0.3, yaw: Math.PI, camYaw: 0, camPitch: -0.04, first: true } },
  ],
};

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const many = (name) =>
  argv.reduce((out, a, i) => (a === `--${name}` && argv[i + 1] ? [...out, argv[i + 1]] : out), []);

const PORT = Number(many('port')[0] ?? 5178);
const themes = flag('all') ? ALL_THEMES : many('theme').length ? many('theme') : DEFAULT_THEMES;
const headed = flag('headed');
const settleMs = Number(many('settle')[0] ?? 2500);

/** Start the stub server and wait for it to say it is listening. */
function startServer() {
  const child = spawn(
    process.execPath,
    [resolve(HERE, 'preview-server.mjs'), '--port', String(PORT)],
    { cwd: PROJECT, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return new Promise((ok, fail) => {
    const bail = setTimeout(() => fail(new Error('preview server did not start')), 15000);
    child.stdout.on('data', (d) => {
      if (String(d).includes('preview ready')) {
        clearTimeout(bail);
        ok(child);
      }
    });
    child.stderr.on('data', (d) => process.stderr.write(`[preview] ${d}`));
    child.on('exit', (code) => {
      clearTimeout(bail);
      fail(new Error(`preview server exited with ${code}`));
    });
  });
}

async function shoot(browser, theme, viewport, shot) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.mobile,
    hasTouch: viewport.mobile,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();


  const consoleErrors = [];
  const consoleWarnings = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    const text = `${msg.text()}`.slice(0, 400);
    if (msg.type() === 'error') consoleErrors.push(text);
    else if (msg.type() === 'warning') consoleWarnings.push(text);
  });
  page.on('pageerror', (err) => pageErrors.push(`${err.message}`.slice(0, 400)));
  page.on('requestfailed', (req) =>
    failedRequests.push(`${req.method()} ${req.url()} — ${req.failure()?.errorText ?? 'failed'}`)
  );

  const url = `http://127.0.0.1:${PORT}/game.html?shot=1&theme=${encodeURIComponent(theme)}`;
  await page.goto(url, { waitUntil: 'load', timeout: 45000 });

  // After the navigation, not before it — a style tag added to the blank
  // page it starts on is thrown away by the load. The frame loop re-shows
  // HUD elements as the player nears things, so inline hiding does not
  // hold either; a stylesheet !important rule beats what the game writes.
  await page.addStyleTag({
    content:
      '#timer,#topright,#chatbar,#bShot,#map,#prompt,#talkprompt,#toast,#lockhint,#loading,#bubbles{display:none!important}',
  });

  // The room is built before the client tries to join a realtime channel, and
  // that channel cannot exist off-platform. So the scene is there even when
  // boot reports a failure — clear the overlays sitting on top of it.
  await page.evaluate(() => {
    const loading = document.getElementById('loading');
    if (loading) loading.style.display = 'none';
    document.querySelectorAll('.modal.on, .drawer.on').forEach((el) => el.classList.remove('on'));
    const how = document.getElementById('howModal');
    if (how) how.classList.remove('on');
  });

  // Clear the HUD and aim the camera, where this room has framed views.
  await page.evaluate((pose) => {
    const api = window.__shot;
    if (!api) return;
    api.hideUi();
    // Seat pads are gameplay signposting, and bright pink. They hide the
    // upholstery they sit on, which is the thing an art shot is for.
    api.markers?.(false);
    if (pose) api.pose(pose);
  }, shot?.pose ?? null);

  // Let the lights, the idle animations and any lazy textures settle. The
  // camera eases towards its pose rather than cutting, so this wait is
  // also what lets it arrive.
  await page.waitForTimeout(settleMs);

  const canvas = await page.evaluate(() => {
    const c = document.getElementById('c');
    if (!(c instanceof HTMLCanvasElement)) return { present: false };
    let kind = 'none';
    try {
      // A context already in use is returned again, so this is a read, not a
      // second context that would evict the game's own.
      if (c.getContext('webgl2')) kind = 'webgl2';
      else if (c.getContext('webgl')) kind = 'webgl';
    } catch {
      kind = 'error';
    }
    return { present: true, width: c.width, height: c.height, context: kind };
  });

  const label = shot ? `${theme}-${shot.name}` : theme;
  // Re-applied after the settle, not before it: the game re-syncs seat
  // availability while we wait, which turns the pads back on.
  await page.evaluate(() => {
    const api = window.__shot;
    api?.hideUi();
    api?.markers?.(false);
  });

  const file = resolve(SHOTS, `${label}-${viewport.name}.png`);
  await page.screenshot({ path: file, type: 'png' });
  const stats = statsForFile(await readFile(file));

  await context.close();

  return {
    theme,
    view: shot?.name ?? 'spawn',
    viewport: viewport.name,
    file,
    canvas,
    frame: stats,
    consoleErrors,
    consoleWarnings: consoleWarnings.slice(0, 10),
    pageErrors,
    failedRequests,
  };
}

async function main() {
  await rm(SHOTS, { recursive: true, force: true });
  await mkdir(SHOTS, { recursive: true });

  const server = await startServer();
  const browser = await chromium.launch({
    headless: !headed,
    args: [
      // Headless Chromium has no GPU, so WebGL runs on SwiftShader. Without
      // these the canvas comes back blank and every shot looks broken.
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  const results = [];
  try {
    for (const theme of themes) {
      const shots = POSES[theme] ?? [null];
      for (const shot of shots) {
      for (const viewport of VIEWPORTS) {
        const label = shot ? `${theme} · ${shot.name}` : theme;
        process.stdout.write(`shooting ${label} · ${viewport.name} … `);
        try {
          const r = await shoot(browser, theme, viewport, shot);
          results.push(r);
          const bad =
            r.frame.flat || r.pageErrors.length || r.consoleErrors.length || !r.canvas.present;
          console.log(
            bad ? 'PROBLEM' : 'ok',
            `(luma ${r.frame.meanLuma}, spread ${r.frame.stdDev}, ${r.frame.distinctColors} colours)`
          );
        } catch (err) {
          console.log('FAILED');
          results.push({
            theme,
            view: shot?.name ?? 'spawn',
            viewport: viewport.name,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }

  const problems = results.filter(
    (r) =>
      r.error ||
      r.frame?.flat ||
      r.pageErrors?.length ||
      r.consoleErrors?.length ||
      r.canvas?.present === false
  );

  await writeFile(
    resolve(SHOTS, 'report.json'),
    JSON.stringify({ when: new Date().toISOString(), themes, results }, null, 2)
  );

  console.log(`\n${results.length} shots in ${SHOTS}`);
  console.log(`report: ${resolve(SHOTS, 'report.json')}`);

  if (problems.length) {
    console.log(`\n${problems.length} need a look:`);
    for (const p of problems) {
      const why =
        p.error ??
        [
          p.canvas?.present === false ? 'no canvas' : null,
          p.frame?.flat ? 'frame is flat — nothing rendered' : null,
          p.frame?.veryDark ? 'frame is almost black' : null,
          p.pageErrors?.length ? `${p.pageErrors.length} page error(s)` : null,
          p.consoleErrors?.length ? `${p.consoleErrors.length} console error(s)` : null,
        ]
          .filter(Boolean)
          .join(', ');
      console.log(`  · ${p.theme} ${p.view ?? ''} ${p.viewport}: ${why}`);
      for (const e of [...(p.pageErrors ?? []), ...(p.consoleErrors ?? [])].slice(0, 3)) {
        console.log(`      ${e}`);
      }
    }
    process.exitCode = 1;
  } else {
    console.log('\nevery room rendered.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
