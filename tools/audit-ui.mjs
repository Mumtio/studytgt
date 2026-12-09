/**
 * Run axe-core over the game's DOM UI and report what it finds.
 *
 * The 3D scene is judged by looking at pictures — that is `npm run shots`.
 * This is the other half: the HUD, the splash and the photo frame are real
 * HTML on top of the canvas, so they can be measured rather than eyeballed.
 * axe reads the computed styles the browser actually resolved, which means
 * the contrast numbers here are the shipped numbers, not the ones a token
 * table promises.
 *
 *   npm run build
 *   npm run audit                      # game HUD + splash, desktop & mobile
 *   npm run audit -- --surfaces        # ...and every drawer and modal, opened
 *   npm run audit -- --theme train
 *   npm run audit -- --page splash
 *   npm run audit -- --page build     # the custom room maker, opened
 *   npm run audit -- --headed
 *
 * Writes audit/axe-report.json. The canvas itself is excluded: axe has
 * nothing to say about a WebGL surface, and leaving it in only produces
 * noise about a missing text alternative on an element that is scenery.
 *
 * A violation listed `color-contrast` is the one to act on first — it is
 * the rule this project keeps breaking, because a cozy palette drifts
 * toward low contrast by nature and the HUD inherits paper-on-paper tones.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PROJECT = resolve(HERE, '..');
/**
 * Its own directory, deliberately not `shots/`: `npm run shots` deletes that
 * whole folder on every run, which would quietly eat this report.
 */
const OUT = resolve(PROJECT, 'audit');

/** The DOM surfaces worth auditing, and how to reach each one. */
const PAGES = {
  game: (theme) => `game.html?shot=1&theme=${encodeURIComponent(theme)}`,
  splash: () => `splash.html`,
  photo: () => `photo.html`,
  build: () => `game.html?shot=1&theme=custom`,
};

/**
 * Pages that need driving into a state before there is anything to audit.
 * Build mode is hidden until its owner opens it, so it is opened here the
 * way a player opens it: the menu, then Build.
 */
const PREPARE = {
  build: async (page) => {
    // The welcome card covers the HUD on load and swallows the click.
    await page.evaluate(() => document.getElementById('howModal')?.classList.remove('on'));
    await page.click('#bMenu');
    await page.waitForTimeout(250);
    await page.click('#bBuild');
    await page.waitForSelector('#build.on', { state: 'visible', timeout: 10000 });
    await page.waitForTimeout(800);
  },
};

/**
 * The HUD surfaces that stay hidden until the player opens them, and the
 * buttons that open each one. Without this, a game run measures the ten
 * elements of the resting HUD and reports a clean bill of health for a
 * drawer nobody looked at.
 *
 * The clicks go through `el.click()` rather than a real pointer press: the
 * menu panel covers the button that opened it, and an occluded element is
 * not something Playwright will click.
 */
const SURFACES = [
  { name: 'resting', opens: [] },
  { name: 'menu', opens: ['#bMenu'] },
  { name: 'seats', opens: ['#bMenu', '#bSeats'] },
  { name: 'tray', opens: ['#bMenu', '#bTray'] },
  { name: 'shop', opens: ['#bMenu', '#bShop'] },
  { name: 'board', opens: ['#bMenu', '#bBoard'] },
  { name: 'help', opens: ['#bMenu', '#bHelp'] },
  { name: 'maker', opens: ['#bMenu', '#bMe'] },
];

/** The same two viewports the screenshot harness uses, so runs line up. */
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];

