// Draw the Cutest Puppy — v2 entry program (Pip waves hello).
// An ORIGINAL cartoon golden-retriever puppy, "Pip", drawn entirely in code
// and written as one PNG to /output/entry.png. No network, no external
// files, no copied art. v2 is a new pose, not a tweak of v1: Pip sits up,
// head tilted, one ear flopped forward over his forehead, one front paw
// raised in a wave, tongue out, on a sunny hill at golden hour.
// Architecture: the picture is a list of shape operations (a tiny scene
// graph) executed by a small supersampled rasteriser; the PNG writer is a
// minimal hand-rolled encoder (zlib + CRC32). Node 22+, zero dependencies.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ================================================================ PNG ====
function makeCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}
const CRC = makeCrcTable();

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  let c = 0xffffffff;
  for (let i = 0; i < body.length; i++) c = CRC[(c ^ body[i]) & 0xff] ^ (c >>> 8);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE((c ^ 0xffffffff) >>> 0, 0);
  return Buffer.concat([head, body, tail]);
}

function writePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8-bit
  header[9] = 2; // RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0;
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ============================================================= raster ====
type RGB = [number, number, number];
type Op =
  | { kind: "disc"; cx: number; cy: number; r: number; c: RGB; a: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; c: RGB; a: number }
  | { kind: "poly"; pts: [number, number][]; c: RGB; a: number }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; w: number; c: RGB; a: number }
  | { kind: "arc"; cx: number; cy: number; r: number; a0: number; a1: number; w: number; c: RGB; a: number };

class Raster {
  readonly w: number;
  readonly h: number;
  readonly ss: number;
  private readonly px: Uint8Array;
  private readonly bw: number;

  constructor(w: number, h: number, ss = 2) {
    this.w = w;
    this.h = h;
    this.ss = ss;
    this.bw = w * ss;
    this.px = new Uint8Array(w * ss * h * ss * 3);
  }

  fillVertical(top: RGB, bottom: RGB): void {
    const bh = this.h * this.ss;
    for (let y = 0; y < bh; y++) {
      const t = y / bh;
      const r = Math.round(top[0] + (bottom[0] - top[0]) * t);
      const g = Math.round(top[1] + (bottom[1] - top[1]) * t);
      const b = Math.round(top[2] + (bottom[2] - top[2]) * t);
      for (let x = 0; x < this.bw; x++) {
        const i = (y * this.bw + x) * 3;
        this.px[i] = r;
        this.px[i + 1] = g;
        this.px[i + 2] = b;
      }
    }
  }

  private blend(x: number, y: number, c: RGB, a: number): void {
    if (x < 0 || y < 0 || x >= this.bw || y >= this.h * this.ss) return;
    const i = (y * this.bw + x) * 3;
    this.px[i] = Math.round(this.px[i] + (c[0] - this.px[i]) * a);
    this.px[i + 1] = Math.round(this.px[i + 1] + (c[1] - this.px[i + 1]) * a);
    this.px[i + 2] = Math.round(this.px[i + 2] + (c[2] - this.px[i + 2]) * a);
  }

