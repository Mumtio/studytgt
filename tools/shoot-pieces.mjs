/**
 * Photographs every custom-room piece on its own.
 *
 * Run with: npm run shots:pieces  [-- --src lodge] [-- --piece lib-sofa]
 *
 * Each piece is stood alone in a small plain room and framed from its
 * front right through the `?shot=1` hook, so it can be checked by itself:
 * its proportions, its colours, whether it floats or sinks, whether its
 * contact shadow lands. One PNG per piece goes in shots/pieces/, and a
 * labelled contact sheet of twelve at a time goes beside them, which is
 * what to open and look at.
 *
 * report.json lists, per piece, its built size, any console or page
 * error, and whether the frame rendered at all.
 */
import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { statsForFile } from './png-stats.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PROJECT = resolve(HERE, '..');
const OUT = resolve(PROJECT, 'shots', 'pieces');

const argv = process.argv.slice(2);
const many = (name) =>
  argv.reduce((o, a, i) => (a === `--${name}` && argv[i + 1] ? [...o, argv[i + 1]] : o), []);
const PORT = Number(many('port')[0] ?? 5179);
const W = 360;
const H = 270;

function startServer() {
  const child = spawn(
    process.execPath,
    [resolve(HERE, 'preview-server.mjs'), '--port', String(PORT), '--theme', 'custom'],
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

async function main() {
  const { PIECES } = await import('../dist/types/shared/custom.js');
  const srcs = many('src');
  const only = many('piece');
  const list = PIECES.filter(
    (p) => (!srcs.length || srcs.includes(p.src)) && (!only.length || only.includes(p.id))
  );
  if (!only.length && !srcs.length) await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  const server = await startServer();
  const browser = await chromium.launch({
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  const results = [];
  try {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    let errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
    page.on('pageerror', (e) => errors.push(`${e.message}`.slice(0, 300)));
    await page.goto(`http://127.0.0.1:${PORT}/game.html?shot=1&theme=custom`, { waitUntil: 'load', timeout: 45000 });
    await page.addStyleTag({
      content:
        '#timer,#topright,#chatbar,#bShot,#map,#prompt,#talkprompt,#toast,#lockhint,#loading,#bubbles,#howModal,.modal,.drawer{display:none!important}',
    });
    await page.waitForFunction(() => !!window.__shot, null, { timeout: 30000 });
    await page.waitForTimeout(2500);
    // The realtime channel cannot exist off-platform, so boot reports a
    // failure after building; its console line is not the piece's fault.
    errors = [];

    for (const def of list) {
      errors = [];
      const info = await page.evaluate((id) => {
        const api = window.__shot;
        const r = api.piece(id);
        api.hideUi();
        api.markers(false);
        return r;
      }, def.id);
      await page.waitForTimeout(450);
      const file = resolve(OUT, `${def.id}.png`);
      await page.screenshot({ path: file, type: 'png' });
      const stats = statsForFile(await readFile(file));
      results.push({ id: def.id, name: def.name, src: def.src, ...info, frame: stats, errors });
      const bad = !info.ok || stats.flat || errors.length;
      console.log(`${bad ? 'PROBLEM' : 'ok     '} ${def.id.padEnd(20)} size ${info.size.join(' x ')}${errors.length ? `  ${errors[0]}` : ''}`);
    }

    // Contact sheets: twelve pieces a page, each labelled with its id.
    const sheet = await context.newPage();
    await sheet.setViewportSize({ width: W * 4, height: (H + 22) * 3 });
    for (let s = 0; s * 12 < results.length; s++) {
      const part = results.slice(s * 12, s * 12 + 12);
      const cells = await Promise.all(
        part.map(async (r) => {
          const b64 = (await readFile(resolve(OUT, `${r.id}.png`))).toString('base64');
          return `<figure><img src="data:image/png;base64,${b64}"><figcaption>${r.id} · ${r.size.join('x')}</figcaption></figure>`;
        })
      );
      await sheet.setContent(
        `<style>body{margin:0;display:grid;grid-template-columns:repeat(4,${W}px);background:#181426;font:13px monospace;color:#fff1d0}figure{margin:0}img{display:block;width:${W}px;height:${H}px}figcaption{height:22px;padding:3px 6px;box-sizing:border-box}</style>${cells.join('')}`
      );
      await sheet.screenshot({ path: resolve(OUT, `sheet-${String(s + 1).padStart(2, '0')}.png`), fullPage: true });
    }
  } finally {
    await browser.close();
    server.kill();
  }
  await writeFile(resolve(OUT, 'report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
  const problems = results.filter((r) => !r.ok || r.frame.flat || r.errors.length);
  console.log(`\n${results.length} pieces, ${problems.length} problem(s). Sheets in ${OUT}`);
  if (problems.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