/**
 * WCAG 2.1 A and AA. The project's own rule is 4.5:1 for body text and
 * 3:1 for large text, which is exactly what `color-contrast` enforces.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const many = (name) =>
  argv.reduce((out, a, i) => (a === `--${name}` && argv[i + 1] ? [...out, argv[i + 1]] : out), []);

const PORT = Number(many('port')[0] ?? 5179);
const themes = many('theme').length ? many('theme') : ['library', 'train'];
const pages = many('page').length ? many('page') : ['game', 'splash', 'build'];
const headed = flag('headed');
const surfaces = flag('surfaces');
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

async function audit(browser, pageName, theme, viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.mobile,
    hasTouch: viewport.mobile,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));

  const url = `http://127.0.0.1:${PORT}/${PAGES[pageName](theme)}`;
  await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  await page.waitForTimeout(settleMs);
  await PREPARE[pageName]?.(page);

  const measure = async (surface) => {
    const results = await new AxeBuilder({ page }).withTags(TAGS).exclude('canvas').analyze();
    return {
      page: pageName,
      theme: pageName === 'game' ? theme : null,
      surface,
      viewport: viewport.name,
      passes: results.passes.length,
      incomplete: results.incomplete.map((i) => i.id),
      violations: results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.map((n) => ({
          target: n.target.join(' '),
          summary: (n.failureSummary ?? '').replace(/\s+/g, ' ').trim(),
        })),
      })),
      offscreen: await offscreen(page, viewport.width),
      consoleErrors: [...consoleErrors],
    };
  };

  const rows = [];
  if (surfaces && pageName === 'game') {
    for (const s of SURFACES) {
      await closeEverything(page);
      for (const sel of s.opens) {
        const found = await page.evaluate((q) => {
          const el = document.querySelector(q);
          if (!el) return false;
          el.click();
          return true;
        }, sel);
        if (!found) consoleErrors.push(`no element ${sel} for surface ${s.name}`);
        await page.waitForTimeout(300);
      }
      rows.push(await measure(s.name));
    }
  } else {
    rows.push(await measure(null));
  }

  await context.close();
  return rows;
}

/** Put the HUD back to rest, whatever the last surface left open. */
async function closeEverything(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('.drawer, .modal, #menu, #paint')) {
      el.classList.remove('on', 'open');
      el.style.display = '';
    }
  });
  await page.waitForTimeout(150);
}

/**
 * Anything whose box leaves the viewport sideways. axe does not look at
 * layout, and a caption that is two pixels too wide for a phone is exactly
 * the kind of regression a type-size change causes.
 */
function offscreen(page, width) {
  return page.evaluate((w) => {
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      // Nametags and speech bubbles are placed by the scene, not by the
      // layout: one belonging to an avatar off to the side is meant to
      // leave the viewport.
      if (el.closest('.nametag, .bubble, #bubbles')) continue;
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      if (b.right > w + 1 || b.left < -1) {
        out.push(`${el.id || el.className || el.tagName} ${Math.round(b.left)}..${Math.round(b.right)}`);
      }
    }
    return out.slice(0, 10);
  }, width);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch({ headless: !headed });
  const report = [];
  try {
    for (const pageName of pages) {
      const forThemes = pageName === 'game' ? themes : [null];
      for (const theme of forThemes) {
        for (const viewport of VIEWPORTS) {
          const got = await audit(browser, pageName, theme, viewport);
          for (const row of got) {
            report.push(row);
            const label =
              `${pageName}${theme ? `/${theme}` : ''}` +
              `${row.surface ? `:${row.surface}` : ''} ${viewport.name}`;
            const bad = row.violations.length;
            const contrast = row.violations.find((v) => v.id === 'color-contrast');
            console.log(
              `${label.padEnd(34)} ${String(row.passes).padStart(3)} passes, ` +
                `${bad} violation${bad === 1 ? '' : 's'}` +
                (contrast ? ` (contrast: ${contrast.nodes.length} node(s))` : '') +
                (row.offscreen?.length ? ` [offscreen: ${row.offscreen.length}]` : '') +
                (row.consoleErrors.length ? ` [${row.consoleErrors.length} console error(s)]` : '')
            );
            for (const v of row.violations) {
              console.log(`    ${v.impact ?? '?'}: ${v.id} — ${v.help} (${v.nodes.length})`);
            }
            for (const o of row.offscreen ?? []) console.log(`    offscreen: ${o}`);
          }
        }
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
  await writeFile(resolve(OUT, 'axe-report.json'), JSON.stringify(report, null, 2));
  const total = report.reduce((n, r) => n + r.violations.length, 0);
  console.log(`\n${total} violation${total === 1 ? '' : 's'} across ${report.length} view(s).`);
  console.log(`report: ${resolve(OUT, 'axe-report.json')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