  private discOp(o: Extract<Op, { kind: "disc" }>): void {
    const s = this.ss;
    const x0 = Math.max(0, Math.floor((o.cx - o.r) * s));
    const x1 = Math.min(this.bw - 1, Math.ceil((o.cx + o.r) * s));
    const y0 = Math.max(0, Math.floor((o.cy - o.r) * s));
    const y1 = Math.min(this.h * s - 1, Math.ceil((o.cy + o.r) * s));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5) / s - o.cx;
        const dy = (y + 0.5) / s - o.cy;
        if (dx * dx + dy * dy <= o.r * o.r) this.blend(x, y, o.c, o.a);
      }
  }

  private ellipseOp(o: Extract<Op, { kind: "ellipse" }>): void {
    const s = this.ss;
    const x0 = Math.max(0, Math.floor((o.cx - o.rx) * s));
    const x1 = Math.min(this.bw - 1, Math.ceil((o.cx + o.rx) * s));
    const y0 = Math.max(0, Math.floor((o.cy - o.ry) * s));
    const y1 = Math.min(this.h * s - 1, Math.ceil((o.cy + o.ry) * s));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = ((x + 0.5) / s - o.cx) / o.rx;
        const dy = ((y + 0.5) / s - o.cy) / o.ry;
        if (dx * dx + dy * dy <= 1) this.blend(x, y, o.c, o.a);
      }
  }

  private polyOp(o: Extract<Op, { kind: "poly" }>): void {
    const s = this.ss;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of o.pts) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const x0 = Math.max(0, Math.floor(minX * s));
    const x1 = Math.min(this.bw - 1, Math.ceil(maxX * s));
    const y0 = Math.max(0, Math.floor(minY * s));
    const y1 = Math.min(this.h * s - 1, Math.ceil(maxY * s));
    const pts = o.pts;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = (x + 0.5) / s;
        const py = (y + 0.5) / s;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.blend(x, y, o.c, o.a);
      }
    }
  }

  private lineOp(o: Extract<Op, { kind: "line" }>): void {
    const s = this.ss;
    const dx = o.x2 - o.x1;
    const dy = o.y2 - o.y1;
    const len = Math.hypot(dx, dy) || 1;
    const steps = Math.ceil(len * s);
    const r = (o.w / 2) * s;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = (o.x1 + dx * t) * s;
      const cy = (o.y1 + dy * t) * s;
      const x0 = Math.max(0, Math.floor(cx - r));
      const x1 = Math.min(this.bw - 1, Math.ceil(cx + r));
      const y0 = Math.max(0, Math.floor(cy - r));
      const y1 = Math.min(this.h * s - 1, Math.ceil(cy + r));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const ddx = x + 0.5 - cx;
          const ddy = y + 0.5 - cy;
          if (ddx * ddx + ddy * ddy <= r * r) this.blend(x, y, o.c, o.a);
        }
    }
  }

  private arcOp(o: Extract<Op, { kind: "arc" }>): void {
    const steps = Math.max(8, Math.ceil(Math.abs(o.a1 - o.a0) * o.r));
    let px = o.cx + Math.cos(o.a0) * o.r;
    let py = o.cy + Math.sin(o.a0) * o.r;
    for (let i = 1; i <= steps; i++) {
      const a = o.a0 + ((o.a1 - o.a0) * i) / steps;
      const x = o.cx + Math.cos(a) * o.r;
      const y = o.cy + Math.sin(a) * o.r;
      this.lineOp({ kind: "line", x1: px, y1: py, x2: x, y2: y, w: o.w, c: o.c, a: o.a });
      px = x; py = y;
    }
  }

  run(ops: Op[]): void {
    for (const o of ops) {
      if (o.kind === "disc") this.discOp(o);
      else if (o.kind === "ellipse") this.ellipseOp(o);
      else if (o.kind === "poly") this.polyOp(o);
      else if (o.kind === "line") this.lineOp(o);
      else this.arcOp(o);
    }
  }

  toRgb(): Uint8Array {
    const out = new Uint8Array(this.w * this.h * 3);
    const n = this.ss * this.ss;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        let r = 0, g = 0, b = 0;
        for (let sy = 0; sy < this.ss; sy++)
          for (let sx = 0; sx < this.ss; sx++) {
            const i = ((y * this.ss + sy) * this.bw + x * this.ss + sx) * 3;
            r += this.px[i];
            g += this.px[i + 1];
            b += this.px[i + 2];
          }
        const o = (y * this.w + x) * 3;
        out[o] = Math.round(r / n);
        out[o + 1] = Math.round(g / n);
        out[o + 2] = Math.round(b / n);
      }
    return out;
  }
}

