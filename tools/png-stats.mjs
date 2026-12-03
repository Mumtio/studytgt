/**
 * A tiny dependency-free PNG reader, used to measure screenshots.
 *
 * The point is to turn "the room looks right" into numbers a check can fail
 * on: a blank canvas, a frame that came out black, a room that lost all its
 * colour. Node has zlib built in, and Playwright writes 8-bit non-interlaced
 * PNGs, so no image library is needed.
 */
import { inflateSync } from 'node:zlib';

/** Decode an 8-bit RGB/RGBA non-interlaced PNG into { width, height, rgba }. */
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');

  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }

  if (depth !== 8) throw new Error(`unsupported bit depth ${depth}`);
  if (interlace !== 0) throw new Error('interlaced PNG not supported');
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!channels) throw new Error(`unsupported colour type ${colorType}`);

  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride));

    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? row[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      switch (filter) {
        case 0:
          break;
        case 1:
          row[i] = (row[i] + a) & 0xff;
          break;
        case 2:
          row[i] = (row[i] + b) & 0xff;
          break;
        case 3:
          row[i] = (row[i] + ((a + b) >> 1)) & 0xff;
          break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          row[i] = (row[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
          break;
        }
        default:
          throw new Error(`unknown filter ${filter}`);
      }
    }

    for (let x = 0; x < width; x++) {
      const s = x * channels;
      const d = (y * width + x) * 4;
      out[d] = row[s];
      out[d + 1] = row[s + 1];
      out[d + 2] = row[s + 2];
      out[d + 3] = channels === 4 ? row[s + 3] : 255;
    }
    prev = row;
  }

  return { width, height, rgba: out };
}

/**
 * Measure a frame: how bright it is, how much it varies, how many distinct
 * colours it holds, and which colours cover the most pixels.
 *
 * A healthy cozy room lands somewhere mid-bright with hundreds of colours.
 * `flat: true` means the frame is essentially one colour — a blank canvas, a
 * lost context, or a render that never ran.
 */
export function frameStats(png, { topColors = 6 } = {}) {
  const { width, height, rgba } = png;
  const n = width * height;

  let sum = 0;
  let sumSq = 0;
  let min = 255;
  let max = 0;
  const buckets = new Map();

  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    // Rec. 601 luma, good enough for "is this dark".
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    sum += l;
    sumSq += l * l;
    if (l < min) min = l;
    if (l > max) max = l;

    // Quantise to 5 bits a channel so near-identical shades group together.
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }

  const mean = sum / n;
  const stdDev = Math.sqrt(Math.max(0, sumSq / n - mean * mean));

  const top = [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topColors)
    .map(([key, count]) => {
      const r = ((key >> 10) & 31) << 3;
      const g = ((key >> 5) & 31) << 3;
      const b = (key & 31) << 3;
      return {
        hex: `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`,
        share: Number((count / n).toFixed(4)),
      };
    });

  return {
    width,
    height,
    meanLuma: Number(mean.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    minLuma: Math.round(min),
    maxLuma: Math.round(max),
    distinctColors: buckets.size,
    topColors: top,
    flat: stdDev < 2 || buckets.size < 8,
    veryDark: mean < 12,
  };
}

export function statsForFile(buf, opts) {
  return frameStats(decodePng(buf), opts);
}
