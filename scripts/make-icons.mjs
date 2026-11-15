// Rasterizes the Lucide "wallet" glyph (stroke icon, 24-unit grid) into RE-Money's app icons.
// Usage: node scripts/make-icons.mjs assets/images   (regenerates the app icon PNGs; no dependencies)
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const PATHS = [
  "M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1",
  "M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4",
];

function arcPoints(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
  // SVG endpoint → centre parameterization (phi = 0 for Lucide arcs).
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  let lambda = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const num = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx;
  const den = rx * rx * dy * dy + ry * ry * dx * dx;
  let coef = Math.sqrt(Math.max(0, num / den));
  if (fa === fs) coef = -coef;
  const cxp = (coef * rx * dy) / ry, cyp = (-coef * ry * dx) / rx;
  const cx = cxp + (x1 + x2) / 2, cy = cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (dx - cxp) / rx, (dy - cyp) / ry);
  let dt = ang((dx - cxp) / rx, (dy - cyp) / ry, (-dx - cxp) / rx, (-dy - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI;
  if (fs && dt < 0) dt += 2 * Math.PI;
  const pts = [];
  const n = 24;
  for (let i = 1; i <= n; i++) {
    const t = t1 + (dt * i) / n;
    pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return pts;
}

function flatten(d) {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g);
  const segs = [];
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0;
  const num = () => parseFloat(tokens[i++]);
  const line = (nx, ny) => { segs.push([x, y, nx, ny]); x = nx; y = ny; };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toUpperCase()) {
      case "M": { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; sx = x; sy = y; cmd = rel ? "l" : "L"; break; }
      case "L": { const nx = num(), ny = num(); line(rel ? x + nx : nx, rel ? y + ny : ny); break; }
      case "H": { const nx = num(); line(rel ? x + nx : nx, y); break; }
      case "V": { const ny = num(); line(x, rel ? y + ny : ny); break; }
      case "A": {
        const rx = num(), ry = num(), phi = num(), fa = num(), fs = num(), ex = num(), ey = num();
        const tx = rel ? x + ex : ex, ty = rel ? y + ey : ey;
        for (const [px, py] of arcPoints(x, y, rx, ry, phi, fa, fs, tx, ty)) line(px, py);
        x = tx; y = ty; break;
      }
      case "Z": line(sx, sy); break;
      default: throw new Error("unsupported " + cmd);
    }
  }
  return segs;
}
const SEGMENTS = PATHS.flatMap(flatten);

function distToSeg(px, py, [ax, ay, bx, by]) {
  const vx = bx - ax, vy = by - ay;
  const len = vx * vx + vy * vy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len));
  const qx = ax + t * vx - px, qy = ay + t * vy - py;
  return Math.sqrt(qx * qx + qy * qy);
}

/** size px canvas; glyph drawn at `scale` px per unit, centred; bg null = transparent. */
function render(size, glyphPx, { bg = null, fg = [255, 255, 255], radius = 0 } = {}) {
  const px = new Uint8Array(size * size * 4);
  const scale = glyphPx / 24;
  const off = (size - glyphPx) / 2;
  const half = (2 * scale) / 2; // Lucide stroke width 2
  for (let yy = 0; yy < size; yy++) {
    for (let xx = 0; xx < size; xx++) {
      const o = (yy * size + xx) * 4;
      // background (optionally rounded square), anti-aliased
      let bgA = 0;
      if (bg) {
        if (radius > 0) {
          const cx = Math.min(Math.max(xx + 0.5, radius), size - radius);
          const cy = Math.min(Math.max(yy + 0.5, radius), size - radius);
          const d = Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy);
          bgA = Math.max(0, Math.min(1, radius - d + 0.5));
        } else bgA = 1;
      }
      const ux = (xx + 0.5 - off) / scale, uy = (yy + 0.5 - off) / scale;
      let d = Infinity;
      if (ux > -2 && ux < 26 && uy > -2 && uy < 26) for (const s of SEGMENTS) d = Math.min(d, distToSeg(ux, uy, s));
      const fgA = Math.max(0, Math.min(1, half - d * scale + 0.5));
      const a = fgA + bgA * (1 - fgA);
      if (a === 0) continue;
      for (let c = 0; c < 3; c++) {
        const bc = bg ? bg[c] : 0;
        px[o + c] = Math.round((fg[c] * fgA + bc * bgA * (1 - fgA)) / a);
      }
      px[o + 3] = Math.round(a * 255);
    }
  }
  return png(size, size, px);
}

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

const BLUE = [0x1e, 0x6f, 0xd9];
const out = process.argv[2];
writeFileSync(`${out}/icon.png`, render(1024, 600, { bg: BLUE }));
writeFileSync(`${out}/android-icon-background.png`, render(512, 0, { bg: BLUE }));
// Adaptive icon: only the centre 66/108 is guaranteed visible; keep the glyph inside it.
writeFileSync(`${out}/android-icon-foreground.png`, render(512, 236));
writeFileSync(`${out}/android-icon-monochrome.png`, render(432, 200));
writeFileSync(`${out}/splash-icon.png`, render(288, 200));
writeFileSync(`${out}/favicon.png`, render(48, 30, { bg: BLUE, radius: 10 }));
writeFileSync(`${out}/preview.png`, render(256, 150, { bg: BLUE, radius: 56 }));
console.log("ok");
