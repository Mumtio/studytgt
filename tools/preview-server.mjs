/**
 * A plain static server for dist/client, with the Devvit server endpoints
 * stubbed out.
 *
 * The real game runs inside a Reddit webview, where /api/* is answered by
 * src/server and realtime comes down a Devvit channel. Neither exists on this
 * machine, so the room could never be opened in an ordinary browser and
 * nothing could be screenshotted. This server fills that gap: it serves the
 * built client and answers every /api call with believable fixture data, so
 * the 3D room builds exactly as it does in production.
 *
 * It is a development tool only. It is never uploaded and it never runs in
 * the webview, so the fixtures here cannot reach a real player.
 *
 *   node tools/preview-server.mjs --port 5178
 *
 * Add --theme <id> to choose which room opens (default: train).
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(HERE, '..', 'dist', 'client');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const PORT = Number(arg('port', '5178'));
const THEME = arg('theme', 'train');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ktx2': 'image/ktx2',
  '.hdr': 'image/vnd.radiance',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

/** A seated-and-ready profile, so the room opens past onboarding. */
const PROFILE = {
  username: 'preview',
  avatar: {
    species: 'cat',
    body: '#d9b38c',
    accent: '#f0d8c0',
    hat: 'none',
    face: 'none',
    neck: 'none',
  },
  coins: 120,
  owned: [],
  totalFocusMin: 340,
  streak: 4,
  dayMinutes: 25,
  onboarded: true,
};

/**
 * A theme's layout, read from the game rather than restated here.
 *
 * This was a hand-maintained ternary — park, train, else library — so every
 * room added after the train resolved to the library layout and the preview
 * opened on "Could not open the room". The greenhouse and the lodge were
 * both broken by it, silently, because the screenshot harness never clicks
 * anything and so never noticed. Read the real table, and the next room
 * works here the day it is written.
 */
let LAYOUTS_BY_THEME = null;
let NPCS_FOR = null;
/** A custom room's design, kept in memory so Save round-trips in a preview. */
let DESIGN = null;
let SANITIZE = (d) => d;
function layoutFor(theme) {
  if (LAYOUTS_BY_THEME) return LAYOUTS_BY_THEME[theme] ?? 'library';
  return theme.startsWith('park') ? 'park' : 'library';
}

async function loadLayouts() {
  try {
    const rooms = await import('../dist/types/shared/rooms.js');
    LAYOUTS_BY_THEME = Object.fromEntries(rooms.THEMES.map((t) => [t.id, t.layout]));
    LAYOUTS_BY_THEME.custom = 'custom';
  } catch {
    // Types not built yet: the fallback above still serves the old rooms.
  }
  try {
    const custom = await import('../dist/types/shared/custom.js');
    SANITIZE = custom.sanitizeDesign;
    DESIGN = custom.starterDesign('Preview study room');
  } catch {
    // No custom rooms in an old build.
  }
  try {
    const npc = await import('../dist/types/server/core/npc.js');
    NPCS_FOR = npc.npcsFor;
  } catch {
    // Same: an empty room is a worse preview, not a broken one.
  }
}
/**
 * The room's ambient study buddies, exactly as the real server fills
 * them in. Without them a screenshot of a seating area is a screenshot
 * of empty chairs, and page 09's trays — which ride on presence — never
 * appear in a shot at all.
 */
function npcPresence(theme) {
  if (!NPCS_FOR) return { presence: [], seats: {} };
  // Without the theme table (rooms.js will not import on its own: tsc
  // writes extensionless specifiers) every room got the library's cast,
  // whose seats exist nowhere else. Most theme ids are their layout id,
  // and npcsFor already answers an unknown one with the library's.
  const layout = LAYOUTS_BY_THEME ? layoutFor(theme) : theme.startsWith('park') ? 'park' : theme;
  const presence = NPCS_FOR(layout).map((n) => ({
    username: n.username,
    avatar: n.avatar,
    seatId: n.seatId,
    mode: 'studying',
    npc: true,
    ...(n.tray ? { tray: n.tray } : {}),
  }));
  const seats = Object.fromEntries(presence.map((p) => [p.seatId, p.username]));
  return { presence, seats };
}