// Rotate one op around a pivot (used to tilt Pip's whole head as a group).
function rotPt(x: number, y: number, px: number, py: number, cos: number, sin: number): [number, number] {
  const dx = x - px;
  const dy = y - py;
  return [px + dx * cos - dy * sin, py + dx * sin + dy * cos];
}
function rotateOps(ops: Op[], px: number, py: number, deg: number): Op[] {
  const a = (deg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return ops.map((o): Op => {
    if (o.kind === "disc") {
      const [cx, cy] = rotPt(o.cx, o.cy, px, py, cos, sin);
      return { ...o, cx, cy };
    }
    if (o.kind === "ellipse") {
      const [cx, cy] = rotPt(o.cx, o.cy, px, py, cos, sin);
      return { ...o, cx, cy };
    }
    if (o.kind === "poly") {
      return { ...o, pts: o.pts.map(([x, y]) => rotPt(x, y, px, py, cos, sin)) };
    }
    if (o.kind === "line") {
      const [x1, y1] = rotPt(o.x1, o.y1, px, py, cos, sin);
      const [x2, y2] = rotPt(o.x2, o.y2, px, py, cos, sin);
      return { ...o, x1, y1, x2, y2 };
    }
    const [cx, cy] = rotPt(o.cx, o.cy, px, py, cos, sin);
    return { ...o, cx, cy, a0: o.a0 + a, a1: o.a1 + a };
  });
}

// ============================================================ palette ====
const PAL = {
  gold: [245, 182, 96] as RGB, // main golden fur
  goldLight: [252, 205, 140] as RGB, // lit fur, forehead
  goldDark: [212, 138, 54] as RGB, // ears, shading
  goldDeep: [186, 112, 38] as RGB, // inner ear
  cream: [255, 242, 216] as RGB, // muzzle, chest, paws
  pink: [255, 148, 172] as RGB,
  pinkSoft: [255, 188, 202] as RGB,
  pinkDeep: [244, 110, 140] as RGB,
  tongue: [255, 128, 152] as RGB,
  tongueDark: [238, 94, 120] as RGB,
  brown: [94, 56, 30] as RGB, // eyes, outlines
  nose: [66, 36, 24] as RGB,
  red: [226, 76, 76] as RGB, // collar, ball
  redDark: [194, 52, 52] as RGB,
  goldTag: [248, 200, 72] as RGB,
  white: [255, 255, 255] as RGB,
  skyTop: [255, 196, 130] as RGB, // golden-hour peach
  skyMid: [255, 222, 168] as RGB,
  skyBot: [255, 244, 214] as RGB,
  grass: [150, 210, 124] as RGB,
  grassDark: [116, 186, 94] as RGB,
  grassLight: [178, 226, 150] as RGB,
  daisyCore: [250, 204, 72] as RGB,
  lilac: [196, 164, 232] as RGB, // butterfly wing
  lilacDeep: [158, 118, 208] as RGB,
  shadow: [90, 60, 30] as RGB,
};

// ===================================================== scene helpers ====
function heartOps(cx: number, cy: number, s: number, c: RGB, a: number): Op[] {
  return [
    { kind: "disc", cx: cx - s * 0.45, cy: cy - s * 0.25, r: s * 0.52, c, a },
    { kind: "disc", cx: cx + s * 0.45, cy: cy - s * 0.25, r: s * 0.52, c, a },
    { kind: "poly", pts: [[cx - s * 0.95, cy - s * 0.05], [cx + s * 0.95, cy - s * 0.05], [cx, cy + s]], c, a },
  ];
}

// A thick rounded polygon: fill + fat strokes along edges + discs at the
// vertices, so corners come out soft instead of spiky.
function softPoly(ops: Op[], pts: [number, number][], c: RGB, w: number): void {
  ops.push({ kind: "poly", pts, c, a: 1 });
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    ops.push({ kind: "line", x1, y1, x2, y2, w, c, a: 1 });
    ops.push({ kind: "disc", cx: x1, cy: y1, r: w / 2, c, a: 1 });
  }
}

// Small fur tuft: three soft spikes fanning from a base point.
function tuftOps(bx: number, by: number, dir: number, len: number, c: RGB): Op[] {
  const ops: Op[] = [];
  for (const spread of [-0.5, 0, 0.5]) {
    const a = dir + spread;
    ops.push({
      kind: "line",
      x1: bx, y1: by,
      x2: bx + Math.cos(a) * len, y2: by + Math.sin(a) * len,
      w: 9, c, a: 1,
    });
  }
  return ops;
}