function initPayload(theme) {
  const live = npcPresence(theme);
  return {
    type: 'init',
    room: {
      postId: 't3_preview',
      themeId: theme,
      themeName: theme,
      layout: layoutFor(theme),
      dayKey: new Date().toISOString().slice(0, 10),
      focusMinutesToday: 125,
      goal: 600,
    },
    profile: PROFILE,
    seats: live.seats,
    presence: live.presence,
    shop: [],
    leaders: [
      { username: 'preview', minutes: 125 },
      { username: 'someone', minutes: 90 },
    ],
    /* Underscores, not hyphens: Devvit's realtime client rejects a channel
       name with a hyphen in it, and the throw landed in the boot try/catch
       as a bare "Could not open the room". Every preview and every audited
       game page opened on that error screen until this was fixed. */
    channels: { room: 'preview_room', brk: 'preview_brk' },
    serverTime: Date.now(),
    ...(theme === 'custom' && DESIGN
      ? { custom: { design: DESIGN, owner: 'preview', canEdit: true } }
      : {}),
  };
}

/** Every /api route the client can call, answered with a harmless default. */
async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    return {};
  }
}
function apiReply(pathname, theme, sent) {
  switch (pathname) {
    case '/api/init':
      return initPayload(theme);
    case '/api/custom':
      return { custom: DESIGN ? { design: DESIGN, owner: 'preview', canEdit: true } : null };
    case '/api/custom/save':
      DESIGN = SANITIZE(sent?.design);
      return { ok: true, design: DESIGN };
    case '/api/custom/create':
      return { ok: true, url: '/game.html?theme=custom', reused: true };
    case '/api/avatar':
      return { ok: true };
    case '/api/sit':
      return { ok: true, seats: npcPresence(theme).seats };
    case '/api/stand':
      return { ok: true, seats: npcPresence(theme).seats };
    case '/api/tray':
      return { ok: true, tray: typeof sent?.tray === 'string' ? sent.tray : '' };
    case '/api/buy':
      return { ok: true, coins: PROFILE.coins, owned: PROFILE.owned };
    case '/api/chat':
      return { ok: true, bubbles: [] };
    case '/api/photo':
      return { ok: false, reason: 'preview-server: posting is disabled' };
    case '/api/tick':
    case '/api/beat':
      return {
        ok: true,
        credited: 0,
        coins: PROFILE.coins,
        dayMinutes: PROFILE.dayMinutes,
        capped: false,
        focusMinutesToday: 125,
        presence: npcPresence(theme).presence,
        seats: npcPresence(theme).seats,
        leaders: [],
        streak: PROFILE.streak,
      };
    default:
      return { ok: true };
  }
}

/**
 * Which room the caller is in.
 *
 * The client fetches a bare '/api/init', so the ?theme= on the page URL never
 * reaches the request itself. It does reach the Referer, which the browser
 * sends in full for a same-origin fetch — so that is where the room is read
 * from, with the request's own query string and the --theme flag behind it.
 */
function themeFor(req, url) {
  const own = url.searchParams.get('theme');
  if (own) return own;
  const referer = req.headers.referer;
  if (referer) {
    try {
      const from = new URL(referer).searchParams.get('theme');
      if (from) return from;
    } catch {
      // A malformed Referer just means we fall through to the default.
    }
  }
  return THEME;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const theme = themeFor(req, url);

  if (url.pathname.startsWith('/api/')) {
    // Only /api/tray needs to know what was asked for, and it needs it so
    // the order you placed is the order that comes back.
    const sent =
      url.pathname === '/api/tray' || url.pathname === '/api/custom/save' ? await readBody(req) : null;
    const body = JSON.stringify(apiReply(url.pathname, theme, sent));
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(body);
    return;
  }

  // Devvit's realtime transport is not available off-platform. Answer the
  // handshake with a dead end so the client fails fast instead of hanging.
  if (url.pathname.startsWith('/realtime') || url.pathname.startsWith('/internal/')) {
    res.writeHead(204).end();
    return;
  }

  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/game.html';

  // Keep the served path inside dist/client whatever the request asks for.
  const target = resolve(join(ROOT, normalize(rel)));
  if (!target.startsWith(ROOT)) {
    res.writeHead(403).end('forbidden');
    return;
  }

  try {
    const info = await stat(target);
    if (info.isDirectory()) {
      res.writeHead(404).end('not found');
      return;
    }
    const data = await readFile(target);
    res.writeHead(200, {
      'content-type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(data);
  } catch {
    res.writeHead(404).end(`not found: ${rel}`);
  }
});

await loadLayouts();

server.listen(PORT, '127.0.0.1', () => {
  console.log(`preview ready: http://127.0.0.1:${PORT}/game.html?theme=${THEME}`);
});