function eyeOps(cx: number, cy: number, r: number): Op[] {
  return [
    { kind: "disc", cx, cy, r, c: PAL.white, a: 1 },
    // Warm hazel iris ring, then dark pupil.
    { kind: "disc", cx, cy, r: r * 0.86, c: [146, 90, 40], a: 1 },
    { kind: "disc", cx, cy, r: r * 0.72, c: PAL.brown, a: 1 },
    { kind: "disc", cx, cy: cy + r * 0.1, r: r * 0.52, c: [38, 20, 12], a: 1 },
    // Big glossy highlights: the sparkle that sells the "aww".
    { kind: "disc", cx: cx - r * 0.32, cy: cy - r * 0.34, r: r * 0.32, c: PAL.white, a: 1 },
    { kind: "disc", cx: cx + r * 0.36, cy: cy + r * 0.38, r: r * 0.14, c: PAL.white, a: 0.95 },
    // Lashes fanning off the top.
    { kind: "line", x1: cx - r * 0.72, y1: cy - r * 0.78, x2: cx - r * 1.04, y2: cy - r * 1.06, w: 5, c: PAL.brown, a: 1 },
    { kind: "line", x1: cx - r * 0.2, y1: cy - r * 0.96, x2: cx - r * 0.32, y2: cy - r * 1.26, w: 5, c: PAL.brown, a: 1 },
    { kind: "line", x1: cx + r * 0.36, y1: cy - r * 0.9, x2: cx + r * 0.5, y2: cy - r * 1.2, w: 5, c: PAL.brown, a: 1 },
  ];
}

// Tiny stroke font (5 x 7 grid) for the name caption.
const GLYPHS: Record<string, [number, number, number, number][]> = {
  P: [[0, 0, 0, 7], [0, 0, 4, 0], [4, 0, 4, 3.5], [4, 3.5, 0, 3.5]],
  I: [[2.5, 0, 2.5, 7], [0.5, 0, 4.5, 0], [0.5, 7, 4.5, 7]],
};

function captionOps(text: string, cx: number, top: number, size: number, c: RGB): Op[] {
  const ops: Op[] = [];
  const gw = size * 0.72;
  const gh = size;
  const total = text.length * gw + (text.length - 1) * size * 0.3;
  let x = cx - total / 2;
  for (const ch of text) {
    for (const [x1, y1, x2, y2] of GLYPHS[ch] ?? []) {
      ops.push({
        kind: "line",
        x1: x + (x1 / 5) * gw, y1: top + (y1 / 7) * gh,
        x2: x + (x2 / 5) * gw, y2: top + (y2 / 7) * gh,
        w: size * 0.14, c, a: 1,
      });
    }
    x += gw + size * 0.3;
  }
  return ops;
}

function daisyOps(cx: number, cy: number, r: number): Op[] {
  const ops: Op[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ops.push({
      kind: "ellipse",
      cx: cx + Math.cos(a) * r * 0.62, cy: cy + Math.sin(a) * r * 0.62,
      rx: r * 0.44, ry: r * 0.44, c: PAL.white, a: 1,
    });
  }
  ops.push({ kind: "disc", cx, cy, r: r * 0.44, c: PAL.daisyCore, a: 1 });
  return ops;
}

// A proper little butterfly: two-tone wings, body, antennae with dot tips.
function butterflyOps(cx: number, cy: number, s: number): Op[] {
  return [
    { kind: "ellipse", cx: cx - s * 0.52, cy: cy - s * 0.3, rx: s * 0.5, ry: s * 0.42, c: PAL.lilac, a: 1 },
    { kind: "ellipse", cx: cx + s * 0.52, cy: cy - s * 0.3, rx: s * 0.5, ry: s * 0.42, c: PAL.lilacDeep, a: 1 },
    { kind: "ellipse", cx: cx - s * 0.42, cy: cy + s * 0.42, rx: s * 0.3, ry: s * 0.26, c: PAL.lilacDeep, a: 1 },
    { kind: "ellipse", cx: cx + s * 0.42, cy: cy + s * 0.42, rx: s * 0.3, ry: s * 0.26, c: PAL.lilac, a: 1 },
    { kind: "disc", cx: cx - s * 0.52, cy: cy - s * 0.3, r: s * 0.16, c: PAL.white, a: 0.85 },
    { kind: "disc", cx: cx + s * 0.52, cy: cy - s * 0.3, r: s * 0.16, c: PAL.white, a: 0.85 },
    { kind: "ellipse", cx, cy, rx: s * 0.12, ry: s * 0.55, c: PAL.brown, a: 1 },
    { kind: "line", x1: cx - s * 0.06, y1: cy - s * 0.5, x2: cx - s * 0.34, y2: cy - s * 0.9, w: 3, c: PAL.brown, a: 1 },
    { kind: "line", x1: cx + s * 0.06, y1: cy - s * 0.5, x2: cx + s * 0.34, y2: cy - s * 0.9, w: 3, c: PAL.brown, a: 1 },
    { kind: "disc", cx: cx - s * 0.34, cy: cy - s * 0.9, r: s * 0.08, c: PAL.brown, a: 1 },
    { kind: "disc", cx: cx + s * 0.34, cy: cy - s * 0.9, r: s * 0.08, c: PAL.brown, a: 1 },
  ];
}

// ============================================================== scene ====
function buildScene(): Op[] {
  const ops: Op[] = [];

  // Golden-hour bokeh in the sky, soft and out of focus.
  for (const [x, y, r, c, a] of [
    [140, 220, 20, PAL.white, 0.24], [780, 260, 26, PAL.white, 0.2],
    [830, 420, 18, PAL.pinkSoft, 0.26], [80, 420, 16, PAL.white, 0.22],
    [660, 120, 20, PAL.white, 0.24], [250, 130, 15, PAL.pinkSoft, 0.28],
    [560, 90, 12, PAL.white, 0.3],
  ] as [number, number, number, RGB, number][]) {
    ops.push({ kind: "disc", cx: x, cy: y, r, c, a });
  }

  // Name caption, small, up top with a little heart.
  ops.push(...captionOps("PIP", 450, 34, 42, PAL.brown));
  ops.push(...heartOps(566, 54, 10, PAL.pink, 0.9));

  // Floating hearts and sparkles around the frame.
  for (const [x, y, s] of [
    [118, 168, 14], [792, 148, 11], [102, 610, 12], [806, 600, 13],
    [176, 96, 9], [742, 92, 10],
  ] as [number, number, number][]) {
    ops.push(...heartOps(x, y, s, PAL.pinkSoft, 0.55));
  }
  for (const [x, y] of [[150, 320], [758, 330], [92, 460], [812, 460]] as [number, number][]) {
    ops.push({ kind: "disc", cx: x, cy: y, r: 5, c: PAL.white, a: 0.75 });
  }

  // Grass hill the puppy sits on.
  ops.push({ kind: "ellipse", cx: 450, cy: 1010, rx: 620, ry: 300, c: PAL.grass, a: 1 });
  ops.push({ kind: "ellipse", cx: 450, cy: 1060, rx: 620, ry: 300, c: PAL.grassDark, a: 0.45 });
  // Soft ground shadow under the puppy.
  ops.push({ kind: "ellipse", cx: 450, cy: 868, rx: 252, ry: 30, c: PAL.shadow, a: 0.16 });

  // Red ball by the puppy's left paw, with a stripe and a shine.
  ops.push({ kind: "ellipse", cx: 172, cy: 856, rx: 46, ry: 10, c: PAL.shadow, a: 0.14 });
  ops.push({ kind: "disc", cx: 172, cy: 812, r: 46, c: PAL.red, a: 1 });
  ops.push({ kind: "arc", cx: 172, cy: 812, r: 46, a0: Math.PI * 1.15, a1: Math.PI * 1.85, w: 10, c: PAL.white, a: 0.95 });
  ops.push({ kind: "disc", cx: 156, cy: 794, r: 11, c: PAL.white, a: 0.55 });

  // Body: a sitting puppy, chest forward, with soft belly shading.
  ops.push({ kind: "ellipse", cx: 450, cy: 790, rx: 215, ry: 150, c: PAL.gold, a: 1 });
  ops.push({ kind: "ellipse", cx: 450, cy: 800, rx: 150, ry: 106, c: PAL.cream, a: 1 });
  ops.push({ kind: "ellipse", cx: 450, cy: 872, rx: 120, ry: 52, c: PAL.goldDark, a: 0.18 });

  // Left front paw resting on the grass, with toe lines.
  ops.push({ kind: "ellipse", cx: 345, cy: 848, rx: 68, ry: 46, c: PAL.gold, a: 1 });
  ops.push({ kind: "ellipse", cx: 345, cy: 842, rx: 48, ry: 29, c: PAL.cream, a: 1 });
  ops.push({ kind: "line", x1: 327, y1: 822, x2: 327, y2: 862, w: 4, c: PAL.goldDark, a: 0.5 });
  ops.push({ kind: "line", x1: 363, y1: 822, x2: 363, y2: 862, w: 4, c: PAL.goldDark, a: 0.5 });

  // ---- Head group (drawn straight, then tilted -9 deg as one piece) ----
  const head: Op[] = [];

  // Left ear hangs long beside the head; right ear flops forward, its tip
  // resting by the cheek — the asymmetry that makes the tilt read as cute.
  softPoly(
    head,
    [[300, 300], [236, 326], [196, 470], [206, 640], [234, 684], [300, 650], [320, 490], [330, 360]],
    PAL.goldDark, 46,
  );
  softPoly(
    head,
    [[292, 340], [258, 380], [232, 480], [240, 600], [262, 634], [296, 580], [308, 460], [310, 380]],
    PAL.goldDeep, 30,
  );
  // Right ear flops forward, draped visibly down the head's right side
  // outside the head silhouette, its tip resting by the cheek.
  softPoly(
    head,
    [[606, 292], [684, 318], [724, 420], [712, 540], [676, 580], [646, 540], [636, 430], [612, 340]],
    PAL.goldDark, 44,
  );
  softPoly(
    head,
    [[640, 326], [682, 364], [696, 448], [684, 528], [664, 534], [652, 440], [640, 362]],
    PAL.goldDeep, 26,
  );

  // Head, big and round, with cheek fluff and a lit forehead.
  head.push({ kind: "disc", cx: 450, cy: 470, r: 232, c: PAL.gold, a: 1 });
  head.push({ kind: "disc", cx: 450, cy: 392, r: 148, c: PAL.goldLight, a: 0.45 });
  head.push({ kind: "disc", cx: 252, cy: 556, r: 40, c: PAL.gold, a: 1 });
  head.push({ kind: "disc", cx: 648, cy: 556, r: 40, c: PAL.gold, a: 1 });
  // Fur tuft on the forehead.
  head.push(...tuftOps(450, 248, -Math.PI / 2, 24, PAL.goldDark));

  // Muzzle, blush, and bigger glossy eyes than v1.
  head.push({ kind: "ellipse", cx: 450, cy: 566, rx: 122, ry: 80, c: PAL.cream, a: 1 });
  head.push({ kind: "ellipse", cx: 295, cy: 556, rx: 34, ry: 22, c: PAL.pink, a: 0.55 });
  head.push({ kind: "ellipse", cx: 605, cy: 556, rx: 34, ry: 22, c: PAL.pink, a: 0.55 });
  head.push(...eyeOps(352, 442, 62));
  head.push(...eyeOps(548, 442, 62));

  // Nose: a soft rounded triangle with a shine.
  softPoly(head, [[422, 518], [478, 518], [450, 552]], PAL.nose, 14);
  head.push({ kind: "disc", cx: 437, cy: 528, r: 7, c: PAL.white, a: 0.55 });

  // Open happy mouth with the tongue out.
  head.push({ kind: "arc", cx: 450, cy: 548, r: 34, a0: Math.PI * 0.15, a1: Math.PI * 0.85, w: 5, c: PAL.brown, a: 1 });
  head.push({ kind: "ellipse", cx: 450, cy: 608, rx: 48, ry: 54, c: PAL.tongue, a: 1 });
  head.push({ kind: "ellipse", cx: 450, cy: 590, rx: 30, ry: 34, c: PAL.tongueDark, a: 0.55 });
  head.push({ kind: "line", x1: 450, y1: 576, x2: 450, y2: 642, w: 4, c: PAL.tongueDark, a: 0.5 });

  // Whiskers.
  for (const s of [-1, 1]) {
    head.push({ kind: "line", x1: 450 + s * 96, y1: 544, x2: 450 + s * 192, y2: 524, w: 4, c: PAL.brown, a: 0.45 });
    head.push({ kind: "line", x1: 450 + s * 96, y1: 560, x2: 450 + s * 198, y2: 560, w: 4, c: PAL.brown, a: 0.45 });
    head.push({ kind: "line", x1: 450 + s * 96, y1: 576, x2: 450 + s * 192, y2: 596, w: 4, c: PAL.brown, a: 0.45 });
  }

  // Red collar hugging the neck, with a gold bone tag.
  head.push({ kind: "arc", cx: 450, cy: 560, r: 196, a0: Math.PI * 0.22, a1: Math.PI * 0.78, w: 24, c: PAL.red, a: 1 });
  head.push({ kind: "disc", cx: 450, cy: 756, r: 26, c: PAL.goldTag, a: 1 });
  head.push({ kind: "disc", cx: 428, cy: 756, r: 12, c: PAL.goldTag, a: 1 });
  head.push({ kind: "disc", cx: 472, cy: 756, r: 12, c: PAL.goldTag, a: 1 });
  head.push({ kind: "disc", cx: 428, cy: 756, r: 6, c: PAL.redDark, a: 1 });
  head.push({ kind: "disc", cx: 472, cy: 756, r: 6, c: PAL.redDark, a: 1 });

  ops.push(...rotateOps(head, 450, 460, -9));

  // Raised waving paw, clear of the face, with small motion arcs.
  ops.push({ kind: "line", x1: 588, y1: 762, x2: 700, y2: 596, w: 62, c: PAL.gold, a: 1 });
  ops.push({ kind: "disc", cx: 714, cy: 566, r: 48, c: PAL.gold, a: 1 });
  ops.push({ kind: "ellipse", cx: 714, cy: 560, rx: 32, ry: 28, c: PAL.cream, a: 1 });
  ops.push({ kind: "line", x1: 698, y1: 542, x2: 698, y2: 576, w: 4, c: PAL.goldDark, a: 0.5 });
  ops.push({ kind: "line", x1: 730, y1: 542, x2: 730, y2: 576, w: 4, c: PAL.goldDark, a: 0.5 });
  for (const [r, a] of [[64, 0.55], [80, 0.35]] as [number, number][]) {
    ops.push({ kind: "arc", cx: 714, cy: 566, r, a0: -Math.PI * 0.3, a1: Math.PI * 0.26, w: 5, c: PAL.pinkDeep, a });
  }

  // Grass blades and daisies in the foreground.
  for (const [x, y, h] of [
    [140, 872, 26], [180, 884, 20], [700, 878, 24], [742, 888, 18],
    [240, 890, 18], [660, 892, 20],
  ] as [number, number, number][]) {
    ops.push({ kind: "line", x1: x, y1: y, x2: x - 6, y2: y - h, w: 4, c: PAL.grassDark, a: 0.9 });
    ops.push({ kind: "line", x1: x + 8, y1: y, x2: x + 14, y2: y - h + 4, w: 4, c: PAL.grassDark, a: 0.9 });
  }
  ops.push(...daisyOps(150, 845, 15));
  ops.push(...daisyOps(748, 852, 13));
  ops.push(...daisyOps(210, 878, 11));

  // A proper little lilac butterfly friend by the right ear.
  ops.push(...butterflyOps(716, 186, 26));

  return ops;
}

// =============================================================== main ====
const SIZE = 900;
const raster = new Raster(SIZE, SIZE, 2);
raster.fillVertical(PAL.skyTop, PAL.skyBot);

// Soft sun glow behind the puppy, painted as a fading stack of big discs.
const glow: Op[] = [];
for (let i = 0; i < 24; i++) {
  const r = 430 - i * 16;
  glow.push({ kind: "disc", cx: 450, cy: 400, r, c: [255, 250, 230], a: 0.028 });
}
raster.run(glow);
raster.run(buildScene());

const png = writePng(SIZE, SIZE, raster.toRgb());
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png (${png.length} bytes, ${SIZE}x${SIZE})`);
